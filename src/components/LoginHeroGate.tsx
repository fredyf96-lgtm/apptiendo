import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Store,
  User,
} from 'lucide-react';
import { getStandaloneBrowserUrl, isEmbeddedPreview } from '../firebase';
import { ADMIN_WHATSAPP } from '../config/plans';
import { openWhatsapp } from '../utils/whatsapp';

interface LoginHeroGateProps {
  onStoreLogin: (username: string, password: string) => Promise<string | null>;
  onAdminLogin: () => Promise<void>;
  errorMessage?: string;
  needsExternalBrowser?: boolean;
}

interface LivePreviewSlide {
  id: 'tienda' | 'moda' | 'comidas_rapidas' | 'restaurante';
  tabLabel: string;
  storeName: string;
  city: string;
  salesToday: string;
  delta: string;
  volumeLabel: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  bars: number[];
  sparkPoints: string;
  sparkArea: string;
  inventoryPulse: { item: string; status: string; urgent?: boolean }[];
  aiDirective: string;
}

const LIVE_SLIDES: LivePreviewSlide[] = [
  {
    id: 'tienda',
    tabLabel: 'Tienda de Barrio',
    storeName: 'Tienda La Esquina',
    city: 'POS 3 clics · Catálogo 20.000 refs',
    salesToday: '$1.248.500',
    delta: '+24% vs ayer',
    volumeLabel: '64 ventas hoy',
    secondaryMetricLabel: 'Recaudo inmediato',
    secondaryMetricValue: '88% Efectivo + Nequi',
    bars: [34, 48, 62, 54, 78, 92, 85],
    sparkPoints: '0,64 48,54 96,46 144,50 192,30 240,18 288,12',
    sparkArea: '0,78 0,64 48,54 96,46 144,50 192,30 240,18 288,12 288,78',
    inventoryPulse: [
      { item: 'Aceite Premier 1L', status: 'Quedan 2 uds · Sugerido surtir', urgent: true },
      { item: 'Arroz Diana 500g', status: 'Conteo dinámico · 26 uds' },
    ],
    aiDirective:
      'Coach IA: 3 vecinos superan 7 días de fiado ($154k). Envía cobro amable por WhatsApp en 1 clic.',
  },
  {
    id: 'moda',
    tabLabel: 'Pijamas y Ropa',
    storeName: 'Boutique Dulce Sueño',
    city: 'Control por Talla · Plan Separe',
    salesToday: '$1.685.000',
    delta: '+31% vs ayer',
    volumeLabel: '29 prendas hoy',
    secondaryMetricLabel: 'Talla líder hoy',
    secondaryMetricValue: 'Talla M · 46% rotación',
    bars: [28, 44, 58, 72, 66, 94, 88],
    sparkPoints: '0,68 48,58 96,44 144,34 192,38 240,15 288,10',
    sparkArea: '0,78 0,68 48,58 96,44 144,34 192,38 240,15 288,10 288,78',
    inventoryPulse: [
      { item: 'Pijama Satín · Talla M', status: 'Queda 1 ud · Reponer curva', urgent: true },
      { item: 'Plan Separe · Laura G.', status: 'Abono $50k · Ticket PDF enviado' },
    ],
    aiDirective:
      'Coach IA: Talla M lidera con 46% de salida. Lanza promo de últimas tallas S/XL a tus clientas VIP.',
  },
  {
    id: 'comidas_rapidas',
    tabLabel: 'Comidas Rápidas',
    storeName: 'Burger & Perros El Punto',
    city: 'Comanda Cocina · Turnos · Contado',
    salesToday: '$1.940.000',
    delta: '+28% vs ayer',
    volumeLabel: '74 pedidos hoy',
    secondaryMetricLabel: 'Hora pico cocina',
    secondaryMetricValue: 'Noche 7pm–10pm',
    bars: [22, 36, 48, 52, 74, 96, 90],
    sparkPoints: '0,70 48,62 96,52 144,48 192,28 240,12 288,14',
    sparkArea: '0,78 0,70 48,62 96,52 144,48 192,28 240,12 288,14 288,78',
    inventoryPulse: [
      { item: 'Pan Brioche Burger', status: 'Insumo bajo (2 paq.) · Pedir', urgent: true },
      { item: 'Combo Burger + Papas', status: '#1 más pedido · 28 órdenes' },
    ],
    aiDirective:
      'Coach IA: 68% de pedidos llegan después de las 7pm. Dispara promo WhatsApp a las 6:15pm.',
  },
  {
    id: 'restaurante',
    tabLabel: 'Restaurante',
    storeName: 'Restaurante Sabor Criollo',
    city: 'Mesas Abiertas · Insumos · Caja',
    salesToday: '$2.840.000',
    delta: '+19% vs ayer',
    volumeLabel: '92 platos · 8 mesas',
    secondaryMetricLabel: 'Canal principal',
    secondaryMetricValue: 'En Mesa · 74%',
    bars: [38, 86, 95, 62, 54, 78, 72],
    sparkPoints: '0,58 48,26 96,14 144,40 192,44 240,24 288,20',
    sparkArea: '0,78 0,58 48,26 96,14 144,40 192,44 240,24 288,20 288,78',
    inventoryPulse: [
      { item: 'Carne Churrasco (kg)', status: 'Quedan 3 kg · Alerta cocina', urgent: true },
      { item: 'Almuerzo Ejecutivo', status: '34 platos servidos hoy' },
    ],
    aiDirective:
      'Coach IA: Tu pico es 12m–2:30pm. Envía el menú del día a tus comensales frecuentes a las 11:15am.',
  },
];

export const LoginHeroGate: React.FC<LoginHeroGateProps> = ({
  onStoreLogin,
  onAdminLogin,
  errorMessage,
  needsExternalBrowser,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);

  const [tab, setTab] = useState<'tienda' | 'admin'>('tienda');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!autoCycle) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % LIVE_SLIDES.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [autoCycle]);

  const activeSlide = LIVE_SLIDES[slideIdx];
  const displayedError = localError || errorMessage;

  async function handleStoreSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError('');
    if (!username.trim() || !password.trim()) {
      setLocalError('Escribe tu usuario (o celular) y tu clave de acceso.');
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

  return (
    <div className="gate-shell">
      {/* Subtle atmospheric lighting & tactile grain layer (no grid lines, no purple) */}
      <div className="gate-atmosphere" aria-hidden="true" />
      <div className="gate-grain" aria-hidden="true" />

      {/* Minimal Top Brand Bar */}
      <header className="gate-topbar">
        <div className="gate-brand">
          <div className="gate-brand-mark" aria-hidden="true">
            <Store size={20} strokeWidth={2.4} />
          </div>
          <div className="gate-brand-text">
            <span className="gate-brand-name">APPTIENDO</span>
            <span className="gate-brand-tag">OS Comercial · IA</span>
          </div>
        </div>
        <div className="gate-security-note">
          <Lock size={13} />
          <span>Acceso privado protegido</span>
        </div>
      </header>

      {/* Main Split Stage */}
      <main className="gate-stage">
        {/* TOP-LEFT (Desktop) / FIRST (Mobile): 2-Second Impact Headline */}
        <section className="gate-intro" aria-label="Plataforma comercial inteligente APPTIENDO">
          <div className="gate-eyebrow">
            SISTEMA INTELIGENTE PARA COMERCIOS EN COLOMBIA
          </div>

          <h1 className="gate-headline">
            Ventas, inventario e IA
            <span className="gate-headline-accent"> en tiempo real.</span>
          </h1>

          <p className="gate-lead">
            Factura en segundos, controla tu inventario dinámico, cobra con Ticket PDF por WhatsApp
            y toma decisiones con reportes ejecutivos e IA en vivo.
          </p>
        </section>

        {/* BOTTOM-LEFT (Desktop) / THIRD (Mobile): Live 4-Vertical Telemetry Showcase */}
        <section className="gate-showcase" aria-label="Vista en vivo de reportes e inteligencia artificial">
          {/* Interactive 4-Vertical Selector */}
          <div className="gate-vertical-tabs" role="tablist" aria-label="Modelos de negocio compatibles">
            {LIVE_SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === slideIdx}
                className={`gate-vtab ${idx === slideIdx ? 'active' : ''}`}
                onClick={() => {
                  setAutoCycle(false);
                  setSlideIdx(idx);
                }}
              >
                {slide.tabLabel}
              </button>
            ))}
          </div>

          {/* Live Dynamic Telemetry Surface (Single clean architectural glass slab) */}
          <div className="gate-telemetry" key={activeSlide.id}>
            <div className="gate-telemetry-top">
              <div>
                <div className="gate-telemetry-store">{activeSlide.storeName}</div>
                <div className="gate-telemetry-sub">{activeSlide.city}</div>
              </div>
              <div className="gate-telemetry-delta">
                <ArrowUpRight size={14} />
                <span>{activeSlide.delta}</span>
              </div>
            </div>

            <div className="gate-telemetry-kpis">
              <div>
                <div className="gate-kpi-label">Ventas en vivo hoy</div>
                <div className="gate-kpi-number tabular">{activeSlide.salesToday}</div>
                <div className="gate-kpi-foot">{activeSlide.volumeLabel}</div>
              </div>
              <div className="gate-kpi-right">
                <div className="gate-kpi-label">{activeSlide.secondaryMetricLabel}</div>
                <div className="gate-kpi-secondary">{activeSlide.secondaryMetricValue}</div>
              </div>
            </div>

            {/* Live Animated Sparkline + Volume Bars */}
            <div className="gate-chart-area" aria-hidden="true">
              <svg viewBox="0 0 288 80" preserveAspectRatio="none" className="gate-spark-svg">
                <defs>
                  <linearGradient id="gateSparkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polygon points={activeSlide.sparkArea} fill="url(#gateSparkFill)" />
                <polyline
                  points={activeSlide.sparkPoints}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="gate-spark-line"
                />
              </svg>
              <div className="gate-mini-bars">
                {activeSlide.bars.map((val, idx) => (
                  <span
                    key={idx}
                    className={`gate-mini-bar ${idx === activeSlide.bars.length - 2 ? 'peak' : ''}`}
                    style={{ height: `${val}%` }}
                  />
                ))}
              </div>
            </div>

            {/* Dynamic Inventory Pulse */}
            <div className="gate-pulse-row">
              {activeSlide.inventoryPulse.map((p) => (
                <div key={p.item} className={`gate-pulse-item ${p.urgent ? 'urgent' : ''}`}>
                  <span className="gate-pulse-name">{p.item}</span>
                  <span className="gate-pulse-status">{p.status}</span>
                </div>
              ))}
            </div>

            {/* Live AI Commercial Directive */}
            <div className="gate-ai-strip">
              <Sparkles size={15} className="gate-ai-icon" />
              <span>{activeSlide.aiDirective}</span>
            </div>
          </div>

          {/* Minimal Capability Footnotes */}
          <div className="gate-capabilities">
            <span>
              <BarChart3 size={14} /> Reportes Pro & Top
            </span>
            <span>
              <Boxes size={14} /> Inventario Dinámico
            </span>
            <span>
              <FileText size={14} /> Ticket PDF + WhatsApp
            </span>
            <span>
              <Sparkles size={14} /> Coach IA 24/7
            </span>
          </div>
        </section>

        {/* RIGHT (Desktop) / SECOND (Mobile): Elevated Protected Credentials Panel */}
        <section className="gate-auth-col" aria-label="Inicio de sesión protegido">
          <div className="gate-auth-card">
            <div className="gate-auth-head">
              <div className="gate-auth-lock">
                <Lock size={18} />
              </div>
              <div>
                <h2 className="gate-auth-title">Iniciar sesión</h2>
                <p className="gate-auth-sub">
                  Ingresa tus credenciales para acceder al sistema
                </p>
              </div>
            </div>

            {/* Mode Switcher: Negocio vs Administrador */}
            <div className="gate-role-tabs" role="tablist" aria-label="Tipo de acceso">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'tienda'}
                className={`gate-role-tab ${tab === 'tienda' ? 'active' : ''}`}
                onClick={() => {
                  setTab('tienda');
                  setLocalError('');
                }}
              >
                <Store size={15} />
                <span>Mi Negocio</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'admin'}
                className={`gate-role-tab ${tab === 'admin' ? 'active' : ''}`}
                onClick={() => {
                  setTab('admin');
                  setLocalError('');
                }}
              >
                <ShieldCheck size={15} />
                <span>Administrador</span>
              </button>
            </div>

            {displayedError && (
              <div className="gate-error-box" role="alert">
                <span>{displayedError}</span>
                {tab === 'admin' && (needsExternalBrowser || isEmbeddedPreview()) && (
                  <a
                    href={getStandaloneBrowserUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gate-error-link"
                  >
                    Abrir en navegador
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            )}

            {tab === 'tienda' ? (
              <form onSubmit={handleStoreSubmit} className="gate-form" noValidate>
                <div className="gate-field">
                  <label htmlFor="gate-store-user">Usuario o celular WhatsApp</label>
                  <div className="gate-input-wrap">
                    <User size={16} className="gate-input-icon" />
                    <input
                      id="gate-store-user"
                      type="text"
                      className="gate-input"
                      placeholder="Ej: 3132739519 o donpepe"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </div>
                </div>

                <div className="gate-field">
                  <label htmlFor="gate-store-pass">Clave de acceso</label>
                  <div className="gate-input-wrap">
                    <KeyRound size={16} className="gate-input-icon" />
                    <input
                      id="gate-store-pass"
                      type={showPassword ? 'text' : 'password'}
                      className="gate-input has-toggle"
                      placeholder="Escribe tu clave personal"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="gate-pass-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  id="gate-submit-btn"
                  type="submit"
                  className="gate-submit-btn"
                  disabled={loading}
                >
                  <span>{loading ? 'Verificando acceso...' : 'Ingresar a mi negocio'}</span>
                  {!loading && <ArrowRight size={17} />}
                </button>

                <p className="gate-role-hint">
                  Compatible con cuentas de <strong>Dueño</strong> y <strong>Cajero</strong> con su
                  clave propia.
                </p>
              </form>
            ) : (
              <div className="gate-admin-box">
                <div className="gate-admin-info">
                  <ShieldCheck size={20} color="#0f6e4f" />
                  <div>
                    <strong>Panel Maestro de Administración</strong>
                    <p>
                      Crea negocios y cajeros, asigna planes Básico / Pro / Top IA y presenta demos
                      en vivo.
                    </p>
                  </div>
                </div>
                <button
                  id="gate-admin-google-btn"
                  type="button"
                  className="gate-admin-btn"
                  disabled={loading}
                  onClick={handleAdminClick}
                >
                  <span>
                    {loading ? 'Conectando con Google...' : 'Ingresar como Administrador'}
                  </span>
                  {!loading && <ArrowRight size={16} />}
                </button>
              </div>
            )}

            <div className="gate-auth-footer">
              <span>¿Quieres activar APPTIENDO en tu negocio?</span>
              <button
                type="button"
                className="gate-wa-btn"
                onClick={() =>
                  openWhatsapp(
                    ADMIN_WHATSAPP,
                    'Hola 👋 Acabo de ver *APPTIENDO* y quiero solicitar usuario y demostración para mi negocio.'
                  )
                }
              >
                <MessageCircle size={15} />
                Solicitar acceso por WhatsApp
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
