/**
 * Hardware POS Cash Drawer (Web Serial ESC/POS) & Thermal 58/80mm Receipt / Kitchen Ticket Printer.
 *
 * Works natively from PC Chrome / Edge without external drivers or background agents:
 * - Supports standard RJ11 cash drawers connected through any USB-Serial POS thermal printer
 *   (Epson, SAT, DigitalPOS, Xprinter, 3nStar) OR direct USB-to-RJ11 adapters (FTDI/CH340/Prolific).
 * - Also provides clean 58mm/80mm thermal ticket & kitchen comanda printing via window.print(),
 *   which simultaneously triggers Windows printer drivers configured with "Abrir cajón al imprimir".
 */

import { formatCOP, formatShortDateTime } from './format';
import type { MetodoPago, TiendaConfig, VentaItem } from '../types';

export type DrawerPinMode = 'pin2' | 'pin5' | 'both';

export interface CashDrawerSettings {
  autoOpenOnCash: boolean;
  autoPrintReceipt: boolean;
  baudRate: number;
  pinMode: DrawerPinMode;
  paperWidthMm: 58 | 80;
}

const STORAGE_KEY = 'apptiendo_pos_hardware_v1';

const DEFAULT_SETTINGS: CashDrawerSettings = {
  autoOpenOnCash: true,
  autoPrintReceipt: false,
  baudRate: 9600,
  pinMode: 'both',
  paperWidthMm: 80,
};

// Minimal Web Serial typings (not in standard TS lib.dom yet)
interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable?: unknown;
  writable?: WritableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
    getPorts(): Promise<SerialPortLike[]>;
  };
}

let activePort: SerialPortLike | null = null;
let portIsOpen = false;

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithSerial).serial);
}

export function loadCashDrawerSettings(): CashDrawerSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<CashDrawerSettings>;
    return {
      autoOpenOnCash:
        typeof parsed.autoOpenOnCash === 'boolean'
          ? parsed.autoOpenOnCash
          : DEFAULT_SETTINGS.autoOpenOnCash,
      autoPrintReceipt:
        typeof parsed.autoPrintReceipt === 'boolean'
          ? parsed.autoPrintReceipt
          : DEFAULT_SETTINGS.autoPrintReceipt,
      baudRate:
        typeof parsed.baudRate === 'number' && [9600, 19200, 38400, 57600, 115200].includes(parsed.baudRate)
          ? parsed.baudRate
          : DEFAULT_SETTINGS.baudRate,
      pinMode:
        parsed.pinMode === 'pin2' || parsed.pinMode === 'pin5' || parsed.pinMode === 'both'
          ? parsed.pinMode
          : DEFAULT_SETTINGS.pinMode,
      paperWidthMm: parsed.paperWidthMm === 58 ? 58 : 80,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveCashDrawerSettings(next: Partial<CashDrawerSettings>): CashDrawerSettings {
  const merged = { ...loadCashDrawerSettings(), ...next };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
  return merged;
}

export async function getCashDrawerStatus(): Promise<{
  supported: boolean;
  connected: boolean;
  hasAuthorizedPort: boolean;
  label: string;
}> {
  if (!isWebSerialSupported()) {
    return {
      supported: false,
      connected: false,
      hasAuthorizedPort: false,
      label: 'Solo disponible desde PC (Chrome o Edge)',
    };
  }
  try {
    const serial = (navigator as NavigatorWithSerial).serial!;
    const ports = await serial.getPorts();
    if (activePort && portIsOpen) {
      return {
        supported: true,
        connected: true,
        hasAuthorizedPort: true,
        label: 'Cajón / Impresora POS conectado',
      };
    }
    if (ports.length > 0) {
      return {
        supported: true,
        connected: false,
        hasAuthorizedPort: true,
        label: 'Puerto POS autorizado (reconexión automática lista)',
      };
    }
    return {
      supported: true,
      connected: false,
      hasAuthorizedPort: false,
      label: 'Sin cajón conectado en este PC',
    };
  } catch {
    return {
      supported: true,
      connected: false,
      hasAuthorizedPort: false,
      label: 'Sin cajón conectado',
    };
  }
}

async function ensurePortOpen(port: SerialPortLike, baudRate: number): Promise<void> {
  if (activePort === port && portIsOpen && port.writable) return;
  if (activePort && activePort !== port && portIsOpen) {
    try {
      await activePort.close();
    } catch {
      // ignore close error
    }
    portIsOpen = false;
  }
  try {
    await port.open({ baudRate });
    activePort = port;
    portIsOpen = true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // If already open in this tab, reuse it cleanly
    if (/already open/i.test(msg)) {
      activePort = port;
      portIsOpen = true;
      return;
    }
    throw err;
  }
}

export async function connectCashDrawerPort(): Promise<{ ok: boolean; message: string }> {
  if (!isWebSerialSupported()) {
    return {
      ok: false,
      message: 'Tu navegador no soporta conexión directa con cajón POS. Usa Chrome o Edge desde PC.',
    };
  }
  try {
    const serial = (navigator as NavigatorWithSerial).serial!;
    const port = await serial.requestPort();
    const settings = loadCashDrawerSettings();
    await ensurePortOpen(port, settings.baudRate);
    return {
      ok: true,
      message: '¡Cajón / Impresora POS conectado! Ya puedes probar la apertura.',
    };
  } catch (err: unknown) {
    const name =
      typeof err === 'object' && err !== null && 'name' in err
        ? String((err as { name?: unknown }).name)
        : '';
    if (name === 'NotFoundError') {
      return { ok: false, message: 'No seleccionaste ningún puerto.' };
    }
    return {
      ok: false,
      message: 'No se pudo abrir el puerto seleccionado. Verifica que no esté usado por otro programa.',
    };
  }
}

export async function disconnectCashDrawerPort(): Promise<void> {
  if (activePort && portIsOpen) {
    try {
      await activePort.close();
    } catch {
      // ignore
    }
  }
  activePort = null;
  portIsOpen = false;
}

function buildKickCommand(pinMode: DrawerPinMode): Uint8Array {
  // Standard ESC/POS cash drawer pulse: ESC p m t1 t2
  const pin2 = [0x1b, 0x70, 0x00, 0x19, 0xfa];
  const pin5 = [0x1b, 0x70, 0x01, 0x19, 0xfa];
  if (pinMode === 'pin2') return new Uint8Array(pin2);
  if (pinMode === 'pin5') return new Uint8Array(pin5);
  return new Uint8Array([...pin2, ...pin5]);
}

/**
 * Fires the ESC/POS electrical kick pulse to open the cash drawer.
 * Automatically reuses any previously authorized Serial port in Chrome/Edge.
 */
export async function triggerCashDrawerKick(
  overridePinMode?: DrawerPinMode
): Promise<{ ok: boolean; message: string }> {
  if (!isWebSerialSupported()) {
    return { ok: false, message: 'Solo disponible en PC con Chrome o Edge.' };
  }

  const settings = loadCashDrawerSettings();
  const pinMode = overridePinMode || settings.pinMode;

  try {
    let port = activePort;
    if (!port) {
      const serial = (navigator as NavigatorWithSerial).serial!;
      const ports = await serial.getPorts();
      if (ports.length === 0) {
        return {
          ok: false,
          message: 'No hay cajón conectado todavía. Conéctalo en Configuración → Cajón Monedero.',
        };
      }
      port = ports[0];
    }

    await ensurePortOpen(port, settings.baudRate);
    if (!port.writable) {
      return { ok: false, message: 'El puerto POS no permite escritura en este momento.' };
    }

    const writer = port.writable.getWriter();
    try {
      await writer.write(buildKickCommand(pinMode));
    } finally {
      writer.releaseLock();
    }

    return { ok: true, message: 'Pulso de apertura enviado al cajón monedero.' };
  } catch {
    portIsOpen = false;
    activePort = null;
    return {
      ok: false,
      message: 'No se pudo comunicar con el cajón. Revisa el cable USB o reconecta en Configuración.',
    };
  }
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openThermalPrintWindow(htmlBody: string, paperWidthMm: 58 | 80, title: string): boolean {
  const win = window.open('', '_blank', 'width=360,height=620');
  if (!win) return false;
  const widthCss = paperWidthMm === 58 ? '54mm' : '74mm';
  win.document.open();
  win.document.write(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { margin: 2mm; size: ${paperWidthMm}mm auto; }
  body {
    margin: 0 auto;
    padding: 4px 6px 14px;
    width: ${widthCss};
    font-family: 'Courier New', Courier, monospace;
    font-size: 12px;
    line-height: 1.32;
    color: #000;
    background: #fff;
  }
  .c { text-align: center; }
  .b { font-weight: 700; }
  .lg { font-size: 15px; }
  .xl { font-size: 18px; }
  .sm { font-size: 10px; }
  .hr { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .item-name { font-weight: 700; word-break: break-word; }
  .note-box { border: 1px solid #000; padding: 4px 6px; margin: 6px 0; font-weight: 700; }
</style>
</head>
<body>
${htmlBody}
<script>
  window.onload = function () {
    setTimeout(function () {
      window.print();
      setTimeout(function () { window.close(); }, 350);
    }, 120);
  };
</script>
</body>
</html>`);
  win.document.close();
  return true;
}

export function printThermalReceipt(params: {
  tienda: TiendaConfig;
  items: VentaItem[];
  total: number;
  metodoPago: MetodoPago;
  clienteNombre?: string;
  operadorNombre?: string;
  nota?: string;
  turnoNumero?: number;
  mesaLabel?: string;
  fechaIso?: string;
  paperWidthMm?: 58 | 80;
}): boolean {
  const settings = loadCashDrawerSettings();
  const width = params.paperWidthMm || settings.paperWidthMm;
  const metodoTxt =
    params.metodoPago === 'efectivo'
      ? 'EFECTIVO'
      : params.metodoPago === 'transferencia'
      ? 'NEQUI / TRANSF.'
      : 'FIADO / CRÉDITO';

  const itemsHtml = params.items
    .map(
      (i) => `
      <div style="margin-bottom:4px;">
        <div class="item-name">${escapeHtml(i.nombre)}</div>
        <div class="row sm">
          <span>${i.cantidad} x ${escapeHtml(formatCOP(i.precioUnitario))}</span>
          <span class="b">${escapeHtml(formatCOP(i.subtotal))}</span>
        </div>
      </div>`
    )
    .join('');

  const html = `
    <div class="c b lg">${escapeHtml(params.tienda.nombreNegocio || 'APPTIENDO')}</div>
    ${params.tienda.ciudad ? `<div class="c sm">${escapeHtml(params.tienda.ciudad)}</div>` : ''}
    ${params.tienda.whatsappTienda ? `<div class="c sm">WhatsApp: ${escapeHtml(params.tienda.whatsappTienda)}</div>` : ''}
    <div class="hr"></div>
    ${params.turnoNumero ? `<div class="c b xl">TURNO #${String(params.turnoNumero).padStart(2, '0')}</div>` : ''}
    ${params.mesaLabel ? `<div class="c b">${escapeHtml(params.mesaLabel)}</div>` : ''}
    <div class="sm">Fecha: ${escapeHtml(formatShortDateTime(params.fechaIso || new Date().toISOString()))}</div>
    ${params.operadorNombre ? `<div class="sm">Atendió: ${escapeHtml(params.operadorNombre)}</div>` : ''}
    ${params.clienteNombre ? `<div class="sm">Cliente: ${escapeHtml(params.clienteNombre)}</div>` : ''}
    <div class="hr"></div>
    ${itemsHtml}
    <div class="hr"></div>
    <div class="row b lg">
      <span>TOTAL</span>
      <span>${escapeHtml(formatCOP(params.total))}</span>
    </div>
    <div class="row sm" style="margin-top:3px;">
      <span>Pago:</span>
      <span class="b">${metodoTxt}</span>
    </div>
    ${params.nota ? `<div class="note-box sm">Nota: ${escapeHtml(params.nota)}</div>` : ''}
    <div class="hr"></div>
    <div class="c sm">${escapeHtml(params.tienda.mensajePieRecibo || '¡Gracias por tu compra!')}</div>
    <div class="c sm" style="margin-top:4px;">Ley 1581/2012: Datos usados solo para soporte de tu compra.</div>
  `;

  return openThermalPrintWindow(html, width, 'Tirilla POS');
}

export function printKitchenComanda(params: {
  tienda: TiendaConfig;
  items: { nombre: string; cantidad: number }[];
  turnoNumero: number;
  tipoPedido: string;
  mesaLabel?: string;
  notaCocina?: string;
  operadorNombre?: string;
  paperWidthMm?: 58 | 80;
}): boolean {
  const settings = loadCashDrawerSettings();
  const width = params.paperWidthMm || settings.paperWidthMm;

  const itemsHtml = params.items
    .map(
      (i) => `
      <div style="margin:6px 0;font-size:14px;" class="b">
        ${i.cantidad}x ${escapeHtml(i.nombre)}
      </div>`
    )
    .join('');

  const html = `
    <div class="c b lg">*** COMANDA COCINA ***</div>
    <div class="c sm">${escapeHtml(params.tienda.nombreNegocio || 'APPTIENDO')}</div>
    <div class="hr"></div>
    <div class="c b xl">ORDEN #${String(params.turnoNumero).padStart(2, '0')}</div>
    <div class="c b lg">${escapeHtml(params.mesaLabel || params.tipoPedido)}</div>
    <div class="c sm">${escapeHtml(formatShortDateTime(new Date().toISOString()))}${params.operadorNombre ? ` · ${escapeHtml(params.operadorNombre)}` : ''}</div>
    <div class="hr"></div>
    ${itemsHtml}
    ${params.notaCocina ? `<div class="note-box">NOTAS COCINA:<br/>${escapeHtml(params.notaCocina)}</div>` : ''}
    <div class="hr"></div>
    <div class="c sm">Preparar en orden de llegada</div>
  `;

  return openThermalPrintWindow(html, width, `Comanda #${params.turnoNumero}`);
}
