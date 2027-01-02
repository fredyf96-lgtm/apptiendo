import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Building2,
  CheckCircle2,
  ChevronDown,
  Compass,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HeartHandshake,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  User,
  X,
  Zap,
} from 'lucide-react';
import { getStandaloneBrowserUrl, isEmbeddedPreview } from '../firebase';
import { ADMIN_WHATSAPP } from '../config/plans';
import { openWhatsapp } from '../utils/whatsapp';
import { trackLandingEvent, trackLandingPageView } from '../utils/landingAnalytics';

interface LoginHeroGateProps {
  authReady?: boolean;
  onStoreLogin: (username: string, password: string) => Promise<string | null>;
  onAdminLogin: () => Promise<void>;
  errorMessage?: string;
  needsExternalBrowser?: boolean;
}

type PlanInterestId = 'basico' | 'pro' | 'top';
type IntelNodeId = 'ia' | 'stock' | 'ticket';
type VerticalSlideId = 'tienda' | 'moda' | 'comidas_rapidas' | 'restaurante';

interface LivePreviewSlide {
  id: VerticalSlideId;
  tabLabel: string;
  shortVertical: string;
  storeName: string;
  salesToday: string;
  delta: string;
  volumeLabel: string;
  sparkTitle: string;
  sparkTag: string;
  sparkDays: string[];
  sparkPoints: string;
  sparkArea: string;
  sparkEnd: { x: number; y: number };
  barsTitle: string;
  barsTag: string;
  bars: { label: string; pct: number; peak?: boolean }[];
  iaTeaser: string;
  aiDirective: string;
  stockTeaser: string;
  inventoryPulse: { item: string; status: string; urgent?: boolean }[];
  ticketTeaser: string;
  ticketPreview: { client: string; detail: string; amount: string; footer: string };
  planPitch: Record<
    PlanInterestId,
    {
      headline: string;
      bullets: string[];
    }
  >;
}

const TRIAL_BUSINESS_OPTIONS: {
  id: VerticalSlideId;
  label: string;
  categoryHint: string;
  activityPhrase: string;
  storePlaceholder: string;
  analysisHook: string;
  benefits: { title: string; desc: string }[];
}[] = [
  {
    id: 'tienda',
    label: 'Tienda de Barrio',
    categoryHint:
      'Abarrotes, víveres, granero, minimercado, cigarrería o miscelánea con venta diaria y fiados.',
    activityPhrase: 'Tienda de Barrio',
    storePlaceholder: 'Ej: Tienda La Esquina',
    analysisHook:
      'analizar qué rota cada día, cuidar tu inventario y cobrar fiados a tiempo marca la diferencia entre sobrevivir y crecer.',
    benefits: [
      {
        title: 'Facturación ágil en 3 clics',
        desc: 'Top 6 ventas rápidas, +20.000 productos base y Ticket PDF automático al WhatsApp.',
      },
      {
        title: 'Inventario y fiados sin fugas',
        desc: 'Alertas claras de qué surtir hoy y recordatorios amables de cartera en 1 toque.',
      },
      {
        title: 'Decisiones claras + clientes frecuentes',
        desc: 'Reportes fáciles, Coach IA con tus datos reales y promos por WhatsApp a tus vecinos.',
      },
    ],
  },
  {
    id: 'moda',
    label: 'Ropa y Pijamas',
    categoryHint:
      'Pijamas, ropa por tallas, calzado o accesorios con inventario por referencia y Plan Separe.',
    activityPhrase: 'Ropa y Pijamas',
    storePlaceholder: 'Ej: Dulce Sueño Pijamas',
    analysisHook:
      'medir qué estilos y tallas rotan primero, ordenar el Plan Separe y evitar mercancía quieta dispara tu rentabilidad.',
    benefits: [
      {
        title: 'Control exacto por estilo y talla',
        desc: 'Factura rápido, lleva Plan Separe con regla de 5 días y entrega Ticket PDF por WhatsApp.',
      },
      {
        title: 'Catálogo base + lectura de inventario',
        desc: 'Arranca con 36 estilos sugeridos de pijamas y sabe exactamente qué tallas reponer.',
      },
      {
        title: 'Clientas fieles que vuelven',
        desc: 'Base de clientas VIP, Coach IA de rotación y campañas directas por WhatsApp.',
      },
    ],
  },
  {
    id: 'comidas_rapidas',
    label: 'Comidas Rápidas',
    categoryHint:
      'Hamburguesas, perros, salchipapas, arepas, empanadas o fritos con pedidos rápidos e insumos.',
    activityPhrase: 'Comidas Rápidas',
    storePlaceholder: 'Ej: Burger & Perros El Punto',
    analysisHook:
      'dominar tus horas pico, controlar los insumos clave de cocina y mover combos rentables te hace vender más con menos estrés.',
    benefits: [
      {
        title: 'Pedidos en segundos y caja cuadrada',
        desc: 'Toma pedidos rápido, entrega comprobante PDF y audita cada turno con cierre de caja.',
      },
      {
        title: 'Platos e insumos bajo control',
        desc: 'Base lista con 30 platos comunes y 24 insumos clave para no quedarte sin pan ni queso.',
      },
      {
        title: 'Clientes que repiten pedido',
        desc: 'Horarios pico claros, Coach IA de combos y promos nocturnas por WhatsApp.',
      },
    ],
  },
  {
    id: 'restaurante',
    label: 'Restaurante / Comidas',
    categoryHint:
      'Almuerzos ejecutivos, corrientazos, platos a la carta o cafetería con control de cocina e insumos.',
    activityPhrase: 'Restaurante y Comidas',
    storePlaceholder: 'Ej: Restaurante Sabor Criollo',
    analysisHook:
      'controlar insumos de cocina, conocer tus platos estrella y llenar mesas en horas clave transforma tu ganancia diaria.',
    benefits: [
      {
        title: 'Servicio ágil y cierre diario exacto',
        desc: 'Facturación clara, Ticket PDF por WhatsApp y control total por dueño o cajero.',
      },
      {
        title: 'Carta e insumos desde el día 1',
        desc: 'Base sugerida con 28 platos típicos y 24 insumos esenciales para comprar con precisión.',
      },
      {
        title: 'Mesas llenas y clientes fieles',
        desc: 'Análisis de almuerzos vs cenas, Coach IA y envío del menú diario por WhatsApp.',
      },
    ],
  },
];

const PLAN_OPTIONS: {
  id: PlanInterestId;
  label: string;
  tag: string;
  trialDays: number;
  trialShort: string;
  trialBadge: string;
}[] = [
  {
    id: 'basico',
    label: 'Básico',
    tag: 'Mostrador',
    trialDays: 5,
    trialShort: '5 días',
    trialBadge: 'Prueba guiada · 5 días',
  },
  {
    id: 'pro',
    label: 'Pro',
    tag: 'Reportes',
    trialDays: 3,
    trialShort: '3 días',
    trialBadge: 'Prueba guiada · 3 días',
  },
  {
    id: 'top',
    label: 'Top + IA',
    tag: 'Coach IA',
    trialDays: 1,
    trialShort: '1 día',
    trialBadge: 'Acceso VIP · 1 día IA',
  },
];

const LIVE_SLIDES: LivePreviewSlide[] = [
  {
    id: 'tienda',
    tabLabel: 'Tienda',
    shortVertical: 'Tienda de Barrio',
    storeName: 'Tienda La Esquina',
    salesToday: '$1.248.500',
    delta: '+24%',
    volumeLabel: '64 ventas · Hoy',
    sparkTitle: 'Ventas · 7 días',
    sparkTag: 'Máx $1.42M',
    sparkDays: ['L', 'M', 'X', 'J', 'V', 'S', 'Hoy'],
    sparkPoints: '0,62 48,53 96,46 144,49 192,31 240,17 288,12',
    sparkArea: '0,78 0,62 48,53 96,46 144,49 192,31 240,17 288,12 288,78',
    sparkEnd: { x: 288, y: 12 },
    barsTitle: 'Franja horaria',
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
    iaTeaser: '3 cobros listos',
    aiDirective:
      '3 vecinos superan 7 días de fiado ($154k). Envía recordatorio amable por WhatsApp en 1 toque.',
    stockTeaser: '1 alerta crítica',
    inventoryPulse: [
      { item: 'Aceite Premier 1L', status: '2 uds · Sugerido surtir', urgent: true },
      { item: 'Arroz Diana 500g', status: 'Conteo dinámico · 26 uds' },
    ],
    ticketTeaser: 'PDF + WhatsApp',
    ticketPreview: {
      client: 'Doña Marta · Fiado / Contado',
      detail: 'Arroz Diana x2 · Aceite 1L · Leche x3',
      amount: '$42.800',
      footer: 'Ticket PDF enviado automáticamente al WhatsApp',
    },
    planPitch: {
      basico: {
        headline: 'Caja ágil en 3 clics, conteo y fiados por WhatsApp.',
        bullets: ['Top 6 ventas rápidas', 'Libreta de fiados + Ticket PDF', 'Cierre de caja diario'],
      },
      pro: {
        headline: 'Reportes claros de categorías, marcas, proveedores y horas pico.',
        bullets: ['Comparativo vs ayer / semana / mes', 'Reporte ejecutivo PDF', 'Clientes VIP y promos WA'],
      },
      top: {
        headline: 'Tu asesor Coach IA 24/7 analizando ventas, reposición y cartera.',
        bullets: ['Coach IA sobre tus datos reales', 'Alertas inteligentes de surtido', 'Asesoría prioritaria WhatsApp'],
      },
    },
  },
  {
    id: 'moda',
    tabLabel: 'Pijamas y Ropa',
    shortVertical: 'Pijamas y Ropa',
    storeName: 'Boutique Dulce Sueño',
    salesToday: '$1.685.000',
    delta: '+31%',
    volumeLabel: '29 prendas · Hoy',
    sparkTitle: 'Ventas · 7 días',
    sparkTag: 'Máx $1.95M',
    sparkDays: ['L', 'M', 'X', 'J', 'V', 'S', 'Hoy'],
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
    iaTeaser: 'Talla M al 46%',
    aiDirective:
      'Talla M lidera con 46% de rotación. Activa campaña VIP para rotar últimas tallas S y XL.',
    stockTeaser: 'Reponer curva M',
    inventoryPulse: [
      { item: 'Pijama Satín · Talla M', status: 'Queda 1 ud · Reponer', urgent: true },
      { item: 'Plan Separe · Laura G.', status: 'Abono $50k · Al día' },
    ],
    ticketTeaser: 'Plan Separe PDF',
    ticketPreview: {
      client: 'Laura G. · Plan Separe',
      detail: 'Pijama Satín Palo Rosa (Talla M) · Abono $50k',
      amount: 'Saldo $45.000',
      footer: 'Política de 5 días + comprobante PDF por WhatsApp',
    },
    planPitch: {
      basico: {
        headline: 'Control exacto por talla y Plan Separe con comprobante PDF.',
        bullets: ['Inventario por referencia y talla', 'Plan Separe con regla de 5 días', 'Ticket PDF automático al WhatsApp'],
      },
      pro: {
        headline: 'Mide qué tallas y estilos rotan antes de pedir colección.',
        bullets: ['Ranking por talla y marca', 'Semáforo de separes activos', 'Campañas WhatsApp a clientas VIP'],
      },
      top: {
        headline: 'Coach IA para completar curvas de talla y multiplicar recompra.',
        bullets: ['Coach IA experto en moda y tallaje', 'Alertas de saldos quietos', 'Acompañamiento directo WhatsApp'],
      },
    },
  },
  {
    id: 'comidas_rapidas',
    tabLabel: 'Comidas',
    shortVertical: 'Comidas Rápidas',
    storeName: 'Burger & Perros El Punto',
    salesToday: '$1.940.000',
    delta: '+28%',
    volumeLabel: '74 pedidos · Hoy',
    sparkTitle: 'Ventas · 7 días',
    sparkTag: 'Máx $2.45M',
    sparkDays: ['L', 'M', 'X', 'J', 'V', 'S', 'Hoy'],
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
    iaTeaser: '68% tras 7pm',
    aiDirective:
      '68% de pedidos llegan después de las 7pm. Lanza promo combo a tus clientes frecuentes a las 6:15pm.',
    stockTeaser: 'Pan brioche bajo',
    inventoryPulse: [
      { item: 'Pan Brioche Burger', status: '2 paquetes · Pedir hoy', urgent: true },
      { item: 'Combo Burger + Papas', status: '#1 más pedido · 28 hoy' },
    ],
    ticketTeaser: 'Comanda + Ticket',
    ticketPreview: {
      client: 'Turno #48 · Domicilio',
      detail: 'Combo Doble Smash x2 · Limonada Cerezada x2',
      amount: '$58.000',
      footer: 'Pago contado verificado · Comprobante PDF listo',
    },
    planPitch: {
      basico: {
        headline: 'Toma pedidos en segundos, controla insumos y cierra turno exacto.',
        bullets: ['Comandas por turno y canal', 'Conteo de insumos de cocina', 'Cierre de caja por cajero'],
      },
      pro: {
        headline: 'Domina tus horas pico, combos estrella y peso de domicilios.',
        bullets: ['Local vs Domicilio vs Llevar', 'Curva de demanda por hora', 'Promos nocturnas por WhatsApp'],
      },
      top: {
        headline: 'Coach IA para llenar cocina entre semana y prever insumos.',
        bullets: ['Coach IA de combos y ticket', 'Alertas preventivas de cocina', 'Asesoría comercial WhatsApp'],
      },
    },
  },
  {
    id: 'restaurante',
    tabLabel: 'Restaurante',
    shortVertical: 'Restaurante',
    storeName: 'Restaurante Sabor Criollo',
    salesToday: '$2.840.000',
    delta: '+19%',
    volumeLabel: '92 platos · 8 mesas',
    sparkTitle: 'Ingresos · 7 días',
    sparkTag: 'Máx $3.20M',
    sparkDays: ['L', 'M', 'X', 'J', 'V', 'S', 'Hoy'],
    sparkPoints: '0,56 48,28 96,15 144,39 192,42 240,22 288,18',
    sparkArea: '0,78 0,56 48,28 96,15 144,39 192,42 240,22 288,18 288,78',
    sparkEnd: { x: 288, y: 18 },
    barsTitle: 'Servicio por hora',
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
    iaTeaser: 'Menú 11:15am',
    aiDirective:
      'Tu pico es 12m–2:30pm. Dispara el menú ejecutivo por WhatsApp a las 11:15am para llenar mesas.',
    stockTeaser: 'Churrasco 3 kg',
    inventoryPulse: [
      { item: 'Carne Churrasco (kg)', status: 'Quedan 3 kg · Alerta', urgent: true },
      { item: 'Almuerzo Ejecutivo', status: '34 platos servidos hoy' },
    ],
    ticketTeaser: 'Cuenta Mesa PDF',
    ticketPreview: {
      client: 'Mesa 4 · Servicio en salón',
      detail: 'Churrasco 300g x2 · Jugo Natural x2',
      amount: '$94.000',
      footer: 'Cuenta detallada en PDF directo al WhatsApp',
    },
    planPitch: {
      basico: {
        headline: 'Mesas, insumos de cocina y caja auditada sin complicaciones.',
        bullets: ['Facturación rápida por mesa', 'Conteo de insumos clave', 'Ticket PDF + cierre diario'],
      },
      pro: {
        headline: 'Visibilidad clara de almuerzos, cenas y platos más vendidos.',
        bullets: ['Franja almuerzo vs cena', 'Ranking de platos y bebidas', 'Envío del menú diario por WA'],
      },
      top: {
        headline: 'Coach IA proyectando compras de fin de semana y mesas llenas.',
        bullets: ['Coach IA de rotación de cocina', 'Planificación de insumos', 'Estrategia prioritaria WhatsApp'],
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
  // Choreographed 3-phase fluid brand opening
  const [minIntroDone, setMinIntroDone] = useState(false);
  const [introPhase, setIntroPhase] = useState<'brand' | 'handoff' | 'ready'>('brand');

  // Interactive showcase state:
  // Coach IA starts open to showcase live AI & signal interactivity; Inventario, Ticket PDF & Planes unfold on tap
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const [openNode, setOpenNode] = useState<IntelNodeId | null>('ia');
  const [openPlan, setOpenPlan] = useState<PlanInterestId | null>(null);
  const [visitorName, setVisitorName] = useState('');
  const [missionOpen, setMissionOpen] = useState(false);

  // Single-screen live-reactive "Queremos conocerte" Trial Concierge Modal
  const [trialModalOpen, setTrialModalOpen] = useState(false);
  const [trialName, setTrialName] = useState('');
  const [trialStoreName, setTrialStoreName] = useState('');
  const [trialVertical, setTrialVertical] = useState<VerticalSlideId>('tienda');
  const [trialPlan, setTrialPlan] = useState<PlanInterestId>('top');

  // Auth form state
  const [tab, setTab] = useState<'tienda' | 'admin'>('tienda');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [loading, setLoading] = useState(false);

  // Fire-and-forget non-blocking page view tracking (once per tab session)
  useEffect(() => {
    trackLandingPageView();
  }, []);

  useEffect(() => {
    if (!missionOpen && !trialModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMissionOpen(false);
        setTrialModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [missionOpen, trialModalOpen]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minMs = prefersReduced ? 450 : 1750;
    const t = window.setTimeout(() => setMinIntroDone(true), minMs);
    return () => window.clearTimeout(t);
  }, []);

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
    }, 5400);
    return () => window.clearInterval(timer);
  }, [autoCycle, introPhase]);

  const activeSlide = LIVE_SLIDES[slideIdx];
  const activePlanId: PlanInterestId = openPlan || 'top';
  const activePlanMeta =
    PLAN_OPTIONS.find((p) => p.id === activePlanId) || PLAN_OPTIONS[2];
  const activePlanPitch = activeSlide.planPitch[activePlanId];

  const cleanName = visitorName.trim().split(/\s+/)[0] || '';
  const formattedName = cleanName
    ? cleanName.charAt(0).toUpperCase() + cleanName.slice(1)
    : '';

  const selectedTrialProfile =
    TRIAL_BUSINESS_OPTIONS.find((opt) => opt.id === trialVertical) ||
    TRIAL_BUSINESS_OPTIONS[0];
  const selectedTrialPlanMeta =
    PLAN_OPTIONS.find((p) => p.id === trialPlan) || PLAN_OPTIONS[2];
  const formattedTrialName = (() => {
    const raw = trialName.trim().split(/\s+/)[0] || '';
    return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
  })();
  const formattedTrialStore = trialStoreName.trim();
  const isTrialReady = formattedTrialName.length >= 2 && formattedTrialStore.length >= 2;

  const displayedError = localError || errorMessage;
  const contentRevealed = introPhase !== 'brand';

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

  function openMissionModal() {
    setMissionOpen(true);
    trackLandingEvent('mission_open');
  }

  function openTrialWizard(planOverride?: PlanInterestId) {
    const targetPlan = planOverride || openPlan || 'top';
    setAutoCycle(false);
    setMissionOpen(false);
    setTrialPlan(targetPlan);
    setTrialVertical(activeSlide.id);
    if (!trialName.trim() && formattedName) {
      setTrialName(formattedName);
    }
    setTrialModalOpen(true);
    trackLandingEvent('trial_open', { plan: targetPlan, vertical: activeSlide.id });
  }

  function handleSendPersonalizedTrialWhatsapp() {
    if (!isTrialReady) return;
    const person = formattedTrialName;
    const store = formattedTrialStore;
    trackLandingEvent('whatsapp_lead', {
      vertical: trialVertical,
      plan: trialPlan,
      nombre: person,
      negocio: store,
      diasPrueba: selectedTrialPlanMeta.trialDays,
    });
    const lines = [
      `¡Hola equipo *APPTIENDO*! 👋`,
      `Soy *${person}* y quiero activar mi prueba exclusiva de *${selectedTrialPlanMeta.trialShort}* (*Plan ${selectedTrialPlanMeta.label}*).`,
      '',
      `🏪 *Negocio:* ${store}`,
      `📌 *Actividad:* ${selectedTrialProfile.label}`,
      `✨ *Plan elegido:* ${selectedTrialPlanMeta.label} (${selectedTrialPlanMeta.trialShort} de prueba)`,
      '',
      `Quiero pasar de solo facturar a analizar mi negocio, cuidar mi inventario y fidelizar a mis clientes.`,
    ];
    openWhatsapp(ADMIN_WHATSAPP, lines.join('\n'));
  }

  function toggleNode(node: IntelNodeId) {
    setAutoCycle(false);
    setOpenNode((prev) => (prev === node ? null : node));
  }

  function togglePlan(plan: PlanInterestId) {
    setAutoCycle(false);
    setOpenPlan((prev) => {
      const next = prev === plan ? null : plan;
      if (next) trackLandingEvent('plan_click', { plan: next });
      return next;
    });
  }

  return (
    <div className={`gate-shell ${contentRevealed ? 'is-revealed' : 'is-intro'}`}>
      <div className="gate-atmosphere" aria-hidden="true" />
      <div className="gate-grain" aria-hidden="true" />

      {/* Choreographed Opening Brand Reveal Overlay */}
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
              <img
                src="/logo-icon.png"
                alt="APPTIENDO"
                className="gate-intro-logo-img"
              />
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

      {/* Always-visible Minimal Sticky Brand Header */}
      <header className="gate-topbar">
        <div className="gate-topbar-inner">
          <div className="gate-brand">
            <div className="gate-brand-mark" aria-hidden="true">
              <img src="/logo-icon.png" alt="" className="gate-brand-logo-img" />
            </div>
            <div className="gate-brand-text">
              <span className="gate-brand-name">APPTIENDO</span>
              <span className="gate-brand-tag">OS Comercial · IA</span>
            </div>
          </div>

          <div className="gate-topbar-actions">
            <button
              id="gate-mission-btn"
              type="button"
              className="gate-mission-trigger"
              onClick={openMissionModal}
            >
              <Compass size={13} />
              <span>Quiénes somos</span>
            </button>

            <div className="gate-security-note" title="Acceso privado protegido">
              <Lock size={13} />
              <span>Privado</span>
            </div>
          </div>
        </div>
      </header>

      {/* Minimalist Kinetic Stage */}
      <main className="gate-stage">
        {/* TOP-LEFT / FIRST: Crisp Headline + 1-Line Commercial Clarity */}
        <section
          className="gate-intro"
          aria-label="Plataforma comercial inteligente APPTIENDO"
        >
          <div className="gate-eyebrow">VENTAS · INVENTARIO · IA</div>
          <h1 className="gate-headline">
            Tu negocio,
            <span className="gate-headline-accent"> en tiempo real.</span>
          </h1>
          <p className="gate-lead">
            Pasa de solo facturar a decidir con datos, cuidar tu inventario y fidelizar clientes.
          </p>
        </section>

        {/* RIGHT / SECOND: Balanced Translucent Glass Login Card */}
        <section className="gate-auth-col" aria-label="Inicio de sesión protegido">
          <div className="gate-auth-card">
            <div className="gate-auth-head">
              <div className="gate-auth-lock">
                <Lock size={16} />
              </div>
              <div>
                <h2 className="gate-auth-title">Iniciar sesión</h2>
                <p className="gate-auth-sub">Acceso seguro para Dueño y Cajero</p>
              </div>
            </div>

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
                <Store size={14} />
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
                <ShieldCheck size={14} />
                <span>Admin</span>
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
                  <label htmlFor="gate-store-user">Usuario o WhatsApp</label>
                  <div className="gate-input-wrap">
                    <User size={15} className="gate-input-icon" />
                    <input
                      id="gate-store-user"
                      type="text"
                      className="gate-input"
                      placeholder="3132739519 o usuario"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </div>
                </div>

                <div className="gate-field">
                  <label htmlFor="gate-store-pass">Clave</label>
                  <div className="gate-input-wrap">
                    <KeyRound size={15} className="gate-input-icon" />
                    <input
                      id="gate-store-pass"
                      type={showPassword ? 'text' : 'password'}
                      className="gate-input has-toggle"
                      placeholder="••••••••"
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
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <button
                  id="gate-submit-btn"
                  type="submit"
                  className="gate-submit-btn"
                  disabled={loading}
                >
                  <span>{loading ? 'Verificando...' : 'Ingresar'}</span>
                  {!loading && <ArrowRight size={17} />}
                </button>
              </form>
            ) : (
              <div className="gate-admin-box">
                <div className="gate-admin-info">
                  <ShieldCheck size={18} className="gate-admin-shield" />
                  <div>
                    <strong>Panel Maestro</strong>
                    <p>Negocios, pruebas guiadas, cajeros y demos.</p>
                  </div>
                </div>
                <button
                  id="gate-admin-google-btn"
                  type="button"
                  className="gate-admin-btn"
                  disabled={loading}
                  onClick={handleAdminClick}
                >
                  <span>{loading ? 'Conectando...' : 'Entrar con Google'}</span>
                  {!loading && <ArrowRight size={16} />}
                </button>
              </div>
            )}

            <div className="gate-auth-footer">
              <button
                id="gate-trial-btn"
                type="button"
                className="gate-wa-btn"
                onClick={() => openTrialWizard()}
              >
                <MessageCircle size={15} />
                <span>
                  {formattedName && openPlan
                    ? `${formattedName}, probar ${activePlanMeta.label} (${activePlanMeta.trialShort})`
                    : 'Solicitar prueba guiada'}
                </span>
              </button>
              <button
                type="button"
                className="gate-auth-mission-link"
                onClick={openMissionModal}
              >
                <ShieldCheck size={13} />
                <span>¿Por qué APPTIENDO? · Canal oficial verificado</span>
              </button>
            </div>
          </div>
        </section>

        {/* BOTTOM-LEFT / THIRD: Visual-First Telemetry + Kinetic Expandable Modules */}
        <section
          className="gate-showcase"
          aria-label="Monitor interactivo en vivo y planes"
        >
          {/* Compact 4-Vertical Switcher */}
          <div
            className="gate-vertical-tabs"
            role="tablist"
            aria-label="Modelos de negocio"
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
                  trackLandingEvent('vertical_click', { vertical: slide.id });
                }}
              >
                {slide.tabLabel}
              </button>
            ))}
          </div>

          {/* Sleek Live Telemetry Card (Charts + Kinetic Expandable Nodes) */}
          <div className="gate-telemetry" key={activeSlide.id}>
            <div className="gate-telemetry-top">
              <div>
                <div className="gate-telemetry-store">{activeSlide.storeName}</div>
                <div className="gate-kpi-foot">{activeSlide.volumeLabel}</div>
              </div>
              <div className="gate-kpi-live-right">
                <div className="gate-kpi-number tabular">{activeSlide.salesToday}</div>
                <span className="gate-telemetry-delta">
                  <ArrowUpRight size={13} />
                  {activeSlide.delta}
                </span>
              </div>
            </div>

            {/* Clean Labeled Dual-Charts */}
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
                      <linearGradient id="gateSparkFill" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#01cd74" stopOpacity="0.26" />
                        <stop offset="55%" stopColor="#07b5c0" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#07b5c0" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="gateSparkStroke" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#01cd74" />
                        <stop offset="100%" stopColor="#22d3ee" />
                      </linearGradient>
                    </defs>
                    <line
                      x1="0"
                      y1="26"
                      x2="288"
                      y2="26"
                      stroke="rgba(148, 197, 222, 0.09)"
                      strokeDasharray="3 4"
                    />
                    <line
                      x1="0"
                      y1="52"
                      x2="288"
                      y2="52"
                      stroke="rgba(148, 197, 222, 0.09)"
                      strokeDasharray="3 4"
                    />
                    <polygon points={activeSlide.sparkArea} fill="url(#gateSparkFill)" />
                    <polyline
                      points={activeSlide.sparkPoints}
                      fill="none"
                      stroke="url(#gateSparkStroke)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="gate-spark-line"
                    />
                    <circle
                      cx={activeSlide.sparkEnd.x}
                      cy={activeSlide.sparkEnd.y}
                      r="3.8"
                      fill="#38e8d8"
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

            {/* Kinetic Interactive Intelligence Dock (3 compact nodes -> smooth holographic unfold!) */}
            <div className="gate-node-bar" role="group" aria-label="Módulos en vivo">
              <button
                type="button"
                className={`gate-node-chip ${openNode === 'ia' ? 'active' : ''}`}
                aria-expanded={openNode === 'ia'}
                onClick={() => toggleNode('ia')}
              >
                <span className="gate-node-head">
                  <Sparkles size={13} className="gate-node-ico" />
                  <strong>Coach IA</strong>
                  <ChevronDown size={13} className="gate-node-chev" />
                </span>
                <small>{activeSlide.iaTeaser}</small>
              </button>

              <button
                type="button"
                className={`gate-node-chip ${openNode === 'stock' ? 'active' : ''}`}
                aria-expanded={openNode === 'stock'}
                onClick={() => toggleNode('stock')}
              >
                <span className="gate-node-head">
                  <Boxes size={13} className="gate-node-ico" />
                  <strong>Inventario</strong>
                  <ChevronDown size={13} className="gate-node-chev" />
                </span>
                <small>{activeSlide.stockTeaser}</small>
              </button>

              <button
                type="button"
                className={`gate-node-chip ${openNode === 'ticket' ? 'active' : ''}`}
                aria-expanded={openNode === 'ticket'}
                onClick={() => toggleNode('ticket')}
              >
                <span className="gate-node-head">
                  <FileText size={13} className="gate-node-ico" />
                  <strong>Ticket PDF</strong>
                  <ChevronDown size={13} className="gate-node-chev" />
                </span>
                <small>{activeSlide.ticketTeaser}</small>
              </button>
            </div>

            {/* Smooth CSS-Grid Kinetic Drawer for Selected Live Node */}
            <div className={`gate-drawer ${openNode ? 'is-open' : ''}`}>
              <div className="gate-drawer-inner">
                {openNode === 'ia' && (
                  <div className="gate-drawer-panel ia" key={`ia-${activeSlide.id}`}>
                    <Sparkles size={15} className="gate-ai-icon" />
                    <div>
                      <div className="gate-drawer-kicker">RECOMENDACIÓN IA EN VIVO</div>
                      <p className="gate-drawer-text">{activeSlide.aiDirective}</p>
                    </div>
                  </div>
                )}

                {openNode === 'stock' && (
                  <div className="gate-pulse-row" key={`st-${activeSlide.id}`}>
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
                )}

                {openNode === 'ticket' && (
                  <div className="gate-ticket-mini" key={`tk-${activeSlide.id}`}>
                    <div className="gate-ticket-top">
                      <div>
                        <strong>{activeSlide.ticketPreview.client}</strong>
                        <span>{activeSlide.ticketPreview.detail}</span>
                      </div>
                      <span className="gate-ticket-amount tabular">
                        {activeSlide.ticketPreview.amount}
                      </span>
                    </div>
                    <div className="gate-ticket-foot">
                      <CheckCircle2 size={13} />
                      <span>{activeSlide.ticketPreview.footer}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Kinetic Expandable Plan Explorer Bar (Starts compact -> unfolds personalized drawer on tap!) */}
          <div className={`gate-plan-dock ${openPlan ? 'is-open' : ''}`}>
            <div className="gate-plan-dock-bar">
              <div className="gate-plan-dock-meta">
                <span className="gate-plan-dock-label">Explora tu plan</span>
                <span className="gate-plan-dock-hint">Toca para ver detalles</span>
              </div>
              <div className="gate-plan-pills" role="tablist" aria-label="Explorar planes">
                {PLAN_OPTIONS.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    role="tab"
                    aria-selected={openPlan === plan.id}
                    aria-expanded={openPlan === plan.id}
                    className={`gate-plan-pill tier-${plan.id} ${
                      openPlan === plan.id ? 'active' : ''
                    }`}
                    onClick={() => togglePlan(plan.id)}
                  >
                    <span className="gate-plan-pill-main">
                      {plan.id === 'basico' && <Store size={13} />}
                      {plan.id === 'pro' && <Sparkles size={13} />}
                      {plan.id === 'top' && <Crown size={13} />}
                      <span>{plan.label}</span>
                    </span>
                    <ChevronDown size={12} className="gate-plan-chev" />
                  </button>
                ))}
              </div>
            </div>

            {/* Smooth Kinetic Unfolding Personalized Plan Drawer */}
            <div className={`gate-drawer ${openPlan ? 'is-open' : ''}`}>
              <div className="gate-drawer-inner">
                {openPlan && (
                  <div
                    className="gate-plan-response"
                    key={`${activeSlide.id}-${openPlan}`}
                    role="region"
                    aria-live="polite"
                  >
                    <div className="gate-plan-resp-head">
                      <div className="gate-plan-greeting">
                        {formattedName ? (
                          <>
                            Hola <strong>{formattedName}</strong> ·{' '}
                            <span className="gate-plan-highlight">
                              Plan {activePlanMeta.label}
                            </span>{' '}
                            ({activeSlide.tabLabel})
                          </>
                        ) : (
                          <>
                            <span className="gate-plan-highlight">
                              Plan {activePlanMeta.label}
                            </span>{' '}
                            · {activeSlide.shortVertical}
                          </>
                        )}
                      </div>
                      <input
                        id="gate-visitor-name"
                        type="text"
                        maxLength={20}
                        className="gate-name-input"
                        placeholder="Tu nombre (opcional)"
                        aria-label="Tu primer nombre para personalizar"
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                      />
                    </div>

                    <div className="gate-plan-headline">{activePlanPitch.headline}</div>

                    <div className="gate-plan-bullets">
                      {activePlanPitch.bullets.map((b) => (
                        <span key={b}>
                          <CheckCircle2 size={13} />
                          {b}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="gate-plan-cta"
                      onClick={() => openTrialWizard(openPlan)}
                    >
                      <MessageCircle size={14} />
                      <span>
                        {formattedName
                          ? `${formattedName}, probar ${activePlanMeta.label} (${activePlanMeta.trialShort})`
                          : `Probar Plan ${activePlanMeta.label} · ${activePlanMeta.trialShort}`}
                      </span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 1-Click Sleek Modal: Quiénes somos · Propuesta de Valor & Canal Oficial */}
      {missionOpen && (
        <div
          className="gate-mission-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gate-mission-title"
          onClick={() => setMissionOpen(false)}
        >
          <div className="gate-mission-modal" onClick={(e) => e.stopPropagation()}>
            <div className="gate-mission-top">
              <div>
                <div className="gate-mission-eyebrow">
                  <Sparkles size={11} />
                  QUIÉNES SOMOS · ACCESO VERIFICADO
                </div>
                <h2 id="gate-mission-title" className="gate-mission-title">
                  De solo facturar, a <span>hacer crecer tu negocio.</span>
                </h2>
                <p className="gate-mission-sub">
                  Llevamos la inteligencia de datos de las grandes marcas a tenderos de barrios
                  populares y emprendedores, en un solo lugar.
                </p>
              </div>
              <button
                type="button"
                className="gate-mission-close"
                onClick={() => setMissionOpen(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="gate-mission-pillars">
              <div className="gate-mission-pillar">
                <div className="gate-mission-ico" aria-hidden="true">
                  <Zap size={16} />
                </div>
                <div>
                  <strong>Facturación inteligente</strong>
                  <p>No solo cobras en 3 clics: cada venta construye tu lectura real del negocio.</p>
                </div>
              </div>

              <div className="gate-mission-pillar">
                <div className="gate-mission-ico" aria-hidden="true">
                  <Boxes size={16} />
                </div>
                <div>
                  <strong>Cuida tu inventario</strong>
                  <p>Sabes qué rota, qué se agota y dónde tienes capital quieto antes de perder ventas.</p>
                </div>
              </div>

              <div className="gate-mission-pillar">
                <div className="gate-mission-ico" aria-hidden="true">
                  <TrendingUp size={16} />
                </div>
                <div>
                  <strong>Decisiones para crecer</strong>
                  <p>Reportes claros y Coach IA para decidir qué surtir, cuándo promover y ganar más.</p>
                </div>
              </div>

              <div className="gate-mission-pillar">
                <div className="gate-mission-ico" aria-hidden="true">
                  <HeartHandshake size={16} />
                </div>
                <div>
                  <strong>Fideliza a tus clientes</strong>
                  <p>Ticket PDF por WhatsApp, historial y campañas para que vuelvan como clientes frecuentes.</p>
                </div>
              </div>
            </div>

            <div className="gate-mission-shield">
              <ShieldCheck size={18} className="gate-mission-shield-ico" />
              <div>
                <strong>Acceso exclusivo · Canal Oficial Verificado</strong>
                <p>
                  Activamos cada cuenta directamente para proteger tus datos y dejar tu rubro
                  listo desde el día 1. Único WhatsApp oficial de activación y soporte:{' '}
                  <span className="mono-phone">+57 313 273 9519</span>.
                </p>
              </div>
            </div>

            <div className="gate-mission-footer">
              <button
                type="button"
                className="gate-mission-cta"
                onClick={() => openTrialWizard(openPlan || 'top')}
              >
                <MessageCircle size={16} />
                <span>Solicitar prueba guiada</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="gate-mission-dismiss"
                onClick={() => setMissionOpen(false)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single-Screen Live-Reactive Trial Concierge Modal: "Queremos conocerte" */}
      {trialModalOpen && (
        <div
          className="gate-mission-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gate-trial-title"
          onClick={() => setTrialModalOpen(false)}
        >
          <div
            className="gate-mission-modal gate-trial-modal-live"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gate-mission-top">
              <div>
                <div className="gate-mission-eyebrow">
                  <Sparkles size={11} />
                  PRUEBA EXCLUSIVA · 3 DATOS RÁPIDOS
                </div>
                <h2 id="gate-trial-title" className="gate-mission-title">
                  Queremos <span>conocerte</span>
                </h2>
                <p className="gate-mission-sub">
                  Llena 3 datos sencillos y mira al instante cómo APPTIENDO impulsa tu negocio.
                </p>
              </div>
              <button
                type="button"
                className="gate-mission-close"
                onClick={() => setTrialModalOpen(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            {/* 3 Simple Questions — Instant Live Generation Below */}
            <div className="gate-trial-form">
              <div className="gate-trial-grid-2">
                <div className="gate-field">
                  <label htmlFor="trial-person-name">1. ¿Cómo te llamas?</label>
                  <div className="gate-input-wrap">
                    <User size={15} className="gate-input-icon" />
                    <input
                      id="trial-person-name"
                      type="text"
                      className="gate-input"
                      placeholder="Ej: Juan"
                      maxLength={40}
                      value={trialName}
                      onChange={(e) => setTrialName(e.target.value)}
                      autoFocus
                    />
                  </div>
                </div>

                <div className="gate-field">
                  <label htmlFor="trial-store-name">2. ¿Cómo se llama tu negocio?</label>
                  <div className="gate-input-wrap">
                    <Building2 size={15} className="gate-input-icon" />
                    <input
                      id="trial-store-name"
                      type="text"
                      className="gate-input"
                      placeholder={selectedTrialProfile.storePlaceholder}
                      maxLength={60}
                      value={trialStoreName}
                      onChange={(e) => setTrialStoreName(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="gate-field">
                <label htmlFor="trial-business-type">3. ¿A qué se dedica tu negocio?</label>
                <div className="gate-trial-select-wrap">
                  <Store size={15} className="gate-input-icon" />
                  <select
                    id="trial-business-type"
                    className="gate-trial-select"
                    value={trialVertical}
                    onChange={(e) => setTrialVertical(e.target.value as VerticalSlideId)}
                  >
                    {TRIAL_BUSINESS_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} className="gate-trial-select-chev" />
                </div>
                <p id="trial-category-hint" className="gate-trial-cat-hint">
                  {selectedTrialProfile.categoryHint}
                </p>
              </div>

              {/* Exclusive Plan Trial Tier Selector (5d Básico · 3d Pro · 1d Top + IA) */}
              <div className="gate-field">
                <label>Elige tu prueba exclusiva por plan</label>
                <div className="gate-trial-plan-row" role="radiogroup" aria-label="Plan de prueba">
                  {PLAN_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={trialPlan === p.id}
                      className={`gate-trial-plan-btn tier-${p.id} ${
                        trialPlan === p.id ? 'active' : ''
                      }`}
                      onClick={() => setTrialPlan(p.id)}
                    >
                      <strong>
                        {p.id === 'basico' && <Store size={12} />}
                        {p.id === 'pro' && <Sparkles size={12} />}
                        {p.id === 'top' && <Crown size={12} />}
                        <span>{p.label}</span>
                      </strong>
                      <small>
                        {p.trialShort}
                        {p.id === 'top' ? ' VIP' : ''}
                      </small>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Auto-Generated Live Personalized Response (Zero Extra Click!) */}
            {!isTrialReady ? (
              <div className="gate-trial-waiting" role="status" aria-live="polite">
                <Sparkles size={16} />
                <span>
                  Escribe tu nombre y el de tu negocio arriba para generar automáticamente tu
                  propuesta personalizada.
                </span>
              </div>
            ) : (
              <div
                id="trial-live-response"
                className="gate-trial-brief"
                role="region"
                aria-live="polite"
              >
                <div className="gate-trial-welcome-card">
                  <h3 className="gate-trial-greeting">
                    Hola <span>{formattedTrialName}</span>, un gusto conocerte.
                  </h3>
                  <p className="gate-trial-copy">
                    Gracias por depositar tu confianza en <strong>APPTIENDO</strong>. Con seguridad
                    llevaremos <strong>{formattedTrialStore}</strong> a otro nivel.
                  </p>
                  <p className="gate-trial-copy">
                    En un negocio de <strong>{selectedTrialProfile.activityPhrase}</strong> como{' '}
                    <strong>{formattedTrialStore}</strong>, el análisis lo cambia todo:{' '}
                    {selectedTrialProfile.analysisHook}
                  </p>
                </div>

                <div className="gate-trial-benefits">
                  {selectedTrialProfile.benefits.map((item, idx) => (
                    <div key={item.title} className="gate-trial-benefit-row">
                      <div className="gate-mission-ico" aria-hidden="true">
                        {idx === 0 ? (
                          <Zap size={15} />
                        ) : idx === 1 ? (
                          <Boxes size={15} />
                        ) : (
                          <HeartHandshake size={15} />
                        )}
                      </div>
                      <div>
                        <strong>{item.title}</strong>
                        <p>{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="gate-trial-reassure">
                  <ShieldCheck size={15} />
                  <span>
                    {selectedTrialPlanMeta.trialBadge} · Plan {selectedTrialPlanMeta.label} ·
                    Activación verificada por WhatsApp oficial.
                  </span>
                </div>
              </div>
            )}

            <div className="gate-mission-footer">
              <button
                id="trial-send-wa-btn"
                type="button"
                className="gate-mission-cta"
                disabled={!isTrialReady}
                onClick={handleSendPersonalizedTrialWhatsapp}
              >
                <MessageCircle size={16} />
                <span>
                  {isTrialReady
                    ? `Activar ${selectedTrialPlanMeta.trialShort} (${selectedTrialPlanMeta.label}) por WhatsApp`
                    : 'Completa tus datos para activar por WhatsApp'}
                </span>
                {isTrialReady && <ArrowRight size={15} />}
              </button>
              <button
                type="button"
                className="gate-mission-dismiss"
                onClick={() => setTrialModalOpen(false)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
