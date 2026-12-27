import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Clock,
  Crown,
  Download,
  FileText,
  Lock,
  MessageCircle,
  Send,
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
import {
  downloadSalesDashboardPdf,
  shareSalesDashboardPdf,
  type ReportPeriodKey,
  type SalesDashboardPdfPayload,
} from '../utils/reportPdf';
import {
  CategorySalesChart,
  PeakHoursChart,
  PaymentDonutChart,
  SalesComboChart,
  TopProjectionCard,
  type DailyPoint,
} from './ProCharts';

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

const PERIOD_META: Record<ReportPeriodKey, { short: string; full: string }> = {
  hoy: { short: 'Día', full: 'Hoy (Día)' },
  '7d': { short: 'Semana', full: 'Última Semana (7 días)' },
  '15d': { short: '15 días', full: 'Últimos 15 días' },
  '30d': { short: 'Mes', full: 'Último Mes (30 días)' },
  todo: { short: 'Todo', full: 'Histórico Completo' },
};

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
  const [period, setPeriod] = useState<ReportPeriodKey>('7d');
  const [exportingPdf, setExportingPdf] = useState<'download' | 'share' | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string>('');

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
    let unidadesVendidas = 0;
    let efectivo = 0;
    let transferencia = 0;
    let fiado = 0;

    const productMap = new Map<
      string,
      { nombre: string; unidades: number; ingresos: number }
    >();

    const catMap = new Map<
      string,
      { categoria: string; ingresos: number; unidades: number }
    >();

    const slotCounts = [
      { label: 'Mañana (6am–12m)', ventas: 0, tickets: 0 },
      { label: 'Mediodía (12m–3pm)', ventas: 0, tickets: 0 },
      { label: 'Tarde (3pm–7pm)', ventas: 0, tickets: 0 },
      { label: 'Noche (7pm+)', ventas: 0, tickets: 0 },
    ];

    for (const v of filteredSales) {
      totalVentas += v.total;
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
        unidadesVendidas += it.cantidad;
        const key = it.codigo || it.nombre;
        const curr = productMap.get(key) || {
          nombre: it.nombre,
          unidades: 0,
          ingresos: 0,
        };
        curr.unidades += it.cantidad;
        curr.ingresos += it.subtotal;
        productMap.set(key, curr);

        const catName = invByCode.get(it.codigo)?.categoria || 'ABARROTES';
        const cCurr = catMap.get(catName) || {
          categoria: catName,
          ingresos: 0,
          unidades: 0,
        };
        cCurr.ingresos += it.subtotal;
        cCurr.unidades += it.cantidad;
        catMap.set(catName, cCurr);
      }
    }

    const recaudoInmediato = efectivo + transferencia;
    const ticketPromedio =
      filteredSales.length > 0 ? Math.round(totalVentas / filteredSales.length) : 0;

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 8);

    const byCategory = Array.from(catMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 6);

    const carteraTotal = clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);
    const clientesConFiado = clientes.filter((c) => c.saldoDeuda > 0).length;

    return {
      totalVentas,
      unidadesVendidas,
      recaudoInmediato,
      efectivo,
      transferencia,
      fiado,
      ticketPromedio,
      numVentas: filteredSales.length,
      topProducts,
      byCategory,
      slotCounts,
      carteraTotal,
      clientesConFiado,
    };
  }, [filteredSales, clientes, invByCode]);

  // Chart daily trend adapts to active filter (7 days for Día/Semana, 15 days for 15d/Mes/Todo)
  const chartDaysCount = period === '15d' || period === '30d' || period === 'todo' ? 15 : 7;

  const proTrend = useMemo(() => {
    const days: DailyPoint[] = [];
    const now = new Date();
    for (let offset = chartDaysCount - 1; offset >= 0; offset--) {
      const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const daySales = ventas.filter((v) => isSameLocalDay(v.createdAt, ref));
      const dayTotal = daySales.reduce((acc, v) => acc + v.total, 0);
      const dayRecaudo = daySales
        .filter((v) => v.metodoPago !== 'fiado')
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
      const fullDate = new Intl.DateTimeFormat('es-CO', {
        day: 'numeric',
        month: 'short',
      }).format(ref);
      days.push({
        label: label.charAt(0).toUpperCase() + label.slice(1),
        fullDate,
        total: dayTotal,
        recaudo: dayRecaudo,
        tickets: daySales.length,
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
  const pctRecaudo =
    kpis.totalVentas > 0 ? Math.round((kpis.recaudoInmediato / kpis.totalVentas) * 100) : 0;

  function buildPdfPayload(): SalesDashboardPdfPayload {
    return {
      period,
      periodLabel: PERIOD_META[period].full,
      tienda,
      totalVentas: kpis.totalVentas,
      numVentas: kpis.numVentas,
      unidadesVendidas: kpis.unidadesVendidas,
      recaudoInmediato: kpis.recaudoInmediato,
      ticketPromedio: kpis.ticketPromedio,
      efectivo: kpis.efectivo,
      transferencia: kpis.transferencia,
      fiado: kpis.fiado,
      carteraTotal: kpis.carteraTotal,
      clientesConFiado: kpis.clientesConFiado,
      carteraAging: {
        sana: proTrend.sana,
        atencion: proTrend.atencion,
        mora: proTrend.mora,
      },
      dailyPoints: proTrend.days,
      byCategory: kpis.byCategory,
      topProducts: kpis.topProducts,
      slotCounts: kpis.slotCounts,
      recentSales: filteredSales,
    };
  }

  async function handleDownloadPdf() {
    setExportingPdf('download');
    setPdfNotice('');
    try {
      const filename = await downloadSalesDashboardPdf(buildPdfPayload());
      setPdfNotice(`✅ Reporte PDF descargado: ${filename}`);
    } catch {
      setPdfNotice('No se pudo generar el PDF. Intenta nuevamente.');
    } finally {
      setExportingPdf(null);
    }
  }

  async function handleSharePdf() {
    setExportingPdf('share');
    setPdfNotice('');
    try {
      const mode = await shareSalesDashboardPdf(buildPdfPayload());
      setPdfNotice(
        mode === 'shared_native'
          ? `✅ Reporte PDF (${PERIOD_META[period].short}) listo para compartir.`
          : `✅ PDF (${PERIOD_META[period].short}) descargado y resumen abierto en WhatsApp para que lo adjuntes.`
      );
    } catch {
      setPdfNotice('No se pudo preparar el envío del PDF. Intenta descargar primero.');
    } finally {
      setExportingPdf(null);
    }
  }

  function sendDailyCloseWhatsapp() {
    const abonosHoy = movimientos
      .filter((m) => m.tipo === 'abono' && isSameLocalDay(m.createdAt))
      .reduce((acc, m) => acc + m.monto, 0);
    const msg = [
      `🧾 *RESUMEN (${PERIOD_META[period].full.toUpperCase()}) · ${(
        tienda.nombreNegocio || 'MI TIENDA'
      ).toUpperCase()}*`,
      '',
      `• Ventas del período: *${formatCOP(kpis.totalVentas)}* (${kpis.numVentas} tickets)`,
      `• Efectivo: ${formatCOP(kpis.efectivo)}`,
      `• Nequi / Transf: ${formatCOP(kpis.transferencia)}`,
      `• Fiado en período: ${formatCOP(kpis.fiado)}`,
      `• Abonos recibidos hoy: ${formatCOP(abonosHoy)}`,
      `• Cartera total por cobrar: *${formatCOP(kpis.carteraTotal)}*`,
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
      {/* Header + Period Filter (Día / Semana / 15 días / Mes / Todo) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="panel-title" style={{ fontSize: '1.12rem' }}>
            <BarChart3 size={20} />
            Reportes de tu Tienda
          </h2>
          <span className={`plan-pill tier-${plan}`}>
            {plan === 'top' && <Crown size={12} />}
            {plan === 'pro' && <Sparkles size={12} />}
            {PLANS[plan].nombre}
          </span>
        </div>

        <div className="subtabs" role="tablist" aria-label="Filtrar ventas por período">
          {(['hoy', '7d', '15d', '30d', 'todo'] as ReportPeriodKey[]).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              className={`subtab ${period === p ? 'active' : ''}`}
              onClick={() => {
                setPeriod(p);
                setPdfNotice('');
              }}
            >
              {PERIOD_META[p].short}
            </button>
          ))}
        </div>
      </div>

      {/* PDF Dashboard Report Export & Send Bar */}
      <div className="pdf-report-bar">
        <div className="pdf-report-info">
          <div className="pdf-icon-box">
            <FileText size={19} />
          </div>
          <div>
            <strong>Reporte Dashboard en PDF · {PERIOD_META[period].full}</strong>
            <span>
              Incluye resumen de ventas, gráfica diaria, medios de pago, categorías y últimas 10 ventas.
            </span>
          </div>
        </div>
        <div className="pdf-report-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSharePdf}
            disabled={exportingPdf !== null}
          >
            <Send size={14} />
            {exportingPdf === 'share'
              ? 'Generando PDF...'
              : `Enviar PDF (${PERIOD_META[period].short})`}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleDownloadPdf}
            disabled={exportingPdf !== null}
          >
            <Download size={14} />
            {exportingPdf === 'download' ? 'Descargando...' : 'Descargar PDF'}
          </button>
          {isPro && (
            <button
              type="button"
              className="btn btn-wa btn-sm"
              onClick={sendDailyCloseWhatsapp}
            >
              <MessageCircle size={14} />
              Texto WhatsApp
            </button>
          )}
        </div>
      </div>

      {pdfNotice && (
        <div className="pdf-notice-banner" role="status">
          {pdfNotice}
        </div>
      )}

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
                : 'Estás en el Plan Pro · Reportes visuales activos'}
            </strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
              {plan === 'basico'
                ? 'Sube al Plan Pro para ver gráficas de ventas diarias, participación por categoría y horarios pico, o al Plan Top para tener Coach IA.'
                : 'Sube al Plan Top + IA para proyección mensual de ventas, Coach Comercial 24/7, pedidos automáticos y promos por WhatsApp.'}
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

      {/* Main KPI Strip (Zero Margin/Cost — 100% Real Sales & Cash) */}
      <div className="daily-strip">
        <div className="strip-card">
          <div className="strip-label">
            <span>Ventas · {PERIOD_META[period].short}</span>
            {isPro && period === 'hoy' && (
              <span className={`trend-pill ${proTrend.diffPct >= 0 ? 'up' : 'down'}`}>
                {proTrend.diffPct >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {proTrend.diffPct >= 0 ? '+' : ''}
                {proTrend.diffPct}% vs ayer
              </span>
            )}
          </div>
          <div className="strip-value emerald tabular">{formatCOP(kpis.totalVentas)}</div>
          <div className="strip-sub">
            {kpis.numVentas} ventas · {kpis.unidadesVendidas} unidades
          </div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Recaudo inmediato</div>
          <div className="strip-value tabular">{formatCOP(kpis.recaudoInmediato)}</div>
          <div className="strip-sub">
            {pctRecaudo}% en Efectivo + Nequi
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
          <div className="strip-sub">{kpis.clientesConFiado} clientes con fiado</div>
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
            {isPro && <span className="plan-pill tier-pro">Visual Pro</span>}
          </div>
          <div className="panel-body">
            {isPro ? (
              <PaymentDonutChart
                efectivo={kpis.efectivo}
                transferencia={kpis.transferencia}
                fiado={kpis.fiado}
              />
            ) : (
              <>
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
              </>
            )}
          </div>
        </section>
      </div>

      {/* TOP PLAN EXCLUSIVE: 30-Day Executive Sales Projection */}
      {isTop && (
        <TopProjectionCard
          days={proTrend.days}
          metaDiaria={tienda.metaDiaria}
          totalVentasPeriodo={kpis.totalVentas}
          totalFiadoPeriodo={kpis.fiado}
          ticketPromedio={kpis.ticketPromedio}
          onOpenAiCoach={onOpenAiCoach}
        />
      )}

      {/* PRO & TOP SECTION: High-Impact Visual Storekeeper Analytics */}
      {isPro ? (
        <>
          <section className="panel" style={{ marginTop: 16 }}>
            <div className="panel-header">
              <h3 className="panel-title">
                <BarChart3 size={18} />
                Evolución de Ventas y Recaudo ({chartDaysCount} días)
              </h3>
              <span className={`plan-pill ${isTop ? 'tier-top' : 'tier-pro'}`}>
                {isTop ? 'Reporte Top' : 'Reporte Pro'}
              </span>
            </div>
            <div className="panel-body">
              <SalesComboChart days={proTrend.days} metaDiaria={tienda.metaDiaria} />
              <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                Ayer vendiste <strong className="tabular">{formatCOP(proTrend.ayerVal)}</strong> y hoy llevas{' '}
                <strong className="tabular">{formatCOP(proTrend.hoyVal)}</strong>.
              </p>
            </div>
          </section>

          <div className="kpi-two-col">
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Award size={18} />
                  ¿Qué categorías venden más?
                </h3>
                <span className="plan-pill tier-pro">Participación %</span>
              </div>
              <div className="panel-body">
                <CategorySalesChart categories={kpis.byCategory} />
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Clock size={18} />
                  Horarios de Mayor Movimiento
                </h3>
              </div>
              <div className="panel-body">
                <PeakHoursChart slots={kpis.slotCounts} />
              </div>
            </section>
          </div>

          <section className="panel" style={{ marginTop: 16 }}>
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
        </>
      ) : (
        <section className="panel locked-pro-card" style={{ marginTop: 16 }}>
          <div className="panel-body" style={{ textAlign: 'center', padding: '28px 20px' }}>
            <div className="lock-icon-circle">
              <Lock size={22} />
            </div>
            <h3 style={{ margin: '10px 0 6px', fontSize: '1.05rem' }}>
              Reportes Visuales Detallados (Plan Pro)
            </h3>
            <p style={{ margin: '0 auto 14px', maxWidth: 520, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
              Desbloquea la gráfica diaria de ventas y recaudo, comparativo contra ayer, ranking de ventas por categoría,
              horarios pico de tu tienda, salud de cartera por antigüedad y cierre por WhatsApp en 1 toque.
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

      {/* Recent Sales Log (Strictly Last 10) */}
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-header">
          <h3 className="panel-title">Últimas 10 Ventas</h3>
          {filteredSales.length > 10 && (
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
              Mostrando 10 de {filteredSales.length} en el período
            </span>
          )}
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
                  {filteredSales.slice(0, 10).map((v) => (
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
