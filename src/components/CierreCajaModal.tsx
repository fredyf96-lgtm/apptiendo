import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  MessageCircle,
  X,
} from 'lucide-react';
import type {
  CierreCaja,
  Cliente,
  MovimientoCartera,
  OperadorActivo,
  TiendaConfig,
  Venta,
} from '../types';
import { getVerticalMeta } from '../config/verticals';
import { formatCOP, formatShortDateTime, isSameLocalDay } from '../utils/format';
import { buildCashCloseOwnerMessage, openWhatsapp } from '../utils/whatsapp';

interface CierreCajaModalProps {
  tienda: TiendaConfig;
  operador: OperadorActivo;
  ventas: Venta[];
  movimientos: MovimientoCartera[];
  clientes: Cliente[];
  cierres: CierreCaja[];
  onConfirmClose: (
    payload: Omit<CierreCaja, 'id' | 'ownerId'>
  ) => Promise<{ ok: boolean; createdAt?: string }>;
  onClose: () => void;
}

export const CierreCajaModal: React.FC<CierreCajaModalProps> = ({
  tienda,
  operador,
  ventas,
  movimientos,
  clientes,
  cierres,
  onConfirmClose,
  onClose,
}) => {
  const vMeta = getVerticalMeta(tienda.rubro);
  const hasCredit = vMeta.creditMode !== 'none';
  const isSepare = vMeta.creditMode === 'separe';
  const isFood = vMeta.usesKitchenIngredients;

  const lastCloseToday = useMemo(
    () => cierres.find((c) => isSameLocalDay(c.createdAt)) || null,
    [cierres]
  );

  const [scope, setScope] = useState<'turno' | 'dia'>(lastCloseToday ? 'turno' : 'dia');
  const [ownerWaInput, setOwnerWaInput] = useState(
    tienda.whatsappDueno || tienda.whatsappTienda || ''
  );
  const [observacion, setObservacion] = useState('');
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => {
    const cutoffTs =
      scope === 'turno' && lastCloseToday ? Date.parse(lastCloseToday.createdAt) : 0;

    const salesInScope = ventas.filter((v) => {
      if (!isSameLocalDay(v.createdAt)) return false;
      if (cutoffTs > 0) return Date.parse(v.createdAt) > cutoffTs;
      return true;
    });

    const movsInScope = movimientos.filter((m) => {
      if (!isSameLocalDay(m.createdAt)) return false;
      if (cutoffTs > 0) return Date.parse(m.createdAt) > cutoffTs;
      return true;
    });

    let totalVentas = 0;
    let ventasEfectivo = 0;
    let ventasTransferencia = 0;
    let ventasFiado = 0;

    const opMap = new Map<string, { nombre: string; tickets: number; total: number }>();

    for (const v of salesInScope) {
      totalVentas += v.total;
      if (v.metodoPago === 'efectivo') ventasEfectivo += v.total;
      else if (v.metodoPago === 'transferencia') ventasTransferencia += v.total;
      else ventasFiado += v.total;

      const opName = v.operadorNombre || 'Dueño';
      const curr = opMap.get(opName) || { nombre: opName, tickets: 0, total: 0 };
      curr.tickets += 1;
      curr.total += v.total;
      opMap.set(opName, curr);
    }

    const abonosList = movsInScope
      .filter((m) => m.tipo === 'abono')
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const abonosEfectivo = abonosList
      .filter((m) => m.metodo === 'efectivo')
      .reduce((acc, m) => acc + m.monto, 0);
    const abonosTransferencia = abonosList
      .filter((m) => m.metodo === 'transferencia')
      .reduce((acc, m) => acc + m.monto, 0);
    const totalAbonos = abonosEfectivo + abonosTransferencia;
    const separePendienteHoy = Math.max(0, ventasFiado - Math.min(ventasFiado, totalAbonos));

    const efectivoEsperado = ventasEfectivo + abonosEfectivo;
    const carteraTotal = clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);

    return {
      numVentas: salesInScope.length,
      totalVentas,
      ventasEfectivo,
      ventasTransferencia,
      ventasFiado,
      separePendienteHoy,
      abonosEfectivo,
      abonosTransferencia,
      totalAbonos,
      abonosList,
      efectivoEsperado,
      carteraTotal,
      desgloseOperadores: Array.from(opMap.values()).sort((a, b) => b.total - a.total),
    };
  }, [ventas, movimientos, clientes, scope, lastCloseToday]);

  const [efectivoContado, setEfectivoContado] = useState<string>(
    String(summary.efectivoEsperado)
  );

  useEffect(() => {
    setEfectivoContado(String(summary.efectivoEsperado));
  }, [scope, summary.efectivoEsperado]);

  const parsedContado = Math.max(0, Math.round(Number(efectivoContado) || 0));
  const diferenciaCaja = parsedContado - summary.efectivoEsperado;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const targetPhone = ownerWaInput.trim() || tienda.whatsappDueno || tienda.whatsappTienda || '';

      const cierrePayload: Omit<CierreCaja, 'id' | 'ownerId'> = {
        operadorNombre: operador.nombre,
        operadorRol: operador.rol,
        numVentas: summary.numVentas,
        totalVentas: summary.totalVentas,
        ventasEfectivo: summary.ventasEfectivo,
        ventasTransferencia: summary.ventasTransferencia,
        ventasFiado: summary.ventasFiado,
        abonosEfectivo: summary.abonosEfectivo,
        abonosTransferencia: summary.abonosTransferencia,
        efectivoEsperado: summary.efectivoEsperado,
        efectivoContado: parsedContado,
        diferenciaCaja,
        carteraTotal: summary.carteraTotal,
        observacion: observacion.trim(),
        enviadoDuenoWhatsapp: true,
        createdAt: nowIso,
      };

      const res = await onConfirmClose(cierrePayload);
      if (res.ok) {
        const msg = buildCashCloseOwnerMessage({
          tienda,
          cierre: { ...cierrePayload, createdAt: res.createdAt || nowIso },
          desgloseOperadores: summary.desgloseOperadores,
        });
        openWhatsapp(targetPhone, msg);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card cierre-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Lock size={18} color="var(--brand-emerald)" />
              Confirmar Cierre de Caja
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Cierra como <strong>{operador.nombre}</strong> y envía el informe automático por WhatsApp al dueño.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {lastCloseToday && (
              <div className="cierre-scope-box">
                <span style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                  Ya hubo un cierre hoy a las {formatShortDateTime(lastCloseToday.createdAt)}. ¿Qué deseas cerrar?
                </span>
                <div className="subtabs" style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className={`subtab ${scope === 'turno' ? 'active' : ''}`}
                    onClick={() => {
                      setScope('turno');
                    }}
                  >
                    Solo desde último cierre
                  </button>
                  <button
                    type="button"
                    className={`subtab ${scope === 'dia' ? 'active' : ''}`}
                    onClick={() => {
                      setScope('dia');
                    }}
                  >
                    Todo el día de hoy
                  </button>
                </div>
              </div>
            )}

            {/* Automatic Summary Grid */}
            <div className="cierre-summary-grid">
              <div className="cierre-stat">
                <span>
                  Ventas ({summary.numVentas} {isFood ? 'pedidos' : 'tickets'})
                </span>
                <strong className="tabular">{formatCOP(summary.totalVentas)}</strong>
              </div>
              <div className="cierre-stat highlight">
                <span>Efectivo esperado en caja</span>
                <strong className="tabular">{formatCOP(summary.efectivoEsperado)}</strong>
                <small>
                  {hasCredit
                    ? summary.abonosEfectivo > 0
                      ? `Contado ${formatCOP(summary.ventasEfectivo)} + ${isSepare ? 'Abonos Separe' : 'Abonos'} ${formatCOP(summary.abonosEfectivo)}`
                      : `Solo contado (${formatCOP(summary.ventasEfectivo)}) · $0 abonos`
                    : `Total cobrado en efectivo`}
                </small>
              </div>
              <div className="cierre-stat">
                <span>Nequi / Transferencias</span>
                <strong className="tabular">
                  {formatCOP(summary.ventasTransferencia + summary.abonosTransferencia)}
                </strong>
                {hasCredit && summary.abonosTransferencia > 0 && (
                  <small>
                    Contado {formatCOP(summary.ventasTransferencia)} + Abonos{' '}
                    {formatCOP(summary.abonosTransferencia)}
                  </small>
                )}
              </div>
              {hasCredit ? (
                <div className="cierre-stat">
                  <span>{isSepare ? 'Plan Separe pendiente (hoy)' : 'Fiado pendiente (hoy)'}</span>
                  <strong className="tabular">
                    {formatCOP(isSepare ? summary.separePendienteHoy : summary.ventasFiado)}
                  </strong>
                  {isSepare && summary.ventasFiado > 0 && (
                    <small>
                      Separado {formatCOP(summary.ventasFiado)}
                      {summary.totalAbonos > 0
                        ? ` · Abonado ${formatCOP(Math.min(summary.ventasFiado, summary.totalAbonos))}`
                        : ''}
                    </small>
                  )}
                </div>
              ) : (
                <div className="cierre-stat">
                  <span>Pedido promedio</span>
                  <strong className="tabular">
                    {formatCOP(
                      summary.numVentas > 0
                        ? Math.round(summary.totalVentas / summary.numVentas)
                        : 0
                    )}
                  </strong>
                </div>
              )}
            </div>

            {hasCredit && summary.abonosList.length > 0 && (
              <div className="cierre-abonos-detail">
                <div className="cierre-abonos-head">
                  <span>
                    Origen de abonos incluidos ({summary.abonosList.length})
                  </span>
                  <strong className="tabular">{formatCOP(summary.totalAbonos)}</strong>
                </div>
                <ul className="cierre-abonos-list">
                  {summary.abonosList.map((m) => (
                    <li key={m.id} className="cierre-abonos-row">
                      <div className="cierre-abonos-info">
                        <strong>{m.clienteNombre}</strong>
                        <span>
                          {m.detalle || (isSepare ? 'Abono Plan Separe' : 'Abono recibido')} ·{' '}
                          {m.metodo === 'transferencia' ? 'Nequi/Transf.' : 'Efectivo'}
                        </span>
                      </div>
                      <span className="tabular cierre-abonos-amt">+{formatCOP(m.monto)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Physical Cash Count (Arqueo) */}
            <div>
              <label
                htmlFor="cierre-contado"
                style={{ display: 'block', fontSize: '0.84rem', fontWeight: 800, marginBottom: 6 }}
              >
                ¿Cuánto efectivo real contaste en el cajón? (COP)
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="cierre-contado"
                  type="number"
                  className="input restock-price-input tabular"
                  value={efectivoContado}
                  onChange={(e) => setEfectivoContado(e.target.value)}
                  min={0}
                  step={100}
                  required
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() => setEfectivoContado(String(summary.efectivoEsperado))}
                >
                  Exacto
                </button>
              </div>

              {/* Live Cash Variance Semaphore */}
              <div
                className={`cierre-diff-banner ${
                  diferenciaCaja === 0 ? 'ok' : diferenciaCaja > 0 ? 'warn' : 'late'
                }`}
              >
                {diferenciaCaja === 0 ? (
                  <>
                    <CheckCircle2 size={16} />
                    <span>
                      <strong>Caja cuadrada:</strong> el efectivo contado coincide exacto ($0 diferencia).
                    </span>
                  </>
                ) : diferenciaCaja > 0 ? (
                  <>
                    <AlertTriangle size={16} />
                    <span>
                      <strong>Sobrante de +{formatCOP(diferenciaCaja)}:</strong> hay más efectivo que el esperado.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={16} />
                    <span>
                      <strong>Faltante de -{formatCOP(Math.abs(diferenciaCaja))}:</strong> revisa vueltos o gastos de caja.
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Owner WhatsApp destination */}
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cierre-wa-dueno">WhatsApp del Dueño (recibe el informe)</label>
              <input
                id="cierre-wa-dueno"
                type="tel"
                className="input"
                placeholder="Ej: 313 273 9519"
                value={ownerWaInput}
                onChange={(e) => setOwnerWaInput(e.target.value)}
                disabled={operador.rol === 'cajero' && Boolean(tienda.whatsappDueno || tienda.whatsappTienda)}
              />
            </div>

            {/* Observation */}
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cierre-obs">Observación del cierre (opcional)</label>
              <input
                id="cierre-obs"
                type="text"
                className="input"
                placeholder="Ej: Se pagó domicilio $5.000, todo en orden..."
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                maxLength={280}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-wa" disabled={saving}>
              <MessageCircle size={16} />
              {saving ? 'Cerrando...' : 'Confirmar Cierre y Enviar al Dueño'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
