import React from 'react';
import {
  CheckCircle2,
  Crown,
  Play,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { PlanTier } from '../types';
import { PLANS } from '../config/plans';

interface PitchModalProps {
  onClose: () => void;
  onLaunchPlanDemo: (plan: PlanTier) => void;
  hasDemoData: boolean;
  loadingDemo: boolean;
  onLoadDemoData: () => Promise<void>;
}

export const PitchModal: React.FC<PitchModalProps> = ({
  onClose,
  onLaunchPlanDemo,
  hasDemoData,
  loadingDemo,
  onLoadDemoData,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card pitch-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="pitch-header">
          <div>
            <div className="pitch-eyebrow">
              <TrendingUp size={13} />
              PRESENTACIÓN COMERCIAL · APPTIENDO
            </div>
            <h3 className="pitch-title">
              Cobra más rápido, no pierdas un solo fiado y controla tus ventas al instante
            </h3>
            <p className="pitch-sub">
              Sin pedir datos privados de costos ni márgenes: solo tus precios, ventas, inventario y fiados. Elige el plan ideal:
            </p>
          </div>
          <button
            type="button"
            className="ai-header-btn"
            onClick={onClose}
            aria-label="Cerrar presentación"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {!hasDemoData && (
            <div className="ai-promo-banner" style={{ marginBottom: 14 }}>
              <div>
                <strong style={{ fontSize: '0.88rem' }}>
                  ¿Vas a mostrar la app a un tendero ahora?
                </strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                  Carga en 1 segundo una tienda de ejemplo con 15 días de ventas reales, Top 9, inventario y fiados listos para mostrar.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loadingDemo}
                onClick={onLoadDemoData}
              >
                <Sparkles size={14} />
                {loadingDemo ? 'Cargando...' : 'Cargar Tienda Demo'}
              </button>
            </div>
          )}

          <div className="plans-showcase-grid">
            {(['basico', 'pro', 'top'] as PlanTier[]).map((tier) => {
              const meta = PLANS[tier];
              const isRecommended = tier === 'pro';
              const ctaLabel =
                tier === 'basico'
                  ? 'Probar Básico (Mostrador)'
                  : tier === 'pro'
                  ? 'Probar Pro (Reportes)'
                  : 'Probar Top (Coach IA)';

              return (
                <div
                  key={tier}
                  className={`plan-card tier-${tier} ${isRecommended ? 'is-recommended' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className={`plan-pill tier-${tier}`}>
                      {tier === 'top' && <Crown size={12} />}
                      {tier === 'pro' && <Sparkles size={12} />}
                      {meta.nombre}
                    </span>
                    {isRecommended && (
                      <span className="mora-badge ok" style={{ fontSize: '0.66rem' }}>
                        Más vendido
                      </span>
                    )}
                  </div>

                  <div className="plan-price tabular">{meta.precioSugerido}</div>
                  <p className="plan-tagline">{meta.tagline}</p>

                  <ul className="plan-feature-list">
                    {meta.features.map((f) => (
                      <li key={f}>
                        <CheckCircle2 size={14} />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    className={`btn btn-block btn-sm ${
                      tier === 'top'
                        ? 'btn-amber'
                        : tier === 'pro'
                        ? 'btn-primary'
                        : 'btn-secondary'
                    }`}
                    style={{ marginTop: 'auto', paddingTop: 10, paddingBottom: 10 }}
                    onClick={() => onLaunchPlanDemo(tier)}
                  >
                    <Play size={14} />
                    {ctaLabel}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
