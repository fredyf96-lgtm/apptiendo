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

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileTerms(terms) {
  return terms.map((raw) => {
    const t = normalizeText(raw);
    return new RegExp(`(?:^|[^a-z0-9])${escapeRegex(t)}(?:s|es)?(?:[^a-z0-9]|$)`);
  });
}

const RAW_CATEGORY_TYPES = {
  abarrotes: [
    { label: 'Arroz', terms: ['arroz'] },
    { label: 'Aceite', terms: ['aceite'] },
    { label: 'Gaseosa', terms: ['gaseosa', 'coca cola', 'coca-cola', 'postobon', 'pepsi', 'colombiana', 'sprite', 'quatro'] },
    { label: 'Cerveza', terms: ['cerveza', 'poker', 'aguila', 'club colombia', 'costena'] },
    { label: 'Agua', terms: ['agua'] },
    { label: 'Jugos y Malta', terms: ['jugo', 'bebida', 'pony malta', 'malta', 'nectar', 'hit'] },
    { label: 'Pasta', terms: ['pasta', 'espagueti', 'fideo', 'macarron'] },
    { label: 'Atún y Sardina', terms: ['atun', 'sardina'] },
    { label: 'Salsas', terms: ['salsa', 'mayonesa', 'mostaza', 'aderezo'] },
    { label: 'Harina', terms: ['harina'] },
    { label: 'Granos (Fríjol/Lenteja)', terms: ['frijol', 'lenteja', 'garbanzo', 'arveja', 'maiz'] },
    { label: 'Galletas y Mecato', terms: ['galleta', 'papa', 'pasaboca', 'mani', 'detodito', 'chocoramo', 'ponque'] },
    { label: 'Salchichas y Embutidos', terms: ['salchicha', 'mortadela', 'jamon', 'chorizo'] },
    { label: 'Sal y Condimentos', terms: ['sal', 'refisal', 'condimento', 'caldo', 'sazonador', 'maggi', 'ricostilla', 'especia'] },
  ],
  desayuno: [
    { label: 'Café', terms: ['cafe', 'colcafe', 'nescafe', 'juan valdez', 'sello rojo'] },
    { label: 'Leche', terms: ['leche'] },
    { label: 'Huevos', terms: ['huevo'] },
    { label: 'Pan y Arepa', terms: ['pan', 'arepa', 'tostada', 'bimbo', 'comapan'] },
    { label: 'Chocolate', terms: ['chocolate', 'cocoa', 'milo', 'chocolisto'] },
    { label: 'Azúcar y Panela', terms: ['azucar', 'panela', 'endulzante'] },
    { label: 'Cereal y Avena', terms: ['cereal', 'avena', 'granola'] },
    { label: 'Queso y Mantequilla', terms: ['queso', 'mantequilla', 'margarina'] },
    { label: 'Yogurt y Kumis', terms: ['yogurt', 'yogur', 'kumis', 'bon yurt', 'avena liquida'] },
    { label: 'Gelatina y Postres', terms: ['gelatina', 'flan', 'pudin', 'mermelada'] },
    { label: 'Aromáticas y Té', terms: ['infusion', 'aromatica', 'te'] },
  ],
  'aseo personal': [
    { label: 'Shampoo', terms: ['shampoo', 'champu'] },
    { label: 'Acondicionador', terms: ['acondicionador'] },
    { label: 'Jabón de Baño', terms: ['jabon'] },
    { label: 'Cuidado Oral', terms: ['crema dental', 'dental', 'cepillo dental', 'enjuague', 'seda dental', 'colgate', 'fortident', 'listerine'] },
    { label: 'Desodorante', terms: ['desodorante', 'rexona', 'speed stick', 'balance'] },
    { label: 'Crema Corporal', terms: ['crema'] },
    { label: 'Afeitado', terms: ['afeitar', 'prestobarba', 'gillette', 'rasuradora'] },
    { label: 'Tratamiento Capilar', terms: ['tratamiento', 'mascarilla'] },
    { label: 'Talco y Gel', terms: ['talco', 'gel'] },
    { label: 'Belleza y Maquillaje', terms: ['maquillaje', 'labial', 'rubor', 'sombra', 'brocha', 'esmalte', 'pestana', 'ceja', 'espejo'] },
  ],
  drogueria: [
    { label: 'Analgésicos y Fiebre', terms: ['acetaminofen', 'ibuprofeno', 'naproxeno', 'dolex', 'advil', 'aspirina', 'diclofenaco', 'meloxicam'] },
    { label: 'Antigripales y Tos', terms: ['gripa', 'antigripal', 'noxpirin', 'noraver', 'vick', 'loratadina', 'cetirizina', 'jarabe', 'tos'] },
    { label: 'Digestivos y Suero', terms: ['alka-seltzer', 'sal de frutas', 'omeprazol', 'esomeprazol', 'suero', 'pedialyte', 'buscapina', 'antiacido', 'bicarbonato'] },
    { label: 'Vitaminas y Suplementos', terms: ['vitamina', 'calcio', 'magnesio', 'zinc', 'colageno', 'omega', 'complejo b', 'hierro', 'proteina'] },
    { label: 'Botiquín y Curación', terms: ['alcohol', 'algodon', 'curita', 'gasa', 'venda', 'micropore', 'isodine', 'agua oxigenada'] },
    { label: 'Tabletas y Cápsulas', terms: ['tab', 'cap', 'comprimido', 'gragea'] },
    { label: 'Gotas, Cremas y Geles', terms: ['gotas', 'unguento', 'pomada', 'crema', 'gel', 'spray'] },
  ],
  'linea hogar': [
    { label: 'Detergentes', terms: ['detergente', 'fab', 'ariel', 'top terra', 'dersa'] },
    { label: 'Jabón en Barra', terms: ['jabon', 'rey'] },
    { label: 'Lavaloza', terms: ['lavaloza', 'axion', 'loza crem'] },
    { label: 'Blanqueador', terms: ['blanqueador', 'clorox', 'blancox'] },
    { label: 'Suavizantes', terms: ['suavizante', 'aromatel', 'suavitel'] },
    { label: 'Limpiapisos y Desinfección', terms: ['limpiapisos', 'fabuloso', 'desinfectante', 'limpiador'] },
    { label: 'Esponjas y Limpieza', terms: ['esponja', 'esponjilla', 'sabra', 'brilla king', 'escoba', 'trapero'] },
    { label: 'Bolsas de Basura', terms: ['bolsa', 'basura'] },
    { label: 'Velas y Fósforos', terms: ['vela', 'velon', 'fosforo', 'carbon'] },
    { label: 'Ambientadores e Insecticidas', terms: ['ambientador', 'difusor', 'humidificador', 'glade', 'insecticida', 'raid'] },
  ],
  'linea higienica': [
    { label: 'Papel Higiénico', terms: ['papel higienico'] },
    { label: 'Toallas de Cocina', terms: ['toalla de cocina', 'toallas de cocina', 'cocina'] },
    { label: 'Servilletas', terms: ['servilleta'] },
    { label: 'Toallas Higiénicas', terms: ['toalla higienica', 'toallas higienicas', 'protector', 'nosotras', 'kotex'] },
    { label: 'Pañales', terms: ['panal', 'pequenin', 'winny', 'huggies'] },
    { label: 'Paños y Pañitos', terms: ['pano', 'panito', 'panuelo', 'microfibra'] },
  ],
  desechables: [
    { label: 'Vasos', terms: ['vaso'] },
    { label: 'Platos', terms: ['plato'] },
    { label: 'Bolsas', terms: ['bolsa'] },
    { label: 'Papel Aluminio / Film', terms: ['papel', 'pelicula', 'aluminio'] },
    { label: 'Cubiertos', terms: ['cuchara', 'tenedor', 'cuchillo', 'cubierto'] },
    { label: 'Moldes y Copas', terms: ['molde', 'copa', 'contenedor', 'bandeja'] },
  ],
};

const CATEGORY_TYPES = Object.fromEntries(
  Object.entries(RAW_CATEGORY_TYPES).map(([cat, defs]) => [
    cat,
    defs.map((d) => ({
      ...d,
      regexes: compileTerms(d.terms),
    })),
  ])
);

function matchesTypeEntry(item, typeEntry) {
  return typeEntry.regexes.some((rx) => rx.test(item._normName));
}

function findTypeDef(catNorm, tipoNorm) {
  if (!tipoNorm) return null;
  const defs = CATEGORY_TYPES[catNorm] || [];
  return (
    defs.find(
      (d) => normalizeText(d.label) === tipoNorm || d.terms.some((t) => normalizeText(t) === tipoNorm)
    ) || null
  );
}

app.get('/api/catalogo/types', (req, res) => {
  const catRaw = typeof req.query.categoria === 'string' ? req.query.categoria : '';
  const catNorm = normalizeText(catRaw);
  const defs = CATEGORY_TYPES[catNorm] || [];

  const inCat = indexedCatalog.filter((it) => !catNorm || it._normCat === catNorm);
  const types = defs
    .map((def) => {
      let count = 0;
      for (let i = 0; i < inCat.length; i++) {
        if (matchesTypeEntry(inCat[i], def)) count++;
      }
      return { tipo: def.label, query: def.terms[0].trim(), total: count };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => b.total - a.total);

  res.json({ categoria: catRaw, totalInCategory: inCat.length, types });
});

app.get('/api/catalogo/brands', (req, res) => {
  const catRaw = typeof req.query.categoria === 'string' ? req.query.categoria : '';
  const tipoRaw = typeof req.query.tipo === 'string' ? req.query.tipo : '';
  const catNorm = normalizeText(catRaw);
  const tipoNorm = normalizeText(tipoRaw);

  const matchedDef = findTypeDef(catNorm, tipoNorm);

  const counts = new Map();
  let totalMatches = 0;

  for (let i = 0; i < indexedCatalog.length; i++) {
    const it = indexedCatalog[i];
    if (catNorm && it._normCat !== catNorm) continue;
    const hit = matchedDef
      ? matchesTypeEntry(it, matchedDef)
      : !tipoNorm || it._search.includes(tipoNorm);
    if (!hit) continue;
    totalMatches++;
    const brand = it.marca || 'Genérica';
    counts.set(brand, (counts.get(brand) || 0) + 1);
  }

  const brands = Array.from(counts.entries())
    .map(([marca, total]) => ({ marca, total }))
    .sort((a, b) => b.total - a.total || a.marca.localeCompare(b.marca))
    .slice(0, 30);

  res.json({ categoria: catRaw, tipo: tipoRaw, total: totalMatches, brands });
});

app.get('/api/catalogo/search', (req, res) => {
  const qRaw = typeof req.query.q === 'string' ? req.query.q : '';
  const catRaw = typeof req.query.categoria === 'string' ? req.query.categoria : '';
  const tipoRaw = typeof req.query.tipo === 'string' ? req.query.tipo : '';
  const brandRaw = typeof req.query.marca === 'string' ? req.query.marca : '';
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '48'), 10) || 48, 1), 150);
  const offset = Math.max(parseInt(String(req.query.offset || '0'), 10) || 0, 0);

  const qNorm = normalizeText(qRaw);
  const catNorm = normalizeText(catRaw);
  const tipoNorm = normalizeText(tipoRaw);
  const brandNorm = normalizeText(brandRaw);
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const matchedTypeDef = findTypeDef(catNorm, tipoNorm);

  const matchesBeforeBrand = [];

  for (let i = 0; i < indexedCatalog.length; i++) {
    const item = indexedCatalog[i];
    if (catNorm && catNorm !== 'todos' && item._normCat !== catNorm) {
      continue;
    }

    if (matchedTypeDef) {
      if (!matchesTypeEntry(item, matchedTypeDef)) continue;
    } else if (tipoNorm) {
      if (!item._search.includes(tipoNorm)) continue;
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
