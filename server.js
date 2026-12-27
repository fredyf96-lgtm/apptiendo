import express from 'express';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(compression());
app.use(express.json());

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// Load exported 20,250-product Colombian master catalog once into memory
const catalogPath = path.join(__dirname, 'data', 'catalogo_maestro.json');
let catalog = [];
let indexedCatalog = [];
let categoryStats = [];
let stapleProducts = [];

const STAPLE_QUERIES = [
  'arroz blanco diana',
  'arroz roa',
  'aceite gourmet',
  'aceite premier',
  'leche colanta',
  'leche alqueria',
  'huevo',
  'pan tajado',
  'cafe colcafe',
  'cafe nescafe',
  'azucar',
  'gaseosa coca cola',
  'gaseosa postobon',
  'atun van camps',
  'atun isabel',
  'chocolate',
  'pasta',
  'harina pan',
  'lenteja',
  'papel higienico',
];

function serializeProduct(item) {
  return {
    id: item.id,
    nombre: item.nombre,
    marca: item.marca,
    categoria: item.categoria,
    tamano: item.tamano,
    precio: item.precio,
  };
}

function loadCatalog() {
  try {
    const raw = fs.readFileSync(catalogPath, 'utf-8');
    catalog = JSON.parse(raw);
    const counts = new Map();
    indexedCatalog = catalog.map((p) => {
      const cat = p.categoria || 'OTROS';
      counts.set(cat, (counts.get(cat) || 0) + 1);
      const normName = normalizeText(p.nombre);
      const normBrand = normalizeText(p.marca);
      const normCat = normalizeText(p.categoria);
      const normId = normalizeText(p.id);
      const normSize = normalizeText(p.tamano);
      return {
        ...p,
        _normName: normName,
        _normBrand: normBrand,
        _normCat: normCat,
        _normId: normId,
        _search: `${normName} ${normBrand} ${normCat} ${normId} ${normSize}`,
      };
    });

    categoryStats = Array.from(counts.entries())
      .map(([categoria, total]) => ({ categoria, total }))
      .sort((a, b) => b.total - a.total);

    // Precompute 20 authentic Colombian tienda staples from the real catalog
    const pickedIds = new Set();
    const staples = [];
    for (const q of STAPLE_QUERIES) {
      const tokens = normalizeText(q).split(/\s+/);
      let best = null;
      let bestScore = -1;
      for (let i = 0; i < indexedCatalog.length; i++) {
        const it = indexedCatalog[i];
        if (pickedIds.has(it.id) || !it.precio || it.precio < 500 || it.precio > 45000) continue;
        if (!tokens.every((t) => it._search.includes(t))) continue;
        let sc = 10;
        if (it._normName.startsWith(tokens[0])) sc += 50;
        if (it._normName.includes(tokens[0])) sc += 20;
        if (it.nombre.length <= 55) sc += 10;
        if (sc > bestScore) {
          bestScore = sc;
          best = it;
        }
      }
      if (best) {
        pickedIds.add(best.id);
        staples.push(serializeProduct(best));
      }
    }
    stapleProducts = staples;

    console.log(
      `Catálogo maestro cargado: ${catalog.length} productos, ${categoryStats.length} categorías, ${stapleProducts.length} básicos rápidos.`
    );
  } catch (err) {
    console.error('No se pudo cargar catalogo_maestro.json:', err.message);
    catalog = [];
    indexedCatalog = [];
    categoryStats = [];
    stapleProducts = [];
  }
}

loadCatalog();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, catalogCount: catalog.length });
});

app.get('/api/catalogo/stats', (_req, res) => {
  res.json({
    total: catalog.length,
    categorias: categoryStats,
  });
});

app.get('/api/catalogo/staples', (_req, res) => {
  res.json({ items: stapleProducts });
});

app.get('/api/catalogo/search', (req, res) => {
  const qRaw = typeof req.query.q === 'string' ? req.query.q : '';
  const catRaw = typeof req.query.categoria === 'string' ? req.query.categoria : '';
  const brandRaw = typeof req.query.marca === 'string' ? req.query.marca : '';
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '48'), 10) || 48, 1), 150);
  const offset = Math.max(parseInt(String(req.query.offset || '0'), 10) || 0, 0);

  const qNorm = normalizeText(qRaw);
  const catNorm = normalizeText(catRaw);
  const brandNorm = normalizeText(brandRaw);
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

  const matchesBeforeBrand = [];

  for (let i = 0; i < indexedCatalog.length; i++) {
    const item = indexedCatalog[i];
    if (catNorm && catNorm !== 'todos' && item._normCat !== catNorm) {
      continue;
    }

    if (tokens.length === 0) {
      matchesBeforeBrand.push({ score: 1, item });
      continue;
    }

    let allFound = true;
    for (let t = 0; t < tokens.length; t++) {
      if (!item._search.includes(tokens[t])) {
        allFound = false;
        break;
      }
    }
    if (!allFound) continue;

    // Strong type-first relevance (e.g. searching "arroz" puts real Arroz brands first)
    let score = 10;
    const firstTok = tokens[0];
    if (item._normId === qNorm) score += 200;
    if (item._normName === qNorm) score += 160;
    else if (item._normName.startsWith(`${qNorm} `) || item._normName.startsWith(qNorm)) score += 120;
    else if (item._normName.startsWith(`${firstTok} `) || item._normName.startsWith(firstTok)) score += 90;
    else if (item._normName.includes(` ${qNorm}`)) score += 55;
    else if (item._normName.includes(qNorm)) score += 35;

    if (item._normBrand === qNorm) score += 40;

    for (let t = 0; t < tokens.length; t++) {
      if (item._normName.includes(tokens[t])) score += 10;
    }
    if (item.precio > 0) score += 2;

    matchesBeforeBrand.push({ score, item });
  }

  // Compute dynamic brand facets from all matching items (before brand filter)
  const brandCounts = new Map();
  for (let i = 0; i < matchesBeforeBrand.length; i++) {
    const b = matchesBeforeBrand[i].item.marca || 'Genérica';
    brandCounts.set(b, (brandCounts.get(b) || 0) + 1);
  }
  const brands = Array.from(brandCounts.entries())
    .map(([marca, total]) => ({ marca, total }))
    .sort((a, b) => b.total - a.total || a.marca.localeCompare(b.marca))
    .slice(0, 24);

  const filtered = brandNorm && brandNorm !== 'todas'
    ? matchesBeforeBrand.filter((m) => m.item._normBrand === brandNorm)
    : matchesBeforeBrand;

  if (tokens.length > 0) {
    filtered.sort((a, b) => b.score - a.score || a.item.nombre.localeCompare(b.item.nombre));
  } else {
    const catPriority = {
      abarrotes: 1,
      desayuno: 2,
      'linea hogar': 3,
      'aseo personal': 4,
      desechables: 5,
      drogueria: 6,
      'linea higienica': 7,
    };
    filtered.sort((a, b) => {
      const pa = catPriority[a.item._normCat] || 9;
      const pb = catPriority[b.item._normCat] || 9;
      if (pa !== pb) return pa - pb;
      return a.item.nombre.localeCompare(b.item.nombre);
    });
  }

  const totalMatches = filtered.length;
  const page = filtered.slice(offset, offset + limit).map(({ item }) => serializeProduct(item));

  res.json({
    total: totalMatches,
    offset,
    limit,
    brands,
    items: page,
  });
});

// Serve static built frontend
const distDir = path.join(__dirname, 'dist');
app.use(
  express.static(distDir, {
    maxAge: '1h',
    index: false,
  })
);

// SPA fallback
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`APPTIENDO escuchando en http://localhost:${port}`);
});
