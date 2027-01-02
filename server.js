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
    {
      label: 'Cerveza',
      terms: ['cerveza', 'poker', 'aguila', 'club colombia', 'costena', 'andina', 'pilsen', 'budweiser', 'heineken', 'corona'],
      excludeTerms: ['salsa', 'bbq', 'marinad', 'adobo'],
    },
    { label: 'Agua', terms: ['agua'] },
    { label: 'Jugos y Malta', terms: ['jugo', 'bebida', 'pony malta', 'malta', 'nectar', 'hit', 'gatorade', 'vive 100', 'speed max', 'red bull', 'energizante', 'hidratante'] },
    { label: 'Pasta', terms: ['pasta', 'espagueti', 'fideo', 'macarron'] },
    { label: 'Atún y Sardina', terms: ['atun', 'sardina'] },
    { label: 'Salsas', terms: ['salsa', 'mayonesa', 'mostaza', 'aderezo'] },
    { label: 'Harina', terms: ['harina'] },
    { label: 'Granos (Fríjol/Lenteja)', terms: ['frijol', 'lenteja', 'garbanzo', 'arveja', 'maiz'] },
    {
      label: 'Galletas y Mecato',
      terms: [
        'galleta', 'papa', 'pasaboca', 'mani', 'detodito', 'chocoramo', 'ponque',
        'dorito', 'cheeto', 'gansito', 'tostaco', 'maizito', 'chocolatina',
        'oreo', 'festival', 'ducales', 'club social', 'margarita', 'super ricas', 'ramo',
      ],
      excludeTerms: ['salchicha', 'frijol', 'salsa', 'sopa', 'atun', 'sardina', 'aceite'],
    },
    { label: 'Salchichas y Embutidos', terms: ['salchicha', 'mortadela', 'jamon', 'chorizo'] },
    { label: 'Sal y Condimentos', terms: ['sal', 'refisal', 'condimento', 'caldo', 'sazonador', 'maggi', 'ricostilla', 'especia'] },
  ],
  desayuno: [
    { label: 'Café', terms: ['cafe', 'colcafe', 'nescafe', 'juan valdez', 'sello rojo', 'aguila roja', 'lukafe'] },
    { label: 'Leche', terms: ['leche'], excludeTerms: ['cafe', 'capuchino', 'cappuccino', 'latte', 'colcafe', 'nescafe', 'juan valdez'] },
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
    { label: 'Cuidado Oral', terms: ['crema dental', 'dental', 'cepillo dental', 'enjuague', 'seda dental', 'colgate', 'fortident', 'oral-b', 'oral b', 'fluocardent', 'listerine'] },
    { label: 'Desodorante', terms: ['desodorante', 'rexona', 'speed stick', 'lady speed stick', 'balance', 'axe', 'old spice'], excludeTerms: ['shampoo', 'champu', 'jabon'] },
    { label: 'Crema Corporal', terms: ['crema'], excludeTerms: ['dental', 'peinar', 'afeitar', 'desodorante'] },
    { label: 'Afeitado', terms: ['afeitar', 'prestobarba', 'gillette', 'schick', 'rasuradora'] },
    { label: 'Tratamiento Capilar', terms: ['tratamiento', 'mascarilla'] },
    { label: 'Talco y Gel', terms: ['talco', 'gel'] },
    { label: 'Belleza y Maquillaje', terms: ['maquillaje', 'labial', 'rubor', 'sombra', 'brocha', 'esmalte', 'pestana', 'ceja', 'espejo'] },
  ],
  drogueria: [
    { label: 'Analgésicos y Fiebre', terms: ['acetaminofen', 'ibuprofeno', 'naproxeno', 'dolex', 'advil', 'aspirina', 'diclofenaco', 'meloxicam'] },
    { label: 'Antigripales y Tos', terms: ['gripa', 'antigripal', 'noxpirin', 'noraver', 'vick', 'loratadina', 'cetirizina', 'jarabe', 'tos'] },
    { label: 'Digestivos y Suero', terms: ['alka-seltzer', 'sal de frutas', 'omeprazol', 'esomeprazol', 'suero', 'pedialyte', 'electrolit', 'buscapina', 'antiacido', 'bicarbonato'] },
    { label: 'Vitaminas y Suplementos', terms: ['vitamina', 'calcio', 'magnesio', 'zinc', 'colageno', 'omega', 'complejo b', 'hierro', 'proteina'] },
    { label: 'Botiquín y Curación', terms: ['alcohol', 'algodon', 'curita', 'gasa', 'venda', 'micropore', 'isodine', 'agua oxigenada'] },
    { label: 'Tabletas y Cápsulas', terms: ['tab', 'cap', 'comprimido', 'gragea'] },
    { label: 'Gotas, Cremas y Geles', terms: ['gotas', 'unguento', 'pomada', 'crema', 'gel', 'spray'] },
  ],
  'linea hogar': [
    { label: 'Detergentes', terms: ['detergente', 'fab', 'ariel', 'top terra', 'dersa', 'puro'] },
    { label: 'Jabón en Barra', terms: ['jabon', 'rey'] },
    { label: 'Lavaloza', terms: ['lavaloza', 'axion', 'loza crem'] },
    { label: 'Blanqueador', terms: ['blanqueador', 'clorox', 'blancox'] },
    { label: 'Suavizantes', terms: ['suavizante', 'aromatel', 'suavitel'] },
    { label: 'Limpiapisos y Desinfección', terms: ['limpiapisos', 'fabuloso', 'desinfectante', 'limpiador'] },
    { label: 'Esponjas y Limpieza', terms: ['esponja', 'esponjilla', 'sabra', 'brilla king', 'escoba', 'trapero'] },
    { label: 'Bolsas de Basura', terms: ['bolsa', 'basura'] },
    { label: 'Velas y Fósforos', terms: ['vela', 'velon', 'fosforo', 'carbon'] },
    { label: 'Ambientadores e Insecticidas', terms: ['ambientador', 'difusor', 'humidificador', 'glade', 'insecticida', 'raid', 'baygon'] },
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

// Flagship Colombian tienda-de-barrio brands ranked first per category so
// everyday leaders (Savital, Pantene, Head & Shoulders, Colgate, Diana, Coca-Cola, etc.)
// always appear ahead of obscure/niche salon or imported brands.
const RAW_POPULAR_BRANDS = {
  'aseo personal': [
    'savital', 'pantene', 'head & shoulders', 'sedal', 'dove', 'ego', 'clear', 'elvive', 'garnier fructis', 'tio nacho', "johnson's",
    'colgate', 'fortident', 'oral-b', 'fluocardent', 'listerine',
    'protex', 'palmolive', 'rexona', 'lux', 'nivea',
    'balance', 'speed stick', 'lady speed stick', 'axe', 'yodora', 'deo pies', 'mexsana',
    'lubriderm', "pond's", 'vaseline', 'gillette', 'schick',
  ],
  abarrotes: [
    'diana', 'roa', 'florhuila', 'supremo', 'federal', 'sonora',
    'gourmet', 'premier', 'oliosoya',
    'coca-cola', 'postobon', 'colombiana', 'pepsi', 'sprite', 'quatro', 'kola roman', 'pony malta', 'hit', 'cristal', 'brisa', 'gatorade', 'vive 100', 'speed max', 'red bull',
    'poker', 'aguila', 'club colombia', 'costena', 'andina', 'pilsen', 'corona', 'budweiser', 'heineken',
    'doria', 'la muneca', 'conzazoni', 'monticello', 'barilla',
    "van camp's", 'isabel', 'alamar', 'la soberana', 'zenu', 'ranchera',
    'fruco', 'la constancia', 'san jorge', 'bary', 'heinz', 'refisal', 'maggi', 'ricostilla',
    'margarita', 'ramo', 'detodito', 'festival', 'saltin noel', 'ducales', 'oreo', 'club social', 'doritos', 'cheetos', 'super ricas', 'jet', 'noel', 'bimbo',
    'harina p.a.n.', 'haz de oros', 'promasa', 'don maiz',
  ],
  desayuno: [
    'sello rojo', 'aguila roja', 'colcafe', 'nescafe', 'juan valdez', 'lukafe', 'buendia', 'oma',
    'colanta', 'alqueria', 'alpina', 'klim', 'parmalat', 'el rodeo',
    'santa reyes', 'kikes', 'santa anita', 'avinal',
    'bimbo', 'comapan', 'sary', 'don maiz',
    'corona', 'sol', 'luker', 'milo', 'chocolisto',
    'manuelita', 'incauca', 'riopaila', 'mayaguez', 'providencia',
    'quaker', 'tosh', "kellogg's", 'nestle', 'choco krispis', 'zucaritas', 'flips',
    'rama', 'la fina', 'royal', "gel'hada", 'hindu', 'jaibel',
  ],
  drogueria: [
    'dolex', 'advil', 'aspirina', 'alka-seltzer', 'sal de frutas lua', 'noxpirin', 'noraver',
    'vick', 'buscapina', 'pedialyte', 'electrolit', 'jgb', 'band-aid', 'curitas',
    'mk', 'genfar', 'lafrancol', 'bayer', 'gsk', 'tecnoquimicas',
  ],
  'linea hogar': [
    'fab', 'ariel', 'top terra', 'dersa', 'puro', 'jabon rey', 'axion', 'loza crem',
    'clorox', 'blancox', 'aromatel', 'suavitel', 'fabuloso', 'scotch-brite', 'brilla king',
    'el rey', 'tigre', 'glade', 'raid', 'baygon',
  ],
  'linea higienica': [
    'familia', 'scott', 'rosal', 'suave gold', 'nosotras', 'kotex', 'pequenin', 'winny', 'huggies',
  ],
  desechables: [
    'darnel', 'wenco', 'reynolds', 'familia', 'vanyplas', 'plastilene',
  ],
};

const POPULAR_BRAND_RANK = {};
const GLOBAL_POPULAR_BRANDS = new Map();
for (const [cat, list] of Object.entries(RAW_POPULAR_BRANDS)) {
  const m = new Map();
  list.forEach((b, idx) => {
    const nb = normalizeText(b);
    if (!m.has(nb)) m.set(nb, idx + 1);
    if (!GLOBAL_POPULAR_BRANDS.has(nb)) GLOBAL_POPULAR_BRANDS.set(nb, idx + 1);
  });
  POPULAR_BRAND_RANK[cat] = m;
}

function getBrandPriority(catNorm, brandName) {
  const nb = normalizeText(brandName);
  if (nb === 'generica') return 99999;
  if (catNorm && POPULAR_BRAND_RANK[catNorm]) {
    const r = POPULAR_BRAND_RANK[catNorm].get(nb);
    if (r) return r;
  }
  const g = GLOBAL_POPULAR_BRANDS.get(nb);
  return g ? 500 + g : 5000;
}

function sortBrandsByPopularity(entries, catNorm) {
  return entries.sort((a, b) => {
    const pa = getBrandPriority(catNorm, a.marca);
    const pb = getBrandPriority(catNorm, b.marca);
    const aPop = pa < 5000;
    const bPop = pb < 5000;
    if (aPop && !bPop) return -1;
    if (!aPop && bPop) return 1;
    if (aPop && bPop && pa !== pb) return pa - pb;
    if (pa === 99999 && pb !== 99999) return 1;
    if (pb === 99999 && pa !== 99999) return -1;
    return b.total - a.total || a.marca.localeCompare(b.marca);
  });
}

const CATEGORY_TYPES = Object.fromEntries(
  Object.entries(RAW_CATEGORY_TYPES).map(([cat, defs]) => [
    cat,
    defs.map((d) => ({
      ...d,
      regexes: compileTerms(d.terms),
      excludeRegexes: d.excludeTerms ? compileTerms(d.excludeTerms) : [],
    })),
  ])
);

function matchesTypeEntry(item, typeEntry) {
  if (typeEntry.excludeRegexes && typeEntry.excludeRegexes.some((rx) => rx.test(item._normName))) {
    return false;
  }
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

  const brands = sortBrandsByPopularity(
    Array.from(counts.entries()).map(([marca, total]) => ({ marca, total })),
    catNorm
  ).slice(0, 30);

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

    // Strong type-first relevance (e.g. searching "arroz" or "shampoo" puts real flagship brands first)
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
    const brandPrio = getBrandPriority(item._normCat, item.marca);
    if (brandPrio < 500) score += 32;
    else if (brandPrio < 5000) score += 14;

    matchesBeforeBrand.push({ score, item });
  }

  // Compute dynamic brand facets from all matching items (before brand filter)
  const brandCounts = new Map();
  for (let i = 0; i < matchesBeforeBrand.length; i++) {
    const b = matchesBeforeBrand[i].item.marca || 'Genérica';
    brandCounts.set(b, (brandCounts.get(b) || 0) + 1);
  }
  const brands = sortBrandsByPopularity(
    Array.from(brandCounts.entries()).map(([marca, total]) => ({ marca, total })),
    catNorm
  ).slice(0, 24);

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
      const ba = getBrandPriority(a.item._normCat, a.item.marca);
      const bb = getBrandPriority(b.item._normCat, b.item.marca);
      if (ba !== bb) return ba - bb;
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

// =========================================================================
// Ultra-Lightweight Native Landing Analytics (/api/analytics/event)
// Zero extra dependencies · Non-blocking 204 · Atomic daily Firestore counters
// =========================================================================
const firebaseCfg = (() => {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf-8')
    );
  } catch {
    return {};
  }
})();

const ANALYTICS_PROJECT_ID =
  process.env.GOOGLE_CLOUD_PROJECT || firebaseCfg.projectId || 'kempt-surf-z3zd3';
const ANALYTICS_DATABASE_ID = firebaseCfg.firestoreDatabaseId || 'apptiendo-db';
const ALLOWED_VERTICALS = new Set(['tienda', 'moda', 'comidas_rapidas', 'restaurante']);
const ALLOWED_PLANS = new Set(['basico', 'pro', 'top']);
const BOT_UA_REGEX = /bot|crawler|spider|slurp|facebookexternalhit|whatsapp|headless|curl|wget|pingdom|uptime|lighthouse|pagespeed/i;

// Simple in-memory IP sliding-window rate limiter (max 35 events / 5 min per IP)
const analyticsRateMap = new Map();
function allowAnalyticsIp(ip) {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  if (analyticsRateMap.size > 4000) {
    for (const [k, entry] of analyticsRateMap) {
      if (now - entry.start > windowMs) analyticsRateMap.delete(k);
    }
  }
  const entry = analyticsRateMap.get(ip);
  if (!entry || now - entry.start > windowMs) {
    analyticsRateMap.set(ip, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= 35) return false;
  entry.count += 1;
  return true;
}

// Cached Cloud Run metadata server OAuth2 token for Firestore REST API
let cachedGcpToken = { token: '', expiresAt: 0 };
async function getGcpAccessToken() {
  if (cachedGcpToken.token && Date.now() < cachedGcpToken.expiresAt) {
    return cachedGcpToken.token;
  }
  if (!process.env.K_SERVICE && !process.env.GCP_METADATA_ENABLED) {
    return '';
  }
  try {
    const resp = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(2000) }
    );
    if (!resp.ok) return '';
    const data = await resp.json();
    if (data?.access_token) {
      const ttlMs = Math.max(60, Number(data.expires_in || 1800) - 90) * 1000;
      cachedGcpToken = { token: data.access_token, expiresAt: Date.now() + ttlMs };
      return data.access_token;
    }
  } catch {
    // Ignore metadata failures outside Cloud Run
  }
  return '';
}

function getBogotaDateId(now = new Date()) {
  // Colombia is permanently UTC-5 (no DST)
  const bogota = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  const y = bogota.getUTCFullYear();
  const m = String(bogota.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bogota.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function flushAnalyticsToFirestore(eventPayload) {
  const token = await getGcpAccessToken();
  if (!token) return;

  const nowIso = new Date().toISOString();
  const dayId = getBogotaDateId();
  const docBase = `projects/${ANALYTICS_PROJECT_ID}/databases/${ANALYTICS_DATABASE_ID}/documents`;
  const dayDocName = `${docBase}/analitica_inicio/${dayId}`;

  const increments = [];
  const addInc = (fieldPath) =>
    increments.push({ fieldPath, increment: { integerValue: '1' } });

  const { type, device, isNewDaily, vertical, plan, nombre, negocio, diasPrueba } = eventPayload;
  const safeDevice = device === 'mobile' ? 'mobile' : 'desktop';
  const safeVertical = ALLOWED_VERTICALS.has(vertical) ? vertical : '';
  const safePlan = ALLOWED_PLANS.has(plan) ? plan : '';

  if (type === 'page_view') {
    addInc('visitas');
    addInc(safeDevice === 'mobile' ? 'visitasMovil' : 'visitasDesktop');
    if (isNewDaily) addInc('unicos');
  } else if (type === 'mission_open') {
    addInc('quienesSomos');
  } else if (type === 'plan_click') {
    addInc('exploroPlanes');
    if (safePlan) addInc(`plan_${safePlan}`);
  } else if (type === 'vertical_click') {
    if (safeVertical) addInc(`rubro_${safeVertical}`);
  } else if (type === 'trial_open') {
    addInc('abrioPrueba');
  } else if (type === 'whatsapp_lead') {
    addInc('envioWhatsapp');
    if (safeVertical) addInc(`rubro_${safeVertical}`);
    if (safePlan) addInc(`plan_${safePlan}`);
  } else {
    return;
  }

  if (increments.length === 0) return;

  const writes = [
    {
      update: {
        name: dayDocName,
        fields: {
          date: { stringValue: dayId },
          updatedAt: { stringValue: nowIso },
        },
      },
      updateMask: { fieldPaths: ['date', 'updatedAt'] },
      updateTransforms: increments,
    },
  ];

  // Store compact sanitized trial lead record when user clicks WhatsApp CTA
  if (type === 'whatsapp_lead' && nombre && negocio) {
    const leadId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const cleanName = String(nombre).trim().slice(0, 50);
    const cleanStore = String(negocio).trim().slice(0, 70);
    const safeDays = Math.min(30, Math.max(1, Math.round(Number(diasPrueba) || 1)));
    writes.push({
      update: {
        name: `${docBase}/analitica_leads/${leadId}`,
        fields: {
          nombre: { stringValue: cleanName },
          negocio: { stringValue: cleanStore },
          rubro: { stringValue: safeVertical || 'tienda' },
          plan: { stringValue: safePlan || 'top' },
          diasPrueba: { integerValue: String(safeDays) },
          device: { stringValue: safeDevice },
          createdAt: { stringValue: nowIso },
        },
      },
    });
  }

  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${ANALYTICS_PROJECT_ID}/databases/${ANALYTICS_DATABASE_ID}/documents:commit`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ writes }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      console.warn('[analytics] Firestore commit non-200:', resp.status, errTxt.slice(0, 200));
    }
  } catch (err) {
    console.warn('[analytics] Firestore commit error:', err?.message || err);
  }
}

app.post('/api/analytics/event', (req, res) => {
  // Always return 204 immediately so tracking NEVER blocks the browser
  res.status(204).end();

  try {
    const ua = String(req.headers['user-agent'] || '');
    if (!ua || BOT_UA_REGEX.test(ua)) return;

    const fwd = String(req.headers['x-forwarded-for'] || '');
    const ip = (fwd.split(',')[0] || req.socket?.remoteAddress || 'unknown').trim();
    if (!allowAnalyticsIp(ip)) return;

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (!body.type || typeof body.type !== 'string') return;

    // Fire-and-forget async commit to Firestore
    void flushAnalyticsToFirestore(body);
  } catch {
    // Never throw from analytics handler
  }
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
