import type {
  Cliente,
  MovimientoCartera,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { ADMIN_WHATSAPP } from '../config/plans';
import { getVerticalMeta, resolveVertical } from '../config/verticals';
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

export function getCoachQuestionsForVertical(rubro?: string): CoachQuestion[] {
  const v = resolveVertical(rubro);
  if (v === 'comidas_rapidas') {
    return [
      {
        topic: 'Insumos clave listos para hora pico',
        question:
          'Pregunta 1 de 4 (Cocina sin pausas): antes del turno fuerte de la noche o fin de semana, *¿cuentas tus insumos críticos (carne, pan, queso, papas, salsas) para no quedarte sin algún combo estrella?*',
        options: [
          { label: 'Sí, cuento insumos antes de abrir', score: 'high' },
          { label: 'Solo reviso por encima', score: 'mid' },
          { label: 'A veces nos quedamos sin algo en hora pico', score: 'low' },
        ],
        tipLow:
          'Quedarte sin pan o papas a las 8:00 p.m. frena tus pedidos de mayor valor y hace que el cliente pida en otro local.',
        tipMid:
          'Con un conteo rápido de 3 minutos en la pestaña *Insumos* antes de abrir blindas tu hora pico.',
        tipHigh: '¡Excelente disciplina de cocina! Nunca fallar en hora pico fideliza más que cualquier descuento.',
        actionBullet:
          '• Hacer conteo rápido en *Insumos → Solo stock bajo* antes de cada turno de fin de semana.',
      },
      {
        topic: 'Combos y adiciones (ticket promedio)',
        question:
          'Pregunta 2 de 4 (Subir el pedido): cuando un cliente pide hamburguesa, perro o salchipapa, *¿siempre le ofreces bebida fría o adición (tocineta, queso extra, papas) antes de cerrar la orden?*',
        options: [
          { label: 'Sí, siempre ofrecemos combo o adición', score: 'high' },
          { label: 'Solo cuando el cajero se acuerda', score: 'mid' },
          { label: 'Solo anotamos lo que pide el cliente', score: 'low' },
        ],
        tipLow:
          'Si solo 10 pedidos al día suman una bebida o adición de $5.000, son *$1.500.000 extra al mes* sin conseguir clientes nuevos.',
        tipMid:
          'Definir 2 combos fijos (ej. Burger + Papas + Gaseosa) dispara el ticket promedio desde la primera semana.',
        tipHigh: '¡Brutal! Esa es la palanca número 1 de las comidas rápidas más rentables.',
        actionBullet:
          '• Ofrecer siempre bebida o adición en cada pedido y destacar tus 2 combos estrella en la carta.',
      },
      {
        topic: 'Velocidad de despacho y comprobantes',
        question:
          'Pregunta 3 de 4 (Pedidos sin errores): cuando tomas pedidos para mesa o domicilio, *¿envías el comprobante del pedido por WhatsApp y entregas en menos de 20 minutos?*',
        options: [
          { label: 'Sí, rápido y con comprobante claro', score: 'high' },
          { label: 'A veces nos demoramos en horas pico', score: 'mid' },
          { label: 'Casi no enviamos comprobante por WhatsApp', score: 'low' },
        ],
        tipLow:
          'Enviar el ticket del pedido por WhatsApp evita confusiones en domicilios y guarda automáticamente al cliente para futuras promos.',
        tipMid:
          'Confirmar cada pedido por WhatsApp reduce reclamos y te arma gratis tu base de clientes frecuentes.',
        tipHigh: '¡Impecable! Rapidez + comprobante automático construye recompra todas las semanas.',
        actionBullet:
          '• Dejar activo *Comprobante por WhatsApp* en cada pedido para alimentar automáticamente tu lista de clientes.',
      },
      {
        topic: 'Antojos por WhatsApp en días flojos',
        question:
          'Pregunta 4 de 4 (Mover martes y miércoles): en las noches flojas, *¿envías una promo rápida por WhatsApp a tus clientes frecuentes antes de las 6:30 p.m.?*',
        options: [
          { label: 'Sí, lanzamos promos por WhatsApp', score: 'high' },
          { label: 'Muy de vez en cuando', score: 'mid' },
          { label: 'Nunca mandamos promos', score: 'low' },
        ],
        tipLow:
          'Un mensaje a las 6:15 p.m. con un combo 2x o bebida gratis despierta antojos justo cuando la gente decide qué cenar.',
        tipMid:
          'Programar dos disparos a la semana (miércoles noche y viernes 6:00 p.m.) llena los turnos flojos sin pagar pauta.',
        tipHigh: '¡Nivel pro! Tu base de WhatsApp es tu canal de domicilios más rentable.',
        actionBullet:
          '• Usar el *Lanzador de Promos WhatsApp* miércoles y viernes a las 6:00 p.m. con tus combos estrella.',
      },
    ];
  }

  if (v === 'restaurante') {
    return [
      {
        topic: 'Planeación de insumos del menú',
        question:
          'Pregunta 1 de 4 (Cocina al día): antes del servicio de almuerzo, *¿revisas tus insumos críticos (proteínas, arroz, aceite, verduras, bebidas) para no quedar sin el plato principal?*',
        options: [
          { label: 'Sí, contamos insumos todos los días', score: 'high' },
          { label: 'Solo revisamos cuando falta poco', score: 'mid' },
          { label: 'A veces se agotan platos muy temprano', score: 'low' },
        ],
        tipLow:
          'Quedarte sin el plato más pedido a la 1:00 p.m. hace perder comensales frecuentes que buscan su almuerzo seguro.',
        tipMid:
          'Un conteo rápido en la pestaña *Insumos* cada mañana evita compras de afán y quiebres en cocina.',
        tipHigh: '¡Excelente orden en cocina! Cumplir con la carta completa fideliza a los clientes diarios.',
        actionBullet:
          '• Revisar *Insumos → Solo stock bajo* cada mañana antes de iniciar el servicio.',
      },
      {
        topic: 'Subir el consumo por mesa',
        question:
          'Pregunta 2 de 4 (Ticket por comensal): cuando atiendes una mesa o pedido, *¿ofreces siempre bebida especial, entrada o postre para acompañar el plato fuerte?*',
        options: [
          { label: 'Sí, siempre sugerimos acompañantes', score: 'high' },
          { label: 'Solo en fines de semana', score: 'mid' },
          { label: 'No, solo servimos lo que piden', score: 'low' },
        ],
        tipLow:
          'Sumar una limonada natural o postre en 15 mesas al día representa más de *$2.000.000 adicionales al mes*.',
        tipMid:
          'Aplicar la sugerencia en el almuerzo diario eleva el ticket promedio sin cambiar los precios de la carta.',
        tipHigh: '¡Gran servicio! Sugerir acompañantes con calidez hace disfrutar más al cliente y sube tu caja.',
        actionBullet:
          '• Ofrecer bebida natural o postre en cada mesa y destacar el plato especial del día.',
      },
      {
        topic: 'Base de comensales por WhatsApp',
        question:
          'Pregunta 3 de 4 (Menú del día): *¿envías el comprobante por WhatsApp al cobrar para construir tu lista de comensales y compartirles el menú del día?*',
        options: [
          { label: 'Sí, ya tenemos lista activa', score: 'high' },
          { label: 'A veces pedimos WhatsApp', score: 'mid' },
          { label: 'No guardamos WhatsApp de clientes', score: 'low' },
        ],
        tipLow:
          'Con solo enviar el ticket por WhatsApp armas gratis tu base de oficinas y vecinos cercanos para mandar el menú a las 11:00 a.m.',
        tipMid:
          'Cada comensal guardado en APPTIENDO es un almuerzo seguro cuando le mandas el menú del día.',
        tipHigh: '¡Impecable! Tener tu comunidad en WhatsApp garantiza mesas llenas todos los días.',
        actionBullet:
          '• Activar el envío de ticket por WhatsApp al cobrar para crecer tu lista de comensales VIP.',
      },
      {
        topic: 'Difusión del menú y fines de semana',
        question:
          'Pregunta 4 de 4 (Reservas y domicilios): *¿compartes tus platos especiales del fin de semana por WhatsApp con anticipación?*',
        options: [
          { label: 'Sí, avisamos cada semana', score: 'high' },
          { label: 'Solo cuando nos acordamos', score: 'mid' },
          { label: 'Nunca enviamos el menú', score: 'low' },
        ],
        tipLow:
          'Anunciar los platos especiales el viernes a las 11:00 a.m. llena reservas familiares y domicilios del sábado y domingo.',
        tipMid:
          'Con dos mensajes fijos a la semana (martes menú ejecutivo y viernes especial familiar) notas el salto en pedidos.',
        tipHigh: '¡Nivel pro! Tu WhatsApp trabaja como un mesero digital que atrae mesas llenas.',
        actionBullet:
          '• Usar el *Lanzador de Promos WhatsApp* para difundir el menú del día a las 11:00 a.m.',
      },
    ];
  }

  if (v === 'moda') {
    return [
      {
        topic: 'Control de tallas y referencias clave',
        question:
          'Pregunta 1 de 4 (Curva de tallas): en tus prendas y pijamas más vendidas, *¿controlas qué tallas (S, M, L, XL) se te agotan primero antes de hacer pedido al proveedor?*',
        options: [
          { label: 'Sí, revisamos ventas por talla', score: 'high' },
          { label: 'A veces nos quedamos sin M o L', score: 'mid' },
          { label: 'Compramos sin mirar qué talla rotó más', score: 'low' },
        ],
        tipLow:
          'Quedarte sin talla M o L en tu prenda estrella hace perder ventas seguras mientras te llenas de tallas que rotan lento.',
        tipMid:
          'Revisar el gráfico de *Ventas por Talla* antes de surtir te ayuda a invertir solo en lo que sí rota rápido.',
        tipHigh: '¡Excelente gestión de boutique! Comprar según tu curva real de tallas multiplica tu liquidez.',
        actionBullet:
          '• Revisar *Análisis → Ventas por Talla* antes de cada reposición con tu proveedor.',
      },
      {
        topic: 'Venta de look completo (ticket promedio)',
        question:
          'Pregunta 2 de 4 (Arma el outfit): cuando un cliente elige una prenda o pijama, *¿le sugieres una segunda prenda o accesorio en su talla para llevar en combo?*',
        options: [
          { label: 'Sí, siempre sugerimos segunda prenda', score: 'high' },
          { label: 'Solo cuando preguntan', score: 'mid' },
          { label: 'Solo facturamos lo que escogió', score: 'low' },
        ],
        tipLow:
          'Ofrecer un 10% o precio especial en la segunda prenda o pijama eleva el ticket promedio sin sacrificar tu caja.',
        tipMid:
          'Tener un combo fijo (ej. 2 pijamas o prenda + complemento) convierte visitantes en compradores frecuentes.',
        tipHigh: '¡Brutal! Asesorar el look completo diferencia tu marca de cualquier tienda genérica.',
        actionBullet:
          '• Sugerir siempre una segunda prenda en la talla del cliente al momento de facturar.',
      },
      {
        topic: 'Seguimiento sano del Plan Separe',
        question:
          'Pregunta 3 de 4 (Plan Separe): con tus clientes que separan prendas, *¿les envías el comprobante del abono por WhatsApp y un recordatorio amable antes de la fecha compromiso?*',
        options: [
          { label: 'Sí, siempre mandamos WhatsApp', score: 'high' },
          { label: 'Solo escribimos cuando ya se venció', score: 'mid' },
          { label: 'Me da pena recordar el saldo', score: 'low' },
        ],
        tipLow:
          'Un mensaje amable 2 días antes de la fecha compromiso evita prendas represadas y libera tu inventario a tiempo.',
        tipMid:
          'Registrar prenda, abono y fecha compromiso en APPTIENDO hace que el seguimiento sea profesional y sin incomodidad.',
        tipHigh: '¡Impecable! Un Plan Separe ordenado genera ventas seguras y clientes súper satisfechos.',
        actionBullet:
          '• Revisar *Plan Separe* lunes y viernes y enviar recordatorio amable por WhatsApp antes de la fecha pactada.',
      },
      {
        topic: 'Lanzamiento de colección por WhatsApp',
        question:
          'Pregunta 4 de 4 (Vitrina WhatsApp): cuando te llega colección nueva o quedan últimas tallas, *¿le avisas primero a tus clientes VIP por WhatsApp?*',
        options: [
          { label: 'Sí, avisamos a clientes VIP primero', score: 'high' },
          { label: 'Muy de vez en cuando', score: 'mid' },
          { label: 'Nunca enviamos novedades', score: 'low' },
        ],
        tipLow:
          'Avisar primero a tus clientes VIP cuando llega colección nueva o liquidación de últimas tallas genera ventas el mismo día.',
        tipMid:
          'Enviar 1 mensaje de nueva colección y 1 de últimas tallas al mes mantiene tu inventario siempre fresco.',
        tipHigh: '¡Nivel pro! Tu base de WhatsApp es tu pasarela directa hacia quienes ya aman tu estilo.',
        actionBullet:
          '• Usar el *Lanzador de Promos WhatsApp* para mover últimas tallas y anunciar nueva colección a tus VIP.',
      },
    ];
  }

  return TENDERO_COACH_QUESTIONS;
}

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
  const rubro = resolveVertical(tienda.rubro);
  const vMeta = getVerticalMeta(rubro);
  const storeName = tienda.nombreNegocio || 'tu negocio';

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

  const totalCartera = vMeta.creditMode === 'none' ? 0 : clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);
  const deudores =
    vMeta.creditMode === 'none'
      ? []
      : clientes
          .filter((c) => c.saldoDeuda > 0)
          .sort((a, b) => b.saldoDeuda - a.saldoDeuda);
  const morosos = deudores.filter((c) => daysSince(c.ultimoFiadoAt || c.updatedAt) >= 7);

  const stockSource = vMeta.usesKitchenIngredients
    ? inventario.filter((i) => i.tipoItem === 'insumo')
    : inventario;
  const stockBajo = stockSource
    .filter((i) => i.stock <= i.stockMinimo)
    .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0));

  const sellableInv = inventario.filter((i) => i.tipoItem !== 'insumo' && i.precioVenta > 0);
  const topVendidos = [...sellableInv]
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
    const carteraPart =
      vMeta.creditMode === 'none'
        ? ''
        : vMeta.creditMode === 'separe'
        ? ` y tienes *${formatCOP(totalCartera)}* pendientes en Plan Separe`
        : ` y tienes *${formatCOP(totalCartera)}* en cartera por cobrar`;

    return {
      id: 'welcome',
      role: 'ai',
      title: `Coach IA · ${storeName}`,
      lines: [
        `¡Hola! Estoy conectado en vivo con tus números de *${storeName}* (${vMeta.nombreCorto}).`,
        `Hoy llevas *${formatCOP(ventasHoy)}* en ${todaySales.length} ${vMeta.hasKitchenOrders ? 'pedidos' : 'ventas'} (${pctMeta}% de tu meta diaria)${carteraPart}.`,
        `Elige una acción rápida, escribe tu pregunta o solicita asesoría humana directa por WhatsApp:`,
      ],
      actions: [
        { label: '📊 Radiografía de hoy', type: 'preset', presetId: 'radiografia', tone: 'primary' },
        ...(vMeta.creditMode !== 'none'
          ? [
              {
                label:
                  vMeta.creditMode === 'separe'
                    ? '💸 Plan de cobro de Separes'
                    : '💸 Plan de cobro de fiados',
                type: 'preset' as const,
                presetId: 'cobro_fiados',
                tone: 'wa' as const,
              },
            ]
          : []),
        {
          label: vMeta.usesKitchenIngredients
            ? '📦 Lista de insumos al proveedor'
            : '📦 Lista de pedido al proveedor',
          type: 'preset',
          presetId: 'pedido_proveedor',
          tone: 'secondary',
        },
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
      `• *Ventas hoy:* ${formatCOP(ventasHoy)} (${todaySales.length} ${vMeta.hasKitchenOrders ? 'pedidos' : 'ventas'} · ticket promedio ${formatCOP(ticketProm)})`,
      vMeta.creditMode === 'none'
        ? `• *Caja real recibida:* ${formatCOP(efectivoHoy)} efectivo + ${formatCOP(transfHoy)} Nequi/Transf.`
        : `• *Caja real recibida:* ${formatCOP(efectivoHoy)} efectivo + ${formatCOP(transfHoy)} Nequi/Transf. + ${formatCOP(abonosHoy)} en abonos`,
      ...(vMeta.creditMode !== 'none'
        ? [
            `• *${vMeta.creditMode === 'separe' ? 'Plan Separe hoy' : 'Fiado hoy'}:* ${formatCOP(fiadoHoy)} (${fiadoRatio}% de las ventas del día)`,
          ]
        : []),
      faltaMeta === 0 && ventasHoy > 0
        ? `🎉 *¡Meta diaria cumplida!* Superaste tu objetivo de ${formatCOP(meta)}.`
        : `🎯 *Meta diaria:* vas al ${pctMeta}%. Te faltan *${formatCOP(faltaMeta)}*${
            ventasNeeded > 0 ? ` (aprox. ${ventasNeeded} ventas promedio)` : ''
          }.`,
    ];

    if (vMeta.creditMode !== 'none' && fiadoRatio >= 35) {
      lines.push(
        `⚠️ *Ojo con el flujo de caja:* hoy más del ${fiadoRatio}% salió en ${vMeta.labels.fiadoSingular}. Te recomiendo enviar 2 o 3 recordatorios amables hoy mismo.`
      );
    }
    if (stockBajo.length > 0) {
      lines.push(
        `📦 *Sugerencia de surtido:* tienes *${stockBajo.length} ${vMeta.usesKitchenIngredients ? 'insumos' : 'productos'} bajos*, encabezados por *${stockBajo[0].nombre}* (${stockBajo[0].stock} uds).`
      );
    }

    return {
      id: `rad-${Date.now()}`,
      role: 'ai',
      title: `📊 Radiografía de ${storeName} Hoy`,
      lines,
      copyText: lines.join('\n'),
      whatsappShareText: lines.join('\n'),
      actions: [
        ...(vMeta.creditMode !== 'none'
          ? [
              {
                label:
                  vMeta.creditMode === 'separe'
                    ? '💸 Ver Separes por cobrar'
                    : '💸 Ver a quién cobrar hoy',
                type: 'preset' as const,
                presetId: 'cobro_fiados',
                tone: 'wa' as const,
              },
            ]
          : []),
        { label: '📦 Armar lista de pedido', type: 'preset', presetId: 'pedido_proveedor', tone: 'secondary' },
        { label: '📣 Crear promo para subir caja', type: 'preset', presetId: 'promos_wa', tone: 'subtle' },
      ],
    };
  }

  function buildCobroFiados(): AiMessage {
    if (vMeta.creditMode === 'none') {
      return {
        id: `cobro-${Date.now()}`,
        role: 'ai',
        title: `✅ ${vMeta.nombreCorto} · Operación de Contado`,
        lines: [
          `Tu negocio (${vMeta.nombreCorto}) está configurado para operar *100% de contado* (efectivo y Nequi / transferencia), sin módulo de fiados ni separes.`,
          `Si quieres impulsar tus ventas hoy, te puedo preparar promos listas para WhatsApp con tu carta estrella.`,
        ],
        actions: [
          { label: '📣 Crear promo WhatsApp', type: 'preset', presetId: 'promos_wa', tone: 'wa' },
          { label: '📊 Ver radiografía de hoy', type: 'preset', presetId: 'radiografia', tone: 'secondary' },
        ],
      };
    }

    const isSepare = vMeta.creditMode === 'separe';

    if (deudores.length === 0) {
      return {
        id: `cobro-${Date.now()}`,
        role: 'ai',
        title: isSepare ? '🏷️ Seguimiento Plan Separe' : '💸 Plan de Cobro de Cartera',
        lines: [
          isSepare
            ? '✅ ¡No tienes saldos pendientes de Plan Separe en este momento!'
            : '✅ ¡Tu cartera está en *$0*! No tienes clientes con saldo pendiente en este momento.',
          isSepare
            ? 'Cuando registres un Plan Separe en caja, aquí te organizaré automáticamente a quién enviarle recordatorio.'
            : 'Cuando registres fiados en el mostrador, aquí te organizaré automáticamente a quién escribirle primero.',
        ],
        actions: [
          { label: '📊 Ver radiografía de hoy', type: 'preset', presetId: 'radiografia', tone: 'secondary' },
        ],
      };
    }

    const top3 = deudores.slice(0, 3);
    const lines = [
      `Tienes *${formatCOP(totalCartera)}* por cobrar ${
        isSepare ? 'en Plan Separe ' : ''
      }repartidos en *${deudores.length} clientes* (${morosos.length} llevan más de 7 días).`,
      `Si recuperas solo a estos *${top3.length} clientes prioritarios*, recoges *${formatCOP(
        top3.reduce((a, c) => a + c.saldoDeuda, 0)
      )}* rápido:`,
      ...top3.map((c, i) => {
        const d = daysSince(c.ultimoFiadoAt || c.updatedAt);
        return `${i + 1}. *${c.nombre}* — ${formatCOP(c.saldoDeuda)} (${
          d === 0 ? (isSepare ? 'separado hoy' : 'fiado hoy') : `hace ${d} días`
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
      title: isSepare ? '🏷️ Seguimiento Plan Separe' : '💸 Plan Inteligente de Cobro',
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
    const basePool = topVendidos.length >= 2 ? topVendidos : sellableInv.slice(0, 6);
    const matching = topicHint
      ? sellableInv.filter((i) => norm(i.nombre).includes(norm(topicHint))).slice(0, 3)
      : [];

    const p1 = matching[0] || basePool[0];
    const p2 = matching[1] || basePool[1];

    const comboPrice =
      p1 && p2 ? Math.round(((p1.precioVenta + p2.precioVenta) * 0.94) / 100) * 100 : 19900;

    let promoText = '';
    if (p1 && p2) {
      if (rubro === 'comidas_rapidas') {
        promoText = [
          `🍔 *COMBO ESPECIAL HOY EN ${storeName.toUpperCase()}* 🔥`,
          '',
          `¡Date gusto hoy con nuestro combo recién salido de la plancha!`,
          `✅ *${p1.nombre}* + *${p2.nombre}*`,
          `💰 Antes: ${formatCOP(p1.precioVenta + p2.precioVenta)} → *HOY: ${formatCOP(comboPrice)}*`,
          '',
          `📲 Pídelo por este WhatsApp para domicilio, para llevar o ven al local.`,
        ].join('\n');
      } else if (rubro === 'restaurante') {
        promoText = [
          `🍽️ *SUGERENCIA DEL DÍA EN ${storeName.toUpperCase()}* 🔥`,
          '',
          `¡Disfruta hoy una combinación deliciosa recién preparada!`,
          `✅ *${p1.nombre}* + *${p2.nombre}*`,
          `💰 Antes: ${formatCOP(p1.precioVenta + p2.precioVenta)} → *HOY: ${formatCOP(comboPrice)}*`,
          '',
          `📲 Reserva tu mesa o pídelo para llevar por este WhatsApp.`,
        ].join('\n');
      } else if (rubro === 'moda') {
        promoText = [
          `👗 *PROMO ESPECIAL EN ${storeName.toUpperCase()}* ✨`,
          '',
          `¡Lleva este dúo favorito de nuestra colección!`,
          `✅ *${p1.nombre}* + *${p2.nombre}*`,
          `💰 Antes: ${formatCOP(p1.precioVenta + p2.precioVenta)} → *HOY: ${formatCOP(comboPrice)}*`,
          '',
          `📲 Pregunta por tu talla aquí mismo o apártalo con nuestro *Plan Separe*.`,
        ].join('\n');
      } else {
        promoText = [
          `🔥 *OFERTA DEL DÍA EN ${storeName.toUpperCase()}* 🔥`,
          '',
          `¡Vecino, aprovecha hoy nuestro combo ahorrador!`,
          `✅ *${p1.nombre}* + *${p2.nombre}*`,
          `💰 Antes: ${formatCOP(p1.precioVenta + p2.precioVenta)} → *HOY: ${formatCOP(comboPrice)}*`,
          '',
          `📲 Pídelo por este WhatsApp o pasa por la tienda. ¡Te lo alistamos rápido!`,
        ].join('\n');
      }
    } else if (rubro === 'comidas_rapidas') {
      promoText = [
        `🍔 *PROMO DE HOY EN ${storeName.toUpperCase()}* 🔥`,
        '',
        `¡Antojo recién preparado para hoy!`,
        `✅ Hamburguesas artesanales, perros especiales, salchipapas y combos`,
        `✅ Pagas en efectivo, Nequi o transferencia`,
        '',
        `📲 Escríbenos por WhatsApp para domicilio, recoger o comer en el local.`,
      ].join('\n');
    } else if (rubro === 'restaurante') {
      promoText = [
        `🍽️ *MENÚ ESPECIAL HOY EN ${storeName.toUpperCase()}* 🔥`,
        '',
        `¡Todo listo en nuestra cocina para atenderte hoy!`,
        `✅ Almuerzos ejecutivos, platos a la parrilla y bebidas naturales`,
        `✅ Pagas en efectivo, Nequi o transferencia`,
        '',
        `📲 Reserva tu mesa o haz tu pedido para llevar por este WhatsApp.`,
      ].join('\n');
    } else if (rubro === 'moda') {
      promoText = [
        `👗 *NUEVA COLECCIÓN EN ${storeName.toUpperCase()}* ✨`,
        '',
        `¡Llegaron referencias nuevas en pijamas, blusas y conjuntos!`,
        `✅ Tallas disponibles desde S hasta XL`,
        `✅ Puedes pagar de contado o con nuestro *Plan Separe*`,
        '',
        `📲 Escríbenos por WhatsApp y te enviamos fotos de tu talla.`,
      ].join('\n');
    } else {
      promoText = [
        `🔥 *PROMO DE HOY EN ${storeName.toUpperCase()}* 🔥`,
        '',
        `¡Vecino! Ya tenemos surtido fresco de la semana:`,
        `✅ Arroz, aceite, huevos frescos, leche y pan del día`,
        `✅ Pagas en efectivo, Nequi o Daviplata`,
        '',
        `📲 Escríbenos por WhatsApp y te tenemos tu pedido listo sin hacer fila.`,
      ].join('\n');
    }

    return {
      id: `promo-${Date.now()}`,
      role: 'ai',
      title: `📣 Promo Lista para WhatsApp (${vMeta.nombreCorto})`,
      lines: [
        'Aquí tienes un mensaje comercial corto, cercano y listo para publicar en tus estados de WhatsApp o enviar a clientes frecuentes:',
        '---',
        ...promoText.split('\n'),
      ],
      copyText: promoText,
      whatsappShareText: promoText,
      actions: [
        { label: '🧾 Hacer cierre de caja', type: 'preset', presetId: 'cierre_caja', tone: 'secondary' },
        ...(vMeta.creditMode !== 'none'
          ? [
              {
                label: vMeta.creditMode === 'separe' ? '💸 Cobrar Separes' : '💸 Plan de cobro',
                type: 'preset' as const,
                presetId: 'cobro_fiados',
                tone: 'wa' as const,
              },
            ]
          : []),
      ],
    };
  }

  function buildCierreCaja(): AiMessage {
    const fecha = new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
    }).format(new Date());
    const hasCredit = vMeta.creditMode !== 'none';
    const isSepare = vMeta.creditMode === 'separe';
    const efectivoTotalCaja =
      efectivoHoy +
      (hasCredit
        ? movimientos
            .filter((m) => m.tipo === 'abono' && m.metodo === 'efectivo' && isSameLocalDay(m.createdAt))
            .reduce((acc, m) => acc + m.monto, 0)
        : 0);
    const transfTotalCaja =
      transfHoy +
      (hasCredit
        ? movimientos
            .filter((m) => m.tipo === 'abono' && m.metodo === 'transferencia' && isSameLocalDay(m.createdAt))
            .reduce((acc, m) => acc + m.monto, 0)
        : 0);

    const resumen = [
      `🧾 *CIERRE DE CAJA · ${storeName.toUpperCase()}*`,
      `Fecha: ${fecha}`,
      '',
      `• Ventas del día: *${formatCOP(ventasHoy)}* (${todaySales.length} ${vMeta.usesKitchenIngredients ? 'pedidos' : 'tickets'})`,
      `• Efectivo en caja${hasCredit ? ' (ventas + abonos)' : ''}: *${formatCOP(efectivoTotalCaja)}*`,
      `• Nequi / Transferencias: *${formatCOP(transfTotalCaja)}*`,
      ...(hasCredit
        ? [
            `• ${isSepare ? 'Plan Separe hoy' : 'Fiado hoy'}: *${formatCOP(fiadoHoy)}*`,
            `• Abonos (${isSepare ? 'Separe' : 'cartera'}) recibidos hoy: *${formatCOP(abonosHoy)}*`,
            `• ${isSepare ? 'Saldo total Plan Separe' : 'Cartera total acumulada'}: *${formatCOP(totalCartera)}*`,
          ]
        : []),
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

  const activeCoachQuestions = getCoachQuestionsForVertical(rubro);

  function buildCoachQuestion(stepIndex: number, prevFeedback?: string): AiMessage {
    const q = activeCoachQuestions[stepIndex];
    const lines = prevFeedback
      ? [prevFeedback, '', q.question]
      : [
          `Vamos a hacer un diagnóstico rápido de 4 preguntas (toma 30 segundos) para armar el *Plan de Acción de ${storeName}*:`,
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
      const q = activeCoachQuestions[idx];
      if (!q) return;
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
        : ['🏆 ¡Tu operación tiene hábitos de negocio top! Sigue midiendo tu meta diaria y usando promos por WhatsApp para crecer aún más.']),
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
        {
          label: vMeta.usesKitchenIngredients ? '📦 Ver pedido de insumos' : '📦 Ver lista de pedido',
          type: 'preset',
          presetId: 'pedido_proveedor',
          tone: 'secondary',
        },
      ],
    };
  }

  function answerFreeText(raw: string): AiMessage {
    const q = norm(raw);
    if (
      q.includes('fiad') ||
      q.includes('separe') ||
      q.includes('cobr') ||
      q.includes('deud') ||
      q.includes('carter') ||
      q.includes('debe')
    ) {
      return buildCobroFiados();
    }
    if (
      q.includes('pedid') ||
      q.includes('surt') ||
      q.includes('proveed') ||
      q.includes('acab') ||
      q.includes('stock') ||
      q.includes('agot') ||
      q.includes('insum')
    ) {
      return buildPedidoProveedor();
    }
    if (q.includes('promo') || q.includes('ofert') || q.includes('combo') || q.includes('mensaje') || q.includes('estado')) {
      const hintPool =
        rubro === 'comidas_rapidas'
          ? ['hamburguesa', 'burger', 'perro', 'salchipapa', 'pizza', 'alitas', 'papas', 'combo']
          : rubro === 'restaurante'
          ? ['almuerzo', 'bandeja', 'sancocho', 'menu', 'ejecutivo', 'churrasco', 'mojarra', 'pollo']
          : rubro === 'moda'
          ? ['pijama', 'jean', 'blusa', 'camisa', 'vestido', 'chaqueta', 'bata', 'short']
          : ['arroz', 'aceite', 'leche', 'cafe', 'huevos', 'pan', 'gaseosa'];
      const hint = hintPool.find((k) => q.includes(k));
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
          title: vMeta.usesKitchenIngredients ? '🔥 Platos Más Vendidos' : '🔥 Productos Más Vendidos',
          lines: [
            'Todavía no hay historial suficiente de ventas registradas. Apenas hagas tus primeras ventas en caja, aquí te muestro tu ranking real.',
          ],
        };
      }
      const lines = [
        `Estos son los ${vMeta.usesKitchenIngredients ? 'platos' : 'productos'} que más están moviendo caja en *${storeName}*:`,
        ...topVendidos.slice(0, 6).map(
          (p, i) =>
            `${i + 1}. *${p.nombre}* — ${p.ventasTotales} uds vendidas · Precio ${formatCOP(
              p.precioVenta
            )}${vMeta.usesKitchenIngredients ? '' : ` (Stock: ${p.stock})`}`
        ),
        vMeta.usesKitchenIngredients
          ? '💡 *Consejo:* verifica siempre tener insumos suficientes para preparar estos platos estrella en hora pico.'
          : '💡 *Consejo:* nunca dejes que estos artículos bajen de 5 unidades en inventario.',
      ];
      return {
        id: `top-${Date.now()}`,
        role: 'ai',
        title: vMeta.usesKitchenIngredients ? '🔥 Tus Platos Estrella' : '🔥 Tus Productos Estrella',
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
