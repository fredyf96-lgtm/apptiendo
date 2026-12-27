import type { Cliente, MetodoPago, MovimientoCartera, TiendaConfig, VentaItem } from '../types';
import { formatCOP, formatShortDate, normalizeWhatsappCO } from './format';

export function buildWhatsappUrl(phone: string, message: string): string {
  const clean = normalizeWhatsappCO(phone);
  const encoded = encodeURIComponent(message);
  if (!clean) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${clean}?text=${encoded}`;
}

export function openWhatsapp(phone: string, message: string): string {
  const url = buildWhatsappUrl(phone, message);
  window.open(url, '_blank', 'noopener,noreferrer');
  return url;
}

function labelMetodo(metodo: MetodoPago): string {
  if (metodo === 'efectivo') return 'Efectivo';
  if (metodo === 'transferencia') return 'Transferencia / Nequi';
  return 'Fiado (A crédito)';
}

export function buildSaleReceiptMessage(params: {
  tienda: TiendaConfig;
  clienteNombre: string;
  items: VentaItem[];
  total: number;
  metodoPago: MetodoPago;
  saldoFiadoActual?: number;
  fechaIso: string;
}): string {
  const { tienda, clienteNombre, items, total, metodoPago, saldoFiadoActual, fechaIso } = params;
  const storeName = tienda.nombreNegocio.trim() || 'Mi Tienda';
  const greeting = clienteNombre ? `Hola *${clienteNombre}* 👋` : 'Hola 👋';

  const lines: string[] = [
    `*${storeName.toUpperCase()}*`,
    `Comprobante de compra · ${formatShortDate(fechaIso)}`,
    '',
    greeting,
    'Aquí tienes el resumen de tu compra:',
    '',
  ];

  for (const it of items) {
    lines.push(`• ${it.cantidad}x ${it.nombre} — ${formatCOP(it.subtotal)}`);
  }

  lines.push('');
  lines.push(`*Total:* ${formatCOP(total)}`);
  lines.push(`*Forma de pago:* ${labelMetodo(metodoPago)}`);

  if (metodoPago === 'fiado' && typeof saldoFiadoActual === 'number') {
    lines.push(`*Saldo pendiente total:* ${formatCOP(saldoFiadoActual)}`);
  }

  lines.push('');
  lines.push(tienda.mensajePieRecibo.trim() || '¡Gracias por apoyar tu tienda de barrio!');

  return lines.join('\n');
}

export function buildPaymentReceiptMessage(params: {
  tienda: TiendaConfig;
  clienteNombre: string;
  montoAbono: number;
  metodo: 'efectivo' | 'transferencia';
  saldoRestante: number;
  fechaIso: string;
}): string {
  const { tienda, clienteNombre, montoAbono, metodo, saldoRestante, fechaIso } = params;
  const storeName = tienda.nombreNegocio.trim() || 'Mi Tienda';
  const lines = [
    `*${storeName.toUpperCase()}*`,
    `Comprobante de abono · ${formatShortDate(fechaIso)}`,
    '',
    `Hola *${clienteNombre}* 😊`,
    `Confirmamos tu abono de *${formatCOP(montoAbono)}* (${metodo === 'efectivo' ? 'Efectivo' : 'Transferencia / Nequi'}).`,
    '',
    saldoRestante <= 0
      ? '✅ *¡Tu cuenta quedó al día en $0!* Muchas gracias.'
      : `*Saldo pendiente actualizado:* ${formatCOP(saldoRestante)}`,
    '',
    tienda.mensajePieRecibo.trim() || '¡Gracias por tu confianza y puntualidad!',
  ];
  return lines.join('\n');
}

export type ReminderTone = 'amable' | 'detalle' | 'firme';

export function buildDebtReminderMessage(params: {
  tienda: TiendaConfig;
  cliente: Cliente;
  movimientos: MovimientoCartera[];
  tone: ReminderTone;
}): string {
  const { tienda, cliente, movimientos, tone } = params;
  const storeName = tienda.nombreNegocio.trim() || 'Mi Tienda';
  const recentFiados = movimientos.filter((m) => m.tipo === 'fiado').slice(0, 5);

  if (tone === 'detalle') {
    const lines = [
      `*${storeName.toUpperCase()}* — Estado de cuenta`,
      '',
      `Hola *${cliente.nombre}* 😊`,
      `Te comparto el resumen reciente de tu cuenta en la tienda:`,
      '',
    ];
    if (recentFiados.length > 0) {
      for (const m of recentFiados) {
        lines.push(`• ${formatShortDate(m.createdAt)}: ${m.detalle} (${formatCOP(m.monto)})`);
      }
      lines.push('');
    }
    lines.push(`*Saldo pendiente total:* ${formatCOP(cliente.saldoDeuda)}`);
    lines.push('');
    lines.push('Cuando puedas pasar a abonar o hacer transferencia, nos avisas por aquí. ¡Gracias!');
    return lines.join('\n');
  }

  if (tone === 'firme') {
    return [
      `Hola *${cliente.nombre}*, te escribimos de *${storeName}*.`,
      '',
      `Te recordamos que tienes un saldo pendiente de *${formatCOP(cliente.saldoDeuda)}* en tu cuenta de fiados.`,
      'Agradecemos mucho que nos confirmes cuándo puedes pasar a cancelar o abonar para mantener tu cupo activo.',
      '',
      '¡Muchas gracias!',
    ].join('\n');
  }

  return [
    `Hola *${cliente.nombre}* 👋 ¿Cómo estás?`,
    `Te saludamos desde *${storeName}* 😊`,
    '',
    `Paso por aquí para recordarte con mucho cariño tu saldito pendiente de *${formatCOP(cliente.saldoDeuda)}*.`,
    'Cuando te quede fácil pasar o hacernos un Nequi/transferencia nos cuentas. ¡Un abrazo y gracias por comprar en el barrio!',
  ].join('\n');
}
