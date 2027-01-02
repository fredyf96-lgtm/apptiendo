import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Database,
  MessageCircle,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { BusinessVertical, Cliente, Venta } from '../types';
import { formatCOP, normalizeWhatsappCO } from '../utils/format';

interface DataCaptureAnalyticsPanelProps {
  vertical: BusinessVertical;
  isTop: boolean;
  periodLabel: string;
  ventasPeriodo: Venta[];
  allVentas: Venta[];
  clientes: Cliente[];
  onOpenAiCoach: () => void;
}

interface DailyCapturePoint {
  dateKey: string;
  label: string;
  totalSales: number;
  capturedSales: number;
  anonymousSales: number;
  newClients: number;
  ratePct: number;
}

interface CashierCaptureStat {
  nombre: string;
  rol: 'dueno' | 'cajero';
  totalSales: number;
  capturedSales: number;
  anonymousSales: number;
  waSentCount: number;
  realNameCount: number;
  uniqueClients: number;
  newClients: number;
  activeDays: number;
  avgCapturesPerDay: number;
  ratePct: number;
  waSentPct: number;
}

const MONTHS_SHORT = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
];

function localDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'sin-fecha';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortDateLabel(dateKey: string): string {
  const [, mStr, dStr] = dateKey.split('-');
  const mIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return `${Number(dStr) || 1} ${MONTHS_SHORT[mIdx]}`;
}

function isGenericCustomerName(name: string): boolean {
  const clean = (name || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean === 'cliente mostrador' || clean === 'mostrador' || clean === 'cliente') return true;
  if (/^cliente\s+\d{3,6}$/.test(clean)) return true;
  return false;
}

function cleanPhoneOfSale(v: Venta): string {
  const norm = normalizeWhatsappCO(v.clienteWhatsapp || '');
  return norm.length >= 7 ? norm : '';
}

export const DataCaptureAnalyticsPanel: React.FC<DataCaptureAnalyticsPanelProps> = ({
  vertical,
  isTop,
  periodLabel,
  ventasPeriodo,
  allVentas,
  clientes,
  onOpenAiCoach,
}) => {
  const isFood = vertical === 'comidas_rapidas' || vertical === 'restaurante';
  const saleUnit = isFood ? 'pedidos' : 'ventas';

  const analytics = useMemo(() => {
    // 1. Build global first-seen timestamp & total purchase count per WhatsApp across ALL sales
    const firstSeenByPhone = new Map<string, number>();
    const totalPurchasesByPhone = new Map<string, number>();

    for (const v of allVentas) {
      const phone = cleanPhoneOfSale(v);
      if (!phone) continue;
      const ts = Date.parse(v.createdAt) || 0;
      const prevFirst = firstSeenByPhone.get(phone);
      if (prevFirst === undefined || ts < prevFirst) {
        firstSeenByPhone.set(phone, ts);
      }
      totalPurchasesByPhone.set(phone, (totalPurchasesByPhone.get(phone) || 0) + 1);
    }

    // Determine period start timestamp from filtered sales
    const periodTimestamps = ventasPeriodo
      .map((v) => Date.parse(v.createdAt) || 0)
      .filter((t) => t > 0);
    const minPeriodTs = periodTimestamps.length > 0 ? Math.min(...periodTimestamps) : 0;

    // 2. Aggregate overall, daily, and per-cashier metrics
    let totalSales = ventasPeriodo.length;
    let capturedSales = 0;
    let anonymousSales = 0;
    let waSentSales = 0;
    let realNameCapturedSales = 0;
    let revenueWithWa = 0;
    let revenueAnonymous = 0;

    const uniquePhonesPeriodo = new Set<string>();
    const newPhonesPeriodo = new Set<string>();
    const repeatPhonesPeriodo = new Set<string>();
    const activeDaysSet = new Set<string>();

    const dailyMap = new Map<
      string,
      {
        totalSales: number;
        capturedSales: number;
        anonymousSales: number;
        newPhones: Set<string>;
      }
    >();

    const cashierMap = new Map<
      string,
      {
        nombre: string;
        rol: 'dueno' | 'cajero';
        totalSales: number;
        capturedSales: number;
        anonymousSales: number;
        waSentCount: number;
        realNameCount: number;
        uniquePhones: Set<string>;
        newPhones: Set<string>;
        activeDays: Set<string>;
      }
    >();

    // Track which phone has already been credited as "new" inside this period (earliest sale gets credit)
    const sortedPeriodSales = [...ventasPeriodo].sort(
      (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
    );
    const creditedNewPhones = new Set<string>();

    for (const v of sortedPeriodSales) {
      const dKey = localDateKey(v.createdAt);
      activeDaysSet.add(dKey);
      const phone = cleanPhoneOfSale(v);
      const hasWa = phone.length >= 7;
      const opName = (v.operadorNombre || 'Dueño').trim() || 'Dueño';
      const opRole: 'dueno' | 'cajero' = v.operadorRol === 'cajero' ? 'cajero' : 'dueno';
      const opKey = opName.toLowerCase();

      const dayRow = dailyMap.get(dKey) || {
        totalSales: 0,
        capturedSales: 0,
        anonymousSales: 0,
        newPhones: new Set<string>(),
      };
      dayRow.totalSales += 1;

      const opRow = cashierMap.get(opKey) || {
        nombre: opName,
        rol: opRole,
        totalSales: 0,
        capturedSales: 0,
        anonymousSales: 0,
        waSentCount: 0,
        realNameCount: 0,
        uniquePhones: new Set<string>(),
        newPhones: new Set<string>(),
        activeDays: new Set<string>(),
      };
      opRow.totalSales += 1;
      opRow.activeDays.add(dKey);

      if (hasWa) {
        capturedSales += 1;
        revenueWithWa += v.total;
        uniquePhonesPeriodo.add(phone);
        dayRow.capturedSales += 1;
        opRow.capturedSales += 1;
        opRow.uniquePhones.add(phone);

        if (v.whatsappEnviado) {
          waSentSales += 1;
          opRow.waSentCount += 1;
        }
        if (!isGenericCustomerName(v.clienteNombre)) {
          realNameCapturedSales += 1;
          opRow.realNameCount += 1;
        }

        const firstTs = firstSeenByPhone.get(phone) ?? (Date.parse(v.createdAt) || 0);
        const isNewInPeriod = firstTs >= minPeriodTs && !creditedNewPhones.has(phone);
        if (isNewInPeriod) {
          creditedNewPhones.add(phone);
          newPhonesPeriodo.add(phone);
          dayRow.newPhones.add(phone);
          opRow.newPhones.add(phone);
        }

        if ((totalPurchasesByPhone.get(phone) || 0) >= 2) {
          repeatPhonesPeriodo.add(phone);
        }
      } else {
        anonymousSales += 1;
        revenueAnonymous += v.total;
        dayRow.anonymousSales += 1;
        opRow.anonymousSales += 1;
      }

      dailyMap.set(dKey, dayRow);
      cashierMap.set(opKey, opRow);
    }

    const captureRatePct = totalSales > 0 ? Math.round((capturedSales / totalSales) * 100) : 0;
    const activeDaysCount = Math.max(1, activeDaysSet.size);
    const avgCapturesPerDay =
      totalSales > 0 ? Number((capturedSales / activeDaysCount).toFixed(1)) : 0;

    const uniqueCapturedCount = uniquePhonesPeriodo.size;
    const newClientsCount = newPhonesPeriodo.size;
    const repeatClientsCount = repeatPhonesPeriodo.size;
    const repeatRatePct =
      uniqueCapturedCount > 0 ? Math.round((repeatClientsCount / uniqueCapturedCount) * 100) : 0;

    const avgTicketWithWa = capturedSales > 0 ? Math.round(revenueWithWa / capturedSales) : 0;
    const avgTicketAnonymous =
      anonymousSales > 0 ? Math.round(revenueAnonymous / anonymousSales) : 0;
    const ticketLiftPct =
      avgTicketAnonymous > 0 && avgTicketWithWa > 0
        ? Math.round(((avgTicketWithWa - avgTicketAnonymous) / avgTicketAnonymous) * 100)
        : 0;

    const waSentPct = capturedSales > 0 ? Math.round((waSentSales / capturedSales) * 100) : 0;
    const realNamePct =
      capturedSales > 0 ? Math.round((realNameCapturedSales / capturedSales) * 100) : 0;

    // Global CRM database health
    const clientsWithWa = clientes.filter((c) => normalizeWhatsappCO(c.whatsapp).length >= 7);
    const clientsAuthorizedPromos = clientsWithWa.filter((c) => c.aceptaPromos !== false).length;
    const clientsWithRealName = clientsWithWa.filter((c) => !isGenericCustomerName(c.nombre)).length;
    const dbRealNamePct =
      clientsWithWa.length > 0 ? Math.round((clientsWithRealName / clientsWithWa.length) * 100) : 0;

    // Daily chart series (latest 14 active days, chronological)
    const dailySeries: DailyCapturePoint[] = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([dateKey, d]) => ({
        dateKey,
        label: shortDateLabel(dateKey),
        totalSales: d.totalSales,
        capturedSales: d.capturedSales,
        anonymousSales: d.anonymousSales,
        newClients: d.newPhones.size,
        ratePct: d.totalSales > 0 ? Math.round((d.capturedSales / d.totalSales) * 100) : 0,
      }));

    // Per-cashier ranking (sorted by effectiveness % then captured count)
    const cashiers: CashierCaptureStat[] = Array.from(cashierMap.values())
      .map((c) => {
        const days = Math.max(1, c.activeDays.size);
        return {
          nombre: c.nombre,
          rol: c.rol,
          totalSales: c.totalSales,
          capturedSales: c.capturedSales,
          anonymousSales: c.anonymousSales,
          waSentCount: c.waSentCount,
          realNameCount: c.realNameCount,
          uniqueClients: c.uniquePhones.size,
          newClients: c.newPhones.size,
          activeDays: c.activeDays.size,
          avgCapturesPerDay: Number((c.capturedSales / days).toFixed(1)),
          ratePct: c.totalSales > 0 ? Math.round((c.capturedSales / c.totalSales) * 100) : 0,
          waSentPct: c.capturedSales > 0 ? Math.round((c.waSentCount / c.capturedSales) * 100) : 0,
        };
      })
      .sort((a, b) => b.ratePct - a.ratePct || b.capturedSales - a.capturedSales);

    // Top+IA Smart Diagnosis
    const weakestCashier =
      cashiers.length > 1
        ? [...cashiers].sort((a, b) => a.ratePct - b.ratePct || b.anonymousSales - a.anonymousSales)[0]
        : null;

    let aiDiagnosisTitle = 'Base de datos saludable y lista para fidelizar';
    let aiDiagnosisText =
      'Excelente hábito de captura. Aprovecha tus clientes registrados para enviar promociones por WhatsApp y aumentar la recompra.';

    if (totalSales === 0) {
      aiDiagnosisTitle = 'Sin ventas en este rango para medir captura';
      aiDiagnosisText =
        'Pide el WhatsApp al entregar cada comprobante: sin fricción y con 1 clic construyes tu propia base de clientes.';
    } else if (weakestCashier && weakestCashier.ratePct < 55 && weakestCashier.totalSales >= 2) {
      aiDiagnosisTitle = `Oportunidad con ${weakestCashier.nombre} (${weakestCashier.ratePct}% captura)`;
      aiDiagnosisText = `${weakestCashier.nombre} dejó ${weakestCashier.anonymousSales} ${saleUnit} sin WhatsApp. Fijar una meta simple de 70% de captura por turno suma clientes nuevos cada semana sin gastar en publicidad.`;
    } else if (captureRatePct < 50) {
      aiDiagnosisTitle = `Se escaparon ${anonymousSales} contactos (${formatCOP(revenueAnonymous)})`;
      aiDiagnosisText = `Solo el ${captureRatePct}% de tus ${saleUnit} registraron WhatsApp. Ofrece siempre: "¿A qué WhatsApp te envío tu ticket y garantía?" — eso suele subir la captura por encima del 75%.`;
    } else if (realNamePct < 60 && capturedSales >= 3) {
      aiDiagnosisTitle = 'Captura alta, pero faltan nombres reales';
      aiDiagnosisText = `Tienes ${captureRatePct}% de WhatsApp capturados, pero ${100 - realNamePct}% quedaron con nombre genérico. Anotar el primer nombre duplica la respuesta cuando envías promociones.`;
    } else if (waSentPct < 65 && capturedSales >= 3) {
      aiDiagnosisTitle = 'Anota el número y envía el ticket por WhatsApp';
      aiDiagnosisText = `Capturaste ${capturedSales} números, pero solo en ${waSentPct}% se envió el comprobante por WhatsApp. Enviar el ticket valida que el número es real y genera recordación de tu marca.`;
    }

    return {
      totalSales,
      capturedSales,
      anonymousSales,
      revenueWithWa,
      revenueAnonymous,
      captureRatePct,
      activeDaysCount,
      avgCapturesPerDay,
      uniqueCapturedCount,
      newClientsCount,
      repeatClientsCount,
      repeatRatePct,
      avgTicketWithWa,
      avgTicketAnonymous,
      ticketLiftPct,
      waSentSales,
      waSentPct,
      realNamePct,
      clientsWithWaCount: clientsWithWa.length,
      clientsAuthorizedPromos,
      dbRealNamePct,
      dailySeries,
      cashiers,
      aiDiagnosisTitle,
      aiDiagnosisText,
    };
  }, [ventasPeriodo, allVentas, clientes, saleUnit]);

  const rateStatus: 'ok' | 'warn' | 'late' =
    analytics.captureRatePct >= 70
      ? 'ok'
      : analytics.captureRatePct >= 40
      ? 'warn'
      : 'late';

  const maxDailySales = Math.max(1, ...analytics.dailySeries.map((d) => d.totalSales));

  return (
    <section className="panel data-capture-panel" style={{ marginTop: 16 }}>
      <div className="panel-header">
        <div>
          <h3 className="panel-title">
            <Database size={18} color="var(--brand-emerald)" />
            Gestión y Captura de Datos (WhatsApp · {periodLabel})
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
            Controla cuántos datos reales captura tu equipo por día, por cajero y su impacto en recompra.
          </p>
        </div>
        <span className={`plan-pill ${isTop ? 'tier-top' : 'tier-pro'}`}>
          {isTop ? (
            <>
              <Crown size={11} /> Captura Top + IA
            </>
          ) : (
            <>
              <Sparkles size={11} /> Captura Pro
            </>
          )}
        </span>
      </div>

      <div className="panel-body">
        {analytics.totalSales === 0 ? (
          <div className="empty-state" style={{ padding: '22px 12px' }}>
            <Users size={28} />
            <h3>Sin {saleUnit} en este periodo</h3>
            <p>
              Cuando registres {saleUnit}, aquí verás la tasa de captura de WhatsApp por día, el
              ranking de cada cajero y la salud de tu base de clientes.
            </p>
          </div>
        ) : (
          <>
            {/* 1. 4 Core Data-Capture KPIs */}
            <div className="capture-kpi-grid">
              <div className={`capture-kpi-card status-${rateStatus}`}>
                <div className="capture-kpi-label">
                  <UserCheck size={14} />
                  Efectividad de captura
                </div>
                <div className="capture-kpi-value tabular">{analytics.captureRatePct}%</div>
                <div className="capture-kpi-sub">
                  <strong>{analytics.capturedSales}</strong> de {analytics.totalSales} {saleUnit}{' '}
                  con WhatsApp ·{' '}
                  {rateStatus === 'ok'
                    ? 'Meta ≥70% cumplida'
                    : rateStatus === 'warn'
                    ? 'Meta sugerida: 70%'
                    : 'Muchas ventas anónimas'}
                </div>
              </div>

              <div className="capture-kpi-card">
                <div className="capture-kpi-label">
                  <UserPlus size={14} />
                  Capturas por día
                </div>
                <div className="capture-kpi-value tabular">
                  {analytics.avgCapturesPerDay.toLocaleString('es-CO')}
                  <small>/día</small>
                </div>
                <div className="capture-kpi-sub">
                  <strong>+{analytics.newClientsCount}</strong>{' '}
                  {analytics.newClientsCount === 1 ? 'cliente nuevo' : 'clientes nuevos'} ·{' '}
                  {analytics.uniqueCapturedCount} únicos ({analytics.activeDaysCount}{' '}
                  {analytics.activeDaysCount === 1 ? 'día' : 'días'})
                </div>
              </div>

              <div className="capture-kpi-card">
                <div className="capture-kpi-label">
                  <TrendingUp size={14} />
                  Recompra de capturados
                </div>
                <div className="capture-kpi-value tabular">{analytics.repeatRatePct}%</div>
                <div className="capture-kpi-sub">
                  <strong>{analytics.repeatClientsCount}</strong> vuelven a comprar ·{' '}
                  {Math.max(0, analytics.uniqueCapturedCount - analytics.repeatClientsCount)}{' '}
                  primera compra
                </div>
              </div>

              <div className="capture-kpi-card">
                <div className="capture-kpi-label">
                  <MessageCircle size={14} />
                  Ticket con dato vs sin dato
                </div>
                <div className="capture-kpi-value tabular">
                  {formatCOP(analytics.avgTicketWithWa)}
                </div>
                <div className="capture-kpi-sub">
                  {analytics.anonymousSales > 0 ? (
                    <>
                      Anónimo: <strong>{formatCOP(analytics.avgTicketAnonymous)}</strong>
                      {analytics.ticketLiftPct !== 0 && (
                        <>
                          {' '}
                          ({analytics.ticketLiftPct > 0 ? '+' : ''}
                          {analytics.ticketLiftPct}%)
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      100% identificadas · Tickets WA enviados:{' '}
                      <strong>{analytics.waSentPct}%</strong>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Daily Capture Chart + Per-Cashier Ranking */}
            <div className="capture-two-col">
              {/* Left: Daily captures bar chart */}
              <div className="capture-subcard">
                <div className="capture-subcard-head">
                  <h4>Capturas por día</h4>
                  <div className="capture-legend">
                    <span>
                      <i className="dot wa" /> Con WhatsApp
                    </span>
                    <span>
                      <i className="dot anon" /> Sin dato
                    </span>
                  </div>
                </div>

                <div className="capture-daily-bars">
                  {analytics.dailySeries.map((day) => {
                    const waHeightPct = Math.round((day.capturedSales / maxDailySales) * 100);
                    const anonHeightPct = Math.round((day.anonymousSales / maxDailySales) * 100);
                    return (
                      <div key={day.dateKey} className="capture-day-col">
                        <div className="capture-day-pct tabular">
                          {day.capturedSales}/{day.totalSales}
                        </div>
                        <div
                          className="capture-day-track"
                          title={`${day.label}: ${day.capturedSales} con WhatsApp, ${day.anonymousSales} sin dato (${day.ratePct}% · +${day.newClients} nuevos)`}
                        >
                          {day.anonymousSales > 0 && (
                            <div
                              className="capture-day-seg anon"
                              style={{ height: `${Math.max(8, anonHeightPct)}%` }}
                            />
                          )}
                          {day.capturedSales > 0 && (
                            <div
                              className="capture-day-seg wa"
                              style={{ height: `${Math.max(10, waHeightPct)}%` }}
                            />
                          )}
                        </div>
                        <div className="capture-day-label">{day.label}</div>
                        <div className="capture-day-rate tabular">{day.ratePct}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Cashier / Operator Audit Ranking */}
              <div className="capture-subcard">
                <div className="capture-subcard-head">
                  <h4>Captura por cajero / operador</h4>
                  <span className="capture-subcard-hint">Meta: ≥ 70%</span>
                </div>

                <div className="capture-cashier-list">
                  {analytics.cashiers.map((op, idx) => {
                    const tier: 'ok' | 'warn' | 'late' =
                      op.ratePct >= 70 ? 'ok' : op.ratePct >= 40 ? 'warn' : 'late';
                    return (
                      <div key={`${op.nombre}-${idx}`} className="capture-cashier-row">
                        <div className="capture-cashier-top">
                          <div className="capture-cashier-name">
                            <span className="capture-rank-num">#{idx + 1}</span>
                            <strong>{op.nombre}</strong>
                            <span className="capture-role-tag">
                              {op.rol === 'cajero' ? 'Cajero' : 'Dueño'}
                            </span>
                          </div>
                          <span className={`capture-rate-pill ${tier} tabular`}>
                            {op.ratePct}% ({op.capturedSales}/{op.totalSales})
                          </span>
                        </div>

                        <div className="capture-progress-track">
                          <div
                            className={`capture-progress-fill ${tier}`}
                            style={{ width: `${Math.max(4, op.ratePct)}%` }}
                          />
                        </div>

                        <div className="capture-cashier-meta">
                          <span>
                            <strong>{op.avgCapturesPerDay.toLocaleString('es-CO')}</strong>/día
                          </span>
                          <span>
                            <strong>+{op.newClients}</strong> nuevos
                          </span>
                          <span>
                            Ticket WA: <strong>{op.waSentPct}%</strong>
                          </span>
                          {op.anonymousSales > 0 && (
                            <span className="missed">
                              {op.anonymousSales} sin dato
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3. Data Quality & Opportunity Strip (What truly matters in CRM management) */}
            <div className="capture-health-strip">
              <div className="capture-health-item">
                <CheckCircle2 size={15} color="var(--brand-emerald)" />
                <span>
                  <strong>Calidad de nombres:</strong> {analytics.realNamePct}% con nombre real
                  {analytics.clientsWithWaCount > 0
                    ? ` (Base total: ${analytics.dbRealNamePct}% con nombre)`
                    : ''}
                </span>
              </div>
              <div className="capture-health-item">
                <MessageCircle size={15} color="var(--brand-emerald)" />
                <span>
                  <strong>Comprobantes WA enviados:</strong> {analytics.waSentPct}% (
                  {analytics.waSentSales}/{analytics.capturedSales}) ·{' '}
                  <strong>{analytics.clientsAuthorizedPromos}</strong> clientes listos para promos
                  (Ley 1581)
                </span>
              </div>
              {analytics.anonymousSales > 0 && (
                <div className="capture-health-item warn">
                  <AlertTriangle size={15} color="#b45309" />
                  <span>
                    <strong>Oportunidad perdida:</strong> {analytics.anonymousSales} {saleUnit} sin
                    WhatsApp ({formatCOP(analytics.revenueAnonymous)}) que no podrás volver a
                    contactar.
                  </span>
                </div>
              )}
            </div>

            {/* 4. Top + IA Actionable Diagnosis Banner */}
            {isTop && (
              <div className="capture-ai-banner">
                <div style={{ minWidth: 0 }}>
                  <div className="capture-ai-badge">
                    <Crown size={12} /> Diagnóstico IA de Toma de Datos
                  </div>
                  <strong>{analytics.aiDiagnosisTitle}</strong>
                  <p>{analytics.aiDiagnosisText}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ flexShrink: 0 }}
                  onClick={onOpenAiCoach}
                >
                  <Sparkles size={14} />
                  Consultar IA
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
