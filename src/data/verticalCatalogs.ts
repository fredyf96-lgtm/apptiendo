import type { BusinessVertical, InventoryItemType } from '../types';

export interface SuggestedCatalogItem {
  codigo: string;
  nombre: string;
  categoria: string;
  tamano: string;
  precioVenta: number;
  precioCosto: number;
  tipoItem: InventoryItemType;
  stockSugerido: number;
  stockMinimo: number;
  /** Optional size curve for Moda / Pijamas (e.g. ['S', 'M', 'L', 'XL']) */
  tallas?: string[];
  /** Optional starter flag for 1-click starter pack load */
  starter?: boolean;
}

/**
 * 36 estilos de pijamas de mayor rotación en Bogotá (clima frío y uso diario).
 * Sin marca ni proveedor por defecto: cada negocio puede editarlos o completarlos
 * luego desde Inventario si lo desea.
 */
export const MODA_PIJAMAS_CATALOG: SuggestedCatalogItem[] = [
  // 1. PIJAMAS TÉRMICAS Y POLAR (10 — #1 en clima frío de Bogotá)
  {
    codigo: 'PIJ-TERM-01',
    nombre: 'Pijama Térmica Polar Fleece Mujer 2 Piezas',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: 'Pantalón + Buso manga larga',
    precioVenta: 68000,
    precioCosto: 39000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-TERM-02',
    nombre: 'Pijama Térmica Peluche Borrego Suave Mujer',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: 'Pantalón + Buso peluche',
    precioVenta: 78000,
    precioCosto: 45000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-TERM-03',
    nombre: 'Pijama Térmica Piel de Durazno Manga Larga',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: '2 piezas · Tacto suave',
    precioVenta: 62000,
    precioCosto: 35000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-TERM-04',
    nombre: 'Pijama Térmica Estampada Ositos / Corazones',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: '2 piezas · Polar liviana',
    precioVenta: 65000,
    precioCosto: 37000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-TERM-05',
    nombre: 'Pijama Térmica Cuadros Escoceses Clásica',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: '2 piezas · Pantalón largo',
    precioVenta: 66000,
    precioCosto: 38000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-TERM-06',
    nombre: 'Pijama Térmica Pantalón Jogger Mujer',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: 'Puño ajustado · Clima frío',
    precioVenta: 70000,
    precioCosto: 40000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-TERM-07',
    nombre: 'Pijama Enteriza Térmica Kigurumi con Capota',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: 'Enterizo completo',
    precioVenta: 85000,
    precioCosto: 49000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L'],
  },
  {
    codigo: 'PIJ-TERM-08',
    nombre: 'Pijama Térmica Francés Gruesa Invierno',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: '2 piezas · Doble abrigo',
    precioVenta: 74000,
    precioCosto: 43000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-TERM-09',
    nombre: 'Pijama Térmica Camisera Botones Polar',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: 'Camisa botones + Pantalón',
    precioVenta: 76000,
    precioCosto: 44000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-TERM-10',
    nombre: 'Pijama Térmica Unicolor Minimalista Mujer',
    categoria: 'PIJAMAS TÉRMICAS',
    tamano: '2 piezas · Lisa',
    precioVenta: 64000,
    precioCosto: 36000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },

  // 2. PIJAMAS ALGODÓN MUJER (8 — uso diario todo el año)
  {
    codigo: 'PIJ-ALG-01',
    nombre: 'Pijama Algodón 2 Piezas Pantalón Largo',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: 'Camiseta + Pantalón',
    precioVenta: 56000,
    precioCosto: 32000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-ALG-02',
    nombre: 'Pijama Algodón Camisera Botones Manga Larga',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: 'Camisa botones + Pantalón',
    precioVenta: 64000,
    precioCosto: 37000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-ALG-03',
    nombre: 'Pijama Algodón 2 Piezas Corta (Blusa + Short)',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: 'Manga corta + Short',
    precioVenta: 46000,
    precioCosto: 26000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['XS', 'S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-ALG-04',
    nombre: 'Pijama Algodón 3 Piezas (Blusa + Short + Pantalón)',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: 'Set 3 piezas versátil',
    precioVenta: 75000,
    precioCosto: 43000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-ALG-05',
    nombre: 'Pijama Algodón Pantalón Capri 3/4',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: 'Blusa + Pantalón capri',
    precioVenta: 52000,
    precioCosto: 29000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-ALG-06',
    nombre: 'Pijama Algodón Estampada Flores / Personajes',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: '2 piezas · Estampada',
    precioVenta: 54000,
    precioCosto: 31000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-ALG-07',
    nombre: 'Pijama Algodón Materna / Lactancia Botones',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: 'Abertura lactancia',
    precioVenta: 68000,
    precioCosto: 39000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-ALG-08',
    nombre: 'Batola Algodón Manga Corta / Camisón',
    categoria: 'PIJAMAS ALGODÓN',
    tamano: '1 pieza · Cómoda',
    precioVenta: 42000,
    precioCosto: 24000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },

  // 3. PIJAMAS SATÍN Y SEDA (6 — regalo y boutique)
  {
    codigo: 'PIJ-SAT-01',
    nombre: 'Pijama Satín Camisera Pantalón Largo',
    categoria: 'PIJAMAS SATÍN',
    tamano: 'Camisa botones + Pantalón',
    precioVenta: 72000,
    precioCosto: 42000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['XS', 'S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-SAT-02',
    nombre: 'Pijama Satín 2 Piezas Corta (Tiras + Short)',
    categoria: 'PIJAMAS SATÍN',
    tamano: 'Top tiras + Short',
    precioVenta: 55000,
    precioCosto: 31000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['XS', 'S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-SAT-03',
    nombre: 'Pijama Satín Manga Corta con Botones',
    categoria: 'PIJAMAS SATÍN',
    tamano: '2 piezas · Short o pantalón',
    precioVenta: 62000,
    precioCosto: 36000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-SAT-04',
    nombre: 'Pijama Satín 3 Piezas con Bata Kimono',
    categoria: 'PIJAMAS SATÍN',
    tamano: 'Top + Short + Bata',
    precioVenta: 95000,
    precioCosto: 56000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-SAT-05',
    nombre: 'Batola Satín con Detalle en Encaje',
    categoria: 'PIJAMAS SATÍN',
    tamano: '1 pieza · Tiras ajustables',
    precioVenta: 52000,
    precioCosto: 30000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L'],
  },
  {
    codigo: 'PIJ-SAT-06',
    nombre: 'Pijama Pareja Dúo (Hombre + Mujer)',
    categoria: 'PIJAMAS SATÍN',
    tamano: 'Set pareja coordinado',
    precioVenta: 128000,
    precioCosto: 76000,
    tipoItem: 'producto',
    stockSugerido: 2,
    stockMinimo: 1,
    tallas: ['S', 'M', 'L', 'XL'],
  },

  // 4. PIJAMAS HOMBRE (5 — clásico Bogotá)
  {
    codigo: 'PIJ-HOM-01',
    nombre: 'Pijama Térmica Hombre Polar Manga Larga',
    categoria: 'PIJAMAS HOMBRE',
    tamano: 'Buso + Pantalón térmico',
    precioVenta: 72000,
    precioCosto: 42000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL', 'XXL'],
    starter: true,
  },
  {
    codigo: 'PIJ-HOM-02',
    nombre: 'Pijama Hombre Pantalón Cuadros Franela',
    categoria: 'PIJAMAS HOMBRE',
    tamano: 'Camiseta + Pantalón cuadros',
    precioVenta: 66000,
    precioCosto: 38000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL', 'XXL'],
  },
  {
    codigo: 'PIJ-HOM-03',
    nombre: 'Pijama Algodón Hombre Pantalón Largo',
    categoria: 'PIJAMAS HOMBRE',
    tamano: '2 piezas · Algodón suave',
    precioVenta: 62000,
    precioCosto: 36000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL', 'XXL'],
  },
  {
    codigo: 'PIJ-HOM-04',
    nombre: 'Pijama Hombre 2 Piezas Corta (Camiseta + Short)',
    categoria: 'PIJAMAS HOMBRE',
    tamano: 'Camiseta + Pantaloneta',
    precioVenta: 52000,
    precioCosto: 30000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-HOM-05',
    nombre: 'Pantalón Pijama Hombre Suelto Cuadros / Algodón',
    categoria: 'PIJAMAS HOMBRE',
    tamano: 'Solo pantalón · Con bolsillos',
    precioVenta: 38000,
    precioCosto: 21000,
    tipoItem: 'producto',
    stockSugerido: 4,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },

  // 5. PIJAMAS INFANTIL Y JUVENIL (4)
  {
    codigo: 'PIJ-INF-01',
    nombre: 'Pijama Térmica Polar Niña Estampada',
    categoria: 'PIJAMAS INFANTIL',
    tamano: '2 piezas · Clima frío',
    precioVenta: 48000,
    precioCosto: 27000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['4', '6', '8', '10', '12', '14'],
  },
  {
    codigo: 'PIJ-INF-02',
    nombre: 'Pijama Térmica Polar Niño Estampada',
    categoria: 'PIJAMAS INFANTIL',
    tamano: '2 piezas · Clima frío',
    precioVenta: 48000,
    precioCosto: 27000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['4', '6', '8', '10', '12', '14'],
  },
  {
    codigo: 'PIJ-INF-03',
    nombre: 'Pijama Algodón Infantil 2 Piezas Manga Larga',
    categoria: 'PIJAMAS INFANTIL',
    tamano: '2 piezas · Algodón',
    precioVenta: 42000,
    precioCosto: 24000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['4', '6', '8', '10', '12', '14'],
  },
  {
    codigo: 'PIJ-INF-04',
    nombre: 'Pijama Juvenil Pantalón Jogger Suave',
    categoria: 'PIJAMAS INFANTIL',
    tamano: '2 piezas · Juvenil',
    precioVenta: 54000,
    precioCosto: 31000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['XS', 'S', 'M', 'L'],
  },

  // 6. BATAS Y COMPLEMENTOS DE DESCANSO (3 — altísima rotación en Bogotá)
  {
    codigo: 'PIJ-BAT-01',
    nombre: 'Bata Levantadora Polar Gruesa con Capota',
    categoria: 'BATAS Y DESCANSO',
    tamano: 'Con cinturón y bolsillos',
    precioVenta: 82000,
    precioCosto: 48000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
    starter: true,
  },
  {
    codigo: 'PIJ-BAT-02',
    nombre: 'Bata Levantadora Peluche Larga Mujer',
    categoria: 'BATAS Y DESCANSO',
    tamano: 'Abrigo extra suave',
    precioVenta: 88000,
    precioCosto: 52000,
    tipoItem: 'producto',
    stockSugerido: 3,
    stockMinimo: 2,
    tallas: ['S', 'M', 'L', 'XL'],
  },
  {
    codigo: 'PIJ-BAT-03',
    nombre: 'Pantuflas / Medias Térmicas Antideslizantes',
    categoria: 'BATAS Y DESCANSO',
    tamano: 'Talla única',
    precioVenta: 24000,
    precioCosto: 13000,
    tipoItem: 'producto',
    stockSugerido: 6,
    stockMinimo: 3,
    tallas: ['Única'],
  },
];

/**
 * Comidas Rápidas: 30 platos/bebidas más comunes en Colombia
 */
export const COMIDAS_PLATOS_CATALOG: SuggestedCatalogItem[] = [
  // HAMBURGUESAS
  { codigo: 'CR-HAM-01', nombre: 'Hamburguesa Clásica Artesanal', categoria: 'HAMBURGUESAS', tamano: '150 g res + queso', precioVenta: 16000, precioCosto: 7500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-HAM-02', nombre: 'Hamburguesa Especial con Tocineta', categoria: 'HAMBURGUESAS', tamano: '150 g + tocineta + queso', precioVenta: 21000, precioCosto: 9800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-HAM-03', nombre: 'Hamburguesa Doble Carne y Queso', categoria: 'HAMBURGUESAS', tamano: '300 g res + doble queso', precioVenta: 24000, precioCosto: 11800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-HAM-04', nombre: 'Hamburguesa de Pollo Crispy', categoria: 'HAMBURGUESAS', tamano: 'Pechuga apanada + queso', precioVenta: 17000, precioCosto: 8000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-HAM-05', nombre: 'Hamburguesa Todoterreno', categoria: 'HAMBURGUESAS', tamano: 'Carne + pollo + tocineta + huevo', precioVenta: 27000, precioCosto: 13500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // PERROS CALIENTES
  { codigo: 'CR-PER-01', nombre: 'Perro Caliente Sencillo', categoria: 'PERROS CALIENTES', tamano: 'Salchicha + queso + papa', precioVenta: 11000, precioCosto: 5000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-PER-02', nombre: 'Perro Caliente Especial con Tocineta', categoria: 'PERROS CALIENTES', tamano: 'Salchicha americana + tocineta + queso', precioVenta: 16000, precioCosto: 7600, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-PER-03', nombre: 'Perro Suizo Gratinado', categoria: 'PERROS CALIENTES', tamano: 'Salchicha suiza + doble queso', precioVenta: 18000, precioCosto: 8800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-PER-04', nombre: 'Choriperro Especial', categoria: 'PERROS CALIENTES', tamano: 'Chorizo santarrosano + queso', precioVenta: 16500, precioCosto: 8000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // SALCHIPAPAS
  { codigo: 'CR-SAL-01', nombre: 'Salchipapa Sencilla', categoria: 'SALCHIPAPAS', tamano: 'Personal', precioVenta: 13000, precioCosto: 5800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-SAL-02', nombre: 'Salchipapa Especial (Queso + Maíz + Pollo)', categoria: 'SALCHIPAPAS', tamano: 'Personal grande', precioVenta: 20000, precioCosto: 9500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-SAL-03', nombre: 'Salchipapa Gratinada para Compartir (2 pers.)', categoria: 'SALCHIPAPAS', tamano: 'Para 2 personas', precioVenta: 34000, precioCosto: 16000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-SAL-04', nombre: 'Porción Papas a la Francesa', categoria: 'SALCHIPAPAS', tamano: 'Porción personal', precioVenta: 8000, precioCosto: 3200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // PIZZAS Y AREPAS
  { codigo: 'CR-ARE-01', nombre: 'Arepa Rellena Mixta (Carne + Pollo + Queso)', categoria: 'PIZZAS Y AREPAS', tamano: 'Unidad grande', precioVenta: 15000, precioCosto: 7200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-ARE-02', nombre: 'Arepa con Queso Doble Crema', categoria: 'PIZZAS Y AREPAS', tamano: 'Asada con mantequilla', precioVenta: 7000, precioCosto: 3000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-ARE-03', nombre: 'Porción Pizza Hawaiana / Pollo Champiñón', categoria: 'PIZZAS Y AREPAS', tamano: 'Porción grande', precioVenta: 9000, precioCosto: 4000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-ARE-04', nombre: 'Patacón Relleno Mixto', categoria: 'PIZZAS Y AREPAS', tamano: 'Carne + pollo + queso + hogao', precioVenta: 18000, precioCosto: 8600, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-ARE-05', nombre: 'Empanada de Carne / Pollo', categoria: 'PIZZAS Y AREPAS', tamano: 'Unidad + ají', precioVenta: 3500, precioCosto: 1500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // COMBOS
  { codigo: 'CR-COM-01', nombre: 'Combo Hamburguesa Clásica + Papas + Gaseosa', categoria: 'COMBOS', tamano: 'Combo personal', precioVenta: 22000, precioCosto: 10500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'CR-COM-02', nombre: 'Combo Perro Especial + Papas + Gaseosa', categoria: 'COMBOS', tamano: 'Combo personal', precioVenta: 21000, precioCosto: 10000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-COM-03', nombre: 'Combo Doble Carne + Papas + Gaseosa', categoria: 'COMBOS', tamano: 'Combo grande', precioVenta: 29000, precioCosto: 14200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-COM-04', nombre: 'Combo Alitas BBQ x8 + Papas Francesas', categoria: 'COMBOS', tamano: '8 alitas + papas', precioVenta: 26000, precioCosto: 12800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // ADICIONES
  { codigo: 'CR-ADI-01', nombre: 'Adición Queso Gratinado', categoria: 'ADICIONES', tamano: 'Porción', precioVenta: 4500, precioCosto: 2000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-ADI-02', nombre: 'Adición Tocineta Ahumada', categoria: 'ADICIONES', tamano: 'Porción', precioVenta: 5000, precioCosto: 2300, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-ADI-03', nombre: 'Adición Carne / Pollo Desmechado', categoria: 'ADICIONES', tamano: 'Porción', precioVenta: 6500, precioCosto: 3200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // BEBIDAS
  { codigo: 'CR-BEB-01', nombre: 'Gaseosa Personal 400 ml', categoria: 'BEBIDAS', tamano: '400 ml', precioVenta: 4000, precioCosto: 2300, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 10, starter: true },
  { codigo: 'CR-BEB-02', nombre: 'Gaseosa Familiar 1.5 L', categoria: 'BEBIDAS', tamano: '1.5 L', precioVenta: 8500, precioCosto: 5200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 6 },
  { codigo: 'CR-BEB-03', nombre: 'Limonada Natural / Cerezada', categoria: 'BEBIDAS', tamano: 'Vaso 16 oz', precioVenta: 6500, precioCosto: 2200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-BEB-04', nombre: 'Jugo Natural en Agua / Leche', categoria: 'BEBIDAS', tamano: 'Vaso 16 oz', precioVenta: 7500, precioCosto: 2800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'CR-BEB-05', nombre: 'Agua Botella 600 ml', categoria: 'BEBIDAS', tamano: '600 ml', precioVenta: 3000, precioCosto: 1200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 10 },
];

/**
 * Comidas Rápidas: 24 insumos esenciales de cocina para conteo físico
 */
export const COMIDAS_INSUMOS_CATALOG: SuggestedCatalogItem[] = [
  { codigo: 'INS-CR-01', nombre: 'Carne Molida para Hamburguesa', categoria: 'CARNES Y PROTEÍNAS', tamano: 'kg', precioVenta: 0, precioCosto: 26000, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },
  { codigo: 'INS-CR-02', nombre: 'Pechuga de Pollo', categoria: 'CARNES Y PROTEÍNAS', tamano: 'kg', precioVenta: 0, precioCosto: 18500, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },
  { codigo: 'INS-CR-03', nombre: 'Salchicha Americana / Perro', categoria: 'CARNES Y PROTEÍNAS', tamano: 'paquete x12', precioVenta: 0, precioCosto: 19000, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2, starter: true },
  { codigo: 'INS-CR-04', nombre: 'Tocineta Ahumada Tajada', categoria: 'CARNES Y PROTEÍNAS', tamano: 'kg', precioVenta: 0, precioCosto: 34000, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2, starter: true },
  { codigo: 'INS-CR-05', nombre: 'Chorizo Santarrosano', categoria: 'CARNES Y PROTEÍNAS', tamano: 'paquete x10', precioVenta: 0, precioCosto: 22000, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2 },
  { codigo: 'INS-CR-06', nombre: 'Huevos AA', categoria: 'CARNES Y PROTEÍNAS', tamano: 'cubeta x30', precioVenta: 0, precioCosto: 17500, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2 },

  { codigo: 'INS-CR-07', nombre: 'Queso Doble Crema Tajado', categoria: 'LÁCTEOS Y QUESOS', tamano: 'kg', precioVenta: 0, precioCosto: 24000, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 3, starter: true },
  { codigo: 'INS-CR-08', nombre: 'Queso Mozzarella Rallado', categoria: 'LÁCTEOS Y QUESOS', tamano: 'kg', precioVenta: 0, precioCosto: 26000, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2, starter: true },
  { codigo: 'INS-CR-09', nombre: 'Mantequilla / Margarina Cocina', categoria: 'LÁCTEOS Y QUESOS', tamano: 'kg', precioVenta: 0, precioCosto: 14000, tipoItem: 'insumo', stockSugerido: 3, stockMinimo: 1 },

  { codigo: 'INS-CR-10', nombre: 'Pan Brioche Hamburguesa', categoria: 'PAN Y HARINAS', tamano: 'paquete x12', precioVenta: 0, precioCosto: 15000, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },
  { codigo: 'INS-CR-11', nombre: 'Pan Perro Caliente', categoria: 'PAN Y HARINAS', tamano: 'paquete x12', precioVenta: 0, precioCosto: 12000, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 3, starter: true },
  { codigo: 'INS-CR-12', nombre: 'Arepa de Maíz Blanca', categoria: 'PAN Y HARINAS', tamano: 'paquete x10', precioVenta: 0, precioCosto: 7500, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-CR-13', nombre: 'Papa Ripio / Fosforito', categoria: 'PAN Y HARINAS', tamano: 'bolsa 1 kg', precioVenta: 0, precioCosto: 14500, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2 },

  { codigo: 'INS-CR-14', nombre: 'Papa Prefrita a la Francesa', categoria: 'PAPAS Y CONGELADOS', tamano: 'bolsa 2.5 kg', precioVenta: 0, precioCosto: 22000, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },
  { codigo: 'INS-CR-15', nombre: 'Maíz Tierno Desgranado', categoria: 'PAPAS Y CONGELADOS', tamano: 'kg', precioVenta: 0, precioCosto: 11500, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2 },
  { codigo: 'INS-CR-16', nombre: 'Alitas de Pollo Congeladas', categoria: 'PAPAS Y CONGELADOS', tamano: 'kg', precioVenta: 0, precioCosto: 17000, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2 },

  { codigo: 'INS-CR-17', nombre: 'Tomate Chonto', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 4800, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-CR-18', nombre: 'Cebolla Cabezona', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 4200, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-CR-19', nombre: 'Lechuga Batavia', categoria: 'VERDURAS Y FRUTAS', tamano: 'unidad', precioVenta: 0, precioCosto: 3500, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-CR-20', nombre: 'Limón Tahití', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 5500, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2 },

  { codigo: 'INS-CR-21', nombre: 'Aceite Vegetal Freidora', categoria: 'SALSAS Y ACEITES', tamano: 'galón 3 L', precioVenta: 0, precioCosto: 29000, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2, starter: true },
  { codigo: 'INS-CR-22', nombre: 'Salsas Base (Tomate / Mayonesa / Piña / BBQ)', categoria: 'SALSAS Y ACEITES', tamano: 'bolsa 1 kg', precioVenta: 0, precioCosto: 11000, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },

  { codigo: 'INS-CR-23', nombre: 'Cajas Hamburguesa / Salchipapa', categoria: 'EMPAQUES', tamano: 'paquete x50', precioVenta: 0, precioCosto: 18000, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2, starter: true },
  { codigo: 'INS-CR-24', nombre: 'Vasos, Pitillos y Servilletas', categoria: 'EMPAQUES', tamano: 'paquete x100', precioVenta: 0, precioCosto: 12000, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2 },
];

/**
 * Restaurante y Bar: 28 platos/bebidas más comunes en Colombia
 */
export const RESTAURANTE_PLATOS_CATALOG: SuggestedCatalogItem[] = [
  // MENÚ DEL DÍA
  { codigo: 'RES-DIA-01', nombre: 'Almuerzo Ejecutivo del Día', categoria: 'MENÚ DEL DÍA', tamano: 'Sopa + seco + jugo', precioVenta: 16000, precioCosto: 7500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-DIA-02', nombre: 'Sopa del Día (Ajiaco / Sancocho / Mondongo)', categoria: 'MENÚ DEL DÍA', tamano: 'Porción completa', precioVenta: 14000, precioCosto: 6200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-DIA-03', nombre: 'Bandeja Ejecutiva con Pechuga', categoria: 'MENÚ DEL DÍA', tamano: 'Plato completo + jugo', precioVenta: 18000, precioCosto: 8500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-DIA-04', nombre: 'Bandeja Ejecutiva con Carne Asada', categoria: 'MENÚ DEL DÍA', tamano: 'Plato completo + jugo', precioVenta: 19000, precioCosto: 9200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // PLATOS FUERTES
  { codigo: 'RES-FUE-01', nombre: 'Bandeja Paisa Tradicional', categoria: 'PLATOS FUERTES', tamano: 'Plato completo', precioVenta: 34000, precioCosto: 16500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-FUE-02', nombre: 'Ajiaco Santafereño Completo', categoria: 'PLATOS FUERTES', tamano: 'Con pollo, arroz y aguacate', precioVenta: 28000, precioCosto: 12800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-FUE-03', nombre: 'Mojarra Frita con Patacón y Arroz', categoria: 'PLATOS FUERTES', tamano: 'Mojarra 500 g', precioVenta: 32000, precioCosto: 15500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-FUE-04', nombre: 'Pechuga a la Plancha / Gratinada', categoria: 'PLATOS FUERTES', tamano: '250 g + acompañamientos', precioVenta: 26000, precioCosto: 11800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-FUE-05', nombre: 'Sobrebarriga en Salsa Criolla', categoria: 'PLATOS FUERTES', tamano: 'Con papa y arroz', precioVenta: 30000, precioCosto: 14200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-FUE-06', nombre: 'Arroz con Pollo Tradicional', categoria: 'PLATOS FUERTES', tamano: 'Con papa a la francesa', precioVenta: 24000, precioCosto: 10800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // PARRILLA Y ASADOS
  { codigo: 'RES-PAR-01', nombre: 'Churrasco Argentino 300 g', categoria: 'PARRILLA Y ASADOS', tamano: '300 g + papa + ensalada', precioVenta: 38000, precioCosto: 18500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-PAR-02', nombre: 'Punta de Anca a la Parrilla', categoria: 'PARRILLA Y ASADOS', tamano: '300 g + chimichurri', precioVenta: 42000, precioCosto: 21000, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-PAR-03', nombre: 'Costillas BBQ a la Parrilla', categoria: 'PARRILLA Y ASADOS', tamano: '400 g + papas', precioVenta: 36000, precioCosto: 17200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-PAR-04', nombre: 'Carne Asada Tradicional', categoria: 'PARRILLA Y ASADOS', tamano: '250 g + arepa + papa', precioVenta: 30000, precioCosto: 14500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-PAR-05', nombre: 'Picada Mixta para 2 Personas', categoria: 'PARRILLA Y ASADOS', tamano: 'Res + cerdo + chorizo + papa', precioVenta: 48000, precioCosto: 23500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // ENTRADAS
  { codigo: 'RES-ENT-01', nombre: 'Patacones con Hogao y Guacamole', categoria: 'ENTRADAS', tamano: 'Porción x4', precioVenta: 14000, precioCosto: 5500, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-ENT-02', nombre: 'Empanadas con Ají x4', categoria: 'ENTRADAS', tamano: 'Porción x4', precioVenta: 12000, precioCosto: 4800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-ENT-03', nombre: 'Chorizo con Arepa y Limón', categoria: 'ENTRADAS', tamano: 'Porción personal', precioVenta: 15000, precioCosto: 6800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-ENT-04', nombre: 'Papas Criollas con Guacamole', categoria: 'ENTRADAS', tamano: 'Porción', precioVenta: 12000, precioCosto: 4600, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // BEBIDAS Y JUGOS
  { codigo: 'RES-BEB-01', nombre: 'Limonada Natural / de Coco', categoria: 'BEBIDAS Y JUGOS', tamano: 'Vaso 16 oz', precioVenta: 8000, precioCosto: 2800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5, starter: true },
  { codigo: 'RES-BEB-02', nombre: 'Jugo Natural en Agua / Leche', categoria: 'BEBIDAS Y JUGOS', tamano: 'Vaso 16 oz', precioVenta: 7500, precioCosto: 2600, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-BEB-03', nombre: 'Gaseosa Personal', categoria: 'BEBIDAS Y JUGOS', tamano: '350 ml / 400 ml', precioVenta: 4500, precioCosto: 2300, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 10 },
  { codigo: 'RES-BEB-04', nombre: 'Jarra de Limonada', categoria: 'BEBIDAS Y JUGOS', tamano: '1.5 L para mesa', precioVenta: 18000, precioCosto: 5800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
  { codigo: 'RES-BEB-05', nombre: 'Café Tinto / Aromática', categoria: 'BEBIDAS Y JUGOS', tamano: 'Pocillo', precioVenta: 3500, precioCosto: 900, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },

  // CERVEZAS Y COCTELES
  { codigo: 'RES-CER-01', nombre: 'Cerveza Nacional (Poker / Águila)', categoria: 'CERVEZAS Y COCTELES', tamano: '330 ml', precioVenta: 6000, precioCosto: 3200, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 12, starter: true },
  { codigo: 'RES-CER-02', nombre: 'Cerveza Club Colombia', categoria: 'CERVEZAS Y COCTELES', tamano: '330 ml', precioVenta: 7500, precioCosto: 3900, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 12 },
  { codigo: 'RES-CER-03', nombre: 'Cerveza Corona / Importada', categoria: 'CERVEZAS Y COCTELES', tamano: '355 ml', precioVenta: 11000, precioCosto: 5800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 8 },
  { codigo: 'RES-CER-04', nombre: 'Michelada / Coctel de la Casa', categoria: 'CERVEZAS Y COCTELES', tamano: 'Vaso preparado', precioVenta: 12000, precioCosto: 4800, tipoItem: 'plato', stockSugerido: 99, stockMinimo: 5 },
];

/**
 * Restaurante y Bar: 24 insumos esenciales de cocina para conteo físico
 */
export const RESTAURANTE_INSUMOS_CATALOG: SuggestedCatalogItem[] = [
  { codigo: 'INS-RS-01', nombre: 'Carne de Res (Churrasco / Punta de Anca)', categoria: 'CARNES Y PESCADOS', tamano: 'kg', precioVenta: 0, precioCosto: 34000, tipoItem: 'insumo', stockSugerido: 10, stockMinimo: 4, starter: true },
  { codigo: 'INS-RS-02', nombre: 'Pechuga de Pollo', categoria: 'CARNES Y PESCADOS', tamano: 'kg', precioVenta: 0, precioCosto: 18500, tipoItem: 'insumo', stockSugerido: 10, stockMinimo: 4, starter: true },
  { codigo: 'INS-RS-03', nombre: 'Costilla / Lomo de Cerdo', categoria: 'CARNES Y PESCADOS', tamano: 'kg', precioVenta: 0, precioCosto: 24000, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },
  { codigo: 'INS-RS-04', nombre: 'Mojarra / Pescado Fresco', categoria: 'CARNES Y PESCADOS', tamano: 'kg', precioVenta: 0, precioCosto: 22000, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-RS-05', nombre: 'Chorizo y Chicharrón', categoria: 'CARNES Y PESCADOS', tamano: 'kg', precioVenta: 0, precioCosto: 26000, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },

  { codigo: 'INS-RS-06', nombre: 'Arroz Blanco', categoria: 'ARROZ Y GRANOS', tamano: 'arroba / kg', precioVenta: 0, precioCosto: 4800, tipoItem: 'insumo', stockSugerido: 25, stockMinimo: 8, starter: true },
  { codigo: 'INS-RS-07', nombre: 'Fríjol Bola Roja', categoria: 'ARROZ Y GRANOS', tamano: 'kg', precioVenta: 0, precioCosto: 10500, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3, starter: true },
  { codigo: 'INS-RS-08', nombre: 'Lenteja / Arveja Seca', categoria: 'ARROZ Y GRANOS', tamano: 'kg', precioVenta: 0, precioCosto: 7500, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-RS-09', nombre: 'Mazorca / Maíz Tierno', categoria: 'ARROZ Y GRANOS', tamano: 'kg', precioVenta: 0, precioCosto: 6500, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },

  { codigo: 'INS-RS-10', nombre: 'Queso Doble Crema / Campesino', categoria: 'LÁCTEOS Y QUESOS', tamano: 'kg', precioVenta: 0, precioCosto: 22000, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2, starter: true },
  { codigo: 'INS-RS-11', nombre: 'Crema de Leche', categoria: 'LÁCTEOS Y QUESOS', tamano: 'litro', precioVenta: 0, precioCosto: 14000, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2 },
  { codigo: 'INS-RS-12', nombre: 'Leche Entera', categoria: 'LÁCTEOS Y QUESOS', tamano: 'litro', precioVenta: 0, precioCosto: 4600, tipoItem: 'insumo', stockSugerido: 10, stockMinimo: 4 },
  { codigo: 'INS-RS-13', nombre: 'Huevos AA', categoria: 'LÁCTEOS Y QUESOS', tamano: 'cubeta x30', precioVenta: 0, precioCosto: 17500, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2, starter: true },

  { codigo: 'INS-RS-14', nombre: 'Papa Sabanera / Pastusa', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 3200, tipoItem: 'insumo', stockSugerido: 25, stockMinimo: 8, starter: true },
  { codigo: 'INS-RS-15', nombre: 'Papa Criolla', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 5500, tipoItem: 'insumo', stockSugerido: 10, stockMinimo: 4 },
  { codigo: 'INS-RS-16', nombre: 'Plátano Verde / Maduro', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 4200, tipoItem: 'insumo', stockSugerido: 12, stockMinimo: 4, starter: true },
  { codigo: 'INS-RS-17', nombre: 'Tomate y Cebolla Larga', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 4800, tipoItem: 'insumo', stockSugerido: 10, stockMinimo: 4, starter: true },
  { codigo: 'INS-RS-18', nombre: 'Aguacate Hass / Papelillo', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 9500, tipoItem: 'insumo', stockSugerido: 8, stockMinimo: 3 },
  { codigo: 'INS-RS-19', nombre: 'Limón y Fruta para Jugos', categoria: 'VERDURAS Y FRUTAS', tamano: 'kg', precioVenta: 0, precioCosto: 6000, tipoItem: 'insumo', stockSugerido: 10, stockMinimo: 4 },

  { codigo: 'INS-RS-20', nombre: 'Arepa de Maíz', categoria: 'PAN Y AREPAS', tamano: 'paquete x10', precioVenta: 0, precioCosto: 7500, tipoItem: 'insumo', stockSugerido: 6, stockMinimo: 2 },
  { codigo: 'INS-RS-21', nombre: 'Pan Tajado / Acompañamiento', categoria: 'PAN Y AREPAS', tamano: 'paquete', precioVenta: 0, precioCosto: 8500, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2 },

  { codigo: 'INS-RS-22', nombre: 'Aceite Vegetal Cocina', categoria: 'ACEITES Y CONDIMENTOS', tamano: 'galón 3 L', precioVenta: 0, precioCosto: 29000, tipoItem: 'insumo', stockSugerido: 5, stockMinimo: 2, starter: true },
  { codigo: 'INS-RS-23', nombre: 'Sal, Ajo y Condimentos Base', categoria: 'ACEITES Y CONDIMENTOS', tamano: 'kg', precioVenta: 0, precioCosto: 12000, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2 },
  { codigo: 'INS-RS-24', nombre: 'Portacomidas y Bolsas para Llevar', categoria: 'EMPAQUES', tamano: 'paquete x50', precioVenta: 0, precioCosto: 19500, tipoItem: 'insumo', stockSugerido: 4, stockMinimo: 2, starter: true },
];

export function getSuggestedSellableCatalog(vertical: BusinessVertical): SuggestedCatalogItem[] {
  if (vertical === 'moda') return MODA_PIJAMAS_CATALOG;
  if (vertical === 'comidas_rapidas') return COMIDAS_PLATOS_CATALOG;
  if (vertical === 'restaurante') return RESTAURANTE_PLATOS_CATALOG;
  return [];
}

export function getSuggestedInsumosCatalog(vertical: BusinessVertical): SuggestedCatalogItem[] {
  if (vertical === 'comidas_rapidas') return COMIDAS_INSUMOS_CATALOG;
  if (vertical === 'restaurante') return RESTAURANTE_INSUMOS_CATALOG;
  return [];
}
