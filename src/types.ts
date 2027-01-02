export type PlanTier = 'basico' | 'pro' | 'top';

export type BusinessVertical =
  | 'tienda'
  | 'moda'
  | 'comidas_rapidas'
  | 'restaurante';

export type CreditMode = 'fiado' | 'separe' | 'none';

export type InventoryItemType = 'producto' | 'insumo' | 'plato';

export type OperadorRol = 'dueno' | 'cajero';

export interface CajeroPerfil {
  id: string;
  nombre: string;
  activo: boolean;
}

export interface OperadorActivo {
  id: string;
  nombre: string;
  rol: OperadorRol;
}

export interface PerfilAcceso {
  id: string; // Firebase Auth UID of the account (owner or cashier)
  uid: string;
  usuario: string; // Friendly login handle or WhatsApp number
  authEmail: string; // Normalized Firebase Auth email
  rol?: OperadorRol; // 'dueno' (default for legacy docs) or 'cajero'
  tiendaOwnerId?: string; // Parent store owner UID when rol === 'cajero'
  rubro?: BusinessVertical; // Business vertical (defaults to 'tienda' for legacy docs)
  nombreTienda: string;
  nombrePropietario: string; // Owner name (or Cashier name when rol === 'cajero')
  whatsapp: string;
  ciudad: string;
  plan: PlanTier;
  activo: boolean;
  esPrueba?: boolean;
  pruebaHasta?: string; // ISO-8601 UTC expiration date for display
  pruebaExpiraMs?: number; // Epoch ms expiration enforced in Firestore rules & UI
  notasAdmin: string;
  creadoPor: string;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogProduct {
  id: string;
  nombre: string;
  marca: string;
  categoria: string;
  tamano: string;
  precio: number;
}

export interface BrandFacet {
  marca: string;
  total: number;
}

export interface CatalogStats {
  total: number;
  categorias: { categoria: string; total: number }[];
}

export interface TiendaConfig {
  ownerId: string;
  rubro?: BusinessVertical;
  nombreNegocio: string;
  nombrePropietario: string;
  whatsappTienda: string;
  whatsappDueno?: string;
  pinDueno?: string;
  cajeros?: CajeroPerfil[];
  ciudad: string;
  metaDiaria: number;
  mensajePieRecibo: string;
  updatedAt?: string;
}

export interface ProductoInventario {
  id: string;
  ownerId: string;
  codigo: string;
  nombre: string;
  marca: string;
  proveedor?: string;
  tipoItem?: InventoryItemType;
  talla?: string;
  color?: string;
  categoria: string;
  tamano: string;
  precioVenta: number;
  precioCosto: number;
  stock: number;
  stockMinimo: number;
  ventasTotales: number;
  updatedAt: string;
}

export interface Cliente {
  id: string;
  ownerId: string;
  nombre: string;
  whatsapp: string;
  apodoDireccion: string;
  limiteFiado: number;
  saldoDeuda: number;
  ultimoFiadoAt: string;
  ultimoAbonoAt: string;
  ultimoCobroWhatsappAt: string;
  aceptaPromos?: boolean;
  // Structured Plan Separe metadata (used in Moda, Ropa y Pijamas)
  separeProducto?: string;
  separeTotal?: number;
  separeAbonado?: number;
  separeFechaCompromiso?: string;
  updatedAt: string;
}

export type MetodoPago = 'efectivo' | 'transferencia' | 'fiado';

export interface VentaItem {
  codigo: string;
  nombre: string;
  marca?: string;
  proveedor?: string;
  talla?: string;
  cantidad: number;
  precioUnitario: number;
  costoUnitario: number;
  subtotal: number;
  inventarioId?: string;
}

export interface Venta {
  id: string;
  ownerId: string;
  items: VentaItem[];
  total: number;
  utilidadEstimada: number;
  metodoPago: MetodoPago;
  clienteId: string;
  clienteNombre: string;
  clienteWhatsapp: string;
  whatsappEnviado: boolean;
  nota: string;
  operadorNombre?: string;
  operadorRol?: OperadorRol;
  createdAt: string;
}

export interface MovimientoCartera {
  id: string;
  ownerId: string;
  clienteId: string;
  clienteNombre: string;
  clienteWhatsapp: string;
  tipo: 'fiado' | 'abono';
  monto: number;
  saldoResultante: number;
  metodo: 'fiado' | 'efectivo' | 'transferencia';
  detalle: string;
  ventaId: string;
  operadorNombre?: string;
  operadorRol?: OperadorRol;
  createdAt: string;
}

export interface CierreCaja {
  id: string;
  ownerId: string;
  operadorNombre: string;
  operadorRol: OperadorRol;
  numVentas: number;
  totalVentas: number;
  ventasEfectivo: number;
  ventasTransferencia: number;
  ventasFiado: number;
  abonosEfectivo: number;
  abonosTransferencia: number;
  efectivoEsperado: number;
  efectivoContado: number;
  diferenciaCaja: number;
  carteraTotal: number;
  observacion: string;
  enviadoDuenoWhatsapp: boolean;
  createdAt: string;
}

export interface CartItem {
  key: string;
  codigo: string;
  nombre: string;
  marca: string;
  proveedor?: string;
  talla?: string;
  color?: string;
  categoria: string;
  tamano: string;
  precioUnitario: number;
  precioSugerido?: number;
  costoUnitario: number;
  cantidad: number;
  inventarioId?: string;
  stockActual?: number;
}

export interface LandingAnalyticsDay {
  id: string; // YYYY-MM-DD (America/Bogota)
  date: string;
  visitas?: number;
  unicos?: number;
  visitasMovil?: number;
  visitasDesktop?: number;
  quienesSomos?: number;
  exploroPlanes?: number;
  abrioPrueba?: number;
  envioWhatsapp?: number;
  rubro_tienda?: number;
  rubro_moda?: number;
  rubro_comidas_rapidas?: number;
  rubro_restaurante?: number;
  plan_basico?: number;
  plan_pro?: number;
  plan_top?: number;
  updatedAt?: string;
}

export interface LandingTrialLead {
  id: string;
  nombre: string;
  negocio: string;
  rubro: BusinessVertical;
  plan: PlanTier;
  diasPrueba: number;
  device: 'mobile' | 'desktop';
  createdAt: string;
}
