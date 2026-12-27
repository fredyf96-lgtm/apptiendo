import React, { useEffect, useState } from 'react';
import { Crown, Sparkles, Star, TrendingUp } from 'lucide-react';
import { formatCOP } from '../utils/format';

export interface DailyPoint {
  label: string;
  fullDate: string;
  total: number;
  utilidad: number;
  tickets: number;
  isToday: boolean;
}

export interface CategoryStat {
  categoria: string;
  ingresos: number;
  utilidad: number;
  unidades: number;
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
   1. Combo SVG Chart: Daily Sales Bars + Profit Line + Daily Goal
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

  // SVG layout coordinates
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
  // Round max cleanly up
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

  const profitPoints = days
    .map((d, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const cy = yFor(d.utilidad);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  const goalY = metaDiaria > 0 && metaDiaria <= maxY ? yFor(metaDiaria) : null;

  return (
    <div className="pro-chart-container">
      {/* KPI summary pills */}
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

      {/* Selected Day Interactive Callout */}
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
              <i className="dot amber" /> Ganancia:{' '}
              <strong className="tabular">{formatCOP(activeDay.utilidad)}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Responsive SVG Combo Chart */}
      <div className="svg-chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="pro-svg"
          role="img"
          aria-label="Gráfica combinada de ventas y ganancias diarias"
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

          {/* Horizontal Gridlines & Y Labels */}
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

          {/* Daily Goal Dashed Line */}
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

          {/* Sales Bars */}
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
                {/* Invisible wider hit zone for easy finger tap */}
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
                {/* Show value on top of active bar or when <= 7 days */}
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

          {/* Profit Trend Polyline Overlay */}
          {days.length > 1 && (
            <polyline
              fill="none"
              stroke="#d97706"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={profitPoints}
            />
          )}
          {days.map((d, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const cy = yFor(d.utilidad);
            const isActive = idx === selectedIdx;
            return (
              <circle
                key={`pt-${idx}`}
                cx={cx}
                cy={cy}
                r={isActive ? 4.8 : 3.1}
                fill="#fff"
                stroke="#d97706"
                strokeWidth={isActive ? 2.8 : 2}
                style={{ pointerEvents: 'none' }}
              />
            );
          })}
        </svg>
      </div>

      {/* Compact Legend */}
      <div className="chart-mini-legend">
        <span>
          <i className="dot emerald" /> Ventas diarias
        </span>
        <span>
          <i className="dot amber" /> Ganancia estimada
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
   3. High-Impact Category Revenue vs Profit Chart
   ========================================================= */
export const CategoryProfitChart: React.FC<{
  categories: CategoryStat[];
}> = ({ categories }) => {
  if (categories.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px 10px' }}>
        <p>Registra ventas para ver qué categorías te dejan mayor ganancia real.</p>
      </div>
    );
  }

  const maxRev = Math.max(1, ...categories.map((c) => c.ingresos));

  return (
    <div className="cat-profit-list">
      {categories.map((cat, idx) => {
        const revPct = Math.max(6, Math.round((cat.ingresos / maxRev) * 100));
        const profPct = Math.max(4, Math.round((cat.utilidad / maxRev) * 100));
        const marginPct =
          cat.ingresos > 0 ? Math.round((cat.utilidad / cat.ingresos) * 100) : 0;

        return (
          <div key={cat.categoria} className="cat-profit-row">
            <div className="cat-profit-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span className="rank-num">{idx + 1}</span>
                <strong style={{ fontSize: '0.85rem' }}>{cat.categoria}</strong>
                <span className="cat-margin-badge">{marginPct}% margen</span>
              </div>
              <span className="tabular" style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                {cat.unidades} uds
              </span>
            </div>

            <div className="cat-dual-bars">
              <div className="cat-bar-line">
                <div className="cat-bar-track">
                  <div className="cat-bar-fill rev" style={{ width: `${revPct}%` }} />
                </div>
                <span className="cat-bar-val tabular">Vendido: {formatCOP(cat.ingresos)}</span>
              </div>
              <div className="cat-bar-line">
                <div className="cat-bar-track">
                  <div className="cat-bar-fill prof" style={{ width: `${profPct}%` }} />
                </div>
                <span className="cat-bar-val prof tabular">Ganas: {formatCOP(cat.utilidad)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* =========================================================
   4. Visual Peak Hours Column Cards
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
   5. Plan Top Executive 30-Day Projection Card
   ========================================================= */
export const TopProjectionCard: React.FC<{
  days: DailyPoint[];
  metaDiaria: number;
  totalVentasPeriodo: number;
  totalFiadoPeriodo: number;
  onOpenAiCoach: () => void;
}> = ({ days, metaDiaria, totalVentasPeriodo, totalFiadoPeriodo, onOpenAiCoach }) => {
  const activeDays = days.filter((d) => d.total > 0);
  const divisor = Math.max(1, activeDays.length);
  const avgSalesDay =
    activeDays.reduce((acc, d) => acc + d.total, 0) / divisor;
  const avgProfitDay =
    activeDays.reduce((acc, d) => acc + d.utilidad, 0) / divisor;

  const proj30Sales = Math.round(avgSalesDay * 30);
  const proj30Profit = Math.round(avgProfitDay * 30);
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
            A este ritmo, tu tienda proyecta cerrar el mes en{' '}
            <span className="tabular">{formatCOP(proj30Sales)}</span>
          </h3>
        </div>
        <button type="button" className="btn btn-amber btn-sm" onClick={onOpenAiCoach}>
          <Sparkles size={15} />
          Pedir plan de acción al Coach IA
        </button>
      </div>

      <div className="top-proj-metrics">
        <div className="top-proj-box">
          <span>Ventas proyectadas (30 días)</span>
          <strong className="tabular">{formatCOP(proj30Sales)}</strong>
          <small>Promedio real: {formatCOP(Math.round(avgSalesDay))}/día</small>
        </div>
        <div className="top-proj-box">
          <span>Ganancia neta estimada (30 días)</span>
          <strong className="tabular accent">{formatCOP(proj30Profit)}</strong>
          <small>
            Margen ~
            {proj30Sales > 0 ? Math.round((proj30Profit / proj30Sales) * 100) : 0}% sobre ventas
          </small>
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
