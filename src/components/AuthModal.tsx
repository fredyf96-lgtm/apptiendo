import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { getStandaloneBrowserUrl, isEmbeddedPreview } from '../firebase';

interface AuthModalProps {
  onClose: () => void;
  onSelectEntry: (role: 'tienda' | 'admin') => Promise<void>;
  errorMessage?: string;
  needsExternalBrowser?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onClose,
  onSelectEntry,
  errorMessage,
  needsExternalBrowser,
}) => {
  const [loadingRole, setLoadingRole] = useState<'tienda' | 'admin' | null>(null);

  async function handlePick(role: 'tienda' | 'admin') {
    setLoadingRole(role);
    try {
      await onSelectEntry(role);
    } finally {
      setLoadingRole(null);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Ingresar a APPTIENDO</h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Elige tu tipo de acceso con cuenta de Google
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {errorMessage && (
            <div className="status-banner warn" style={{ width: '100%', margin: 0 }} role="alert">
              <span>{errorMessage}</span>
              {(needsExternalBrowser || isEmbeddedPreview()) && (
                <a
                  href={getStandaloneBrowserUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="banner-link"
                >
                  Abrir en el navegador
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          )}

          {/* Option 1: New Storekeeper / Store User */}
          <div className="entry-role-card store">
            <div className="entry-role-head">
              <div className="entry-role-icon store">
                <Store size={20} />
              </div>
              <div>
                <h4 className="entry-role-title">Nuevo Ingreso / Mi Tienda</h4>
                <p className="entry-role-sub">Para tenderos nuevos o tiendas ya activas</p>
              </div>
            </div>
            <ul className="plan-feature-list">
              <li>
                <CheckCircle2 size={14} />
                <span>Crea tu tienda en 10 segundos y guarda tus ventas, stock y fiados</span>
              </li>
              <li>
                <CheckCircle2 size={14} />
                <span>Inicia en Plan Básico o activa automáticamente el plan asignado por tu asesor</span>
              </li>
            </ul>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={loadingRole !== null}
              onClick={() => handlePick('tienda')}
            >
              {loadingRole === 'tienda'
                ? 'Conectando con Google...'
                : 'Ingresar como Tienda (Google)'}
            </button>
          </div>

          {/* Option 2: Administrator */}
          <div className="entry-role-card admin">
            <div className="entry-role-head">
              <div className="entry-role-icon admin">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h4 className="entry-role-title">Acceso Administrador</h4>
                <p className="entry-role-sub">Exclusivo para el dueño de APPTIENDO</p>
              </div>
            </div>
            <ul className="plan-feature-list">
              <li>
                <CheckCircle2 size={14} />
                <span>Crea perfiles de clientes y asigna planes Básico, Pro o Top + IA</span>
              </li>
              <li>
                <CheckCircle2 size={14} />
                <span>Activa, pausa licencias y usa el simulador comercial en vivo</span>
              </li>
            </ul>
            <button
              type="button"
              className="btn btn-admin btn-block"
              disabled={loadingRole !== null}
              onClick={() => handlePick('admin')}
            >
              {loadingRole === 'admin'
                ? 'Verificando administrador...'
                : 'Ingresar como Administrador (Google)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
