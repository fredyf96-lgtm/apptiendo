import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BarChart3,
  BookOpenCheck,
  Boxes,
  ExternalLink,
  LogIn,
  LogOut,
  Settings,
  ShoppingBag,
  Store,
} from 'lucide-react';
import {
  auth,
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  logoutUser,
  OperationType,
  signInWithGoogle,
} from './firebase';
import type {
  CartItem,
  CatalogStats,
  Cliente,
  MetodoPago,
  MovimientoCartera,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from './types';
import {
  adjustInventoryStock,
  deleteInventoryItem,
  markWhatsappReminderSent,
  registerAbono,
  registerManualFiado,
  registerSale,
  saveCliente,
  saveInventoryItem,
  saveTiendaConfig,
} from './services/storeService';
import { formatCOP, isSameLocalDay } from './utils/format';
import { PosView } from './components/PosView';
import { FiadosView } from './components/FiadosView';
import { InventarioView } from './components/InventarioView';
import { IndicadoresView } from './components/IndicadoresView';
import { TiendaModal } from './components/TiendaModal';

type Tab = 'vender' | 'fiados' | 'inventario' | 'indicadores';

const DEFAULT_TIENDA: TiendaConfig = {
  ownerId: '',
  nombreNegocio: 'APPTIENDO',
  nombrePropietario: '',
  whatsappTienda: '',
  ciudad: 'Colombia',
  metaDiaria: 500000,
  mensajePieRecibo: '¡Gracias por apoyar tu tienda de barrio!',
};

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('vender');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authNotice, setAuthNotice] = useState<{
    message: string;
    needsBrowser?: boolean;
  } | null>(null);

  const [catalogStats, setCatalogStats] = useState<CatalogStats | null>(null);
  const [tienda, setTienda] = useState<TiendaConfig>(DEFAULT_TIENDA);
  const [inventario, setInventario] = useState<ProductoInventario[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoCartera[]>([]);

  const [showTiendaModal, setShowTiendaModal] = useState(false);
  const [savingSale, setSavingSale] = useState(false);
  const [toast, setToast] = useState<{ text: string; waUrl?: string } | null>(null);

  function showToast(text: string, waUrl?: string) {
    setToast({ text, waUrl });
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // Normalize 127.0.0.1 to localhost on load
  useEffect(() => {
    if (window.location.hostname === '127.0.0.1') {
      const next = new URL(window.location.href);
      next.hostname = 'localhost';
      window.location.replace(next.toString());
    }
  }, []);

  // Load 20,250-product catalog stats
  useEffect(() => {
    fetch('/api/catalogo/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setCatalogStats(data);
      })
      .catch(() => {});
  }, []);

  // Auth listener + scoped Firestore subscriptions
  useEffect(() => {
    let unsubs: Unsubscribe[] = [];

    const clearListeners = () => {
      for (const u of unsubs) {
        try {
          u();
        } catch {
          // ignore cleanup error
        }
      }
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      clearListeners();
      setUser(u);
      setAuthReady(true);

      if (!u) {
        setTienda(DEFAULT_TIENDA);
        setInventario([]);
        setClientes([]);
        setVentas([]);
        setMovimientos([]);
        return;
      }

      setAuthNotice(null);

      unsubs.push(
        onSnapshot(
          doc(db, 'tiendas', u.uid),
          (snap) => {
            if (snap.exists()) {
              setTienda({
                ...DEFAULT_TIENDA,
                ...(snap.data() as TiendaConfig),
              });
            } else {
              setTienda({
                ...DEFAULT_TIENDA,
                ownerId: u.uid,
                nombreNegocio: u.displayName
                  ? `Tienda de ${u.displayName.split(' ')[0]}`
                  : 'Mi Tienda',
                nombrePropietario: u.displayName || '',
              });
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `tiendas/${u.uid}`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'inventario'), where('ownerId', '==', u.uid)),
          (snap) => {
            const list: ProductoInventario[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ProductoInventario, 'id'>),
            }));
            setInventario(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'inventario')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'clientes'), where('ownerId', '==', u.uid)),
          (snap) => {
            const list: Cliente[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Cliente, 'id'>),
            }));
            setClientes(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'clientes')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'ventas'), where('ownerId', '==', u.uid)),
          (snap) => {
            const list: Venta[] = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<Venta, 'id'>),
              }))
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setVentas(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'ventas')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'movimientos_cartera'), where('ownerId', '==', u.uid)),
          (snap) => {
            const list: MovimientoCartera[] = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<MovimientoCartera, 'id'>),
              }))
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setMovimientos(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'movimientos_cartera')
        )
      );
    });

    return () => {
      clearListeners();
      unsubAuth();
    };
  }, []);

  async function ensureSignedIn(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGoogle();
    if (res.user) {
      setAuthNotice(null);
      return res.user;
    }
    setAuthNotice({
      message:
        res.errorMessage ||
        'Inicia sesión con Google para guardar las ventas y cartera de tu tienda.',
      needsBrowser: res.needsExternalBrowser || isEmbeddedPreview(),
    });
    return null;
  }

  const inventoryById = useMemo(
    () => new Map(inventario.map((i) => [i.id, i])),
    [inventario]
  );

  const inventoryByCodigo = useMemo(
    () => new Map(inventario.map((i) => [i.codigo, i])),
    [inventario]
  );

  const quickStats = useMemo(() => {
    const todaySales = ventas.filter((v) => isSameLocalDay(v.createdAt));
    const ventasHoy = todaySales.reduce((acc, v) => acc + v.total, 0);
    const totalFiados = clientes.reduce((acc, c) => acc + c.saldoDeuda, 0);
    const deudoresCount = clientes.filter((c) => c.saldoDeuda > 0).length;
    const stockBajo = inventario.filter((i) => i.stock <= i.stockMinimo).length;
    return {
      ventasHoy,
      numVentasHoy: todaySales.length,
      totalFiados,
      deudoresCount,
      stockBajo,
    };
  }, [ventas, clientes, inventario]);

  async function handleCompleteSale(payload: {
    cart: CartItem[];
    metodoPago: MetodoPago;
    existingCustomer: Cliente | null;
    whatsappInput: string;
    customerNameInput: string;
    sendWhatsapp: boolean;
  }) {
    const u = await ensureSignedIn();
    if (!u) return { ok: false };
    setSavingSale(true);
    try {
      const result = await registerSale({
        uid: u.uid,
        cart: payload.cart,
        inventoryById,
        inventoryByCodigo,
        metodoPago: payload.metodoPago,
        existingCustomer: payload.existingCustomer,
        whatsappInput: payload.whatsappInput,
        customerNameInput: payload.customerNameInput,
        whatsappEnviado: payload.sendWhatsapp,
      });
      showToast(
        payload.metodoPago === 'fiado'
          ? `Fiado anotado por ${formatCOP(result.total)}`
          : `Venta registrada por ${formatCOP(result.total)}`
      );
      return {
        ok: true,
        saldoFiadoActual: result.saldoFiadoActual,
        createdAt: result.createdAt,
      };
    } catch {
      showToast('No se pudo registrar la venta. Verifica tu conexión e intenta de nuevo.');
      return { ok: false };
    } finally {
      setSavingSale(false);
    }
  }

  async function handleRegisterAbono(params: {
    cliente: Cliente;
    monto: number;
    metodo: 'efectivo' | 'transferencia';
    nota?: string;
  }) {
    const u = await ensureSignedIn();
    if (!u) return { ok: false };
    try {
      const res = await registerAbono({
        uid: u.uid,
        ...params,
      });
      showToast(`Abono de ${formatCOP(params.monto)} registrado`);
      return { ok: true, ...res };
    } catch {
      showToast('Error al registrar el abono.');
      return { ok: false };
    }
  }

  async function handleRegisterManualFiado(params: {
    cliente: Cliente;
    monto: number;
    detalle: string;
  }) {
    const u = await ensureSignedIn();
    if (!u) return false;
    try {
      await registerManualFiado({ uid: u.uid, ...params });
      showToast(`Fiado de ${formatCOP(params.monto)} sumado a ${params.cliente.nombre}`);
      return true;
    } catch {
      showToast('Error al anotar el fiado.');
      return false;
    }
  }

  async function handleCreateCliente(data: {
    nombre: string;
    whatsapp: string;
    apodoDireccion: string;
    limiteFiado: number;
  }) {
    const u = await ensureSignedIn();
    if (!u) return false;
    try {
      await saveCliente(u.uid, data);
      showToast(`Cliente ${data.nombre} guardado`);
      return true;
    } catch {
      showToast('No se pudo guardar el cliente.');
      return false;
    }
  }

  async function handleSaveInventoryItem(item: {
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
  }) {
    const u = await ensureSignedIn();
    if (!u) return false;
    try {
      await saveInventoryItem(u.uid, item);
      showToast(item.id ? 'Producto actualizado' : 'Producto agregado a tu inventario');
      return true;
    } catch {
      showToast('No se pudo guardar el producto.');
      return false;
    }
  }

  async function handleAdjustStock(item: ProductoInventario, delta: number) {
    const u = await ensureSignedIn();
    if (!u) return;
    try {
      await adjustInventoryStock(item, delta);
      showToast(`Stock de ${item.nombre}: ${Math.max(0, item.stock + delta)} uds`);
    } catch {
      showToast('No se pudo actualizar el stock.');
    }
  }

  async function handleDeleteInventoryItem(itemId: string) {
    const u = await ensureSignedIn();
    if (!u) return;
    try {
      await deleteInventoryItem(itemId);
      showToast('Producto eliminado de tu inventario');
    } catch {
      showToast('No se pudo eliminar el producto.');
    }
  }

  async function handleSaveTienda(data: Omit<TiendaConfig, 'ownerId' | 'updatedAt'>) {
    const u = await ensureSignedIn();
    if (!u) return false;
    try {
      await saveTiendaConfig(u.uid, data);
      showToast('Configuración de tu tienda guardada');
      return true;
    } catch {
      showToast('No se pudo guardar la configuración.');
      return false;
    }
  }

  async function handleMarkReminder(clienteId: string) {
    const u = await ensureSignedIn();
    if (!u) return;
    try {
      await markWhatsappReminderSent(clienteId);
    } catch {
      // non-blocking
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <Store size={21} />
            </div>
            <div className="brand-text">
              <h1 className="brand-title">{tienda.nombreNegocio || 'APPTIENDO'}</h1>
              <p className="brand-subtitle">
                Ventas ágiles · Inventario · Fiados por WhatsApp
              </p>
            </div>
          </div>

          <nav className="desktop-nav" aria-label="Navegación principal">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'vender' ? 'active' : ''}`}
              onClick={() => setActiveTab('vender')}
            >
              <ShoppingBag size={16} />
              Vender
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'fiados' ? 'active' : ''}`}
              onClick={() => setActiveTab('fiados')}
            >
              <BookOpenCheck size={16} />
              Fiados
              {quickStats.deudoresCount > 0 && (
                <span className="nav-badge">{quickStats.deudoresCount}</span>
              )}
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'inventario' ? 'active' : ''}`}
              onClick={() => setActiveTab('inventario')}
            >
              <Boxes size={16} />
              Inventario
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'indicadores' ? 'active' : ''}`}
              onClick={() => setActiveTab('indicadores')}
            >
              <BarChart3 size={16} />
              Indicadores
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              title="Configurar mi tienda"
              aria-label="Configurar mi tienda"
              onClick={() => setShowTiendaModal(true)}
            >
              <Settings size={18} />
            </button>
            {user ? (
              <button
                type="button"
                className="auth-btn signed-in"
                onClick={() => logoutUser()}
                title="Cerrar sesión"
              >
                {user.photoURL && (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Cuenta'}
                    className="auth-avatar"
                    referrerPolicy="no-referrer"
                  />
                )}
                <span>{user.displayName?.split(' ')[0] || 'Mi cuenta'}</span>
                <LogOut size={14} />
              </button>
            ) : (
              <button
                type="button"
                className="auth-btn"
                onClick={() => ensureSignedIn()}
              >
                <LogIn size={15} />
                Iniciar sesión con Google
              </button>
            )}
          </div>
        </div>
      </header>

      {authNotice && (
        <div className="status-banner warn" role="alert">
          <span>{authNotice.message}</span>
          {authNotice.needsBrowser && (
            <a
              href={getStandaloneBrowserUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="banner-link"
            >
              Abrir en el navegador para iniciar sesión
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      )}

      {authReady && !user && !authNotice && (
        <div className="status-banner info">
          <span>
            Explora los {(catalogStats?.total || 20250).toLocaleString('es-CO')} productos y prueba
            el mostrador. Al registrar tu primera venta o cliente, te pediremos iniciar sesión con
            Google para guardar tus datos de forma privada.
          </span>
          {isEmbeddedPreview() && (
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

      <main className="main-content">
        {activeTab === 'vender' && (
          <>
            <div className="daily-strip">
              <div className="strip-card">
                <div className="strip-label">Ventas de hoy</div>
                <div className="strip-value emerald tabular">
                  {formatCOP(quickStats.ventasHoy)}
                </div>
                <div className="strip-sub">
                  {quickStats.numVentasHoy} tickets registrados hoy
                </div>
              </div>
              <div className="strip-card">
                <div className="strip-label">Cartera por cobrar</div>
                <div className="strip-value amber tabular">
                  {formatCOP(quickStats.totalFiados)}
                </div>
                <div className="strip-sub">
                  {quickStats.deudoresCount} vecinos con saldo
                </div>
              </div>
              <div className="strip-card">
                <div className="strip-label">Mi inventario activo</div>
                <div className="strip-value tabular">{inventario.length}</div>
                <div className="strip-sub">
                  {quickStats.stockBajo > 0
                    ? `${quickStats.stockBajo} con stock bajo`
                    : 'Todo con buen stock'}
                </div>
              </div>
              <div className="strip-card">
                <div className="strip-label">Catálogo maestro</div>
                <div className="strip-value tabular">
                  {(catalogStats?.total || 20250).toLocaleString('es-CO')}
                </div>
                <div className="strip-sub">Productos listos para buscar y vender</div>
              </div>
            </div>

            <PosView
              tienda={tienda}
              inventario={inventario}
              clientes={clientes}
              catalogStats={catalogStats}
              onCompleteSale={handleCompleteSale}
              savingSale={savingSale}
            />
          </>
        )}

        {activeTab === 'fiados' && (
          <FiadosView
            tienda={tienda}
            clientes={clientes}
            movimientos={movimientos}
            onRegisterAbono={handleRegisterAbono}
            onRegisterManualFiado={handleRegisterManualFiado}
            onCreateCliente={handleCreateCliente}
            onMarkReminderSent={handleMarkReminder}
          />
        )}

        {activeTab === 'inventario' && (
          <InventarioView
            inventario={inventario}
            catalogStats={catalogStats}
            onSaveItem={handleSaveInventoryItem}
            onAdjustStock={handleAdjustStock}
            onDeleteItem={handleDeleteInventoryItem}
          />
        )}

        {activeTab === 'indicadores' && (
          <IndicadoresView
            tienda={tienda}
            ventas={ventas}
            inventario={inventario}
            clientes={clientes}
            onGoToFiados={() => setActiveTab('fiados')}
            onGoToInventario={() => setActiveTab('inventario')}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Menú móvil">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'vender' ? 'active' : ''}`}
          onClick={() => setActiveTab('vender')}
        >
          <ShoppingBag size={20} />
          Vender
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'fiados' ? 'active' : ''}`}
          onClick={() => setActiveTab('fiados')}
        >
          <BookOpenCheck size={20} />
          Fiados
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'inventario' ? 'active' : ''}`}
          onClick={() => setActiveTab('inventario')}
        >
          <Boxes size={20} />
          Inventario
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'indicadores' ? 'active' : ''}`}
          onClick={() => setActiveTab('indicadores')}
        >
          <BarChart3 size={20} />
          Indicadores
        </button>
      </nav>

      {showTiendaModal && (
        <TiendaModal
          tienda={tienda}
          onClose={() => setShowTiendaModal(false)}
          onSave={handleSaveTienda}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.text}</span>
          {toast.waUrl && (
            <a href={toast.waUrl} target="_blank" rel="noopener noreferrer">
              Abrir WhatsApp
            </a>
          )}
        </div>
      )}
    </div>
  );
}
export default App;
