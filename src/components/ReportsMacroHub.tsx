import React from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Boxes,
  ChevronRight,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { formatCOP } from '../utils/format';

export type ReportSectionId = 'hub' | 'comerciales' | 'crm' | 'inventario' | 'auditoria';

interface ReportsMacroHubProps {
  activeSection: ReportSectionId;
  onSelectSection: (section: ReportSectionId) => void;
  activePeriodLabel: string;
  isFood: boolean;
  isModa: boolean;
  isSepare: boolean;
  hasCredit: boolean;
  isTop: boolean;
  // Comerciales preview
  totalVentas: number;
  numVentas: number;
  ticketPromedio: number;
  metaPct: number;
  trendPct?: number | null;
  // CRM preview
  captureRatePct: number;
  capturedInPeriod: number;
  clientsWithWaCount: number;
  authorizedPromos: number;
  carteraTotal: number;
  // Inventario preview
  inventarioCount: number;
  totalStockUnits: number;
  invAlertCount: number;
  providerCount: number;
  sizeCount: number;
  // Auditoría preview
  cierresCount: number;
  lastCierreDiff?: number | null;
}

const PILLARS: { id: Exclude<ReportSectionId, 'hub'>; label: string }[] = [
  { id: 'comerciales', label: 'Comerciales' },
  { id: 'crm', label: 'CRM' },
  { id: 'inventario', label: 'Inventario' },
  { id: 'auditoria', label: 'Auditoría' },
];

export const ReportsMacroHub: React.FC<ReportsMacroHubProps> = ({
  activeSection,
  onSelectSection,
  activePeriodLabel,
  isFood,
  isModa,
  isSepare,
  hasCredit,
  isTop,
  totalVentas,
  numVentas,
  ticketPromedio,
  metaPct,
  trendPct,
  captureRatePct,
  capturedInPeriod,
  clientsWithWaCount,
  authorizedPromos,
  carteraTotal,
  inventarioCount,
  totalStockUnits,
  invAlertCount,
  providerCount,
  sizeCount,
  cierresCount,
  lastCierreDiff,
}) => {
  if (activeSection !== 'hub') {
    return (
      <div className="report-pillar-nav">
        <button
          type="button"
          className="report-back-btn"
          onClick={() => onSelectSection('hub')}
        >
          <ArrowLeft size={15} />
          Menú Reportes
        </button>
        <div className="report-pillar-pills" role="tablist" aria-label="Áreas de reportes">
          {PILLARS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={activeSection === sec.id}
              className={`report-pillar-pill ${activeSection === sec.id ? 'active' : ''}`}
              onClick={() => onSelectSection(sec.id)}
            >
              {sec.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="report-hub-wrap">
      <div className="report-hub-intro">
        <span>
          Elige el área que quieres analizar · <strong>{activePeriodLabel}</strong>
        </span>
      </div>

      <div className="report-macro-grid">
        {/* 1. COMERCIALES */}
        <button
          type="button"
          className="report-macro-card theme-emerald"
          onClick={() => onSelectSection('comerciales')}
        >
          <div className="report-macro-top">
            <div className="report-macro-icon emerald">
              <BarChart3 size={22} />
            </div>
            <div className="report-macro-badges">
              {typeof trendPct === 'number' && (
                <span className={`trend-pill ${trendPct >= 0 ? 'up' : 'down'}`}>
                  {trendPct >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                  {trendPct >= 0 ? '+' : ''}
                  {trendPct}%
                </span>
              )}
              <span className="report-macro-arrow">
                <ChevronRight size={18} />
              </span>
            </div>
          </div>
          <div className="report-macro-title">Comerciales</div>
          <div className="report-macro-metric tabular">{formatCOP(totalVentas)}</div>
          <div className="report-macro-meta">
            {numVentas} {isFood ? 'pedidos' : 'ventas'} · Ticket prom.{' '}
            <strong>{formatCOP(ticketPromedio)}</strong> · Meta hoy {metaPct}%
          </div>
          <div className="report-macro-tags">
            <span>Ventas y recaudo</span>
            <span>Categorías y marcas</span>
            <span>Horas pico</span>
            {isTop && <span>Proyección IA</span>}
          </div>
        </button>

        {/* 2. CRM */}
        <button
          type="button"
          className="report-macro-card theme-sky"
          onClick={() => onSelectSection('crm')}
        >
          <div className="report-macro-top">
            <div className="report-macro-icon sky">
              <Users size={22} />
            </div>
            <div className="report-macro-badges">
              <span
                className={`report-macro-status ${
                  captureRatePct >= 70 ? 'ok' : captureRatePct >= 40 ? 'warn' : 'late'
                }`}
              >
                {captureRatePct}% captura WA
              </span>
              <span className="report-macro-arrow">
                <ChevronRight size={18} />
              </span>
            </div>
          </div>
          <div className="report-macro-title">CRM</div>
          <div className="report-macro-metric tabular">
            {clientsWithWaCount}{' '}
            <small>{clientsWithWaCount === 1 ? 'cliente' : 'clientes'}</small>
          </div>
          <div className="report-macro-meta">
            {capturedInPeriod}/{numVentas} con WhatsApp
            {hasCredit
              ? ` · ${isSepare ? 'Separe' : 'Cartera'}: ${formatCOP(carteraTotal)}`
              : ` · ${authorizedPromos} listos para promos`}
          </div>
          <div className="report-macro-tags">
            <span>Captura por día</span>
            <span>Por cajero</span>
            <span>Recompra</span>
            {hasCredit && <span>{isSepare ? 'Salud Separe' : 'Salud Cartera'}</span>}
          </div>
        </button>

        {/* 3. INVENTARIO */}
        <button
          type="button"
          className="report-macro-card theme-amber"
          onClick={() => onSelectSection('inventario')}
        >
          <div className="report-macro-top">
            <div className="report-macro-icon amber">
              <Boxes size={22} />
            </div>
            <div className="report-macro-badges">
              <span className={`report-macro-status ${invAlertCount > 0 ? 'warn' : 'ok'}`}>
                {invAlertCount > 0 ? `${invAlertCount} por surtir` : 'Stock al día'}
              </span>
              <span className="report-macro-arrow">
                <ChevronRight size={18} />
              </span>
            </div>
          </div>
          <div className="report-macro-title">Inventario</div>
          <div className="report-macro-metric tabular">
            {inventarioCount}{' '}
            <small>{isFood ? 'items' : isModa ? 'tallas/refs' : 'referencias'}</small>
          </div>
          <div className="report-macro-meta">
            {totalStockUnits.toLocaleString('es-CO')} uds en conteo
            {providerCount > 0 ? ` · ${providerCount} proveedores` : ''}
            {sizeCount > 0 ? ` · ${sizeCount} tallas` : ''}
          </div>
          <div className="report-macro-tags">
            <span>Semáforo rotación</span>
            <span>Stock bajo</span>
            {isModa && <span>Curva de tallas</span>}
            {isFood && <span>Insumos cocina</span>}
            <span>Proveedores</span>
          </div>
        </button>

        {/* 4. AUDITORÍA */}
        <button
          type="button"
          className="report-macro-card theme-violet"
          onClick={() => onSelectSection('auditoria')}
        >
          <div className="report-macro-top">
            <div className="report-macro-icon violet">
              <ShieldCheck size={22} />
            </div>
            <div className="report-macro-badges">
              <span className="report-macro-status neutral">
                {cierresCount} {cierresCount === 1 ? 'cierre' : 'cierres'}
              </span>
              <span className="report-macro-arrow">
                <ChevronRight size={18} />
              </span>
            </div>
          </div>
          <div className="report-macro-title">Auditoría</div>
          <div className="report-macro-metric tabular">
            {numVentas} <small>{isFood ? 'pedidos' : 'transacciones'}</small>
          </div>
          <div className="report-macro-meta">
            {typeof lastCierreDiff === 'number'
              ? `Último arqueo: ${
                  lastCierreDiff === 0
                    ? 'Cuadrado ($0)'
                    : lastCierreDiff > 0
                    ? `+${formatCOP(lastCierreDiff)}`
                    : `-${formatCOP(Math.abs(lastCierreDiff))}`
                }`
              : 'Aún sin cierres de caja registrados'}
          </div>
          <div className="report-macro-tags">
            <span>Cierres de caja</span>
            <span>Control cajeros</span>
            <span>Últimas 10 ventas</span>
            <span>Borrar transacciones</span>
          </div>
        </button>
      </div>
    </div>
  );
};
