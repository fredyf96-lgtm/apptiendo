import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  MessageCircle,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { Cliente, ProductoInventario, TiendaConfig, Venta } from '../types';
import { daysSince, formatCOP, formatShortDateTime, isSameLocalDay } from '../utils/format';
import { buildSaleReceiptMessage, openWhatsapp } from '../utils/whatsapp';

interface IndicadoresViewProps {
  tienda: TiendaConfig;
  ventas: Venta[];
  inventario: ProductoInventario[];
  clientes: Cliente[];
  onGoToFiados: () => void;
  onGoToInventario: () => void;
}

type Period = 'hoy' | '7d' | '30d' | 'todo';

export const IndicadoresView: React.FC<IndicadoresViewProps> = ({
  tienda,
  ventas,
  inventario,
  clientes,
  onGoToFiados,
  onGoToInventario,
}) => {
  const [period, setPeriod] = useState<Period>('hoy');

  const filteredSales = useMemo(() => {
    const now = Date.now();
    return ventas.filter((v) => {
      if (period === 'todo') return true;
      if (period === 'hoy') return isSameLocalDay(v.createdAt);
      const ts = Date.parse(v.createdAt);
      if (Number.isNaN(ts)) return false;
      const days = period === '7d' ? 7 : 30;
      return now - ts <= days * 24 * 60 * 60 * 1000;
    });
  }, [ventas, period]);

  const kpis = useMemo(() => {
    let totalVentas = 0;
    let totalUtilidad = 0;
    let efectivo = 0;
    let transferencia = 0;
    let fiado = 0;

    const productMap = new Map<
      string,
      { nombre: string; unidades: number; ingresos: number }
    >();

    for (const v of filteredSales) {
      totalVentas += v.total;
      totalUtilidad += v.utilidadEstimada || 0;
      if (v.metodoPago === 'efectivo') efectivo += v.total;
      else if (v.metodoPago === 'transferencia') transferencia += v.total;
      else fiado += v.total;

      for (const it of v.items || []) {
        const key = it.codigo || it.nombre;
        const curr = productMap.get(key) || {
          nombre: it.nombre,
          unidades: 0,
          ingresos: 0,
        };
        curr.unidades += it.cantidad;
        curr.ingresos += it.subtotal;
        productMap.set(key, curr);
      }
    }

    const ticketPromedio =
      filteredSales.length > 0 ? Math.round(totalVentas / filteredSales.length) : 0;

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 8);

    const carteraTotal = clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);

    return {
      totalVentas,
      totalUtilidad,
      efectivo,
      transferencia,
      fiado,
      ticketPromedio,
      numVentas: filteredSales.length,
      topProducts,
      carteraTotal,
    };
  }, [filteredSales, clientes]);

  const ventasHoy = useMemo(
    () =>
      ventas
        .filter((v) => isSameLocalDay(v.createdAt))
        .reduce((acc, v) => acc + v.total, 0),
    [ventas]
  );

  const metaPct =
    tienda.metaDiaria > 0
      ? Math.min(100, Math.round((ventasHoy / tienda.metaDiaria) * 100))
      : 0;

  const lowStockItems = useMemo(
    () => inventario.filter((i) => i.stock <= i.stockMinimo).slice(0, 5),
    [inventario]
  );

  const overdueClients = useMemo(
    () =>
      clientes
        .filter((c) => c.saldoDeuda > 0 && daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7)
        .sort((a, b) => b.saldoDeuda - a.saldoDeuda)
        .slice(0, 5),
    [clientes]
  );

  const pctEfectivo = kpis.totalVentas > 0 ? (kpis.efectivo / kpis.totalVentas) * 100 : 0;
  const pctTransf = kpis.totalVentas > 0 ? (kpis.transferencia / kpis.totalVentas) * 100 : 0;
  const pctFiado = kpis.totalVentas > 0 ? (kpis.fiado / kpis.totalVentas) * 100 : 0;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 14,
        }}
      >
        <h2 className="panel-title" style={{ fontSize: '1.12rem' }}>
          <BarChart3 size={20} />
          Indicadores de tu Tienda
        </h2>
        <div className="subtabs">
          {(['hoy', '7d', '30d', 'todo'] as Period[]).map((p) => (
            <button
              key={p}
              type="button"
              className={`subtab ${period === p ? 'active' : ''}`}
              onClick={() => setPeriod(p)}
            >
              {p === 'hoy'
                ? 'Hoy'
                : p === '7d'
                ? '7 días'
                : p === '30d'
                ? '30 días'
                : 'Todo'}
            </button>
          ))}
        </div>
      </div>

      {/* Main KPI Strip */}
      <div className="daily-strip">
        <div className="strip-card">
          <div className="strip-label">Ventas del período</div>
          <div className="strip-value emerald tabular">{formatCOP(kpis.totalVentas)}</div>
          <div className="strip-sub">{kpis.numVentas} ventas registradas</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Ganancia estimada</div>
          <div className="strip-value tabular">{formatCOP(kpis.totalUtilidad)}</div>
          <div className="strip-sub">
            Margen ~
            {kpis.totalVentas > 0
              ? Math.round((kpis.totalUtilidad / kpis.totalVentas) * 100)
              : 0}
            %
          </div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Ticket promedio</div>
          <div className="strip-value tabular">{formatCOP(kpis.ticketPromedio)}</div>
          <div className="strip-sub">Valor promedio por compra</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Cartera total por cobrar</div>
          <div className="strip-value amber tabular">{formatCOP(kpis.carteraTotal)}</div>
          <div className="strip-sub">
            {clientes.filter((c) => c.saldoDeuda > 0).length} clientes con fiado
          </div>
        </div>
      </div>

      {/* Meta Diaria + Payment Mix */}
      <div className="kpi-two-col">
        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Target size={18} />
              Meta Diaria de Ventas
            </h3>
            <span className="tabular" style={{ fontWeight: 800, color: 'var(--brand-emerald)' }}>
              {metaPct}%
            </span>
          </div>
          <div className="panel-body">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.86rem' }}>
              <span>
                Llevas hoy: <strong className="tabular">{formatCOP(ventasHoy)}</strong>
              </span>
              <span style={{ color: 'var(--ink-muted)' }}>
                Meta: <strong className="tabular">{formatCOP(tienda.metaDiaria)}</strong>
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill emerald" style={{ width: `${metaPct}%` }} />
            </div>
            <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
              {ventasHoy >= tienda.metaDiaria && tienda.metaDiaria > 0
                ? '¡Superaste la meta de hoy! Excelente jornada.'
                : `Te faltan ${formatCOP(Math.max(0, tienda.metaDiaria - ventasHoy))} para cumplir tu meta de hoy.`}
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <TrendingUp size={18} />
              ¿Cómo te están pagando?
            </h3>
          </div>
          <div className="panel-body">
            <div className="progress-track">
              <div className="progress-fill emerald" style={{ width: `${pctEfectivo}%` }} />
              <div className="progress-fill sky" style={{ width: `${pctTransf}%` }} />
              <div className="progress-fill amber" style={{ width: `${pctFiado}%` }} />
            </div>
            <div className="legend-row">
              <div className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--brand-emerald)' }} />
                <span>
                  Efectivo: <strong className="tabular">{formatCOP(kpis.efectivo)}</strong>
                </span>
              </div>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--sky)' }} />
                <span>
                  Nequi/Transf: <strong className="tabular">{formatCOP(kpis.transferencia)}</strong>
                </span>
              </div>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--amber)' }} />
                <span>
                  Fiado: <strong className="tabular">{formatCOP(kpis.fiado)}</strong>
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Top Selling Products + Action Alerts */}
      <div className="kpi-two-col">
        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Award size={18} />
              Qué estás vendiendo más
            </h3>
          </div>
          <div className="panel-body">
            {kpis.topProducts.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 10px' }}>
                <p>Registra ventas en el POS para ver tus productos estrella aquí.</p>
              </div>
            ) : (
              kpis.topProducts.map((p, idx) => (
                <div key={`${p.nombre}-${idx}`} className="rank-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span className="rank-num">{idx + 1}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.nombre}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        {p.unidades} unidades vendidas
                      </div>
                    </div>
                  </div>
                  <strong className="tabular" style={{ color: 'var(--brand-emerald-dark)' }}>
                    {formatCOP(p.ingresos)}
                  </strong>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <AlertTriangle size={18} />
              Alertas para actuar hoy
            </h3>
          </div>
          <div className="panel-body">
            {lowStockItems.length === 0 && overdueClients.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 10px' }}>
                <p>Todo bajo control: sin alertas urgentes de inventario ni mora mayor a 7 días.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {overdueClients.map((c) => (
                  <div key={c.id} className="history-item">
                    <div>
                      <div style={{ fontWeight: 700 }}>Fiado en mora: {c.nombre}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--crimson-ink)' }}>
                        {formatCOP(c.saldoDeuda)} · Hace {daysSince(c.ultimoFiadoAt || c.updatedAt)} días
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-wa btn-sm"
                      onClick={onGoToFiados}
                    >
                      Cobrar
                    </button>
                  </div>
                ))}
                {lowStockItems.map((i) => (
                  <div key={i.id} className="history-item">
                    <div>
                      <div style={{ fontWeight: 700 }}>Stock bajo: {i.nombre}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--amber-ink)' }}>
                        Quedan {i.stock} uds (mínimo {i.stockMinimo})
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={onGoToInventario}
                    >
                      Surtir
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Sales Log */}
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-header">
          <h3 className="panel-title">Últimas Ventas ({filteredSales.length})</h3>
        </div>
        <div className="panel-body">
          {filteredSales.length === 0 ? (
            <div className="empty-state" style={{ padding: '20px 10px' }}>
              <p>Aún no hay ventas en este período.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Productos</th>
                    <th>Pago</th>
                    <th>Total</th>
                    <th>Comprobante</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSales.slice(0, 15).map((v) => (
                    <tr key={v.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                        {formatShortDateTime(v.createdAt)}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{v.clienteNombre}</div>
                        {v.clienteWhatsapp && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                            +{v.clienteWhatsapp}
                          </div>
                        )}
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        {v.items
                          .map((i) => `${i.cantidad}x ${i.nombre}`)
                          .join(', ')}
                      </td>
                      <td>
                        <span
                          className={`mora-badge ${
                            v.metodoPago === 'fiado'
                              ? 'warn'
                              : v.metodoPago === 'efectivo'
                              ? 'ok'
                              : ''
                          }`}
                        >
                          {v.metodoPago === 'efectivo'
                            ? 'Efectivo'
                            : v.metodoPago === 'transferencia'
                            ? 'Nequi/Transf'
                            : 'Fiado'}
                        </span>
                      </td>
                      <td className="tabular" style={{ fontWeight: 800 }}>
                        {formatCOP(v.total)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-wa btn-sm"
                          onClick={() => {
                            const msg = buildSaleReceiptMessage({
                              tienda,
                              clienteNombre: v.clienteNombre,
                              items: v.items,
                              total: v.total,
                              metodoPago: v.metodoPago,
                              fechaIso: v.createdAt,
                            });
                            openWhatsapp(v.clienteWhatsapp, msg);
                          }}
                        >
                          <MessageCircle size={14} />
                          WhatsApp
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
