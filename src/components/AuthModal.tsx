import React, { useState } from 'react';
import {
  ExternalLink,
  KeyRound,
  MessageCircle,
  ShieldCheck,
  Store,
  User,
  X,
} from 'lucide-react';
import { getStandaloneBrowserUrl, isEmbeddedPreview } from '../firebase';
import { ADMIN_WHATSAPP } from '../config/plans';
import { openWhatsapp } from '../utils/whatsapp';

interface AuthModalProps {
  onClose: () => void;
  onStoreLogin: (username: string, password: string) => Promise<string | null>;
  onAdminLogin: () => Promise<void>;
  errorMessage?: string;
  needsExternalBrowser?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onClose,
  onStoreLogin,
  onAdminLogin,
  errorMessage,
  needsExternalBrowser,
}) => {
  const [tab, setTab] = useState<'tienda' | 'admin'>('tienda');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleStoreSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError('');
    if (!username.trim() || !password.trim()) {
      setLocalError('Escribe tu usuario (o celular) y tu clave.');
      return;
    }
    setLoading(true);
    try {
      const err = await onStoreLogin(username, password);
      if (err) setLocalError(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminClick() {
    setLocalError('');
    setLoading(true);
    try {
      await onAdminLogin();
    } finally {
      setLoading(false);
    }
  }

  const displayedError = localError || errorMessage;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/logo-icon.png"
              alt="APPTIENDO"
              style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }}
            />
            <div>
              <h3 className="modal-title">Ingresar a APPTIENDO</h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Dueño, cajero (con su clave propia) o administrador
              </p>
            </div>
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

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Mode Switcher: Tienda vs Administrador */}
          <div className="subtabs" style={{ width: '100%' }}>
            <button
              type="button"
              className={`subtab ${tab === 'tienda' ? 'active' : ''}`}
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              onClick={() => {
                setTab('tienda');
                setLocalError('');
              }}
            >
              <Store size={15} />
              Ingreso Tienda
            </button>
            <button
              type="button"
              className={`subtab ${tab === 'admin' ? 'active' : ''}`}
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              onClick={() => {
                setTab('admin');
                setLocalError('');
              }}
            >
              <ShieldCheck size={15} />
              Administrador
            </button>
          </div>

          {displayedError && (
            <div className="status-banner warn" style={{ width: '100%', margin: 0 }} role="alert">
              <span>{displayedError}</span>
              {tab === 'admin' && (needsExternalBrowser || isEmbeddedPreview()) && (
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

          {tab === 'tienda' ? (
            <form onSubmit={handleStoreSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="field" style={{ marginBottom: 2 }}>
                <label htmlFor="login-store-user">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <User size={13} /> Usuario o celular WhatsApp
                  </span>
                </label>
                <input
                  id="login-store-user"
                  type="text"
                  className="input"
                  placeholder="Ej: 3132739519 o donpepe"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="field" style={{ marginBottom: 4 }}>
                <label htmlFor="login-store-pass">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <KeyRound size={13} /> Clave de acceso
                  </span>
                </label>
                <input
                  id="login-store-pass"
                  type="password"
                  className="input"
                  placeholder="Tu clave entregada por tu asesor"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={loading}
                style={{ padding: '12px 16px' }}
              >
                {loading ? 'Ingresando...' : 'Entrar a mi Tienda'}
              </button>

              <div
                style={{
                  textAlign: 'center',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border-subtle)',
                  fontSize: '0.78rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                <p style={{ margin: '0 0 8px' }}>
                  ¿Todavía no tienes usuario para tu tienda? Solicita tu acceso directamente:
                </p>
                <button
                  type="button"
                  className="btn btn-wa btn-sm"
                  onClick={() =>
                    openWhatsapp(
                      ADMIN_WHATSAPP,
                      'Hola 👋 Quiero solicitar un usuario y clave para mi tienda en *APPTIENDO*.'
                    )
                  }
                >
                  <MessageCircle size={14} />
                  Solicitar acceso por WhatsApp
                </button>
              </div>
            </form>
          ) : (
            <div className="entry-role-card admin">
              <div className="entry-role-head">
                <div className="entry-role-icon admin">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h4 className="entry-role-title">Acceso Administrador</h4>
                  <p className="entry-role-sub">
                    Exclusivo para crear tiendas, asignar planes y administrar licencias
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-admin btn-block"
                disabled={loading}
                onClick={handleAdminClick}
              >
                {loading
                  ? 'Conectando con Google...'
                  : 'Ingresar como Administrador (Google)'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
