import type { BusinessVertical } from '../types';

export interface VerticalMeta {
  id: BusinessVertical;
  nombre: string;
  nombreCorto: string;
  emoji: string;
  descripcion: string;
  usesMasterCatalog: boolean;
  hasSizeColorVariants: boolean;
  hasKitchenOrders: boolean;
  hasTables: boolean;
  categories: string[];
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
    descripcion: 'Catálogo de 20.000 productos colombianos, tarjetas en 3 clics, Top 9 y fiados de barrio.',
    usesMasterCatalog: true,
    hasSizeColorVariants: false,
    hasKitchenOrders: false,
    hasTables: false,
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
      tabInventario: 'Inventario',
      tabInventarioMobile: 'Stock',
      fiadoMethod: 'Fiado',
      fiadoSingular: 'fiado',
      fiadoPlural: 'fiados',
      sizeFieldLabel: 'Tamaño / Presentación',
      sizePlaceholder: 'Ej: 500 g, 1 L, x6',
      searchPlaceholder: '¿Qué lleva el cliente? Ej: arroz diana, leche, coca cola...',
      stockSearchPlaceholder: '¿Qué producto vas a surtir? Ej: arroz diana, leche, aceite...',
      createProductPlaceholder: 'Ej: Pan de yuca horneado',
      defaultReceiptFooter: '¡Gracias por apoyar tu tienda de barrio!',
    },
  },
  moda: {
    id: 'moda',
    nombre: 'Moda, Ropa y Pijamas',
    nombreCorto: 'Ropa y Pijamas',
    emoji: '👗',
    descripcion: 'Control por talla y color, categorías de moda, Plan Separe / abonos y recibo con cambios.',
    usesMasterCatalog: false,
    hasSizeColorVariants: true,
    hasKitchenOrders: false,
    hasTables: false,
    categories: [
      'PIJAMAS',
      'BLUSAS Y CAMISETAS',
      'CONJUNTOS',
      'PANTALONES Y JEANS',
      'VESTIDOS',
      'ROPA INTERIOR',
      'CALZADO',
      'ACCESORIOS',
    ],
    labels: {
      tabVender: 'Vender',
      tabFiados: 'Plan Separe',
      tabFiadosMobile: 'Separes',
      tabInventario: 'Prendas',
      tabInventarioMobile: 'Prendas',
      fiadoMethod: 'Separe / Crédito',
      fiadoSingular: 'separe',
      fiadoPlural: 'separes',
      sizeFieldLabel: 'Talla y Color',
      sizePlaceholder: 'Ej: Talla M · Rosado',
      searchPlaceholder: 'Buscar prenda, talla o color... Ej: pijama satín M, jean, tenis 38',
      stockSearchPlaceholder: 'Buscar o agregar prenda por referencia, talla o color...',
      createProductPlaceholder: 'Ej: Pijama Satín 2 Piezas Estampada',
      defaultReceiptFooter: '¡Gracias por tu compra! Cambios con etiqueta en los próximos 8 días.',
      quickSizeOptions: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única', '36', '37', '38', '39', '40'],
    },
  },
  comidas_rapidas: {
    id: 'comidas_rapidas',
    nombre: 'Comidas Rápidas y Cafetería',
    nombreCorto: 'Comidas Rápidas',
    emoji: '🍔',
    descripcion: 'Menú rápido por categorías, notas de cocina, # de turno, Local/Llevar/Domicilio y comanda.',
    usesMasterCatalog: false,
    hasSizeColorVariants: false,
    hasKitchenOrders: true,
    hasTables: false,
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
    labels: {
      tabVender: 'Pedidos',
      tabFiados: 'Créditos',
      tabFiadosMobile: 'Créditos',
      tabInventario: 'Menú',
      tabInventarioMobile: 'Menú',
      fiadoMethod: 'Crédito',
      fiadoSingular: 'crédito',
      fiadoPlural: 'créditos',
      sizeFieldLabel: 'Porción / Detalle',
      sizePlaceholder: 'Ej: Personal, Doble, Con papas',
      searchPlaceholder: 'Buscar plato, combo o bebida... Ej: hamburguesa, salchipapa, gaseosa',
      stockSearchPlaceholder: 'Buscar plato o bebida del menú para ajustar precio o stock...',
      createProductPlaceholder: 'Ej: Hamburguesa Artesanal Doble Carne',
      defaultReceiptFooter: '¡Gracias por tu pedido! Esperamos que lo disfrutes.',
    },
  },
  restaurante: {
    id: 'restaurante',
    nombre: 'Restaurante y Bar',
    nombreCorto: 'Restaurante',
    emoji: '🍽️',
    descripcion: 'Cuentas abiertas por mesa, comandas a cocina, notas de platos, propina voluntaria y cierre.',
    usesMasterCatalog: false,
    hasSizeColorVariants: false,
    hasKitchenOrders: true,
    hasTables: true,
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
    labels: {
      tabVender: 'Mesas y Caja',
      tabFiados: 'Cuentas / Créditos',
      tabFiadosMobile: 'Cuentas',
      tabInventario: 'Carta',
      tabInventarioMobile: 'Carta',
      fiadoMethod: 'Cuenta / Crédito',
      fiadoSingular: 'crédito',
      fiadoPlural: 'créditos',
      sizeFieldLabel: 'Porción / Término',
      sizePlaceholder: 'Ej: Plato completo, 300g, Jarra',
      searchPlaceholder: 'Buscar plato o bebida... Ej: bandeja, churrasco, limonada, poker',
      stockSearchPlaceholder: 'Buscar plato o bebida de la carta para ajustar precio o porciones...',
      createProductPlaceholder: 'Ej: Churrasco a la Parrilla 300g',
      defaultReceiptFooter: '¡Gracias por visitarnos! Te esperamos pronto de vuelta.',
    },
  },
  general: {
    id: 'general',
    nombre: 'Comercio General / Otros',
    nombreCorto: 'Comercio General',
    emoji: '📦',
    descripcion: 'Papelerías, ferreterías, misceláneas, salones y negocios con catálogo propio flexible.',
    usesMasterCatalog: false,
    hasSizeColorVariants: false,
    hasKitchenOrders: false,
    hasTables: false,
    categories: [
      'DESTACADOS',
      'PAPELERÍA',
      'FERRETERÍA',
      'HOGAR Y REGALOS',
      'BELLEZA',
      'TECNOLOGÍA',
      'SERVICIOS',
      'OTROS',
    ],
    labels: {
      tabVender: 'Facturar',
      tabFiados: 'Créditos',
      tabFiadosMobile: 'Créditos',
      tabInventario: 'Inventario',
      tabInventarioMobile: 'Stock',
      fiadoMethod: 'Crédito',
      fiadoSingular: 'crédito',
      fiadoPlural: 'créditos',
      sizeFieldLabel: 'Referencia / Medida',
      sizePlaceholder: 'Ej: Unidad, Caja x12, 1/2 pulgada',
      searchPlaceholder: 'Buscar producto o servicio...',
      stockSearchPlaceholder: 'Buscar o surtir producto en tu inventario...',
      createProductPlaceholder: 'Ej: Cuaderno Argollado 100 Hojas',
      defaultReceiptFooter: '¡Gracias por tu compra! Vuelve pronto.',
    },
  },
};

export const VERTICAL_LIST: VerticalMeta[] = [
  BUSINESS_VERTICALS.tienda,
  BUSINESS_VERTICALS.moda,
  BUSINESS_VERTICALS.comidas_rapidas,
  BUSINESS_VERTICALS.restaurante,
  BUSINESS_VERTICALS.general,
];

export function resolveVertical(rubro?: string | null): BusinessVertical {
  if (
    rubro === 'tienda' ||
    rubro === 'moda' ||
    rubro === 'comidas_rapidas' ||
    rubro === 'restaurante' ||
    rubro === 'general'
  ) {
    return rubro;
  }
  return 'tienda';
}

export function getVerticalMeta(rubro?: string | null): VerticalMeta {
  return BUSINESS_VERTICALS[resolveVertical(rubro)];
}
