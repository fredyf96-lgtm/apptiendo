import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  provisionStoreAuthAccount,
} from '../firebase';
import type {
  BusinessVertical,
  CartItem,
  CierreCaja,
  Cliente,
  InventoryItemType,
  MetodoPago,
  MovimientoCartera,
  OperadorRol,
  PerfilAcceso,
  PlanTier,
  ProductoInventario,
  TiendaConfig,
  Venta,
  VentaItem,
} from '../types';
import { normalizeWhatsappCO } from '../utils/format';
import { hashOwnerPin, isSha256Hex } from '../utils/pinHash';

export async function saveTiendaConfig(
  uid: string,
  config: Omit<TiendaConfig, 'ownerId' | 'updatedAt'>
): Promise<void> {
  const path = `tiendas/${uid}`;
  let safePinHash = '';
  const rawPin = (config.pinDueno || '').trim();
  if (isSha256Hex(rawPin)) {
    safePinHash = rawPin;
  } else if (rawPin) {
    safePinHash = await hashOwnerPin(uid, rawPin);
  }
  const safeCajeros = (config.cajeros || [])
    .filter((c) => c && c.nombre && c.nombre.trim().length > 0)
    .slice(0, 15)
    .map((c, idx) => ({
      id: (c.id || `caj-${idx + 1}`).trim().slice(0, 60),
      nombre: c.nombre.trim().slice(0, 60),
      activo: Boolean(c.activo),
    }));

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'tiendas', uid),
    {
      ownerId: uid,
      ...(config.rubro ? { rubro: config.rubro } : {}),
      nombreNegocio: config.nombreNegocio.trim().slice(0, 100) || 'Mi Tienda',
      nombrePropietario: config.nombrePropietario.trim().slice(0, 100),
      whatsappTienda: normalizeWhatsappCO(config.whatsappTienda).slice(0, 20),
      whatsappDueno: normalizeWhatsappCO(config.whatsappDueno || config.whatsappTienda).slice(0, 20),
      pinDueno: '',
      cajeros: safeCajeros,
      ciudad: config.ciudad.trim().slice(0, 80),
      metaDiaria: Math.max(0, Math.round(Number(config.metaDiaria) || 0)),
      mensajePieRecibo: config.mensajePieRecibo.trim().slice(0, 200),
      updatedAt: now,
    },
    { merge: true }
  );
  batch.set(doc(db, 'tiendas_seguridad', uid), {
    ownerId: uid,
    pinDueno: safePinHash,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface InventoryItemInput {
  id?: string;
  codigo: string;
  nombre: string;
  marca: string;
  proveedor?: string;
  tipoItem?: InventoryItemType;
  talla?: string;
  color?: string;
  categoria: string;
  tamano: string;
  precioVenta: number;
  precioCosto: number;
  stock: number;
  stockMinimo: number;
  ventasTotales?: number;
}

export async function saveInventoryItem(
  uid: string,
  item: InventoryItemInput
): Promise<string> {
  const now = new Date().toISOString();
  const basePayload = {
    ownerId: uid,
    codigo: (item.codigo || `M-${Date.now().toString().slice(-6)}`).trim().slice(0, 40),
    nombre: item.nombre.trim().slice(0, 160),
    marca: (item.marca ?? '').trim().slice(0, 80),
    proveedor: (item.proveedor || '').trim().slice(0, 80),
    ...(item.tipoItem ? { tipoItem: item.tipoItem } : {}),
    ...(item.talla !== undefined ? { talla: item.talla.trim().slice(0, 24) } : {}),
    ...(item.color !== undefined ? { color: item.color.trim().slice(0, 32) } : {}),
    categoria: (item.categoria || 'ABARROTES').trim().slice(0, 60),
    tamano: (item.tamano || '').trim().slice(0, 60),
    precioVenta: Math.max(0, Math.round(Number(item.precioVenta) || 0)),
    precioCosto: Math.max(0, Math.round(Number(item.precioCosto) || 0)),
    stock: Math.max(0, Math.round(Number(item.stock) || 0)),
    stockMinimo: Math.max(0, Math.round(Number(item.stockMinimo) || 3)),
    updatedAt: now,
  };

  try {
    if (item.id) {
      const updatePayload =
        typeof item.ventasTotales === 'number'
          ? { ...basePayload, ventasTotales: Math.max(0, Math.round(item.ventasTotales)) }
          : basePayload;
      await updateDoc(doc(db, 'inventario', item.id), updatePayload);
      return item.id;
    }
    const ref = await addDoc(collection(db, 'inventario'), {
      ...basePayload,
      ventasTotales: Math.max(0, Math.round(Number(item.ventasTotales) || 0)),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(
      err,
      item.id ? OperationType.UPDATE : OperationType.CREATE,
      item.id ? `inventario/${item.id}` : 'inventario'
    );
  }
}

export async function saveInventoryBatch(
  uid: string,
  items: InventoryItemInput[]
): Promise<void> {
  if (items.length === 0) return;
  const now = new Date().toISOString();
  // Chunk into 4-doc batches so Firestore security-rule get()/exists() lookups never exceed the 20/batch cap
  const CHUNK_SIZE = 4;
  const chunks: InventoryItemInput[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    chunks.push(items.slice(i, i + CHUNK_SIZE));
  }

  try {
    const WAVE_SIZE = 4;
    for (let w = 0; w < chunks.length; w += WAVE_SIZE) {
      const wave = chunks.slice(w, w + WAVE_SIZE);
      await Promise.all(
        wave.map((chunk, cIdx) => {
          const batch = writeBatch(db);
          chunk.forEach((item, idx) => {
            const globalIdx = (w + cIdx) * CHUNK_SIZE + idx;
            const ref = item.id
              ? doc(db, 'inventario', item.id)
              : doc(collection(db, 'inventario'));
            const payload = {
              ownerId: uid,
              codigo: (item.codigo || `M-${Date.now().toString().slice(-5)}${globalIdx}`)
                .trim()
                .slice(0, 40),
              nombre: item.nombre.trim().slice(0, 160),
              marca: (item.marca ?? '').trim().slice(0, 80),
              proveedor: (item.proveedor || '').trim().slice(0, 80),
              ...(item.tipoItem ? { tipoItem: item.tipoItem } : {}),
              ...(item.talla !== undefined ? { talla: item.talla.trim().slice(0, 24) } : {}),
              ...(item.color !== undefined ? { color: item.color.trim().slice(0, 32) } : {}),
              categoria: (item.categoria || 'PIJAMAS TÉRMICAS').trim().slice(0, 60),
              tamano: (item.tamano || '').trim().slice(0, 60),
              precioVenta: Math.max(0, Math.round(Number(item.precioVenta) || 0)),
              precioCosto: Math.max(0, Math.round(Number(item.precioCosto) || 0)),
              stock: Math.max(0, Math.round(Number(item.stock) || 0)),
              stockMinimo: Math.max(0, Math.round(Number(item.stockMinimo) || 2)),
              ventasTotales: Math.max(0, Math.round(Number(item.ventasTotales) || 0)),
              updatedAt: now,
            };
            if (item.id) {
              batch.update(ref, payload);
            } else {
              batch.set(ref, payload);
            }
          });
          return batch.commit();
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'inventario');
  }
}

export async function adjustInventoryStock(
  item: ProductoInventario,
  delta: number
): Promise<void> {
  const path = `inventario/${item.id}`;
  const nextStock = Math.max(0, Math.round(item.stock + delta));
  try {
    await updateDoc(doc(db, 'inventario', item.id), {
      stock: nextStock,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteInventoryItem(itemId: string): Promise<void> {
  const path = `inventario/${itemId}`;
  try {
    await deleteDoc(doc(db, 'inventario', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCliente(
  uid: string,
  data: {
    id?: string;
    nombre: string;
    whatsapp: string;
    apodoDireccion?: string;
    limiteFiado?: number;
    saldoDeuda?: number;
  }
): Promise<string> {
  const now = new Date().toISOString();
  const cleanPhone = normalizeWhatsappCO(data.whatsapp);
  try {
    if (data.id) {
      await updateDoc(doc(db, 'clientes', data.id), {
        nombre: data.nombre.trim().slice(0, 100),
        whatsapp: cleanPhone.slice(0, 20),
        apodoDireccion: (data.apodoDireccion || '').trim().slice(0, 140),
        limiteFiado: Math.max(0, Math.round(Number(data.limiteFiado) || 0)),
        updatedAt: now,
      });
      return data.id;
    }

    const ref = await addDoc(collection(db, 'clientes'), {
      ownerId: uid,
      nombre: data.nombre.trim().slice(0, 100),
      whatsapp: cleanPhone.slice(0, 20),
      apodoDireccion: (data.apodoDireccion || '').trim().slice(0, 140),
      limiteFiado: Math.max(0, Math.round(Number(data.limiteFiado) || 150000)),
      saldoDeuda: Math.max(0, Math.round(Number(data.saldoDeuda) || 0)),
      ultimoFiadoAt: '',
      ultimoAbonoAt: '',
      ultimoCobroWhatsappAt: '',
      aceptaPromos: true,
      updatedAt: now,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(
      err,
      data.id ? OperationType.UPDATE : OperationType.CREATE,
      data.id ? `clientes/${data.id}` : 'clientes'
    );
  }
}

export interface RegisterSaleResult {
  ventaId: string;
  clienteId: string;
  saldoFiadoActual?: number;
  createdAt: string;
  ventaItems: VentaItem[];
  total: number;
}

export interface RegisterSepareInput {
  productoResumen?: string;
  abonoInicial: number;
  metodoAbono: 'efectivo' | 'transferencia';
  fechaCompromiso: string;
}

export async function registerSale(params: {
  uid: string;
  cart: CartItem[];
  inventoryById: Map<string, ProductoInventario>;
  inventoryByCodigo: Map<string, ProductoInventario>;
  metodoPago: MetodoPago;
  existingCustomer: Cliente | null;
  whatsappInput: string;
  customerNameInput: string;
  whatsappEnviado: boolean;
  nota?: string;
  separeInfo?: RegisterSepareInput;
  operadorNombre?: string;
  operadorRol?: OperadorRol;
}): Promise<RegisterSaleResult> {
  const {
    uid,
    cart,
    inventoryById,
    inventoryByCodigo,
    metodoPago,
    existingCustomer,
    whatsappInput,
    customerNameInput,
    whatsappEnviado,
    nota = '',
    separeInfo,
    operadorNombre = 'Dueño',
    operadorRol = 'dueno',
  } = params;

  const now = new Date().toISOString();
  const cleanPhone = normalizeWhatsappCO(whatsappInput);
  const resolvedCustomerName =
    existingCustomer?.nombre ||
    customerNameInput.trim().slice(0, 100) ||
    (cleanPhone ? `Cliente ${cleanPhone.slice(-4)}` : 'Cliente mostrador');

  const coreBatch = writeBatch(db);
  const ventaRef = doc(collection(db, 'ventas'));

  let total = 0;
  let utilidadEstimada = 0;
  const ventaItems: VentaItem[] = [];
  const inventoryOps: Array<
    | { kind: 'update'; id: string; payload: Record<string, unknown> }
    | { kind: 'create'; ref: ReturnType<typeof doc>; payload: Record<string, unknown> }
  > = [];

  for (const item of cart) {
    const qty = Math.max(1, Math.round(item.cantidad));
    const unitPrice = Math.max(0, Math.round(item.precioUnitario));
    const unitCost =
      item.costoUnitario > 0
        ? Math.round(item.costoUnitario)
        : Math.round(unitPrice * 0.78);
    const subtotal = unitPrice * qty;
    total += subtotal;
    utilidadEstimada += Math.max(0, (unitPrice - unitCost) * qty);

    const existingInv =
      (item.inventarioId ? inventoryById.get(item.inventarioId) : undefined) ||
      inventoryByCodigo.get(item.codigo);

    let invId = existingInv?.id;

    if (existingInv) {
      inventoryOps.push({
        kind: 'update',
        id: existingInv.id,
        payload: {
          stock: Math.max(0, existingInv.stock - qty),
          precioVenta: unitPrice,
          ventasTotales: (existingInv.ventasTotales || 0) + qty,
          updatedAt: now,
        },
      });
    } else {
      const newInvRef = doc(collection(db, 'inventario'));
      invId = newInvRef.id;
      inventoryOps.push({
        kind: 'create',
        ref: newInvRef,
        payload: {
          ownerId: uid,
          codigo: item.codigo.slice(0, 40),
          nombre: item.nombre.slice(0, 160),
          marca: (item.marca ?? '').trim().slice(0, 80),
          proveedor: (item.proveedor || '').trim().slice(0, 80),
          ...(item.talla ? { talla: item.talla.slice(0, 24) } : {}),
          ...(item.color ? { color: item.color.slice(0, 32) } : {}),
          categoria: (item.categoria || 'ABARROTES').slice(0, 60),
          tamano: (item.tamano || '').slice(0, 60),
          precioVenta: unitPrice,
          precioCosto: unitCost,
          stock: 0,
          stockMinimo: 3,
          ventasTotales: qty,
          updatedAt: now,
        },
      });
    }

    const resolvedMarca = (existingInv?.marca || item.marca || '').trim().slice(0, 80);
    const resolvedProveedor = (existingInv?.proveedor || item.proveedor || '').trim().slice(0, 80);
    const resolvedTalla = (existingInv?.talla || item.talla || '').trim().slice(0, 24);

    ventaItems.push({
      codigo: item.codigo.slice(0, 40),
      nombre: item.nombre.slice(0, 160),
      ...(resolvedMarca ? { marca: resolvedMarca } : {}),
      ...(resolvedProveedor ? { proveedor: resolvedProveedor } : {}),
      ...(resolvedTalla ? { talla: resolvedTalla } : {}),
      cantidad: qty,
      precioUnitario: unitPrice,
      costoUnitario: unitCost,
      subtotal,
      inventarioId: invId,
    });
  }

  let resolvedClienteId = existingCustomer?.id || '';
  let saldoFiadoActual: number | undefined;
  const isStructuredSepare = Boolean(metodoPago === 'fiado' && separeInfo);
  const abonoInicial = isStructuredSepare
    ? Math.min(total, Math.max(0, Math.round(separeInfo!.abonoInicial || 0)))
    : 0;
  const netDebtAdded = metodoPago === 'fiado' ? Math.max(0, total - abonoInicial) : 0;
  const separeProdLabel = isStructuredSepare
    ? (
        separeInfo?.productoResumen?.trim() ||
        ventaItems.map((i) => `${i.cantidad}x ${i.nombre}`).join(', ')
      ).slice(0, 200)
    : '';
  const separeFecha = isStructuredSepare
    ? (separeInfo?.fechaCompromiso || '').trim().slice(0, 40)
    : '';

  if (metodoPago === 'fiado' || cleanPhone.length >= 7) {
    if (existingCustomer) {
      resolvedClienteId = existingCustomer.id;
      const nextSaldo =
        metodoPago === 'fiado'
          ? existingCustomer.saldoDeuda + netDebtAdded
          : existingCustomer.saldoDeuda;
      if (metodoPago === 'fiado') {
        saldoFiadoActual = nextSaldo;
        coreBatch.update(doc(db, 'clientes', existingCustomer.id), {
          saldoDeuda: nextSaldo,
          ultimoFiadoAt: now,
          ...(abonoInicial > 0 ? { ultimoAbonoAt: now } : {}),
          ...(isStructuredSepare
            ? {
                separeProducto: separeProdLabel,
                separeTotal: total,
                separeAbonado: abonoInicial,
                separeFechaCompromiso: separeFecha,
              }
            : {}),
          updatedAt: now,
        });
      }
    } else if (cleanPhone.length >= 7) {
      const newClienteRef = doc(collection(db, 'clientes'));
      resolvedClienteId = newClienteRef.id;
      const initialDebt = metodoPago === 'fiado' ? netDebtAdded : 0;
      if (metodoPago === 'fiado') {
        saldoFiadoActual = initialDebt;
      }
      coreBatch.set(newClienteRef, {
        ownerId: uid,
        nombre: resolvedCustomerName,
        whatsapp: cleanPhone.slice(0, 20),
        apodoDireccion: '',
        limiteFiado: isStructuredSepare ? Math.max(300000, total) : 150000,
        saldoDeuda: initialDebt,
        ultimoFiadoAt: metodoPago === 'fiado' ? now : '',
        ultimoAbonoAt: abonoInicial > 0 ? now : '',
        ultimoCobroWhatsappAt: '',
        aceptaPromos: true,
        ...(isStructuredSepare
          ? {
              separeProducto: separeProdLabel,
              separeTotal: total,
              separeAbonado: abonoInicial,
              separeFechaCompromiso: separeFecha,
            }
          : {}),
        updatedAt: now,
      });
    }
  }

  const safeOpName = (operadorNombre || 'Dueño').trim().slice(0, 80);

  coreBatch.set(ventaRef, {
    ownerId: uid,
    items: ventaItems,
    total,
    utilidadEstimada,
    metodoPago,
    clienteId: resolvedClienteId,
    clienteNombre: resolvedCustomerName,
    clienteWhatsapp: cleanPhone.slice(0, 20),
    whatsappEnviado,
    nota: nota.trim().slice(0, 200),
    operadorNombre: safeOpName,
    operadorRol,
    createdAt: now,
  });

  if (metodoPago === 'fiado' && resolvedClienteId) {
    const prevDebt = existingCustomer?.saldoDeuda || 0;
    const movFiadoRef = doc(collection(db, 'movimientos_cartera'));
    const detalleBase = ventaItems.map((i) => `${i.cantidad}x ${i.nombre}`).join(', ');
    const detalle = isStructuredSepare
      ? `Plan Separe: ${separeProdLabel}${separeFecha ? ` · Compromiso: ${separeFecha}` : ''}`.slice(0, 300)
      : detalleBase.slice(0, 300);

    coreBatch.set(movFiadoRef, {
      ownerId: uid,
      clienteId: resolvedClienteId,
      clienteNombre: resolvedCustomerName,
      clienteWhatsapp: cleanPhone.slice(0, 20),
      tipo: 'fiado',
      monto: Math.max(1, total),
      saldoResultante: prevDebt + total,
      metodo: 'fiado',
      detalle,
      ventaId: ventaRef.id,
      operadorNombre: safeOpName,
      operadorRol,
      createdAt: now,
    });
  }

  try {
    // 1. Commit core sale + customer + credit ledger atomically (always well under 20 rule lookups)
    await coreBatch.commit();

    // 2. Record initial Plan Separe deposit separately so security-rule lookups never hit batch cap
    if (metodoPago === 'fiado' && resolvedClienteId && abonoInicial > 0) {
      await addDoc(collection(db, 'movimientos_cartera'), {
        ownerId: uid,
        clienteId: resolvedClienteId,
        clienteNombre: resolvedCustomerName,
        clienteWhatsapp: cleanPhone.slice(0, 20),
        tipo: 'abono',
        monto: abonoInicial,
        saldoResultante: saldoFiadoActual ?? netDebtAdded,
        metodo: separeInfo?.metodoAbono || 'efectivo',
        detalle: `Abono inicial Plan Separe (${
          separeInfo?.metodoAbono === 'transferencia' ? 'Nequi / Transf.' : 'Efectivo'
        })`,
        ventaId: ventaRef.id,
        operadorNombre: safeOpName,
        operadorRol,
        createdAt: new Date(Date.now() + 500).toISOString(),
      });
    }

    // 3. Apply inventory stock decrements/creates in safe chunks of 4 items
    const INV_CHUNK = 4;
    for (let i = 0; i < inventoryOps.length; i += INV_CHUNK) {
      const invBatch = writeBatch(db);
      const slice = inventoryOps.slice(i, i + INV_CHUNK);
      for (const op of slice) {
        if (op.kind === 'update') {
          invBatch.update(doc(db, 'inventario', op.id), op.payload);
        } else {
          invBatch.set(op.ref, op.payload);
        }
      }
      await invBatch.commit();
    }

    return {
      ventaId: ventaRef.id,
      clienteId: resolvedClienteId,
      saldoFiadoActual,
      createdAt: now,
      ventaItems,
      total,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'ventas');
  }
}

export async function registerAbono(params: {
  uid: string;
  cliente: Cliente;
  monto: number;
  metodo: 'efectivo' | 'transferencia';
  nota?: string;
  operadorNombre?: string;
  operadorRol?: OperadorRol;
}): Promise<{ saldoRestante: number; createdAt: string }> {
  const {
    uid,
    cliente,
    monto,
    metodo,
    nota,
    operadorNombre = 'Dueño',
    operadorRol = 'dueno',
  } = params;
  const safeMonto = Math.max(1, Math.round(monto));
  const saldoRestante = Math.max(0, cliente.saldoDeuda - safeMonto);
  const now = new Date().toISOString();
  const nextSepareAbonado =
    typeof cliente.separeTotal === 'number' && cliente.separeTotal > 0
      ? Math.min(cliente.separeTotal, (cliente.separeAbonado || 0) + safeMonto)
      : undefined;

  const batch = writeBatch(db);
  batch.update(doc(db, 'clientes', cliente.id), {
    saldoDeuda: saldoRestante,
    ultimoAbonoAt: now,
    ...(typeof nextSepareAbonado === 'number'
      ? { separeAbonado: nextSepareAbonado }
      : {}),
    updatedAt: now,
  });

  const movRef = doc(collection(db, 'movimientos_cartera'));
  batch.set(movRef, {
    ownerId: uid,
    clienteId: cliente.id,
    clienteNombre: cliente.nombre.slice(0, 100),
    clienteWhatsapp: cliente.whatsapp.slice(0, 20),
    tipo: 'abono',
    monto: safeMonto,
    saldoResultante: saldoRestante,
    metodo,
    detalle: (
      nota?.trim() ||
      `${cliente.separeProducto ? 'Abono Plan Separe' : 'Abono recibido'} (${
        metodo === 'efectivo' ? 'efectivo' : 'transferencia'
      })`
    ).slice(0, 300),
    ventaId: '',
    operadorNombre: (operadorNombre || 'Dueño').trim().slice(0, 80),
    operadorRol,
    createdAt: now,
  });

  try {
    await batch.commit();
    return { saldoRestante, createdAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clientes/${cliente.id}`);
  }
}

export async function registerManualFiado(params: {
  uid: string;
  cliente: Cliente;
  monto: number;
  detalle: string;
  separeInfo?: RegisterSepareInput;
  operadorNombre?: string;
  operadorRol?: OperadorRol;
}): Promise<{ saldoResultante: number; createdAt: string }> {
  const {
    uid,
    cliente,
    monto,
    detalle,
    separeInfo,
    operadorNombre = 'Dueño',
    operadorRol = 'dueno',
  } = params;
  const safeMonto = Math.max(1, Math.round(monto));
  const abonoInicial = separeInfo
    ? Math.min(safeMonto, Math.max(0, Math.round(separeInfo.abonoInicial || 0)))
    : 0;
  const netAdded = Math.max(0, safeMonto - abonoInicial);
  const saldoResultante = cliente.saldoDeuda + netAdded;
  const now = new Date().toISOString();
  const safeOpName = (operadorNombre || 'Dueño').trim().slice(0, 80);

  const batch = writeBatch(db);
  batch.update(doc(db, 'clientes', cliente.id), {
    saldoDeuda: saldoResultante,
    ultimoFiadoAt: now,
    ...(abonoInicial > 0 ? { ultimoAbonoAt: now } : {}),
    ...(separeInfo
      ? {
          separeProducto: (separeInfo.productoResumen || detalle).trim().slice(0, 200),
          separeTotal: safeMonto,
          separeAbonado: abonoInicial,
          separeFechaCompromiso: (separeInfo.fechaCompromiso || '').trim().slice(0, 40),
        }
      : {}),
    updatedAt: now,
  });

  const movRef = doc(collection(db, 'movimientos_cartera'));
  batch.set(movRef, {
    ownerId: uid,
    clienteId: cliente.id,
    clienteNombre: cliente.nombre.slice(0, 100),
    clienteWhatsapp: cliente.whatsapp.slice(0, 20),
    tipo: 'fiado',
    monto: safeMonto,
    saldoResultante: cliente.saldoDeuda + safeMonto,
    metodo: 'fiado',
    detalle: (
      separeInfo
        ? `Plan Separe: ${(separeInfo.productoResumen || detalle).trim()}${
            separeInfo.fechaCompromiso ? ` · Compromiso: ${separeInfo.fechaCompromiso}` : ''
          }`
        : detalle.trim() || 'Fiado registrado'
    ).slice(0, 300),
    ventaId: '',
    operadorNombre: safeOpName,
    operadorRol,
    createdAt: now,
  });

  if (abonoInicial > 0 && separeInfo) {
    const movAbonoRef = doc(collection(db, 'movimientos_cartera'));
    batch.set(movAbonoRef, {
      ownerId: uid,
      clienteId: cliente.id,
      clienteNombre: cliente.nombre.slice(0, 100),
      clienteWhatsapp: cliente.whatsapp.slice(0, 20),
      tipo: 'abono',
      monto: abonoInicial,
      saldoResultante,
      metodo: separeInfo.metodoAbono || 'efectivo',
      detalle: `Abono inicial Plan Separe (${
        separeInfo.metodoAbono === 'transferencia' ? 'Nequi / Transf.' : 'Efectivo'
      })`,
      ventaId: '',
      operadorNombre: safeOpName,
      operadorRol,
      createdAt: new Date(Date.now() + 500).toISOString(),
    });
  }

  try {
    await batch.commit();
    return { saldoResultante, createdAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clientes/${cliente.id}`);
  }
}

export async function registerCierreCaja(
  uid: string,
  cierre: Omit<CierreCaja, 'id' | 'ownerId'>
): Promise<{ id: string; createdAt: string }> {
  const now = cierre.createdAt || new Date().toISOString();
  try {
    const safeOpRole = cierre.operadorRol === 'cajero' ? 'cajero' : 'dueno';
    const safeOpName =
      (cierre.operadorNombre || '').trim().slice(0, 80) ||
      (safeOpRole === 'cajero' ? 'Cajero' : 'Dueño');
    const ref = await addDoc(collection(db, 'cierres_caja'), {
      ownerId: uid,
      operadorNombre: safeOpName,
      operadorRol: safeOpRole,
      numVentas: Math.max(0, Math.round(cierre.numVentas || 0)),
      totalVentas: Math.max(0, Math.round(cierre.totalVentas || 0)),
      ventasEfectivo: Math.max(0, Math.round(cierre.ventasEfectivo || 0)),
      ventasTransferencia: Math.max(0, Math.round(cierre.ventasTransferencia || 0)),
      ventasFiado: Math.max(0, Math.round(cierre.ventasFiado || 0)),
      abonosEfectivo: Math.max(0, Math.round(cierre.abonosEfectivo || 0)),
      abonosTransferencia: Math.max(0, Math.round(cierre.abonosTransferencia || 0)),
      efectivoEsperado: Math.max(0, Math.round(cierre.efectivoEsperado || 0)),
      efectivoContado: Math.max(0, Math.round(cierre.efectivoContado || 0)),
      diferenciaCaja: Math.round(cierre.diferenciaCaja || 0),
      carteraTotal: Math.max(0, Math.round(cierre.carteraTotal || 0)),
      observacion: (cierre.observacion || '').trim().slice(0, 300),
      enviadoDuenoWhatsapp: Boolean(cierre.enviadoDuenoWhatsapp),
      createdAt: now,
    });
    return { id: ref.id, createdAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'cierres_caja');
  }
}

export async function markWhatsappReminderSent(clienteId: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'clientes', clienteId), {
      ultimoCobroWhatsappAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clientes/${clienteId}`);
  }
}

export async function toggleClientePromos(
  clienteId: string,
  aceptaPromos: boolean
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'clientes', clienteId), {
      aceptaPromos,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clientes/${clienteId}`);
  }
}

export async function savePerfilAcceso(
  adminUid: string,
  data: {
    storeUid?: string;
    rol?: OperadorRol;
    tiendaOwnerId?: string;
    rubro?: BusinessVertical;
    usuario: string;
    password?: string;
    nombreTienda: string;
    nombrePropietario: string;
    whatsapp: string;
    ciudad: string;
    plan: PlanTier;
    activo: boolean;
    esPrueba?: boolean;
    pruebaHasta?: string;
    pruebaExpiraMs?: number;
    notasAdmin: string;
    isEdit?: boolean;
    linkedCashierIds?: string[];
  }
): Promise<{ storeUid: string; usuario: string }> {
  const now = new Date().toISOString();
  const rol: OperadorRol = data.rol === 'cajero' ? 'cajero' : 'dueno';
  const rubro: BusinessVertical = data.rubro || 'tienda';
  const esPrueba = rol === 'dueno' ? Boolean(data.esPrueba) : false;
  const pruebaHasta = esPrueba ? (data.pruebaHasta || '').trim().slice(0, 40) : '';
  const pruebaExpiraMs =
    esPrueba && typeof data.pruebaExpiraMs === 'number' && data.pruebaExpiraMs > 0
      ? Math.round(data.pruebaExpiraMs)
      : 0;

  let targetUid = data.storeUid || '';
  let resolvedUsuario = data.usuario.trim().toLowerCase();
  let resolvedAuthEmail = '';

  if (!data.isEdit) {
    if (rol === 'cajero' && !data.tiendaOwnerId) {
      throw new Error('Debes seleccionar la tienda a la que pertenece este cajero.');
    }
    const provisioned = await provisionStoreAuthAccount(
      data.usuario,
      data.password || ''
    );
    targetUid = provisioned.uid;
    resolvedUsuario = provisioned.usuario;
    resolvedAuthEmail = provisioned.authEmail;
  }

  const path = `perfiles_acceso/${targetUid}`;
  const batch = writeBatch(db);
  const profileRef = doc(db, 'perfiles_acceso', targetUid);
  const noteRef = doc(db, 'admin_notas_perfiles', targetUid);

  const safeTienda = data.nombreTienda.trim().slice(0, 100);
  const safeCiudad = data.ciudad.trim().slice(0, 80);

  if (data.isEdit) {
    batch.update(profileRef, {
      rubro,
      nombreTienda: safeTienda,
      nombrePropietario: data.nombrePropietario.trim().slice(0, 100),
      whatsapp: normalizeWhatsappCO(data.whatsapp).slice(0, 20),
      ciudad: safeCiudad,
      plan: data.plan,
      activo: Boolean(data.activo),
      esPrueba,
      pruebaHasta,
      pruebaExpiraMs,
      updatedAt: now,
    });

    // Keep linked cashiers synced when an owner's store name, city, vertical, or plan is updated
    if (rol === 'dueno' && data.linkedCashierIds && data.linkedCashierIds.length > 0) {
      for (const cUid of data.linkedCashierIds) {
        batch.update(doc(db, 'perfiles_acceso', cUid), {
          rubro,
          nombreTienda: safeTienda,
          ciudad: safeCiudad,
          plan: data.plan,
          updatedAt: now,
        });
      }
    }
  } else {
    const resolvedOwnerId =
      rol === 'cajero' ? (data.tiendaOwnerId || '').trim().slice(0, 128) : targetUid.slice(0, 128);
    batch.set(profileRef, {
      uid: targetUid.slice(0, 128),
      usuario: resolvedUsuario.slice(0, 100),
      authEmail: resolvedAuthEmail.slice(0, 320),
      rol,
      tiendaOwnerId: resolvedOwnerId,
      rubro,
      nombreTienda: safeTienda,
      nombrePropietario: data.nombrePropietario.trim().slice(0, 100),
      whatsapp: normalizeWhatsappCO(data.whatsapp).slice(0, 20),
      ciudad: safeCiudad,
      plan: data.plan,
      activo: Boolean(data.activo),
      esPrueba,
      pruebaHasta,
      pruebaExpiraMs,
      creadoPor: adminUid,
      createdAt: now,
      updatedAt: now,
    });
  }

  batch.set(noteRef, {
    uid: targetUid.slice(0, 128),
    notasAdmin: data.notasAdmin.trim().slice(0, 250),
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { storeUid: targetUid, usuario: resolvedUsuario };
  } catch (err) {
    handleFirestoreError(
      err,
      data.isEdit ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function updatePerfilPrueba(
  perfil: PerfilAcceso,
  options: {
    esPrueba: boolean;
    pruebaHasta: string;
    pruebaExpiraMs: number;
    activo?: boolean;
  }
): Promise<void> {
  const path = `perfiles_acceso/${perfil.id}`;
  try {
    await updateDoc(doc(db, 'perfiles_acceso', perfil.id), {
      esPrueba: Boolean(options.esPrueba),
      pruebaHasta: options.esPrueba ? options.pruebaHasta.slice(0, 40) : '',
      pruebaExpiraMs: options.esPrueba ? Math.max(0, Math.round(options.pruebaExpiraMs)) : 0,
      ...(typeof options.activo === 'boolean' ? { activo: options.activo } : {}),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updatePerfilPlan(
  perfil: PerfilAcceso,
  plan: PlanTier,
  linkedCashierIds: string[] = []
): Promise<void> {
  const path = `perfiles_acceso/${perfil.id}`;
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(doc(db, 'perfiles_acceso', perfil.id), {
    plan,
    updatedAt: now,
  });
  for (const cUid of linkedCashierIds) {
    batch.update(doc(db, 'perfiles_acceso', cUid), {
      plan,
      updatedAt: now,
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function togglePerfilActivo(perfil: PerfilAcceso): Promise<void> {
  const path = `perfiles_acceso/${perfil.id}`;
  try {
    await updateDoc(doc(db, 'perfiles_acceso', perfil.id), {
      activo: !perfil.activo,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePerfilAcceso(
  storeUid: string,
  linkedCashierIds: string[] = []
): Promise<void> {
  const path = `perfiles_acceso/${storeUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'perfiles_acceso', storeUid));
  batch.delete(doc(db, 'admin_notas_perfiles', storeUid));
  for (const cUid of linkedCashierIds) {
    batch.delete(doc(db, 'perfiles_acceso', cUid));
    batch.delete(doc(db, 'admin_notas_perfiles', cUid));
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface DeleteTransactionsParams {
  uid: string;
  targetSales: Venta[];
  allMovimientos: MovimientoCartera[];
  allInventario: ProductoInventario[];
  allClientes: Cliente[];
  extraMovimientosToDelete?: MovimientoCartera[];
  extraCierresToDelete?: CierreCaja[];
  revertInventoryAndDebt?: boolean;
}

export interface DeleteTransactionsResult {
  deletedSales: number;
  deletedMovements: number;
  deletedCierres: number;
  restoredUnits: number;
  adjustedClients: number;
}

/**
 * Deletes 1, multiple, a full day, or a date-range of transactions in safe 4-op batches
 * (staying strictly below Firestore's 20-lookup security-rule batch cap) while optionally
 * restoring inventory stock/sales counters and reverting client Fiado / Plan Separe balances.
 */
export async function deleteTransactions(
  params: DeleteTransactionsParams
): Promise<DeleteTransactionsResult> {
  const {
    uid,
    targetSales,
    allMovimientos,
    allInventario,
    allClientes,
    extraMovimientosToDelete = [],
    extraCierresToDelete = [],
    revertInventoryAndDebt = true,
  } = params;

  const ownedSales = targetSales.filter((s) => s.ownerId === uid);
  const targetSaleIds = new Set(ownedSales.map((s) => s.id));

  // Gather all movements linked to the deleted sales + any extra movements in day/range cleanup
  const movsToDeleteMap = new Map<string, MovimientoCartera>();
  for (const m of allMovimientos) {
    if (m.ownerId !== uid) continue;
    if (m.ventaId && targetSaleIds.has(m.ventaId)) {
      movsToDeleteMap.set(m.id, m);
    }
  }
  for (const m of extraMovimientosToDelete) {
    if (m.ownerId === uid) {
      movsToDeleteMap.set(m.id, m);
    }
  }
  const movsToDelete = Array.from(movsToDeleteMap.values());
  const cierresToDelete = extraCierresToDelete.filter((c) => c.ownerId === uid);

  type BatchOp =
    | { kind: 'delete'; col: 'ventas' | 'movimientos_cartera' | 'cierres_caja'; id: string }
    | { kind: 'update'; col: 'inventario' | 'clientes'; id: string; payload: Record<string, unknown> };

  const ops: BatchOp[] = [];
  const now = new Date().toISOString();
  let restoredUnits = 0;
  let adjustedClients = 0;

  // 1. Delete linked & extra movimientos first, then ventas, then cierres
  for (const m of movsToDelete) {
    ops.push({ kind: 'delete', col: 'movimientos_cartera', id: m.id });
  }
  for (const s of ownedSales) {
    ops.push({ kind: 'delete', col: 'ventas', id: s.id });
  }
  for (const c of cierresToDelete) {
    ops.push({ kind: 'delete', col: 'cierres_caja', id: c.id });
  }

  // 2. Optionally revert inventory stock & client Fiado / Plan Separe debt
  if (revertInventoryAndDebt) {
    const invById = new Map(allInventario.map((i) => [i.id, i]));
    const invByCode = new Map(allInventario.map((i) => [i.codigo, i]));
    const invDelta = new Map<string, number>();

    for (const sale of ownedSales) {
      for (const it of sale.items || []) {
        const qty = Math.max(0, Math.round(it.cantidad || 0));
        if (qty <= 0) continue;
        const match =
          (it.inventarioId ? invById.get(it.inventarioId) : undefined) ||
          invByCode.get(it.codigo);
        if (!match || match.ownerId !== uid) continue;
        invDelta.set(match.id, (invDelta.get(match.id) || 0) + qty);
        restoredUnits += qty;
      }
    }

    for (const [invId, qty] of invDelta.entries()) {
      const existing = invById.get(invId);
      if (!existing) continue;
      ops.push({
        kind: 'update',
        col: 'inventario',
        id: invId,
        payload: {
          stock: Math.max(0, existing.stock + qty),
          ventasTotales: Math.max(0, (existing.ventasTotales || 0) - qty),
          updatedAt: now,
        },
      });
    }

    // Reconcile client debt delta from deleted movements (fiado reduces debt, abono increases debt)
    const clientById = new Map(allClientes.map((c) => [c.id, c]));
    const clientDebtDelta = new Map<string, number>();
    const salesWithMovs = new Set<string>();

    for (const m of movsToDelete) {
      if (m.ventaId) salesWithMovs.add(m.ventaId);
      if (!m.clienteId) continue;
      const delta = m.tipo === 'fiado' ? -m.monto : m.monto;
      clientDebtDelta.set(m.clienteId, (clientDebtDelta.get(m.clienteId) || 0) + delta);
    }

    // Fallback for any legacy fiado sale that had no linked movimiento
    for (const s of ownedSales) {
      if (s.metodoPago === 'fiado' && s.clienteId && !salesWithMovs.has(s.id)) {
        clientDebtDelta.set(
          s.clienteId,
          (clientDebtDelta.get(s.clienteId) || 0) - s.total
        );
      }
    }

    for (const [clienteId, delta] of clientDebtDelta.entries()) {
      const cliente = clientById.get(clienteId);
      if (!cliente || cliente.ownerId !== uid || delta === 0) continue;
      const nextSaldo = Math.max(0, Math.round(cliente.saldoDeuda + delta));
      const clearSepare =
        nextSaldo === 0 &&
        Boolean(cliente.separeProducto || cliente.separeTotal || cliente.separeAbonado);
      if (nextSaldo === cliente.saldoDeuda && !clearSepare) continue;
      adjustedClients += 1;
      ops.push({
        kind: 'update',
        col: 'clientes',
        id: clienteId,
        payload: {
          saldoDeuda: nextSaldo,
          ...(clearSepare
            ? {
                separeProducto: '',
                separeTotal: 0,
                separeAbonado: 0,
                separeFechaCompromiso: '',
              }
            : {}),
          updatedAt: now,
        },
      });
    }
  }

  // Commit in chunks of 4 ops per writeBatch (safe under Firestore 20-lookup batch cap)
  const CHUNK_SIZE = 4;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, op.col, op.id);
      if (op.kind === 'delete') {
        batch.delete(ref);
      } else {
        batch.update(ref, op.payload);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ventas/batch_${i}`);
    }
  }

  return {
    deletedSales: ownedSales.length,
    deletedMovements: movsToDelete.length,
    deletedCierres: cierresToDelete.length,
    restoredUnits,
    adjustedClients,
  };
}

