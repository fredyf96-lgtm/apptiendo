import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

function isoDaysAgo(daysAgo: number, hour: number, minute = 15): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export async function clearAdminDemoStore(uid: string): Promise<void> {
  const collectionsToClear = [
    'movimientos_cartera',
    'ventas',
    'clientes',
    'inventario',
  ] as const;

  try {
    const batch = writeBatch(db);
    let count = 0;

    for (const colName of collectionsToClear) {
      const snap = await getDocs(
        query(collection(db, colName), where('ownerId', '==', uid))
      );
      snap.docs.forEach((d) => {
        if (count < 480) {
          batch.delete(d.ref);
          count++;
        }
      });
    }

    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'demo_reset');
  }
}

export async function seedAdminDemoStore(uid: string): Promise<void> {
  // First clear any previous demo data owned by this admin uid
  await clearAdminDemoStore(uid);

  const now = new Date().toISOString();
  const batch = writeBatch(db);

  // 1. Tienda Demo Profile
  batch.set(doc(db, 'tiendas', uid), {
    ownerId: uid,
    nombreNegocio: 'Tienda La Esquina del Barrio',
    nombrePropietario: 'Don Fabián',
    whatsappTienda: '573132739519',
    ciudad: 'Bogotá · Barrio Modelo',
    metaDiaria: 480000,
    mensajePieRecibo: '¡Gracias vecino por apoyar tu tienda de barrio!',
    updatedAt: now,
  });

  // 2. 12 Authentic Colombian Products (top 9 populate the Top 9 POS grid + 3 low-stock + 2 slow-movers)
  const productsSeed = [
    {
      codigo: 'D-ARROZ1',
      nombre: 'Arroz Blanco Diana 500g',
      marca: 'Diana',
      categoria: 'ABARROTES',
      tamano: '500g',
      precioVenta: 2800,
      precioCosto: 2150,
      stock: 18,
      stockMinimo: 6,
      ventasTotales: 42,
    },
    {
      codigo: 'D-HUEVOS',
      nombre: 'Huevos AAA Cubeta x30',
      marca: 'Santa Reyes',
      categoria: 'DESAYUNO',
      tamano: '30 uds',
      precioVenta: 16500,
      precioCosto: 13200,
      stock: 9,
      stockMinimo: 4,
      ventasTotales: 34,
    },
    {
      codigo: 'D-LECHE',
      nombre: 'Leche Entera Colanta 1L',
      marca: 'Colanta',
      categoria: 'DESAYUNO',
      tamano: '1000ml',
      precioVenta: 4500,
      precioCosto: 3500,
      stock: 14,
      stockMinimo: 6,
      ventasTotales: 31,
    },
    {
      codigo: 'D-ACEITE',
      nombre: 'Aceite Premier Vegetal 1L',
      marca: 'Premier',
      categoria: 'ABARROTES',
      tamano: '1000ml',
      precioVenta: 11800,
      precioCosto: 9100,
      stock: 2, // Low stock alert!
      stockMinimo: 5,
      ventasTotales: 27,
    },
    {
      codigo: 'D-POKER',
      nombre: 'Cerveza Poker Lata 330ml',
      marca: 'Bavaria',
      categoria: 'ABARROTES',
      tamano: '330ml',
      precioVenta: 3300,
      precioCosto: 2450,
      stock: 24,
      stockMinimo: 12,
      ventasTotales: 26,
    },
    {
      codigo: 'D-PAN',
      nombre: 'Pan Tajado Blanco Bimbo',
      marca: 'Bimbo',
      categoria: 'DESAYUNO',
      tamano: '450g',
      precioVenta: 5600,
      precioCosto: 4300,
      stock: 1, // Low stock alert!
      stockMinimo: 4,
      ventasTotales: 23,
    },
    {
      codigo: 'D-COCA',
      nombre: 'Gaseosa Coca-Cola 1.5L',
      marca: 'Coca Cola',
      categoria: 'ABARROTES',
      tamano: '1.5L',
      precioVenta: 6500,
      precioCosto: 4900,
      stock: 11,
      stockMinimo: 6,
      ventasTotales: 21,
    },
    {
      codigo: 'D-CAFE',
      nombre: 'Café Colcafé Clásico 50g',
      marca: 'Colcafe',
      categoria: 'DESAYUNO',
      tamano: '50g',
      precioVenta: 7900,
      precioCosto: 6100,
      stock: 7,
      stockMinimo: 4,
      ventasTotales: 19,
    },
    {
      codigo: 'D-ATUN',
      nombre: 'Atún Van Camps en Aceite',
      marca: 'Van Camps',
      categoria: 'ABARROTES',
      tamano: '160g',
      precioVenta: 7200,
      precioCosto: 5500,
      stock: 2, // Low stock alert!
      stockMinimo: 5,
      ventasTotales: 17,
    },
    {
      codigo: 'D-AZUCAR',
      nombre: 'Azúcar Blanca Riopaila 1kg',
      marca: 'Riopaila',
      categoria: 'DESAYUNO',
      tamano: '1kg',
      precioVenta: 4900,
      precioCosto: 3800,
      stock: 12,
      stockMinimo: 4,
      ventasTotales: 11,
    },
    {
      codigo: 'D-JABON',
      nombre: 'Jabón Líquido Protex Avena 500ml',
      marca: 'Protex',
      categoria: 'ASEO PERSONAL',
      tamano: '500ml',
      precioVenta: 14500,
      precioCosto: 10900,
      stock: 8,
      stockMinimo: 2,
      ventasTotales: 0, // Slow-moving stock insight for Pro!
    },
    {
      codigo: 'D-TOALLAS',
      nombre: 'Toallas de Cocina Rosal x3',
      marca: 'Rosal',
      categoria: 'LINEA HOGAR',
      tamano: '3 rollos',
      precioVenta: 11900,
      precioCosto: 8900,
      stock: 9,
      stockMinimo: 3,
      ventasTotales: 0, // Slow-moving stock insight for Pro!
    },
  ];

  const invRefs = productsSeed.map((p) => {
    const ref = doc(collection(db, 'inventario'));
    batch.set(ref, {
      ownerId: uid,
      ...p,
      updatedAt: now,
    });
    return { id: ref.id, ...p };
  });

  // 3. 5 Realistic Neighborhood Customers (2 overdue +7d, 1 attention 4d, 1 today, 1 paid off today!)
  const clientsData = [
    {
      nombre: 'Doña Marta Rodríguez',
      whatsapp: '573104567890',
      apodoDireccion: 'Casa esquina verde · Calle 14',
      limiteFiado: 100000,
      saldoDeuda: 48500,
      ultimoFiadoAt: isoDaysAgo(9, 10, 20),
      ultimoAbonoAt: isoDaysAgo(14, 17, 0),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Don Carlos Méndez',
      whatsapp: '573158901234',
      apodoDireccion: 'Taller de motos frente al parque',
      limiteFiado: 80000,
      saldoDeuda: 34200,
      ultimoFiadoAt: isoDaysAgo(8, 16, 40),
      ultimoAbonoAt: isoDaysAgo(10, 11, 15),
      ultimoCobroWhatsappAt: isoDaysAgo(2, 9, 30),
    },
    {
      nombre: 'Laura Gómez',
      whatsapp: '573207654321',
      apodoDireccion: 'Edificio Mirador Apto 201',
      limiteFiado: 120000,
      saldoDeuda: 19400,
      ultimoFiadoAt: isoDaysAgo(4, 18, 10),
      ultimoAbonoAt: '',
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Don Jorge Restrepo',
      whatsapp: '573112233445',
      apodoDireccion: 'Segundo piso sobre la droguería',
      limiteFiado: 100000,
      saldoDeuda: 15100,
      ultimoFiadoAt: isoDaysAgo(0, 9, 15),
      ultimoAbonoAt: '',
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Doña Rosa Herrera',
      whatsapp: '573145566778',
      apodoDireccion: 'Peluquería de la cuadra',
      limiteFiado: 90000,
      saldoDeuda: 0,
      ultimoFiadoAt: isoDaysAgo(5, 13, 0),
      ultimoAbonoAt: isoDaysAgo(0, 11, 20),
      ultimoCobroWhatsappAt: '',
    },
  ];

  const clientRefs = clientsData.map((c) => {
    const ref = doc(collection(db, 'clientes'));
    batch.set(ref, {
      ownerId: uid,
      ...c,
      updatedAt: now,
    });
    return { id: ref.id, ...c };
  });

  // Helper to build a sale item
  const mkItem = (idx: number, qty: number) => {
    const p = invRefs[idx];
    return {
      codigo: p.codigo,
      nombre: p.nombre,
      cantidad: qty,
      precioUnitario: p.precioVenta,
      costoUnitario: p.precioCosto,
      subtotal: p.precioVenta * qty,
      inventarioId: p.id,
    };
  };

  // 4. 19 Realistic Sales across the last 7 days (morning, midday, afternoon, evening)
  const salesBlueprint: {
    daysAgo: number;
    hour: number;
    metodo: 'efectivo' | 'transferencia' | 'fiado';
    clientIdx?: number;
    items: ReturnType<typeof mkItem>[];
  }[] = [
    // 6 days ago
    { daysAgo: 6, hour: 8, metodo: 'efectivo', items: [mkItem(1, 2), mkItem(2, 4), mkItem(5, 2)] },
    { daysAgo: 6, hour: 17, metodo: 'transferencia', items: [mkItem(0, 8), mkItem(3, 3), mkItem(4, 6)] },
    // 5 days ago
    { daysAgo: 5, hour: 9, metodo: 'efectivo', items: [mkItem(1, 3), mkItem(7, 2), mkItem(2, 5)] },
    { daysAgo: 5, hour: 16, metodo: 'efectivo', items: [mkItem(0, 6), mkItem(6, 4), mkItem(8, 3)] },
    // 4 days ago
    { daysAgo: 4, hour: 10, metodo: 'transferencia', items: [mkItem(1, 2), mkItem(3, 4), mkItem(0, 5)] },
    { daysAgo: 4, hour: 18, metodo: 'fiado', clientIdx: 2, items: [mkItem(3, 1), mkItem(0, 2), mkItem(2, 1)] },
    // 3 days ago
    { daysAgo: 3, hour: 8, metodo: 'efectivo', items: [mkItem(1, 4), mkItem(5, 3), mkItem(2, 6)] },
    { daysAgo: 3, hour: 19, metodo: 'transferencia', items: [mkItem(4, 10), mkItem(6, 5), mkItem(8, 2)] },
    // 2 days ago
    { daysAgo: 2, hour: 11, metodo: 'efectivo', items: [mkItem(0, 9), mkItem(3, 4), mkItem(7, 3)] },
    { daysAgo: 2, hour: 17, metodo: 'efectivo', items: [mkItem(1, 3), mkItem(6, 4), mkItem(9, 4)] },
    // Yesterday (1 day ago) — total ~$315k so Today is beating yesterday!
    { daysAgo: 1, hour: 8, metodo: 'efectivo', items: [mkItem(1, 3), mkItem(2, 6), mkItem(5, 3)] },
    { daysAgo: 1, hour: 13, metodo: 'transferencia', items: [mkItem(0, 10), mkItem(3, 4), mkItem(8, 4)] },
    { daysAgo: 1, hour: 18, metodo: 'efectivo', items: [mkItem(4, 8), mkItem(6, 5), mkItem(7, 3)] },
    // TODAY (0 days ago) — 6 sales across morning/midday/afternoon (~$398k -> ~83% of daily goal!)
    { daysAgo: 0, hour: 7, metodo: 'efectivo', items: [mkItem(1, 3), mkItem(2, 5), mkItem(5, 3)] },
    { daysAgo: 0, hour: 9, metodo: 'fiado', clientIdx: 3, items: [mkItem(7, 1), mkItem(8, 1)] },
    { daysAgo: 0, hour: 10, metodo: 'transferencia', items: [mkItem(0, 8), mkItem(3, 3), mkItem(9, 4)] },
    { daysAgo: 0, hour: 13, metodo: 'efectivo', items: [mkItem(1, 2), mkItem(6, 5), mkItem(8, 3)] },
    { daysAgo: 0, hour: 15, metodo: 'transferencia', items: [mkItem(4, 9), mkItem(6, 4), mkItem(0, 6)] },
    { daysAgo: 0, hour: 17, metodo: 'efectivo', items: [mkItem(2, 6), mkItem(7, 3), mkItem(5, 2)] },
  ];

  const fiadoSaleIdByClient = new Map<number, string>();

  for (const s of salesBlueprint) {
    const ventaRef = doc(collection(db, 'ventas'));
    const total = s.items.reduce((acc, it) => acc + it.subtotal, 0);
    const utilidad = s.items.reduce(
      (acc, it) => acc + Math.max(0, (it.precioUnitario - it.costoUnitario) * it.cantidad),
      0
    );
    const client = typeof s.clientIdx === 'number' ? clientRefs[s.clientIdx] : null;
    if (s.metodo === 'fiado' && typeof s.clientIdx === 'number') {
      fiadoSaleIdByClient.set(s.clientIdx, ventaRef.id);
    }

    batch.set(ventaRef, {
      ownerId: uid,
      items: s.items,
      total,
      utilidadEstimada: utilidad,
      metodoPago: s.metodo,
      clienteId: client ? client.id : '',
      clienteNombre: client ? client.nombre : 'Cliente mostrador',
      clienteWhatsapp: client ? client.whatsapp : '',
      whatsappEnviado: Boolean(client),
      nota: '',
      createdAt: isoDaysAgo(s.daysAgo, s.hour, 20),
    });
  }

  // 5. Realistic Cartera Ledger Movements (fiados + abonos)
  const movsSeed: {
    clientIdx: number;
    tipo: 'fiado' | 'abono';
    monto: number;
    saldoResultante: number;
    metodo: 'fiado' | 'efectivo' | 'transferencia';
    detalle: string;
    daysAgo: number;
    hour: number;
    ventaId?: string;
  }[] = [
    {
      clientIdx: 0,
      tipo: 'fiado',
      monto: 48500,
      saldoResultante: 48500,
      metodo: 'fiado',
      detalle: '2x Huevos AAA, 3x Arroz Diana, 1x Aceite Premier',
      daysAgo: 9,
      hour: 10,
    },
    {
      clientIdx: 1,
      tipo: 'fiado',
      monto: 44200,
      saldoResultante: 44200,
      metodo: 'fiado',
      detalle: '6x Cerveza Poker, 2x Gaseosa Coca-Cola 1.5L, 1x Atún',
      daysAgo: 11,
      hour: 18,
    },
    {
      clientIdx: 1,
      tipo: 'abono',
      monto: 10000,
      saldoResultante: 34200,
      metodo: 'efectivo',
      detalle: 'Abono recibido (efectivo)',
      daysAgo: 10,
      hour: 11,
    },
    {
      clientIdx: 2,
      tipo: 'fiado',
      monto: 19400,
      saldoResultante: 19400,
      metodo: 'fiado',
      detalle: '1x Aceite Premier, 2x Arroz Diana, 1x Leche Colanta',
      daysAgo: 4,
      hour: 18,
      ventaId: fiadoSaleIdByClient.get(2) || '',
    },
    {
      clientIdx: 3,
      tipo: 'fiado',
      monto: 15100,
      saldoResultante: 15100,
      metodo: 'fiado',
      detalle: '1x Café Colcafé 50g, 1x Atún Van Camps',
      daysAgo: 0,
      hour: 9,
      ventaId: fiadoSaleIdByClient.get(3) || '',
    },
    {
      clientIdx: 4,
      tipo: 'fiado',
      monto: 25000,
      saldoResultante: 25000,
      metodo: 'fiado',
      detalle: 'Mercado semanal de desayuno y aseo',
      daysAgo: 5,
      hour: 13,
    },
    {
      clientIdx: 4,
      tipo: 'abono',
      monto: 25000,
      saldoResultante: 0,
      metodo: 'transferencia',
      detalle: 'Abono total por Nequi — ¡Cuenta al día!',
      daysAgo: 0,
      hour: 11,
    },
  ];

  for (const m of movsSeed) {
    const c = clientRefs[m.clientIdx];
    const movRef = doc(collection(db, 'movimientos_cartera'));
    batch.set(movRef, {
      ownerId: uid,
      clienteId: c.id,
      clienteNombre: c.nombre,
      clienteWhatsapp: c.whatsapp,
      tipo: m.tipo,
      monto: m.monto,
      saldoResultante: m.saldoResultante,
      metodo: m.metodo,
      detalle: m.detalle,
      ventaId: m.ventaId || '',
      createdAt: isoDaysAgo(m.daysAgo, m.hour, 25),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'demo_seed');
  }
}
