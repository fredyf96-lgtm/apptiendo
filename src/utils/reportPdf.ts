import type { ProductoInventario, TiendaConfig, Venta } from '../types';
import { getVerticalMeta } from '../config/verticals';
import type {
  BrandStat,
  CategoryStat,
  DailyPoint,
  ServiceChannelStat,
  SlotStat,
  VelocityItem,
} from '../components/ProCharts';
import { formatCOP, formatShortDateTime } from './format';
import { openWhatsapp } from './whatsapp';

export type ReportPeriodKey = 'hoy' | '7d' | '15d' | '30d' | 'todo' | 'custom';

export interface SizeStatPdf {
  talla: string;
  ingresos: number;
  unidades: number;
  stockActual: number;
}

export interface SalesDashboardPdfPayload {
  period: ReportPeriodKey;
  periodLabel: string;
  tienda: TiendaConfig;
  totalVentas: number;
  numVentas: number;
  unidadesVendidas: number;
  recaudoInmediato: number;
  ticketPromedio: number;
  efectivo: number;
  transferencia: number;
  fiado: number;
  carteraTotal: number;
  clientesConFiado: number;
  carteraAging: { sana: number; atencion: number; mora: number };
  dailyPoints: DailyPoint[];
  byCategory: CategoryStat[];
  byBrand?: BrandStat[];
  serviceChannels?: ServiceChannelStat[];
  sizeStats?: SizeStatPdf[];
  kitchenLowStock?: ProductoInventario[];
  highSalesLowStock?: VelocityItem[];
  topProducts: { nombre: string; unidades: number; ingresos: number }[];
  slotCounts: SlotStat[];
  recentSales: Venta[];
}

function safeText(str: string, max = 48): string {
  const clean = (str || '')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function shortMoney(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${Math.round(val / 1_000)}k`;
  return `$${Math.round(val)}`;
}

function slugifyFile(name: string): string {
  return (
    (name || 'mi-negocio')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'MiNegocio'
  );
}

export async function generateSalesDashboardPdfBlob(
  data: SalesDashboardPdfPayload
): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const vMeta = getVerticalMeta(data.tienda.rubro);
  const isFood = vMeta.usesKitchenIngredients;
  const isModa = vMeta.id === 'moda';
  const hasCredit = vMeta.creditMode !== 'none';
  const isSepare = vMeta.creditMode === 'separe';

  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2;

  const storeName = safeText(data.tienda.nombreNegocio || 'MI NEGOCIO', 40).toUpperCase();
  const city = safeText(data.tienda.ciudad || 'Colombia', 28);
  const nowStr = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());

  // ---------- HEADER BANNER ----------
  doc.setFillColor(15, 61, 46); // Deep brand emerald
  doc.rect(0, 0, pageW, 34, 'F');

  doc.setFillColor(16, 185, 129); // Accent strip
  doc.rect(0, 34, pageW, 1.6, 'F');

  // Period pill on right of header (measured first so storeName never collides)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const pillText = safeText(`PERIODO: ${data.periodLabel.toUpperCase()}`, 30);
  const pillW = Math.min(68, Math.max(46, doc.getTextWidth(pillText) + 10));
  const maxStoreW = contentW - pillW - 6;

  doc.setTextColor(134, 239, 172);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    safeText(`APPTIENDO  |  DASHBOARD ${vMeta.nombreCorto.toUpperCase()}`, 52),
    margin,
    10.5
  );

  doc.setTextColor(255, 255, 255);
  let titleSize = 16.5;
  doc.setFontSize(titleSize);
  while (titleSize > 10.5 && doc.getTextWidth(storeName) > maxStoreW) {
    titleSize -= 1;
    doc.setFontSize(titleSize);
  }
  doc.text(storeName, margin, 19.5, { maxWidth: maxStoreW });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(210, 238, 224);
  const metaLine = [
    city,
    data.tienda.whatsappTienda ? `WhatsApp: +${data.tienda.whatsappTienda}` : '',
    `Generado: ${nowStr}`,
  ]
    .filter(Boolean)
    .join('   ·   ');
  doc.text(safeText(metaLine, 92), margin, 27.5, { maxWidth: contentW });

  doc.setFillColor(245, 158, 11);
  doc.roundedRect(pageW - margin - pillW, 10, pillW, 9, 4.5, 4.5, 'F');
  doc.setTextColor(19, 37, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(pillText, pageW - margin - pillW / 2, 15.8, { align: 'center' });

  let y = 41;

  // ---------- 4 EXECUTIVE KPI CARDS (Vertical-tailored) ----------
  const cardGap = 3.5;
  const cardW = (contentW - cardGap * 3) / 4;
  const cardH = 24;
  const cashPct =
    data.totalVentas > 0 ? Math.round((data.recaudoInmediato / data.totalVentas) * 100) : 0;
  const efectPct =
    data.totalVentas > 0 ? Math.round((data.efectivo / data.totalVentas) * 100) : 0;
  const kitchenAlertsCount = (data.kitchenLowStock || []).length;

  const kpiCards = [
    {
      label: 'VENTAS DEL PERÍODO',
      value: formatCOP(data.totalVentas),
      sub: isFood
        ? `${data.numVentas} pedidos · ${data.unidadesVendidas} platos`
        : isModa
        ? `${data.numVentas} ventas · ${data.unidadesVendidas} prendas`
        : `${data.numVentas} tickets · ${data.unidadesVendidas} uds`,
      accent: [15, 110, 79] as [number, number, number],
    },
    isFood
      ? {
          label: 'EFECTIVO EN CAJA',
          value: formatCOP(data.efectivo),
          sub: `${efectPct}% Efectivo · ${100 - efectPct}% Nequi`,
          accent: [2, 132, 199] as [number, number, number],
        }
      : {
          label: 'RECAUDO INMEDIATO',
          value: formatCOP(data.recaudoInmediato),
          sub: `${cashPct}% Efectivo + Nequi`,
          accent: [2, 132, 199] as [number, number, number],
        },
    {
      label: isFood ? 'PEDIDO PROMEDIO' : 'TICKET PROMEDIO',
      value: formatCOP(data.ticketPromedio),
      sub: isFood ? 'Promedio por orden' : 'Promedio por cliente',
      accent: [71, 85, 105] as [number, number, number],
    },
    isFood
      ? {
          label: 'INSUMOS EN ALERTA',
          value: `${kitchenAlertsCount} bajos`,
          sub: kitchenAlertsCount > 0 ? 'Revisar pedido cocina' : 'Cocina abastecida',
          accent: (kitchenAlertsCount > 0 ? [185, 28, 28] : [15, 110, 79]) as [number, number, number],
        }
      : isSepare
      ? {
          label: 'PLAN SEPARE POR COBRAR',
          value: formatCOP(data.carteraTotal),
          sub: `${data.clientesConFiado} separes activos`,
          accent: [217, 119, 6] as [number, number, number],
        }
      : {
          label: 'CARTERA POR COBRAR',
          value: formatCOP(data.carteraTotal),
          sub: `${data.clientesConFiado} clientes con fiado`,
          accent: [217, 119, 6] as [number, number, number],
        },
  ];

  kpiCards.forEach((c, idx) => {
    const x = margin + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 249);
    doc.setDrawColor(220, 230, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFillColor(c.accent[0], c.accent[1], c.accent[2]);
    doc.roundedRect(x, y, cardW, 2.2, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 119, 110);
    doc.text(c.label, x + 3, y + 7.2);

    doc.setFontSize(11.8);
    doc.setTextColor(19, 37, 30);
    doc.text(c.value, x + 3, y + 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(90, 108, 100);
    doc.text(safeText(c.sub, 28), x + 3, y + 20.6);
  });

  y += cardH + 6;

  // ---------- DAILY SALES BAR CHART (VECTOR) ----------
  const chartBoxH = 58;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 230, 225);
  doc.roundedRect(margin, y, contentW, chartBoxH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(19, 37, 30);
  doc.text(`Evolución Diaria de Ventas (${data.dailyPoints.length} días)`, margin + 4, y + 7.5);

  const metaDiaria = data.tienda.metaDiaria || 0;
  if (metaDiaria > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(2, 132, 199);
    doc.text(`Meta diaria: ${formatCOP(metaDiaria)}`, pageW - margin - 4, y + 7.5, {
      align: 'right',
    });
  }

  const plotX = margin + 16;
  const plotY = y + 14;
  const plotW = contentW - 21;
  const plotH = 33;

  const days = data.dailyPoints;
  const maxVal = Math.max(
    10000,
    ...days.map((d) => d.total),
    metaDiaria > 0 ? metaDiaria * 1.1 : 0
  );

  // Horizontal grid lines
  [0, 0.5, 1].forEach((frac) => {
    const gy = plotY + plotH * (1 - frac);
    doc.setDrawColor(232, 238, 235);
    doc.setLineWidth(0.25);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(120, 135, 128);
    doc.text(shortMoney(Math.round(maxVal * frac)), plotX - 2, gy + 1.8, { align: 'right' });
  });

  // Goal line
  if (metaDiaria > 0 && metaDiaria <= maxVal) {
    const goalY = plotY + plotH - (metaDiaria / maxVal) * plotH;
    doc.setDrawColor(2, 132, 199);
    doc.setLineWidth(0.4);
    if (
      typeof (doc as unknown as { setLineDashPattern?: (a: number[], b: number) => void })
        .setLineDashPattern === 'function'
    ) {
      (doc as unknown as { setLineDashPattern: (a: number[], b: number) => void }).setLineDashPattern(
        [2, 2],
        0
      );
    }
    doc.line(plotX, goalY, plotX + plotW, goalY);
    if (
      typeof (doc as unknown as { setLineDashPattern?: (a: number[], b: number) => void })
        .setLineDashPattern === 'function'
    ) {
      (doc as unknown as { setLineDashPattern: (a: number[], b: number) => void }).setLineDashPattern(
        [],
        0
      );
    }
  }

  // Bars
  const slotW = plotW / Math.max(1, days.length);
  const barW = Math.min(11, Math.max(4.5, slotW * 0.58));

  days.forEach((d, idx) => {
    const cx = plotX + idx * slotW + slotW / 2;
    const h = Math.max(d.total > 0 ? 1.8 : 0.6, (d.total / maxVal) * plotH);
    const by = plotY + plotH - h;

    if (d.isToday) {
      doc.setFillColor(5, 150, 105);
    } else {
      doc.setFillColor(16, 185, 129);
    }
    doc.roundedRect(cx - barW / 2, by, barW, h, 1.2, 1.2, 'F');

    if ((days.length <= 7 || d.isToday) && d.total > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(15, 110, 79);
      doc.text(shortMoney(d.total), cx, Math.max(plotY - 1, by - 1.5), { align: 'center' });
    }

    doc.setFont('helvetica', d.isToday ? 'bold' : 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(d.isToday ? 15 : 95, d.isToday ? 110 : 112, d.isToday ? 79 : 104);
    doc.text(safeText(d.label, 6), cx, plotY + plotH + 4.8, { align: 'center' });
  });

  y += chartBoxH + 5;

  // ---------- MID TWO-COLUMN: PAYMENT MIX + PEAK HOURS ----------
  const halfGap = 4;
  const halfW = (contentW - halfGap) / 2;
  const midH = 44;

  // Left box: Payment Mix
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 230, 225);
  doc.roundedRect(margin, y, halfW, midH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(19, 37, 30);
  doc.text('¿Cómo te pagaron?', margin + 4, y + 7.2);

  const effectiveFiado = hasCredit ? data.fiado : 0;
  const payTotal = Math.max(1, data.efectivo + data.transferencia + effectiveFiado);
  const barX = margin + 4;
  const barY = y + 11;
  const barFullW = halfW - 8;
  const barH = 5;

  doc.setFillColor(235, 240, 238);
  doc.roundedRect(barX, barY, barFullW, barH, 2.5, 2.5, 'F');

  const efW = (data.efectivo / payTotal) * barFullW;
  const trW = (data.transferencia / payTotal) * barFullW;
  const fiW = (effectiveFiado / payTotal) * barFullW;

  if (efW > 0.5) {
    doc.setFillColor(15, 110, 79);
    doc.rect(barX, barY, efW, barH, 'F');
  }
  if (trW > 0.5) {
    doc.setFillColor(2, 132, 199);
    doc.rect(barX + efW, barY, trW, barH, 'F');
  }
  if (hasCredit && fiW > 0.5) {
    doc.setFillColor(217, 119, 6);
    doc.rect(barX + efW + trW, barY, fiW, barH, 'F');
  }

  const payRows = [
    { label: 'Efectivo en caja', val: data.efectivo, color: [15, 110, 79] as [number, number, number] },
    { label: 'Nequi / Transf.', val: data.transferencia, color: [2, 132, 199] as [number, number, number] },
    ...(hasCredit
      ? [
          {
            label: isSepare ? 'Plan Separe' : 'Fiado (Cartera)',
            val: effectiveFiado,
            color: [217, 119, 6] as [number, number, number],
          },
        ]
      : []),
  ];

  payRows.forEach((pr, idx) => {
    const ry = y + (hasCredit ? 22.5 : 24.5) + idx * (hasCredit ? 6.8 : 8.5);
    const pct = data.totalVentas > 0 ? Math.round((pr.val / data.totalVentas) * 100) : 0;
    doc.setFillColor(pr.color[0], pr.color[1], pr.color[2]);
    doc.circle(margin + 5.5, ry - 1.2, 1.5, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(45, 62, 54);
    doc.text(pr.label, margin + 9, ry);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(19, 37, 30);
    doc.text(`${formatCOP(pr.val)} (${pct}%)`, margin + halfW - 4, ry, { align: 'right' });
  });

  // Right box: Peak Hours
  const rightX = margin + halfW + halfGap;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 230, 225);
  doc.roundedRect(rightX, y, halfW, midH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(19, 37, 30);
  doc.text(
    isFood ? 'Horarios Pico de Cocina' : 'Horarios de Mayor Movimiento',
    rightX + 4,
    y + 7.2
  );

  const maxSlot = Math.max(1, ...data.slotCounts.map((s) => s.ventas));
  const peakIdx = data.slotCounts.reduce(
    (best, s, i) => (s.ventas > data.slotCounts[best].ventas ? i : best),
    0
  );

  data.slotCounts.forEach((slot, idx) => {
    const sy = y + 14.5 + idx * 7.2;
    const isPeak = idx === peakIdx && slot.ventas > 0;
    const pctW = Math.max(2, (slot.ventas / maxSlot) * (halfW - 46));
    doc.setFont('helvetica', isPeak ? 'bold' : 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(isPeak ? 180 : 60, isPeak ? 83 : 75, isPeak ? 9 : 68);
    const shortTitle = slot.label.split(' (')[0] + (isPeak ? ' *' : '');
    doc.text(shortTitle, rightX + 4, sy);

    doc.setFillColor(238, 243, 240);
    doc.roundedRect(rightX + 24, sy - 2.6, halfW - 46, 3.2, 1.5, 1.5, 'F');
    doc.setFillColor(isPeak ? 245 : 2, isPeak ? 158 : 132, isPeak ? 11 : 199);
    doc.roundedRect(rightX + 24, sy - 2.6, pctW, 3.2, 1.5, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(19, 37, 30);
    doc.text(`${shortMoney(slot.ventas)} (${slot.tickets})`, rightX + halfW - 4, sy, {
      align: 'right',
    });
  });

  y += midH + 5;

  // ---------- LOWER TWO-COLUMN: CATEGORIES + TOP PRODUCTS/DISHES ----------
  const lowH = 58;

  // Left: Top Categories
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 230, 225);
  doc.roundedRect(margin, y, halfW, lowH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(19, 37, 30);
  doc.text(
    isFood
      ? 'Top Categorías de la Carta'
      : isModa
      ? 'Top Líneas de Ropa y Pijamas'
      : 'Top Categorías por Ventas',
    margin + 4,
    y + 7.2
  );

  const cats = data.byCategory.slice(0, 5);
  const maxCat = Math.max(1, ...cats.map((c) => c.ingresos));
  const totalCat = Math.max(1, cats.reduce((a, b) => a + b.ingresos, 0));

  if (cats.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 135, 128);
    doc.text('Sin ventas registradas en este período.', margin + 4, y + 18);
  } else {
    cats.forEach((cat, idx) => {
      const cy = y + 14.5 + idx * 8.6;
      const share = Math.round((cat.ingresos / totalCat) * 100);
      const fillW = Math.max(3, (cat.ingresos / maxCat) * (halfW - 8));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(19, 37, 30);
      doc.text(safeText(`${idx + 1}. ${cat.categoria}`, 24), margin + 4, cy);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 110, 79);
      doc.text(`${formatCOP(cat.ingresos)} (${share}%)`, margin + halfW - 4, cy, {
        align: 'right',
      });

      doc.setFillColor(236, 242, 239);
      doc.roundedRect(margin + 4, cy + 1.5, halfW - 8, 2.6, 1.2, 1.2, 'F');
      doc.setFillColor(15, 110, 79);
      doc.roundedRect(margin + 4, cy + 1.5, fillW, 2.6, 1.2, 1.2, 'F');
    });
  }

  // Right: Top 6 Products / Dishes / Garments
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 230, 225);
  doc.roundedRect(rightX, y, halfW, lowH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(19, 37, 30);
  doc.text(
    isFood
      ? 'Platos Más Pedidos'
      : isModa
      ? 'Prendas Más Vendidas'
      : 'Productos Más Vendidos',
    rightX + 4,
    y + 7.2
  );

  const prods = data.topProducts.slice(0, 6);
  if (prods.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 135, 128);
    doc.text('Sin registros en este período.', rightX + 4, y + 18);
  } else {
    prods.forEach((p, idx) => {
      const py = y + 14.5 + idx * 7.2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(19, 37, 30);
      doc.text(safeText(`${idx + 1}. ${p.nombre}`, 31), rightX + 4, py);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 118, 110);
      doc.text(`${p.unidades} ${isFood ? 'ped' : 'uds'}`, rightX + halfW - 22, py, {
        align: 'right',
      });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 110, 79);
      doc.text(formatCOP(p.ingresos), rightX + halfW - 4, py, { align: 'right' });
    });
  }

  y += lowH + 5;

  // ---------- BOTTOM STRIP PAGE 1: SERVICE CHANNELS (FOOD) OR CARTERA / SEPARE AGING ----------
  const agingH = 20;
  doc.setFillColor(248, 250, 249);
  doc.setDrawColor(220, 230, 225);
  doc.roundedRect(margin, y, contentW, agingH, 3, 3, 'FD');

  if (isFood) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(19, 37, 30);
    doc.text('Canales de Atención del Período (Operación 100% Contado):', margin + 4, y + 6.5);

    const channels = (data.serviceChannels || []).slice(0, 3);
    const chColW = (contentW - 8) / Math.max(1, channels.length || 1);
    if (channels.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(90, 108, 100);
      doc.text('Sin pedidos registrados en este período.', margin + 4, y + 14.5);
    } else {
      channels.forEach((ch, idx) => {
        const ax = margin + 4 + idx * chColW;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.3);
        doc.setTextColor(90, 108, 100);
        doc.text(safeText(`${ch.canal} (${ch.pedidos} pedidos)`, 32), ax, y + 12.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 110, 79);
        doc.text(formatCOP(ch.ingresos), ax, y + 17.2);
      });
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(19, 37, 30);
    doc.text(
      isSepare ? 'Salud de Plan Separe:' : 'Salud de Cartera Fiada:',
      margin + 4,
      y + 6.5
    );

    const agingCols = [
      { label: 'Al día (0–3 días)', val: data.carteraAging.sana, color: [15, 110, 79] as [number, number, number] },
      { label: 'Atención (4–6 días)', val: data.carteraAging.atencion, color: [180, 83, 9] as [number, number, number] },
      {
        label: isSepare ? 'Seguimiento (+7d / vencido)' : 'En mora (+7 días)',
        val: data.carteraAging.mora,
        color: [185, 28, 28] as [number, number, number],
      },
    ];
    const aColW = (contentW - 8) / 3;
    agingCols.forEach((ac, idx) => {
      const ax = margin + 4 + idx * aColW;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(90, 108, 100);
      doc.text(ac.label, ax, y + 12.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(ac.color[0], ac.color[1], ac.color[2]);
      doc.text(formatCOP(ac.val), ax, y + 17.2);
    });
  }

  // Page 1 footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(135, 150, 142);
  doc.text(
    `APPTIENDO · Reporte ${vMeta.nombreCorto} de ${storeName} · Página 1`,
    pageW / 2,
    pageH - 7,
    { align: 'center' }
  );

  // ---------- PAGE 2: VERTICAL-SPECIFIC DETAIL + ÚLTIMAS 10 VENTAS ----------
  const last10 = data.recentSales.slice(0, 10);
  const topBrands = (data.byBrand || []).slice(0, 5);
  const topSizes = (data.sizeStats || []).slice(0, 5);
  const kitchenAlerts = (data.kitchenLowStock || []).slice(0, 5);
  const urgentStock = (data.highSalesLowStock || []).slice(0, 5);
  const channels = (data.serviceChannels || []).slice(0, 5);

  const hasDetailBoxes = isFood
    ? channels.length > 0 || kitchenAlerts.length > 0
    : isModa
    ? topSizes.length > 0 || topBrands.length > 0 || urgentStock.length > 0
    : topBrands.length > 0 || urgentStock.length > 0;

  if (last10.length > 0 || hasDetailBoxes) {
    doc.addPage();
    doc.setFillColor(15, 61, 46);
    doc.rect(0, 0, pageW, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`DETALLE COMERCIAL · ${storeName}`, margin, 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(180, 232, 205);
    doc.text(`Filtro: ${data.periodLabel}`, pageW - margin, 12.5, { align: 'right' });

    let ty = 26;

    if (hasDetailBoxes) {
      const boxH = 48;
      // LEFT BOX (Food: Canales de Servicio | Moda: Curva por Talla | Tienda: Top Marcas)
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(220, 230, 225);
      doc.roundedRect(margin, ty, halfW, boxH, 3, 3, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(19, 37, 30);

      if (isFood) {
        doc.text('Canales de Pedido', margin + 4, ty + 6.8);
        const maxC = Math.max(1, ...channels.map((c) => c.ingresos));
        channels.forEach((c, idx) => {
          const by = ty + 13.5 + idx * 6.8;
          const bw = Math.max(4, (c.ingresos / maxC) * (halfW - 44));
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(19, 37, 30);
          doc.text(safeText(`${idx + 1}. ${c.canal}`, 18), margin + 4, by);
          doc.setFillColor(232, 242, 248);
          doc.roundedRect(margin + 36, by - 2.4, halfW - 60, 2.8, 1.2, 1.2, 'F');
          doc.setFillColor(2, 132, 199);
          doc.roundedRect(margin + 36, by - 2.4, Math.min(halfW - 60, bw), 2.8, 1.2, 1.2, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(3, 105, 161);
          doc.text(formatCOP(c.ingresos), margin + halfW - 4, by, { align: 'right' });
        });
      } else if (isModa && topSizes.length > 0) {
        doc.text('Ventas y Conteo por Talla', margin + 4, ty + 6.8);
        const maxS = Math.max(1, ...topSizes.map((s) => s.unidades || s.stockActual));
        topSizes.forEach((s, idx) => {
          const by = ty + 13.5 + idx * 6.8;
          const bw = Math.max(4, ((s.unidades || s.stockActual) / maxS) * (halfW - 52));
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(19, 37, 30);
          doc.text(`Talla ${s.talla}`, margin + 4, by);
          doc.setFillColor(232, 242, 248);
          doc.roundedRect(margin + 24, by - 2.4, halfW - 54, 2.8, 1.2, 1.2, 'F');
          doc.setFillColor(15, 110, 79);
          doc.roundedRect(margin + 24, by - 2.4, Math.min(halfW - 54, bw), 2.8, 1.2, 1.2, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 110, 79);
          doc.text(`${s.unidades} vend · Stock ${s.stockActual}`, margin + halfW - 4, by, {
            align: 'right',
          });
        });
      } else {
        doc.text(isModa ? 'Top Marcas de Moda' : 'Top Marcas Más Vendidas', margin + 4, ty + 6.8);
        const maxB = Math.max(1, ...topBrands.map((b) => b.ingresos));
        topBrands.forEach((b, idx) => {
          const by = ty + 13.5 + idx * 6.8;
          const bw = Math.max(4, (b.ingresos / maxB) * (halfW - 44));
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(19, 37, 30);
          doc.text(safeText(`${idx + 1}. ${b.marca}`, 18), margin + 4, by);
          doc.setFillColor(232, 242, 248);
          doc.roundedRect(margin + 36, by - 2.4, halfW - 60, 2.8, 1.2, 1.2, 'F');
          doc.setFillColor(2, 132, 199);
          doc.roundedRect(margin + 36, by - 2.4, Math.min(halfW - 60, bw), 2.8, 1.2, 1.2, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(3, 105, 161);
          doc.text(formatCOP(b.ingresos), margin + halfW - 4, by, { align: 'right' });
        });
      }

      // RIGHT BOX (Food: Insumos por Surtir | Moda: Tallas por Reponer | Tienda: Urgentes por Surtir)
      doc.setFillColor(255, 248, 248);
      doc.setDrawColor(252, 210, 210);
      doc.roundedRect(rightX, ty, halfW, boxH, 3, 3, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(153, 27, 27);
      doc.text(
        isFood
          ? 'Insumos de Cocina en Alerta (Surtir)'
          : isModa
          ? 'Tallas Estrella por Reponer'
          : 'Mayor Venta / Menor Inventario (Surtir)',
        rightX + 4,
        ty + 6.8
      );

      if (isFood) {
        if (kitchenAlerts.length === 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6);
          doc.setTextColor(90, 108, 100);
          doc.text('Cocina al día: todos los insumos están sobre el mínimo.', rightX + 4, ty + 16);
        } else {
          kitchenAlerts.forEach((ins, idx) => {
            const uy = ty + 13.5 + idx * 6.8;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.2);
            doc.setTextColor(19, 37, 30);
            doc.text(safeText(ins.nombre, 27), rightX + 4, uy);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(185, 28, 28);
            doc.text(`Quedan ${ins.stock} / mín. ${ins.stockMinimo}`, rightX + halfW - 4, uy, {
              align: 'right',
            });
          });
        }
      } else if (urgentStock.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(90, 108, 100);
        doc.text(
          isModa ? 'Tus prendas y tallas estrella tienen buen stock.' : 'Tus productos estrella tienen buen stock.',
          rightX + 4,
          ty + 16
        );
      } else {
        urgentStock.forEach((u, idx) => {
          const uy = ty + 13.5 + idx * 6.8;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(19, 37, 30);
          const label = u.talla ? `${u.nombre} (${u.talla})` : u.nombre;
          doc.text(safeText(label, 27), rightX + 4, uy);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(185, 28, 28);
          doc.text(
            `Vendido ${u.vendidosPeriodo} · Quedan ${u.stock}`,
            rightX + halfW - 4,
            uy,
            { align: 'right' }
          );
        });
      }

      ty += boxH + 7;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(19, 37, 30);
    doc.text(
      isFood ? 'Últimos 10 Pedidos del Período' : 'Últimas 10 Ventas del Período',
      margin,
      ty
    );
    ty += 4;

    // Table Header
    doc.setFillColor(240, 246, 243);
    doc.rect(margin, ty, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(60, 78, 70);
    doc.text('FECHA', margin + 3, ty + 5.2);
    doc.text('CLIENTE', margin + 31, ty + 5.2);
    doc.text(isFood ? 'PLATOS / PEDIDO' : isModa ? 'PRENDAS' : 'PRODUCTOS', margin + 68, ty + 5.2);
    doc.text('PAGO', margin + 144, ty + 5.2);
    doc.text('TOTAL', pageW - margin - 3, ty + 5.2, { align: 'right' });

    ty += 12;

    last10.forEach((v, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(250, 252, 251);
        doc.rect(margin, ty - 4.5, contentW, 9, 'F');
      }
      doc.setDrawColor(234, 240, 237);
      doc.setLineWidth(0.2);
      doc.line(margin, ty + 4.5, pageW - margin, ty + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(70, 86, 78);
      doc.text(safeText(formatShortDateTime(v.createdAt), 18), margin + 3, ty);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(19, 37, 30);
      doc.text(safeText(v.clienteNombre || 'Mostrador', 21), margin + 31, ty);

      const itemsSummary = (v.items || [])
        .map((i) => `${i.cantidad}x ${i.nombre}`)
        .join(', ');
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(55, 72, 64);
      doc.text(safeText(itemsSummary, 44), margin + 68, ty);

      const payLabel =
        v.metodoPago === 'efectivo'
          ? 'Efectivo'
          : v.metodoPago === 'transferencia'
          ? 'Nequi/Tr.'
          : isSepare
          ? 'Separe'
          : 'Fiado';
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(
        v.metodoPago === 'fiado' ? 180 : 15,
        v.metodoPago === 'fiado' ? 83 : 110,
        v.metodoPago === 'fiado' ? 9 : 79
      );
      doc.text(payLabel, margin + 144, ty);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(19, 37, 30);
      doc.text(formatCOP(v.total), pageW - margin - 3, ty, { align: 'right' });

      ty += 9.5;
    });

    // Summary row
    ty += 3;
    doc.setFillColor(15, 61, 46);
    doc.roundedRect(margin, ty, contentW, 11, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      `Total del período (${data.periodLabel}): ${data.numVentas} ${isFood ? 'pedidos' : 'ventas'}`,
      margin + 4,
      ty + 7
    );
    doc.setFontSize(10);
    doc.setTextColor(134, 239, 172);
    doc.text(formatCOP(data.totalVentas), pageW - margin - 4, ty + 7, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(135, 150, 142);
    doc.text(
      `APPTIENDO · Reporte ${vMeta.nombreCorto} de ${storeName} · Página 2`,
      pageW / 2,
      pageH - 7,
      { align: 'center' }
    );
  }

  const dateTag = new Date().toISOString().slice(0, 10);
  const periodSlug =
    data.period === 'hoy'
      ? 'Dia'
      : data.period === '7d'
      ? 'Semana'
      : data.period === '15d'
      ? '15Dias'
      : data.period === '30d'
      ? 'Mes'
      : data.period === 'custom'
      ? 'PorFecha'
      : 'Todo';

  const filename = `Reporte_${slugifyFile(data.tienda.nombreNegocio)}_${periodSlug}_${dateTag}.pdf`;
  const blob = doc.output('blob');
  return { blob, filename };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadSalesDashboardPdf(
  data: SalesDashboardPdfPayload
): Promise<string> {
  const { blob, filename } = await generateSalesDashboardPdfBlob(data);
  triggerDownload(blob, filename);
  return filename;
}

export async function shareSalesDashboardPdf(
  data: SalesDashboardPdfPayload
): Promise<'shared_native' | 'downloaded_and_whatsapp'> {
  const { blob, filename } = await generateSalesDashboardPdfBlob(data);
  const file = new File([blob], filename, { type: 'application/pdf' });

  const vMeta = getVerticalMeta(data.tienda.rubro);
  const hasCredit = vMeta.creditMode !== 'none';
  const isSepare = vMeta.creditMode === 'separe';
  const isFood = vMeta.usesKitchenIngredients;

  const storeName = (data.tienda.nombreNegocio || 'MI NEGOCIO').toUpperCase();
  const summaryText = [
    `📊 *REPORTE DE VENTAS (${data.periodLabel.toUpperCase()}) · ${storeName}*`,
    '',
    `• Ventas totales: *${formatCOP(data.totalVentas)}* (${data.numVentas} ${isFood ? 'pedidos' : 'tickets'})`,
    `• Efectivo: ${formatCOP(data.efectivo)}`,
    `• Nequi / Transf.: ${formatCOP(data.transferencia)}`,
    ...(hasCredit
      ? [
          `• ${isSepare ? 'Plan Separe en período' : 'Fiado en período'}: ${formatCOP(data.fiado)}`,
          `• ${isSepare ? 'Saldo total Plan Separe' : 'Cartera total por cobrar'}: *${formatCOP(data.carteraTotal)}*`,
        ]
      : [
          `• Insumos en alerta de cocina: ${(data.kitchenLowStock || []).length}`,
        ]),
    '',
    'Adjunto el dashboard completo en PDF.',
  ].join('\n');

  const nav = navigator as Navigator & {
    canShare?: (d: { files?: File[]; text?: string; title?: string }) => boolean;
    share?: (d: { files?: File[]; text?: string; title?: string }) => Promise<void>;
  };

  if (typeof nav.share === 'function' && typeof nav.canShare === 'function') {
    try {
      if (nav.canShare({ files: [file] })) {
        await nav.share({
          title: `Reporte de Ventas · ${data.periodLabel}`,
          text: summaryText,
          files: [file],
        });
        return 'shared_native';
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'shared_native';
      }
    }
  }

  triggerDownload(blob, filename);
  openWhatsapp(data.tienda.whatsappTienda, summaryText);
  return 'downloaded_and_whatsapp';
}
