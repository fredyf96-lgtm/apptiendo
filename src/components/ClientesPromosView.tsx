import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  Download,
  Flame,
  Lock,
  Megaphone,
  MessageCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  BusinessVertical,
  Cliente,
  PlanTier,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { ADMIN_WHATSAPP, hasPlanAccess, PLANS } from '../config/plans';
import { getVerticalMeta, resolveVertical } from '../config/verticals';
import { daysSince, formatCOP, formatShortDate, formatWhatsappDisplay } from '../utils/format';
import { openWhatsapp } from '../utils/whatsapp';

interface ClientesPromosViewProps {
  vertical?: BusinessVertical;
  plan: PlanTier;
  tienda: TiendaConfig;
  clientes: Cliente[];
  ventas: Venta[];
  inventario: ProductoInventario[];
  onToggleAceptaPromos: (clienteId: string, aceptaPromos: boolean) => Promise<void>;
}

type SegmentFilter = 'todos' | 'vip' | 'dormidos' | 'al_dia' | 'con_fiado';
type CampaignTarget = 'vip' | 'dormidos' | 'al_dia';
type TemplateKey = 'stock_quieto' | 'dormidos' | 'vip_finde' | 'libre';

interface EnrichedCliente {
  cliente: Cliente;
  totalComprado: number;
  numCompras: number;
  ultimaCompraAt: string;
  diasSinVenir: number | null;
  favorito: string;
  isVip: boolean;
  isDormido: boolean;
  isConFiado: boolean;
  isAlDia: boolean;
  aceptaPromos: boolean;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const ClientesPromosView: React.FC<ClientesPromosViewProps> = ({
  vertical,
  plan,
  tienda,
  clientes,
  ventas,
  inventario,
  onToggleAceptaPromos,
}) => {
  const resolvedVertical = resolveVertical(vertical || tienda.rubro);
  const vMeta = getVerticalMeta(resolvedVertical);
  const isPro = hasPlanAccess(plan, 'pro');
  const isTop = hasPlanAccess(plan, 'top');

  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<SegmentFilter>('todos');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Plan Top Assisted 1-to-1 Campaign Launcher
  const [showCampaign, setShowCampaign] = useState(false);
  const [campaignTarget, setCampaignTarget] = useState<CampaignTarget>('dormidos');
  const [templateKey, setTemplateKey] = useState<TemplateKey>('dormidos');
  const [customMessage, setCustomMessage] = useState('');
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());

  const storeName = tienda.nombreNegocio.trim() || 'Mi Negocio';

  // Pick 1 featured/slow sellable item & 1 star item (NEVER raw kitchen insumos at $0!)
  const promoHighlights = useMemo(() => {
    const sellable = inventario.filter(
      (i) => i.tipoItem !== 'insumo' && i.precioVenta > 0
    );
    const slowItem =
      [...sellable]
        .filter((i) => i.stock >= 2)
        .sort((a, b) => (a.ventasTotales || 0) - (b.ventasTotales || 0) || b.stock - a.stock)[0] ||
      sellable[0] ||
      null;
    const starItem =
      [...sellable]
        .filter((i) => (i.ventasTotales || 0) > 0)
        .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0))[0] ||
      sellable[0] ||
      null;
    return { slowItem, starItem };
  }, [inventario]);

  // Automatically enrich every client from real sales history (zero extra cashier input!)
  const enriched = useMemo<EnrichedCliente[]>(() => {
    const salesByClientId = new Map<string, Venta[]>();
    const salesByPhone = new Map<string, Venta[]>();

    for (const v of ventas) {
      if (v.clienteId) {
        const arr = salesByClientId.get(v.clienteId) || [];
        arr.push(v);
        salesByClientId.set(v.clienteId, arr);
      }
      if (v.clienteWhatsapp) {
        const arr = salesByPhone.get(v.clienteWhatsapp) || [];
        arr.push(v);
        salesByPhone.set(v.clienteWhatsapp, arr);
      }
    }

    const raw = clientes.map((c) => {
      const byId = salesByClientId.get(c.id) || [];
      const byPhone = salesByPhone.get(c.whatsapp) || [];
      const seen = new Set<string>();
      const clientSales: Venta[] = [];
      for (const s of [...byId, ...byPhone]) {
        if (!seen.has(s.id)) {
          seen.add(s.id);
          clientSales.push(s);
        }
      }

      let totalComprado = 0;
      let ultimaCompraAt = '';
      const prodCount = new Map<string, number>();

      for (const s of clientSales) {
        totalComprado += s.total;
        if (!ultimaCompraAt || (s.createdAt || '') > ultimaCompraAt) {
          ultimaCompraAt = s.createdAt || '';
        }
        for (const it of s.items || []) {
          const shortName = it.nombre.split(' ').slice(0, 3).join(' ');
          prodCount.set(shortName, (prodCount.get(shortName) || 0) + it.cantidad);
        }
      }

      let favorito = '';
      let maxQty = 0;
      for (const [name, qty] of prodCount.entries()) {
        if (qty > maxQty) {
          maxQty = qty;
          favorito = name;
        }
      }

      const lastActivity = ultimaCompraAt || c.ultimoFiadoAt || c.ultimoAbonoAt || '';
      const diasSinVenir = lastActivity ? daysSince(lastActivity) : null;

      return {
        cliente: c,
        totalComprado,
        numCompras: clientSales.length,
        ultimaCompraAt,
        diasSinVenir,
        favorito,
        aceptaPromos: c.aceptaPromos !== false,
      };
    });

    // Dynamic VIP threshold: top 30% of spenders (at least $60.000 or >= 4 purchases)
    const spenders = raw
      .map((r) => r.totalComprado)
      .filter((v) => v > 0)
      .sort((a, b) => b - a);
    const vipCut =
      spenders.length > 0
        ? Math.max(50000, spenders[Math.min(spenders.length - 1, Math.max(0, Math.ceil(spenders.length * 0.3) - 1))])
        : 60000;

    return raw
      .map((r) => {
        const isConFiado = vMeta.creditMode !== 'none' && r.cliente.saldoDeuda > 0;
        const isVip = r.totalComprado >= vipCut || r.numCompras >= 4;
        const isDormido = r.diasSinVenir !== null && r.diasSinVenir >= 10;
        const isAlDia = !isConFiado;
        return {
          ...r,
          isVip,
          isDormido,
          isConFiado,
          isAlDia,
        };
      })
      .sort((a, b) => b.totalComprado - a.totalComprado || a.cliente.nombre.localeCompare(b.cliente.nombre));
  }, [clientes, ventas, vMeta.creditMode]);

  const counts = useMemo(() => {
    const total = enriched.length;
    const vip = enriched.filter((e) => e.isVip).length;
    const dormidos = enriched.filter((e) => e.isDormido).length;
    const alDia = enriched.filter((e) => e.isAlDia).length;
    const conFiado = enriched.filter((e) => e.isConFiado).length;
    const autorizados = enriched.filter((e) => e.aceptaPromos).length;
    return { total, vip, dormidos, alDia, conFiado, autorizados };
  }, [enriched]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((e) => {
      if (isPro) {
        if (segment === 'vip' && !e.isVip) return false;
        if (segment === 'dormidos' && !e.isDormido) return false;
        if (segment === 'al_dia' && !e.isAlDia) return false;
        if (segment === 'con_fiado' && !e.isConFiado) return false;
      }
      if (!q) return true;
      return (
        e.cliente.nombre.toLowerCase().includes(q) ||
        e.cliente.whatsapp.includes(q) ||
        e.favorito.toLowerCase().includes(q)
      );
    });
  }, [enriched, segment, search, isPro]);

  // Campaign audience: ONLY Ley 1581 authorized clients + not overdue (> 7d mora when credit applies)
  const campaignRecipients = useMemo(() => {
    return enriched.filter((e) => {
      if (!e.aceptaPromos) return false;
      if (!e.cliente.whatsapp || e.cliente.whatsapp.length < 7) return false;
      if (vMeta.creditMode !== 'none') {
        const isOverdue =
          e.cliente.saldoDeuda > 0 &&
          daysSince(e.cliente.ultimoFiadoAt || e.cliente.updatedAt) >= 7;
        if (isOverdue) return false;
      }

      if (campaignTarget === 'vip') return e.isVip;
      if (campaignTarget === 'dormidos') return e.isDormido;
      return e.isAlDia;
    });
  }, [enriched, campaignTarget, vMeta.creditMode]);

  function getTemplateText(key: TemplateKey): string {
    const slowItem = promoHighlights.slowItem;
    const starItem = promoHighlights.starItem;

    if (resolvedVertical === 'comidas_rapidas') {
      if (key === 'stock_quieto') {
        const plato = slowItem
          ? `${slowItem.nombre} a ${formatCOP(slowItem.precioVenta)}`
          : 'nuestro combo especial de hoy';
        return `Hola {nombre} 🍔 ¡Antojo del día en *${storeName}*!\n\nHoy tenemos recomendado *${plato}* recién salido de la plancha 🔥 Pídelo por este WhatsApp para llevar, domicilio o ven a disfrutarlo en el local.`;
      }
      if (key === 'dormidos') {
        return `Hola {nombre} 👋 ¡Te extrañamos en *${storeName}*! 🍟\n\nHace varios días no pides tu antojo favorito. Hoy tenemos papas y bebida en promo con tu pedido para llevar, domicilio o en el local. ¡Escríbenos y te lo preparamos ya!`;
      }
      if (key === 'vip_finde') {
        const star = starItem ? starItem.nombre : 'nuestras hamburguesas y combos';
        return `Hola {nombre} ⭐ Gracias por ser cliente VIP de *${storeName}* 🍔\n\nEste fin de semana te consentimos con precio especial en *${star}* y combos para compartir. ¡Pide por aquí sin hacer fila!`;
      }
      return (
        customMessage.trim() ||
        `Hola {nombre} 🍔 Hoy en *${storeName}* tenemos combos especiales recién preparados. ¡Pide tu domicilio o ven al local!`
      );
    }

    if (resolvedVertical === 'restaurante') {
      if (key === 'stock_quieto') {
        const plato = slowItem
          ? `${slowItem.nombre} a ${formatCOP(slowItem.precioVenta)}`
          : 'nuestro plato recomendado del chef';
        return `Hola {nombre} 🍽️ Te saludamos desde *${storeName}* 😊\n\nHoy te recomendamos probar *${plato}*, preparado al momento. ¡Reserva tu mesa o pídelo para llevar por este WhatsApp!`;
      }
      if (key === 'dormidos') {
        return `Hola {nombre} 👋 ¿Cómo has estado?\n\nHace días no nos visitas en *${storeName}* 🍽️ Hoy tenemos menú fresco del día y atención especial en tu mesa. ¡Te esperamos para almorzar o cenar!`;
      }
      if (key === 'vip_finde') {
        const star = starItem ? starItem.nombre : 'nuestros platos a la parrilla';
        return `Hola {nombre} ⭐ Gracias por elegir siempre *${storeName}*.\n\nEste fin de semana tenemos sugerencia especial en *${star}* y bebidas frías para disfrutar en familia. ¡Escríbenos para apartar tu mesa!`;
      }
      return (
        customMessage.trim() ||
        `Hola {nombre} 🍽️ Hoy en *${storeName}* tenemos platos especiales recién preparados. ¡Reserva tu mesa o pide para llevar!`
      );
    }

    if (resolvedVertical === 'moda') {
      if (key === 'stock_quieto') {
        const prenda = slowItem
          ? `${slowItem.nombre}${slowItem.tamano ? ` (${slowItem.tamano})` : ''} a ${formatCOP(slowItem.precioVenta)}`
          : 'nuestras referencias seleccionadas de temporada';
        return `Hola {nombre} ✨ Te saludamos desde *${storeName}* 👗\n\nTenemos precio especial en últimas unidades de *${prenda}*. Puedes comprarla hoy o apartarla con nuestro *Plan Separe*. ¡Escríbenos si quieres ver más fotos!`;
      }
      if (key === 'dormidos') {
        return `Hola {nombre} 👋 ¡Hace días no te vemos por *${storeName}*! 👗\n\nNos llegaron diseños nuevos en pijamas y conjuntos con todas las tallas disponibles. ¡Ven a estrenar o pregunta por tu talla aquí mismo!`;
      }
      if (key === 'vip_finde') {
        const star = starItem ? starItem.nombre : 'nuestra nueva colección';
        return `Hola {nombre} ⭐ Por ser clienta preferida de *${storeName}* tienes acceso anticipado y descuento especial este fin de semana en *${star}*. ¡Asegura tu talla por WhatsApp o con Plan Separe!`;
      }
      return (
        customMessage.trim() ||
        `Hola {nombre} 👗 Hoy en *${storeName}* tenemos nueva colección de pijamas y prendas con tallas disponibles. ¡Pregunta por la tuya!`
      );
    }

    // Default: Tienda de Barrio
    if (key === 'stock_quieto') {
      const prod = slowItem
        ? `${slowItem.nombre} a ${formatCOP(slowItem.precioVenta)}`
        : 'nuestros productos seleccionados de la semana';
      return `Hola {nombre} 👋 Te saludamos desde *${storeName}* 😊\n\nHoy tenemos oferta especial en *${prod}* (unidades limitadas). ¡Pasa por la tienda o pídelo por aquí y te lo alistamos!`;
    }
    if (key === 'dormidos') {
      return `Hola {nombre} 👋 ¿Cómo has estado?\n\nHace varios días no te vemos por *${storeName}* 😊 Hoy tenemos todo fresquito y un descuento especial de bienvenida si pasas esta semana. ¡Te esperamos!`;
    }
    if (key === 'vip_finde') {
      const star = starItem ? starItem.nombre : 'tu mercado del fin de semana';
      return `Hola {nombre} ⭐ Gracias por ser cliente preferido de *${storeName}*.\n\nPor tu fidelidad, este fin de semana tienes precio especial en *${star}* y combos de ahorro. ¡Escríbenos por aquí y te lo alistamos!`;
    }
    return (
      customMessage.trim() ||
      `Hola {nombre} 👋 Hoy en *${storeName}* tenemos descuentos especiales para nuestros vecinos. ¡Te esperamos!`
    );
  }

  function buildPersonalizedPromo(nombre: string): string {
    const fallbackName = resolvedVertical === 'tienda' ? 'vecino' : 'cliente';
    const firstName = (nombre || fallbackName).trim().split(/\s+/)[0];
    const body = getTemplateText(templateKey).replace(/\{nombre\}/gi, `*${firstName}*`);
    const legalFooter = `\n\n_Aviso Ley 1581 de 2012: Recibes este mensaje como cliente de ${storeName}. Si no deseas recibir promociones, responde "NO"._`;
    return `${body}${legalFooter}`;
  }

  function handleSendPromoToClient(e: EnrichedCliente) {
    const msg = buildPersonalizedPromo(e.cliente.nombre);
    openWhatsapp(e.cliente.whatsapp, msg);
    setSentIds((prev) => {
      const next = new Set(prev);
      next.add(e.cliente.id);
      return next;
    });
  }

  function handleExportCsv() {
    const hasCredit = vMeta.creditMode !== 'none';
    const creditColLabel =
      vMeta.creditMode === 'separe' ? 'Saldo Separe (COP)' : 'Saldo Fiado (COP)';
    const headers = [
      'Nombre',
      'WhatsApp',
      'Segmento',
      'Total Comprado (COP)',
      'Num Compras',
      'Ultima Compra',
      'Producto Favorito',
      ...(hasCredit ? [creditColLabel] : []),
      'Autorizado Promos (Ley 1581)',
    ];
    const rows = filteredList.map((e) => {
      const segLabel = e.isVip
        ? 'VIP'
        : e.isDormido
        ? 'Dormido'
        : e.isConFiado
        ? vMeta.creditMode === 'separe'
          ? 'Con Separe'
          : 'Con Fiado'
        : 'Al Dia';
      const cols = [
        escapeCsvCell(e.cliente.nombre),
        escapeCsvCell(`+${e.cliente.whatsapp}`),
        escapeCsvCell(segLabel),
        escapeCsvCell(e.totalComprado),
        escapeCsvCell(e.numCompras),
        escapeCsvCell(e.ultimaCompraAt ? formatShortDate(e.ultimaCompraAt) : 'Sin compras'),
        escapeCsvCell(e.favorito || '-'),
        ...(hasCredit ? [escapeCsvCell(e.cliente.saldoDeuda)] : []),
        escapeCsvCell(e.aceptaPromos ? 'SI' : 'NO'),
      ];
      return cols.join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Base_Clientes_${storeName.replace(/[^a-zA-Z0-9]+/g, '_')}_${dateTag}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function handleToggleOptOut(e: EnrichedCliente) {
    if (togglingId) return;
    setTogglingId(e.cliente.id);
    try {
      await onToggleAceptaPromos(e.cliente.id, !e.aceptaPromos);
    } finally {
      setTogglingId(null);
    }
  }

  function requestUpgrade(targetPlan: 'pro' | 'top') {
    const info = PLANS[targetPlan];
    const msg = `Hola 👋 Ya tengo ${counts.total} clientes en mi base de *${storeName}* y quiero activar el *${info.nombre}* para usar los segmentos y campañas por WhatsApp. ¿Me ayudas?`;
    openWhatsapp(ADMIN_WHATSAPP, msg);
  }

  const sentCountInCurrent = campaignRecipients.filter((r) => sentIds.has(r.cliente.id)).length;
  const campaignPct =
    campaignRecipients.length > 0
      ? Math.round((sentCountInCurrent / campaignRecipients.length) * 100)
      : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 4 Easy-to-Read KPI Cards */}
      <div className="daily-strip" style={{ marginBottom: 0 }}>
        <div className="strip-card">
          <div className="strip-label">Base de clientes</div>
          <div className="strip-value emerald tabular">{counts.total}</div>
          <div className="strip-sub">Guardados solos al facturar</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">⭐ Clientes VIP</div>
          <div className="strip-value tabular">{isPro ? counts.vip : 'Pro'}</div>
          <div className="strip-sub">Tus mejores compradores</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">😴 Dormidos (+10 días)</div>
          <div className={`strip-value tabular ${isPro && counts.dormidos > 0 ? 'amber' : ''}`}>
            {isPro ? counts.dormidos : 'Pro'}
          </div>
          <div className="strip-sub">Listos para traer de vuelta</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Autorizados (Ley 1581)</div>
          <div className="strip-value tabular">{counts.autorizados}</div>
          <div className="strip-sub">Pueden recibir promociones</div>
        </div>
      </div>

      {/* PLAN TOP EXCLUSIVE: Assisted 1-to-1 WhatsApp Promo Campaign Launcher */}
      {isTop && (
        <section className="panel promo-launcher-panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                <Megaphone size={18} color="var(--brand-emerald)" />
                Lanzador Rápido de Promos por WhatsApp
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                Envío asistido 1 a 1 sin riesgo de bloqueo, personalizado con el nombre de cada{' '}
                {resolvedVertical === 'tienda' ? 'vecino' : 'cliente'} y aviso Ley 1581.
              </p>
            </div>
            <button
              type="button"
              className={`btn ${showCampaign ? 'btn-secondary' : 'btn-wa'} btn-sm`}
              onClick={() => setShowCampaign((v) => !v)}
            >
              <Megaphone size={14} />
              {showCampaign ? 'Ocultar lanzador' : 'Crear Promo Ahora'}
            </button>
          </div>

          {showCampaign && (
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Step 1: Audience */}
              <div>
                <div className="promo-step-title">1. ¿A qué clientes les enviamos?</div>
                <div className="promo-target-grid">
                  <button
                    type="button"
                    className={`promo-target-card ${campaignTarget === 'dormidos' ? 'active' : ''}`}
                    onClick={() => {
                      setCampaignTarget('dormidos');
                      setTemplateKey('dormidos');
                    }}
                  >
                    <strong>😴 Recuperar Dormidos</strong>
                    <span>+10 días sin {vMeta.hasKitchenOrders ? 'pedir' : 'comprar'}</span>
                  </button>
                  <button
                    type="button"
                    className={`promo-target-card ${campaignTarget === 'vip' ? 'active' : ''}`}
                    onClick={() => {
                      setCampaignTarget('vip');
                      setTemplateKey('vip_finde');
                    }}
                  >
                    <strong>⭐ Clientes VIP</strong>
                    <span>Tus mejores {vMeta.hasKitchenOrders ? 'comensales' : 'compradores'}</span>
                  </button>
                  <button
                    type="button"
                    className={`promo-target-card ${campaignTarget === 'al_dia' ? 'active' : ''}`}
                    onClick={() => {
                      setCampaignTarget('al_dia');
                      setTemplateKey('stock_quieto');
                    }}
                  >
                    <strong>
                      {vMeta.creditMode === 'none' ? '🎉 Todos los autorizados' : '🛍️ Todos al día'}
                    </strong>
                    <span>
                      {vMeta.creditMode === 'none'
                        ? 'Listos para recibir tu promo'
                        : 'Sin saldo vencido'}
                    </span>
                  </button>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                  {vMeta.creditMode === 'none'
                    ? 'Protección automática: solo incluye clientes autorizados por Ley 1581.'
                    : 'Protección automática: excluye cuentas en mora (+7d) y quienes pidieron no recibir promos.'}
                </p>
              </div>

              {/* Step 2: Message Template */}
              <div>
                <div className="promo-step-title">2. Elige un mensaje listo (1 toque) o escribe el tuyo</div>
                <div className="chip-row" style={{ paddingTop: 0, marginBottom: 10 }}>
                  <button
                    type="button"
                    className={`chip ${templateKey === 'stock_quieto' ? 'active' : ''}`}
                    onClick={() => setTemplateKey('stock_quieto')}
                  >
                    <Flame size={12} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                    {resolvedVertical === 'comidas_rapidas'
                      ? 'Impulsar combo / plato'
                      : resolvedVertical === 'restaurante'
                      ? 'Plato recomendado del chef'
                      : resolvedVertical === 'moda'
                      ? 'Mover últimas tallas'
                      : 'Mover stock quieto (IA)'}
                  </button>
                  <button
                    type="button"
                    className={`chip ${templateKey === 'dormidos' ? 'active' : ''}`}
                    onClick={() => setTemplateKey('dormidos')}
                  >
                    😴 Traer dormidos
                  </button>
                  <button
                    type="button"
                    className={`chip ${templateKey === 'vip_finde' ? 'active' : ''}`}
                    onClick={() => setTemplateKey('vip_finde')}
                  >
                    ⭐ Promo VIP finde
                  </button>
                  <button
                    type="button"
                    className={`chip ${templateKey === 'libre' ? 'active' : ''}`}
                    onClick={() => setTemplateKey('libre')}
                  >
                    ✍️ Escribir mi promo
                  </button>
                </div>

                {templateKey === 'libre' && (
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder={
                      resolvedVertical === 'comidas_rapidas'
                        ? 'Ej: Hola {nombre} 🍔 Hoy tenemos 2x1 en hamburguesas y domicilio rápido. ¡Pide por aquí!'
                        : resolvedVertical === 'restaurante'
                        ? 'Ej: Hola {nombre} 🍽️ Hoy tenemos almuerzo especial y limonada de coco gratis con tu plato fuerte.'
                        : resolvedVertical === 'moda'
                        ? 'Ej: Hola {nombre} 👗 Llegaron nuevas pijamas en satín en tallas S, M, L y XL. ¡Pregunta por la tuya!'
                        : 'Ej: Hola {nombre} 👋 Hoy tenemos promoción de huevos y arroz en la tienda. ¡Te esperamos!'
                    }
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    maxLength={400}
                    style={{ marginBottom: 10 }}
                  />
                )}

                <div className="promo-preview-box">
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--brand-emerald-dark)', marginBottom: 4 }}>
                    VISTA PREVIA DEL MENSAJE (CON LEY 1581):
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem', lineHeight: 1.42 }}>
                    {buildPersonalizedPromo(campaignRecipients[0]?.cliente.nombre || 'Laura')}
                  </div>
                </div>
              </div>

              {/* Step 3: 1-to-1 Fast Send Queue */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div className="promo-step-title" style={{ margin: 0 }}>
                    3. Enviar 1 a 1 ({sentCountInCurrent} de {campaignRecipients.length} enviados)
                  </div>
                  {sentCountInCurrent > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setSentIds(new Set())}
                    >
                      <RotateCcw size={13} />
                      Reiniciar
                    </button>
                  )}
                </div>

                {campaignRecipients.length > 0 && (
                  <div className="progress-track" style={{ height: 8, marginBottom: 10 }}>
                    <div className="progress-fill emerald" style={{ width: `${campaignPct}%` }} />
                  </div>
                )}

                {campaignRecipients.length === 0 ? (
                  <div className="velocity-empty">
                    No hay clientes autorizados en este grupo todavía. Prueba elegir{' '}
                    <strong>{vMeta.creditMode === 'none' ? 'Todos los autorizados' : 'Todos al día'}</strong> o sigue pidiendo el WhatsApp al facturar.
                  </div>
                ) : (
                  <div className="promo-queue-list">
                    {campaignRecipients.map((item) => {
                      const alreadySent = sentIds.has(item.cliente.id);
                      return (
                        <div
                          key={item.cliente.id}
                          className={`promo-queue-row ${alreadySent ? 'sent' : ''}`}
                        >
                          <div style={{ minWidth: 0 }}>
                            <strong style={{ fontSize: '0.86rem', display: 'block' }}>
                              {item.cliente.nombre}
                            </strong>
                            <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                              {formatWhatsappDisplay(item.cliente.whatsapp)}
                              {item.favorito ? ` · Prefiere ${item.favorito}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm ${alreadySent ? 'btn-secondary' : 'btn-wa'}`}
                            onClick={() => handleSendPromoToClient(item)}
                          >
                            {alreadySent ? (
                              <>
                                <Check size={14} /> Enviado
                              </>
                            ) : (
                              <>
                                <MessageCircle size={14} /> Enviar WhatsApp
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* MAIN CLIENT DIRECTORY PANEL */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              <Users size={18} color="var(--brand-emerald)" />
              Tu Base de Clientes ({filteredList.length})
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
              {vMeta.creditMode === 'none'
                ? 'Se llena sola sin pedir datos extra: solo con el WhatsApp de cada pedido.'
                : `Se llena sola sin pedir datos extra: solo con el WhatsApp de cada venta o ${vMeta.labels.fiadoSingular}.`}
            </p>
          </div>
          {isPro && enriched.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
              <Download size={14} />
              Descargar Excel (CSV)
            </button>
          )}
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Segment Filter Pills (Plan Pro & Top) */}
          {isPro && (
            <div className="chip-row" style={{ padding: 0 }}>
              <button
                type="button"
                className={`chip ${segment === 'todos' ? 'active' : ''}`}
                onClick={() => setSegment('todos')}
              >
                Todos ({counts.total})
              </button>
              <button
                type="button"
                className={`chip ${segment === 'vip' ? 'active' : ''}`}
                onClick={() => setSegment('vip')}
              >
                ⭐ VIP ({counts.vip})
              </button>
              <button
                type="button"
                className={`chip ${segment === 'dormidos' ? 'active' : ''}`}
                onClick={() => setSegment('dormidos')}
              >
                😴 Dormidos ({counts.dormidos})
              </button>
              {vMeta.creditMode !== 'none' && (
                <>
                  <button
                    type="button"
                    className={`chip ${segment === 'al_dia' ? 'active' : ''}`}
                    onClick={() => setSegment('al_dia')}
                  >
                    🛍️ Al día ({counts.alDia})
                  </button>
                  <button
                    type="button"
                    className={`chip ${segment === 'con_fiado' ? 'active' : ''}`}
                    onClick={() => setSegment('con_fiado')}
                  >
                    📒 {vMeta.creditMode === 'separe' ? 'Con Separe' : 'Con fiado'} ({counts.conFiado})
                  </button>
                </>
              )}
            </div>
          )}

          {/* Search input */}
          <div className="search-wrap">
            <Search size={17} className="search-icon" />
            <input
              type="search"
              className="search-input"
              placeholder={
                resolvedVertical === 'tienda'
                  ? 'Buscar vecino por nombre, WhatsApp o producto...'
                  : 'Buscar cliente por nombre, WhatsApp o favorito...'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Client Cards List */}
          {filteredList.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 12px' }}>
              <Users size={30} />
              <h3>Aún no hay clientes en esta vista</h3>
              <p>
                Cada vez que registres una venta con el WhatsApp del cliente, quedará guardado aquí automáticamente.
              </p>
            </div>
          ) : (
            <div className="crm-list">
              {filteredList.map((item) => {
                const c = item.cliente;
                return (
                  <div key={c.id} className="crm-card">
                    <div className="crm-card-main">
                      <div className="crm-card-top">
                        <strong className="crm-name">{c.nombre}</strong>
                        <div className="crm-badges">
                          {isPro && item.isVip && (
                            <span className="crm-badge vip">
                              <Star size={11} /> VIP
                            </span>
                          )}
                          {isPro && item.isDormido && (
                            <span className="crm-badge dormido">
                              😴 Hace {item.diasSinVenir}d
                            </span>
                          )}
                          {vMeta.creditMode !== 'none' &&
                            (item.isConFiado ? (
                              <span className="crm-badge fiado">
                                {vMeta.creditMode === 'separe' ? 'Separe' : 'Fiado'}{' '}
                                {formatCOP(c.saldoDeuda)}
                              </span>
                            ) : (
                              <span className="crm-badge ok">
                                <CheckCircle2 size={11} /> Al día
                              </span>
                            ))}
                        </div>
                      </div>

                      <div className="crm-sub-row">
                        <span>{formatWhatsappDisplay(c.whatsapp)}</span>
                        {isPro && item.numCompras > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              Comprado: <strong className="tabular">{formatCOP(item.totalComprado)}</strong> ({item.numCompras} {vMeta.hasKitchenOrders ? 'ped.' : 'vtas'})
                            </span>
                          </>
                        )}
                        {isPro && item.favorito && (
                          <>
                            <span>·</span>
                            <span>Favorito: <strong>{item.favorito}</strong></span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="crm-card-actions">
                      <button
                        type="button"
                        className={`crm-consent-btn ${item.aceptaPromos ? 'yes' : 'no'}`}
                        disabled={togglingId === c.id}
                        onClick={() => handleToggleOptOut(item)}
                        title="Control de autorización de promociones (Ley 1581 de 2012)"
                      >
                        {item.aceptaPromos ? (
                          <>
                            <ShieldCheck size={13} /> Promos: Sí
                          </>
                        ) : (
                          <>No promos</>
                        )}
                      </button>

                      {isTop && item.aceptaPromos && (
                        <button
                          type="button"
                          className="btn btn-wa btn-sm"
                          onClick={() => handleSendPromoToClient(item)}
                          title="Enviar saludo o promoción rápida por WhatsApp"
                        >
                          <MessageCircle size={13} />
                          Promo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Tier Upgrade Teasers */}
      {!isPro ? (
        <section className="upgrade-tier-showcase pro-teaser">
          <div className="upgrade-tier-head">
            <span className="plan-pill tier-pro" style={{ marginBottom: 6 }}>
              <Lock size={11} /> POTENCIA TU BASE DE CLIENTES
            </span>
            <h3>Ya estás acumulando los WhatsApp de tus clientes — ahora conviértelos en más ventas</h3>
            <p>
              Con <strong>Plan Pro</strong> descubres quiénes son tus <strong>Clientes VIP</strong>, quiénes llevan +10 días sin volver y exportas tu base a Excel. Con <strong>Plan Top + IA</strong> lanzas campañas de promos por WhatsApp en 1 toque.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => requestUpgrade('pro')}>
              <Sparkles size={14} /> Activar Plan Pro
            </button>
            <button type="button" className="btn btn-amber btn-sm" onClick={() => requestUpgrade('top')}>
              <Crown size={14} /> Activar Plan Top + Campañas WhatsApp
            </button>
          </div>
        </section>
      ) : !isTop ? (
        <section className="upgrade-tier-showcase top-teaser">
          <div className="upgrade-tier-head">
            <span className="plan-pill tier-top" style={{ marginBottom: 6 }}>
              <Crown size={11} /> PLAN TOP + IA · CAMPAÑAS WHATSAPP
            </span>
            <h3>¿Quieres enviar promociones a tus {counts.autorizados} clientes autorizados en minutos?</h3>
            <p>
              El <strong>Plan Top + IA</strong> incluye el <strong>Lanzador Rápido de Promos 1 a 1</strong> con mensajes listos para tu negocio y traer de vuelta a tus clientes dormidos, sin riesgo de bloqueo.
            </p>
          </div>
          <button type="button" className="btn btn-amber btn-sm" onClick={() => requestUpgrade('top')}>
            <UserCheck size={14} /> Subir a Plan Top + IA por WhatsApp
          </button>
        </section>
      ) : null}
    </div>
  );
};
