import type { BusinessVertical, CreditMode } from '../types';

export interface VerticalMeta {
  id: BusinessVertical;
  nombre: string;
  nombreCorto: string;
  emoji: string;
  descripcion: string;
  creditMode: CreditMode;
  usesMasterCatalog: boolean;
  hasSizeColorVariants: boolean;
  hasKitchenOrders: boolean;
  hasTables: boolean;
  usesKitchenIngredients: boolean;
  categories: string[];
  ingredientCategories?: string[];
  labels: {
    tabVender: string;
    tabFiados: string;
    tabFiadosMobile: string;
    tabInventario: string;
    tabInventarioMobile: string;
    fiadoMethod: string;
    fiadoSingular: string;
    fiadoPlural: string;
    sizeFieldLabel: string;
    sizePlaceholder: string;
    providerPlaceholder: string;
    searchPlaceholder: string;
    stockSearchPlaceholder: string;
    createProductPlaceholder: string;
    defaultReceiptFooter: string;
    quickSizeOptions?: string[];
  };
}

export const BUSINESS_VERTICALS: Record<BusinessVertical, VerticalMeta> = {
  tienda: {
    id: 'tienda',
    nombre: 'Tienda de Barrio / Minimercado',
    nombreCorto: 'Tienda',
    emoji: '🛒',
    descripcion: 'Catálogo de 20.000 productos colombianos, tarjetas en 3 clics, Top 6 y fiados de barrio.',
    creditMode: 'fiado',
    usesMasterCatalog: true,
    hasSizeColorVariants: false,
    hasKitchenOrders: false,
    hasTables: false,
    usesKitchenIngredients: false,
    categories: [
      'ABARROTES',
      'DESAYUNO',
      'ASEO PERSONAL',
      'LINEA HOGAR',
      'LINEA HIGIENICA',
      'DROGUERIA',
      'DESECHABLES',
    ],
    labels: {
      tabVender: 'Facturar',
      tabFiados: 'Fiados',
      tabFiadosMobile: 'Fiados',
      tabInventario: 'Conteo',
      tabInventarioMobile: 'Conteo',
      fiadoMethod: 'Fiado',
      fiadoSingular: 'fiado',
      fiadoPlural: 'fiados',
      sizeFieldLabel: 'Tamaño / Presentación',
      sizePlaceholder: 'Ej: 500 g, 1 L, x6',
      providerPlaceholder: 'Ej: Distribuidora Diana, Bavaria, Alquería',
      searchPlaceholder: '¿Qué lleva el cliente? Ej: arroz diana, leche, coca cola...',
      stockSearchPlaceholder: '¿Qué producto vas a contar? Ej: arroz diana, leche, aceite...',
      createProductPlaceholder: 'Ej: Pan de yuca horneado',
      defaultReceiptFooter: '¡Gracias por apoyar tu tienda de barrio!',
    },
  },
  moda: {
    id: 'moda',
    nombre: 'Pijamas y Ropa',
    nombreCorto: 'Pijamas y Ropa',
    emoji: '👗',
    descripcion: 'Catálogo base de 36 pijamas más vendidas en Bogotá por talla, Plan Separe estructurado y control ágil.',
    creditMode: 'separe',
    usesMasterCatalog: false,
    hasSizeColorVariants: true,
    hasKitchenOrders: false,
    hasTables: false,
    usesKitchenIngredients: false,
    categories: [
      'PIJAMAS TÉRMICAS',
      'PIJAMAS ALGODÓN',
      'PIJAMAS SATÍN',
      'PIJAMAS HOMBRE',
      'PIJAMAS INFANTIL',
      'BATAS Y DESCANSO',
      'PIJAMAS',
      'BLUSAS Y CAMISETAS',
      'CONJUNTOS',
      'PANTALONES Y JEANS',
      'VESTIDOS',
      'ROPA INTERIOR',
      'ACCESORIOS',
    ],
    labels: {
      tabVender: 'Vender',
      tabFiados: 'Plan Separe',
      tabFiadosMobile: 'Separes',
      tabInventario: 'Prendas',
      tabInventarioMobile: 'Prendas',
      fiadoMethod: 'Plan Separe',
      fiadoSingular: 'separe',
      fiadoPlural: 'separes',
      sizeFieldLabel: 'Talla y Color',
      sizePlaceholder: 'Ej: Talla M · Rosado',
      providerPlaceholder: 'Opcional · Ej: Confecciones Bogotá',
      searchPlaceholder: 'Buscar pijama o talla... Ej: térmica, polar, satín, algodón, bata',
      stockSearchPlaceholder: 'Buscar pijama o prenda para contar existencias por talla...',
      createProductPlaceholder: 'Ej: Pijama Térmica Polar Mujer 2 Piezas',
      defaultReceiptFooter: '¡Gracias por tu compra! Cambios con etiqueta en los próximos 8 días.',
      quickSizeOptions: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única', '4', '6', '8', '10', '12', '14'],
    },
  },
  comidas_rapidas: {
    id: 'comidas_rapidas',
    nombre: 'Comidas Rápidas y Cafetería',
    nombreCorto: 'Comidas Rápidas',
    emoji: '🍔',
    descripcion: 'Pedidos rápidos, notas de cocina, turno y comanda; conteo de insumos (queso, pan, carne) aparte del menú.',
    creditMode: 'none',
    usesMasterCatalog: false,
    hasSizeColorVariants: false,
    hasKitchenOrders: true,
    hasTables: false,
    usesKitchenIngredients: true,
    categories: [
      'HAMBURGUESAS',
      'PERROS CALIENTES',
      'SALCHIPAPAS',
      'PIZZAS Y AREPAS',
      'COMBOS',
      'ADICIONES',
      'BEBIDAS',
      'POSTRES Y CAFÉ',
    ],
    ingredientCategories: [
      'CARNES Y PROTEÍNAS',
      'LÁCTEOS Y QUESOS',
      'PAN Y HARINAS',
      'PAPAS Y CONGELADOS',
      'VERDURAS Y FRUTAS',
      'SALSAS Y ACEITES',
      'BEBIDAS STOCK',
      'EMPAQUES',
    ],
    labels: {
      tabVender: 'Pedidos',
      tabFiados: 'Clientes',
      tabFiadosMobile: 'Clientes',
      tabInventario: 'Insumos y Menú',
      tabInventarioMobile: 'Insumos',
      fiadoMethod: '',
      fiadoSingular: '',
      fiadoPlural: '',
      sizeFieldLabel: 'Unidad / Porción',
      sizePlaceholder: 'Ej: kg, paquete x12, litros, porción',
      providerPlaceholder: 'Ej: Carnes La Fazenda, Bimbo Foodservice, Alpina',
      searchPlaceholder: 'Buscar plato, combo o bebida... Ej: hamburguesa, salchipapa, gaseosa',
      stockSearchPlaceholder: '¿Qué insumo vas a contar? Ej: queso, pan, carne, papa, aceite...',
      createProductPlaceholder: 'Ej: Queso Doble Crema / Pan Brioche',
      defaultReceiptFooter: '¡Gracias por tu pedido! Esperamos que lo disfrutes.',
    },
  },
  restaurante: {
    id: 'restaurante',
    nombre: 'Restaurante y Bar',
    nombreCorto: 'Restaurante',
    emoji: '🍽️',
    descripcion: 'Cuentas por mesa, comandas a cocina, propina voluntaria y conteo de materia prima (arroz, carnes, queso).',
    creditMode: 'none',
    usesMasterCatalog: false,
    hasSizeColorVariants: false,
    hasKitchenOrders: true,
    hasTables: true,
    usesKitchenIngredients: true,
    categories: [
      'MENÚ DEL DÍA',
      'PLATOS FUERTES',
      'PARRILLA Y ASADOS',
      'ENTRADAS',
      'BEBIDAS Y JUGOS',
      'CERVEZAS Y COCTELES',
      'POSTRES',
      'ADICIONES',
    ],
    ingredientCategories: [
      'CARNES Y PESCADOS',
      'ARROZ Y GRANOS',
      'LÁCTEOS Y QUESOS',
      'VERDURAS Y FRUTAS',
      'PAN Y AREPAS',
      'ACEITES Y CONDIMENTOS',
      'BEBIDAS Y LICORES',
      'EMPAQUES',
    ],
    labels: {
      tabVender: 'Mesas y Caja',
      tabFiados: 'Clientes',
      tabFiadosMobile: 'Clientes',
      tabInventario: 'Insumos y Carta',
      tabInventarioMobile: 'Insumos',
      fiadoMethod: '',
      fiadoSingular: '',
      fiadoPlural: '',
      sizeFieldLabel: 'Unidad / Presentación',
      sizePlaceholder: 'Ej: kg, arroba, cubeta, litro, plato',
      providerPlaceholder: 'Ej: Plaza Paloquemao, Distribuidora Diana, Bavaria',
      searchPlaceholder: 'Buscar plato o bebida... Ej: bandeja, churrasco, limonada, poker',
      stockSearchPlaceholder: '¿Qué insumo vas a contar? Ej: arroz, queso, carne, pollo, aceite...',
      createProductPlaceholder: 'Ej: Arroz Blanco Bulto / Pechuga de Pollo',
      defaultReceiptFooter: '¡Gracias por visitarnos! Te esperamos pronto de vuelta.',
    },
  },
};

export const VERTICAL_LIST: VerticalMeta[] = [
  BUSINESS_VERTICALS.tienda,
  BUSINESS_VERTICALS.moda,
  BUSINESS_VERTICALS.comidas_rapidas,
  BUSINESS_VERTICALS.restaurante,
];

export function resolveVertical(rubro?: string | null): BusinessVertical {
  if (
    rubro === 'tienda' ||
    rubro === 'moda' ||
    rubro === 'comidas_rapidas' ||
    rubro === 'restaurante'
  ) {
    return rubro;
  }
  return 'tienda';
}

export function getVerticalMeta(rubro?: string | null): VerticalMeta {
  return BUSINESS_VERTICALS[resolveVertical(rubro)];
}
