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
      return {
        ...p,
        _normName: normName,
        _normBrand: normBrand,
        _normCat: normCat,
        _normId: normId,
        _search: `${normName} ${normBrand} ${normCat} ${normId} ${normalizeText(p.tamano)}`,
      };
    });
    categoryStats = Array.from(counts.entries())
      .map(([categoria, total]) => ({ categoria, total }))
      .sort((a, b) => b.total - a.total);
    console.log(`Catálogo maestro cargado: ${catalog.length} productos en ${categoryStats.length} categorías.`);
  } catch (err) {
    console.error('No se pudo cargar catalogo_maestro.json:', err.message);
    catalog = [];
    indexedCatalog = [];
    categoryStats = [];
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

app.get('/api/catalogo/search', (req, res) => {
  const qRaw = typeof req.query.q === 'string' ? req.query.q : '';
  const catRaw = typeof req.query.categoria === 'string' ? req.query.categoria : '';
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '30'), 10) || 30, 1), 80);
  const offset = Math.max(parseInt(String(req.query.offset || '0'), 10) || 0, 0);

  const qNorm = normalizeText(qRaw);
  const catNorm = normalizeText(catRaw);
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

  const matches = [];

  for (let i = 0; i < indexedCatalog.length; i++) {
    const item = indexedCatalog[i];
    if (catNorm && catNorm !== 'todos' && item._normCat !== catNorm) {
      continue;
    }

    if (tokens.length === 0) {
      matches.push({ score: 1, item });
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

    let score = 10;
    if (item._normId === qNorm) score += 100;
    else if (item._normName.startsWith(qNorm)) score += 60;
    else if (item._normName.includes(qNorm)) score += 35;
    else if (item._normBrand === qNorm) score += 25;

    for (let t = 0; t < tokens.length; t++) {
      if (item._normName.includes(tokens[t])) score += 8;
    }
    if (item.precio > 0) score += 2;

    matches.push({ score, item });
  }

  if (tokens.length > 0) {
    matches.sort((a, b) => b.score - a.score || a.item.nombre.localeCompare(b.item.nombre));
  }

  const totalMatches = matches.length;
  const page = matches.slice(offset, offset + limit).map(({ item }) => ({
    id: item.id,
    nombre: item.nombre,
    marca: item.marca,
    categoria: item.categoria,
    tamano: item.tamano,
    precio: item.precio,
  }));

  res.json({
    total: totalMatches,
    offset,
    limit,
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
