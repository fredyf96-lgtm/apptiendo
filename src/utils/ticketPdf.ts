import type { MetodoPago, TiendaConfig, VentaItem } from '../types';
import {
  formatCOP,
  formatShortDateTime,
  formatWhatsappDisplay,
  normalizeWhatsappCO,
} from './format';
import { openWhatsapp } from './whatsapp';

export interface SaleTicketPdfPayload {
  tienda: TiendaConfig;
  clienteNombre: string;
  clienteWhatsapp?: string;
  items: VentaItem[];
  total: number;
  metodoPago: MetodoPago;
  saldoFiadoActual?: number;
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

function labelMetodoPago(metodo: MetodoPago): string {
  if (metodo === 'efectivo') return 'Efectivo';
  if (metodo === 'transferencia') return 'Nequi / Transferencia';
  return 'Fiado (A credito)';
}

function drawDashedLine(
  doc: { setDrawColor: (r: number, g: number, b: number) => void; setLineWidth: (w: number) => void; line: (x1: number, y1: number, x2: number, y2: number) => void },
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

  const storeName = safePdfText(data.tienda.nombreNegocio || 'MI TIENDA', 38).toUpperCase();
  const city = safePdfText(data.tienda.ciudad || 'Colombia', 34);
  const storeWa = data.tienda.whatsappTienda
    ? formatWhatsappDisplay(data.tienda.whatsappTienda)
    : '';
  const customerName = safePdfText(data.clienteNombre || 'Cliente mostrador', 34);
  const customerWa = data.clienteWhatsapp
    ? formatWhatsappDisplay(data.clienteWhatsapp)
    : '';
  const dateLabel = safePdfText(formatShortDateTime(data.fechaIso), 30);
  const operator = safePdfText(data.operadorNombre || '', 26);
  const nota = safePdfText(data.nota || '', 90);
  const footerNote = safePdfText(
    data.tienda.mensajePieRecibo || '¡Gracias por tu compra!',
    110
  );
  const ticketNum =
    data.ticketCodigo ||
    (typeof data.turnoNumero === 'number'
      ? `TURNO #${String(data.turnoNumero).padStart(2, '0')}`
      : `T-${buildDateStamp(data.fechaIso).slice(-6)}`);

  // Pre-measure wrapped lines using a scratch doc to get exact dynamic ticket height
  const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, 200] });
  measureDoc.setFont('helvetica', 'normal');
  measureDoc.setFontSize(8);

  const measuredItems = data.items.map((it) => {
    const cleanName = safePdfText(it.nombre, 85);
    const wrapped = measureDoc.splitTextToSize(cleanName, contentW - 22) as string[];
    return {
      ...it,
      wrapped: wrapped.slice(0, 3),
    };
  });

  const notaLines = nota
    ? (measureDoc.splitTextToSize(nota, contentW - 4) as string[]).slice(0, 3)
    : [];
  const footerLines = (measureDoc.splitTextToSize(footerNote, contentW - 2) as string[]).slice(0, 3);
  const habeasText = `Aviso Ley 1581/2012: Al suministrar tu WhatsApp autorizas a ${storeName} el envio de comprobantes y gestion de tu cuenta. Responde ELIMINAR DATOS para revocar.`;
  measureDoc.setFontSize(6.2);
  const habeasLines = measureDoc.splitTextToSize(habeasText, contentW - 2) as string[];

  // Calculate exact height so the ticket always fits on 1 crisp page
  let estH = 26; // brand header
  estH += 10; // receipt badge + code
  estH += 16; // date, client, operator
  if (customerWa) estH += 4;
  if (data.mesaLabel) estH += 4.5;
  if (notaLines.length > 0) estH += 4 + notaLines.length * 3.5;
  estH += 9; // table header + separators
  for (const it of measuredItems) {
    estH += Math.max(1, it.wrapped.length) * 3.6 + 2.8;
  }
  estH += 22; // total highlight box + payment method
  if (data.metodoPago === 'fiado' && typeof data.saldoFiadoActual === 'number') {
    estH += 13;
  }
  estH += 6 + footerLines.length * 3.5;
  estH += 5 + habeasLines.length * 2.8;
  estH += 10; // bottom brand footer & breathing room

  const pageH = Math.max(115, Math.ceil(estH));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, pageH] });

  // Soft paper background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, ticketW, pageH, 'F');

  // Top emerald brand header
  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, ticketW, 21, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(storeName, ticketW / 2, 8.2, { align: 'center', maxWidth: contentW });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(214, 238, 226);
  const subLine = [city, storeWa ? `WA: ${storeWa}` : ''].filter(Boolean).join('  ·  ');
  doc.text(subLine || 'Colombia', ticketW / 2, 13.6, { align: 'center', maxWidth: contentW });

  doc.setFontSize(6.6);
  doc.setTextColor(168, 224, 198);
  doc.text('COMPROBANTE DIGITAL DE COMPRA', ticketW / 2, 18.2, { align: 'center' });

  let y = 26;

  // Ticket code & date pill
  doc.setFillColor(242, 247, 244);
  doc.roundedRect(margin, y - 3.6, contentW, 7.2, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 61, 46);
  doc.text(ticketNum, margin + 2.2, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(dateLabel, ticketW - margin - 2.2, y + 1, { align: 'right' });

  y += 8.2;

  // Customer & operator metadata
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Cliente:', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(customerName, margin + 13, y, { maxWidth: contentW - 13 });
  y += 4.2;

  if (customerWa) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('WhatsApp:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(customerWa, margin + 16.5, y);
    y += 4.2;
  }

  if (operator) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Atendio:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(operator, margin + 13.5, y);
    y += 4.2;
  }

  if (data.mesaLabel) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    doc.text(`Mesa / Servicio: ${safePdfText(data.mesaLabel, 34)}`, margin, y);
    y += 4.4;
  }

  if (notaLines.length > 0) {
    doc.setFillColor(255, 251, 235);
    const boxH = notaLines.length * 3.5 + 2.8;
    doc.roundedRect(margin, y - 2.6, contentW, boxH, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(146, 64, 14);
    doc.text(notaLines, margin + 2, y + 0.6);
    y += boxH + 1.5;
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4.2;

  // Items header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text('CANT  PRODUCTO', margin, y);
  doc.text('SUBTOTAL', ticketW - margin, y, { align: 'right' });
  y += 2.2;
  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 4;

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

    const lineSpan = Math.max(1, it.wrapped.length) * 3.5;
    if (it.cantidad > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(100, 116, 139);
      doc.text(`${formatCOP(it.precioUnitario)} c/u`, margin + 7.5, y + lineSpan - 0.5);
      y += lineSpan + 2.8;
    } else {
      y += lineSpan + 1.8;
    }
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 3.5;

  // Total highlight box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, 11, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL PAGADO', margin + 3, y + 6.9);

  doc.setFontSize(12);
  doc.setTextColor(15, 61, 46);
  doc.text(formatCOP(data.total), ticketW - margin - 3, y + 7.2, { align: 'right' });
  y += 14.5;

  // Payment method line
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text('Forma de pago:', margin, y);
  doc.setTextColor(15, 23, 42);
  doc.text(labelMetodoPago(data.metodoPago), ticketW - margin, y, { align: 'right' });
  y += 5;

  // Fiado balance callout
  if (data.metodoPago === 'fiado' && typeof data.saldoFiadoActual === 'number') {
    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y - 1, contentW, 10, 1.8, 1.8, 'FD');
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
  y += 4.5;

  // Store custom thank-you / policy message
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(footerLines, ticketW / 2, y, { align: 'center' });
  y += footerLines.length * 3.5 + 2.5;

  // Legal Habeas Data footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  doc.text(habeasLines, ticketW / 2, y, { align: 'center' });
  y += habeasLines.length * 2.7 + 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 61, 46);
  doc.text('Comprobante emitido con APPTIENDO', ticketW / 2, Math.min(pageH - 3.5, y), {
    align: 'center',
  });

  const filename = `Ticket_${slugifyFile(data.tienda.nombreNegocio)}_${buildDateStamp(data.fechaIso)}.pdf`;
  return { blob: doc.output('blob'), filename };
}

export async function generateAbonoTicketPdfBlob(
  data: AbonoTicketPdfPayload
): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const ticketW = 80;
  const margin = 5;
  const contentW = ticketW - margin * 2;
  const pageH = 128;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [ticketW, pageH] });
  const storeName = safePdfText(data.tienda.nombreNegocio || 'MI TIENDA', 38).toUpperCase();
  const city = safePdfText(data.tienda.ciudad || 'Colombia', 34);
  const storeWa = data.tienda.whatsappTienda
    ? formatWhatsappDisplay(data.tienda.whatsappTienda)
    : '';
  const customerName = safePdfText(data.clienteNombre || 'Cliente', 34);
  const customerWa = data.clienteWhatsapp
    ? formatWhatsappDisplay(data.clienteWhatsapp)
    : '';
  const dateLabel = safePdfText(formatShortDateTime(data.fechaIso), 30);

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, ticketW, pageH, 'F');

  // Header
  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, ticketW, 21, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(storeName, ticketW / 2, 8.2, { align: 'center', maxWidth: contentW });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(214, 238, 226);
  doc.text(
    [city, storeWa ? `WA: ${storeWa}` : ''].filter(Boolean).join('  ·  ') || 'Colombia',
    ticketW / 2,
    13.6,
    { align: 'center', maxWidth: contentW }
  );
  doc.setFontSize(6.6);
  doc.setTextColor(168, 224, 198);
  doc.text('COMPROBANTE DE ABONO DE CARTERA', ticketW / 2, 18.2, { align: 'center' });

  let y = 27;

  doc.setFillColor(242, 247, 244);
  doc.roundedRect(margin, y - 3.6, contentW, 7.2, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 61, 46);
  doc.text(`ABONO #${buildDateStamp(data.fechaIso).slice(-6)}`, margin + 2.2, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(dateLabel, ticketW - margin - 2.2, y + 1, { align: 'right' });
  y += 9;

  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Cliente:', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(customerName, margin + 13.5, y, { maxWidth: contentW - 13.5 });
  y += 4.5;

  if (customerWa) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('WhatsApp:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(customerWa, margin + 17, y);
    y += 4.5;
  }

  if (data.operadorNombre) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Recibio:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText(data.operadorNombre, 28), margin + 14, y);
    y += 4.5;
  }

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 5;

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
  doc.setFontSize(12.5);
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
    doc.text('¡CUENTA AL DIA EN $0!', ticketW / 2, y + 6.8, { align: 'center' });
  } else {
    doc.text('SALDO PENDIENTE', margin + 2.8, y + 6.6);
    doc.setFontSize(10);
    doc.text(formatCOP(data.saldoRestante), ticketW - margin - 2.8, y + 6.9, {
      align: 'right',
    });
  }
  y += 15.5;

  drawDashedLine(doc, margin, ticketW - margin, y);
  y += 5;

  const thanks = safePdfText(
    data.tienda.mensajePieRecibo || '¡Gracias por tu confianza y puntualidad!',
    90
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  const thanksLines = doc.splitTextToSize(thanks, contentW - 2) as string[];
  doc.text(thanksLines.slice(0, 2), ticketW / 2, y, { align: 'center' });
  y += Math.min(2, thanksLines.length) * 3.8 + 3;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  const habeasLines = doc.splitTextToSize(
    `Aviso Ley 1581/2012: Tratamiento de datos autorizado para ${storeName}. Responde ELIMINAR DATOS para revocar.`,
    contentW - 2
  ) as string[];
  doc.text(habeasLines.slice(0, 3), ticketW / 2, y, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 61, 46);
  doc.text('Comprobante emitido con APPTIENDO', ticketW / 2, pageH - 4, { align: 'center' });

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
    canShare?: (d: { files?: File[]; text?: string; title?: string }) => boolean;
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

/**
 * Generates the 80mm Ticket PDF, tries native PDF+message sharing on mobile when
 * available, and otherwise downloads the PDF immediately + opens the exact
 * customer WhatsApp chat with the formatted receipt message ready to send.
 */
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

  // Universal flow (PC & fallback when browser blocks post-async Web Share):
  // 1) Download crisp 80mm Ticket PDF immediately
  // 2) Open WhatsApp directly to the customer's number with full text
  triggerTicketPdfDownload(params.blob, params.filename);
  openWhatsapp(cleanPhone, params.message);
  return { mode: 'downloaded_and_whatsapp', prepared };
}
