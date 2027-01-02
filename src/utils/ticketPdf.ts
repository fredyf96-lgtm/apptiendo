import type { MetodoPago, TiendaConfig, VentaItem } from '../types';
import {
  formatCOP,
  formatShortDate,
  formatShortDateTime,
  formatWhatsappDisplay,
  normalizeWhatsappCO,
} from './format';
import { openWhatsapp } from './whatsapp';

export interface SepareTicketInfo {
  producto: string;
  totalPrenda: number;
  abonoInicial: number;
  saldoRestante: number;
  fechaCompromiso?: string;
}

export interface SaleTicketPdfPayload {
  tienda: TiendaConfig;
  clienteNombre: string;
  clienteWhatsapp?: string;
  items: VentaItem[];
  total: number;
  metodoPago: MetodoPago;
  saldoFiadoActual?: number;
  separeInfo?: SepareTicketInfo;
  fechaIso: string;
  operadorNombre?: string;
  nota?: string;
  turnoNumero?: number;
  mesaLabel?: string;
  ticketCodigo?: string;
}

export interface AbonoTicketPdfPayload {
  tienda: TiendaConfig;
  clienteNombre: string;
  clienteWhatsapp?: string;
  montoAbono: number;
  metodo: 'efectivo' | 'transferencia';
  saldoAnterior?: number;
  saldoRestante: number;
  separeProducto?: string;
  separeFechaCompromiso?: string;
  fechaIso: string;
  operadorNombre?: string;
  nota?: string;
}

export interface PreparedTicketPdf {
  blob: Blob;
  filename: string;
  title: string;
  phone: string;
  message: string;
  summaryLabel: string;
}

function safePdfText(str: string, max = 140): string {
  const clean = (str || '')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function slugifyFile(name: string): string {
  return (
    (name || 'Tienda')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 22) || 'Tienda'
  );
}

function buildDateStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(Date.now()).slice(-6);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function labelMetodoPago(metodo: MetodoPago, isSepare = false): string {
  if (metodo === 'efectivo') return 'Efectivo';
  if (metodo === 'transferencia') return 'Nequi / Transferencia';
  return isSepare ? 'Plan Separe' : 'Fiado (A credito)';
}

function drawDashedLine(
  doc: {
    setDrawColor: (r: number, g: number, b: number) => void;
    setLineWidth: (w: number) => void;
    line: (x1: number, y1: number, x2: number, y2: number) => void;
  },
  x1: number,
  x2: number,
  y: number
) {
  doc.setDrawColor(196, 206, 201);
  doc.setLineWidth(0.22);
  const dash = 1.6;
  const gap = 1.3;
  let x = x1;
  while (x < x2) {
    doc.line(x, y, Math.min(x + dash, x2), y);
    x += dash + gap;
  }
}

export async function generateSaleTicketPdfBlob(
  data: SaleTicketPdfPayload
): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const ticketW = 80;
  const margin = 5;
  const contentW = ticketW - margin * 2;

  const storeName = safePdfText(data.tienda.nombreNegocio || 'MI TIENDA', 60).toUpperCase();
  const city = safePdfText(data.tienda.ciudad || 'Colombia', 38);
  const storeWa = data.tienda.whatsappTienda
    ? formatWhatsappDisplay(data.tienda.whatsappTienda)
    : '';
  const subLine = [city, storeWa ? `WA: ${storeWa}` : ''].filter(Boolean).join(' · ') || 'Colombia';

  const customerName = safePdfText(data.clienteNombre || 'Cliente mostrador', 48);
  const customerWa = data.clienteWhatsapp
    ? formatWhatsappDisplay(data.clienteWhatsapp)
    : '';
  const dateLabel = safePdfText(formatShortDateTime(data.fechaIso), 32);
  const operator = safePdfText(data.operadorNombre || '', 30);
  const nota = safePdfText(data.nota || '', 120);
  const rawFooter = (data.tienda.mensajePieRecibo || '').trim();
  const resolvedFooter =
    !rawFooter ||
    (rawFooter.toLowerCase() === '¡gracias por apoyar tu tienda de barrio!' &&
      data.tienda.rubro &&
      data.tienda.rubro !== 'tienda')
      ? data.tienda.rubro === 'comidas_rapidas' || data.tienda.rubro === 'restaurante'
        ? '¡Gracias por tu pedido! ¡Buen provecho!'
        : '¡Gracias por tu compra!'
      : rawFooter;
  const footerNote = safePdfText(resolvedFooter, 120);
  const isSepare = Boolean(data.separeInfo) || (data.metodoPago === 'fiado' && data.tienda.rubro === 'moda');
  const headerSubtitle = isSepare
    ? 'COMPROBANTE DE PLAN SEPARE'
    : 'COMPROBANTE DIGITAL DE COMPRA';

  const ticketNum =
    data.ticketCodigo ||
    (typeof data.turnoNumero === 'number'
      ? `TURNO #${String(data.turnoNumero).padStart(2, '0')}`
      : isSepare
      ? `SEP-${buildDateStamp(data.fechaIso).slice(-6)}`
      : `T-${buildDateStamp(data.fechaIso).slice(-6)}`);

  // Pre-measure EVERY wrapped text block so nothing can EVER overlap
  const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, 240] });

  measureDoc.setFont('helvetica', 'bold');
  measureDoc.setFontSize(10.5);
  const storeNameLines = (measureDoc.splitTextToSize(storeName, contentW - 2) as string[]).slice(0, 3);

  measureDoc.setFont('helvetica', 'normal');
  measureDoc.setFontSize(7.2);
  const subLines = (measureDoc.splitTextToSize(subLine, contentW - 2) as string[]).slice(0, 2);

  measureDoc.setFontSize(7.6);
  const customerNameLines = (measureDoc.splitTextToSize(customerName, contentW - 14) as string[]).slice(0, 2);

  measureDoc.setFontSize(7.8);
  const measuredItems = data.items.map((it) => {
    const cleanName = safePdfText(it.nombre, 95);
    const wrapped = (measureDoc.splitTextToSize(cleanName, contentW - 24) as string[]).slice(0, 3);
    return {
      ...it,
      wrapped,
    };
  });

  measureDoc.setFontSize(7.2);
  const notaLines = nota
    ? (measureDoc.splitTextToSize(nota, contentW - 4) as string[]).slice(0, 3)
    : [];
  const separeProdLines = data.separeInfo?.producto
    ? (measureDoc.splitTextToSize(safePdfText(data.separeInfo.producto, 130), contentW - 5) as string[]).slice(0, 3)
    : [];
  const separePolicyText =
    'Politica Plan Separe: Si despues de 5 dias de la fecha de compromiso no se completa el saldo, el producto quedara disponible nuevamente para la venta.';
  measureDoc.setFont('helvetica', 'normal');
  measureDoc.setFontSize(6.2);
  const separePolicyLines = data.separeInfo
    ? (measureDoc.splitTextToSize(separePolicyText, contentW - 5) as string[])
    : [];

  measureDoc.setFont('helvetica', 'bold');
  measureDoc.setFontSize(7.4);
  const footerLines = (measureDoc.splitTextToSize(footerNote, contentW - 2) as string[]).slice(0, 3);

  const habeasText = `Aviso Ley 1581/2012: Al suministrar tu WhatsApp autorizas a ${storeName} el envio de comprobantes y gestion de tu cuenta. Responde ELIMINAR DATOS para revocar.`;
  measureDoc.setFont('helvetica', 'normal');
  measureDoc.setFontSize(6);
  const habeasLines = measureDoc.splitTextToSize(habeasText, contentW - 2) as string[];

  // Compute exact header height and exact total page height
  const headerH =
    6 +
    storeNameLines.length * 4.5 +
    1.8 +
    subLines.length * 3.3 +
    5.6;

  let estH = headerH + 6; // below header
  estH += 10; // ticket pill
  estH += customerNameLines.length * 3.8 + 1.4;
  if (customerWa) estH += 4.3;
  if (operator) estH += 4.3;
  if (data.mesaLabel) estH += 4.6;
  if (notaLines.length > 0) estH += notaLines.length * 3.4 + 5.2;
  estH += 10.5; // dashed + table header + dashed
  for (const it of measuredItems) {
    const rowTextH = Math.max(1, it.wrapped.length) * 3.6;
    estH += rowTextH + (it.cantidad > 1 ? 3.5 : 2.2);
  }
  estH += 19.5; // total box + payment method
  if (data.separeInfo) {
    estH += 24 + separeProdLines.length * 3.4 + separePolicyLines.length * 2.9;
  } else if (data.metodoPago === 'fiado' && typeof data.saldoFiadoActual === 'number') {
    estH += 13.5;
  }
  estH += 6 + footerLines.length * 3.6 + 3;
  estH += habeasLines.length * 2.8 + 9;

  const pageH = Math.max(122, Math.ceil(estH));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, pageH] });

  // Clean paper background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, ticketW, pageH, 'F');

  // Dynamic emerald brand header (guaranteed zero overlap!)
  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, ticketW, headerH, 'F');

  let hy = 6.6;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  for (const line of storeNameLines) {
    doc.text(line, ticketW / 2, hy, { align: 'center' });
    hy += 4.5;
  }

  hy += 0.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(214, 238, 226);
  for (const line of subLines) {
    doc.text(line, ticketW / 2, hy, { align: 'center' });
    hy += 3.3;
  }

  hy += 1.4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(168, 224, 198);
  doc.text(headerSubtitle, ticketW / 2, hy, { align: 'center' });

  let y = headerH + 6.5;

  // Ticket code & date pill
  doc.setFillColor(242, 247, 244);
  doc.roundedRect(margin, y - 4, contentW, 7.6, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 61, 46);
  doc.text(ticketNum, margin + 2.2, y + 0.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(dateLabel, ticketW - margin - 2.2, y + 0.8, { align: 'right' });

  y += 8.2;

  // Customer & operator metadata
  doc.setFontSize(7.6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Cliente:', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(customerNameLines, margin + 13.5, y);
  y += customerNameLines.length * 3.8 + 0.8;

  if (customerWa) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('WhatsApp:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(customerWa, margin + 16.8, y);
    y += 4.2;
  }

  if (operator) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Atendio:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(operator, margin + 13.8, y);
    y += 4.2;
  }

  if (data.mesaLabel) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    doc.text(`Mesa / Servicio: ${safePdfText(data.mesaLabel, 34)}`, margin, y);
    y += 4.5;
  }

  if (notaLines.length > 0) {
    const boxH = notaLines.length * 3.4 + 3.2;
    doc.setFillColor(255, 251, 235);
    doc.roundedRect(margin, y - 2.6, contentW, boxH, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(146, 64, 14);
    doc.text(notaLines, margin + 2, y + 0.7);
    y += boxH + 1.8;
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4.2;

  // Items header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(100, 116, 139);
  doc.text('CANT  PRODUCTO', margin, y);
  doc.text('SUBTOTAL', ticketW - margin, y, { align: 'right' });
  y += 2.2;
  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4.2;

  // Item rows
  for (const it of measuredItems) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${it.cantidad}x`, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.text(it.wrapped, margin + 7.5, y);

    doc.setFont('helvetica', 'bold');
    doc.text(formatCOP(it.subtotal), ticketW - margin, y, { align: 'right' });

    const lineSpan = Math.max(1, it.wrapped.length) * 3.6;
    if (it.cantidad > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(100, 116, 139);
      doc.text(`${formatCOP(it.precioUnitario)} c/u`, margin + 7.5, y + lineSpan - 0.4);
      y += lineSpan + 3.2;
    } else {
      y += lineSpan + 2;
    }
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 3.6;

  // Total highlight box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, 11, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(6, 95, 70);
  doc.text(isSepare ? 'VALOR TOTAL PRENDAS' : 'TOTAL PAGADO', margin + 2.8, y + 6.9);

  doc.setFontSize(11.8);
  doc.setTextColor(15, 61, 46);
  doc.text(formatCOP(data.total), ticketW - margin - 2.8, y + 7.2, { align: 'right' });
  y += 14.5;

  // Payment method line
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text('Forma de pago:', margin, y);
  doc.setTextColor(15, 23, 42);
  doc.text(labelMetodoPago(data.metodoPago, isSepare), ticketW - margin, y, { align: 'right' });
  y += 5;

  // Structured Plan Separe box (Moda) or Fiado balance box (Tienda)
  if (data.separeInfo) {
    const sepBoxH = 21 + separeProdLines.length * 3.4 + separePolicyLines.length * 2.9;
    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.32);
    doc.roundedRect(margin, y - 0.5, contentW, sepBoxH, 1.8, 1.8, 'FD');

    let sy = y + 3.6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(180, 83, 9);
    doc.text('DETALLE DEL PLAN SEPARE', margin + 2.5, sy);
    sy += 3.8;

    if (separeProdLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(120, 53, 15);
      doc.text(separeProdLines, margin + 2.5, sy);
      sy += separeProdLines.length * 3.4 + 0.6;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(6, 95, 70);
    doc.text('Abono hoy (separo con):', margin + 2.5, sy);
    doc.text(formatCOP(data.separeInfo.abonoInicial), ticketW - margin - 2.5, sy, { align: 'right' });
    sy += 4.2;

    doc.setTextColor(180, 83, 9);
    doc.text('Saldo pendiente:', margin + 2.5, sy);
    doc.setFontSize(8.8);
    doc.text(formatCOP(data.separeInfo.saldoRestante), ticketW - margin - 2.5, sy, { align: 'right' });
    sy += 4.2;

    if (data.separeInfo.fechaCompromiso) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(120, 53, 15);
      doc.text(
        `Fecha compromiso pago: ${safePdfText(formatShortDate(data.separeInfo.fechaCompromiso), 24)}`,
        margin + 2.5,
        sy
      );
      sy += 3.4;
    }

    if (separePolicyLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(146, 64, 14);
      doc.text(separePolicyLines, margin + 2.5, sy);
    }

    y += sepBoxH + 2.5;
  } else if (data.metodoPago === 'fiado' && typeof data.saldoFiadoActual === 'number') {
    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y - 0.8, contentW, 10, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(180, 83, 9);
    doc.text('SALDO PENDIENTE TOTAL', margin + 2.5, y + 5.2);
    doc.setFontSize(9.5);
    doc.text(formatCOP(data.saldoFiadoActual), ticketW - margin - 2.5, y + 5.5, {
      align: 'right',
    });
    y += 12.5;
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4.6;

  // Store custom thank-you / policy message
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  doc.text(footerLines, ticketW / 2, y, { align: 'center' });
  y += footerLines.length * 3.6 + 2.5;

  // Legal Habeas Data footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  doc.text(habeasLines, ticketW / 2, y, { align: 'center' });
  y += habeasLines.length * 2.8 + 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 61, 46);
  doc.text('Comprobante emitido con APPTIENDO', ticketW / 2, Math.min(pageH - 3.5, y), {
    align: 'center',
  });

  const prefix = isSepare ? 'Separe' : 'Ticket';
  const filename = `${prefix}_${slugifyFile(data.tienda.nombreNegocio)}_${buildDateStamp(data.fechaIso)}.pdf`;
  return { blob: doc.output('blob'), filename };
}

export async function generateAbonoTicketPdfBlob(
  data: AbonoTicketPdfPayload
): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const ticketW = 80;
  const margin = 5;
  const contentW = ticketW - margin * 2;

  const storeName = safePdfText(data.tienda.nombreNegocio || 'MI TIENDA', 60).toUpperCase();
  const city = safePdfText(data.tienda.ciudad || 'Colombia', 38);
  const storeWa = data.tienda.whatsappTienda
    ? formatWhatsappDisplay(data.tienda.whatsappTienda)
    : '';
  const subLine = [city, storeWa ? `WA: ${storeWa}` : ''].filter(Boolean).join(' · ') || 'Colombia';
  const customerName = safePdfText(data.clienteNombre || 'Cliente', 46);
  const customerWa = data.clienteWhatsapp
    ? formatWhatsappDisplay(data.clienteWhatsapp)
    : '';
  const dateLabel = safePdfText(formatShortDateTime(data.fechaIso), 32);
  const thanks = safePdfText(
    data.tienda.mensajePieRecibo || '¡Gracias por tu confianza y puntualidad!',
    110
  );

  // Measure every wrapped text block dynamically
  const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, 200] });
  measureDoc.setFont('helvetica', 'bold');
  measureDoc.setFontSize(10.5);
  const storeNameLines = (measureDoc.splitTextToSize(storeName, contentW - 2) as string[]).slice(0, 3);

  measureDoc.setFont('helvetica', 'normal');
  measureDoc.setFontSize(7.2);
  const subLines = (measureDoc.splitTextToSize(subLine, contentW - 2) as string[]).slice(0, 2);

  measureDoc.setFontSize(7.6);
  const customerLines = (measureDoc.splitTextToSize(customerName, contentW - 14) as string[]).slice(0, 2);
  const separeLines = data.separeProducto
    ? (measureDoc.splitTextToSize(`Prenda: ${safePdfText(data.separeProducto, 120)}`, contentW - 4) as string[]).slice(0, 3)
    : [];

  measureDoc.setFont('helvetica', 'bold');
  measureDoc.setFontSize(7.4);
  const thanksLines = (measureDoc.splitTextToSize(thanks, contentW - 2) as string[]).slice(0, 3);

  measureDoc.setFont('helvetica', 'normal');
  measureDoc.setFontSize(6);
  const habeasLines = measureDoc.splitTextToSize(
    `Aviso Ley 1581/2012: Tratamiento de datos autorizado para ${storeName}. Responde ELIMINAR DATOS para revocar.`,
    contentW - 2
  ) as string[];

  const headerH =
    6 +
    storeNameLines.length * 4.5 +
    1.8 +
    subLines.length * 3.3 +
    5.6;

  let estH = headerH + 6.5 + 9.5;
  estH += customerLines.length * 3.8 + 1.5;
  if (customerWa) estH += 4.5;
  if (data.operadorNombre) estH += 4.5;
  if (separeLines.length > 0) estH += separeLines.length * 3.5 + 5;
  if (data.separeFechaCompromiso) estH += 4.5;
  estH += 36; // abono box + saldo anterior + saldo restante
  estH += 8 + thanksLines.length * 3.6 + 3 + habeasLines.length * 2.8 + 9;

  const pageH = Math.max(128, Math.ceil(estH));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, pageH] });

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, ticketW, pageH, 'F');

  // Dynamic emerald header
  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, ticketW, headerH, 'F');

  let hy = 6.6;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  for (const line of storeNameLines) {
    doc.text(line, ticketW / 2, hy, { align: 'center' });
    hy += 4.5;
  }

  hy += 0.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(214, 238, 226);
  for (const line of subLines) {
    doc.text(line, ticketW / 2, hy, { align: 'center' });
    hy += 3.3;
  }

  hy += 1.4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(168, 224, 198);
  doc.text(
    data.separeProducto ? 'COMPROBANTE DE ABONO · PLAN SEPARE' : 'COMPROBANTE DE ABONO DE CARTERA',
    ticketW / 2,
    hy,
    { align: 'center' }
  );

  let y = headerH + 6.5;

  doc.setFillColor(242, 247, 244);
  doc.roundedRect(margin, y - 4, contentW, 7.6, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 61, 46);
  doc.text(`ABONO #${buildDateStamp(data.fechaIso).slice(-6)}`, margin + 2.2, y + 0.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(dateLabel, ticketW - margin - 2.2, y + 0.8, { align: 'right' });
  y += 8.6;

  doc.setFontSize(7.6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Cliente:', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(customerLines, margin + 13.5, y);
  y += customerLines.length * 3.8 + 1;

  if (customerWa) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('WhatsApp:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(customerWa, margin + 16.8, y);
    y += 4.3;
  }

  if (data.operadorNombre) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Recibio:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText(data.operadorNombre, 28), margin + 14, y);
    y += 4.3;
  }

  if (separeLines.length > 0) {
    const boxH = separeLines.length * 3.4 + 3;
    doc.setFillColor(255, 251, 235);
    doc.roundedRect(margin, y - 2.4, contentW, boxH, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(146, 64, 14);
    doc.text(separeLines, margin + 2, y + 0.8);
    y += boxH + 1.5;
  }

  if (data.separeFechaCompromiso && data.saldoRestante > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(180, 83, 9);
    doc.text(
      `Compromiso de pago: ${safePdfText(formatShortDate(data.separeFechaCompromiso), 24)}`,
      margin,
      y
    );
    y += 4.3;
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4.8;

  // Abono amount box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, 13, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(6, 95, 70);
  doc.text('ABONO RECIBIDO', margin + 3, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    data.metodo === 'efectivo' ? 'Efectivo' : 'Nequi / Transferencia',
    margin + 3,
    y + 9.8
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(15, 61, 46);
  doc.text(formatCOP(data.montoAbono), ticketW - margin - 3, y + 8.2, { align: 'right' });
  y += 17;

  if (typeof data.saldoAnterior === 'number' && data.saldoAnterior > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text('Saldo anterior:', margin, y);
    doc.text(formatCOP(data.saldoAnterior), ticketW - margin, y, { align: 'right' });
    y += 5;
  }

  // Remaining balance box
  const paidOff = data.saldoRestante <= 0;
  doc.setFillColor(paidOff ? 220 : 255, paidOff ? 252 : 247, paidOff ? 231 : 237);
  doc.setDrawColor(paidOff ? 22 : 245, paidOff ? 163 : 158, paidOff ? 74 : 11);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 11, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(paidOff ? 21 : 180, paidOff ? 128 : 83, paidOff ? 61 : 9);
  if (paidOff) {
    doc.text(
      data.separeProducto ? '¡SEPARE CANCELADO EN $0!' : '¡CUENTA AL DIA EN $0!',
      ticketW / 2,
      y + 6.8,
      { align: 'center' }
    );
  } else {
    doc.text('SALDO PENDIENTE', margin + 2.8, y + 6.6);
    doc.setFontSize(10);
    doc.text(formatCOP(data.saldoRestante), ticketW - margin - 2.8, y + 6.9, {
      align: 'right',
    });
  }
  y += 15;

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4.6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  doc.text(thanksLines, ticketW / 2, y, { align: 'center' });
  y += thanksLines.length * 3.6 + 2.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  doc.text(habeasLines, ticketW / 2, y, { align: 'center' });
  y += habeasLines.length * 2.8 + 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 61, 46);
  doc.text('Comprobante emitido con APPTIENDO', ticketW / 2, Math.min(pageH - 3.5, y), {
    align: 'center',
  });

  const filename = `Abono_${slugifyFile(data.tienda.nombreNegocio)}_${buildDateStamp(data.fechaIso)}.pdf`;
  return { blob: doc.output('blob'), filename };
}

export function triggerTicketPdfDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function canNativeSharePdfFiles(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    canShare?: (d: { files?: File[] }) => boolean;
    share?: (d: { files?: File[]; text?: string; title?: string }) => Promise<void>;
  };
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    const probe = new File(['%PDF'], 'ticket.pdf', { type: 'application/pdf' });
    return nav.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function sharePreparedTicketNative(
  ticket: PreparedTicketPdf
): Promise<'shared' | 'aborted' | 'unsupported'> {
  const nav = navigator as Navigator & {
    canShare?: (d: { files?: File[] }) => boolean;
    share?: (d: { files?: File[]; text?: string; title?: string }) => Promise<void>;
  };
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') {
    return 'unsupported';
  }
  const file = new File([ticket.blob], ticket.filename, { type: 'application/pdf' });
  try {
    if (!nav.canShare({ files: [file] })) return 'unsupported';
    await nav.share({
      title: ticket.title,
      text: ticket.message,
      files: [file],
    });
    return 'shared';
  } catch (err: unknown) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return 'aborted';
    }
    return 'unsupported';
  }
}

export async function deliverTicketPdfAndWhatsapp(params: {
  blob: Blob;
  filename: string;
  title: string;
  phone: string;
  message: string;
  summaryLabel: string;
  tryNativeFirst?: boolean;
}): Promise<{
  mode: 'shared_native' | 'downloaded_and_whatsapp';
  prepared: PreparedTicketPdf;
}> {
  const cleanPhone = normalizeWhatsappCO(params.phone);
  const prepared: PreparedTicketPdf = {
    blob: params.blob,
    filename: params.filename,
    title: params.title,
    phone: cleanPhone,
    message: params.message,
    summaryLabel: params.summaryLabel,
  };

  if (params.tryNativeFirst && canNativeSharePdfFiles()) {
    const res = await sharePreparedTicketNative(prepared);
    if (res === 'shared' || res === 'aborted') {
      return { mode: 'shared_native', prepared };
    }
  }

  triggerTicketPdfDownload(params.blob, params.filename);
  openWhatsapp(cleanPhone, params.message);
  return { mode: 'downloaded_and_whatsapp', prepared };
}
