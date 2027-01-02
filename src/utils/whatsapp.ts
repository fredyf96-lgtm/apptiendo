import type {
  BusinessVertical,
  CierreCaja,
  Cliente,
  MetodoPago,
  MovimientoCartera,
  TiendaConfig,
  VentaItem,
} from '../types';
import { formatCOP, formatShortDate, formatShortDateTime, normalizeWhatsappCO } from './format';
import { getVerticalMeta } from '../config/verticals';

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const clean = normalizeWhatsappCO(phone);
  const encoded = encodeURIComponent(message);
  if (!clean) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${clean}?text=${encoded}`;
}

export function buildWhatsappAppUrl(phone: string, message: string): string {
  const clean = normalizeWhatsappCO(phone);
  const encoded = encodeURIComponent(message);
  if (!clean) {
    return `whatsapp://send?text=${encoded}`;
  }
  return `whatsapp://send?phone=${clean}&text=${encoded}`;
}

export function openWhatsapp(phone: string, message: string): string {
  const webUrl = buildWhatsappUrl(phone, message);
  if (typeof window !== 'undefined' && isMobileBrowser()) {
    // Open native WhatsApp app directly on Android/iOS instead of api.whatsapp.com download page
    const appUrl = buildWhatsappAppUrl(phone, message);
    window.location.href = appUrl;
    return appUrl;
  }
  window.open(webUrl, '_blank', 'noopener,noreferrer');
  return webUrl;
}

export function openWhatsappUrl(url: string): string {
  if (typeof window !== 'undefined' && isMobileBrowser()) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname === 'wa.me' || parsed.hostname === 'api.whatsapp.com') {
        const phone = parsed.hostname === 'wa.me'
          ? parsed.pathname.replace(/\D/g, '')
          : (parsed.searchParams.get('phone') || '').replace(/\D/g, '');
        const text = parsed.searchParams.get('text') || '';
        const appUrl = buildWhatsappAppUrl(phone, text);
        window.location.href = appUrl;
        return appUrl;
      }
    } catch {
      // fallback to web URL below
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return url;
}

function labelMetodo(metodo: MetodoPago, rubro?: BusinessVertical): string {
  if (metodo === 'efectivo') return 'Efectivo';
  if (metodo === 'transferencia') return 'Transferencia / Nequi';
  if (rubro === 'moda') return 'Plan Separe';
  return 'Fiado (A crédito)';
}

function resolveReceiptFooter(tienda: TiendaConfig): string {
  const raw = (tienda.mensajePieRecibo || '').trim();
  const isLegacyTiendaFooter = raw.toLowerCase() === '¡gracias por apoyar tu tienda de barrio!';
  if (!raw || (isLegacyTiendaFooter && tienda.rubro && tienda.rubro !== 'tienda')) {
    return getVerticalMeta(tienda.rubro).labels.defaultReceiptFooter;
  }
  return raw;
}

/**
 * Aviso legal de Habeas Data conforme a la Ley 1581 de 2012 y Decreto 1377 de 2013 (Colombia).
 * Adaptado al tipo de negocio para no mencionar fiados ni tienda en restaurantes o boutiques.
 */
export function buildHabeasDataClause(
  storeName: string,
  rubro?: BusinessVertical
): string {
  const cleanStore = storeName.trim() || 'este negocio';
  const purpose =
    rubro === 'comidas_rapidas' || rubro === 'restaurante'
      ? 'enviarte comprobantes de tus pedidos y compartir promociones de nuestro menú'
      : rubro === 'moda'
      ? 'enviarte comprobantes, gestionar tu Plan Separe y compartir novedades de nuestra boutique'
      : 'enviarte comprobantes, gestionar tu cuenta de fiados y compartir novedades de la tienda';

  return `_Aviso de Tratamiento de Datos (Ley 1581 de 2012): Al realizar tu compra y suministrar tu número de WhatsApp, autorizas de manera libre, previa y voluntaria a ${cleanStore} para tratar tus datos personales con la finalidad de ${purpose}. Puedes conocer, actualizar, rectificar o solicitar la eliminación de tus datos en cualquier momento respondiendo "ELIMINAR DATOS" a este chat._`;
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
  const storeName = tienda.nombreNegocio.trim() || 'Mi Negocio';
  const greeting = clienteNombre ? `Hola *${clienteNombre}* 👋` : 'Hola 👋';
  const isSepareSale = Boolean(separeInfo) || (metodoPago === 'fiado' && tienda.rubro === 'moda');

  const lines: string[] = [
    `*${storeName.toUpperCase()}*`,
    `${isSepareSale ? 'Comprobante Plan Separe' : 'Comprobante de compra'} · ${formatShortDate(fechaIso)}`,
    ...(operadorNombre ? [`Atendido por: ${operadorNombre}`] : []),
    '',
    greeting,
    isSepareSale
      ? 'Aquí tienes el detalle de tu *Plan Separe*:'
      : tienda.rubro === 'comidas_rapidas' || tienda.rubro === 'restaurante'
      ? 'Aquí tienes el resumen de tu pedido:'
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
    lines.push('');
    lines.push(
      `📌 *Política Plan Separe:* Si después de *5 días* de la fecha de compromiso no se completa el saldo total, el producto quedará disponible nuevamente para la venta.`
    );
  } else if (isSepareSale) {
    lines.push(`*Valor total prendas:* ${formatCOP(total)}`);
    lines.push(`*Forma de pago:* Plan Separe`);
    if (typeof saldoFiadoActual === 'number') {
      lines.push(`*Saldo pendiente:* ${formatCOP(saldoFiadoActual)}`);
    }
    lines.push('');
    lines.push(
      `📌 *Política Plan Separe:* Si después de *5 días* de la fecha de compromiso no se completa el saldo total, el producto quedará disponible nuevamente para la venta.`
    );
  } else {
    lines.push(`*Total:* ${formatCOP(total)}`);
    lines.push(`*Forma de pago:* ${labelMetodo(metodoPago, tienda.rubro)}`);
    if (metodoPago === 'fiado' && typeof saldoFiadoActual === 'number') {
      lines.push(`*Saldo pendiente total:* ${formatCOP(saldoFiadoActual)}`);
    }
  }

  if (includePdfNote) {
    lines.push('📎 *Ticket digital en PDF adjunto.*');
  }

  lines.push('');
  lines.push(resolveReceiptFooter(tienda));
  lines.push('');
  lines.push(buildHabeasDataClause(storeName, tienda.rubro));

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
  const storeName = tienda.nombreNegocio.trim() || 'Mi Negocio';
  const isModa = tienda.rubro === 'moda';
  const lines = [
    `*${storeName.toUpperCase()}*`,
    `${isModa ? 'Comprobante de abono · Plan Separe' : 'Comprobante de abono'} · ${formatShortDate(fechaIso)}`,
    ...(operadorNombre ? [`Recibido por: ${operadorNombre}`] : []),
    '',
    `Hola *${clienteNombre}* 😊`,
    `Confirmamos tu abono de *${formatCOP(montoAbono)}* (${
      metodo === 'efectivo' ? 'Efectivo' : 'Transferencia / Nequi'
    }).`,
    '',
    saldoRestante <= 0
      ? isModa
        ? '✅ *¡Tu Plan Separe quedó cancelado en $0!* Ya puedes recoger tu(s) prenda(s).'
        : '✅ *¡Tu cuenta quedó al día en $0!* Muchas gracias.'
      : `*Saldo pendiente actualizado:* ${formatCOP(saldoRestante)}`,
    ...(includePdfNote ? ['📎 *Comprobante de abono en PDF adjunto.*'] : []),
    '',
    resolveReceiptFooter(tienda),
    '',
    buildHabeasDataClause(storeName, tienda.rubro),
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
  const storeName = tienda.nombreNegocio.trim() || 'Mi Negocio';
  const isSepare = tienda.rubro === 'moda' || Boolean(cliente.separeProducto);
  const recentFiados = movimientos.filter((m) => m.tipo === 'fiado').slice(0, 5);
  const shortPrivacy = `_Protección de datos (Ley 1581/2012): Si deseas actualizar o suprimir tus datos de ${storeName}, responde "ELIMINAR DATOS"._`;

  if (tone === 'detalle') {
    const lines = [
      `*${storeName.toUpperCase()}* — ${isSepare ? 'Estado de tu Plan Separe' : 'Estado de cuenta'}`,
      '',
      `Hola *${cliente.nombre}* 😊`,
      isSepare
        ? 'Te comparto el resumen actualizado de tu *Plan Separe*:'
        : 'Te comparto el resumen reciente de tu cuenta en la tienda:',
      '',
    ];
    if (isSepare && cliente.separeProducto) {
      lines.push(`👗 *Prenda(s):* ${cliente.separeProducto}`);
      if (typeof cliente.separeTotal === 'number' && cliente.separeTotal > 0) {
        lines.push(`• Valor total: ${formatCOP(cliente.separeTotal)}`);
        lines.push(`• Abonado a la fecha: ${formatCOP(cliente.separeAbonado || 0)}`);
      }
      if (cliente.separeFechaCompromiso) {
        lines.push(`• Fecha compromiso: ${formatShortDate(cliente.separeFechaCompromiso)}`);
      }
      lines.push('');
    } else if (recentFiados.length > 0) {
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
      isSepare
        ? `Te recordamos que tienes un saldo pendiente de *${formatCOP(cliente.saldoDeuda)}* en tu Plan Separe${cliente.separeProducto ? ` (${cliente.separeProducto})` : ''}.`
        : `Te recordamos que tienes un saldo pendiente de *${formatCOP(cliente.saldoDeuda)}* en tu cuenta de fiados.`,
      isSepare
        ? 'Agradecemos nos confirmes cuándo puedes abonar o cancelar para mantener reservada tu prenda.'
        : 'Agradecemos mucho que nos confirmes cuándo puedes pasar a cancelar o abonar para mantener tu cupo activo.',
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
    isSepare
      ? `Paso por aquí para recordarte con cariño el saldo pendiente de *${formatCOP(cliente.saldoDeuda)}* de tu Plan Separe${cliente.separeProducto ? ` (*${cliente.separeProducto}*)` : ''}.`
      : `Paso por aquí para recordarte con mucho cariño tu saldito pendiente de *${formatCOP(cliente.saldoDeuda)}*.`,
    isSepare
      ? 'Cuando te quede fácil pasar o hacernos un Nequi/transferencia nos cuentas para alistarte tu prenda. ¡Un abrazo!'
      : 'Cuando te quede fácil pasar o hacernos un Nequi/transferencia nos cuentas. ¡Un abrazo y gracias por comprar en el barrio!',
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
  const vMeta = getVerticalMeta(tienda.rubro);
  const storeName = (tienda.nombreNegocio || 'MI NEGOCIO').toUpperCase();
  const hasCredit = vMeta.creditMode !== 'none';
  const isSepare = vMeta.creditMode === 'separe';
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
    `• Total vendido: *${formatCOP(cierre.totalVentas)}* (${cierre.numVentas} ${vMeta.usesKitchenIngredients ? 'pedidos' : 'tickets'})`,
    `• Ventas en Efectivo: ${formatCOP(cierre.ventasEfectivo)}`,
    `• Ventas en Nequi / Transf.: ${formatCOP(cierre.ventasTransferencia)}`,
    ...(hasCredit
      ? [
          isSepare
            ? `• Plan Separe (total separado): ${formatCOP(cierre.ventasFiado)} · Pendiente hoy: ${formatCOP(
                Math.max(
                  0,
                  cierre.ventasFiado -
                    Math.min(
                      cierre.ventasFiado,
                      cierre.abonosEfectivo + cierre.abonosTransferencia
                    )
                )
              )}`
            : `• Ventas Fiadas: ${formatCOP(cierre.ventasFiado)}`,
        ]
      : []),
    '',
    `💵 *ARQUEO DE CAJA (EFECTIVO):*`,
    ...(hasCredit
      ? [
          `• Abonos (${isSepare ? 'Separe' : 'cartera'}) en efectivo: ${formatCOP(cierre.abonosEfectivo)}`,
          `• Abonos en Nequi / Transf.: ${formatCOP(cierre.abonosTransferencia)}`,
        ]
      : []),
    `• Efectivo esperado en cajón: *${formatCOP(cierre.efectivoEsperado)}*`,
    `• Efectivo contado real: *${formatCOP(cierre.efectivoContado)}*`,
    `• Resultado arqueo: ${diffLabel}`,
    ...(hasCredit
      ? [
          '',
          `📒 *${isSepare ? 'Saldo total Plan Separe' : 'Cartera total por cobrar'}:* ${formatCOP(cierre.carteraTotal)}`,
        ]
      : []),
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
