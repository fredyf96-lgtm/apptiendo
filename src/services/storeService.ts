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
  CartItem,
  Cliente,
  MetodoPago,
  PerfilAcceso,
  PlanTier,
  ProductoInventario,
  TiendaConfig,
  VentaItem,
} from '../types';
import { normalizeWhatsappCO } from '../utils/format';

export async function saveTiendaConfig(
  uid: string,
  config: Omit<TiendaConfig, 'ownerId' | 'updatedAt'>
): Promise<void> {
  const path = `tiendas/${uid}`;
  try {
    await setDoc(
      doc(db, 'tiendas', uid),
      {
        ownerId: uid,
        nombreNegocio: config.nombreNegocio.trim().slice(0, 100) || 'Mi Tienda',
        nombrePropietario: config.nombrePropietario.trim().slice(0, 100),
        whatsappTienda: normalizeWhatsappCO(config.whatsappTienda).slice(0, 20),
        ciudad: config.ciudad.trim().slice(0, 80),
        metaDiaria: Math.max(0, Math.round(Number(config.metaDiaria) || 0)),
        mensajePieRecibo: config.mensajePieRecibo.trim().slice(0, 200),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveInventoryItem(
  uid: string,
  item: {
    id?: string;
    codigo: string;
    nombre: string;
    marca: string;
    categoria: string;
    tamano: string;
    precioVenta: number;
    precioCosto: number;
    stock: number;
    stockMinimo: number;
    ventasTotales?: number;
  }
): Promise<string> {
  const now = new Date().toISOString();
  const basePayload = {
    ownerId: uid,
    codigo: (item.codigo || `M-${Date.now().toString().slice(-6)}`).trim().slice(0, 40),
    nombre: item.nombre.trim().slice(0, 160),
    marca: (item.marca || 'Genérica').trim().slice(0, 80),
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
  } = params;

  const now = new Date().toISOString();
  const cleanPhone = normalizeWhatsappCO(whatsappInput);
  const resolvedCustomerName =
    existingCustomer?.nombre ||
    customerNameInput.trim().slice(0, 100) ||
    (cleanPhone ? `Cliente ${cleanPhone.slice(-4)}` : 'Cliente mostrador');

  const batch = writeBatch(db);
  const ventaRef = doc(collection(db, 'ventas'));

  let total = 0;
  let utilidadEstimada = 0;
  const ventaItems: VentaItem[] = [];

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
      batch.update(doc(db, 'inventario', existingInv.id), {
        stock: Math.max(0, existingInv.stock - qty),
        precioVenta: unitPrice,
        ventasTotales: (existingInv.ventasTotales || 0) + qty,
        updatedAt: now,
      });
    } else {
      const newInvRef = doc(collection(db, 'inventario'));
      invId = newInvRef.id;
      batch.set(newInvRef, {
        ownerId: uid,
        codigo: item.codigo.slice(0, 40),
        nombre: item.nombre.slice(0, 160),
        marca: (item.marca || 'Genérica').slice(0, 80),
        categoria: (item.categoria || 'ABARROTES').slice(0, 60),
        tamano: (item.tamano || '').slice(0, 60),
        precioVenta: unitPrice,
        precioCosto: unitCost,
        stock: 0,
        stockMinimo: 3,
        ventasTotales: qty,
        updatedAt: now,
      });
    }

    ventaItems.push({
      codigo: item.codigo.slice(0, 40),
      nombre: item.nombre.slice(0, 160),
      cantidad: qty,
      precioUnitario: unitPrice,
      costoUnitario: unitCost,
      subtotal,
      inventarioId: invId,
    });
  }

  let resolvedClienteId = existingCustomer?.id || '';
  let saldoFiadoActual: number | undefined;

  if (metodoPago === 'fiado' || cleanPhone.length >= 7) {
    if (existingCustomer) {
      resolvedClienteId = existingCustomer.id;
      const nextSaldo =
        metodoPago === 'fiado'
          ? existingCustomer.saldoDeuda + total
          : existingCustomer.saldoDeuda;
      if (metodoPago === 'fiado') {
        saldoFiadoActual = nextSaldo;
        batch.update(doc(db, 'clientes', existingCustomer.id), {
          saldoDeuda: nextSaldo,
          ultimoFiadoAt: now,
          updatedAt: now,
        });
      }
    } else if (cleanPhone.length >= 7) {
      const newClienteRef = doc(collection(db, 'clientes'));
      resolvedClienteId = newClienteRef.id;
      const initialDebt = metodoPago === 'fiado' ? total : 0;
      if (metodoPago === 'fiado') {
        saldoFiadoActual = initialDebt;
      }
      batch.set(newClienteRef, {
        ownerId: uid,
        nombre: resolvedCustomerName,
        whatsapp: cleanPhone.slice(0, 20),
        apodoDireccion: '',
        limiteFiado: 150000,
        saldoDeuda: initialDebt,
        ultimoFiadoAt: metodoPago === 'fiado' ? now : '',
        ultimoAbonoAt: '',
        ultimoCobroWhatsappAt: '',
        updatedAt: now,
      });
    }
  }

  batch.set(ventaRef, {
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
    createdAt: now,
  });

  if (metodoPago === 'fiado' && resolvedClienteId) {
    const movRef = doc(collection(db, 'movimientos_cartera'));
    const detalle = ventaItems
      .map((i) => `${i.cantidad}x ${i.nombre}`)
      .join(', ')
      .slice(0, 300);
    batch.set(movRef, {
      ownerId: uid,
      clienteId: resolvedClienteId,
      clienteNombre: resolvedCustomerName,
      clienteWhatsapp: cleanPhone.slice(0, 20),
      tipo: 'fiado',
      monto: total,
      saldoResultante: saldoFiadoActual ?? total,
      metodo: 'fiado',
      detalle,
      ventaId: ventaRef.id,
      createdAt: now,
    });
  }

  try {
    await batch.commit();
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
}): Promise<{ saldoRestante: number; createdAt: string }> {
  const { uid, cliente, monto, metodo, nota } = params;
  const safeMonto = Math.max(1, Math.round(monto));
  const saldoRestante = Math.max(0, cliente.saldoDeuda - safeMonto);
  const now = new Date().toISOString();

  const batch = writeBatch(db);
  batch.update(doc(db, 'clientes', cliente.id), {
    saldoDeuda: saldoRestante,
    ultimoAbonoAt: now,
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
      `Abono recibido (${metodo === 'efectivo' ? 'efectivo' : 'transferencia'})`
    ).slice(0, 300),
    ventaId: '',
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
}): Promise<{ saldoResultante: number; createdAt: string }> {
  const { uid, cliente, monto, detalle } = params;
  const safeMonto = Math.max(1, Math.round(monto));
  const saldoResultante = cliente.saldoDeuda + safeMonto;
  const now = new Date().toISOString();

  const batch = writeBatch(db);
  batch.update(doc(db, 'clientes', cliente.id), {
    saldoDeuda: saldoResultante,
    ultimoFiadoAt: now,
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
    saldoResultante,
    metodo: 'fiado',
    detalle: (detalle.trim() || 'Fiado registrado').slice(0, 300),
    ventaId: '',
    createdAt: now,
  });

  try {
    await batch.commit();
    return { saldoResultante, createdAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clientes/${cliente.id}`);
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

export async function savePerfilAcceso(
  adminUid: string,
  data: {
    storeUid?: string;
    usuario: string;
    password?: string;
    nombreTienda: string;
    nombrePropietario: string;
    whatsapp: string;
    ciudad: string;
    plan: PlanTier;
    activo: boolean;
    notasAdmin: string;
    isEdit?: boolean;
  }
): Promise<{ storeUid: string; usuario: string }> {
  const now = new Date().toISOString();

  let targetUid = data.storeUid || '';
  let resolvedUsuario = data.usuario.trim().toLowerCase();
  let resolvedAuthEmail = '';

  if (!data.isEdit) {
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

  if (data.isEdit) {
    batch.update(profileRef, {
      nombreTienda: data.nombreTienda.trim().slice(0, 100),
      nombrePropietario: data.nombrePropietario.trim().slice(0, 100),
      whatsapp: normalizeWhatsappCO(data.whatsapp).slice(0, 20),
      ciudad: data.ciudad.trim().slice(0, 80),
      plan: data.plan,
      activo: Boolean(data.activo),
      updatedAt: now,
    });
  } else {
    batch.set(profileRef, {
      uid: targetUid.slice(0, 128),
      usuario: resolvedUsuario.slice(0, 100),
      authEmail: resolvedAuthEmail.slice(0, 320),
      nombreTienda: data.nombreTienda.trim().slice(0, 100),
      nombrePropietario: data.nombrePropietario.trim().slice(0, 100),
      whatsapp: normalizeWhatsappCO(data.whatsapp).slice(0, 20),
      ciudad: data.ciudad.trim().slice(0, 80),
      plan: data.plan,
      activo: Boolean(data.activo),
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

export async function updatePerfilPlan(
  perfil: PerfilAcceso,
  plan: PlanTier
): Promise<void> {
  const path = `perfiles_acceso/${perfil.id}`;
  try {
    await updateDoc(doc(db, 'perfiles_acceso', perfil.id), {
      plan,
      updatedAt: new Date().toISOString(),
    });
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

export async function deletePerfilAcceso(storeUid: string): Promise<void> {
  const path = `perfiles_acceso/${storeUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'perfiles_acceso', storeUid));
  batch.delete(doc(db, 'admin_notas_perfiles', storeUid));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
