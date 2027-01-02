import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Calendar,
  Clock,
  Crown,
  Download,
  FileText,
  Lock,
  MessageCircle,
  Send,
  Shirt,
  ShoppingCart,
  Sparkles,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  BusinessVertical,
  CierreCaja,
  Cliente,
  MetodoPago,
  MovimientoCartera,
  PlanTier,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { ADMIN_WHATSAPP, hasPlanAccess, PLANS } from '../config/plans';
import { getVerticalMeta } from '../config/verticals';
import {
  daysSince,
  formatCOP,
  formatShortDateTime,
  isSameLocalDay,
  normalizeWhatsappCO,
} from '../utils/format';
import { buildSaleReceiptMessage, openWhatsapp } from '../utils/whatsapp';
import {
  downloadSalesDashboardPdf,
  shareSalesDashboardPdf,
  type ReportPeriodKey,
  type SalesDashboardPdfPayload,
} from '../utils/reportPdf';
import {
  deliverTicketPdfAndWhatsapp,
  generateSaleTicketPdfBlob,
  triggerTicketPdfDownload,
} from '../utils/ticketPdf';
import { AuditoriaPanel } from './AuditoriaPanel';
import { DataCaptureAnalyticsPanel } from './DataCaptureAnalyticsPanel';
import {
  DeleteTransactionsModal,
  type DeleteTransactionsRequest,
} from './DeleteTransactionsModal';
import { ReportsMacroHub, type ReportSectionId } from './ReportsMacroHub';
import {
  BrandSalesChart,
  CategorySalesChart,
  InventoryVelocityChart,
  PeakHoursChart,
  PaymentDonutChart,
  PeriodComparisonStrip,
  SalesComboChart,
  ServiceChannelChart,
  TopOpportunityAndAdvisor,
  TopProjectionCard,
  type ComparisonMetric,
  type DailyPoint,
  type ServiceChannelStat,
  type VelocityItem,
} from './ProCharts';

interface IndicadoresViewProps {
  vertical?: BusinessVertical;
  plan: PlanTier;
  tienda: TiendaConfig;
  ventas: Venta[];
  inventario: ProductoInventario[];
  clientes: Cliente[];
  movimientos: MovimientoCartera[];
  cierres: CierreCaja[];
  onGoToFiados: () => void;
  onGoToInventario: () => void;
  onOpenAiCoach: () => void;
  onOpenCierreModal: () => void;
  onDeleteTransactions?: (req: DeleteTransactionsRequest) => Promise<boolean>;
}

const FIXED_PERIOD_META: Record<
  Exclude<ReportPeriodKey, 'custom'>,
  { short: string; full: string; days: number }
> = {
  hoy: { short: 'Día', full: 'Hoy (Día)', days: 1 },
  '7d': { short: 'Semana', full: 'Última Semana (7 días)', days: 7 },
  '15d': { short: '15 días', full: 'Últimos 15 días', days: 15 },
  '30d': { short: 'Mes', full: 'Último Mes (30 días)', days: 30 },
  todo: { short: 'Todo', full: 'Histórico Completo', days: 30 },
};

function toLocalDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalStartOfDay(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function parseLocalEndOfDay(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
}

function formatShortDayMonth(d: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

function sumSalesInWindow(
  ventas: Venta[],
  startMs: number,
  endMs: number
): { total: number; tickets: number } {
  let total = 0;
  let tickets = 0;
  for (const v of ventas) {
    const ts = Date.parse(v.createdAt);
    if (Number.isNaN(ts)) continue;
    if (ts >= startMs && ts <= endMs) {
      total += v.total;
      tickets += 1;
    }
  }
  return { total, tickets };
}

export const IndicadoresView: React.FC<IndicadoresViewProps> = ({
  vertical = 'tienda',
  plan,
  tienda,
  ventas,
  inventario,
  clientes,
  movimientos,
  cierres,
  onGoToFiados,
  onGoToInventario,
  onOpenAiCoach,
  onOpenCierreModal,
  onDeleteTransactions,
}) => {
  const vMeta = getVerticalMeta(vertical);
  const [activeSection, setActiveSection] = useState<ReportSectionId>('hub');
  const [period, setPeriod] = useState<ReportPeriodKey>('7d');
  const [recentMethodFilter, setRecentMethodFilter] = useState<'todos' | MetodoPago>('todos');
  const [deleteModalState, setDeleteModalState] = useState<{
    open: boolean;
    initialSaleId: string | null;
  }>({ open: false, initialSaleId: null });

  // Custom date range defaults: last 7 days through today
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toLocalDateInputValue(d);
  });
  const [dateTo, setDateTo] = useState<string>(() => toLocalDateInputValue(new Date()));

  const [exportingPdf, setExportingPdf] = useState<'download' | 'share' | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string>('');

  const isPro = hasPlanAccess(plan, 'pro');
  const isTop = hasPlanAccess(plan, 'top');

  // Resolved custom range boundaries (auto-swaps if user picks From > To)
  const customRange = useMemo(() => {
    const rawFrom = dateFrom || toLocalDateInputValue(new Date());
    const rawTo = dateTo || rawFrom;
    const fromStr = rawFrom <= rawTo ? rawFrom : rawTo;
    const toStr = rawFrom <= rawTo ? rawTo : rawFrom;
    const start = parseLocalStartOfDay(fromStr);
    const end = parseLocalEndOfDay(toStr);
    const days = Math.max(
      1,
      Math.round((end.getTime() - start.getTime() + 1000) / (24 * 60 * 60 * 1000))
    );
    const label =
      fromStr === toStr
        ? formatShortDayMonth(start)
        : `${formatShortDayMonth(start)} – ${formatShortDayMonth(end)}`;
    return { fromStr, toStr, start, end, days, label };
  }, [dateFrom, dateTo]);

  const activePeriodLabel =
    period === 'custom'
      ? customRange.label
      : FIXED_PERIOD_META[period].full;

  const activePeriodShort =
    period === 'custom'
      ? customRange.label
      : FIXED_PERIOD_META[period].short;

  const activePeriodDays =
    period === 'custom'
      ? customRange.days
      : FIXED_PERIOD_META[period].days;

  const filteredSales = useMemo(() => {
    const now = new Date();
    const todayEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    ).getTime();

    return ventas.filter((v) => {
      if (period === 'todo') return true;
      if (period === 'hoy') return isSameLocalDay(v.createdAt);
      const ts = Date.parse(v.createdAt);
      if (Number.isNaN(ts)) return false;
      if (period === 'custom') {
        return ts >= customRange.start.getTime() && ts <= customRange.end.getTime();
      }
      const days = period === '7d' ? 7 : period === '15d' ? 15 : 30;
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - (days - 1),
        0,
        0,
        0,
        0
      ).getTime();
      return ts >= start && ts <= todayEnd;
    });
  }, [ventas, period, customRange]);

  const invByCode = useMemo(
    () => new Map(inventario.map((i) => [i.codigo, i])),
    [inventario]
  );

  const isFood = vMeta.usesKitchenIngredients;
  const isModa = vertical === 'moda';
  const hasCredit = vMeta.creditMode !== 'none';
  const isSepare = vMeta.creditMode === 'separe';

  const kpis = useMemo(() => {
    let totalVentas = 0;
    let unidadesVendidas = 0;
    let efectivo = 0;
    let transferencia = 0;
    let fiado = 0;

    const productMap = new Map<
      string,
      { codigo: string; nombre: string; unidades: number; ingresos: number }
    >();

    const catMap = new Map<
      string,
      { categoria: string; ingresos: number; unidades: number }
    >();

    const brandMap = new Map<
      string,
      { marca: string; ingresos: number; unidades: number }
    >();

    const channelMap = new Map<string, ServiceChannelStat>();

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

      if (isFood) {
        const noteLower = (v.nota || '').toLowerCase();
        const canal = noteLower.includes('domicilio')
          ? 'Domicilio'
          : noteLower.includes('llevar')
          ? 'Para llevar'
          : noteLower.includes('mesa') || noteLower.includes('local') || noteLower.includes('barra')
          ? vertical === 'restaurante'
            ? 'En Mesa / Salón'
            : 'En Local'
          : 'Mostrador / Caja';
        const ch = channelMap.get(canal) || { canal, ingresos: 0, pedidos: 0 };
        ch.ingresos += v.total;
        ch.pedidos += 1;
        channelMap.set(canal, ch);
      }

      for (const it of v.items || []) {
        unidadesVendidas += it.cantidad;
        const key = it.codigo || it.nombre;
        const invMatch = invByCode.get(it.codigo);

        const curr = productMap.get(key) || {
          codigo: it.codigo,
          nombre: it.nombre,
          unidades: 0,
          ingresos: 0,
        };
        curr.unidades += it.cantidad;
        curr.ingresos += it.subtotal;
        productMap.set(key, curr);

        const defaultCat = isFood
          ? 'CARTA'
          : isModa
          ? 'PRENDAS'
          : 'ABARROTES';
        const catName = invMatch?.categoria || defaultCat;
        const cCurr = catMap.get(catName) || {
          categoria: catName,
          ingresos: 0,
          unidades: 0,
        };
        cCurr.ingresos += it.subtotal;
        cCurr.unidades += it.cantidad;
        catMap.set(catName, cCurr);

        const brandName = (it.marca || invMatch?.marca || 'Otras marcas').trim() || 'Otras marcas';
        const bCurr = brandMap.get(brandName) || {
          marca: brandName,
          ingresos: 0,
          unidades: 0,
        };
        bCurr.ingresos += it.subtotal;
        bCurr.unidades += it.cantidad;
        brandMap.set(brandName, bCurr);
      }
    }

    // Reconcile Plan Separe / Fiado abonos received within the same selected period
    const nowRef = new Date();
    const todayEndMs = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate(),
      23,
      59,
      59,
      999
    ).getTime();
    const periodDaysNum = period === '7d' ? 7 : period === '15d' ? 15 : 30;
    const rollingStartMs = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate() - (periodDaysNum - 1),
      0,
      0,
      0,
      0
    ).getTime();

    let abonosEfectivoPeriodo = 0;
    let abonosTransfPeriodo = 0;
    if (hasCredit) {
      for (const m of movimientos) {
        if (m.tipo !== 'abono') continue;
        let inPeriod = false;
        if (period === 'todo') {
          inPeriod = true;
        } else if (period === 'hoy') {
          inPeriod = isSameLocalDay(m.createdAt);
        } else {
          const ts = Date.parse(m.createdAt);
          if (!Number.isNaN(ts)) {
            if (period === 'custom') {
              inPeriod =
                ts >= customRange.start.getTime() && ts <= customRange.end.getTime();
            } else {
              inPeriod = ts >= rollingStartMs && ts <= todayEndMs;
            }
          }
        }
        if (!inPeriod) continue;
        if (m.metodo === 'transferencia') abonosTransfPeriodo += m.monto;
        else abonosEfectivoPeriodo += m.monto;
      }
    }

    const abonosPeriodo = abonosEfectivoPeriodo + abonosTransfPeriodo;
    const fiadoBruto = fiado;
    // Apply period deposits/payments (up to fiadoBruto) into Cash/Nequi so donut & KPIs reconcile 100%
    const appliedToPeriodCredit = Math.min(fiadoBruto, abonosPeriodo);
    const appliedEfec =
      abonosPeriodo > 0
        ? Math.round((appliedToPeriodCredit * abonosEfectivoPeriodo) / abonosPeriodo)
        : 0;
    const appliedTransf = appliedToPeriodCredit - appliedEfec;

    const efectivoReconciliado = efectivo + appliedEfec;
    const transfReconciliada = transferencia + appliedTransf;
    const fiadoPendientePeriodo = Math.max(0, fiadoBruto - appliedToPeriodCredit);

    const recaudoInmediato = efectivoReconciliado + transfReconciliada;
    const ticketPromedio =
      filteredSales.length > 0 ? Math.round(totalVentas / filteredSales.length) : 0;

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 8);

    const byCategory = Array.from(catMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 6);

    const byBrand = Array.from(brandMap.values())
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 6);

    const serviceChannels = Array.from(channelMap.values()).sort(
      (a, b) => b.ingresos - a.ingresos
    );

    const peakSlot = slotCounts.reduce(
      (best, s) => (s.ventas > best.ventas ? s : best),
      slotCounts[0]
    );

    const carteraTotal = hasCredit
      ? clientes.reduce((acc, c) => acc + c.saldoDeuda, 0)
      : 0;
    const clientesConFiado = hasCredit
      ? clientes.filter((c) => c.saldoDeuda > 0).length
      : 0;

    // Velocity analysis strictly over sellable items (excludes raw kitchen 'insumo')
    const periodDays = Math.max(1, activePeriodDays);
    const sellableInv = inventario.filter((inv) => inv.tipoItem !== 'insumo');
    const velocityAll: VelocityItem[] = sellableInv.map((inv) => {
      const pStat = productMap.get(inv.codigo);
      const vendidosPeriodo = pStat?.unidades ?? 0;
      const ingresosPeriodo = pStat?.ingresos ?? 0;
      const dailyRate = vendidosPeriodo > 0 ? vendidosPeriodo / periodDays : 0;
      const diasCobertura =
        dailyRate > 0 ? Math.round(inv.stock / dailyRate) : inv.stock > 0 ? 99 : 0;
      return {
        id: inv.id,
        nombre: inv.nombre,
        marca: inv.marca,
        talla: inv.talla,
        proveedor: inv.proveedor,
        precioVenta: inv.precioVenta,
        stock: inv.stock,
        stockMinimo: inv.stockMinimo,
        vendidosPeriodo,
        ingresosPeriodo,
        valorEnEstante: inv.stock * inv.precioVenta,
        diasCobertura,
      };
    });

    const highSalesLowStock = velocityAll
      .filter(
        (v) =>
          v.vendidosPeriodo > 0 &&
          (v.stock <= Math.max(v.stockMinimo * 2, isModa ? 3 : 6) || v.diasCobertura <= 6)
      )
      .sort(
        (a, b) =>
          b.vendidosPeriodo / (b.stock + 1) - a.vendidosPeriodo / (a.stock + 1) ||
          b.ingresosPeriodo - a.ingresosPeriodo
      )
      .slice(0, 5);

    const urgentIds = new Set(highSalesLowStock.map((i) => i.id));

    const highStockLowSales = velocityAll
      .filter(
        (v) =>
          !urgentIds.has(v.id) &&
          v.stock >= Math.max(v.stockMinimo + (isModa ? 1 : 3), isModa ? 3 : 6) &&
          v.vendidosPeriodo <= 2
      )
      .sort(
        (a, b) =>
          a.vendidosPeriodo - b.vendidosPeriodo || b.valorEnEstante - a.valorEnEstante
      )
      .slice(0, 5);

    // For food verticals: menu dishes with fewest orders in the period (to boost in combos/promos)
    const slowDishes = isFood
      ? [...velocityAll]
          .sort((a, b) => a.vendidosPeriodo - b.vendidosPeriodo || a.ingresosPeriodo - b.ingresosPeriodo)
          .slice(0, 5)
      : [];

    const salesAtRisk = highSalesLowStock.reduce((acc, item) => {
      const dailyRev = item.ingresosPeriodo / periodDays;
      return acc + Math.round(dailyRev * 7);
    }, 0);

    const slowStockValue = highStockLowSales.reduce(
      (acc, item) => acc + item.valorEnEstante,
      0
    );

    return {
      totalVentas,
      unidadesVendidas,
      recaudoInmediato,
      efectivo: efectivoReconciliado,
      transferencia: transfReconciliada,
      fiado: fiadoPendientePeriodo,
      fiadoBruto,
      abonosPeriodo,
      ticketPromedio,
      numVentas: filteredSales.length,
      topProducts,
      byCategory,
      byBrand,
      serviceChannels,
      peakSlot,
      slotCounts,
      carteraTotal,
      clientesConFiado,
      highSalesLowStock,
      highStockLowSales,
      slowDishes,
      salesAtRisk,
      slowStockValue,
    };
  }, [filteredSales, movimientos, period, customRange, clientes, inventario, invByCode, activePeriodDays, isFood, isModa, hasCredit, vertical]);

  // Real Comparative Analytics: Hoy vs Ayer, Esta Semana vs Semana Pasada, Últimos 30d vs Mes Pasado (+ Custom Range)
  const comparisons = useMemo(() => {
    const now = new Date();
    const startOfDay = (daysAgo: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 0, 0, 0, 0).getTime();
    const endOfDay = (daysAgo: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 23, 59, 59, 999).getTime();

    const hoyStats = sumSalesInWindow(ventas, startOfDay(0), endOfDay(0));
    const ayerStats = sumSalesInWindow(ventas, startOfDay(1), endOfDay(1));

    const thisWeek = sumSalesInWindow(ventas, startOfDay(6), endOfDay(0));
    const prevWeek = sumSalesInWindow(ventas, startOfDay(13), endOfDay(7));

    const thisMonth = sumSalesInWindow(ventas, startOfDay(29), endOfDay(0));
    const prevMonth = sumSalesInWindow(ventas, startOfDay(59), endOfDay(30));

    const list: ComparisonMetric[] = [
      {
        id: 'day',
        title: 'Hoy vs. Ayer',
        currentLabel: 'Hoy',
        previousLabel: 'Ayer',
        currentValue: hoyStats.total,
        previousValue: ayerStats.total,
        currentTickets: hoyStats.tickets,
        previousTickets: ayerStats.tickets,
        isHighlighted: period === 'hoy',
      },
      {
        id: 'week',
        title: 'Esta Semana vs. Pasada',
        currentLabel: 'Últimos 7 días',
        previousLabel: '7 días anteriores',
        currentValue: thisWeek.total,
        previousValue: prevWeek.total,
        currentTickets: thisWeek.tickets,
        previousTickets: prevWeek.tickets,
        isHighlighted: period === '7d' || period === '15d',
      },
      {
        id: 'month',
        title: 'Este Mes vs. Mes Pasado',
        currentLabel: 'Últimos 30 días',
        previousLabel: '30 días anteriores',
        currentValue: thisMonth.total,
        previousValue: prevMonth.total,
        currentTickets: thisMonth.tickets,
        previousTickets: prevMonth.tickets,
        isHighlighted: period === '30d',
      },
    ];

    // If user chose a custom date range, compare that exact window against the immediately preceding window of the same length!
    let customTrend: { pct: number; label: string; hasPrev: boolean } | null = null;
    if (period === 'custom') {
      const spanMs = customRange.end.getTime() - customRange.start.getTime() + 1;
      const prevEnd = customRange.start.getTime() - 1;
      const prevStart = prevEnd - spanMs + 1;
      const currStats = sumSalesInWindow(
        ventas,
        customRange.start.getTime(),
        customRange.end.getTime()
      );
      const prevStats = sumSalesInWindow(ventas, prevStart, prevEnd);
      const pct =
        prevStats.total > 0
          ? Math.round(((currStats.total - prevStats.total) / prevStats.total) * 100)
          : currStats.total > 0
          ? 100
          : 0;
      customTrend = {
        pct,
        label: `vs ${customRange.days}d ant.`,
        hasPrev: prevStats.total > 0,
      };
      list.unshift({
        id: 'custom',
        title: 'Tu Rango vs. Anterior',
        currentLabel: customRange.label,
        previousLabel: `${customRange.days}d anteriores`,
        currentValue: currStats.total,
        previousValue: prevStats.total,
        currentTickets: currStats.tickets,
        previousTickets: prevStats.tickets,
        isHighlighted: true,
      });
    }

    // Active KPI pill matching current selected filter
    const calcPct = (curr: number, prev: number) =>
      prev > 0 ? Math.round(((curr - prev) / prev) * 100) : curr > 0 ? 100 : 0;

    const activeTrend =
      period === 'custom' && customTrend
        ? customTrend
        : period === 'hoy'
        ? { pct: calcPct(hoyStats.total, ayerStats.total), label: 'vs ayer', hasPrev: ayerStats.total > 0 }
        : period === '7d' || period === '15d'
        ? { pct: calcPct(thisWeek.total, prevWeek.total), label: 'vs sem. pasada', hasPrev: prevWeek.total > 0 }
        : period === '30d'
        ? { pct: calcPct(thisMonth.total, prevMonth.total), label: 'vs mes pasado', hasPrev: prevMonth.total > 0 }
        : null;

    return { list: list.slice(0, 3), activeTrend, hoyTotal: hoyStats.total, ayerTotal: ayerStats.total };
  }, [ventas, period, customRange]);

  // Daily bars adapt to active period OR custom date range (capped to max 15 visual bars)
  const proTrend = useMemo(() => {
    const days: DailyPoint[] = [];
    const now = new Date();

    if (period === 'custom') {
      const span = Math.min(15, customRange.days);
      const endRef = new Date(
        customRange.end.getFullYear(),
        customRange.end.getMonth(),
        customRange.end.getDate()
      );
      for (let offset = span - 1; offset >= 0; offset--) {
        const ref = new Date(endRef.getFullYear(), endRef.getMonth(), endRef.getDate() - offset);
        const daySales = ventas.filter((v) => isSameLocalDay(v.createdAt, ref));
        const dayTotal = daySales.reduce((acc, v) => acc + v.total, 0);
        const dayRecaudo = daySales
          .filter((v) => v.metodoPago !== 'fiado')
          .reduce((acc, v) => acc + v.total, 0);
        const isToday = isSameLocalDay(ref.toISOString(), now);
        const label =
          span <= 7
            ? isToday
              ? 'Hoy'
              : new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric' })
                  .format(ref)
                  .replace('.', '')
            : `${ref.getDate()}`;
        days.push({
          label: label.charAt(0).toUpperCase() + label.slice(1),
          fullDate: formatShortDayMonth(ref),
          total: dayTotal,
          recaudo: dayRecaudo,
          tickets: daySales.length,
          isToday,
        });
      }
    } else {
      const count = period === '15d' || period === '30d' || period === 'todo' ? 15 : 7;
      for (let offset = count - 1; offset >= 0; offset--) {
        const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
        const daySales = ventas.filter((v) => isSameLocalDay(v.createdAt, ref));
        const dayTotal = daySales.reduce((acc, v) => acc + v.total, 0);
        const dayRecaudo = daySales
          .filter((v) => v.metodoPago !== 'fiado')
          .reduce((acc, v) => acc + v.total, 0);
        const label =
          count === 15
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
          fullDate: formatShortDayMonth(ref),
          total: dayTotal,
          recaudo: dayRecaudo,
          tickets: daySales.length,
          isToday: offset === 0,
        });
      }
    }

    let sana = 0;
    let atencion = 0;
    let mora = 0;
    const todayYmd = toLocalDateInputValue(new Date());
    const soonYmd = toLocalDateInputValue(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
    for (const c of clientes) {
      if (c.saldoDeuda <= 0) continue;
      if (isSepare && c.separeFechaCompromiso) {
        if (c.separeFechaCompromiso < todayYmd) mora += c.saldoDeuda;
        else if (c.separeFechaCompromiso <= soonYmd) atencion += c.saldoDeuda;
        else sana += c.saldoDeuda;
      } else {
        const d = daysSince(c.ultimoFiadoAt || c.updatedAt);
        if (d <= 3) sana += c.saldoDeuda;
        else if (d <= 6) atencion += c.saldoDeuda;
        else mora += c.saldoDeuda;
      }
    }

    return { days, sana, atencion, mora };
  }, [ventas, clientes, period, customRange, isSepare]);

  const ventasHoy = comparisons.hoyTotal;
  const metaPct =
    tienda.metaDiaria > 0
      ? Math.min(100, Math.round((ventasHoy / tienda.metaDiaria) * 100))
      : 0;

  const kitchenStats = useMemo(() => {
    const allInsumos = inventario.filter((i) => i.tipoItem === 'insumo');
    const lowInsumos = allInsumos.filter((i) => i.stock <= i.stockMinimo);
    return {
      total: allInsumos.length,
      low: lowInsumos.length,
      ok: Math.max(0, allInsumos.length - lowInsumos.length),
      lowList: lowInsumos.sort((a, b) => a.stock - b.stock),
    };
  }, [inventario]);

  const lowStockItems = useMemo(() => {
    const source = vMeta.usesKitchenIngredients
      ? inventario.filter((i) => i.tipoItem === 'insumo')
      : inventario;
    return source
      .filter((i) => i.stock <= i.stockMinimo)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 6);
  }, [inventario, vMeta.usesKitchenIngredients]);

  const overdueClients = useMemo(() => {
    if (vMeta.creditMode === 'none') return [];
    const todayYmd = toLocalDateInputValue(new Date());
    return clientes
      .filter((c) => {
        if (c.saldoDeuda <= 0) return false;
        if (isSepare && c.separeFechaCompromiso) {
          return c.separeFechaCompromiso < todayYmd || daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7;
        }
        return daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7;
      })
      .sort((a, b) => b.saldoDeuda - a.saldoDeuda)
      .slice(0, 5);
  }, [clientes, vMeta.creditMode, isSepare]);

  // Analysis by Proveedor (sales + inventory count + low-stock alerts)
  const providerStats = useMemo(() => {
    const invByCode = new Map(inventario.map((i) => [i.codigo, i]));
    const map = new Map<
      string,
      {
        proveedor: string;
        ingresos: number;
        unidadesVendidas: number;
        skus: number;
        stockTotal: number;
        bajos: ProductoInventario[];
      }
    >();

    for (const inv of inventario) {
      const prov = (inv.proveedor || '').trim();
      if (!prov || prov === 'Cocina Interna') continue;
      const cur = map.get(prov) || {
        proveedor: prov,
        ingresos: 0,
        unidadesVendidas: 0,
        skus: 0,
        stockTotal: 0,
        bajos: [],
      };
      cur.skus += 1;
      cur.stockTotal += inv.stock;
      if (inv.stock <= inv.stockMinimo) cur.bajos.push(inv);
      map.set(prov, cur);
    }

    for (const v of filteredSales) {
      for (const it of v.items || []) {
        const inv = invByCode.get(it.codigo);
        const prov = (it.proveedor || inv?.proveedor || '').trim();
        if (!prov || prov === 'Cocina Interna') continue;
        const cur = map.get(prov) || {
          proveedor: prov,
          ingresos: 0,
          unidadesVendidas: 0,
          skus: 0,
          stockTotal: 0,
          bajos: [],
        };
        cur.ingresos += it.subtotal;
        cur.unidadesVendidas += it.cantidad;
        map.set(prov, cur);
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.ingresos - a.ingresos || b.bajos.length - a.bajos.length || b.skus - a.skus)
      .slice(0, 8);
  }, [inventario, filteredSales]);

  // Moda Size Analysis (sales & remaining stock by Talla)
  const sizeStats = useMemo(() => {
    if (!vMeta.hasSizeColorVariants) return [];
    const invByCode = new Map(inventario.map((i) => [i.codigo, i]));
    const map = new Map<string, { talla: string; ingresos: number; unidades: number; stockActual: number }>();

    const resolveSize = (talla?: string, tamano?: string, nombre?: string): string => {
      if (talla && talla.trim()) return talla.trim().toUpperCase();
      const src = `${tamano || ''} ${nombre || ''}`;
      const m = src.match(/talla\s+([A-Za-z0-9/]+)/i);
      return m ? m[1].toUpperCase() : 'ÚNICA';
    };

    for (const inv of inventario) {
      const t = resolveSize(inv.talla, inv.tamano, inv.nombre);
      const cur = map.get(t) || { talla: t, ingresos: 0, unidades: 0, stockActual: 0 };
      cur.stockActual += inv.stock;
      map.set(t, cur);
    }

    for (const v of filteredSales) {
      for (const it of v.items || []) {
        const inv = invByCode.get(it.codigo);
        const t = resolveSize(it.talla || inv?.talla, inv?.tamano, it.nombre);
        const cur = map.get(t) || { talla: t, ingresos: 0, unidades: 0, stockActual: 0 };
        cur.ingresos += it.subtotal;
        cur.unidades += it.cantidad;
        map.set(t, cur);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.unidades - a.unidades || b.ingresos - a.ingresos);
  }, [vMeta.hasSizeColorVariants, inventario, filteredSales]);

  const filteredRecentSales = useMemo(() => {
    const base =
      recentMethodFilter === 'todos'
        ? filteredSales
        : filteredSales.filter((v) => v.metodoPago === recentMethodFilter);
    return base.slice(0, 10);
  }, [filteredSales, recentMethodFilter]);

  const pctEfectivo = kpis.totalVentas > 0 ? (kpis.efectivo / kpis.totalVentas) * 100 : 0;
  const pctTransf = kpis.totalVentas > 0 ? (kpis.transferencia / kpis.totalVentas) * 100 : 0;
  const pctFiado = kpis.totalVentas > 0 ? (kpis.fiado / kpis.totalVentas) * 100 : 0;
  const pctRecaudo =
    kpis.totalVentas > 0 ? Math.round((kpis.recaudoInmediato / kpis.totalVentas) * 100) : 0;

  function applyQuickCustomDate(preset: 'ayer' | '3d' | 'quincena' | 'mes_actual') {
    const now = new Date();
    if (preset === 'ayer') {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      const val = toLocalDateInputValue(y);
      setDateFrom(val);
      setDateTo(val);
    } else if (preset === '3d') {
      const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2);
      setDateFrom(toLocalDateInputValue(from));
      setDateTo(toLocalDateInputValue(now));
    } else if (preset === 'quincena') {
      const day = now.getDate();
      const from = new Date(now.getFullYear(), now.getMonth(), day <= 15 ? 1 : 16);
      setDateFrom(toLocalDateInputValue(from));
      setDateTo(toLocalDateInputValue(now));
    } else {
      const from = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(toLocalDateInputValue(from));
      setDateTo(toLocalDateInputValue(now));
    }
    setPdfNotice('');
  }

  function buildPdfPayload(): SalesDashboardPdfPayload {
    return {
      period,
      periodLabel: activePeriodLabel,
      tienda: { ...tienda, rubro: vertical },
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
      byBrand: kpis.byBrand,
      serviceChannels: kpis.serviceChannels,
      sizeStats,
      kitchenLowStock: kitchenStats.lowList,
      highSalesLowStock: kpis.highSalesLowStock,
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
          ? `✅ Reporte PDF (${activePeriodShort}) listo para compartir.`
          : `✅ PDF (${activePeriodShort}) descargado y resumen abierto en WhatsApp para que lo adjuntes.`
      );
    } catch {
      setPdfNotice('No se pudo preparar el envío del PDF. Intenta descargar primero.');
    } finally {
      setExportingPdf(null);
    }
  }

  function sendDailyCloseWhatsapp() {
    const abonosHoy = hasCredit
      ? movimientos
          .filter((m) => m.tipo === 'abono' && isSameLocalDay(m.createdAt))
          .reduce((acc, m) => acc + m.monto, 0)
      : 0;
    const msg = [
      `🧾 *RESUMEN (${activePeriodLabel.toUpperCase()}) · ${(
        tienda.nombreNegocio || 'MI NEGOCIO'
      ).toUpperCase()}*`,
      '',
      `• Ventas del período: *${formatCOP(kpis.totalVentas)}* (${kpis.numVentas} ${isFood ? 'pedidos' : 'tickets'})`,
      `• Efectivo: ${formatCOP(kpis.efectivo)}`,
      `• Nequi / Transf: ${formatCOP(kpis.transferencia)}`,
      ...(hasCredit
        ? [
            `• ${isSepare ? 'Plan Separe en período' : 'Fiado en período'}: ${formatCOP(kpis.fiado)}`,
            `• Abonos recibidos hoy: ${formatCOP(abonosHoy)}`,
            `• ${isSepare ? 'Saldo total Plan Separe' : 'Cartera total por cobrar'}: *${formatCOP(kpis.carteraTotal)}*`,
          ]
        : [
            `• Insumos en alerta de cocina: ${kitchenStats.low} de ${kitchenStats.total}`,
          ]),
    ].join('\n');
    openWhatsapp(tienda.whatsappTienda, msg);
  }

  function sendTopAdvisorWhatsapp() {
    const unitTxt = isFood ? 'ped.' : isModa ? 'prendas' : 'uds';
    const topCats = kpis.byCategory
      .slice(0, 3)
      .map((c, i) => `${i + 1}. ${c.categoria}: ${formatCOP(c.ingresos)} (${c.unidades} ${unitTxt})`)
      .join('\n');
    const topBrands = kpis.byBrand
      .slice(0, 3)
      .map((b, i) => `${i + 1}. ${b.marca}: ${formatCOP(b.ingresos)} (${b.unidades} ${unitTxt})`)
      .join('\n');
    const topChannels = kpis.serviceChannels
      .slice(0, 3)
      .map((ch, i) => `${i + 1}. ${ch.canal}: ${formatCOP(ch.ingresos)} (${ch.pedidos} pedidos)`)
      .join('\n');
    const topSizes = sizeStats
      .slice(0, 4)
      .map((s) => `• Talla ${s.talla}: ${s.unidades} vendidas (quedan ${s.stockActual})`)
      .join('\n');
    const kitchenAlertLines = kitchenStats.lowList
      .slice(0, 4)
      .map((ins) => `• ${ins.nombre} (quedan ${ins.stock} / mín. ${ins.stockMinimo})`)
      .join('\n');
    const urgentLines = kpis.highSalesLowStock
      .slice(0, 3)
      .map((u) => `• ${u.nombre}${u.talla ? ` (${u.talla})` : ''} (vendí ${u.vendidosPeriodo}, quedan ${u.stock})`)
      .join('\n');
    const slowLines = (isFood ? kpis.slowDishes : kpis.highStockLowSales)
      .slice(0, 3)
      .map((s) =>
        isFood
          ? `• ${s.nombre} (solo ${s.vendidosPeriodo} pedidos en período)`
          : `• ${s.nombre}${s.talla ? ` (${s.talla})` : ''} (tengo ${s.stock} uds · ${formatCOP(s.valorEnEstante)})`
      )
      .join('\n');

    const trendNote = comparisons.activeTrend?.hasPrev
      ? ` (${comparisons.activeTrend.pct >= 0 ? '+' : ''}${comparisons.activeTrend.pct}% ${comparisons.activeTrend.label})`
      : '';

    const msg = [
      `👑 *SOLICITUD DE ASESORÍA PLAN TOP (${vMeta.nombreCorto.toUpperCase()}) · ${(
        tienda.nombreNegocio || 'MI NEGOCIO'
      ).toUpperCase()}*`,
      `Período analizado: *${activePeriodLabel}*`,
      '',
      `📊 *Mis Números Reales:*`,
      `• Ventas: *${formatCOP(kpis.totalVentas)}*${trendNote} (${kpis.numVentas} ${isFood ? 'pedidos' : 'tickets'} · Promedio ${formatCOP(kpis.ticketPromedio)})`,
      isFood
        ? `• Pago: Efectivo ${formatCOP(kpis.efectivo)} · Nequi/Transf. ${formatCOP(kpis.transferencia)}`
        : `• Recaudo inmediato: ${formatCOP(kpis.recaudoInmediato)} (${pctRecaudo}%)`,
      hasCredit
        ? `• ${isSepare ? 'Saldo Plan Separe' : 'Cartera total'}: ${formatCOP(kpis.carteraTotal)} (${isSepare ? 'Por gestionar' : 'En mora +7d'}: ${formatCOP(proTrend.mora)})`
        : `• Hora pico: ${kpis.peakSlot?.label || 'N/A'} (${formatCOP(kpis.peakSlot?.ventas || 0)})`,
      '',
      topCats ? `🏆 *${isFood ? 'Top Categorías de Carta' : isModa ? 'Top Líneas de Moda' : 'Top Categorías'}:*\n${topCats}` : '',
      isFood && topChannels ? `\n🍽️ *Canales de Pedido:*\n${topChannels}` : '',
      !isFood && topBrands ? `\n🏷️ *Top Marcas:*\n${topBrands}` : '',
      isModa && topSizes ? `\n👕 *Curva de Tallas:*\n${topSizes}` : '',
      isFood && kitchenAlertLines
        ? `\n🔴 *Insumos de Cocina en Alerta:*\n${kitchenAlertLines}`
        : urgentLines
        ? `\n🔴 *${isModa ? 'Tallas Estrella por Reponer' : 'Mayor venta / Menor inventario (Urgentes)'}:*\n${urgentLines}`
        : '',
      slowLines
        ? `\n🟡 *${isFood ? 'Platos con Menor Rotación' : isModa ? 'Tallas/Prendas Quietas' : 'Mayor inventario / Menor venta (Stock lento)'}:*\n${slowLines}`
        : '',
      '',
      `Hola 👋 Soy cliente *Plan Top IA* (${vMeta.nombreCorto}). ¿Qué recomendaciones prácticas me das con estos datos para vender más esta semana?`,
    ]
      .filter(Boolean)
      .join('\n');

    openWhatsapp(ADMIN_WHATSAPP, msg);
  }

  function requestUpgrade(targetPlan: 'pro' | 'top') {
    const info = PLANS[targetPlan];
    const msg = `Hola 👋 Quiero activar el *${info.nombre}* para mi negocio (${vMeta.nombreCorto}) *${
      tienda.nombreNegocio || 'APPTIENDO'
    }*. ¿Me ayudas con la activación?`;
    openWhatsapp(ADMIN_WHATSAPP, msg);
  }

  const reportHeaderTitle =
    vertical === 'comidas_rapidas'
      ? 'Reportes de Comidas Rápidas'
      : vertical === 'restaurante'
      ? 'Reportes de tu Restaurante'
      : vertical === 'moda'
      ? 'Reportes de tu Boutique · Ropa y Pijamas'
      : 'Reportes de tu Tienda';

  const pdfSummaryLine = isFood
    ? 'Incluye resumen de pedidos, gráfica diaria, medios de pago, canales de atención, platos estrella, insumos en alerta y últimos 10 pedidos.'
    : isModa
    ? 'Incluye resumen de ventas, gráfica diaria, medios de pago, líneas de moda, curva por talla, Plan Separe y últimas 10 ventas.'
    : 'Incluye resumen de ventas, gráfica diaria, medios de pago, categorías, marcas, salud de cartera y últimas 10 ventas.';

  const upgradeProCopy = isFood
    ? {
        headline:
          vertical === 'restaurante'
            ? 'Descubre qué platos, horarios y mesas hacen crecer tu restaurante (sin hojas de cálculo)'
            : 'Domina tus horas pico, combos estrella e insumos de cocina (sin hojas de cálculo)',
        sub: 'Estás en el Plan Básico. Sube al Plan Pro para ver gráficas diseñadas especialmente para tu cocina:',
        items: [
          {
            title: '📈 Comparativo vs. Ayer, Semana y Mes',
            desc: 'Mira al instante si estás recibiendo más o menos pedidos y ventas en pesos y porcentaje.',
          },
          {
            title: '🍽️ Top Categorías y Canales de Servicio',
            desc: 'Compara cuánto vendes en mesa/local, para llevar y domicilio para organizar tu equipo.',
          },
          {
            title: '🚦 Semáforo de Cocina: Insumos vs. Carta',
            desc: 'Detecta qué insumos se están agotando y qué platos de tu carta necesitan impulso.',
          },
          {
            title: '⏰ Horarios Pico de Cocina',
            desc: 'Identifica tus franjas más fuertes (almuerzo o noche) para preparar producción a tiempo.',
          },
        ],
      }
    : isModa
    ? {
        headline: 'Conoce qué estilos, marcas y tallas sostienen tu boutique (sin cálculos complicados)',
        sub: 'Estás en el Plan Básico. Sube al Plan Pro para ver reportes diseñados para ropa y pijamas:',
        items: [
          {
            title: '📈 Comparativo vs. Ayer, Semana y Mes',
            desc: 'Mira al instante si tu boutique está vendiendo más que ayer, la semana pasada o el mes pasado.',
          },
          {
            title: '👕 Curva de Ventas y Stock por Talla',
            desc: 'Identifica qué tallas (S, M, L, XL) vuelan primero y cuáles se quedan quietas en vitrina.',
          },
          {
            title: '🚦 Semáforo de Boutique: Tallas Estrella vs. Quietas',
            desc: 'Repón a tiempo lo que más rota y liquida tallas sueltas antes de pedir nueva colección.',
          },
          {
            title: '🏷️ Salud del Plan Separe y Horarios Pico',
            desc: 'Controla tus separes por fecha compromiso y descubre tus horas con más ventas.',
          },
        ],
      }
    : {
        headline: 'Conoce qué productos y marcas sostienen tu tienda (sin cálculos complicados)',
        sub: 'Estás en el Plan Básico. Sube al Plan Pro para ver gráficas visuales diseñadas especialmente para tenderos:',
        items: [
          {
            title: '📈 Comparativo vs. Ayer, Semana y Mes',
            desc: 'Mira al instante si estás vendiendo más o menos que antes en pesos y porcentaje.',
          },
          {
            title: '🏆 Top Categorías y Top Marcas',
            desc: 'Descubre qué marcas piden tus vecinos para negociar mejor con tus proveedores.',
          },
          {
            title: '🚦 Semáforo Ventas vs. Inventario',
            desc: 'Detecta qué se vende mucho y se te va a acabar, y qué tiene plata quieta en estante.',
          },
          {
            title: '⏰ Horarios Pico y Salud de Cartera',
            desc: 'Identifica tus horas más fuertes del día y controla los fiados por antigüedad.',
          },
        ],
      };

  const upgradeTopCopy = isFood
    ? {
        headline: '¿Quieres llenar más horas flojas y recibir asesoría experta con los números de tu cocina?',
        sub: 'El Plan Pro te muestra cómo se mueve tu carta; el Plan Top + IA te dice qué hacer hoy mismo para subir pedidos y cuidar tus insumos:',
        items: [
          {
            title: '📈 Proyección mensual automática',
            desc: 'Calcula cuánto vas a facturar en el mes a tu ritmo actual de pedidos vs. tu meta.',
          },
          {
            title: '🎯 Radar Operativo de Cocina',
            desc: 'Cruza insumos críticos, platos de baja salida y tu franja horaria más rentable.',
          },
          {
            title: '🤖 Coach IA 24/7 para tu cocina',
            desc: 'Te redacta promos de combos/menú del día para WhatsApp y lista de pedido a proveedores en 1 clic.',
          },
          {
            title: '📲 Asesoría directa por WhatsApp',
            desc: 'Envías tus cifras reales de carta, horas pico e insumos y recibes recomendaciones prácticas.',
          },
        ],
      }
    : isModa
    ? {
        headline: '¿Quieres rotar más tu colección y tener asesoría experta con los datos de tu boutique?',
        sub: 'El Plan Pro te muestra qué se vende en tu boutique; el Plan Top + IA te dice qué hacer hoy mismo para mover tallas quietas y cobrar separes:',
        items: [
          {
            title: '📈 Proyección mensual automática',
            desc: 'Descubre cuánto vas a vender en el mes a tu ritmo actual de prendas vs. tu meta.',
          },
          {
            title: '🎯 Radar de Dinero en Juego',
            desc: 'Calcula ventas en riesgo por tallas agotadas, mercancía quieta y separes por gestionar.',
          },
          {
            title: '🤖 Coach IA 24/7 para tu boutique',
            desc: 'Te arma campañas de última talla / nueva colección por WhatsApp y seguimiento de Plan Separe.',
          },
          {
            title: '📲 Asesoría directa por WhatsApp',
            desc: 'Envías tu curva de tallas, marcas y separes en 1 toque y recibes asesoría personalizada.',
          },
        ],
      }
    : {
        headline: '¿Quieres vender más y tener asesoría experta con tus propios números?',
        sub: 'El Plan Pro te muestra qué pasa en tu tienda; el Plan Top + IA te dice qué hacer hoy mismo para subir ventas y recuperar cartera:',
        items: [
          {
            title: '📈 Proyección mensual automática',
            desc: 'Descubre cuánto vas a vender en el mes a tu ritmo actual vs. tu meta.',
          },
          {
            title: '🎯 Radar de Dinero en Juego',
            desc: 'Calcula cuánta plata puedes perder por agotados y cuánta tienes quieta en estante.',
          },
          {
            title: '🤖 Coach IA 24/7 en tu tienda',
            desc: 'Te arma pedidos al proveedor, cobros por WhatsApp y promos en 1 clic.',
          },
          {
            title: '📲 Asesoría directa por WhatsApp',
            desc: 'Envías tus datos reales en 1 toque y recibes recomendaciones personalizadas de un asesor.',
          },
        ],
      };

  const pctEfectivoRounded =
    kpis.totalVentas > 0 ? Math.round((kpis.efectivo / kpis.totalVentas) * 100) : 0;

  const hubStats = useMemo(() => {
    const capturedInPeriod = filteredSales.filter(
      (v) => normalizeWhatsappCO(v.clienteWhatsapp || '').length >= 7
    ).length;
    const captureRatePct =
      filteredSales.length > 0 ? Math.round((capturedInPeriod / filteredSales.length) * 100) : 0;
    const clientsWithWa = clientes.filter(
      (c) => normalizeWhatsappCO(c.whatsapp || '').length >= 7
    );
    const authorizedPromos = clientsWithWa.filter((c) => c.aceptaPromos !== false).length;
    const totalStockUnits = inventario.reduce((acc, i) => acc + Math.max(0, i.stock || 0), 0);
    const invAlertCount = isFood ? kitchenStats.low : lowStockItems.length;
    const sortedCierres = [...cierres].sort(
      (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
    );
    const lastCierre = sortedCierres[0] || null;

    return {
      capturedInPeriod,
      captureRatePct,
      clientsWithWaCount: clientsWithWa.length,
      authorizedPromos,
      totalStockUnits,
      invAlertCount,
      lastCierreDiff: lastCierre ? lastCierre.diferenciaCaja : null,
    };
  }, [filteredSales, clientes, inventario, isFood, kitchenStats.low, lowStockItems.length, cierres]);

  return (
    <div>
      {/* Header + Period Filter (Día / Semana / 15 días / Mes / Todo / Por fecha) */}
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
            {reportHeaderTitle}
          </h2>
          <span className={`plan-pill tier-${plan}`}>
            {plan === 'top' && <Crown size={12} />}
            {plan === 'pro' && <Sparkles size={12} />}
            {PLANS[plan].nombre}
          </span>
        </div>

        <div className="subtabs" role="tablist" aria-label="Filtrar ventas por período">
          {(['hoy', '7d', '15d', '30d', 'todo'] as Exclude<ReportPeriodKey, 'custom'>[]).map((p) => (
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
              {FIXED_PERIOD_META[p].short}
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={period === 'custom'}
            className={`subtab ${period === 'custom' ? 'active' : ''}`}
            onClick={() => {
              setPeriod('custom');
              setPdfNotice('');
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <Calendar size={13} />
            Por fecha
          </button>
        </div>
      </div>

      {/* Custom Date Range Filter Bar (only visible when "Por fecha" is selected) */}
      {period === 'custom' && (
        <div className="date-filter-bar">
          <div className="date-inputs-row">
            <label className="date-input-group">
              <span>Desde</span>
              <input
                type="date"
                className="input date-input"
                value={dateFrom}
                max={toLocalDateInputValue(new Date())}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPdfNotice('');
                }}
              />
            </label>
            <label className="date-input-group">
              <span>Hasta</span>
              <input
                type="date"
                className="input date-input"
                value={dateTo}
                max={toLocalDateInputValue(new Date())}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPdfNotice('');
                }}
              />
            </label>
          </div>
          <div className="date-shortcuts-row">
            <button
              type="button"
              className="chip"
              onClick={() => applyQuickCustomDate('ayer')}
            >
              Ayer
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => applyQuickCustomDate('3d')}
            >
              Últimos 3 días
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => applyQuickCustomDate('quincena')}
            >
              Esta quincena
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => applyQuickCustomDate('mes_actual')}
            >
              Este mes
            </button>
          </div>
        </div>
      )}

      {/* Macro Menu Hub (when activeSection === 'hub') OR Quick Back + 4-Pillar Switcher */}
      <ReportsMacroHub
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        activePeriodLabel={activePeriodLabel}
        isFood={isFood}
        isModa={isModa}
        isSepare={isSepare}
        hasCredit={hasCredit}
        isTop={isTop}
        totalVentas={kpis.totalVentas}
        numVentas={kpis.numVentas}
        ticketPromedio={kpis.ticketPromedio}
        metaPct={metaPct}
        trendPct={comparisons.activeTrend?.hasPrev ? comparisons.activeTrend.pct : null}
        captureRatePct={hubStats.captureRatePct}
        capturedInPeriod={hubStats.capturedInPeriod}
        clientsWithWaCount={hubStats.clientsWithWaCount}
        authorizedPromos={hubStats.authorizedPromos}
        carteraTotal={kpis.carteraTotal}
        inventarioCount={inventario.length}
        totalStockUnits={hubStats.totalStockUnits}
        invAlertCount={hubStats.invAlertCount}
        providerCount={providerStats.length}
        sizeCount={sizeStats.length}
        cierresCount={cierres.length}
        lastCierreDiff={hubStats.lastCierreDiff}
      />

      {/* PDF Dashboard Report Export & Send Bar (Hub + Comerciales) */}
      {(activeSection === 'hub' || activeSection === 'comerciales') && (
        <>
          <div className="pdf-report-bar">
            <div className="pdf-report-info">
              <div className="pdf-icon-box">
                <FileText size={19} />
              </div>
              <div>
                <strong>
                  Reporte Dashboard PDF ({vMeta.nombreCorto}) · {activePeriodLabel}
                </strong>
                <span>{pdfSummaryLine}</span>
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
                  : `Enviar PDF (${activePeriodShort})`}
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
        </>
      )}

      {/* =========================================================
          PILLAR 1: COMERCIALES
         ========================================================= */}
      {activeSection === 'comerciales' && (
        <>
      {/* Main KPI Strip (Available in ALL plans: Básico, Pro, Top — Customized per vertical) */}
      <div className="daily-strip">
        <div className="strip-card">
          <div className="strip-label">
            <span>Ventas · {activePeriodShort}</span>
            {comparisons.activeTrend && comparisons.activeTrend.hasPrev && (
              <span
                className={`trend-pill ${comparisons.activeTrend.pct >= 0 ? 'up' : 'down'}`}
              >
                {comparisons.activeTrend.pct >= 0 ? (
                  <ArrowUpRight size={12} />
                ) : (
                  <ArrowDownRight size={12} />
                )}
                {comparisons.activeTrend.pct >= 0 ? '+' : ''}
                {comparisons.activeTrend.pct}% {comparisons.activeTrend.label}
              </span>
            )}
          </div>
          <div className="strip-value emerald tabular">{formatCOP(kpis.totalVentas)}</div>
          <div className="strip-sub">
            {isFood
              ? `${kpis.numVentas} pedidos · ${kpis.unidadesVendidas} platos`
              : isModa
              ? `${kpis.numVentas} ventas · ${kpis.unidadesVendidas} prendas`
              : `${kpis.numVentas} ventas · ${kpis.unidadesVendidas} unidades`}
          </div>
        </div>

        {isFood ? (
          <div className="strip-card">
            <div className="strip-label">Efectivo en caja</div>
            <div className="strip-value tabular">{formatCOP(kpis.efectivo)}</div>
            <div className="strip-sub">
              {pctEfectivoRounded}% Efectivo · {Math.max(0, 100 - pctEfectivoRounded)}% Nequi/Transf.
            </div>
          </div>
        ) : (
          <div className="strip-card">
            <div className="strip-label">Recaudo inmediato</div>
            <div className="strip-value tabular">{formatCOP(kpis.recaudoInmediato)}</div>
            <div className="strip-sub">
              {pctRecaudo}% en Efectivo + Nequi
              {kpis.abonosPeriodo > 0 ? ` (inc. ${formatCOP(kpis.abonosPeriodo)} abonos)` : ''}
            </div>
          </div>
        )}

        <div className="strip-card">
          <div className="strip-label">{isFood ? 'Pedido promedio' : 'Ticket promedio'}</div>
          <div className="strip-value tabular">{formatCOP(kpis.ticketPromedio)}</div>
          <div className="strip-sub">
            {isFood ? 'Valor promedio por orden' : 'Valor promedio por compra'}
          </div>
        </div>

        {isFood ? (
          <div
            className="strip-card"
            style={{ cursor: 'pointer' }}
            onClick={onGoToInventario}
            title="Ir a conteo de insumos de cocina"
          >
            <div className="strip-label">Insumos en alerta</div>
            <div
              className={`strip-value tabular ${kitchenStats.low > 0 ? 'amber' : 'emerald'}`}
            >
              {kitchenStats.low} {kitchenStats.low === 1 ? 'bajo' : 'bajos'}
            </div>
            <div className="strip-sub">
              {kitchenStats.low > 0
                ? `De ${kitchenStats.total} insumos · Toca para revisar`
                : `Cocina abastecida (${kitchenStats.total} insumos)`}
            </div>
          </div>
        ) : (
          <div
            className="strip-card"
            style={{ cursor: 'pointer' }}
            onClick={onGoToFiados}
            title={isSepare ? 'Ir a Plan Separe' : 'Ir a Fiados'}
          >
            <div className="strip-label">
              {isSepare ? 'Plan Separe por cobrar' : 'Cartera total por cobrar'}
            </div>
            <div className="strip-value amber tabular">{formatCOP(kpis.carteraTotal)}</div>
            <div className="strip-sub">
              {kpis.carteraTotal === 0 && kpis.fiadoBruto > 0
                ? isSepare
                  ? '0 pendientes · Separes ya saldados'
                  : '0 pendientes · Fiados ya saldados'
                : `${kpis.clientesConFiado} ${
                    isSepare ? 'clientes con Separe' : 'clientes con fiado'
                  }`}
            </div>
          </div>
        )}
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
                creditMode={vMeta.creditMode}
              />
            ) : (
              <>
                <div className="progress-track">
                  <div className="progress-fill emerald" style={{ width: `${pctEfectivo}%` }} />
                  <div className="progress-fill sky" style={{ width: `${pctTransf}%` }} />
                  {hasCredit && (
                    <div className="progress-fill amber" style={{ width: `${pctFiado}%` }} />
                  )}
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
                  {hasCredit && (
                    <div className="legend-item">
                      <span className="legend-dot" style={{ background: 'var(--amber)' }} />
                      <span>
                        {isSepare ? 'Plan Separe' : 'Fiado'}:{' '}
                        <strong className="tabular">{formatCOP(kpis.fiado)}</strong>
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* =========================================================
          PLAN TOP + IA EXCLUSIVES (Proyección + Radar + Asesoría WhatsApp)
         ========================================================= */}
      {isTop && (
        <>
          <TopProjectionCard
            vertical={vertical}
            days={proTrend.days}
            metaDiaria={tienda.metaDiaria}
            totalVentasPeriodo={kpis.totalVentas}
            totalFiadoPeriodo={kpis.fiado}
            totalTransferenciaPeriodo={kpis.transferencia}
            ticketPromedio={kpis.ticketPromedio}
            onOpenAiCoach={onOpenAiCoach}
          />
          <TopOpportunityAndAdvisor
            vertical={vertical}
            urgentCount={kpis.highSalesLowStock.length}
            salesAtRisk={kpis.salesAtRisk}
            slowStockValue={kpis.slowStockValue}
            slowStockCount={isFood ? kpis.slowDishes.length : kpis.highStockLowSales.length}
            overdueAmount={proTrend.mora}
            overdueCount={overdueClients.length}
            kitchenLowCount={kitchenStats.low}
            peakSlotLabel={kpis.peakSlot?.label || 'Hora pico'}
            peakSlotSales={kpis.peakSlot?.ventas || 0}
            onGoToInventario={onGoToInventario}
            onGoToFiados={onGoToFiados}
            onOpenAiCoach={onOpenAiCoach}
            onSendAdvisorWhatsapp={sendTopAdvisorWhatsapp}
          />
        </>
      )}

      {/* =========================================================
          PLAN PRO & TOP VISUAL ANALYTICS (Customized per vertical)
         ========================================================= */}
      {isPro ? (
        <>
          {/* Enhanced Comparative Strip: vs Ayer | vs Semana Pasada | vs Mes Pasado (or Custom Range) */}
          <PeriodComparisonStrip
            items={comparisons.list}
            unitLabel={isFood ? 'pedidos' : 'vtas'}
          />

          {/* Chart 1: Daily Sales + Immediate Cash + Goal */}
          <section className="panel" style={{ marginTop: 16 }}>
            <div className="panel-header">
              <h3 className="panel-title">
                <BarChart3 size={18} />
                {isFood
                  ? `Evolución Diaria de Pedidos y Ventas (${proTrend.days.length} días)`
                  : `Evolución de Ventas y Recaudo (${proTrend.days.length} días)`}
              </h3>
              <span className={`plan-pill ${isTop ? 'tier-top' : 'tier-pro'}`}>
                {isTop ? 'Reporte Top' : 'Reporte Pro'}
              </span>
            </div>
            <div className="panel-body">
              <SalesComboChart days={proTrend.days} metaDiaria={tienda.metaDiaria} />
              <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                Ayer vendiste <strong className="tabular">{formatCOP(comparisons.ayerTotal)}</strong> y hoy llevas{' '}
                <strong className="tabular">{formatCOP(comparisons.hoyTotal)}</strong>.
              </p>
            </div>
          </section>

          {/* Chart 2 & 3: Tailored per vertical!
              - Food: Top Categorías de Carta + Canales de Pedido (En local / Para llevar / Domicilio)
              - Moda: Top Líneas de Ropa/Pijamas + Top Marcas/Colecciones
              - Tienda: Top Categorías + Top Marcas */}
          <div className="kpi-two-col">
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Award size={18} />
                  {isFood
                    ? 'Top Categorías de tu Carta'
                    : isModa
                    ? 'Top Líneas de Ropa y Pijamas'
                    : 'Top Categorías que más venden'}
                </h3>
                <span className="plan-pill tier-pro">Participación %</span>
              </div>
              <div className="panel-body">
                <CategorySalesChart
                  categories={kpis.byCategory}
                  unitLabel={isFood ? 'platos' : isModa ? 'prendas' : 'uds'}
                  emptyText={
                    isFood
                      ? 'Registra pedidos para ver qué secciones de tu carta venden más.'
                      : isModa
                      ? 'Registra ventas para ver qué líneas de ropa y pijamas rotan más.'
                      : 'Registra ventas para ver qué categorías mueven más tu tienda.'
                  }
                />
              </div>
            </section>

            {isFood ? (
              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">
                    <UtensilsCrossed size={18} />
                    Canales de Pedido (Local · Llevar · Domicilio)
                  </h3>
                  <span className="plan-pill tier-pro">Mix de servicio</span>
                </div>
                <div className="panel-body">
                  <ServiceChannelChart channels={kpis.serviceChannels} vertical={vertical} />
                </div>
              </section>
            ) : (
              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">
                    <Tag size={18} />
                    {isModa
                      ? 'Top Marcas y Colecciones Preferidas'
                      : 'Top Marcas que prefieren tus vecinos'}
                  </h3>
                  <span className="plan-pill tier-pro">Top 6 Marcas</span>
                </div>
                <div className="panel-body">
                  <BrandSalesChart
                    brands={kpis.byBrand}
                    unitLabel={isModa ? 'prendas' : 'uds'}
                    emptyText={
                      isModa
                        ? 'Registra ventas para ver qué marcas y colecciones prefiere tu clientela.'
                        : 'Registra ventas para descubrir qué marcas prefieren tus vecinos.'
                    }
                    tipText={
                      isModa
                        ? 'Tip: prioriza estas marcas en tus próximos pedidos de colección y negocia mejores descuentos por volumen.'
                        : 'Tip: usa este Top Marcas para negociar mejores precios o bonificaciones con tus proveedores.'
                    }
                  />
                </div>
              </section>
            )}
          </div>

          {/* Chart 4: Peak Hours */}
          <section className="panel" style={{ marginTop: 16 }}>
            <div className="panel-header">
              <h3 className="panel-title">
                <Clock size={18} />
                {isFood ? 'Horarios Pico de Cocina' : 'Horarios de Mayor Movimiento'}
              </h3>
            </div>
            <div className="panel-body">
              <PeakHoursChart
                slots={kpis.slotCounts}
                unitLabel={isFood ? 'ped.' : 'vtas'}
              />
            </div>
          </section>

          {/* Upgrade Teaser for Plan Pro → Plan Top + IA (Vertical-tailored) */}
          {!isTop && (
            <section className="upgrade-tier-showcase top-teaser" style={{ marginTop: 16 }}>
              <div className="upgrade-tier-head">
                <div>
                  <span className="plan-pill tier-top" style={{ marginBottom: 6 }}>
                    <Crown size={12} /> SUBE AL PLAN TOP + IA · {vMeta.nombreCorto.toUpperCase()} ({PLANS.top.precioSugerido})
                  </span>
                  <h3>{upgradeTopCopy.headline}</h3>
                  <p>{upgradeTopCopy.sub}</p>
                </div>
              </div>
              <div className="upgrade-benefits-grid">
                {upgradeTopCopy.items.map((item) => (
                  <div key={item.title} className="upgrade-benefit-item">
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-amber"
                  onClick={() => requestUpgrade('top')}
                >
                  <Crown size={16} />
                  Activar Plan Top + IA por WhatsApp
                </button>
              </div>
            </section>
          )}
        </>
      ) : (
        /* Clear Upgrade Showcase for Plan Básico → Plan Pro & Top (Vertical-tailored) */
        <section className="upgrade-tier-showcase pro-teaser" style={{ marginTop: 16 }}>
          <div className="upgrade-tier-head">
            <div>
              <span className="plan-pill tier-pro" style={{ marginBottom: 6 }}>
                <Lock size={11} /> DESBLOQUEA EL PLAN PRO · {vMeta.nombreCorto.toUpperCase()} ({PLANS.pro.precioSugerido})
              </span>
              <h3>{upgradeProCopy.headline}</h3>
              <p>{upgradeProCopy.sub}</p>
            </div>
          </div>
          <div className="upgrade-benefits-grid">
            {upgradeProCopy.items.map((item) => (
              <div key={item.title} className="upgrade-benefit-item">
                <strong>{item.title}</strong>
                <span>{item.desc}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => requestUpgrade('pro')}
            >
              <Sparkles size={15} />
              Activar Plan Pro
            </button>
            <button
              type="button"
              className="btn btn-amber"
              onClick={() => requestUpgrade('top')}
            >
              <Crown size={15} />
              Ir directo a Plan Top + IA y Asesoría WhatsApp
            </button>
          </div>
        </section>
      )}

      {/* Top Selling Products/Dishes/Garments (Comerciales — All plans) */}
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-header">
          <h3 className="panel-title">
            <Award size={18} />
            {isFood
              ? 'Platos y combos más pedidos'
              : isModa
              ? 'Prendas y pijamas más vendidas'
              : 'Qué estás vendiendo más'}
          </h3>
        </div>
        <div className="panel-body">
          {kpis.topProducts.length === 0 ? (
            <div className="empty-state" style={{ padding: '20px 10px' }}>
              <p>
                {isFood
                  ? 'Registra pedidos en caja para ver tus platos estrella aquí.'
                  : isModa
                  ? 'Registra ventas en caja para ver tus prendas estrella aquí.'
                  : 'Registra ventas en el POS para ver tus productos estrella aquí.'}
              </p>
            </div>
          ) : (
            kpis.topProducts.slice(0, isPro ? 8 : 5).map((p, idx) => (
              <div key={`${p.nombre}-${idx}`} className="rank-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span className={`rank-num ${idx < 3 ? 'top3' : ''}`}>{idx + 1}</span>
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
                      {p.unidades}{' '}
                      {isFood
                        ? 'pedidos vendidos'
                        : isModa
                        ? 'prendas vendidas'
                        : 'unidades vendidas'}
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
        </>
      )}

      {/* =========================================================
          PILLAR 2: CRM (Captura de Datos, Recompra y Cartera / Separe)
         ========================================================= */}
      {activeSection === 'crm' && (
        <>
          <div className="daily-strip">
            <div className="strip-card">
              <div className="strip-label">Base con WhatsApp</div>
              <div className="strip-value emerald tabular">{hubStats.clientsWithWaCount}</div>
              <div className="strip-sub">
                {hubStats.authorizedPromos} autorizados para promos (Ley 1581)
              </div>
            </div>
            <div className="strip-card">
              <div className="strip-label">Captura · {activePeriodShort}</div>
              <div className="strip-value tabular">{hubStats.captureRatePct}%</div>
              <div className="strip-sub">
                {hubStats.capturedInPeriod} de {filteredSales.length}{' '}
                {isFood ? 'pedidos' : 'ventas'} identificados
              </div>
            </div>
            {hasCredit && (
              <div
                className="strip-card"
                style={{ cursor: 'pointer' }}
                onClick={onGoToFiados}
                title={isSepare ? 'Ir a Plan Separe' : 'Ir a Fiados'}
              >
                <div className="strip-label">
                  {isSepare ? 'Plan Separe por cobrar' : 'Cartera por cobrar'}
                </div>
                <div className="strip-value amber tabular">{formatCOP(kpis.carteraTotal)}</div>
                <div className="strip-sub">
                  {kpis.clientesConFiado}{' '}
                  {isSepare ? 'clientes con Separe' : 'clientes con saldo'} · Toca para gestionar
                </div>
              </div>
            )}
          </div>

          {isPro ? (
            <DataCaptureAnalyticsPanel
              vertical={vertical}
              isTop={isTop}
              periodLabel={activePeriodLabel}
              ventasPeriodo={filteredSales}
              allVentas={ventas}
              clientes={clientes}
              onOpenAiCoach={onOpenAiCoach}
            />
          ) : (
            <section className="upgrade-tier-showcase pro-teaser" style={{ marginTop: 16 }}>
              <div className="upgrade-tier-head">
                <div>
                  <span className="plan-pill tier-pro" style={{ marginBottom: 6 }}>
                    <Lock size={11} /> CRM AVANZADO EN PLAN PRO Y TOP + IA ({PLANS.pro.precioSugerido})
                  </span>
                  <h3>Mide cuántos datos captura cada cajero por día y haz volver a tus clientes</h3>
                  <p>
                    Activa el Plan Pro o Top + IA para ver efectividad de captura de WhatsApp por día,
                    ranking por cajero, tasa de recompra, ticket con dato vs anónimo y diagnóstico IA.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => requestUpgrade('pro')}
                >
                  <Sparkles size={15} />
                  Activar Plan Pro
                </button>
                <button
                  type="button"
                  className="btn btn-amber"
                  onClick={() => requestUpgrade('top')}
                >
                  <Crown size={15} />
                  Activar Plan Top + IA
                </button>
              </div>
            </section>
          )}

          {hasCredit && (
            <div className="kpi-two-col">
              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">
                    <TrendingUp size={18} />
                    {isSepare ? 'Salud de tu Plan Separe' : 'Salud de tu Cartera Fiada'}
                  </h3>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={onGoToFiados}
                  >
                    {isSepare ? 'Ir a Separes' : 'Ir a Fiados'}
                  </button>
                </div>
                <div className="panel-body">
                  <div className="aging-grid">
                    <div className="aging-box ok">
                      <span>{isSepare ? 'Al día (en plazo)' : 'Al día (0–3 d)'}</span>
                      <strong className="tabular">{formatCOP(proTrend.sana)}</strong>
                    </div>
                    <div className="aging-box warn">
                      <span>{isSepare ? 'Próximos (≤3 d)' : 'Atención (4–6 d)'}</span>
                      <strong className="tabular">{formatCOP(proTrend.atencion)}</strong>
                    </div>
                    <div className="aging-box late">
                      <span>{isSepare ? 'Vencidos / +7 d' : 'En mora (+7 d)'}</span>
                      <strong className="tabular">{formatCOP(proTrend.mora)}</strong>
                    </div>
                  </div>
                  <p style={{ margin: '12px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    {proTrend.mora > 0
                      ? isSepare
                        ? `Tienes ${formatCOP(proTrend.mora)} en Plan Separe vencidos o con más de 7 días. Envía un recordatorio amable hoy.`
                        : `Tienes ${formatCOP(proTrend.mora)} con más de 7 días. Envía un recordatorio amable por WhatsApp hoy.`
                      : isSepare
                      ? '¡Excelente gestión! Todos tus Plan Separe están dentro de la fecha compromiso.'
                      : '¡Excelente manejo de cartera! No tienes saldos vencidos mayores a 7 días.'}
                  </p>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">
                    <AlertTriangle size={18} />
                    {isSepare ? 'Separes que requieren seguimiento' : 'Clientes en mora (+7 días)'}
                  </h3>
                </div>
                <div className="panel-body">
                  {overdueClients.length === 0 ? (
                    <div className="empty-state" style={{ padding: '18px 10px' }}>
                      <p>
                        {isSepare
                          ? 'Sin Plan Separe vencidos hoy. ¡Todo al día!'
                          : 'Sin clientes en mora mayor a 7 días.'}
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {overdueClients.map((c) => (
                        <div key={c.id} className="history-item">
                          <div>
                            <div style={{ fontWeight: 700 }}>{c.nombre}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--crimson-ink)' }}>
                              {formatCOP(c.saldoDeuda)}
                              {isSepare && c.separeFechaCompromiso
                                ? ` · Compromiso: ${c.separeFechaCompromiso}`
                                : ` · Hace ${daysSince(c.ultimoFiadoAt || c.updatedAt)} días`}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-wa btn-sm"
                            onClick={onGoToFiados}
                          >
                            {isSepare ? 'Gestionar' : 'Cobrar'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {/* =========================================================
          PILLAR 3: INVENTARIO (Rotación, Stock Bajo, Tallas y Proveedores)
         ========================================================= */}
      {activeSection === 'inventario' && (
        <>
          <div className="daily-strip">
            <div className="strip-card">
              <div className="strip-label">
                {isFood ? 'Insumos / Carta contados' : isModa ? 'Tallas / Referencias' : 'Referencias contadas'}
              </div>
              <div className="strip-value emerald tabular">{inventario.length}</div>
              <div className="strip-sub">
                {hubStats.totalStockUnits.toLocaleString('es-CO')} unidades totales
              </div>
            </div>

            <div
              className="strip-card"
              style={{ cursor: 'pointer' }}
              onClick={onGoToInventario}
              title="Ir a conteo de inventario"
            >
              <div className="strip-label">Alertas por surtir</div>
              <div
                className={`strip-value tabular ${hubStats.invAlertCount > 0 ? 'amber' : 'emerald'}`}
              >
                {hubStats.invAlertCount}
              </div>
              <div className="strip-sub">
                {hubStats.invAlertCount > 0
                  ? 'Debajo del mínimo · Toca para ir a conteo'
                  : 'Sin agotados urgentes hoy'}
              </div>
            </div>

            <div className="strip-card">
              <div className="strip-label">Stock quieto estimado</div>
              <div className="strip-value tabular">{formatCOP(kpis.slowStockValue)}</div>
              <div className="strip-sub">
                {isFood
                  ? `${kpis.slowDishes.length} platos con baja rotación`
                  : `${kpis.highStockLowSales.length} referencias con alta existencia`}
              </div>
            </div>
          </div>

          {isPro ? (
            <section className="panel" style={{ marginTop: 16 }}>
              <div className="panel-header">
                <h3 className="panel-title">
                  <TrendingUp size={18} />
                  {isFood
                    ? 'Semáforo de Cocina: Insumos Críticos vs. Platos por Impulsar'
                    : isModa
                    ? 'Semáforo de Boutique: Tallas Estrella vs. Stock Quieto'
                    : 'Semáforo Inteligente: Ventas vs. Inventario'}
                </h3>
                <span className="plan-pill tier-pro">
                  {isFood ? 'Control cocina' : isModa ? 'Clave para tallas' : 'Clave para surtir'}
                </span>
              </div>
              <div className="panel-body">
                <InventoryVelocityChart
                  vertical={vertical}
                  highSalesLowStock={kpis.highSalesLowStock}
                  highStockLowSales={kpis.highStockLowSales}
                  kitchenLowStock={kitchenStats.lowList}
                  slowDishes={kpis.slowDishes}
                  onGoToInventario={onGoToInventario}
                />
              </div>
            </section>
          ) : (
            <section className="upgrade-tier-showcase pro-teaser" style={{ marginTop: 16 }}>
              <div className="upgrade-tier-head">
                <div>
                  <span className="plan-pill tier-pro" style={{ marginBottom: 6 }}>
                    <Lock size={11} /> SEMÁFORO DE ROTACIÓN EN PLAN PRO ({PLANS.pro.precioSugerido})
                  </span>
                  <h3>Descubre qué se te está agotando y dónde tienes plata quieta</h3>
                  <p>
                    El Plan Pro cruza ventas contra stock para mostrarte qué surtir urgente y qué
                    poner en promoción hoy mismo.
                  </p>
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => requestUpgrade('pro')}
                >
                  <Sparkles size={15} />
                  Activar Plan Pro
                </button>
              </div>
            </section>
          )}

          {isFood && (
            <section className="panel" style={{ marginTop: 16 }}>
              <div className="panel-header">
                <h3 className="panel-title">
                  <UtensilsCrossed size={18} />
                  Salud del Inventario de Insumos
                </h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onGoToInventario}
                >
                  Ir a conteo
                </button>
              </div>
              <div className="panel-body">
                <div className="aging-grid">
                  <div className="aging-box ok">
                    <span>Insumos al día</span>
                    <strong className="tabular">{kitchenStats.ok}</strong>
                  </div>
                  <div className="aging-box warn">
                    <span>Por surtir</span>
                    <strong className="tabular">{kitchenStats.low}</strong>
                  </div>
                  <div className="aging-box" style={{ background: '#f0f9ff', borderColor: '#bae6fd' }}>
                    <span>Total contados</span>
                    <strong className="tabular" style={{ color: 'var(--sky-ink)' }}>
                      {kitchenStats.total}
                    </strong>
                  </div>
                </div>
                <p style={{ margin: '12px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                  {kitchenStats.low > 0
                    ? `Tienes ${kitchenStats.low} insumos por debajo del mínimo. Revisa abajo la sugerencia de pedido por proveedor.`
                    : '¡Excelente control de cocina! Todos tus insumos están abastecidos por encima del mínimo.'}
                </p>
              </div>
            </section>
          )}

          <section className="panel" style={{ marginTop: 16 }}>
            <div className="panel-header">
              <h3 className="panel-title">
                <AlertTriangle size={18} />
                {isFood
                  ? 'Sugerencias de pedido de insumos hoy'
                  : isModa
                  ? 'Prendas y tallas con stock bajo hoy'
                  : 'Sugerencias para surtir hoy'}
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onGoToInventario}
              >
                Ir a conteo
              </button>
            </div>
            <div className="panel-body">
              {lowStockItems.length === 0 ? (
                <div className="empty-state" style={{ padding: '18px 10px' }}>
                  <p>
                    {isFood
                      ? 'Cocina al día: sin alertas urgentes de insumos por debajo del mínimo.'
                      : 'Todo bajo control: sin referencias urgentes por debajo del stock mínimo.'}
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {lowStockItems.map((i) => (
                    <div key={i.id} className="history-item">
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {isFood ? 'Sugerido pedir insumo' : 'Sugerido surtir'}: {i.nombre}
                          {i.talla ? ` (Talla ${i.talla})` : ''}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--amber-ink)' }}>
                          Quedan {i.stock} (mín. {i.stockMinimo})
                          {i.proveedor ? ` · Prov: ${i.proveedor}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onGoToInventario}
                      >
                        {isFood ? 'Ver insumos' : 'Ver conteo'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

      {/* Análisis por Proveedor + Sugerencia de Surtido & Análisis por Talla (Moda) */}
      {(providerStats.length > 0 || sizeStats.length > 0) && (
        <div
          className="charts-grid"
          style={{
            marginTop: 16,
            gridTemplateColumns:
              providerStats.length > 0 && sizeStats.length > 0 ? undefined : '1fr',
          }}
        >
          {providerStats.length > 0 && (
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Truck size={18} color="var(--brand-emerald)" />
                  {isFood
                    ? 'Proveedores de Cocina y Sugerencia de Pedido'
                    : isModa
                    ? 'Proveedores de Confección y Sugerencia de Surtido'
                    : 'Análisis por Proveedor y Sugerencia de Surtido'}
                </h3>
                <span className="plan-pill tier-pro">{providerStats.length} proveedores</span>
              </div>
              <div className="panel-body">
                <div className="provider-analytics-list">
                  {providerStats.map((p) => {
                    const maxRev = Math.max(1, ...providerStats.map((x) => x.ingresos || x.skus));
                    const pct = Math.min(
                      100,
                      Math.round(((p.ingresos > 0 ? p.ingresos : p.skus) / maxRev) * 100)
                    );
                    return (
                      <div key={p.proveedor} className="provider-row-card">
                        <div className="provider-row-top">
                          <div style={{ minWidth: 0 }}>
                            <strong className="provider-row-name">{p.proveedor}</strong>
                            <div className="provider-row-meta">
                              {p.skus} {isFood ? 'insumos' : 'refs'} en conteo · {p.stockTotal} uds actuales
                              {p.unidadesVendidas > 0 ? ` · ${p.unidadesVendidas} uds vendidas` : ''}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            {p.ingresos > 0 && (
                              <div className="tabular" style={{ fontWeight: 900, color: 'var(--brand-emerald-dark)', fontSize: '0.92rem' }}>
                                {formatCOP(p.ingresos)}
                              </div>
                            )}
                            {p.bajos.length > 0 && (
                              <button
                                type="button"
                                className="btn btn-wa btn-sm"
                                style={{ marginTop: 4, padding: '4px 8px', fontSize: '0.72rem' }}
                                onClick={() => {
                                  const lines = [
                                    `Hola *${p.proveedor}* 👋`,
                                    `Te comparto nuestra sugerencia de pedido para *${tienda.nombreNegocio || 'nuestro negocio'}*:`,
                                    '',
                                    ...p.bajos.map(
                                      (b) =>
                                        `• ${b.nombre}${b.talla ? ` (Talla ${b.talla})` : ''}${b.tamano && !b.talla ? ` · ${b.tamano}` : ''} — Quedan ${b.stock}, pedir aprox. ${Math.max(b.stockMinimo * 2, 6)}`
                                    ),
                                    '',
                                    'Quedamos atentos a confirmación y disponibilidad. ¡Gracias!',
                                  ];
                                  openWhatsapp('', lines.join('\n'));
                                }}
                              >
                                <ShoppingCart size={12} />
                                Pedir {p.bajos.length} bajos
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="provider-bar-track">
                          <div className="provider-bar-fill" style={{ width: `${Math.max(8, pct)}%` }} />
                        </div>
                        {p.bajos.length > 0 && (
                          <div className="provider-low-tags">
                            {p.bajos.slice(0, 4).map((b) => (
                              <span key={b.id} className="suggestion-pill">
                                {b.nombre}
                                {b.talla ? ` (${b.talla})` : ''}: quedan {b.stock}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {sizeStats.length > 0 && (
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Shirt size={18} color="var(--brand-emerald)" />
                  Ventas y Conteo por Talla (Ropa y Pijamas)
                </h3>
                <span className="plan-pill tier-top">Rotación por talla</span>
              </div>
              <div className="panel-body">
                {(() => {
                  const totalSoldUnits = Math.max(
                    1,
                    sizeStats.reduce((s, x) => s + x.unidades, 0)
                  );
                  const maxUnits = Math.max(1, ...sizeStats.map((x) => x.unidades || x.stockActual));
                  return (
                    <div className="size-analytics-list">
                      {sizeStats.map((s) => {
                        const share = Math.round((s.unidades / totalSoldUnits) * 100);
                        const barW = Math.max(
                          10,
                          Math.round(((s.unidades > 0 ? s.unidades : s.stockActual) / maxUnits) * 100)
                        );
                        const lowStock = s.stockActual <= 2;
                        return (
                          <div key={s.talla} className="size-analytics-row">
                            <span className="size-analytics-badge">Talla {s.talla}</span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="size-analytics-top">
                                <span>
                                  <strong>{s.unidades} vendidas</strong> ({share}%) ·{' '}
                                  <span style={{ color: lowStock ? 'var(--crimson-ink)' : 'var(--ink-muted)', fontWeight: lowStock ? 800 : 600 }}>
                                    Quedan {s.stockActual} uds{lowStock ? ' ⚠️' : ''}
                                  </span>
                                </span>
                                <strong className="tabular">{formatCOP(s.ingresos)}</strong>
                              </div>
                              <div className="provider-bar-track">
                                <div
                                  className="provider-bar-fill"
                                  style={{
                                    width: `${barW}%`,
                                    background: lowStock
                                      ? 'linear-gradient(90deg, #f59e0b, #dc2626)'
                                      : undefined,
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </section>
          )}
        </div>
      )}
        </>
      )}

      {/* =========================================================
          PILLAR 4: AUDITORÍA (Cierres de Caja, Operadores, Últimas 10 Ventas y Borrado)
         ========================================================= */}
      {activeSection === 'auditoria' && (
        <>
          <div className="audit-actions-strip">
            <div style={{ minWidth: 0 }}>
              <strong>Control de Caja y Transacciones</strong>
              <span>
                Audita cierres, revisa tus últimas ventas o borra 1, varias, un día o un corte de días.
              </span>
            </div>
            <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onOpenCierreModal}
              >
                <Lock size={14} />
                Cerrar Caja
              </button>
              {onDeleteTransactions &&
                (ventas.length > 0 || movimientos.length > 0 || cierres.length > 0) && (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => setDeleteModalState({ open: true, initialSaleId: null })}
                    title="Borrar 1 transacción, varias, un día completo o un corte de días"
                  >
                    <Trash2 size={14} />
                    Borrar transacciones
                  </button>
                )}
            </div>
          </div>

      {/* Owner Daily Audit & Cash Close History */}
      <AuditoriaPanel
        tienda={tienda}
        ventas={ventas}
        movimientos={movimientos}
        cierres={cierres}
        onOpenCierreModal={onOpenCierreModal}
      />

      {/* Redesigned Recent Sales Log (Strictly Last 10 — Organized Scannable Cards) */}
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 className="panel-title">
              {isFood ? 'Últimos 10 Pedidos' : 'Últimas 10 Ventas'}
            </h3>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 2 }}>
              Mostrando {filteredRecentSales.length} de {filteredSales.length} en {activePeriodLabel}
            </div>
          </div>
          <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            {(
              [
                { id: 'todos', label: 'Todas' },
                { id: 'efectivo', label: 'Efectivo' },
                { id: 'transferencia', label: 'Nequi / Transf.' },
                ...(vMeta.creditMode !== 'none'
                  ? [{ id: 'fiado' as const, label: vMeta.labels.fiadoMethod || 'Fiado' }]
                  : []),
              ] as { id: 'todos' | MetodoPago; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip ${recentMethodFilter === opt.id ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                onClick={() => setRecentMethodFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
            {onDeleteTransactions && ventas.length > 0 && (
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                onClick={() => setDeleteModalState({ open: true, initialSaleId: null })}
                title="Borrar varias transacciones, un día o un corte de días"
              >
                <Trash2 size={13} />
                Borrar varias / días
              </button>
            )}
          </div>
        </div>
        <div className="panel-body">
          {filteredRecentSales.length === 0 ? (
            <div className="empty-state" style={{ padding: '22px 10px' }}>
              <p>No hay ventas con este filtro en el período seleccionado.</p>
            </div>
          ) : (
            <div className="recent-sales-grid">
              {filteredRecentSales.map((v, idx) => {
                const methodLabel =
                  v.metodoPago === 'efectivo'
                    ? 'Efectivo'
                    : v.metodoPago === 'transferencia'
                    ? 'Nequi / Transf.'
                    : vMeta.creditMode === 'separe'
                    ? 'Plan Separe'
                    : 'Fiado';
                const totalUnits = v.items.reduce((s, it) => s + it.cantidad, 0);
                return (
                  <article key={v.id} className="recent-sale-card">
                    <div className="recent-sale-head">
                      <div className="recent-sale-meta">
                        <span className="recent-sale-index">#{idx + 1}</span>
                        <span className="recent-sale-date">{formatShortDateTime(v.createdAt)}</span>
                        <span
                          className={`mora-badge ${
                            v.metodoPago === 'fiado'
                              ? 'warn'
                              : v.metodoPago === 'efectivo'
                              ? 'ok'
                              : ''
                          }`}
                        >
                          {methodLabel}
                        </span>
                      </div>
                      <div className="recent-sale-total tabular">{formatCOP(v.total)}</div>
                    </div>

                    <div className="recent-sale-client-row">
                      <div>
                        <strong>{v.clienteNombre || 'Cliente mostrador'}</strong>
                        {v.clienteWhatsapp && (
                          <span className="recent-sale-phone"> · +{v.clienteWhatsapp}</span>
                        )}
                      </div>
                      <div className="recent-sale-operator">
                        {v.operadorNombre ? `Atendió: ${v.operadorNombre}` : ''} · {totalUnits}{' '}
                        {totalUnits === 1 ? 'ud' : 'uds'}
                      </div>
                    </div>

                    {v.nota && <div className="recent-sale-note">{v.nota}</div>}

                    <div className="recent-sale-items">
                      {v.items.map((it, itemIdx) => (
                        <span key={`${v.id}-${itemIdx}`} className="recent-sale-item-pill">
                          <strong>{it.cantidad}x</strong> {it.nombre}
                          <em className="tabular">{formatCOP(it.subtotal)}</em>
                        </span>
                      ))}
                    </div>

                    <div className="recent-sale-actions">
                      {(() => {
                        const isSaleSepare =
                          vMeta.creditMode === 'separe' && v.metodoPago === 'fiado';
                        const linkedCliente = clientes.find(
                          (c) =>
                            (v.clienteId && c.id === v.clienteId) ||
                            (v.clienteWhatsapp && c.whatsapp === v.clienteWhatsapp)
                        );
                        const initialAbonoMov = isSaleSepare
                          ? movimientos.find((m) => m.tipo === 'abono' && m.ventaId === v.id)
                          : undefined;
                        const parsedNotaAbono = (() => {
                          const match = (v.nota || '').match(/Separó\s*\$?\s*([\d.,]+)/i);
                          if (!match) return 0;
                          return Number(match[1].replace(/[^\d]/g, '')) || 0;
                        })();
                        const parsedNotaFecha = (() => {
                          const match = (v.nota || '').match(/Compromiso\s+(\d{4}-\d{2}-\d{2})/i);
                          return match ? match[1] : '';
                        })();
                        const separeAbonoVal =
                          initialAbonoMov?.monto ??
                          (parsedNotaAbono > 0
                            ? parsedNotaAbono
                            : linkedCliente?.separeAbonado || 0);
                        const separeSaldoVal =
                          typeof linkedCliente?.saldoDeuda === 'number'
                            ? linkedCliente.saldoDeuda
                            : Math.max(0, v.total - separeAbonoVal);
                        const separeFechaVal =
                          parsedNotaFecha || linkedCliente?.separeFechaCompromiso || undefined;
                        const saleSepareInfo = isSaleSepare
                          ? {
                              producto: v.items
                                .map((it) => `${it.cantidad}x ${it.nombre}`)
                                .join(', '),
                              totalPrenda: v.total,
                              abonoInicial: separeAbonoVal,
                              saldoRestante: separeSaldoVal,
                              fechaCompromiso: separeFechaVal,
                            }
                          : undefined;

                        return (
                          <>
                            <button
                              type="button"
                              className="btn btn-wa btn-sm"
                              title="Enviar comprobante por WhatsApp acompañado de Ticket PDF"
                              onClick={async () => {
                                const msg = buildSaleReceiptMessage({
                                  tienda,
                                  clienteNombre: v.clienteNombre,
                                  items: v.items,
                                  total: v.total,
                                  metodoPago: v.metodoPago,
                                  saldoFiadoActual: linkedCliente?.saldoDeuda,
                                  separeInfo: saleSepareInfo,
                                  fechaIso: v.createdAt,
                                  operadorNombre: v.operadorNombre,
                                  includePdfNote: true,
                                });
                                try {
                                  const { blob, filename } = await generateSaleTicketPdfBlob({
                                    tienda,
                                    clienteNombre: v.clienteNombre,
                                    clienteWhatsapp: v.clienteWhatsapp,
                                    items: v.items,
                                    total: v.total,
                                    metodoPago: v.metodoPago,
                                    saldoFiadoActual: linkedCliente?.saldoDeuda,
                                    separeInfo: saleSepareInfo,
                                    fechaIso: v.createdAt,
                                    operadorNombre: v.operadorNombre,
                                    nota: v.nota,
                                  });
                                  await deliverTicketPdfAndWhatsapp({
                                    blob,
                                    filename,
                                    title: `${isSaleSepare ? 'Plan Separe' : 'Ticket'} · ${tienda.nombreNegocio || 'APPTIENDO'}`,
                                    phone: v.clienteWhatsapp,
                                    message: msg,
                                    summaryLabel: `${v.clienteNombre} · ${formatCOP(v.total)}`,
                                    tryNativeFirst: true,
                                  });
                                } catch {
                                  openWhatsapp(v.clienteWhatsapp, msg);
                                }
                              }}
                            >
                              <MessageCircle size={14} />
                              Enviar WA + PDF
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              title="Descargar Ticket PDF (80 mm)"
                              onClick={async () => {
                                const { blob, filename } = await generateSaleTicketPdfBlob({
                                  tienda,
                                  clienteNombre: v.clienteNombre,
                                  clienteWhatsapp: v.clienteWhatsapp,
                                  items: v.items,
                                  total: v.total,
                                  metodoPago: v.metodoPago,
                                  saldoFiadoActual: linkedCliente?.saldoDeuda,
                                  separeInfo: saleSepareInfo,
                                  fechaIso: v.createdAt,
                                  operadorNombre: v.operadorNombre,
                                  nota: v.nota,
                                });
                                triggerTicketPdfDownload(blob, filename);
                              }}
                            >
                              <FileText size={14} />
                              Ticket PDF
                            </button>
                            {onDeleteTransactions && (
                              <button
                                type="button"
                                className="btn btn-danger-outline btn-sm"
                                title="Borrar esta transacción"
                                onClick={() =>
                                  setDeleteModalState({ open: true, initialSaleId: v.id })
                                }
                              >
                                <Trash2 size={14} />
                                Borrar
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
        </>
      )}

      {deleteModalState.open && onDeleteTransactions && (
        <DeleteTransactionsModal
          vertical={vertical}
          ventas={ventas}
          movimientos={movimientos}
          cierres={cierres}
          initialSaleId={deleteModalState.initialSaleId}
          onConfirmDelete={onDeleteTransactions}
          onClose={() => setDeleteModalState({ open: false, initialSaleId: null })}
        />
      )}
    </div>
  );
};
