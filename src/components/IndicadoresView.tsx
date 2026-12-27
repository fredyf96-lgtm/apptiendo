import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Clock,
  Crown,
  Lock,
  MessageCircle,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  Cliente,
  MovimientoCartera,
  PlanTier,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { ADMIN_WHATSAPP, hasPlanAccess, PLANS } from '../config/plans';
import { daysSince, formatCOP, formatShortDateTime, isSameLocalDay } from '../utils/format';
import { buildSaleReceiptMessage, openWhatsapp } from '../utils/whatsapp';

interface IndicadoresViewProps {
  plan: PlanTier;
  tienda: TiendaConfig;
  ventas: Venta[];
  inventario: ProductoInventario[];
  clientes: Cliente[];
  movimientos: MovimientoCartera[];
  onGoToFiados: () => void;
  onGoToInventario: () => void;
  onOpenAiCoach: () => void;
}

type Period = 'hoy' | '7d' | '15d' | '30d' | 'todo';

export const IndicadoresView: React.FC<IndicadoresViewProps> = ({
  plan,
  tienda,
  ventas,
  inventario,
  clientes,
  movimientos,
  onGoToFiados,
  onGoToInventario,
  onOpenAiCoach,
}) => {
  const [period, setPeriod] = useState<Period>('15d');
  const isPro = hasPlanAccess(plan, 'pro');
  const isTop = hasPlanAccess(plan, 'top');

  const filteredSales = useMemo(() => {
    const now = Date.now();
    return ventas.filter((v) => {
      if (period === 'todo') return true;
      if (period === 'hoy') return isSameLocalDay(v.createdAt);
      const ts = Date.parse(v.createdAt);
      if (Number.isNaN(ts)) return false;
      const days = period === '7d' ? 7 : period === '15d' ? 15 : 30;
      return now - ts <= days * 24 * 60 * 60 * 1000;
    });
  }, [ventas, period]);

  const invByCode = useMemo(
    () => new Map(inventario.map((i) => [i.codigo, i])),
    [inventario]
  );

  const kpis = useMemo(() => {
    let totalVentas = 0;
    let totalUtilidad = 0;
    let efectivo = 0;
    let transferencia = 0;
    let fiado = 0;

    const productMap = new Map<
      string,
      { nombre: string; unidades: number; ingresos: number; utilidad: number }
    >();

    const catMap = new Map<
      string,
      { categoria: string; ingresos: number; utilidad: number; unidades: number }
    >();

    const slotCounts = [
      { label: 'Mañana (6am–12m)', ventas: 0, tickets: 0 },
      { label: 'Mediodía (12m–3pm)', ventas: 0, tickets: 0 },
      { label: 'Tarde (3pm–7pm)', ventas: 0, tickets: 0 },
      { label: 'Noche (7pm+)', ventas: 0, tickets: 0 },
    ];

    for (const v of filteredSales) {
      totalVentas += v.total;
      totalUtilidad += v.utilidadEstimada || 0;
      if (v.metodoPago === 'efectivo') efectivo += v.total;
      else if (v.metodoPago === 'transferencia') transferencia += v.total;
      else fiado += v.total;

      const d = new Date(v.createdAt);
      if (!Number.isNaN(d.getTime())) {
        const h = d.getHours();
        const slotIdx = h < 12 ? 0 : h < 15 ? 1 : h < 19 ? 2 : 3;
        slotCounts[slotIdx].ventas += v.total;
        slotCounts[slotIdx].tickets += 1;
      }

      for (const it of v.items || []) {
        const key = it.codigo || it.nombre;
        const itemUtil = Math.max(0, (it.precioUnitario - (it.costoUnitario || 0)) * it.cantidad);
        const curr = productMap.get(key) || {
          nombre: it.nombre,
          unidades: 0,
          ingresos: 0,
          utilidad: 0,
        };
        curr.unidades += it.cantidad;
        curr.ingresos += it.subtotal;
        curr.utilidad += itemUtil;
        productMap.set(key, curr);

        const catName = invByCode.get(it.codigo)?.categoria || 'ABARROTES';
        const cCurr = catMap.get(catName) || {
          categoria: catName,
          ingresos: 0,
          utilidad: 0,
          unidades: 0,
        };
        cCurr.ingresos += it.subtotal;
        cCurr.utilidad += itemUtil;
        cCurr.unidades += it.cantidad;
        catMap.set(catName, cCurr);
      }
    }

    const ticketPromedio =
      filteredSales.length > 0 ? Math.round(totalVentas / filteredSales.length) : 0;

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 8);

    const byCategory = Array.from(catMap.values())
      .sort((a, b) => b.utilidad - a.utilidad)
      .slice(0, 6);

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
      byCategory,
      slotCounts,
      carteraTotal,
    };
  }, [filteredSales, clientes, invByCode]);

  // Pro Analytics: Last 7 or 15 days daily trend + Today vs Yesterday comparison
  const chartDaysCount = period === '15d' || period === '30d' || period === 'todo' ? 15 : 7;

  const proTrend = useMemo(() => {
    const days: { label: string; total: number; isToday: boolean }[] = [];
    const now = new Date();
    for (let offset = chartDaysCount - 1; offset >= 0; offset--) {
      const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const dayTotal = ventas
        .filter((v) => isSameLocalDay(v.createdAt, ref))
        .reduce((acc, v) => acc + v.total, 0);
      const label =
        chartDaysCount === 15
          ? offset === 0
            ? 'Hoy'
            : `${ref.getDate()}`
          : offset === 0
          ? 'Hoy'
          : new Intl.DateTimeFormat('es-CO', { weekday: 'short' })
              .format(ref)
              .replace('.', '');
      days.push({
        label: label.charAt(0).toUpperCase() + label.slice(1),
        total: dayTotal,
        isToday: offset === 0,
      });
    }
    const maxDay = Math.max(1, ...days.map((d) => d.total));
    const hoyVal = days[days.length - 1]?.total || 0;
    const ayerVal = days[days.length - 2]?.total || 0;
    const diffPct =
      ayerVal > 0 ? Math.round(((hoyVal - ayerVal) / ayerVal) * 100) : hoyVal > 0 ? 100 : 0;

    // Cartera aging buckets
    let sana = 0;
    let atencion = 0;
    let mora = 0;
    for (const c of clientes) {
      if (c.saldoDeuda <= 0) continue;
      const d = daysSince(c.ultimoFiadoAt || c.updatedAt);
      if (d <= 3) sana += c.saldoDeuda;
      else if (d <= 6) atencion += c.saldoDeuda;
      else mora += c.saldoDeuda;
    }

    // Slow-moving products (have stock > 0 but 0 sales)
    const quietos = inventario
      .filter((i) => i.stock > 0 && (i.ventasTotales || 0) === 0)
      .sort((a, b) => b.stock * b.precioVenta - a.stock * a.precioVenta)
      .slice(0, 5);

    return { days, maxDay, hoyVal, ayerVal, diffPct, sana, atencion, mora, quietos };
  }, [ventas, clientes, inventario, chartDaysCount]);

  const ventasHoy = proTrend.hoyVal;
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

  function sendDailyCloseWhatsapp() {
    const abonosHoy = movimientos
      .filter((m) => m.tipo === 'abono' && isSameLocalDay(m.createdAt))
      .reduce((acc, m) => acc + m.monto, 0);
    const msg = [
      `🧾 *RESUMEN DEL DÍA · ${(tienda.nombreNegocio || 'MI TIENDA').toUpperCase()}*`,
      '',
      `• Ventas hoy: *${formatCOP(ventasHoy)}*`,
      `• Efectivo: ${formatCOP(kpis.efectivo)}`,
      `• Nequi / Transf: ${formatCOP(kpis.transferencia)}`,
      `• Fiado hoy: ${formatCOP(kpis.fiado)}`,
      `• Abonos recibidos hoy: ${formatCOP(abonosHoy)}`,
      `• Ganancia estimada: *${formatCOP(kpis.totalUtilidad)}*`,
      `• Cartera por cobrar total: ${formatCOP(kpis.carteraTotal)}`,
    ].join('\n');
    openWhatsapp(tienda.whatsappTienda, msg);
  }

  function requestUpgrade(targetPlan: 'pro' | 'top') {
    const info = PLANS[targetPlan];
    const msg = `Hola 👋 Quiero activar el *${info.nombre}* en mi tienda *${
      tienda.nombreNegocio || 'APPTIENDO'
    }*. ¿Me ayudas con la activación?`;
    openWhatsapp(ADMIN_WHATSAPP, msg);
  }

  return (
    <div>
      {/* Header + Period Selector */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="panel-title" style={{ fontSize: '1.12rem' }}>
            <BarChart3 size={20} />
            Indicadores de tu Tienda
          </h2>
          <span className={`plan-pill tier-${plan}`}>
            {plan === 'top' && <Crown size={12} />}
            {plan === 'pro' && <Sparkles size={12} />}
            {PLANS[plan].nombre}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {isPro && (
            <button
              type="button"
              className="btn btn-wa btn-sm"
              onClick={sendDailyCloseWhatsapp}
            >
              <MessageCircle size={15} />
              Enviar cierre a mi WhatsApp
            </button>
          )}
          <div className="subtabs">
            {(['hoy', '7d', '15d', '30d', 'todo'] as Period[]).map((p) => (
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
                  : p === '15d'
                  ? '15 días'
                  : p === '30d'
                  ? '30 días'
                  : 'Todo'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top Plan AI Coach Banner */}
      {isTop ? (
        <div className="ai-promo-banner" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ai-avatar">
              <Sparkles size={19} />
            </div>
            <div>
              <strong style={{ fontSize: '0.96rem', display: 'block' }}>
                Coach IA Comercial activo para tu tienda
              </strong>
              <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                Pídele tu radiografía del día, lista de pedido al proveedor, cobros priorizados o promos para WhatsApp.
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAiCoach}>
            <Sparkles size={15} />
            Abrir Coach IA
          </button>
        </div>
      ) : (
        <div className="upgrade-banner" style={{ marginBottom: 16 }}>
          <div>
            <strong>
              {plan === 'basico'
                ? 'Estás en el Plan Básico · Reportes esenciales'
                : 'Estás en el Plan Pro · Reportes avanzados activos'}
            </strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
              {plan === 'basico'
                ? 'Sube al Plan Pro para ver gráficas de 7 días, ganancia por categoría y horarios pico, o al Plan Top para tener Coach IA.'
                : 'Sube al Plan Top + IA para conversar con tu Coach Comercial, armar pedidos automáticos y crear promos por WhatsApp.'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-amber btn-sm"
            onClick={() => requestUpgrade(plan === 'basico' ? 'pro' : 'top')}
          >
            <Crown size={14} />
            {plan === 'basico' ? 'Conocer Plan Pro / Top' : 'Activar Plan Top IA'}
          </button>
        </div>
      )}

      {/* Main KPI Strip (Available in ALL plans: Básico, Pro, Top) */}
      <div className="daily-strip">
        <div className="strip-card">
          <div className="strip-label">
            <span>Ventas del período</span>
            {isPro && period === 'hoy' && (
              <span
                className={`trend-pill ${proTrend.diffPct >= 0 ? 'up' : 'down'}`}
              >
                {proTrend.diffPct >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {proTrend.diffPct >= 0 ? '+' : ''}
                {proTrend.diffPct}% vs ayer
              </span>
            )}
          </div>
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

      {/* Meta Diaria + Payment Mix (Basic + Pro + Top) */}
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

      {/* PRO SECTION: Easy-to-understand Detailed Storekeeper Reports */}
      {isPro ? (
        <>
          <div className="kpi-two-col">
            {/* 7 or 15-Day Daily Trend Chart */}
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <BarChart3 size={18} />
                  Ventas de los Últimos {chartDaysCount} Días
                </h3>
                <span className="plan-pill tier-pro">Reporte Pro</span>
              </div>
              <div className="panel-body">
                <div
                  className={`bar-chart ${chartDaysCount === 15 ? 'cols-15' : ''}`}
                >
                  {proTrend.days.map((d, idx) => {
                    const heightPct = Math.max(6, Math.round((d.total / proTrend.maxDay) * 100));
                    return (
                      <div key={idx} className="bar-col">
                        <span className="bar-value tabular">
                          {d.total > 0 ? `$${Math.round(d.total / 1000)}k` : '$0'}
                        </span>
                        <div className="bar-track">
                          <div
                            className={`bar-fill ${d.isToday ? 'today' : ''}`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className={`bar-label ${d.isToday ? 'today' : ''}`}>
                          {d.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p style={{ margin: '12px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                  Ayer vendiste <strong className="tabular">{formatCOP(proTrend.ayerVal)}</strong> y hoy llevas{' '}
                  <strong className="tabular">{formatCOP(proTrend.hoyVal)}</strong>.
                </p>
              </div>
            </section>

            {/* Profit by Category */}
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Award size={18} />
                  ¿En qué categoría ganas más?
                </h3>
                <span className="plan-pill tier-pro">Reporte Pro</span>
              </div>
              <div className="panel-body">
                {kpis.byCategory.length === 0 ? (
                  <div className="empty-state" style={{ padding: '20px 10px' }}>
                    <p>Registra ventas para ver qué categorías te dejan más utilidad.</p>
                  </div>
                ) : (
                  kpis.byCategory.map((cat) => {
                    const maxCat = Math.max(1, kpis.byCategory[0].ingresos);
                    const pct = Math.round((cat.ingresos / maxCat) * 100);
                    return (
                      <div key={cat.categoria} style={{ marginBottom: 11 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.82rem',
                            marginBottom: 4,
                          }}
                        >
                          <strong>{cat.categoria}</strong>
                          <span className="tabular">
                            Vendido {formatCOP(cat.ingresos)} ·{' '}
                            <strong style={{ color: 'var(--brand-emerald)' }}>
                              Ganas {formatCOP(cat.utilidad)}
                            </strong>
                          </span>
                        </div>
                        <div className="progress-track" style={{ height: 8 }}>
                          <div className="progress-fill emerald" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          <div className="kpi-two-col">
            {/* Peak Hours */}
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Clock size={18} />
                  Horarios de Mayor Movimiento
                </h3>
              </div>
              <div className="panel-body">
                {kpis.slotCounts.map((s) => {
                  const maxSlot = Math.max(1, ...kpis.slotCounts.map((x) => x.ventas));
                  const pct = Math.round((s.ventas / maxSlot) * 100);
                  return (
                    <div key={s.label} style={{ marginBottom: 10 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.82rem',
                          marginBottom: 4,
                        }}
                      >
                        <span>{s.label}</span>
                        <span className="tabular">
                          <strong>{formatCOP(s.ventas)}</strong> ({s.tickets} ventas)
                        </span>
                      </div>
                      <div className="progress-track" style={{ height: 8 }}>
                        <div className="progress-fill sky" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Cartera Aging + Slow Stock */}
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <TrendingUp size={18} />
                  Salud de Cartera y Productos Quietos
                </h3>
              </div>
              <div className="panel-body">
                <div className="aging-grid">
                  <div className="aging-box ok">
                    <span>Al día (0–3 d)</span>
                    <strong className="tabular">{formatCOP(proTrend.sana)}</strong>
                  </div>
                  <div className="aging-box warn">
                    <span>Atención (4–6 d)</span>
                    <strong className="tabular">{formatCOP(proTrend.atencion)}</strong>
                  </div>
                  <div className="aging-box late">
                    <span>En mora (+7 d)</span>
                    <strong className="tabular">{formatCOP(proTrend.mora)}</strong>
                  </div>
                </div>

                <div className="section-sublabel" style={{ marginTop: 14 }}>
                  <span>Productos con stock pero sin ventas aún</span>
                </div>
                {proTrend.quietos.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    ¡Súper! Todo tu inventario activo tiene movimiento.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {proTrend.quietos.map((i) => (
                      <div key={i.id} className="history-item">
                        <span>{i.nombre}</span>
                        <span className="tabular" style={{ fontWeight: 700, color: 'var(--ink-secondary)' }}>
                          {i.stock} uds ({formatCOP(i.stock * i.precioVenta)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      ) : (
        <section className="panel locked-pro-card" style={{ marginTop: 16 }}>
          <div className="panel-body" style={{ textAlign: 'center', padding: '28px 20px' }}>
            <div className="lock-icon-circle">
              <Lock size={22} />
            </div>
            <h3 style={{ margin: '10px 0 6px', fontSize: '1.05rem' }}>
              Reportes Detallados para Tenderos (Plan Pro)
            </h3>
            <p style={{ margin: '0 auto 14px', maxWidth: 520, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
              Desbloquea la gráfica diaria de 7 días, comparativo contra ayer, ganancias por categoría,
              horarios pico de tu tienda, salud de cartera por antigüedad y cierre de caja en 1 toque por WhatsApp.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => requestUpgrade('pro')}
            >
              <Sparkles size={15} />
              Solicitar Plan Pro
            </button>
          </div>
        </section>
      )}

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
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.86rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {p.nombre}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        {p.unidades} unidades vendidas
                        {isPro ? ` · Utilidad ${formatCOP(p.utilidad)}` : ''}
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
                        {v.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(', ')}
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
