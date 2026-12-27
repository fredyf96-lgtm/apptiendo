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
      'POS rápido con Top 15/20 más vendidos y catálogo de 20,250 productos',
      'Descuento automático de inventario y alertas de stock bajo',
      'Libreta de fiados con comprobantes y cobros por WhatsApp',
      'Dashboard básico del día (ventas, meta y cartera por cobrar)',
    ],
  },
  pro: {
    id: 'pro',
    nombre: 'Plan Pro',
    badge: 'Pro',
    tagline: 'Reportes claros y detallados diseñados para tenderos',
    precioSugerido: '$54.900 / mes',
    features: [
      'Todo lo incluido en el Plan Básico',
      'Gráfica diaria (7 días) y comparativo automático vs. ayer y semana pasada',
      'Ganancia real y margen por categoría (dónde ganas más plata)',
      'Horarios pico de venta, productos quietos y salud de cartera por mora',
      'Cierre de caja diario listo para enviar a tu WhatsApp en 1 toque',
    ],
  },
  top: {
    id: 'top',
    nombre: 'Plan Top + IA',
    badge: 'Top IA',
    tagline: 'Tu Asistente Comercial IA 24/7 para vender más y cobrar mejor',
    precioSugerido: '$89.900 / mes',
    features: [
      'Todo lo incluido en el Plan Pro',
      'Coach IA conversacional conectado en vivo a tus ventas, stock y fiados',
      'Plan de cobro inteligente y mensajes promocionales para tus vecinos',
      'Lista automática de pedido al proveedor según rotación y stock bajo',
      'Diagnóstico 360° interactivo con plan de acción para subir ganancias',
    ],
  },
};

export function hasPlanAccess(current: PlanTier, required: PlanTier): boolean {
  const rank: Record<PlanTier, number> = { basico: 1, pro: 2, top: 3 };
  return rank[current] >= rank[required];
}
