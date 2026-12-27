import type {
  Cliente,
  MovimientoCartera,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { ADMIN_WHATSAPP } from '../config/plans';
import { daysSince, formatCOP, isSameLocalDay } from '../utils/format';
import { buildDebtReminderMessage, buildWhatsappUrl } from '../utils/whatsapp';

export interface AiAction {
  label: string;
  type: 'preset' | 'coach_answer' | 'whatsapp';
  presetId?: string;
  coachValue?: 'high' | 'mid' | 'low';
  whatsappUrl?: string;
  tone?: 'primary' | 'wa' | 'secondary' | 'subtle';
}

export interface AiMessage {
  id: string;
  role: 'ai' | 'user';
  title?: string;
  lines: string[];
  actions?: AiAction[];
  copyText?: string;
  whatsappShareText?: string;
}

export interface CoachQuestion {
  topic: string;
  question: string;
  options: { label: string; score: 'high' | 'mid' | 'low' }[];
  tipLow: string;
  tipMid: string;
  tipHigh: string;
  actionBullet: string;
}

export const TENDERO_COACH_QUESTIONS: CoachQuestion[] = [
  {
    topic: 'Velocidad en mostrador y surtido clave',
    question:
      'Pregunta 1 de 4 (Surtido estrella): cuando un vecino entra por un básico (arroz, leche, huevos o pan), *¿siempre lo tienes disponible en al menos dos marcas o a veces se te agota antes de pedir al proveedor?*',
    options: [
      { label: 'Casi siempre tengo 2+ marcas', score: 'high' },
      { label: 'A veces se me acaban los líderes', score: 'mid' },
      { label: 'Me pasa seguido quedarme sin stock', score: 'low' },
    ],
    tipLow:
      'Quedarse sin los 15 productos más vendidos hace que el vecino camine a la tienda de la otra cuadra y lleve allá todo el mercado.',
    tipMid:
      'Buen punto de partida. Con alertas de stock mínimo en tu Top 20 blindas el 70% de tus ventas diarias.',
    tipHigh: '¡Excelente disciplina! Tener el Top 20 siempre surtido garantiza tráfico diario.',
    actionBullet:
      '• Revisar cada 2 días la pestaña *Inventario → Solo stock bajo* y pedir primero los productos de tu *Top 20 más vendidos*.',
  },
  {
    topic: 'Venta cruzada y ticket promedio',
    question:
      'Pregunta 2 de 4 (Subir la cuenta): cuando alguien pide café, pan o arepas, *¿le sugieres de una vez el acompañante (leche, queso, mantequilla o huevos) antes de cerrar la cuenta?*',
    options: [
      { label: 'Sí, casi siempre ofrezco combo', score: 'high' },
      { label: 'Solo cuando me acuerdo', score: 'mid' },
      { label: 'No, solo entrego lo que piden', score: 'low' },
    ],
    tipLow:
      'Si solo 10 vecinos al día suman $3.000 extra en un acompañante, son *$900.000 adicionales al mes* sin conseguir un solo cliente nuevo.',
    tipMid:
      'Volverlo hábito en desayuno y onces dispara el ticket promedio sin gastar en publicidad.',
    tipHigh: '¡Brutal! Esa es la técnica número 1 de las tiendas más rentables del barrio.',
    actionBullet:
      '• Aplicar la regla del acompañante: *Pan/Arepa → Huevos o Queso*, *Café → Azúcar o Leche*, *Arroz → Aceite o Atún*.',
  },
  {
    topic: 'Control y cobro sano de fiados',
    question:
      'Pregunta 3 de 4 (Cartera sana): con tus clientes de fiado, *¿les mandas el comprobante por WhatsApp en el momento que llevan el producto y recordatorio antes de cumplir 7 días?*',
    options: [
      { label: 'Sí, siempre mando WhatsApp', score: 'high' },
      { label: 'Solo cobro cuando ya llevan mucho', score: 'mid' },
      { label: 'Me da pena cobrar por WhatsApp', score: 'low' },
    ],
    tipLow:
      'Mandar el comprobante automático al fiar elimina discusiones y quita la pena: no estás cobrando bravo, estás dando un servicio transparente.',
    tipMid:
      'Un saludo amable a los 5–7 días recupera mucho más rápido que esperar a que la cuenta crezca demasiado.',
    tipHigh: '¡Impecable! La transparencia por WhatsApp cuida tu plata y la amistad con el vecino.',
    actionBullet:
      '• Dejar siempre activo *Enviar comprobante por WhatsApp* al fiar y usar el botón *Cobrar WhatsApp (tono amable)* cada lunes y viernes.',
  },
  {
    topic: 'Tráfico por WhatsApp del barrio',
    question:
      'Pregunta 4 de 4 (Promos por WhatsApp): en los días flojos (martes o miércoles), *¿publicas un estado o mensaje en WhatsApp con 2 combos económicos para mover mercancía?*',
    options: [
      { label: 'Sí, muevo estados de WhatsApp', score: 'high' },
      { label: 'Muy de vez en cuando', score: 'mid' },
      { label: 'Nunca publico ofertas', score: 'low' },
    ],
    tipLow:
      'Un solo estado de WhatsApp a las 10:30 a.m. con un combo de almuerzo o desayuno atrae vecinos que iban a comprar en otro lado.',
    tipMid:
      'Con dos publicaciones fijas a la semana (martes almuerzo y viernes noche) vas a notar la diferencia en caja.',
    tipHigh: '¡Nivel pro! Tu WhatsApp es tu mejor vitrina gratis en el barrio.',
    actionBullet:
      '• Usar el botón *Crear promo para WhatsApp* aquí mismo en tu Coach IA dos veces por semana.',
  },
];

export interface StoreContextData {
  tienda: TiendaConfig;
  ventas: Venta[];
  inventario: ProductoInventario[];
  clientes: Cliente[];
  movimientos: MovimientoCartera[];
}

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function createTenderoAiEngine(ctx: StoreContextData) {
  const { tienda, ventas, inventario, clientes, movimientos } = ctx;
  const storeName = tienda.nombreNegocio || 'tu tienda';

  const todaySales = ventas.filter((v) => isSameLocalDay(v.createdAt));
  const ventasHoy = todaySales.reduce((acc, v) => acc + v.total, 0);
  const efectivoHoy = todaySales
    .filter((v) => v.metodoPago === 'efectivo')
    .reduce((acc, v) => acc + v.total, 0);
  const transfHoy = todaySales
    .filter((v) => v.metodoPago === 'transferencia')
    .reduce((acc, v) => acc + v.total, 0);
  const fiadoHoy = todaySales
    .filter((v) => v.metodoPago === 'fiado')
    .reduce((acc, v) => acc + v.total, 0);
  const abonosHoy = movimientos
    .filter((m) => m.tipo === 'abono' && isSameLocalDay(m.createdAt))
    .reduce((acc, m) => acc + m.monto, 0);

  const totalCartera = clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);
  const deudores = clientes
    .filter((c) => c.saldoDeuda > 0)
    .sort((a, b) => b.saldoDeuda - a.saldoDeuda);
  const morosos = deudores.filter((c) => daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7);

  const stockBajo = inventario
    .filter((i) => i.stock <= i.stockMinimo)
    .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0));

  const topVendidos = [...inventario]
    .filter((i) => (i.ventasTotales || 0) > 0)
    .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0))
    .slice(0, 8);

  const meta = tienda.metaDiaria || 500000;
  const pctMeta = meta > 0 ? Math.round((ventasHoy / meta) * 100) : 0;
  const faltaMeta = Math.max(0, meta - ventasHoy);

  function buildAdvisorWhatsappUrl(): string {
    const topStr = topVendidos
      .slice(0, 3)
      .map((p, i) => `${i + 1}. ${p.nombre} (${p.ventasTotales || 0} uds · quedan ${p.stock})`)
      .join('\n');
    const lowStr = stockBajo
      .slice(0, 3)
      .map((p) => `• ${p.nombre} (quedan ${p.stock} uds)`)
      .join('\n');
    const msg = [
      `👑 *ASESORÍA PLAN TOP IA · ${storeName.toUpperCase()}*`,
      '',
      `• Ventas hoy: *${formatCOP(ventasHoy)}* (${todaySales.length} tickets · ${pctMeta}% de meta)`,
      `• Recaudo hoy: ${formatCOP(efectivoHoy + transfHoy)} (Efectivo + Nequi)`,
      `• Cartera total: ${formatCOP(totalCartera)} (${morosos.length} clientes +7 días)`,
      topStr ? `\n🔥 *Top productos:*\n${topStr}` : '',
      lowStr ? `\n📦 *Stock bajo urgente:*\n${lowStr}` : '',
      '',
      'Hola 👋 Quiero una recomendación práctica con mis datos para mejorar mis ventas.',
    ]
      .filter(Boolean)
      .join('\n');
    return buildWhatsappUrl(ADMIN_WHATSAPP, msg);
  }

  function buildWelcome(): AiMessage {
    return {
      id: 'welcome',
      role: 'ai',
      title: `Coach IA · ${storeName}`,
      lines: [
        `¡Hola! Estoy conectado en vivo con tus números de *${storeName}*.`,
        `Hoy llevas *${formatCOP(ventasHoy)}* en ${todaySales.length} ventas (${pctMeta}% de tu meta diaria) y tienes *${formatCOP(totalCartera)}* en cartera por cobrar.`,
        `Elige una acción rápida, escribe tu pregunta o solicita asesoría humana directa por WhatsApp:`,
      ],
      actions: [
        { label: '📊 Radiografía de hoy', type: 'preset', presetId: 'radiografia', tone: 'primary' },
        { label: '💸 Plan de cobro de fiados', type: 'preset', presetId: 'cobro_fiados', tone: 'wa' },
        { label: '📦 Lista de pedido al proveedor', type: 'preset', presetId: 'pedido_proveedor', tone: 'secondary' },
        { label: '📣 Crear promo para WhatsApp', type: 'preset', presetId: 'promos_wa', tone: 'secondary' },
        { label: '🧾 Cierre de caja para WhatsApp', type: 'preset', presetId: 'cierre_caja', tone: 'subtle' },
        { label: '🎯 Diagnóstico 360° (4 preguntas)', type: 'preset', presetId: 'coach_360', tone: 'subtle' },
        {
          label: '👑 Asesoría por WhatsApp con mis datos',
          type: 'whatsapp',
          whatsappUrl: buildAdvisorWhatsappUrl(),
          tone: 'wa',
        },
      ],
    };
  }

  function buildRadiografia(): AiMessage {
    const ticketProm = todaySales.length > 0 ? Math.round(ventasHoy / todaySales.length) : 0;
    const ventasNeeded =
      faltaMeta > 0 && ticketProm > 0 ? Math.ceil(faltaMeta / ticketProm) : 0;
    const fiadoRatio = ventasHoy > 0 ? Math.round((fiadoHoy / ventasHoy) * 100) : 0;

    const lines = [
      `Aquí tienes la radiografía clara de *${storeName}* hoy:`,
      `• *Ventas hoy:* ${formatCOP(ventasHoy)} (${todaySales.length} ventas · ticket promedio ${formatCOP(ticketProm)})`,
      `• *Caja real recibida:* ${formatCOP(efectivoHoy)} efectivo + ${formatCOP(transfHoy)} Nequi/Transf. + ${formatCOP(abonosHoy)} en abonos`,
      `• *Fiado hoy:* ${formatCOP(fiadoHoy)} (${fiadoRatio}% de las ventas del día)`,
      faltaMeta === 0 && ventasHoy > 0
        ? `🎉 *¡Meta diaria cumplida!* Superaste tu objetivo de ${formatCOP(meta)}.`
        : `🎯 *Meta diaria:* vas al ${pctMeta}%. Te faltan *${formatCOP(faltaMeta)}*${
            ventasNeeded > 0 ? ` (aprox. ${ventasNeeded} ventas promedio)` : ''
          }.`,
    ];

    if (fiadoRatio >= 35) {
      lines.push(
        `⚠️ *Ojo con el flujo de caja:* hoy más del ${fiadoRatio}% salió fiado. Te recomiendo enviar 2 o 3 recordatorios amables de cartera hoy mismo.`
      );
    }
    if (stockBajo.length > 0) {
      lines.push(
        `📦 *Alerta de surtido:* tienes *${stockBajo.length} productos con stock bajo*, encabezados por *${stockBajo[0].nombre}* (${stockBajo[0].stock} uds).`
      );
    }

    return {
      id: `rad-${Date.now()}`,
      role: 'ai',
      title: '📊 Radiografía de tu Tienda Hoy',
      lines,
      copyText: lines.join('\n'),
      whatsappShareText: lines.join('\n'),
      actions: [
        { label: '💸 Ver a quién cobrar hoy', type: 'preset', presetId: 'cobro_fiados', tone: 'wa' },
        { label: '📦 Armar lista de pedido', type: 'preset', presetId: 'pedido_proveedor', tone: 'secondary' },
        { label: '📣 Crear promo para subir caja', type: 'preset', presetId: 'promos_wa', tone: 'subtle' },
      ],
    };
  }

  function buildCobroFiados(): AiMessage {
    if (deudores.length === 0) {
      return {
        id: `cobro-${Date.now()}`,
        role: 'ai',
        title: '💸 Plan de Cobro de Cartera',
        lines: [
          '✅ ¡Tu cartera está en *$0*! No tienes clientes con saldo pendiente en este momento.',
          'Cuando registres fiados en el mostrador, aquí te organizaré automáticamente a quién escribirle primero.',
        ],
        actions: [
          { label: '📊 Ver radiografía de hoy', type: 'preset', presetId: 'radiografia', tone: 'secondary' },
        ],
      };
    }

    const top3 = deudores.slice(0, 3);
    const lines = [
      `Tienes *${formatCOP(totalCartera)}* por cobrar repartidos en *${deudores.length} clientes* (${morosos.length} llevan más de 7 días).`,
      `Si recuperas solo a estos *${top3.length} clientes prioritarios*, recoges *${formatCOP(
        top3.reduce((a, c) => a + c.saldoDeuda, 0)
      )}* rápido:`,
      ...top3.map((c, i) => {
        const d = daysSince(c.ultimoFiadoAt || c.updatedAt);
        return `${i + 1}. *${c.nombre}* — ${formatCOP(c.saldoDeuda)} (${
          d === 0 ? 'fiado hoy' : `hace ${d} días`
        })`;
      }),
      `Toca el botón verde de abajo para abrir el mensaje amable listo en WhatsApp:`,
    ];

    const waActions: AiAction[] = top3.map((c) => {
      const movs = movimientos.filter((m) => m.clienteId === c.id);
      const msg = buildDebtReminderMessage({
        tienda,
        cliente: c,
        movimientos: movs,
        tone: daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7 ? 'detalle' : 'amable',
      });
      return {
        label: `WhatsApp a ${c.nombre.split(' ')[0]} (${formatCOP(c.saldoDeuda)})`,
        type: 'whatsapp',
        whatsappUrl: buildWhatsappUrl(c.whatsapp, msg),
        tone: 'wa',
      };
    });

    return {
      id: `cobro-${Date.now()}`,
      role: 'ai',
      title: '💸 Plan Inteligente de Cobro',
      lines,
      copyText: lines.join('\n'),
      actions: waActions,
    };
  }

  function buildPedidoProveedor(): AiMessage {
    const candidates = stockBajo.length > 0 ? stockBajo.slice(0, 12) : topVendidos.slice(0, 8);
    if (candidates.length === 0) {
      return {
        id: `ped-${Date.now()}`,
        role: 'ai',
        title: '📦 Lista de Pedido al Proveedor',
        lines: [
          'Aún no tienes alertas de stock bajo ni historial suficiente de ventas.',
          'A medida que registres ventas o actives productos en *Inventario*, aquí armaré tu lista automática de surtido lista para enviar al proveedor por WhatsApp.',
        ],
      };
    }

    const pedidoLines = candidates.map((p) => {
      const sugerido = Math.max(6, (p.stockMinimo || 3) * 3 - p.stock);
      return `• ${sugerido} uds — ${p.nombre}${p.marca ? ` (${p.marca})` : ''} [Stock actual: ${p.stock}]`;
    });

    const waOrder = [
      `Hola 👋 Pedido de surtido para *${storeName}*:`,
      '',
      ...pedidoLines,
      '',
      'Por favor confírmame disponibilidad y total. ¡Gracias!',
    ].join('\n');

    return {
      id: `ped-${Date.now()}`,
      role: 'ai',
      title: '📦 Pedido Inteligente al Proveedor',
      lines: [
        stockBajo.length > 0
          ? `Detecté *${stockBajo.length} productos con stock bajo*. Prioricé primero los que más rotan:`
          : `No tienes stock crítico aún, así que armé un surtido preventivo con tus productos más vendidos:`,
        ...pedidoLines,
        'Puedes copiar esta lista o abrirla directa en WhatsApp para enviarla a tu distribuidor.',
      ],
      copyText: waOrder,
      whatsappShareText: waOrder,
      actions: [
        { label: '📊 Volver a radiografía', type: 'preset', presetId: 'radiografia', tone: 'secondary' },
      ],
    };
  }

  function buildPromosWhatsapp(topicHint?: string): AiMessage {
    const basePool = topVendidos.length >= 2 ? topVendidos : inventario.slice(0, 6);
    const matching = topicHint
      ? inventario.filter((i) => norm(i.nombre).includes(norm(topicHint))).slice(0, 3)
      : [];

    const p1 = matching[0] || basePool[0];
    const p2 = matching[1] || basePool[1];

    const comboPrice =
      p1 && p2 ? Math.round((p1.precioVenta + p2.precioVenta) * 0.94 / 100) * 100 : 12900;

    const promoText =
      p1 && p2
        ? [
            `🔥 *OFERTA DEL DÍA EN ${storeName.toUpperCase()}* 🔥`,
            '',
            `¡Vecino, aprovecha hoy nuestro combo ahorrador!`,
            `✅ *${p1.nombre}* + *${p2.nombre}*`,
            `💰 Antes: ${formatCOP(p1.precioVenta + p2.precioVenta)} → *HOY: ${formatCOP(comboPrice)}*`,
            '',
            `📲 Pídelo por este WhatsApp o pasa por la tienda. ¡Te lo alistamos rápido!`,
          ].join('\n')
        : [
            `🔥 *PROMO DE HOY EN ${storeName.toUpperCase()}* 🔥`,
            '',
            `¡Vecino! Ya tenemos surtido fresco de la semana:`,
            `✅ Arroz, aceite, huevos frescos, leche y pan del día`,
            `✅ Pagas en efectivo, Nequi o Daviplata`,
            '',
            `📲 Escríbenos por WhatsApp y te tenemos tu pedido listo sin hacer fila.`,
          ].join('\n');

    return {
      id: `promo-${Date.now()}`,
      role: 'ai',
      title: '📣 Promo Lista para Estados y Grupos de WhatsApp',
      lines: [
        'Aquí tienes un mensaje comercial corto, cercano y listo para publicar en tus estados de WhatsApp o enviar a clientes frecuentes:',
        '---',
        ...promoText.split('\n'),
      ],
      copyText: promoText,
      whatsappShareText: promoText,
      actions: [
        { label: '🧾 Hacer cierre de caja', type: 'preset', presetId: 'cierre_caja', tone: 'secondary' },
        { label: '💸 Plan de cobro', type: 'preset', presetId: 'cobro_fiados', tone: 'wa' },
      ],
    };
  }

  function buildCierreCaja(): AiMessage {
    const fecha = new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
    }).format(new Date());
    const efectivoTotalCaja = efectivoHoy + movimientos
      .filter((m) => m.tipo === 'abono' && m.metodo === 'efectivo' && isSameLocalDay(m.createdAt))
      .reduce((acc, m) => acc + m.monto, 0);
    const transfTotalCaja = transfHoy + movimientos
      .filter((m) => m.tipo === 'abono' && m.metodo === 'transferencia' && isSameLocalDay(m.createdAt))
      .reduce((acc, m) => acc + m.monto, 0);

    const resumen = [
      `🧾 *CIERRE DE CAJA · ${storeName.toUpperCase()}*`,
      `Fecha: ${fecha}`,
      '',
      `• Ventas del día: *${formatCOP(ventasHoy)}* (${todaySales.length} tickets)`,
      `• Efectivo en caja (ventas + abonos): *${formatCOP(efectivoTotalCaja)}*`,
      `• Nequi / Transferencias: *${formatCOP(transfTotalCaja)}*`,
      `• Fiado hoy: *${formatCOP(fiadoHoy)}*`,
      `• Abonos de cartera recibidos hoy: *${formatCOP(abonosHoy)}*`,
      `• Cartera total acumulada: *${formatCOP(totalCartera)}*`,
    ].join('\n');

    return {
      id: `cierre-${Date.now()}`,
      role: 'ai',
      title: '🧾 Cierre de Caja del Día',
      lines: resumen.split('\n'),
      copyText: resumen,
      whatsappShareText: resumen,
      actions: [
        { label: '📊 Radiografía de hoy', type: 'preset', presetId: 'radiografia', tone: 'secondary' },
      ],
    };
  }

  function buildCoachQuestion(stepIndex: number, prevFeedback?: string): AiMessage {
    const q = TENDERO_COACH_QUESTIONS[stepIndex];
    const lines = prevFeedback ? [prevFeedback, '', q.question] : [
      'Vamos a hacer un diagnóstico rápido de 4 preguntas (toma 30 segundos) para armar el *Plan de Acción de tu Tienda*:',
      '',
      q.question,
    ];
    return {
      id: `coach-q-${stepIndex}-${Date.now()}`,
      role: 'ai',
      title: `🎯 Diagnóstico 360° · ${q.topic}`,
      lines,
      actions: q.options.map((opt) => ({
        label: opt.label,
        type: 'coach_answer',
        coachValue: opt.score,
        tone: opt.score === 'high' ? 'primary' : opt.score === 'mid' ? 'secondary' : 'subtle',
      })),
    };
  }

  function buildCoachSummary(answers: ('high' | 'mid' | 'low')[]): AiMessage {
    const priorities: string[] = [];
    const strengths: string[] = [];

    answers.forEach((ans, idx) => {
      const q = TENDERO_COACH_QUESTIONS[idx];
      if (ans === 'high') {
        strengths.push(`✅ *${q.topic}*: fortaleza actual — sigue sosteniendo este hábito.`);
      } else {
        priorities.push(q.actionBullet);
      }
    });

    const lines = [
      `¡Listo! Aquí tienes el *Plan de Acción 360° para ${storeName}* basado en tus respuestas y tus cifras reales:`,
      '',
      ...(priorities.length > 0
        ? ['*Prioridades para ejecutar esta semana:*', ...priorities]
        : ['🏆 ¡Tu operación tiene hábitos de tienda top! Sigue midiendo tu meta diaria y usando promos por WhatsApp para crecer aún más.']),
      ...(strengths.length > 0 ? ['', '*Lo que ya estás haciendo muy bien:*', ...strengths] : []),
    ];

    return {
      id: `coach-end-${Date.now()}`,
      role: 'ai',
      title: '🏆 Tu Plan de Acción 360°',
      lines,
      copyText: lines.join('\n'),
      whatsappShareText: lines.join('\n'),
      actions: [
        { label: '📣 Crear mi primera promo WhatsApp', type: 'preset', presetId: 'promos_wa', tone: 'wa' },
        { label: '📦 Ver lista de pedido', type: 'preset', presetId: 'pedido_proveedor', tone: 'secondary' },
      ],
    };
  }

  function answerFreeText(raw: string): AiMessage {
    const q = norm(raw);
    if (q.includes('fiad') || q.includes('cobr') || q.includes('deud') || q.includes('carter') || q.includes('debe')) {
      return buildCobroFiados();
    }
    if (q.includes('pedid') || q.includes('surt') || q.includes('proveed') || q.includes('acab') || q.includes('stock') || q.includes('agot')) {
      return buildPedidoProveedor();
    }
    if (q.includes('promo') || q.includes('ofert') || q.includes('combo') || q.includes('mensaje') || q.includes('estado')) {
      const hint = ['arroz', 'aceite', 'leche', 'cafe', 'huevos', 'pan', 'gaseosa'].find((k) =>
        q.includes(k)
      );
      return buildPromosWhatsapp(hint);
    }
    if (q.includes('cierr') || q.includes('cuadr') || q.includes('caja')) {
      return buildCierreCaja();
    }
    if (q.includes('diagnost') || q.includes('plan') || q.includes('mejor') || q.includes('subir') || q.includes('coach')) {
      return buildCoachQuestion(0);
    }
    if (q.includes('top') || q.includes('mas vend') || q.includes('estrella')) {
      if (topVendidos.length === 0) {
        return {
          id: `top-${Date.now()}`,
          role: 'ai',
          title: '🔥 Productos Más Vendidos',
          lines: [
            'Todavía no hay historial suficiente de ventas registradas. Apenas hagas tus primeras ventas en el mostrador, aquí te muestro tu ranking y cuánto te deja cada producto.',
          ],
        };
      }
      const lines = [
        `Estos son los productos que más están moviendo caja en *${storeName}*:`,
        ...topVendidos.slice(0, 6).map(
          (p, i) =>
            `${i + 1}. *${p.nombre}* — ${p.ventasTotales} uds vendidas · Precio ${formatCOP(
              p.precioVenta
            )} (Stock: ${p.stock})`
        ),
        '💡 *Consejo:* nunca dejes que estos artículos bajen de 5 unidades en estante.',
      ];
      return {
        id: `top-${Date.now()}`,
        role: 'ai',
        title: '🔥 Tus Productos Estrella',
        lines,
        copyText: lines.join('\n'),
      };
    }

    return buildRadiografia();
  }

  return {
    buildWelcome,
    buildRadiografia,
    buildCobroFiados,
    buildPedidoProveedor,
    buildPromosWhatsapp,
    buildCierreCaja,
    buildCoachQuestion,
    buildCoachSummary,
    answerFreeText,
  };
}
