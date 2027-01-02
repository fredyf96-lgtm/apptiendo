import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { BusinessVertical, Cliente, MovimientoCartera, TiendaConfig } from '../types';
import { getVerticalMeta } from '../config/verticals';
import { isWebSerialSupported, loadCashDrawerSettings, triggerCashDrawerKick } from '../utils/cashDrawer';
import {
  canNativeSharePdfFiles,
  deliverTicketPdfAndWhatsapp,
  generateAbonoTicketPdfBlob,
  generateSaleTicketPdfBlob,
  sharePreparedTicketNative,
  triggerTicketPdfDownload,
  type PreparedTicketPdf,
} from '../utils/ticketPdf';
import {
  daysSince,
  formatCOP,
  formatShortDate,
  formatShortDateTime,
  formatWhatsappDisplay,
  isSameLocalDay,
} from '../utils/format';
import {
  buildDebtReminderMessage,
  buildPaymentReceiptMessage,
  buildSaleReceiptMessage,
  openWhatsapp,
  type ReminderTone,
} from '../utils/whatsapp';
import type { RegisterSepareInput } from '../services/storeService';

function defaultSepareDate(days = 15): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysUntilDate(ymd?: string): number | null {
  if (!ymd) return null;
  const target = new Date(`${ymd.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

interface FiadosViewProps {
  vertical?: BusinessVertical;
  tienda: TiendaConfig;
  clientes: Cliente[];
  movimientos: MovimientoCartera[];
  onRegisterAbono: (params: {
    cliente: Cliente;
    monto: number;
    metodo: 'efectivo' | 'transferencia';
    nota?: string;
  }) => Promise<{ ok: boolean; saldoRestante?: number; createdAt?: string }>;
  onRegisterManualFiado: (params: {
    cliente: Cliente;
    monto: number;
    detalle: string;
    separeInfo?: RegisterSepareInput;
  }) => Promise<boolean>;
  onCreateCliente: (data: {
    nombre: string;
    whatsapp: string;
    apodoDireccion: string;
    limiteFiado: number;
  }) => Promise<boolean>;
  onMarkReminderSent: (clienteId: string) => Promise<void>;
}

export const FiadosView: React.FC<FiadosViewProps> = ({
  vertical = 'tienda',
  tienda,
  clientes,
  movimientos,
  onRegisterAbono,
  onRegisterManualFiado,
  onCreateCliente,
  onMarkReminderSent,
}) => {
  const vMeta = getVerticalMeta(vertical);
  const isSepareMode = vMeta.creditMode === 'separe';
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'deudores' | 'mora' | 'todos'>('deudores');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Modals
  const [abonoCliente, setAbonoCliente] = useState<Cliente | null>(null);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoMetodo, setAbonoMetodo] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [abonoSendWa, setAbonoSendWa] = useState(true);
  const [savingAbono, setSavingAbono] = useState(false);

  const [reminderCliente, setReminderCliente] = useState<Cliente | null>(null);
  const [reminderTone, setReminderTone] = useState<ReminderTone>('amable');

  const [showNewClient, setShowNewClient] = useState(false);
  const [newName, setNewName] = useState('');
  const [newWa, setNewWa] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newLimit, setNewLimit] = useState('150000');

  const [fiadoCliente, setFiadoCliente] = useState<Cliente | null>(null);
  const [fiadoMonto, setFiadoMonto] = useState('');
  const [fiadoDetalle, setFiadoDetalle] = useState('');
  const [separeAbonoInicial, setSepareAbonoInicial] = useState('');
  const [separeMetodoInicial, setSepareMetodoInicial] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [separeFecha, setSepareFecha] = useState(() => defaultSepareDate(15));
  const [lastTicketPdf, setLastTicketPdf] = useState<PreparedTicketPdf | null>(null);
  const canSharePdf = canNativeSharePdfFiles();

  const stats = useMemo(() => {
    const totalPorCobrar = clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);
    const conSaldo = clientes.filter((c) => c.saldoDeuda > 0);
    const enMora = conSaldo.filter((c) => {
      if (isSepareMode && c.separeFechaCompromiso) {
        const left = daysUntilDate(c.separeFechaCompromiso);
        return left !== null && left < 0;
      }
      return daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7;
    });
    const recaudadoHoy = movimientos
      .filter((m) => m.tipo === 'abono' && isSameLocalDay(m.createdAt))
      .reduce((acc, m) => acc + m.monto, 0);

    return {
      totalPorCobrar,
      conSaldoCount: conSaldo.length,
      enMoraCount: enMora.length,
      recaudadoHoy,
    };
  }, [clientes, movimientos, isSepareMode]);

  const filteredClientes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clientes
      .filter((c) => {
        if (filterMode === 'deudores' && c.saldoDeuda <= 0) return false;
        if (filterMode === 'mora') {
          if (c.saldoDeuda <= 0) return false;
          if (isSepareMode && c.separeFechaCompromiso) {
            const left = daysUntilDate(c.separeFechaCompromiso);
            if (left === null || left >= 0) return false;
          } else if (daysSince(c.ultimoFiadoAt || c.updatedAt) < 7) {
            return false;
          }
        }
        if (!q) return true;
        return (
          c.nombre.toLowerCase().includes(q) ||
          c.whatsapp.includes(q) ||
          (c.apodoDireccion || '').toLowerCase().includes(q) ||
          (c.separeProducto || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.saldoDeuda - a.saldoDeuda);
  }, [clientes, filterMode, search, isSepareMode]);

  const movimientosByCliente = useMemo(() => {
    const map = new Map<string, MovimientoCartera[]>();
    for (const m of movimientos) {
      const list = map.get(m.clienteId) || [];
      list.push(m);
      map.set(m.clienteId, list);
    }
    return map;
  }, [movimientos]);

  async function submitAbono(e: React.FormEvent) {
    e.preventDefault();
    if (!abonoCliente) return;
    const monto = Math.round(Number(abonoMonto) || 0);
    if (monto <= 0) return;
    const saldoAnterior = abonoCliente.saldoDeuda;
    setSavingAbono(true);
    const res = await onRegisterAbono({
      cliente: abonoCliente,
      monto,
      metodo: abonoMetodo,
    });
    setSavingAbono(false);
    if (res.ok) {
      if (abonoMetodo === 'efectivo' && isWebSerialSupported() && loadCashDrawerSettings().autoOpenOnCash) {
        triggerCashDrawerKick().catch(() => {});
      }
      if (abonoSendWa && abonoCliente.whatsapp) {
        const abonoDateIso = res.createdAt || new Date().toISOString();
        const saldoRestante = res.saldoRestante ?? Math.max(0, saldoAnterior - monto);
        const msg = buildPaymentReceiptMessage({
          tienda,
          clienteNombre: abonoCliente.nombre,
          montoAbono: monto,
          metodo: abonoMetodo,
          saldoRestante,
          fechaIso: abonoDateIso,
          includePdfNote: true,
        });
        try {
          const { blob, filename } = await generateAbonoTicketPdfBlob({
            tienda,
            clienteNombre: abonoCliente.nombre,
            clienteWhatsapp: abonoCliente.whatsapp,
            montoAbono: monto,
            metodo: abonoMetodo,
            saldoAnterior,
            saldoRestante,
            separeProducto: abonoCliente.separeProducto,
            separeFechaCompromiso: abonoCliente.separeFechaCompromiso,
            fechaIso: abonoDateIso,
          });
          const delivered = await deliverTicketPdfAndWhatsapp({
            blob,
            filename,
            title: `Comprobante de abono · ${tienda.nombreNegocio || 'APPTIENDO'}`,
            phone: abonoCliente.whatsapp,
            message: msg,
            summaryLabel: `Abono ${abonoCliente.nombre} · ${formatCOP(monto)}`,
            tryNativeFirst: true,
          });
          setLastTicketPdf(delivered.prepared);
        } catch {
          openWhatsapp(abonoCliente.whatsapp, msg);
        }
      }
      setAbonoCliente(null);
      setAbonoMonto('');
    }
  }

  async function submitNewClient(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || newWa.replace(/\D/g, '').length < 7) return;
    const ok = await onCreateCliente({
      nombre: newName.trim(),
      whatsapp: newWa,
      apodoDireccion: newAddress.trim(),
      limiteFiado: Math.round(Number(newLimit) || 150000),
    });
    if (ok) {
      setShowNewClient(false);
      setNewName('');
      setNewWa('');
      setNewAddress('');
    }
  }

  async function submitManualFiado(e: React.FormEvent) {
    e.preventDefault();
    if (!fiadoCliente) return;
    const monto = Math.round(Number(fiadoMonto) || 0);
    if (monto <= 0) return;
    const productoLabel =
      fiadoDetalle.trim() ||
      (isSepareMode ? 'Prenda en Plan Separe' : 'Fiado anotado en libreta');
    const abonoInicial = isSepareMode
      ? Math.min(monto, Math.max(0, Math.round(Number(separeAbonoInicial) || 0)))
      : 0;
    const fechaCompromiso = separeFecha;
    const targetCliente = fiadoCliente;

    const ok = await onRegisterManualFiado({
      cliente: targetCliente,
      monto,
      detalle: productoLabel,
      separeInfo: isSepareMode
        ? {
            productoResumen: productoLabel,
            abonoInicial,
            metodoAbono: separeMetodoInicial,
            fechaCompromiso,
          }
        : undefined,
    });
    if (ok) {
      if (isSepareMode && targetCliente.whatsapp) {
        const saldoRestante = Math.max(0, monto - abonoInicial);
        const nowIso = new Date().toISOString();
        const item = {
          codigo: 'SEPARE',
          nombre: productoLabel,
          cantidad: 1,
          precioUnitario: monto,
          costoUnitario: monto,
          subtotal: monto,
        };
        const separeTicketInfo = {
          producto: productoLabel,
          totalPrenda: monto,
          abonoInicial,
          saldoRestante,
          fechaCompromiso,
        };
        const msg = buildSaleReceiptMessage({
          tienda,
          clienteNombre: targetCliente.nombre,
          items: [item],
          total: monto,
          metodoPago: 'fiado',
          separeInfo: separeTicketInfo,
          fechaIso: nowIso,
          includePdfNote: true,
        });
        try {
          const { blob, filename } = await generateSaleTicketPdfBlob({
            tienda,
            clienteNombre: targetCliente.nombre,
            clienteWhatsapp: targetCliente.whatsapp,
            items: [item],
            total: monto,
            metodoPago: 'fiado',
            separeInfo: separeTicketInfo,
            fechaIso: nowIso,
          });
          const delivered = await deliverTicketPdfAndWhatsapp({
            blob,
            filename,
            title: `Plan Separe · ${tienda.nombreNegocio || 'APPTIENDO'}`,
            phone: targetCliente.whatsapp,
            message: msg,
            summaryLabel: `${targetCliente.nombre} · ${formatCOP(monto)}`,
            tryNativeFirst: true,
          });
          setLastTicketPdf(delivered.prepared);
        } catch {
          openWhatsapp(targetCliente.whatsapp, msg);
        }
      }

      setFiadoCliente(null);
      setFiadoMonto('');
      setFiadoDetalle('');
      setSepareAbonoInicial('');
      setSepareFecha(defaultSepareDate(15));
    }
  }

  async function handleSendReminder() {
    if (!reminderCliente) return;
    const movs = movimientosByCliente.get(reminderCliente.id) || [];
    const msg = buildDebtReminderMessage({
      tienda,
      cliente: reminderCliente,
      movimientos: movs,
      tone: reminderTone,
    });
    openWhatsapp(reminderCliente.whatsapp, msg);
    await onMarkReminderSent(reminderCliente.id);
    setReminderCliente(null);
  }

  const reminderPreview = useMemo(() => {
    if (!reminderCliente) return '';
    return buildDebtReminderMessage({
      tienda,
      cliente: reminderCliente,
      movimientos: movimientosByCliente.get(reminderCliente.id) || [],
      tone: reminderTone,
    });
  }, [reminderCliente, reminderTone, tienda, movimientosByCliente]);

  return (
    <div>
      {lastTicketPdf && (
        <div className="ticket-ready-banner" role="status">
          <div className="ticket-ready-info">
            <FileText size={18} color="var(--brand-emerald)" />
            <div style={{ minWidth: 0 }}>
              <strong>Comprobante PDF listo · {lastTicketPdf.summaryLabel}</strong>
              <span>
                {canSharePdf
                  ? 'Toca Compartir PDF para enviarlo directo por WhatsApp, o descárgalo.'
                  : 'El ticket de abono PDF ya se descargó. Adjúntalo al chat de WhatsApp abierto.'}
              </span>
            </div>
          </div>
          <div className="ticket-ready-actions">
            {canSharePdf && (
              <button
                type="button"
                className="btn btn-wa btn-sm"
                onClick={async () => {
                  const res = await sharePreparedTicketNative(lastTicketPdf);
                  if (res === 'unsupported') {
                    triggerTicketPdfDownload(lastTicketPdf.blob, lastTicketPdf.filename);
                    openWhatsapp(lastTicketPdf.phone, lastTicketPdf.message);
                  }
                }}
              >
                <Share2 size={14} />
                Compartir PDF
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                triggerTicketPdfDownload(lastTicketPdf.blob, lastTicketPdf.filename)
              }
            >
              <Download size={14} />
              PDF
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openWhatsapp(lastTicketPdf.phone, lastTicketPdf.message)}
            >
              <MessageCircle size={14} />
              WhatsApp
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setLastTicketPdf(null)}
              aria-label="Cerrar aviso"
              title="Cerrar"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
      {/* Cartera Summary Strip */}
      <div className="daily-strip">
        <div className="strip-card">
          <div className="strip-label">Total por cobrar ({vMeta.labels.tabFiados})</div>
          <div className="strip-value amber tabular">{formatCOP(stats.totalPorCobrar)}</div>
          <div className="strip-sub">{stats.conSaldoCount} clientes con saldo</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Recaudado hoy (abonos)</div>
          <div className="strip-value emerald tabular">{formatCOP(stats.recaudadoHoy)}</div>
          <div className="strip-sub">Ingresos de cartera del día</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">En seguimiento (+7 días)</div>
          <div className={`strip-value tabular ${stats.enMoraCount > 0 ? 'crimson' : ''}`}>
            {stats.enMoraCount}
          </div>
          <div className="strip-sub">Listos para recordatorio por WhatsApp</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Clientes registrados</div>
          <div className="strip-value tabular">{clientes.length}</div>
          <div className="strip-sub">Con WhatsApp listo para envío</div>
        </div>
      </div>

      {/* Controls */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <div className="subtabs" role="tablist">
            <button
              type="button"
              className={`subtab ${filterMode === 'deudores' ? 'active' : ''}`}
              onClick={() => setFilterMode('deudores')}
            >
              Con saldo ({stats.conSaldoCount})
            </button>
            <button
              type="button"
              className={`subtab ${filterMode === 'mora' ? 'active' : ''}`}
              onClick={() => setFilterMode('mora')}
            >
              +7 días ({stats.enMoraCount})
            </button>
            <button
              type="button"
              className={`subtab ${filterMode === 'todos' ? 'active' : ''}`}
              onClick={() => setFilterMode('todos')}
            >
              Todos ({clientes.length})
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowNewClient(true)}
          >
            <UserPlus size={15} />
            Nuevo Cliente
          </button>
        </div>

        <div className="panel-body">
          <div className="search-wrap">
            <Search size={18} className="search-icon" />
            <input
              type="search"
              className="search-input"
              placeholder="Buscar cliente por nombre, WhatsApp o referencia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Debtor Cards */}
      {filteredClientes.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <CheckCircle2 size={34} />
            <h3>
              {filterMode === 'deudores'
                ? 'Sin fiados pendientes'
                : 'No hay clientes en esta vista'}
            </h3>
            <p>
              Cuando registres una venta a crédito o crees un cliente con su
              WhatsApp, podrás gestionar sus abonos y recordatorios aquí.
            </p>
          </div>
        </div>
      ) : (
        <div className="debtor-grid">
          {filteredClientes.map((c) => {
            const dias = c.saldoDeuda > 0 ? daysSince(c.ultimoFiadoAt || c.updatedAt) : 0;
            const movs = movimientosByCliente.get(c.id) || [];
            const isExpanded = expandedId === c.id;
            const overLimit = !isSepareMode && c.limiteFiado > 0 && c.saldoDeuda >= c.limiteFiado;
            const separeDaysLeft = c.separeFechaCompromiso
              ? daysUntilDate(c.separeFechaCompromiso)
              : null;
            const separePct =
              c.separeTotal && c.separeTotal > 0
                ? Math.min(100, Math.round(((c.separeAbonado || 0) / c.separeTotal) * 100))
                : 0;

            return (
              <article key={c.id} className="debtor-card">
                <div className="debtor-top">
                  <div>
                    <h3 className="debtor-name">{c.nombre}</h3>
                    <div className="debtor-phone">
                      <MessageCircle size={13} color="var(--wa-green)" />
                      {formatWhatsappDisplay(c.whatsapp)}
                    </div>
                    {c.apodoDireccion && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                        {c.apodoDireccion}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className={`debt-amount tabular ${c.saldoDeuda === 0 ? 'clear' : ''}`}>
                      {formatCOP(c.saldoDeuda)}
                    </div>
                    <div style={{ textAlign: 'right', marginTop: 4 }}>
                      {c.saldoDeuda === 0 ? (
                        <span className="mora-badge ok">
                          <CheckCircle2 size={12} /> {isSepareMode ? 'Entregado' : 'Al día'}
                        </span>
                      ) : isSepareMode && separeDaysLeft !== null ? (
                        separeDaysLeft < 0 ? (
                          <span className="mora-badge late">
                            <AlertTriangle size={12} /> Vencido hace {Math.abs(separeDaysLeft)} d
                          </span>
                        ) : separeDaysLeft === 0 ? (
                          <span className="mora-badge warn">
                            <Clock size={12} /> Compromiso hoy
                          </span>
                        ) : (
                          <span className="mora-badge ok">
                            <Clock size={12} /> Faltan {separeDaysLeft} días
                          </span>
                        )
                      ) : dias >= 7 ? (
                        <span className="mora-badge late">
                          <AlertTriangle size={12} /> {dias} días pendiente
                        </span>
                      ) : (
                        <span className="mora-badge warn">
                          <Clock size={12} /> {dias === 0 ? 'Hoy' : `Hace ${dias} d`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Structured Plan Separe Card Details (Moda) */}
                {c.separeProducto && (
                  <div className="separe-card-box">
                    <div className="separe-card-prod">
                      <span>Prenda(s) separada(s):</span>
                      <strong>{c.separeProducto}</strong>
                    </div>
                    <div className="separe-card-metrics">
                      <div>
                        <span>Valor total</span>
                        <strong className="tabular">{formatCOP(c.separeTotal || c.saldoDeuda)}</strong>
                      </div>
                      <div>
                        <span>Separó / Abonó</span>
                        <strong className="tabular" style={{ color: 'var(--brand-emerald-dark)' }}>
                          {formatCOP(c.separeAbonado || 0)}
                        </strong>
                      </div>
                      <div>
                        <span>Saldo falta</span>
                        <strong className="tabular" style={{ color: c.saldoDeuda > 0 ? 'var(--amber-ink)' : 'var(--brand-emerald-dark)' }}>
                          {formatCOP(c.saldoDeuda)}
                        </strong>
                      </div>
                    </div>
                    {typeof c.separeTotal === 'number' && c.separeTotal > 0 && (
                      <div className="separe-progress-track" aria-label={`${separePct}% pagado`}>
                        <div className="separe-progress-fill" style={{ width: `${separePct}%` }} />
                      </div>
                    )}
                    {c.separeFechaCompromiso && (
                      <div className="separe-card-date">
                        <span>Compromiso pago total:</span>
                        <strong>{formatShortDate(c.separeFechaCompromiso)}</strong>
                      </div>
                    )}
                  </div>
                )}

                {overLimit && (
                  <div
                    style={{
                      fontSize: '0.76rem',
                      background: 'var(--crimson-soft)',
                      color: 'var(--crimson-ink)',
                      padding: '6px 10px',
                      borderRadius: 8,
                      fontWeight: 700,
                    }}
                  >
                    Alcanzó su cupo de fiado ({formatCOP(c.limiteFiado)})
                  </div>
                )}

                {c.ultimoCobroWhatsappAt && c.saldoDeuda > 0 && (
                  <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                    Último recordatorio enviado: {formatShortDateTime(c.ultimoCobroWhatsappAt)}
                  </div>
                )}

                <div className="debtor-actions">
                  {c.saldoDeuda > 0 ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setAbonoCliente(c);
                          setAbonoMonto(String(c.saldoDeuda));
                        }}
                      >
                        <Banknote size={15} />
                        Registrar Abono
                      </button>
                      <button
                        type="button"
                        className="btn btn-wa btn-sm"
                        onClick={() => {
                          setReminderCliente(c);
                          setReminderTone(dias >= 7 ? 'detalle' : 'amable');
                        }}
                      >
                        <MessageCircle size={15} />
                        Cobrar WhatsApp
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ gridColumn: 'span 2' }}
                      onClick={() => setFiadoCliente(c)}
                    >
                      <Plus size={15} />
                      Anotar fiado rápido
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setExpandedId(isExpanded ? null : c.id)}
                  >
                    {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    Historial ({movs.length})
                  </button>
                  {c.saldoDeuda > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setFiadoCliente(c)}
                    >
                      <Plus size={14} /> Sumar fiado
                    </button>
                  )}
                </div>

                {isExpanded && (
                  <div className="history-list">
                    {movs.length === 0 ? (
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        Sin movimientos registrados aún.
                      </div>
                    ) : (
                      movs.slice(0, 8).map((m) => (
                        <div key={m.id} className="history-item">
                          <div>
                            <div style={{ fontWeight: 700 }}>{m.detalle}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                              {formatShortDateTime(m.createdAt)} · Saldo: {formatCOP(m.saldoResultante)}
                            </div>
                          </div>
                          <span
                            className={
                              m.tipo === 'fiado' ? 'amount-fiado tabular' : 'amount-abono tabular'
                            }
                          >
                            {m.tipo === 'fiado' ? '+' : '-'}
                            {formatCOP(m.monto)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Registrar Abono */}
      {abonoCliente && (
        <div className="modal-backdrop" onClick={() => setAbonoCliente(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Registrar Abono · {abonoCliente.nombre}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAbonoCliente(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={submitAbono}>
              <div className="modal-body">
                <div
                  style={{
                    background: 'var(--amber-soft)',
                    color: 'var(--amber-ink)',
                    padding: '10px 12px',
                    borderRadius: 10,
                    marginBottom: 14,
                    fontSize: '0.86rem',
                    fontWeight: 700,
                  }}
                >
                  Saldo actual: {formatCOP(abonoCliente.saldoDeuda)}
                </div>

                <div className="field">
                  <label htmlFor="abono-monto">Valor del abono (COP)</label>
                  <input
                    id="abono-monto"
                    type="number"
                    className="input tabular"
                    value={abonoMonto}
                    onChange={(e) => setAbonoMonto(e.target.value)}
                    min={100}
                    step={100}
                    required
                  />
                  <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                    {[5000, 10000, 20000, abonoCliente.saldoDeuda].map((preset, idx) => (
                      <button
                        key={`${preset}-${idx}`}
                        type="button"
                        className="chip"
                        onClick={() => setAbonoMonto(String(preset))}
                      >
                        {idx === 3 ? `Total (${formatCOP(preset)})` : formatCOP(preset)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label>Forma de pago del abono</label>
                  <div className="form-grid-2">
                    <button
                      type="button"
                      className={`method-btn efectivo ${abonoMetodo === 'efectivo' ? 'active' : ''}`}
                      onClick={() => setAbonoMetodo('efectivo')}
                    >
                      Efectivo
                    </button>
                    <button
                      type="button"
                      className={`method-btn transferencia ${abonoMetodo === 'transferencia' ? 'active' : ''}`}
                      onClick={() => setAbonoMetodo('transferencia')}
                    >
                      Nequi / Transf.
                    </button>
                  </div>
                </div>

                <label className="wa-toggle">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <MessageCircle size={16} />
                    Enviar recibo de abono + Ticket PDF por WhatsApp
                  </span>
                  <input
                    type="checkbox"
                    checked={abonoSendWa}
                    onChange={(e) => setAbonoSendWa(e.target.checked)}
                  />
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAbonoCliente(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-wa"
                  disabled={savingAbono}
                >
                  {savingAbono ? 'Guardando...' : 'Guardar Abono'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Recordatorio WhatsApp */}
      {reminderCliente && (
        <div className="modal-backdrop" onClick={() => setReminderCliente(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Recordatorio por WhatsApp</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setReminderCliente(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>Elige el tono del mensaje</label>
                <div className="subtabs" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`subtab ${reminderTone === 'amable' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setReminderTone('amable')}
                  >
                    Amable
                  </button>
                  <button
                    type="button"
                    className={`subtab ${reminderTone === 'detalle' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setReminderTone('detalle')}
                  >
                    Con detalle
                  </button>
                  <button
                    type="button"
                    className={`subtab ${reminderTone === 'firme' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setReminderTone('firme')}
                  >
                    Formal
                  </button>
                </div>
              </div>

              <div
                style={{
                  background: '#eef8ef',
                  border: '1px solid rgba(22,163,74,0.25)',
                  borderRadius: 12,
                  padding: 13,
                  whiteSpace: 'pre-wrap',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  color: 'var(--ink-primary)',
                }}
              >
                {reminderPreview}
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setReminderCliente(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-wa"
                onClick={handleSendReminder}
              >
                <MessageCircle size={16} />
                Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nuevo Cliente */}
      {showNewClient && (
        <div className="modal-backdrop" onClick={() => setShowNewClient(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Nuevo Cliente de Barrio</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowNewClient(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={submitNewClient}>
              <div className="modal-body">
                <div className="field">
                  <label htmlFor="cli-name">Nombre</label>
                  <input
                    id="cli-name"
                    type="text"
                    className="input"
                    placeholder="Ej: Doña Rosa Pérez"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={100}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="cli-wa">WhatsApp (+57)</label>
                  <div className="phone-input-group">
                    <span className="phone-prefix">+57</span>
                    <input
                      id="cli-wa"
                      type="tel"
                      inputMode="numeric"
                      placeholder="300 123 4567"
                      value={newWa}
                      onChange={(e) => setNewWa(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="cli-addr">Referencia / Dirección</label>
                    <input
                      id="cli-addr"
                      type="text"
                      className="input"
                      placeholder="Ej: Casa esquina verde"
                      value={newAddress}
                      onChange={(e) => setNewAddress(e.target.value)}
                      maxLength={140}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="cli-limit">Cupo máximo fiado (COP)</label>
                    <input
                      id="cli-limit"
                      type="number"
                      className="input"
                      value={newLimit}
                      onChange={(e) => setNewLimit(e.target.value)}
                      min={0}
                      step={5000}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowNewClient(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Sumar Fiado / Registrar Plan Separe */}
      {fiadoCliente && (
        <div className="modal-backdrop" onClick={() => setFiadoCliente(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {isSepareMode
                  ? `Nuevo Plan Separe · ${fiadoCliente.nombre}`
                  : `Sumar Fiado · ${fiadoCliente.nombre}`}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFiadoCliente(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={submitManualFiado}>
              <div className="modal-body">
                <div className="field">
                  <label htmlFor="fiado-det">
                    {isSepareMode ? '¿Qué prenda(s) va a separar?' : 'Detalle'}
                  </label>
                  <input
                    id="fiado-det"
                    type="text"
                    className="input"
                    placeholder={
                      isSepareMode
                        ? 'Ej: Pijama Satín Corta (Talla M · Rosado)'
                        : 'Ej: 1 pan tajado y 1 leche'
                    }
                    value={fiadoDetalle}
                    onChange={(e) => setFiadoDetalle(e.target.value)}
                    maxLength={250}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="fiado-monto">
                    {isSepareMode ? 'Valor total de la prenda (COP)' : 'Monto (COP)'}
                  </label>
                  <input
                    id="fiado-monto"
                    type="number"
                    className="input tabular"
                    value={fiadoMonto}
                    onChange={(e) => setFiadoMonto(e.target.value)}
                    min={100}
                    step={100}
                    required
                  />
                </div>
                {isSepareMode && (
                  <>
                    <div className="form-grid-2">
                      <div className="field">
                        <label htmlFor="separe-manual-abono">¿Con cuánto separa hoy? (COP)</label>
                        <input
                          id="separe-manual-abono"
                          type="number"
                          className="input tabular"
                          placeholder="Ej: 20000"
                          value={separeAbonoInicial}
                          onChange={(e) => setSepareAbonoInicial(e.target.value)}
                          min={0}
                          max={Number(fiadoMonto) || undefined}
                          step={1000}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="separe-manual-metodo">Medio del abono</label>
                        <select
                          id="separe-manual-metodo"
                          className="select"
                          value={separeMetodoInicial}
                          onChange={(e) =>
                            setSepareMetodoInicial(e.target.value as 'efectivo' | 'transferencia')
                          }
                        >
                          <option value="efectivo">Efectivo</option>
                          <option value="transferencia">Nequi / Transf.</option>
                        </select>
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="separe-manual-fecha">Fecha compromiso pago total</label>
                      <input
                        id="separe-manual-fecha"
                        type="date"
                        className="input"
                        value={separeFecha}
                        onChange={(e) => setSepareFecha(e.target.value)}
                        required
                      />
                    </div>
                    <div className="separe-policy-box" role="note" style={{ marginTop: 4 }}>
                      <div className="separe-policy-head">
                        <ShieldCheck size={14} />
                        <span>Política corta Plan Separe (leer al cliente)</span>
                      </div>
                      <ul className="separe-policy-list">
                        <li>
                          La prenda queda apartada con el abono inicial hasta la{' '}
                          <strong>fecha compromiso</strong>.
                        </li>
                        <li>
                          <strong>Plazo de gracia:</strong> si después de <strong>5 días</strong> de
                          la fecha de compromiso no se completa el saldo,{' '}
                          <strong>el producto quedará disponible nuevamente para la venta</strong>.
                        </li>
                        <li>
                          Al guardar, se enviará el comprobante y esta política al{' '}
                          <strong>WhatsApp del cliente</strong>.
                        </li>
                      </ul>
                    </div>
                  </>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setFiadoCliente(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-amber">
                  {isSepareMode ? 'Guardar Plan Separe' : 'Anotar Fiado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
