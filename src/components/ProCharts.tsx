import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Crown,
  Flame,
  MessageCircle,
  Minus,
  Package,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { formatCOP } from '../utils/format';

export interface DailyPoint {
  label: string;
  fullDate: string;
  total: number;
  recaudo: number;
  tickets: number;
  isToday: boolean;
}

export interface CategoryStat {
  categoria: string;
  ingresos: number;
  unidades: number;
}

export interface BrandStat {
  marca: string;
  ingresos: number;
  unidades: number;
}

export interface VelocityItem {
  id: string;
  nombre: string;
  marca: string;
  stock: number;
  stockMinimo: number;
  vendidosPeriodo: number;
  ingresosPeriodo: number;
  valorEnEstante: number;
  diasCobertura: number;
}

export interface SlotStat {
  label: string;
  ventas: number;
  tickets: number;
}

function shortCOP(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${Math.round(val / 1_000)}k`;
  return `$${Math.round(val)}`;
}

/* =========================================================
   1. Combo SVG Chart: Daily Sales Bars + Cash Collected Line + Daily Goal
   ========================================================= */
export const SalesComboChart: React.FC<{
  days: DailyPoint[];
  metaDiaria: number;
}> = ({ days, metaDiaria }) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, days.length - 1));

  useEffect(() => {
    setSelectedIdx(Math.max(0, days.length - 1));
  }, [days.length]);

  const activeDay = days[selectedIdx] || days[days.length - 1];
  const nonZeroDays = days.filter((d) => d.total > 0);
  const avgDaily =
    nonZeroDays.length > 0
      ? Math.round(nonZeroDays.reduce((a, b) => a + b.total, 0) / nonZeroDays.length)
      : 0;
  const bestDay = days.reduce<DailyPoint | null>(
    (best, d) => (!best || d.total > best.total ? d : best),
    null
  );
  const daysAboveGoal =
    metaDiaria > 0 ? days.filter((d) => d.total >= metaDiaria).length : 0;

  const W = 640;
  const H = 230;
  const padL = 52;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(
    10000,
    ...days.map((d) => d.total),
    metaDiaria > 0 ? metaDiaria * 1.08 : 0
  );
  const stepUnit = rawMax > 500_000 ? 100_000 : rawMax > 100_000 ? 50_000 : 10_000;
  const maxY = Math.ceil(rawMax / stepUnit) * stepUnit;

  const count = Math.max(1, days.length);
  const slotW = plotW / count;
  const barW = Math.min(34, Math.max(12, slotW * 0.58));

  const yFor = (val: number) => padT + plotH - (Math.max(0, val) / maxY) * plotH;

  const gridTicks = [0, 0.33, 0.66, 1].map((frac) => ({
    val: Math.round(maxY * frac),
    y: padT + plotH * (1 - frac),
  }));

  const cashPoints = days
    .map((d, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const cy = yFor(d.recaudo);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  const goalY = metaDiaria > 0 && metaDiaria <= maxY ? yFor(metaDiaria) : null;

  return (
    <div className="pro-chart-container">
      <div className="chart-stat-pills">
        <div className="chart-pill">
          <span>Promedio diario</span>
          <strong className="tabular">{formatCOP(avgDaily)}</strong>
        </div>
        <div className="chart-pill emerald">
          <span>Mejor día ({bestDay?.fullDate || '—'})</span>
          <strong className="tabular">{formatCOP(bestDay?.total || 0)}</strong>
        </div>
        {metaDiaria > 0 && (
          <div className="chart-pill amber">
            <span>Días sobre meta</span>
            <strong className="tabular">
              {daysAboveGoal} / {days.length}
            </strong>
          </div>
        )}
      </div>

      {activeDay && (
        <div className="chart-callout-strip">
          <div className="chart-callout-date">
            <strong>{activeDay.isToday ? `Hoy (${activeDay.fullDate})` : activeDay.fullDate}</strong>
            <span>{activeDay.tickets} ventas</span>
          </div>
          <div className="chart-callout-metrics">
            <span>
              <i className="dot emerald" /> Vendido:{' '}
              <strong className="tabular">{formatCOP(activeDay.total)}</strong>
            </span>
            <span>
              <i className="dot amber" /> Recaudo inmediato:{' '}
              <strong className="tabular">{formatCOP(activeDay.recaudo)}</strong>
            </span>
          </div>
        </div>
      )}

      <div className="svg-chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="pro-svg"
          role="img"
          aria-label="Gráfica de ventas diarias y recaudo en caja"
        >
          <defs>
            <linearGradient id="barGradDefault" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#0f6e4f" stopOpacity="0.62" />
            </linearGradient>
            <linearGradient id="barGradActive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="1" />
              <stop offset="100%" stopColor="#064e3b" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {gridTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={padL}
                x2={W - padR}
                y1={t.y}
                y2={t.y}
                stroke="#e5ece8"
                strokeDasharray={i === 0 ? undefined : '3 4'}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={t.y + 4}
                textAnchor="end"
                fontSize="10.5"
                fontWeight="700"
                fill="#7a8c84"
              >
                {shortCOP(t.val)}
              </text>
            </g>
          ))}

          {goalY !== null && (
            <g>
              <line
                x1={padL}
                x2={W - padR}
                y1={goalY}
                y2={goalY}
                stroke="#0284c7"
                strokeDasharray="6 4"
                strokeWidth="1.6"
              />
              <rect
                x={W - padR - 86}
                y={goalY - 17}
                width="86"
                height="16"
                rx="8"
                fill="#e0f2fe"
              />
              <text
                x={W - padR - 43}
                y={goalY - 6}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="800"
                fill="#0369a1"
              >
                Meta {shortCOP(metaDiaria)}
              </text>
            </g>
          )}

          {days.map((d, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const barTop = yFor(d.total);
            const barH = Math.max(d.total > 0 ? 4 : 2, padT + plotH - barTop);
            const isActive = idx === selectedIdx;
            return (
              <g
                key={idx}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedIdx(idx)}
                onMouseEnter={() => setSelectedIdx(idx)}
              >
                <rect
                  x={padL + idx * slotW}
                  y={padT}
                  width={slotW}
                  height={plotH + padB}
                  fill="transparent"
                />
                {isActive && (
                  <rect
                    x={cx - barW / 2 - 3}
                    y={padT}
                    width={barW + 6}
                    height={plotH}
                    rx="8"
                    fill="#0f6e4f"
                    fillOpacity="0.07"
                  />
                )}
                <rect
                  x={cx - barW / 2}
                  y={barTop}
                  width={barW}
                  height={barH}
                  rx="6"
                  fill={isActive || d.isToday ? 'url(#barGradActive)' : 'url(#barGradDefault)'}
                />
                {(isActive || days.length <= 7) && d.total > 0 && (
                  <text
                    x={cx}
                    y={Math.max(12, barTop - 5)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill={isActive ? '#064e3b' : '#4b6359'}
                  >
                    {shortCOP(d.total)}
                  </text>
                )}
                <text
                  x={cx}
                  y={H - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isActive || d.isToday ? '800' : '600'}
                  fill={isActive || d.isToday ? '#0f6e4f' : '#64776e'}
                >
                  {d.label}
                </text>
              </g>
            );
          })}

          {days.length > 1 && (
            <polyline
              fill="none"
              stroke="#d97706"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={cashPoints}
            />
          )}
          {days.map((d, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const cy = yFor(d.recaudo);
            const isActive = idx === selectedIdx;
            return (
              <circle
                key={`pt-${idx}`}
                cx={cx}
                cy={cy}
                r={isActive ? 4.6 : 2.9}
                fill="#fff"
                stroke="#d97706"
                strokeWidth={isActive ? 2.6 : 2}
                style={{ pointerEvents: 'none' }}
              />
            );
          })}
        </svg>
      </div>

      <div className="chart-mini-legend">
        <span>
          <i className="dot emerald" /> Ventas totales
        </span>
        <span>
          <i className="dot amber" /> Recaudo inmediato (Efectivo + Nequi)
        </span>
        {metaDiaria > 0 && (
          <span>
            <i className="dot sky" /> Meta diaria
          </span>
        )}
        <span style={{ marginLeft: 'auto', color: 'var(--ink-muted)' }}>
          Toca una barra para ver detalle
        </span>
      </div>
    </div>
  );
};

/* =========================================================
   2. Payment Mix Donut SVG Chart
   ========================================================= */
export const PaymentDonutChart: React.FC<{
  efectivo: number;
  transferencia: number;
  fiado: number;
}> = ({ efectivo, transferencia, fiado }) => {
  const total = efectivo + transferencia + fiado;
  const radius = 56;
  const stroke = 18;
  const circumference = 2 * Math.PI * radius;

  const segments = [
    { key: 'efectivo', label: 'Efectivo en caja', value: efectivo, color: '#0f6e4f' },
    { key: 'transf', label: 'Nequi / Transf.', value: transferencia, color: '#0284c7' },
    { key: 'fiado', label: 'Fiado (Cartera)', value: fiado, color: '#d97706' },
  ];

  let cumulativeOffset = 0;

  return (
    <div className="donut-layout">
      <div className="donut-svg-box">
        <svg viewBox="0 0 156 156" className="donut-svg" role="img" aria-label="Distribución por método de pago">
          <circle
            cx="78"
            cy="78"
            r={radius}
            fill="none"
            stroke="#eef2f0"
            strokeWidth={stroke}
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.value / total;
              const segLen = frac * circumference;
              const dashArray = `${segLen} ${circumference - segLen}`;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += segLen;
              if (seg.value <= 0) return null;
              return (
                <circle
                  key={seg.key}
                  cx="78"
                  cy="78"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={stroke}
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  transform="rotate(-90 78 78)"
                />
              );
            })}
          <text x="78" y="72" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64776e">
            TOTAL
          </text>
          <text x="78" y="90" textAnchor="middle" fontSize="14.5" fontWeight="800" fill="#13251e">
            {shortCOP(total)}
          </text>
        </svg>
      </div>

      <div className="donut-legend-list">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.key} className="donut-legend-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="legend-dot" style={{ background: seg.color }} />
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>{seg.label}</span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong className="tabular" style={{ fontSize: '0.88rem', display: 'block' }}>
                  {formatCOP(seg.value)}
                </strong>
                <span className="tabular" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                  {pct}% del total
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* =========================================================
   3. Top Categories Sales & Share Chart
   ========================================================= */
export const CategorySalesChart: React.FC<{
  categories: CategoryStat[];
}> = ({ categories }) => {
  if (categories.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px 10px' }}>
        <p>Registra ventas para ver qué categorías mueven más tu tienda.</p>
      </div>
    );
  }

  const maxRev = Math.max(1, ...categories.map((c) => c.ingresos));
  const totalAll = Math.max(1, categories.reduce((acc, c) => acc + c.ingresos, 0));

  return (
    <div className="cat-profit-list">
      {categories.map((cat, idx) => {
        const barPct = Math.max(8, Math.round((cat.ingresos / maxRev) * 100));
        const sharePct = Math.round((cat.ingresos / totalAll) * 100);

        return (
          <div key={cat.categoria} className="cat-profit-row">
            <div className="cat-profit-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span className={`rank-num ${idx < 3 ? 'top3' : ''}`}>{idx + 1}</span>
                <strong style={{ fontSize: '0.85rem' }}>{cat.categoria}</strong>
                <span className="cat-margin-badge">{sharePct}%</span>
              </div>
              <span className="tabular" style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                {cat.unidades} uds
              </span>
            </div>

            <div className="cat-bar-line">
              <div className="cat-bar-track" style={{ height: 11 }}>
                <div className="cat-bar-fill prof" style={{ width: `${barPct}%` }} />
              </div>
              <span className="cat-bar-val prof tabular">{formatCOP(cat.ingresos)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* =========================================================
   4. Top Brands Chart (Plan Pro & Top)
   ========================================================= */
export const BrandSalesChart: React.FC<{
  brands: BrandStat[];
}> = ({ brands }) => {
  if (brands.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px 10px' }}>
        <p>Registra ventas para descubrir qué marcas prefieren tus vecinos.</p>
      </div>
    );
  }

  const maxRev = Math.max(1, ...brands.map((b) => b.ingresos));
  const totalAll = Math.max(1, brands.reduce((acc, b) => acc + b.ingresos, 0));

  return (
    <div className="cat-profit-list">
      {brands.map((b, idx) => {
        const barPct = Math.max(8, Math.round((b.ingresos / maxRev) * 100));
        const sharePct = Math.round((b.ingresos / totalAll) * 100);
        return (
          <div key={b.marca} className="cat-profit-row">
            <div className="cat-profit-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span className={`rank-num ${idx === 0 ? 'gold' : idx < 3 ? 'top3' : ''}`}>
                  {idx + 1}
                </span>
                <strong style={{ fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {b.marca}
                </strong>
                <span className="brand-share-pill">{sharePct}%</span>
              </div>
              <span className="tabular" style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', whiteSpace: 'nowrap' }}>
                {b.unidades} uds
              </span>
            </div>

            <div className="cat-bar-line">
              <div className="cat-bar-track" style={{ height: 11 }}>
                <div className="cat-bar-fill rev" style={{ width: `${barPct}%` }} />
              </div>
              <span className="cat-bar-val tabular" style={{ color: 'var(--sky-ink)', fontWeight: 800 }}>
                {formatCOP(b.ingresos)}
              </span>
            </div>
          </div>
        );
      })}
      <p style={{ margin: '4px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
        <Tag size={13} />
        Tip: usa este Top Marcas para negociar mejores precios o bonificaciones con tus proveedores.
      </p>
    </div>
  );
};

/* =========================================================
   5. Semáforo Ventas vs. Inventario (Plan Pro & Top)
      - Mayor Venta / Menor Inventario (Urgente surtir!)
      - Mayor Inventario / Menor Venta (Plata quieta!)
   ========================================================= */
export const InventoryVelocityChart: React.FC<{
  highSalesLowStock: VelocityItem[];
  highStockLowSales: VelocityItem[];
  onGoToInventario: () => void;
}> = ({ highSalesLowStock, highStockLowSales, onGoToInventario }) => {
  return (
    <div className="velocity-two-col">
      {/* LEFT: Mayor Venta + Menor Inventario */}
      <div className="velocity-box urgent">
        <div className="velocity-box-head">
          <div>
            <span className="velocity-badge urgent">
              <Flame size={12} /> MAYOR VENTA · MENOR INVENTARIO
            </span>
            <h4>¡Se venden rápido y te quedan pocos!</h4>
            <p>Súrtelos primero para no perder ventas hoy ni mañana.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onGoToInventario}>
            Surtir
          </button>
        </div>

        {highSalesLowStock.length === 0 ? (
          <div className="velocity-empty">
            ¡Excelente! Tus productos más vendidos tienen buen respaldo en estante.
          </div>
        ) : (
          <div className="velocity-list">
            {highSalesLowStock.map((item) => {
              const ratio = Math.min(
                100,
                Math.round((item.stock / Math.max(1, item.stock + item.vendidosPeriodo)) * 100)
              );
              const coverLabel =
                item.stock === 0
                  ? '¡Agotado!'
                  : item.diasCobertura <= 1
                  ? 'Se acaba hoy'
                  : `Alcanza ~${item.diasCobertura} días`;
              return (
                <div key={item.id} className="velocity-item">
                  <div className="velocity-item-top">
                    <div style={{ minWidth: 0 }}>
                      <strong className="velocity-name">{item.nombre}</strong>
                      <span className="velocity-meta">
                        Vendiste <strong>{item.vendidosPeriodo} uds</strong> ({formatCOP(item.ingresosPeriodo)})
                      </span>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span className="velocity-stock-tag urgent">Quedan {item.stock}</span>
                      <div className="velocity-cover">{coverLabel}</div>
                    </div>
                  </div>
                  <div className="velocity-meter">
                    <div className="velocity-meter-fill urgent" style={{ width: `${Math.max(6, ratio)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT: Mayor Inventario + Menor Venta */}
      <div className="velocity-box slow">
        <div className="velocity-box-head">
          <div>
            <span className="velocity-badge slow">
              <Package size={12} /> MAYOR INVENTARIO · MENOR VENTA
            </span>
            <h4>Plata quieta en estante (salen lento)</h4>
            <p>Ponlos a la vista en mostrador o ármales promo antes de volver a pedir.</p>
          </div>
        </div>

        {highStockLowSales.length === 0 ? (
          <div className="velocity-empty">
            ¡Súper! Todo tu inventario está rotando bien sin mercancía represada.
          </div>
        ) : (
          <div className="velocity-list">
            {highStockLowSales.map((item) => {
              const maxVal = Math.max(1, highStockLowSales[0]?.valorEnEstante || 1);
              const pct = Math.max(14, Math.round((item.valorEnEstante / maxVal) * 100));
              return (
                <div key={item.id} className="velocity-item">
                  <div className="velocity-item-top">
                    <div style={{ minWidth: 0 }}>
                      <strong className="velocity-name">{item.nombre}</strong>
                      <span className="velocity-meta">
                        Tienes <strong>{item.stock} uds</strong> ·{' '}
                        {item.vendidosPeriodo === 0
                          ? '0 vendidas en período'
                          : `Solo ${item.vendidosPeriodo} vendidas`}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span className="velocity-stock-tag slow tabular">
                        {formatCOP(item.valorEnEstante)}
                      </span>
                      <div className="velocity-cover">en estante</div>
                    </div>
                  </div>
                  <div className="velocity-meter">
                    <div className="velocity-meter-fill slow" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================
   6. Visual Peak Hours Column Cards
   ========================================================= */
export const PeakHoursChart: React.FC<{
  slots: SlotStat[];
}> = ({ slots }) => {
  const maxSales = Math.max(1, ...slots.map((s) => s.ventas));
  const peakIdx = slots.reduce(
    (bestIdx, s, idx) => (s.ventas > slots[bestIdx].ventas ? idx : bestIdx),
    0
  );

  return (
    <div className="peak-grid">
      {slots.map((s, idx) => {
        const isPeak = idx === peakIdx && s.ventas > 0;
        const pct = Math.max(8, Math.round((s.ventas / maxSales) * 100));
        const [title, hours] = s.label.split(' (');
        return (
          <div key={s.label} className={`peak-card ${isPeak ? 'is-peak' : ''}`}>
            {isPeak && (
              <span className="peak-star-badge">
                <Star size={11} /> Hora pico
              </span>
            )}
            <div className="peak-meter-track">
              <div className="peak-meter-fill" style={{ height: `${pct}%` }} />
            </div>
            <strong className="peak-value tabular">{shortCOP(s.ventas)}</strong>
            <div className="peak-title">{title}</div>
            <div className="peak-sub">
              {hours ? `(${hours}` : ''} · {s.tickets} vtas
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* =========================================================
   7. Plan Top Exclusive: 30-Day Sales Projection Card
   ========================================================= */
export const TopProjectionCard: React.FC<{
  days: DailyPoint[];
  metaDiaria: number;
  totalVentasPeriodo: number;
  totalFiadoPeriodo: number;
  ticketPromedio: number;
  onOpenAiCoach: () => void;
}> = ({
  days,
  metaDiaria,
  totalVentasPeriodo,
  totalFiadoPeriodo,
  ticketPromedio,
  onOpenAiCoach,
}) => {
  const activeDays = days.filter((d) => d.total > 0);
  const divisor = Math.max(1, activeDays.length);
  const avgSalesDay =
    activeDays.reduce((acc, d) => acc + d.total, 0) / divisor;
  const avgTicketsDay =
    activeDays.reduce((acc, d) => acc + d.tickets, 0) / divisor;

  const proj30Sales = Math.round(avgSalesDay * 30);
  const proj30Tickets = Math.round(avgTicketsDay * 30);
  const monthlyGoal = metaDiaria * 30;
  const goalPct =
    monthlyGoal > 0 ? Math.min(140, Math.round((proj30Sales / monthlyGoal) * 100)) : 0;
  const cashRatio =
    totalVentasPeriodo > 0
      ? Math.round(((totalVentasPeriodo - totalFiadoPeriodo) / totalVentasPeriodo) * 100)
      : 100;

  return (
    <section className="top-projection-card">
      <div className="top-proj-head">
        <div>
          <span className="top-proj-eyebrow">
            <Crown size={13} /> PROYECCIÓN EJECUTIVA · PLAN TOP + IA
          </span>
          <h3 className="top-proj-title">
            A este ritmo, tu tienda proyecta vender{' '}
            <span className="tabular">{formatCOP(proj30Sales)}</span> este mes
          </h3>
        </div>
        <button type="button" className="btn btn-amber btn-sm" onClick={onOpenAiCoach}>
          <Sparkles size={15} />
          Abrir Coach IA
        </button>
      </div>

      <div className="top-proj-metrics">
        <div className="top-proj-box">
          <span>Ventas proyectadas (30 días)</span>
          <strong className="tabular">{formatCOP(proj30Sales)}</strong>
          <small>Promedio real: {formatCOP(Math.round(avgSalesDay))}/día</small>
        </div>
        <div className="top-proj-box">
          <span>Volumen proyectado (30 días)</span>
          <strong className="tabular accent">{proj30Tickets} tickets</strong>
          <small>Ticket promedio actual: {formatCOP(ticketPromedio)}</small>
        </div>
        <div className="top-proj-box">
          <span>Liquidez inmediata (Contado + Nequi)</span>
          <strong className="tabular">{cashRatio}%</strong>
          <small>
            {cashRatio >= 80
              ? 'Caja sana: bajo riesgo de cartera'
              : 'Atención: controla el fiado en calle'}
          </small>
        </div>
      </div>

      {monthlyGoal > 0 && (
        <div className="top-proj-goal">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <TrendingUp size={14} /> Cumplimiento proyectado vs. meta mensual ({formatCOP(monthlyGoal)})
            </span>
            <strong className="tabular">{goalPct}%</strong>
          </div>
          <div className="top-proj-track">
            <div className="top-proj-fill" style={{ width: `${Math.min(100, goalPct)}%` }} />
          </div>
        </div>
      )}
    </section>
  );
};

/* =========================================================
   8. Plan Top Exclusive: Radar de Dinero en Juego + Asesoría WhatsApp
   ========================================================= */
export const TopOpportunityAndAdvisor: React.FC<{
  urgentCount: number;
  salesAtRisk: number;
  slowStockValue: number;
  slowStockCount: number;
  overdueAmount: number;
  overdueCount: number;
  onGoToInventario: () => void;
  onGoToFiados: () => void;
  onOpenAiCoach: () => void;
  onSendAdvisorWhatsapp: () => void;
}> = ({
  urgentCount,
  salesAtRisk,
  slowStockValue,
  slowStockCount,
  overdueAmount,
  overdueCount,
  onGoToInventario,
  onGoToFiados,
  onOpenAiCoach,
  onSendAdvisorWhatsapp,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
      {/* Radar de Dinero en Juego */}
      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Sparkles size={18} color="var(--amber)" />
            Radar de Oportunidades de Hoy (Dinero en Juego)
          </h3>
          <span className="plan-pill tier-top">
            <Crown size={11} /> Exclusivo Plan Top
          </span>
        </div>
        <div className="panel-body">
          <div className="radar-grid">
            <div className="radar-card urgent">
              <div className="radar-card-label">
                <AlertTriangle size={14} /> Ventas en riesgo por agotados
              </div>
              <strong className="radar-card-val tabular">{formatCOP(salesAtRisk)}</strong>
              <p>
                {urgentCount > 0
                  ? `${urgentCount} productos estrella se están agotando. Súrtelos hoy para no perder clientes.`
                  : 'Tus productos estrella tienen buen stock esta semana.'}
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onGoToInventario}>
                Surtir urgentes
              </button>
            </div>

            <div className="radar-card slow">
              <div className="radar-card-label">
                <Package size={14} /> Plata quieta para mover
              </div>
              <strong className="radar-card-val tabular">{formatCOP(slowStockValue)}</strong>
              <p>
                {slowStockCount > 0
                  ? `${slowStockCount} referencias con mucho stock y poca venta. Arma un combo rápido con el Coach IA.`
                  : 'Todo tu inventario tiene buena rotación.'}
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAiCoach}>
                Pedir promo al Coach IA
              </button>
            </div>

            <div className="radar-card cartera">
              <div className="radar-card-label">
                <MessageCircle size={14} /> Cartera lista para cobrar (+7d)
              </div>
              <strong className="radar-card-val tabular">{formatCOP(overdueAmount)}</strong>
              <p>
                {overdueCount > 0
                  ? `${overdueCount} vecinos con saldo vencido. Un mensaje amable hoy recupera efectivo.`
                  : '¡Excelente! Sin clientes en mora mayor a 7 días.'}
              </p>
              <button type="button" className="btn btn-wa btn-sm" onClick={onGoToFiados}>
                Cobrar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Asesoría VIP por WhatsApp con tus Datos Reales */}
      <section className="vip-advisor-card">
        <div className="vip-advisor-text">
          <span className="vip-eyebrow">
            <Crown size={12} /> BENEFICIO EXCLUSIVO PLAN TOP + IA
          </span>
          <h3>Asesoría Comercial Directa por WhatsApp con tus Datos</h3>
          <p>
            Envía en 1 toque tu radiografía real de ventas, marcas líderes, inventario crítico y cartera a
            tu asesor experto para recibir recomendaciones prácticas pensadas para hacer crecer tu tienda.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-wa vip-advisor-btn"
          onClick={onSendAdvisorWhatsapp}
        >
          <MessageCircle size={18} />
          Pedir Asesoría por WhatsApp
        </button>
      </section>
    </div>
  );
};

/* =========================================================
   9. High-Impact Comparative Performance Strip
      (vs. Ayer | vs. Semana Pasada | vs. Mes Pasado | vs. Rango Anterior)
   ========================================================= */
export interface ComparisonMetric {
  id: string;
  title: string;
  currentLabel: string;
  previousLabel: string;
  currentValue: number;
  previousValue: number;
  currentTickets: number;
  previousTickets: number;
  isHighlighted?: boolean;
}

export const PeriodComparisonStrip: React.FC<{
  items: ComparisonMetric[];
}> = ({ items }) => {
  return (
    <section className="panel" style={{ marginTop: 16 }}>
      <div className="panel-header">
        <h3 className="panel-title">
          <TrendingUp size={18} />
          ¿Cómo vas comparado con antes?
        </h3>
        <span className="plan-pill tier-pro">Comparativo Real</span>
      </div>
      <div className="panel-body">
        <div className="compare-grid">
          {items.map((item) => {
            const diffVal = item.currentValue - item.previousValue;
            const hasPrev = item.previousValue > 0;
            const diffPct = hasPrev
              ? Math.round((diffVal / item.previousValue) * 100)
              : item.currentValue > 0
              ? 100
              : 0;
            const state =
              !hasPrev && item.currentValue === 0
                ? 'flat'
                : diffVal > 0
                ? 'up'
                : diffVal < 0
                ? 'down'
                : 'flat';

            const maxRef = Math.max(1, item.currentValue, item.previousValue);
            const currW = Math.max(item.currentValue > 0 ? 8 : 2, Math.round((item.currentValue / maxRef) * 100));
            const prevW = Math.max(item.previousValue > 0 ? 8 : 2, Math.round((item.previousValue / maxRef) * 100));

            return (
              <div
                key={item.id}
                className={`compare-card ${item.isHighlighted ? 'highlighted' : ''}`}
              >
                <div className="compare-card-top">
                  <span className="compare-title">{item.title}</span>
                  <span className={`compare-delta ${state}`}>
                    {state === 'up' && <ArrowUpRight size={13} />}
                    {state === 'down' && <ArrowDownRight size={13} />}
                    {state === 'flat' && <Minus size={12} />}
                    {hasPrev
                      ? `${diffPct > 0 ? '+' : ''}${diffPct}%`
                      : item.currentValue > 0
                      ? 'Nuevo'
                      : '0%'}
                  </span>
                </div>

                <div className="compare-bars">
                  <div className="compare-bar-row">
                    <div className="compare-bar-labels">
                      <span>{item.currentLabel}</span>
                      <strong className="tabular">{formatCOP(item.currentValue)}</strong>
                    </div>
                    <div className="compare-track">
                      <div className={`compare-fill current ${state}`} style={{ width: `${currW}%` }} />
                    </div>
                  </div>
                  <div className="compare-bar-row">
                    <div className="compare-bar-labels muted">
                      <span>{item.previousLabel}</span>
                      <span className="tabular">{formatCOP(item.previousValue)}</span>
                    </div>
                    <div className="compare-track">
                      <div className="compare-fill prev" style={{ width: `${prevW}%` }} />
                    </div>
                  </div>
                </div>

                <div className="compare-foot">
                  <span className={`compare-diff-money tabular ${state}`}>
                    {diffVal > 0
                      ? `+${formatCOP(diffVal)} más`
                      : diffVal < 0
                      ? `-${formatCOP(Math.abs(diffVal))} menos`
                      : 'Igual que antes'}
                  </span>
                  <span className="compare-tickets">
                    {item.currentTickets} vs {item.previousTickets} vtas
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
