import React, { useMemo } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Lock,
  MessageCircle,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { CierreCaja, MovimientoCartera, TiendaConfig, Venta } from '../types';
import { getVerticalMeta } from '../config/verticals';
import { formatCOP, formatShortDateTime, isSameLocalDay } from '../utils/format';
import { buildCashCloseOwnerMessage, openWhatsapp } from '../utils/whatsapp';

interface AuditoriaPanelProps {
  tienda: TiendaConfig;
  ventas: Venta[];
  movimientos: MovimientoCartera[];
  cierres: CierreCaja[];
  onOpenCierreModal: () => void;
}

interface OperatorDayRow {
  nombre: string;
  rol: 'dueno' | 'cajero';
  tickets: number;
  totalVentas: number;
  efectivo: number;
  transferencia: number;
  fiado: number;
  abonosCobrados: number;
}

export const AuditoriaPanel: React.FC<AuditoriaPanelProps> = ({
  tienda,
  ventas,
  movimientos,
  cierres,
  onOpenCierreModal,
}) => {
  const vMeta = getVerticalMeta(tienda.rubro);
  const hasCredit = vMeta.creditMode !== 'none';
  const isSepare = vMeta.creditMode === 'separe';
  const isFood = vMeta.usesKitchenIngredients;

  const todayAudit = useMemo(() => {
    const todaySales = ventas.filter((v) => isSameLocalDay(v.createdAt));
    const todayMovs = movimientos.filter((m) => isSameLocalDay(m.createdAt));
    const todayCierres = cierres.filter((c) => isSameLocalDay(c.createdAt));

    const opMap = new Map<string, OperatorDayRow>();
    const ensureOp = (nombre?: string, rol?: 'dueno' | 'cajero'): OperatorDayRow => {
      const cleanName = (nombre || 'Dueño').trim() || 'Dueño';
      const resolvedRol = rol === 'cajero' ? 'cajero' : 'dueno';
      const key = `${resolvedRol}:${cleanName.toLowerCase()}`;
      let row = opMap.get(key);
      if (!row) {
        row = {
          nombre: cleanName,
          rol: resolvedRol,
          tickets: 0,
          totalVentas: 0,
          efectivo: 0,
          transferencia: 0,
          fiado: 0,
          abonosCobrados: 0,
        };
        opMap.set(key, row);
      }
      return row;
    };

    for (const v of todaySales) {
      const row = ensureOp(v.operadorNombre, v.operadorRol);
      row.tickets += 1;
      row.totalVentas += v.total;
      if (v.metodoPago === 'efectivo') row.efectivo += v.total;
      else if (v.metodoPago === 'transferencia') row.transferencia += v.total;
      else row.fiado += v.total;
    }

    for (const m of todayMovs) {
      if (m.tipo === 'abono') {
        const row = ensureOp(m.operadorNombre, m.operadorRol);
        row.abonosCobrados += m.monto;
      }
    }

    const operators = Array.from(opMap.values()).sort(
      (a, b) => b.totalVentas - a.totalVentas
    );

    // Unified chronological activity feed for today
    type ActivityEvent = {
      id: string;
      at: string;
      tipo: 'venta' | 'abono' | 'cierre';
      operador: string;
      rol: 'dueno' | 'cajero';
      titulo: string;
      detalle: string;
      monto: number;
      badge: string;
      badgeTone: 'ok' | 'warn' | 'late' | '';
    };

    const events: ActivityEvent[] = [];

    for (const v of todaySales) {
      events.push({
        id: `v-${v.id}`,
        at: v.createdAt,
        tipo: 'venta',
        operador: v.operadorNombre || 'Dueño',
        rol: v.operadorRol === 'cajero' ? 'cajero' : 'dueno',
        titulo: `${isFood ? 'Pedido' : 'Venta'} · ${v.clienteNombre || 'Cliente mostrador'}`,
        detalle: (v.items || []).map((i) => `${i.cantidad}x ${i.nombre}`).join(', '),
        monto: v.total,
        badge:
          v.metodoPago === 'efectivo'
            ? 'Efectivo'
            : v.metodoPago === 'transferencia'
            ? 'Nequi/Tr.'
            : isSepare
            ? 'Separe'
            : 'Fiado',
        badgeTone:
          v.metodoPago === 'fiado' ? 'warn' : v.metodoPago === 'efectivo' ? 'ok' : '',
      });
    }

    for (const m of todayMovs) {
      if (m.tipo !== 'abono') continue;
      events.push({
        id: `a-${m.id}`,
        at: m.createdAt,
        tipo: 'abono',
        operador: m.operadorNombre || 'Dueño',
        rol: m.operadorRol === 'cajero' ? 'cajero' : 'dueno',
        titulo: `Abono recibido de ${m.clienteNombre}`,
        detalle: m.detalle,
        monto: m.monto,
        badge: m.metodo === 'efectivo' ? 'Abono Efectivo' : 'Abono Nequi',
        badgeTone: 'ok',
      });
    }

    for (const c of todayCierres) {
      events.push({
        id: `c-${c.id}`,
        at: c.createdAt,
        tipo: 'cierre',
        operador: c.operadorNombre,
        rol: c.operadorRol,
        titulo: `Cierre de caja confirmado`,
        detalle: `Esperado ${formatCOP(c.efectivoEsperado)} · Contado ${formatCOP(c.efectivoContado)}${
          c.observacion ? ` · "${c.observacion}"` : ''
        }`,
        monto: c.totalVentas,
        badge:
          c.diferenciaCaja === 0
            ? 'Cuadrada'
            : c.diferenciaCaja > 0
            ? `+${formatCOP(c.diferenciaCaja)}`
            : `-${formatCOP(Math.abs(c.diferenciaCaja))}`,
        badgeTone:
          c.diferenciaCaja === 0 ? 'ok' : c.diferenciaCaja > 0 ? 'warn' : 'late',
      });
    }

    events.sort((a, b) => b.at.localeCompare(a.at));

    return {
      operators,
      events: events.slice(0, 15),
      todaySalesCount: todaySales.length,
      todayCierresCount: todayCierres.length,
    };
  }, [ventas, movimientos, cierres, isFood, isSepare]);

  return (
    <section className="panel audit-panel" style={{ marginTop: 16 }}>
      <div className="panel-header">
        <div>
          <h3 className="panel-title">
            <ClipboardCheck size={18} color="var(--brand-emerald)" />
            Auditoría del Día y Cierres de Caja (Solo Dueño)
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
            Controla qué vendió y cobró cada perfil hoy, y revisa los arqueos de caja enviados a tu WhatsApp.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onOpenCierreModal}>
          <Lock size={14} />
          Confirmar Cierre de Caja
        </button>
      </div>

      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* 1. Breakdown by Operator Today */}
        <div>
          <div className="section-sublabel" style={{ marginBottom: 8 }}>
            <span>Actividad por Operador Hoy ({todayAudit.operators.length})</span>
          </div>
          {todayAudit.operators.length === 0 ? (
            <div className="velocity-empty">
              Aún no se han registrado ventas ni abonos hoy. Al facturar en Perfil Dueño o Cajero aparecerá aquí el control automático.
            </div>
          ) : (
            <div className="audit-op-grid">
              {todayAudit.operators.map((op) => (
                <div key={`${op.rol}-${op.nombre}`} className="audit-op-card">
                  <div className="audit-op-head">
                    <span className={`operador-pill-mini ${op.rol}`}>
                      {op.rol === 'dueno' ? <ShieldCheck size={12} /> : <UserCheck size={12} />}
                      {op.rol === 'dueno' ? 'Dueño' : 'Cajero'}
                    </span>
                    <strong className="tabular" style={{ color: 'var(--brand-emerald-dark)' }}>
                      {formatCOP(op.totalVentas)}
                    </strong>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{op.nombre}</div>
                  <div className="audit-op-metrics">
                    <span>
                      {op.tickets} {isFood ? 'pedidos' : 'ventas'}
                    </span>
                    <span>Efectivo: {formatCOP(op.efectivo)}</span>
                    <span>Nequi: {formatCOP(op.transferencia)}</span>
                    {hasCredit && (
                      <span>
                        {isSepare ? 'Separe' : 'Fiado'}: {formatCOP(op.fiado)}
                      </span>
                    )}
                    {hasCredit && op.abonosCobrados > 0 && (
                      <span style={{ color: 'var(--brand-emerald-dark)', fontWeight: 700 }}>
                        Abonos cobrados: {formatCOP(op.abonosCobrados)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Recent Cash Closes History */}
        <div>
          <div className="section-sublabel" style={{ marginBottom: 8 }}>
            <span>Últimos Cierres de Caja Confirmados ({cierres.length})</span>
          </div>
          {cierres.length === 0 ? (
            <div className="velocity-empty">
              Todavía no hay cierres de caja registrados. Cuando el cajero o tú confirmen un cierre, quedará aquí guardado y se enviará al WhatsApp del dueño.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Cerró</th>
                    <th>Ventas</th>
                    <th>Efectivo esperado / contado</th>
                    <th>Resultado</th>
                    <th>Informe</th>
                  </tr>
                </thead>
                <tbody>
                  {cierres.slice(0, 8).map((c) => {
                    const diffTone =
                      c.diferenciaCaja === 0 ? 'ok' : c.diferenciaCaja > 0 ? 'warn' : 'late';
                    const diffText =
                      c.diferenciaCaja === 0
                        ? 'Cuadrada ($0)'
                        : c.diferenciaCaja > 0
                        ? `Sobrante +${formatCOP(c.diferenciaCaja)}`
                        : `Faltante -${formatCOP(Math.abs(c.diferenciaCaja))}`;
                    return (
                      <tr key={c.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                          {formatShortDateTime(c.createdAt)}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{c.operadorNombre}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                            {c.operadorRol === 'dueno' ? 'Dueño' : 'Cajero'} · {c.numVentas} vtas
                          </div>
                        </td>
                        <td className="tabular" style={{ fontWeight: 800 }}>
                          {formatCOP(c.totalVentas)}
                        </td>
                        <td className="tabular" style={{ fontSize: '0.8rem' }}>
                          <div>Esp: {formatCOP(c.efectivoEsperado)}</div>
                          <div style={{ fontWeight: 700 }}>Real: {formatCOP(c.efectivoContado)}</div>
                          {c.observacion && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', maxWidth: 200 }}>
                              “{c.observacion}”
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`mora-badge ${diffTone}`}>
                            {c.diferenciaCaja === 0 && <CheckCircle2 size={11} />}
                            {diffText}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-wa btn-sm"
                            onClick={() => {
                              const msg = buildCashCloseOwnerMessage({
                                tienda,
                                cierre: c,
                              });
                              openWhatsapp(tienda.whatsappDueno || tienda.whatsappTienda, msg);
                            }}
                          >
                            <MessageCircle size={13} />
                            Reenviar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 3. Today's Chronological Audit Log */}
        {todayAudit.events.length > 0 && (
          <div>
            <div className="section-sublabel" style={{ marginBottom: 8 }}>
              <span>Bitácora de Movimientos de Hoy (últimos {todayAudit.events.length})</span>
            </div>
            <div className="audit-timeline">
              {todayAudit.events.map((ev) => (
                <div key={ev.id} className="audit-event-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`operador-pill-mini ${ev.rol}`}>
                        {ev.operador}
                      </span>
                      <strong style={{ fontSize: '0.83rem' }}>{ev.titulo}</strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                        {formatShortDateTime(ev.at)}
                      </span>
                    </div>
                    {ev.detalle && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                        {ev.detalle}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <strong className="tabular" style={{ display: 'block', fontSize: '0.86rem' }}>
                      {formatCOP(ev.monto)}
                    </strong>
                    <span className={`mora-badge ${ev.badgeTone}`} style={{ fontSize: '0.68rem' }}>
                      {ev.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
