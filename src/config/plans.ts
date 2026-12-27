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
      'POS rápido con Top 9 más vendidos y tarjetas en 3 clics (19.800+ productos)',
      'Descuento automático de inventario y surtido rápido con confirmación de precio',
      'Libreta de fiados con comprobantes, Ley 1581 y base automática de clientes',
      'Perfiles Dueño/Cajero, cierre de caja por WhatsApp y reporte PDF (Día/Semana/Mes)',
    ],
  },
  pro: {
    id: 'pro',
    nombre: 'Plan Pro',
    badge: 'Pro',
    tagline: 'Gráficas claras, Base de Clientes VIP/Dormidos y exportación Excel',
    precioSugerido: '$54.900 / mes',
    features: [
      'Todo lo incluido en el Plan Básico',
      'Comparativos vs. Ayer / Semana / Mes, Top Categorías y Top Marcas',
      'Semáforo Ventas vs. Inventario (agotados urgentes y plata quieta en estante)',
      'Base de Clientes segmentada (VIP, Dormidos +10d, Al día) + descarga Excel (CSV)',
      'Horarios pico, auditoría por operador y salud de cartera por mora',
    ],
  },
  top: {
    id: 'top',
    nombre: 'Plan Top + IA',
    badge: 'Top IA',
    tagline: 'Coach IA + Campañas WhatsApp 1 a 1 + Asesoría Directa con tus datos',
    precioSugerido: '$89.900 / mes',
    features: [
      'Todo lo incluido en el Plan Pro',
      'Lanzador de Campañas de Promos por WhatsApp (VIP, dormidos y stock quieto)',
      'Proyección mensual de ventas y Radar de Dinero en Juego',
      'Coach IA 24/7 conectado en vivo a tus ventas, stock, clientes y fiados',
      'Asesoría personalizada por WhatsApp con tu data real para subir tus ventas',
    ],
  },
};

export function hasPlanAccess(current: PlanTier, required: PlanTier): boolean {
  const rank: Record<PlanTier, number> = { basico: 1, pro: 2, top: 3 };
  return rank[current] >= rank[required];
}
