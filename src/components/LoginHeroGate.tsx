import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Layers,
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
  authReady?: boolean;
  onStoreLogin: (username: string, password: string) => Promise<string | null>;
  onAdminLogin: () => Promise<void>;
  errorMessage?: string;
  needsExternalBrowser?: boolean;
}

type PlanInterestId = 'basico' | 'pro' | 'top';

interface LivePreviewSlide {
  id: 'tienda' | 'moda' | 'comidas_rapidas' | 'restaurante';
  tabLabel: string;
  shortVertical: string;
  storeName: string;
  city: string;
  salesToday: string;
  delta: string;
  volumeLabel: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  sparkTitle: string;
  sparkTag: string;
  sparkDays: string[];
  sparkPoints: string;
  sparkArea: string;
  sparkEnd: { x: number; y: number };
  barsTitle: string;
  barsTag: string;
  bars: { label: string; pct: number; peak?: boolean }[];
  inventoryPulse: { item: string; status: string; urgent?: boolean }[];
  aiDirective: string;
  planPitch: Record<
    PlanInterestId,
    {
      headline: string;
      summary: string;
      bullets: string[];
    }
  >;
}

const PLAN_OPTIONS: {
  id: PlanInterestId;
  label: string;
  tag: string;
}[] = [
  { id: 'basico', label: 'Básico', tag: 'Control diario' },
  { id: 'pro', label: 'Pro', tag: 'Reportes PDF' },
  { id: 'top', label: 'Top + IA', tag: 'Coach IA 24/7' },
];

const LIVE_SLIDES: LivePreviewSlide[] = [
  {
    id: 'tienda',
    tabLabel: 'Tienda de Barrio',
    shortVertical: 'Tienda de Barrio',
    storeName: 'Tienda La Esquina',
    city: 'POS en 3 clics · Catálogo 20.000 refs',
    salesToday: '$1.248.500',
    delta: '+24% vs ayer',
    volumeLabel: '64 ventas registradas hoy',
    secondaryMetricLabel: 'Recaudo inmediato',
    secondaryMetricValue: '88% Efectivo + Nequi',
    sparkTitle: 'Tendencia de ventas · 7 días',
    sparkTag: 'Máx. $1.42M',
    sparkDays: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Hoy'],
    sparkPoints: '0,62 48,53 96,46 144,49 192,31 240,17 288,12',
    sparkArea: '0,78 0,62 48,53 96,46 144,49 192,31 240,17 288,12 288,78',
    sparkEnd: { x: 288, y: 12 },
    barsTitle: 'Flujo por franja',
    barsTag: 'Pico 6pm',
    bars: [
      { label: '8a', pct: 42 },
      { label: '10a', pct: 56 },
      { label: '12p', pct: 68 },
      { label: '2p', pct: 52 },
      { label: '4p', pct: 74 },
      { label: '6p', pct: 95, peak: true },
      { label: '8p', pct: 80 },
    ],
    inventoryPulse: [
      { item: 'Aceite Premier 1L', status: 'Quedan 2 uds · Sugerido surtir', urgent: true },
      { item: 'Arroz Diana 500g', status: 'Conteo dinámico · 26 uds' },
    ],
    aiDirective:
      'Coach IA: 3 vecinos superan 7 días de fiado ($154k). Envía cobro amable por WhatsApp en 1 clic.',
    planPitch: {
      basico: {
        headline: 'Orden total en tu mostrador desde el primer día',
        summary:
          'Factura en 3 clics con los 6 más vendidos, lleva conteo dinámico de inventario y controla tus fiados enviando el Ticket PDF directo al WhatsApp del cliente.',
        bullets: [
          'Facturación rápida + cajón monedero',
          'Libreta de fiados con abonos y WhatsApp',
          'Cierre de caja diario al dueño',
        ],
      },
      pro: {
        headline: 'Descubre exactamente qué te deja más plata cada semana',
        summary:
          'Suma reportes visuales por categoría, marca y proveedor, comparativos vs ayer/semana/mes pasado, horas pico y exportación en PDF para decidir sin adivinar.',
        bullets: [
          'Top categorías, marcas y proveedores',
          'Comparativo automático vs periodo anterior',
          'Base de clientes VIP y lanzador de promos',
        ],
      },
      top: {
        headline: 'Un asesor comercial con IA vigilando tu tienda 24/7',
        summary:
          'Incluye todo lo de Pro más Coach IA en vivo: detecta productos quietos, sugiere qué surtir antes de agotarte y redacta mensajes de cobro y promos listos para enviar.',
        bullets: [
          'Coach IA conectado a tus ventas reales',
          'Alertas inteligentes de reposición y cartera',
          'Asesoría estratégica prioritaria por WhatsApp',
        ],
      },
    },
  },
  {
    id: 'moda',
    tabLabel: 'Pijamas y Ropa',
    shortVertical: 'Pijamas y Ropa',
    storeName: 'Boutique Dulce Sueño',
    city: 'Control por Talla · Plan Separe',
    salesToday: '$1.685.000',
    delta: '+31% vs ayer',
    volumeLabel: '29 prendas vendidas hoy',
    secondaryMetricLabel: 'Talla líder hoy',
    secondaryMetricValue: 'Talla M · 46% salida',
    sparkTitle: 'Evolución de ventas · 7 días',
    sparkTag: 'Máx. $1.95M',
    sparkDays: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Hoy'],
    sparkPoints: '0,66 48,57 96,44 144,35 192,39 240,16 288,11',
    sparkArea: '0,78 0,66 48,57 96,44 144,35 192,39 240,16 288,11 288,78',
    sparkEnd: { x: 288, y: 11 },
    barsTitle: 'Salida por talla',
    barsTag: 'Líder M',
    bars: [
      { label: 'XS', pct: 30 },
      { label: 'S', pct: 64 },
      { label: 'M', pct: 96, peak: true },
      { label: 'L', pct: 78 },
      { label: 'XL', pct: 52 },
      { label: '2X', pct: 36 },
      { label: 'Ún', pct: 48 },
    ],
    inventoryPulse: [
      { item: 'Pijama Satín · Talla M', status: 'Queda 1 ud · Reponer curva', urgent: true },
      { item: 'Plan Separe · Laura G.', status: 'Abono $50k · Ticket PDF enviado' },
    ],
    aiDirective:
      'Coach IA: Talla M lidera con 46% de salida. Lanza promo de últimas tallas S/XL a tus clientas VIP.',
    planPitch: {
      basico: {
        headline: 'Control claro por talla y Plan Separe sin enredos',
        summary:
          'Registra cada prenda con su talla exacta, gestiona Plan Separe con fecha compromiso, regla de 5 días y envío automático del comprobante PDF por WhatsApp.',
        bullets: [
          'Inventario y ventas detalladas por talla',
          'Plan Separe con abonos y política clara',
          'Ticket PDF profesional al WhatsApp',
        ],
      },
      pro: {
        headline: 'Sabe qué tallas y estilos rotan antes de pedir colección',
        summary:
          'Visualiza rotación por talla, marcas líderes, prendas que se están quedando quietas y el estado completo de tus separes con reportes descargables en PDF.',
        bullets: [
          'Ranking de tallas y estilos más rentables',
          'Semáforo de separes próximos a vencer',
          'Promociones por WhatsApp a clientas VIP',
        ],
      },
      top: {
        headline: 'Inteligencia artificial para multiplicar tu recompra',
        summary:
          'Tu Coach IA detecta curvas incompletas, te avisa qué tallas reponer primero y arma campañas personalizadas para liquidar saldos y traer de vuelta a tus clientas.',
        bullets: [
          'Coach IA especializado en moda y tallaje',
          'Estrategias automáticas para rotar saldos',
          'Acompañamiento comercial directo por WhatsApp',
        ],
      },
    },
  },
  {
    id: 'comidas_rapidas',
    tabLabel: 'Comidas Rápidas',
    shortVertical: 'Comidas Rápidas',
    storeName: 'Burger & Perros El Punto',
    city: 'Comanda Cocina · Turnos · Contado',
    salesToday: '$1.940.000',
    delta: '+28% vs ayer',
    volumeLabel: '74 pedidos despachados hoy',
    secondaryMetricLabel: 'Franja pico cocina',
    secondaryMetricValue: 'Noche 7pm – 10pm',
    sparkTitle: 'Ritmo de ventas · 7 días',
    sparkTag: 'Máx. $2.45M',
    sparkDays: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Hoy'],
    sparkPoints: '0,68 48,60 96,52 144,47 192,27 240,12 288,15',
    sparkArea: '0,78 0,68 48,60 96,52 144,47 192,27 240,12 288,15 288,78',
    sparkEnd: { x: 288, y: 15 },
    barsTitle: 'Pedidos por hora',
    barsTag: 'Pico 8pm',
    bars: [
      { label: '4p', pct: 24 },
      { label: '5p', pct: 38 },
      { label: '6p', pct: 56 },
      { label: '7p', pct: 84 },
      { label: '8p', pct: 98, peak: true },
      { label: '9p', pct: 90 },
      { label: '10p', pct: 66 },
    ],
    inventoryPulse: [
      { item: 'Pan Brioche Burger', status: 'Insumo bajo (2 paq.) · Pedir', urgent: true },
      { item: 'Combo Burger + Papas', status: '#1 más pedido · 28 órdenes' },
    ],
    aiDirective:
      'Coach IA: 68% de pedidos llegan después de las 7pm. Dispara promo WhatsApp a las 6:15pm.',
    planPitch: {
      basico: {
        headline: 'Despacha rápido en hora pico sin perder un solo pedido',
        summary:
          'Toma órdenes en segundos (en local, para llevar o domicilio), cobra ágil al contado, controla tus insumos clave de cocina y cierra caja al terminar el turno.',
        bullets: [
          'Comanda rápida por turno y canal de entrega',
          'Conteo de insumos (pan, carne, queso, salsas)',
          'Cierre de caja exacto por cajero',
        ],
      },
      pro: {
        headline: 'Mide tus combos estrella, horarios pico y domicilios',
        summary:
          'Identifica qué combos jalan más ticket, compara fin de semana vs entre semana, controla el peso de domicilios y descarga tu reporte ejecutivo en PDF.',
        bullets: [
          'Mix de canales: local vs domicilio vs llevar',
          'Curva exacta de horas pico en cocina',
          'Campañas WhatsApp para noches flojas',
        ],
      },
      top: {
        headline: 'Coach IA para llenar tu cocina incluso entre semana',
        summary:
          'Analiza tus platos de mayor salida, te alerta qué insumos comprar antes del viernes y crea promociones nocturnas listas para disparar a tu base de clientes.',
        bullets: [
          'Coach IA con ideas de combos y ticket promedio',
          'Alertas preventivas de insumos críticos',
          'Asesoría VIP directa por WhatsApp',
        ],
      },
    },
  },
  {
    id: 'restaurante',
    tabLabel: 'Restaurante',
    shortVertical: 'Restaurante',
    storeName: 'Restaurante Sabor Criollo',
    city: 'Mesas Abiertas · Insumos · Caja',
    salesToday: '$2.840.000',
    delta: '+19% vs ayer',
    volumeLabel: '92 platos · 8 mesas activas',
    secondaryMetricLabel: 'Canal principal',
    secondaryMetricValue: 'En Mesa · 74% ventas',
    sparkTitle: 'Ingresos diarios · 7 días',
    sparkTag: 'Máx. $3.20M',
    sparkDays: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Hoy'],
    sparkPoints: '0,56 48,28 96,15 144,39 192,42 240,22 288,18',
    sparkArea: '0,78 0,56 48,28 96,15 144,39 192,42 240,22 288,18 288,78',
    sparkEnd: { x: 288, y: 18 },
    barsTitle: 'Servicio por franja',
    barsTag: 'Pico 1pm',
    bars: [
      { label: '11a', pct: 34 },
      { label: '12p', pct: 86 },
      { label: '1p', pct: 98, peak: true },
      { label: '2p', pct: 72 },
      { label: '4p', pct: 36 },
      { label: '7p', pct: 78 },
      { label: '8p', pct: 68 },
    ],
    inventoryPulse: [
      { item: 'Carne Churrasco (kg)', status: 'Quedan 3 kg · Alerta cocina', urgent: true },
      { item: 'Almuerzo Ejecutivo', status: '34 platos servidos hoy' },
    ],
    aiDirective:
      'Coach IA: Tu pico es 12m–2:30pm. Envía el menú del día a tus comensales frecuentes a las 11:15am.',
    planPitch: {
      basico: {
        headline: 'Control sereno de mesas, insumos y caja cada servicio',
        summary:
          'Registra mesas, platos y bebidas con claridad, lleva el conteo real de insumos de cocina (carnes, granos, lácteos) y entrega cuenta con Ticket PDF por WhatsApp.',
        bullets: [
          'Facturación ágil por mesa o para llevar',
          'Conteo de insumos y alertas de cocina',
          'Cierre de caja auditado por turno',
        ],
      },
      pro: {
        headline: 'Visibilidad total de almuerzos, cenas y platos estrella',
        summary:
          'Compara tus servicios de mediodía y noche, detecta qué platos rotan más rápido, revisa proveedores clave y comparte reportes en PDF con un toque.',
        bullets: [
          'Reporte de franjas almuerzo vs cena',
          'Ranking de platos, bebidas y proveedores',
          'Envío rápido del menú diario a clientes frecuentes',
        ],
      },
      top: {
        headline: 'Tu restaurante guiado por datos reales e IA en vivo',
        summary:
          'Combina reportes Pro con un Coach IA que proyecta insumos para el fin de semana, sugiere platos rentables y mantiene llenas tus mesas con campañas precisas.',
        bullets: [
          'Coach IA entrenado en tu historial de servicio',
          'Planificación inteligente de compras e insumos',
          'Soporte y estrategia prioritaria por WhatsApp',
        ],
      },
    },
  },
];

export const LoginHeroGate: React.FC<LoginHeroGateProps> = ({
  authReady = true,
  onStoreLogin,
  onAdminLogin,
  errorMessage,
  needsExternalBrowser,
}) => {
  // Choreographed 3-phase fluid transition:
  // 'brand' (centered APPTIENDO emblem draws & breathes ~1.7s) -> 'handoff' (780ms smooth dissolve upward into login) -> 'ready'
  const [minIntroDone, setMinIntroDone] = useState(false);
  const [introPhase, setIntroPhase] = useState<'brand' | 'handoff' | 'ready'>('brand');

  const [slideIdx, setSlideIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);

  // Personalized plan explorer state
  const [visitorName, setVisitorName] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<PlanInterestId>('top');

  // Auth form state
  const [tab, setTab] = useState<'tienda' | 'admin'>('tienda');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [loading, setLoading] = useState(false);

  // Guarantee the brand intro is seen calmly & naturally (never a <0.5s blink)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minMs = prefersReduced ? 450 : 1750;
    const t = window.setTimeout(() => setMinIntroDone(true), minMs);
    return () => window.clearTimeout(t);
  }, []);

  // Once auth is ready and minimum serene intro duration elapsed, perform silky handoff
  useEffect(() => {
    if (!authReady || !minIntroDone || introPhase !== 'brand') return;
    setIntroPhase('handoff');
  }, [authReady, minIntroDone, introPhase]);

  useEffect(() => {
    if (introPhase !== 'handoff') return;
    const t = window.setTimeout(() => setIntroPhase('ready'), 820);
    return () => window.clearTimeout(t);
  }, [introPhase]);

  useEffect(() => {
    if (!autoCycle || introPhase !== 'ready') return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % LIVE_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [autoCycle, introPhase]);

  const activeSlide = LIVE_SLIDES[slideIdx];
  const activePlanPitch = activeSlide.planPitch[selectedPlan];
  const activePlanMeta =
    PLAN_OPTIONS.find((p) => p.id === selectedPlan) || PLAN_OPTIONS[2];
  const cleanName = visitorName.trim().split(/\s+/)[0] || '';
  const formattedName = cleanName
    ? cleanName.charAt(0).toUpperCase() + cleanName.slice(1)
    : '';

  const displayedError = localError || errorMessage;
  const contentRevealed = introPhase !== 'brand';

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

  function handleRequestDemoWhatsapp() {
    const intro = formattedName
      ? `Hola 👋 Soy *${formattedName}*, estuve viendo *APPTIENDO*`
      : 'Hola 👋 Estuve viendo *APPTIENDO*';
    const msg = `${intro} y me interesa el *Plan ${activePlanMeta.label}* para mi negocio de *${activeSlide.shortVertical}*. Quisiera solicitar acceso y demostración.`;
    openWhatsapp(ADMIN_WHATSAPP, msg);
  }

  return (
    <div className={`gate-shell ${contentRevealed ? 'is-revealed' : 'is-intro'}`}>
      {/* Calm organic ambient light & subtle grain — single harmonious atmosphere */}
      <div className="gate-atmosphere" aria-hidden="true" />
      <div className="gate-grain" aria-hidden="true" />

      {/* Choreographed Opening Brand Reveal Overlay (natural ~1.75s presence + silky 820ms handoff) */}
      {introPhase !== 'ready' && (
        <div
          className={`gate-intro-overlay ${introPhase === 'handoff' ? 'is-handoff' : ''}`}
          role="status"
          aria-live="polite"
          onClick={() => {
            if (authReady && introPhase === 'brand') setIntroPhase('handoff');
          }}
        >
          <div className="gate-intro-halo" aria-hidden="true" />
          <div className="gate-intro-center">
            <div className="gate-intro-emblem" aria-hidden="true">
              <svg
                width="42"
                height="42"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  className="gate-intro-stroke-main"
                  d="M4 18.5L10.6 5.2C11.15 4.1 12.85 4.1 13.4 5.2L20 18.5"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  className="gate-intro-stroke-pulse"
                  d="M7.6 14.2H12.2L14 11.4L16.4 14.2"
                  stroke="#5eead4"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  className="gate-intro-dot"
                  cx="12"
                  cy="18.2"
                  r="1.6"
                  fill="#5eead4"
                />
              </svg>
            </div>
            <div className="gate-intro-wordmark">APPTIENDO</div>
            <div className="gate-intro-tagline">
              OS Comercial · Inteligencia en tiempo real
            </div>
            <div className="gate-intro-progress" aria-hidden="true">
              <span className="gate-intro-progress-bar" />
            </div>
          </div>
        </div>
      )}

      {/* Always-visible, fluid translucent Brand Header */}
      <header className="gate-topbar">
        <div className="gate-topbar-inner">
          <div className="gate-brand">
            <div className="gate-brand-mark" aria-hidden="true">
              {/* Bespoke APPTIENDO Geometric Emblem */}
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 18.5L10.6 5.2C11.15 4.1 12.85 4.1 13.4 5.2L20 18.5"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M7.6 14.2H12.2L14 11.4L16.4 14.2"
                  stroke="#6ee7b7"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="18.2" r="1.5" fill="#6ee7b7" />
              </svg>
            </div>
            <div className="gate-brand-text">
              <span className="gate-brand-name">APPTIENDO</span>
              <span className="gate-brand-tag">OS Comercial · IA en vivo</span>
            </div>
          </div>

          <div className="gate-security-note" title="Acceso privado protegido">
            <Lock size={13} />
            <span>Acceso privado</span>
          </div>
        </div>
      </header>

      {/* Unified Seamless Stage */}
      <main className="gate-stage">
        {/* TOP-LEFT (Desktop) / FIRST (Mobile): Serene Editorial Headline */}
        <section
          className="gate-intro"
          aria-label="Plataforma comercial inteligente APPTIENDO"
        >
          <div className="gate-eyebrow">
            INTELIGENCIA COMERCIAL PARA NEGOCIOS EN COLOMBIA
          </div>

          <h1 className="gate-headline">
            Ventas, inventario e IA
            <span className="gate-headline-accent"> en perfecta sintonía.</span>
          </h1>

          <p className="gate-lead">
            Un solo espacio sereno y rápido para facturar en segundos, cuidar tu inventario
            dinámico, enviar Ticket PDF por WhatsApp y decidir con reportes e IA en vivo.
          </p>
        </section>

        {/* RIGHT (Desktop) / SECOND (Mobile): Integrated Translucent Glass Credentials Panel */}
        <section className="gate-auth-col" aria-label="Inicio de sesión protegido">
          <div className="gate-auth-card">
            <div className="gate-auth-head">
              <div className="gate-auth-lock">
                <Lock size={17} />
              </div>
              <div>
                <h2 className="gate-auth-title">Iniciar sesión</h2>
                <p className="gate-auth-sub">
                  Ingresa tus credenciales para acceder a tu operación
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
                  Acceso seguro para <strong>Dueño</strong> y <strong>Cajero</strong> con su clave
                  propia.
                </p>
              </form>
            ) : (
              <div className="gate-admin-box">
                <div className="gate-admin-info">
                  <ShieldCheck size={19} className="gate-admin-shield" />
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
              <span>
                {formattedName
                  ? `${formattedName}, ¿activamos APPTIENDO en tu negocio?`
                  : '¿Quieres activar APPTIENDO en tu negocio?'}
              </span>
              <button
                type="button"
                className="gate-wa-btn"
                onClick={handleRequestDemoWhatsapp}
              >
                <MessageCircle size={15} />
                <span>
                  {formattedName
                    ? `Pedir Plan ${activePlanMeta.label} por WhatsApp`
                    : 'Solicitar acceso por WhatsApp'}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* BOTTOM-LEFT (Desktop) / THIRD (Mobile): Live Labeled Telemetry + Personalized Plan Explorer */}
        <section
          className="gate-showcase"
          aria-label="Vista en vivo de reportes, planes e inteligencia artificial"
        >
          {/* Interactive 4-Vertical Selector */}
          <div
            className="gate-vertical-tabs"
            role="tablist"
            aria-label="Modelos de negocio compatibles"
          >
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

          {/* Live Dynamic Telemetry Surface with Subtle Chart Titles & Aesthetic Labels */}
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
                <div className="gate-kpi-label">Ventas registradas hoy</div>
                <div className="gate-kpi-number tabular">{activeSlide.salesToday}</div>
                <div className="gate-kpi-foot">{activeSlide.volumeLabel}</div>
              </div>
              <div className="gate-kpi-right">
                <div className="gate-kpi-label">{activeSlide.secondaryMetricLabel}</div>
                <div className="gate-kpi-secondary">{activeSlide.secondaryMetricValue}</div>
              </div>
            </div>

            {/* Labeled Live Charts: Sparkline Trend + Hourly/Size Rhythm Bars */}
            <div className="gate-chart-area">
              <div className="gate-chart-col">
                <div className="gate-chart-head">
                  <span className="gate-chart-title">{activeSlide.sparkTitle}</span>
                  <span className="gate-chart-tag">{activeSlide.sparkTag}</span>
                </div>
                <div className="gate-spark-box" aria-hidden="true">
                  <svg
                    viewBox="0 0 288 80"
                    preserveAspectRatio="none"
                    className="gate-spark-svg"
                  >
                    <defs>
                      <linearGradient id="gateSparkFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <line
                      x1="0"
                      y1="26"
                      x2="288"
                      y2="26"
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 4"
                    />
                    <line
                      x1="0"
                      y1="52"
                      x2="288"
                      y2="52"
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 4"
                    />
                    <polygon points={activeSlide.sparkArea} fill="url(#gateSparkFill)" />
                    <polyline
                      points={activeSlide.sparkPoints}
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="gate-spark-line"
                    />
                    <circle
                      cx={activeSlide.sparkEnd.x}
                      cy={activeSlide.sparkEnd.y}
                      r="3.6"
                      fill="#a7f3d0"
                    />
                  </svg>
                </div>
                <div className="gate-axis-labels" aria-hidden="true">
                  {activeSlide.sparkDays.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
              </div>

              <div className="gate-chart-col">
                <div className="gate-chart-head">
                  <span className="gate-chart-title">{activeSlide.barsTitle}</span>
                  <span className="gate-chart-tag">{activeSlide.barsTag}</span>
                </div>
                <div className="gate-mini-bars" aria-hidden="true">
                  {activeSlide.bars.map((bar) => (
                    <div key={bar.label} className="gate-bar-col">
                      <div className="gate-bar-track">
                        <span
                          className={`gate-mini-bar ${bar.peak ? 'peak' : ''}`}
                          style={{ height: `${bar.pct}%` }}
                        />
                      </div>
                      <span className={`gate-bar-label ${bar.peak ? 'peak' : ''}`}>
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Dynamic Inventory Pulse */}
            <div className="gate-pulse-row">
              {activeSlide.inventoryPulse.map((p) => (
                <div
                  key={p.item}
                  className={`gate-pulse-item ${p.urgent ? 'urgent' : ''}`}
                >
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

          {/* Personalized Plan Explorer (Subtle First Name + Básico / Pro / Top + IA) */}
          <div className="gate-explorer" aria-label="Explorador personalizado de planes">
            <div className="gate-explorer-top">
              <div className="gate-explorer-title">
                <Layers size={14} />
                <span>Explora qué incluye cada plan</span>
              </div>
              <div className="gate-name-inline">
                <input
                  id="gate-visitor-name"
                  type="text"
                  maxLength={24}
                  className="gate-name-input"
                  placeholder="Tu primer nombre (opcional)"
                  aria-label="Tu primer nombre para personalizar el resumen"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                />
              </div>
            </div>

            <div className="gate-plan-pills" role="tablist" aria-label="Planes disponibles">
              {PLAN_OPTIONS.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedPlan === plan.id}
                  className={`gate-plan-pill tier-${plan.id} ${
                    selectedPlan === plan.id ? 'active' : ''
                  }`}
                  onClick={() => {
                    setAutoCycle(false);
                    setSelectedPlan(plan.id);
                  }}
                >
                  <span className="gate-plan-pill-main">
                    {plan.id === 'basico' && <Store size={13} />}
                    {plan.id === 'pro' && <Sparkles size={13} />}
                    {plan.id === 'top' && <Crown size={13} />}
                    <span>{plan.label}</span>
                  </span>
                  <small>{plan.tag}</small>
                </button>
              ))}
            </div>

            <div
              className="gate-plan-response"
              key={`${activeSlide.id}-${selectedPlan}`}
              role="region"
              aria-live="polite"
            >
              <div className="gate-plan-greeting">
                {formattedName ? (
                  <>
                    <strong>{formattedName}</strong>, esto recibes con{' '}
                    <span className="gate-plan-highlight">Plan {activePlanMeta.label}</span> en{' '}
                    <strong>{activeSlide.shortVertical}</strong>:
                  </>
                ) : (
                  <>
                    Esto recibes con{' '}
                    <span className="gate-plan-highlight">Plan {activePlanMeta.label}</span> en{' '}
                    <strong>{activeSlide.shortVertical}</strong>:
                  </>
                )}
              </div>
              <div className="gate-plan-headline">{activePlanPitch.headline}</div>
              <p className="gate-plan-summary">{activePlanPitch.summary}</p>
              <div className="gate-plan-bullets">
                {activePlanPitch.bullets.map((b) => (
                  <span key={b}>
                    <CheckCircle2 size={13} />
                    {b}
                  </span>
                ))}
              </div>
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
      </main>
    </div>
  );
};
