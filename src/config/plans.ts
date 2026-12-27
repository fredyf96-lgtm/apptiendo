import type { PlanTier } from '../types';

export const ADMIN_EMAIL = 'fredyf96@gmail.com';
export const ADMIN_WHATSAPP = '573132739519';

export function isAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

export interface PlanMeta {
  id: PlanTier;
  nombre: string;
  badge: string;
  tagline: string;
  precioSugerido: string;
  features: string[];
}

export const PLANS: Record<PlanTier, PlanMeta> = {
  basico: {
    id: 'basico',
    nombre: 'Plan Básico',
    badge: 'Básico',
    tagline: 'Todo para ordenar ventas, inventario y fiados por WhatsApp',
    precioSugerido: '$29.900 / mes',
    features: [
      'POS rápido con Top 9 más vendidos y tarjetas en 3 clics (20,250 productos)',
      'Descuento automático de inventario y surtido rápido con confirmación de precio',
      'Libreta de fiados con comprobantes y cobros por WhatsApp',
      'Resumen básico del día, últimas 10 ventas y reporte PDF (Día, Semana o Mes)',
    ],
  },
  pro: {
    id: 'pro',
    nombre: 'Plan Pro',
    badge: 'Pro',
    tagline: '6 gráficas claras para saber qué mueve tu tienda y qué surtir primero',
    precioSugerido: '$54.900 / mes',
    features: [
      'Todo lo incluido en el Plan Básico',
      'Gráfica diaria de ventas y recaudo vs. tu meta diaria + Dona de medios de pago',
      'Top Categorías y Top Marcas que prefieren tus vecinos (clave para proveedores)',
      'Semáforo Ventas vs. Inventario: qué se vende mucho y se agota vs. plata quieta',
      'Horarios pico de venta, salud de cartera por mora y cierre por WhatsApp',
    ],
  },
  top: {
    id: 'top',
    nombre: 'Plan Top + IA',
    badge: 'Top IA',
    tagline: 'Inteligencia Artificial + Asesoría Directa por WhatsApp con tus datos',
    precioSugerido: '$89.900 / mes',
    features: [
      'Todo lo incluido en el Plan Pro',
      'Proyección mensual de ventas y Radar de Dinero en Juego (agotados, stock lento y mora)',
      'Coach IA 24/7 conectado en vivo: arma pedidos al proveedor y promos en 1 clic',
      'Asesoría personalizada por WhatsApp con tu data real para mejorar tus ventas',
      'Diagnóstico 360° interactivo y plan de acción semanal para tu tienda',
    ],
  },
};

export function hasPlanAccess(current: PlanTier, required: PlanTier): boolean {
  const rank: Record<PlanTier, number> = { basico: 1, pro: 2, top: 3 };
  return rank[current] >= rank[required];
}
