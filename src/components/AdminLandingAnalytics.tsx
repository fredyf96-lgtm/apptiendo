import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageCircle,
  Monitor,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  BusinessVertical,
  LandingAnalyticsDay,
  LandingTrialLead,
  PlanTier,
} from '../types';
import { PLANS } from '../config/plans';
import { getVerticalMeta } from '../config/verticals';
import { formatShortDateTime } from '../utils/format';

interface AdminLandingAnalyticsProps {
  days: LandingAnalyticsDay[];
  leads: LandingTrialLead[];
  onCreateTrialFromLead: (lead: LandingTrialLead) => void;
  onDeleteLead?: (leadId: string) => void;
}

type RangeKey = 'hoy' | '7d' | '30d';

function getBogotaDateIdOffset(daysAgo = 0): string {
  const bogotaNow = new Date(Date.now() - 5 * 60 * 60 * 1000);
  bogotaNow.setUTCDate(bogotaNow.getUTCDate() - daysAgo);
  const y = bogotaNow.getUTCFullYear();
  const m = String(bogotaNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bogotaNow.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDayLabel(dateId: string): string {
  const parts = dateId.split('-');
  if (parts.length !== 3) return dateId;
  return `${parts[2]}/${parts[1]}`;
}

export const AdminLandingAnalytics: React.FC<AdminLandingAnalyticsProps> = ({
  days,
  leads,
  onCreateTrialFromLead,
  onDeleteLead,
}) => {
  const [range, setRange] = useState<RangeKey>('7d');
  const [expanded, setExpanded] = useState(true);

  const dayMap = useMemo(() => {
    const map = new Map<string, LandingAnalyticsDay>();
    for (const d of days) {
      map.set(d.date || d.id, d);
    }
    return map;
  }, [days]);

  const { totals, chartDays } = useMemo(() => {
    const count = range === 'hoy' ? 1 : range === '7d' ? 7 : 30;
    const sum = {
      visitas: 0,
      unicos: 0,
      movil: 0,
      desktop: 0,
      quienesSomos: 0,
      exploroPlanes: 0,
      abrioPrueba: 0,
      envioWhatsapp: 0,
      rubro_tienda: 0,
      rubro_moda: 0,
      rubro_comidas_rapidas: 0,
      rubro_restaurante: 0,
      plan_basico: 0,
      plan_pro: 0,
      plan_top: 0,
    };

    for (let i = 0; i < count; i++) {
      const id = getBogotaDateIdOffset(i);
      const row = dayMap.get(id);
      if (!row) continue;
      sum.visitas += Number(row.visitas || 0);
      sum.unicos += Number(row.unicos || 0);
      sum.movil += Number(row.visitasMovil || 0);
      sum.desktop += Number(row.visitasDesktop || 0);
      sum.quienesSomos += Number(row.quienesSomos || 0);
      sum.exploroPlanes += Number(row.exploroPlanes || 0);
      sum.abrioPrueba += Number(row.abrioPrueba || 0);
      sum.envioWhatsapp += Number(row.envioWhatsapp || 0);
      sum.rubro_tienda += Number(row.rubro_tienda || 0);
      sum.rubro_moda += Number(row.rubro_moda || 0);
      sum.rubro_comidas_rapidas += Number(row.rubro_comidas_rapidas || 0);
      sum.rubro_restaurante += Number(row.rubro_restaurante || 0);
      sum.plan_basico += Number(row.plan_basico || 0);
      sum.plan_pro += Number(row.plan_pro || 0);
      sum.plan_top += Number(row.plan_top || 0);
    }

    // 14-day daily visits series (oldest -> today)
    const series: { id: string; label: string; visitas: number; leads: number; isToday: boolean }[] = [];
    for (let i = 13; i >= 0; i--) {
      const id = getBogotaDateIdOffset(i);
      const row = dayMap.get(id);
      series.push({
        id,
        label: i === 0 ? 'Hoy' : formatShortDayLabel(id),
        visitas: Number(row?.visitas || 0),
        leads: Number(row?.envioWhatsapp || 0),
        isToday: i === 0,
      });
    }

    return { totals: sum, chartDays: series };
  }, [dayMap, range]);

  const maxDayVisits = Math.max(1, ...chartDays.map((d) => d.visitas));
  const totalDevices = totals.movil + totals.desktop;
  const mobilePct = totalDevices > 0 ? Math.round((totals.movil / totalDevices) * 100) : 0;
  const desktopPct = totalDevices > 0 ? 100 - mobilePct : 0;
  const conversionPct =
    totals.visitas > 0 ? ((totals.envioWhatsapp / totals.visitas) * 100).toFixed(1) : '0.0';

  const verticalBreakdown: { id: BusinessVertical; label: string; count: number }[] = [
    { id: 'tienda', label: '🏪 Tienda de Barrio', count: totals.rubro_tienda },
    { id: 'moda', label: '👗 Ropa y Pijamas', count: totals.rubro_moda },
    { id: 'comidas_rapidas', label: '🍔 Comidas Rápidas', count: totals.rubro_comidas_rapidas },
    { id: 'restaurante', label: '🍽️ Restaurante', count: totals.rubro_restaurante },
  ];
  verticalBreakdown.sort((a, b) => b.count - a.count);
  const maxVertical = Math.max(1, ...verticalBreakdown.map((v) => v.count));

  const planBreakdown: { id: PlanTier; label: string; count: number }[] = [
    { id: 'top', label: '👑 Top + IA (1d)', count: totals.plan_top },
    { id: 'pro', label: '✨ Pro (3d)', count: totals.plan_pro },
    { id: 'basico', label: '🏪 Básico (5d)', count: totals.plan_basico },
  ];
  planBreakdown.sort((a, b) => b.count - a.count);
  const maxPlan = Math.max(1, ...planBreakdown.map((p) => p.count));

  const todayVisits = Number(dayMap.get(getBogotaDateIdOffset(0))?.visitas || 0);

  return (
    <section className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="panel-title" style={{ margin: 0 }}>
            <Activity size={19} color="var(--brand-emerald)" />
            Analítica del Inicio · En Vivo
          </h2>
          <span className="admin-role-pill dueno" style={{ fontSize: '0.72rem' }}>
            Hoy: {todayVisits} {todayVisits === 1 ? 'visita' : 'visitas'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {expanded && (
            <div className="subtabs" style={{ margin: 0 }}>
              {(
                [
                  { id: 'hoy', label: 'Hoy' },
                  { id: '7d', label: '7 días' },
                  { id: '30d', label: '30 días' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`subtab ${range === opt.id ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                  onClick={() => setRange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {expanded ? 'Ocultar' : 'Ver métricas'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 4 Live Funnel KPI Cards */}
          <div className="daily-strip" style={{ marginBottom: 0 }}>
            <div className="strip-card">
              <div className="strip-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Users size={13} />
                Visitas al inicio
              </div>
              <div className="strip-value tabular">{totals.visitas}</div>
              <div className="strip-sub">
                {totals.unicos} {totals.unicos === 1 ? 'visitante único' : 'visitantes únicos'}
              </div>
            </div>

            <div className="strip-card">
              <div className="strip-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Smartphone size={13} />
                Dispositivo
              </div>
              <div className="strip-value tabular" style={{ fontSize: '1.2rem' }}>
                {mobilePct}% Cel · {desktopPct}% PC
              </div>
              <div className="strip-sub" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>📱 {totals.movil}</span>
                <span>
                  <Monitor size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} />
                  {totals.desktop}
                </span>
              </div>
            </div>

            <div className="strip-card">
              <div className="strip-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={13} />
                Interés y Pruebas
              </div>
              <div className="strip-value emerald tabular">{totals.abrioPrueba}</div>
              <div className="strip-sub">
                Quiénes somos: {totals.quienesSomos} · Planes: {totals.exploroPlanes}
              </div>
            </div>

            <div className="strip-card">
              <div className="strip-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <MessageCircle size={13} />
                Clics a WhatsApp
              </div>
              <div className="strip-value amber tabular">{totals.envioWhatsapp}</div>
              <div className="strip-sub">
                <TrendingUp size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                Conversión: <strong>{conversionPct}%</strong> de visitas
              </div>
            </div>
          </div>

          {/* 14-Day Visits Bar Chart (Pure lightweight CSS) */}
          <div
            style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 14,
              padding: '12px 14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <strong style={{ fontSize: '0.8rem', color: 'var(--ink-primary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <BarChart3 size={14} color="var(--brand-emerald)" />
                Visitas diarias al inicio (últimos 14 días)
              </strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                Hora Colombia · Sin afectar velocidad de carga
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
                gap: 5,
                alignItems: 'end',
                height: 92,
              }}
            >
              {chartDays.map((d) => {
                const pct = d.visitas > 0 ? Math.max(12, Math.round((d.visitas / maxDayVisits) * 100)) : 4;
                return (
                  <div
                    key={d.id}
                    title={`${d.label}: ${d.visitas} visitas · ${d.leads} clics WhatsApp`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      height: '100%',
                      gap: 4,
                    }}
                  >
                    <span
                      className="tabular"
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        color: d.visitas > 0 ? 'var(--ink-primary)' : 'transparent',
                        lineHeight: 1,
                      }}
                    >
                      {d.visitas}
                    </span>
                    <div
                      style={{
                        width: '100%',
                        flex: 1,
                        display: 'flex',
                        alignItems: 'flex-end',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: `${pct}%`,
                          borderRadius: '5px 5px 2px 2px',
                          background: d.isToday
                            ? 'linear-gradient(180deg, #01cd74 0%, #077e7e 100%)'
                            : d.visitas > 0
                            ? 'rgba(7, 126, 126, 0.42)'
                            : 'rgba(148, 163, 184, 0.18)',
                        }}
                      />
                    </div>
                    <span
                      style={{
                        fontSize: '0.6rem',
                        fontWeight: d.isToday ? 800 : 600,
                        color: d.isToday ? 'var(--brand-emerald-dark)' : 'var(--ink-muted)',
                        lineHeight: 1,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2-Column Interest Breakdown: Verticals & Plans */}
          <div className="form-grid-2">
            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 14,
                padding: '12px 14px',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-primary)', marginBottom: 8 }}>
                Interés por tipo de negocio
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {verticalBreakdown.map((v) => (
                  <div key={v.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 3 }}>
                      <span style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>{v.label}</span>
                      <strong className="tabular">{v.count}</strong>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'rgba(148, 163, 184, 0.18)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${v.count > 0 ? Math.max(8, Math.round((v.count / maxVertical) * 100)) : 0}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: 'linear-gradient(90deg, #01cd74, #07b5c0)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 14,
                padding: '12px 14px',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-primary)', marginBottom: 8 }}>
                Plan más explorado / solicitado
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {planBreakdown.map((p) => (
                  <div key={p.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 3 }}>
                      <span style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>{p.label}</span>
                      <strong className="tabular">{p.count}</strong>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'rgba(148, 163, 184, 0.18)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${p.count > 0 ? Math.max(8, Math.round((p.count / maxPlan) * 100)) : 0}%`,
                          height: '100%',
                          borderRadius: 999,
                          background:
                            p.id === 'top'
                              ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                              : 'linear-gradient(90deg, #077e7e, #07b5c0)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Recent Trial Leads */}
          {leads.length > 0 && (
            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 14,
                padding: '12px 14px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                  gap: 8,
                }}
              >
                <strong style={{ fontSize: '0.8rem', color: 'var(--ink-primary)' }}>
                  Últimos interesados que tocaron WhatsApp ({leads.length})
                </strong>
                <span style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                  Toca &quot;Crear Prueba&quot; para prellenar sus datos
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {leads.slice(0, 8).map((lead) => {
                  const vMeta = getVerticalMeta(lead.rubro);
                  const planBadge = PLANS[lead.plan]?.badge || lead.plan;
                  return (
                    <div
                      key={lead.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                          {lead.nombre} · <strong>{lead.negocio}</strong>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                          {vMeta.emoji} {vMeta.nombreCorto} · {planBadge} ({lead.diasPrueba}
                          {lead.diasPrueba === 1 ? ' día' : ' días'}) ·{' '}
                          {lead.device === 'mobile' ? '📱 Cel' : '💻 PC'} ·{' '}
                          {formatShortDateTime(lead.createdAt)}
                        </div>
                      </div>
                      <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onCreateTrialFromLead(lead)}
                        >
                          <Clock size={12} />
                          Crear Prueba
                        </button>
                        {onDeleteLead && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Quitar de la lista"
                            onClick={() => onDeleteLead(lead.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
