import type {
  CierreCaja,
  Cliente,
  MetodoPago,
  MovimientoCartera,
  TiendaConfig,
  VentaItem,
} from '../types';
import { formatCOP, formatShortDate, formatShortDateTime, normalizeWhatsappCO } from './format';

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

/**
 * Aviso legal de Habeas Data conforme a la Ley 1581 de 2012 y Decreto 1377 de 2013 (Colombia).
 * Informa responsable, autorización expresa al suministrar el número, finalidad y derecho de revocatoria/supresión.
 */
export function buildHabeasDataClause(storeName: string): string {
  const cleanStore = storeName.trim() || 'esta tienda';
  return `_Aviso de Tratamiento de Datos (Ley 1581 de 2012): Al realizar tu compra y suministrar tu número de WhatsApp, autorizas de manera libre, previa y voluntaria a ${cleanStore} para tratar tus datos personales con la finalidad de enviarte comprobantes, gestionar tu cuenta de fiados y compartir novedades de la tienda. Puedes conocer, actualizar, rectificar o solicitar la eliminación de tus datos en cualquier momento respondiendo "ELIMINAR DATOS" a este chat._`;
}

export function buildSaleReceiptMessage(params: {
  tienda: TiendaConfig;
  clienteNombre: string;
  items: VentaItem[];
  total: number;
  metodoPago: MetodoPago;
  saldoFiadoActual?: number;
  separeInfo?: {
    producto: string;
    abonoInicial: number;
    saldoRestante: number;
    fechaCompromiso?: string;
  };
  fechaIso: string;
  operadorNombre?: string;
  includePdfNote?: boolean;
}): string {
  const {
    tienda,
    clienteNombre,
    items,
    total,
    metodoPago,
    saldoFiadoActual,
    separeInfo,
    fechaIso,
    operadorNombre,
    includePdfNote = true,
  } = params;
  const storeName = tienda.nombreNegocio.trim() || 'Mi Tienda';
  const greeting = clienteNombre ? `Hola *${clienteNombre}* 👋` : 'Hola 👋';

  const lines: string[] = [
    `*${storeName.toUpperCase()}*`,
    `${separeInfo ? 'Comprobante Plan Separe' : 'Comprobante de compra'} · ${formatShortDate(fechaIso)}`,
    ...(operadorNombre ? [`Atendido por: ${operadorNombre}`] : []),
    '',
    greeting,
    separeInfo
      ? 'Aquí tienes el detalle de tu *Plan Separe*:'
      : 'Aquí tienes el resumen de tu compra:',
    '',
  ];

  for (const it of items) {
    lines.push(`• ${it.cantidad}x ${it.nombre} — ${formatCOP(it.subtotal)}`);
  }

  lines.push('');
  if (separeInfo) {
    lines.push(`*Valor total prendas:* ${formatCOP(total)}`);
    lines.push(`*Separado hoy con:* ${formatCOP(separeInfo.abonoInicial)}`);
    lines.push(`*Saldo pendiente:* ${formatCOP(separeInfo.saldoRestante)}`);
    if (separeInfo.fechaCompromiso) {
      lines.push(`*Fecha compromiso de pago:* ${formatShortDate(separeInfo.fechaCompromiso)}`);
    }
  } else {
    lines.push(`*Total:* ${formatCOP(total)}`);
    lines.push(`*Forma de pago:* ${labelMetodo(metodoPago)}`);
    if (metodoPago === 'fiado' && typeof saldoFiadoActual === 'number') {
      lines.push(`*Saldo pendiente total:* ${formatCOP(saldoFiadoActual)}`);
    }
  }

  if (includePdfNote) {
    lines.push('📎 *Ticket digital en PDF adjunto.*');
  }

  lines.push('');
  lines.push(tienda.mensajePieRecibo.trim() || '¡Gracias por apoyar tu tienda de barrio!');
  lines.push('');
  lines.push(buildHabeasDataClause(storeName));

  return lines.join('\n');
}

export function buildPaymentReceiptMessage(params: {
  tienda: TiendaConfig;
  clienteNombre: string;
  montoAbono: number;
  metodo: 'efectivo' | 'transferencia';
  saldoRestante: number;
  fechaIso: string;
  operadorNombre?: string;
  includePdfNote?: boolean;
}): string {
  const {
    tienda,
    clienteNombre,
    montoAbono,
    metodo,
    saldoRestante,
    fechaIso,
    operadorNombre,
    includePdfNote = true,
  } = params;
  const storeName = tienda.nombreNegocio.trim() || 'Mi Tienda';
  const lines = [
    `*${storeName.toUpperCase()}*`,
    `Comprobante de abono · ${formatShortDate(fechaIso)}`,
    ...(operadorNombre ? [`Recibido por: ${operadorNombre}`] : []),
    '',
    `Hola *${clienteNombre}* 😊`,
    `Confirmamos tu abono de *${formatCOP(montoAbono)}* (${
      metodo === 'efectivo' ? 'Efectivo' : 'Transferencia / Nequi'
    }).`,
    '',
    saldoRestante <= 0
      ? '✅ *¡Tu cuenta quedó al día en $0!* Muchas gracias.'
      : `*Saldo pendiente actualizado:* ${formatCOP(saldoRestante)}`,
    ...(includePdfNote ? ['📎 *Comprobante de abono en PDF adjunto.*'] : []),
    '',
    tienda.mensajePieRecibo.trim() || '¡Gracias por tu confianza y puntualidad!',
    '',
    buildHabeasDataClause(storeName),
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
  const shortPrivacy = `_Protección de datos (Ley 1581/2012): Si deseas actualizar o suprimir tus datos de ${storeName}, responde "ELIMINAR DATOS"._`;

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
    lines.push('');
    lines.push(shortPrivacy);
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
      '',
      shortPrivacy,
    ].join('\n');
  }

  return [
    `Hola *${cliente.nombre}* 👋 ¿Cómo estás?`,
    `Te saludamos desde *${storeName}* 😊`,
    '',
    `Paso por aquí para recordarte con mucho cariño tu saldito pendiente de *${formatCOP(cliente.saldoDeuda)}*.`,
    'Cuando te quede fácil pasar o hacernos un Nequi/transferencia nos cuentas. ¡Un abrazo y gracias por comprar en el barrio!',
    '',
    shortPrivacy,
  ].join('\n');
}

export function buildCashCloseOwnerMessage(params: {
  tienda: TiendaConfig;
  cierre: Omit<CierreCaja, 'id' | 'ownerId'>;
  desgloseOperadores?: { nombre: string; tickets: number; total: number }[];
}): string {
  const { tienda, cierre, desgloseOperadores = [] } = params;
  const storeName = (tienda.nombreNegocio || 'MI TIENDA').toUpperCase();
  const diffLabel =
    cierre.diferenciaCaja === 0
      ? '✅ *CAJA CUADRADA ($0)*'
      : cierre.diferenciaCaja > 0
      ? `🟡 *SOBRANTE: +${formatCOP(cierre.diferenciaCaja)}*`
      : `🔴 *FALTANTE: -${formatCOP(Math.abs(cierre.diferenciaCaja))}*`;

  const lines: string[] = [
    `🔒 *INFORME DE CIERRE DE CAJA · ${storeName}*`,
    `Fecha y hora: ${formatShortDateTime(cierre.createdAt)}`,
    `Cerrado por: *${cierre.operadorNombre}* (${cierre.operadorRol === 'dueno' ? 'Dueño' : 'Cajero'})`,
    '',
    `📊 *RESUMEN DE VENTAS DEL TURNO / DÍA:*`,
    `• Total vendido: *${formatCOP(cierre.totalVentas)}* (${cierre.numVentas} tickets)`,
    `• Ventas en Efectivo: ${formatCOP(cierre.ventasEfectivo)}`,
    `• Ventas en Nequi / Transf.: ${formatCOP(cierre.ventasTransferencia)}`,
    `• Ventas Fiadas: ${formatCOP(cierre.ventasFiado)}`,
    '',
    `💵 *ARQUEO DE CAJA (EFECTIVO):*`,
    `• Abonos recibidos en efectivo: ${formatCOP(cierre.abonosEfectivo)}`,
    `• Abonos en Nequi / Transf.: ${formatCOP(cierre.abonosTransferencia)}`,
    `• Efectivo esperado en cajón: *${formatCOP(cierre.efectivoEsperado)}*`,
    `• Efectivo contado real: *${formatCOP(cierre.efectivoContado)}*`,
    `• Resultado arqueo: ${diffLabel}`,
    '',
    `📒 *Cartera total por cobrar:* ${formatCOP(cierre.carteraTotal)}`,
  ];

  if (desgloseOperadores.length > 0) {
    lines.push('');
    lines.push('👥 *AUDITORÍA POR OPERADOR HOY:*');
    for (const op of desgloseOperadores) {
      lines.push(`• ${op.nombre}: ${formatCOP(op.total)} (${op.tickets} ventas)`);
    }
  }

  if (cierre.observacion.trim()) {
    lines.push('');
    lines.push(`📝 *Observación:* ${cierre.observacion.trim()}`);
  }

  lines.push('');
  lines.push('_Informe generado automáticamente al confirmar cierre en APPTIENDO._');

  return lines.join('\n');
}
