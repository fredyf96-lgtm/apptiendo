import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BarChart3,
  BookOpenCheck,
  Boxes,
  Clock,
  Crown,
  ExternalLink,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  auth,
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  logoutUser,
  OperationType,
  signInStoreAccount,
  signInWithGoogle,
} from './firebase';
import type {
  BusinessVertical,
  CartItem,
  CatalogProduct,
  CatalogStats,
  CierreCaja,
  Cliente,
  LandingAnalyticsDay,
  LandingTrialLead,
  MetodoPago,
  MovimientoCartera,
  OperadorActivo,
  PerfilAcceso,
  PlanTier,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from './types';
import {
  ADMIN_WHATSAPP,
  hasPlanAccess,
  isAdminEmail,
  PLANS,
} from './config/plans';
import {
  getVerticalMeta,
  resolveVertical,
  VERTICAL_LIST,
} from './config/verticals';
import {
  adjustInventoryStock,
  deleteInventoryItem,
  deletePerfilAcceso,
  deleteTransactions,
  markWhatsappReminderSent,
  registerAbono,
  registerCierreCaja,
  registerManualFiado,
  registerSale,
  saveCliente,
  saveInventoryBatch,
  saveInventoryItem,
  savePerfilAcceso,
  saveTiendaConfig,
  toggleClientePromos,
  togglePerfilActivo,
  updatePerfilPlan,
  updatePerfilPrueba,
  type InventoryItemInput,
  type RegisterSepareInput,
} from './services/storeService';
import { formatCOP, isSameLocalDay } from './utils/format';
import { openWhatsapp } from './utils/whatsapp';
import { PosView } from './components/PosView';
import type { DeleteTransactionsRequest } from './components/DeleteTransactionsModal';
import { FiadosView } from './components/FiadosView';
import { ClientesPromosView } from './components/ClientesPromosView';
import { InventarioView } from './components/InventarioView';
import { IndicadoresView } from './components/IndicadoresView';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { LoginHeroGate } from './components/LoginHeroGate';
import { PitchModal } from './components/PitchModal';
import { TiendaModal } from './components/TiendaModal';
import { OperadorModal } from './components/OperadorModal';
import { CierreCajaModal } from './components/CierreCajaModal';
import { TenderoAiModal } from './analyst/TenderoAiModal';
import { clearAdminDemoStore, seedAdminDemoStore } from './services/demoSeedService';

type Tab = 'vender' | 'fiados' | 'inventario' | 'indicadores' | 'admin';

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
  const [fiadosSubTab, setFiadosSubTab] = useState<'libreta' | 'clientes'>('libreta');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authNotice, setAuthNotice] = useState<{
    message: string;
    needsBrowser?: boolean;
  } | null>(null);

  const [catalogStats, setCatalogStats] = useState<CatalogStats | null>(null);
  const [staples, setStaples] = useState<CatalogProduct[]>([]);

  const [tienda, setTienda] = useState<TiendaConfig>(DEFAULT_TIENDA);
  const [inventario, setInventario] = useState<ProductoInventario[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoCartera[]>([]);
  const [cierres, setCierres] = useState<CierreCaja[]>([]);

  // Store internal role (Dueño vs Cajero)
  const [operador, setOperador] = useState<OperadorActivo>({
    id: 'dueno',
    nombre: 'Dueño',
    rol: 'dueno',
  });

  // Commercial plans & Admin state
  const [myAccessProfile, setMyAccessProfile] = useState<PerfilAcceso | null>(null);
  const [profileResolved, setProfileResolved] = useState(false);
  const [allProfilesRaw, setAllProfilesRaw] = useState<PerfilAcceso[]>([]);
  const [adminNotesMap, setAdminNotesMap] = useState<Record<string, string>>({});
  const [analyticsDays, setAnalyticsDays] = useState<LandingAnalyticsDay[]>([]);
  const [analyticsLeads, setAnalyticsLeads] = useState<LandingTrialLead[]>([]);
  const [adminPreviewPlan, setAdminPreviewPlan] = useState<PlanTier>('top');
  const [adminPreviewVertical, setAdminPreviewVertical] = useState<BusinessVertical>('tienda');

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showPitchModal, setShowPitchModal] = useState(false);
  const [showOperadorModal, setShowOperadorModal] = useState(false);
  const [showCierreModal, setShowCierreModal] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [onboardingTienda, setOnboardingTienda] = useState(false);
  const [showTiendaModal, setShowTiendaModal] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [savingSale, setSavingSale] = useState(false);
  const [parentStorePaused, setParentStorePaused] = useState(false);
  const [ownerPinHash, setOwnerPinHash] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; waUrl?: string } | null>(null);

  const isAdmin = Boolean(user?.emailVerified && isAdminEmail(user?.email));
  const isCashierAccount = Boolean(
    user && !isAdmin && myAccessProfile?.rol === 'cajero' && myAccessProfile.tiendaOwnerId
  );
  const activeStoreUid = useMemo(() => {
    if (!user) return '';
    if (isCashierAccount && myAccessProfile?.tiendaOwnerId) {
      return myAccessProfile.tiendaOwnerId;
    }
    return user.uid;
  }, [user, isCashierAccount, myAccessProfile]);
  const isOwnerMode = Boolean(
    (!user || profileResolved) && !isCashierAccount && operador.rol === 'dueno'
  );

  const allProfiles = useMemo<PerfilAcceso[]>(
    () =>
      allProfilesRaw.map((p) => ({
        ...p,
        notasAdmin: adminNotesMap[p.id] || '',
      })),
    [allProfilesRaw, adminNotesMap]
  );

  const effectivePlan: PlanTier = useMemo(() => {
    if (isAdmin) return adminPreviewPlan;
    if (myAccessProfile?.plan) return myAccessProfile.plan;
    return 'basico';
  }, [isAdmin, adminPreviewPlan, myAccessProfile]);

  const effectiveVertical: BusinessVertical = useMemo(() => {
    if (isAdmin) return adminPreviewVertical;
    return resolveVertical(myAccessProfile?.rubro || tienda.rubro);
  }, [isAdmin, adminPreviewVertical, myAccessProfile?.rubro, tienda.rubro]);

  const verticalMeta = useMemo(
    () => getVerticalMeta(effectiveVertical),
    [effectiveVertical]
  );

  const myTrialStatus = useMemo(() => {
    if (!myAccessProfile || !myAccessProfile.esPrueba || isAdmin) {
      return { isTrial: false, isExpired: false, daysLeft: 0, expiresLabel: '' };
    }
    const expMs =
      myAccessProfile.pruebaExpiraMs && myAccessProfile.pruebaExpiraMs > 0
        ? myAccessProfile.pruebaExpiraMs
        : myAccessProfile.pruebaHasta
        ? Date.parse(myAccessProfile.pruebaHasta)
        : 0;
    if (!expMs || Number.isNaN(expMs)) {
      return { isTrial: true, isExpired: false, daysLeft: 0, expiresLabel: '' };
    }
    const diffMs = expMs - Date.now();
    const isExpired = diffMs <= 0;
    const daysLeft = isExpired ? 0 : Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
    const expiresLabel = new Date(expMs).toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return { isTrial: true, isExpired, daysLeft, expiresLabel };
  }, [myAccessProfile, isAdmin]);

  const isLicensePaused = Boolean(
    user &&
      profileResolved &&
      !isAdmin &&
      (!myAccessProfile || !myAccessProfile.activo || parentStorePaused || myTrialStatus.isExpired)
  );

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

  // Load 20,250-product catalog stats + Top 20 Colombian staples only after authentication
  useEffect(() => {
    if (!user) return;
    fetch('/api/catalogo/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setCatalogStats(data);
      })
      .catch(() => {});

    fetch('/api/catalogo/staples')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items) setStaples(data.items);
      })
      .catch(() => {});
  }, [user]);

  // Auth listener + access profile & admin subscriptions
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

      setParentStorePaused(false);
      if (!u) {
        setMyAccessProfile(null);
        setProfileResolved(false);
        setAllProfilesRaw([]);
        setAdminNotesMap({});
        setAnalyticsDays([]);
        setAnalyticsLeads([]);
        setTienda(DEFAULT_TIENDA);
        setInventario([]);
        setClientes([]);
        setVentas([]);
        setMovimientos([]);
        if (activeTab === 'admin') setActiveTab('vender');
        return;
      }

      setAuthNotice(null);
      const userIsAdmin = isAdminEmail(u.email);

      if (userIsAdmin) {
        setProfileResolved(true);
        unsubs.push(
          onSnapshot(
            collection(db, 'perfiles_acceso'),
            (snap) => {
              const list: PerfilAcceso[] = snap.docs.map((d) => ({
                id: d.id,
                notasAdmin: '',
                ...(d.data() as Omit<PerfilAcceso, 'id' | 'notasAdmin'>),
              }));
              setAllProfilesRaw(list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'perfiles_acceso')
          )
        );
        unsubs.push(
          onSnapshot(
            collection(db, 'admin_notas_perfiles'),
            (snap) => {
              const nextMap: Record<string, string> = {};
              snap.docs.forEach((d) => {
                const data = d.data() as { notasAdmin?: string };
                nextMap[d.id] = data.notasAdmin || '';
              });
              setAdminNotesMap(nextMap);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'admin_notas_perfiles')
          )
        );
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'analitica_inicio'),
              orderBy('date', 'desc'),
              limit(31)
            ),
            (snap) => {
              const rows: LandingAnalyticsDay[] = snap.docs.map((d) => ({
                id: d.id,
                date: d.id,
                ...(d.data() as Omit<LandingAnalyticsDay, 'id' | 'date'>),
              }));
              setAnalyticsDays(rows);
            },
            () => {
              // Silent fallback if collection is empty or rules haven't propagated yet
            }
          )
        );
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'analitica_leads'),
              orderBy('createdAt', 'desc'),
              limit(20)
            ),
            (snap) => {
              const rows: LandingTrialLead[] = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<LandingTrialLead, 'id'>),
              }));
              setAnalyticsLeads(rows);
            },
            () => {
              // Silent fallback
            }
          )
        );
      } else {
        setProfileResolved(false);
        unsubs.push(
          onSnapshot(
            doc(db, 'perfiles_acceso', u.uid),
            (snap) => {
              setParentStorePaused(false);
              if (snap.exists()) {
                setMyAccessProfile({
                  id: snap.id,
                  notasAdmin: '',
                  ...(snap.data() as Omit<PerfilAcceso, 'id' | 'notasAdmin'>),
                });
              } else {
                setMyAccessProfile(null);
              }
              setProfileResolved(true);
            },
            () => {
              setMyAccessProfile(null);
              setProfileResolved(true);
            }
          )
        );
      }
    });

    return () => {
      clearListeners();
      unsubAuth();
    };
  }, []);

  // Scoped store data subscriptions — ONLY attach once license is resolved and active
  useEffect(() => {
    if (!user || !activeStoreUid || !profileResolved || isLicensePaused) {
      setTienda(DEFAULT_TIENDA);
      setOwnerPinHash(null);
      setInventario([]);
      setClientes([]);
      setVentas([]);
      setMovimientos([]);
      setCierres([]);
      return;
    }

    const u = user;
    const storeId = activeStoreUid;
    const unsubs: Unsubscribe[] = [];

    const onStoreReadError = (err: unknown, op: OperationType, path: string) => {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (isCashierAccount && code === 'permission-denied') {
        setParentStorePaused(true);
        return;
      }
      handleFirestoreError(err, op, path);
    };

    if (!isCashierAccount) {
      unsubs.push(
        onSnapshot(
          doc(db, 'tiendas_seguridad', storeId),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as { pinDueno?: string };
              setOwnerPinHash(typeof data.pinDueno === 'string' ? data.pinDueno : '');
            } else {
              setOwnerPinHash(null);
            }
          },
          () => setOwnerPinHash(null)
        )
      );
    } else {
      setOwnerPinHash(null);
    }

    unsubs.push(
      onSnapshot(
        doc(db, 'tiendas', storeId),
        (snap) => {
          if (snap.exists()) {
            setOnboardingTienda(false);
            setTienda({
              ...DEFAULT_TIENDA,
              ...(snap.data() as TiendaConfig),
            });
          } else {
            setTienda({
              ...DEFAULT_TIENDA,
              ownerId: storeId,
              nombreNegocio:
                myAccessProfile?.nombreTienda ||
                (u.displayName ? `Tienda de ${u.displayName.split(' ')[0]}` : 'Mi Tienda'),
              nombrePropietario: isCashierAccount
                ? ''
                : u.displayName || myAccessProfile?.nombrePropietario || '',
              ciudad: myAccessProfile?.ciudad || 'Colombia',
            });
            if (!isAdminEmail(u.email) && !isCashierAccount) {
              setOnboardingTienda(true);
              setShowTiendaModal(true);
            }
          }
        },
        (err) => onStoreReadError(err, OperationType.GET, `tiendas/${storeId}`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'inventario'), where('ownerId', '==', storeId)),
        (snap) => {
          const list: ProductoInventario[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProductoInventario, 'id'>),
          }));
          setInventario(list);
        },
        (err) => onStoreReadError(err, OperationType.LIST, 'inventario')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'clientes'), where('ownerId', '==', storeId)),
        (snap) => {
          const list: Cliente[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Cliente, 'id'>),
          }));
          setClientes(list);
        },
        (err) => onStoreReadError(err, OperationType.LIST, 'clientes')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'ventas'), where('ownerId', '==', storeId)),
        (snap) => {
          const list: Venta[] = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Venta, 'id'>),
            }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setVentas(list);
        },
        (err) => onStoreReadError(err, OperationType.LIST, 'ventas')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'movimientos_cartera'), where('ownerId', '==', storeId)),
        (snap) => {
          const list: MovimientoCartera[] = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<MovimientoCartera, 'id'>),
            }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setMovimientos(list);
        },
        (err) => onStoreReadError(err, OperationType.LIST, 'movimientos_cartera')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'cierres_caja'), where('ownerId', '==', storeId)),
        (snap) => {
          const list: CierreCaja[] = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CierreCaja, 'id'>),
            }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setCierres(list);
        },
        (err) => onStoreReadError(err, OperationType.LIST, 'cierres_caja')
      )
    );

    return () => {
      for (const unsub of unsubs) {
        try {
          unsub();
        } catch {
          // ignore
        }
      }
    };
  }, [user, activeStoreUid, profileResolved, isLicensePaused, isCashierAccount]);

  // Restore saved store operator profile per UID (or lock to Cajero for dedicated cashier accounts)
  useEffect(() => {
    if (!user) {
      setOperador({ id: 'dueno', nombre: 'Dueño', rol: 'dueno' });
      return;
    }
    if (isCashierAccount && myAccessProfile) {
      setOperador({
        id: user.uid,
        nombre: myAccessProfile.nombrePropietario?.trim() || myAccessProfile.usuario || 'Cajero',
        rol: 'cajero',
      });
      return;
    }
    try {
      const saved = localStorage.getItem(`apptiendo_op_${user.uid}`);
      if (saved) {
        const parsed = JSON.parse(saved) as OperadorActivo;
        if (parsed && (parsed.rol === 'dueno' || parsed.rol === 'cajero') && parsed.nombre) {
          setOperador(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setOperador({
      id: 'dueno',
      nombre: tienda.nombrePropietario?.trim() || 'Dueño',
      rol: 'dueno',
    });
  }, [user, isCashierAccount, myAccessProfile]);

  // Guard restricted tabs when in Cajero mode
  useEffect(() => {
    if (!isOwnerMode && (activeTab === 'indicadores' || activeTab === 'admin')) {
      setActiveTab('vender');
    }
  }, [isOwnerMode, activeTab]);

  function handleSelectOperador(nextOp: OperadorActivo) {
    if (isCashierAccount) return;
    setOperador(nextOp);
    if (user) {
      try {
        localStorage.setItem(`apptiendo_op_${user.uid}`, JSON.stringify(nextOp));
      } catch {
        // ignore
      }
    }
    if (nextOp.rol === 'cajero') {
      if (activeTab === 'indicadores' || activeTab === 'admin') {
        setActiveTab('vender');
      }
      setShowAiModal(false);
      showToast(`Modo Cajero activo: ${nextOp.nombre}`);
    } else {
      showToast(`Modo Dueño desbloqueado (${nextOp.nombre})`);
    }
  }

  // Merge store display name from admin-assigned profile, active vertical & owner-only PIN hash
  const resolvedTienda = useMemo<TiendaConfig>(() => {
    const resolvedPin = isCashierAccount
      ? ''
      : ownerPinHash !== null
      ? ownerPinHash
      : tienda.pinDueno || '';
    const rawFooter = (tienda.mensajePieRecibo || '').trim();
    const resolvedFooter =
      !rawFooter ||
      (effectiveVertical !== 'tienda' &&
        rawFooter.toLowerCase() === '¡gracias por apoyar tu tienda de barrio!')
        ? verticalMeta.labels.defaultReceiptFooter
        : rawFooter;
    const base: TiendaConfig = {
      ...tienda,
      rubro: effectiveVertical,
      pinDueno: resolvedPin,
      mensajePieRecibo: resolvedFooter,
    };
    if (
      myAccessProfile?.nombreTienda &&
      (base.nombreNegocio === 'APPTIENDO' ||
        base.nombreNegocio.startsWith('Tienda de '))
    ) {
      return {
        ...base,
        nombreNegocio: myAccessProfile.nombreTienda,
        nombrePropietario: isCashierAccount
          ? base.nombrePropietario
          : base.nombrePropietario || myAccessProfile.nombrePropietario,
        ciudad:
          base.ciudad === 'Colombia' && myAccessProfile.ciudad
            ? myAccessProfile.ciudad
            : base.ciudad,
      };
    }
    return base;
  }, [tienda, effectiveVertical, verticalMeta, myAccessProfile, ownerPinHash, isCashierAccount]);

  async function ensureSignedIn(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    setShowAuthModal(true);
    return null;
  }

  async function handleStoreLogin(
    username: string,
    password: string
  ): Promise<string | null> {
    const res = await signInStoreAccount(username, password);
    if (res.user) {
      setAuthNotice(null);
      setShowAuthModal(false);
      setActiveTab('vender');
      showToast('¡Bienvenido a tu tienda en APPTIENDO!');
      return null;
    }
    return res.errorMessage || 'Usuario o clave incorrectos.';
  }

  async function handleAdminLogin(): Promise<void> {
    const res = await signInWithGoogle();
    if (res.user) {
      setAuthNotice(null);
      setShowAuthModal(false);
      if (isAdminEmail(res.user.email)) {
        setActiveTab('admin');
        showToast('¡Bienvenido, Administrador! Panel de tiendas listo.');
      } else {
        setActiveTab('vender');
        showToast('Esta cuenta de Google no es la del Administrador.');
      }
      return;
    }
    setAuthNotice({
      message:
        res.errorMessage ||
        'No se pudo iniciar sesión como Administrador con Google.',
      needsBrowser: res.needsExternalBrowser || isEmbeddedPreview(),
    });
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
    nota?: string;
    separeInfo?: RegisterSepareInput;
  }) {
    const u = await ensureSignedIn();
    if (!u) return { ok: false };
    const storeId = activeStoreUid || u.uid;
    setSavingSale(true);
    try {
      const result = await registerSale({
        uid: storeId,
        cart: payload.cart,
        inventoryById,
        inventoryByCodigo,
        metodoPago: payload.metodoPago,
        existingCustomer: payload.existingCustomer,
        whatsappInput: payload.whatsappInput,
        customerNameInput: payload.customerNameInput,
        whatsappEnviado: payload.sendWhatsapp,
        nota: payload.nota || '',
        separeInfo: payload.separeInfo,
        operadorNombre: operador.nombre,
        operadorRol: isCashierAccount ? 'cajero' : operador.rol,
      });
      showToast(
        payload.metodoPago === 'fiado'
          ? payload.separeInfo
            ? `Plan Separe registrado por ${formatCOP(result.total)}`
            : `Fiado anotado por ${formatCOP(result.total)}`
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
    const storeId = activeStoreUid || u.uid;
    try {
      const res = await registerAbono({
        uid: storeId,
        ...params,
        operadorNombre: operador.nombre,
        operadorRol: isCashierAccount ? 'cajero' : operador.rol,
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
    separeInfo?: RegisterSepareInput;
  }) {
    const u = await ensureSignedIn();
    if (!u) return false;
    const storeId = activeStoreUid || u.uid;
    try {
      await registerManualFiado({
        uid: storeId,
        ...params,
        operadorNombre: operador.nombre,
        operadorRol: isCashierAccount ? 'cajero' : operador.rol,
      });
      showToast(
        params.separeInfo
          ? `Plan Separe de ${formatCOP(params.monto)} registrado para ${params.cliente.nombre}`
          : `Fiado de ${formatCOP(params.monto)} sumado a ${params.cliente.nombre}`
      );
      return true;
    } catch {
      showToast('Error al guardar el registro.');
      return false;
    }
  }

  async function handleConfirmCierreCaja(
    cierre: Omit<CierreCaja, 'id' | 'ownerId'>
  ): Promise<{ ok: boolean; createdAt?: string }> {
    const u = await ensureSignedIn();
    if (!u) return { ok: false };
    const storeId = activeStoreUid || u.uid;
    try {
      const res = await registerCierreCaja(storeId, {
        ...cierre,
        operadorRol: isCashierAccount ? 'cajero' : cierre.operadorRol,
      });
      showToast('✅ Cierre confirmado y enviado al WhatsApp del Dueño');
      return { ok: true, createdAt: res.createdAt };
    } catch {
      showToast('No se pudo guardar el cierre de caja. Intenta nuevamente.');
      return { ok: false };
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
    const storeId = activeStoreUid || u.uid;
    try {
      await saveCliente(storeId, data);
      showToast(`Cliente ${data.nombre} guardado`);
      return true;
    } catch {
      showToast('No se pudo guardar el cliente.');
      return false;
    }
  }

  async function handleSaveInventoryItem(item: InventoryItemInput) {
    const u = await ensureSignedIn();
    if (!u) return false;
    const storeId = activeStoreUid || u.uid;
    try {
      await saveInventoryItem(storeId, item);
      showToast(item.id ? 'Conteo actualizado' : 'Agregado a tu conteo');
      return true;
    } catch {
      showToast('No se pudo guardar el registro.');
      return false;
    }
  }

  async function handleSaveInventoryBatch(items: InventoryItemInput[]) {
    const u = await ensureSignedIn();
    if (!u) return false;
    const storeId = activeStoreUid || u.uid;
    try {
      await saveInventoryBatch(storeId, items);
      showToast(`Estilo guardado con ${items.length} tallas en tu conteo`);
      return true;
    } catch {
      showToast('No se pudo guardar el estilo con tallas.');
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
    if (isCashierAccount) return;
    const u = await ensureSignedIn();
    if (!u) return;
    try {
      await deleteInventoryItem(itemId);
      showToast('Producto eliminado de tu inventario');
    } catch {
      showToast('No se pudo eliminar el producto.');
    }
  }

  async function handleDeleteTransactions(req: DeleteTransactionsRequest): Promise<boolean> {
    if (isCashierAccount || !isOwnerMode) {
      showToast('Solo el dueño puede borrar transacciones.');
      return false;
    }
    const u = await ensureSignedIn();
    if (!u) return false;
    try {
      const result = await deleteTransactions({
        uid: u.uid,
        targetSales: req.targetSales,
        allMovimientos: movimientos,
        allInventario: inventario,
        allClientes: clientes,
        extraMovimientosToDelete: req.extraMovimientosToDelete,
        extraCierresToDelete: req.extraCierresToDelete,
        revertInventoryAndDebt: req.revertInventoryAndDebt,
      });
      const parts: string[] = [];
      if (result.deletedSales > 0) {
        parts.push(
          `${result.deletedSales} ${result.deletedSales === 1 ? 'transacción borrada' : 'transacciones borradas'}`
        );
      }
      if (result.deletedMovements > 0) {
        parts.push(`${result.deletedMovements} mov. cartera`);
      }
      if (result.deletedCierres > 0) {
        parts.push(`${result.deletedCierres} cierres`);
      }
      if (result.restoredUnits > 0) {
        parts.push(`+${result.restoredUnits} uds devueltas`);
      }
      showToast(parts.length > 0 ? parts.join(' · ') : 'Registros eliminados.');
      return true;
    } catch (err) {
      console.error('Error deleting transactions:', err);
      showToast('No se pudieron borrar las transacciones. Intenta de nuevo.');
      return false;
    }
  }

  async function handleToggleClientePromos(clienteId: string, aceptaPromos: boolean) {
    if (isCashierAccount) return;
    const u = await ensureSignedIn();
    if (!u) return;
    try {
      await toggleClientePromos(clienteId, aceptaPromos);
      showToast(
        aceptaPromos
          ? 'Cliente autorizado para recibir promociones'
          : 'Cliente excluido de promociones (Ley 1581)'
      );
    } catch {
      showToast('No se pudo actualizar la autorización del cliente.');
    }
  }

  async function handleSaveTienda(data: Omit<TiendaConfig, 'ownerId' | 'updatedAt'>) {
    if (isCashierAccount) return false;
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

  // Admin handlers
  function getLinkedCashierIds(ownerStoreUid: string): string[] {
    return allProfiles
      .filter((p) => p.rol === 'cajero' && p.tiendaOwnerId === ownerStoreUid)
      .map((p) => p.id);
  }

  async function handleSavePerfil(data: {
    storeUid?: string;
    rol?: 'dueno' | 'cajero';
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
  }): Promise<{ ok: boolean; usuario?: string; error?: string }> {
    if (!user || !isAdmin) return { ok: false, error: 'Solo el administrador puede crear accesos.' };
    try {
      const linkedCashierIds =
        data.isEdit && data.rol !== 'cajero' && data.storeUid
          ? getLinkedCashierIds(data.storeUid)
          : [];
      const created = await savePerfilAcceso(user.uid, {
        ...data,
        linkedCashierIds,
      });
      const isCashier = data.rol === 'cajero';
      const vMeta = getVerticalMeta(resolveVertical(data.rubro));
      showToast(
        data.isEdit
          ? isCashier
            ? `Cajero ${data.nombrePropietario || data.usuario} actualizado`
            : `${data.nombreTienda} (${vMeta.nombreCorto}) actualizada`
          : isCashier
          ? `Cajero ${data.nombrePropietario || data.usuario} creado para ${data.nombreTienda}`
          : data.esPrueba
          ? `Prueba guiada activada para ${data.nombreTienda} (${vMeta.emoji} ${vMeta.nombreCorto} · ${PLANS[data.plan].badge})`
          : `Acceso creado para ${data.nombreTienda} (${vMeta.emoji} ${vMeta.nombreCorto} · ${PLANS[data.plan].badge})`
      );
      return { ok: true, usuario: created.usuario };
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo guardar el perfil de acceso.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  }

  async function handleConvertTrialToPaid(perfil: PerfilAcceso) {
    if (!isAdmin) return;
    try {
      await updatePerfilPrueba(perfil, {
        esPrueba: false,
        pruebaHasta: '',
        pruebaExpiraMs: 0,
        activo: true,
      });
      showToast(`¡${perfil.nombreTienda} activada como Licencia Definitiva (${PLANS[perfil.plan].badge})!`);
    } catch {
      showToast('No se pudo convertir la prueba a plan pago.');
    }
  }

  async function handleExtendTrial(perfil: PerfilAcceso, extraDays: number) {
    if (!isAdmin) return;
    try {
      const currentExp =
        perfil.pruebaExpiraMs && perfil.pruebaExpiraMs > Date.now()
          ? perfil.pruebaExpiraMs
          : Date.now();
      const target = new Date(currentExp + extraDays * 24 * 60 * 60 * 1000);
      target.setHours(23, 59, 59, 999);
      await updatePerfilPrueba(perfil, {
        esPrueba: true,
        pruebaHasta: target.toISOString(),
        pruebaExpiraMs: target.getTime(),
        activo: true,
      });
      const label = target.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'short',
      });
      showToast(`Prueba de ${perfil.nombreTienda} extendida +${extraDays}d (hasta ${label})`);
    } catch {
      showToast('No se pudo extender la prueba.');
    }
  }

  async function handleUpdatePerfilPlan(perfil: PerfilAcceso, plan: PlanTier) {
    if (!isAdmin) return;
    try {
      const linked = perfil.rol === 'cajero' ? [] : getLinkedCashierIds(perfil.id);
      await updatePerfilPlan(perfil, plan, linked);
      showToast(`${perfil.nombreTienda} ahora tiene ${PLANS[plan].nombre}`);
    } catch {
      showToast('No se pudo cambiar el plan.');
    }
  }

  async function handleTogglePerfilActivo(perfil: PerfilAcceso) {
    if (!isAdmin) return;
    try {
      await togglePerfilActivo(perfil);
      const label =
        perfil.rol === 'cajero'
          ? `cajero ${perfil.nombrePropietario || perfil.usuario}`
          : perfil.nombreTienda;
      showToast(
        perfil.activo
          ? `Acceso pausado para ${label}`
          : `Acceso reactivado para ${label}`
      );
    } catch {
      showToast('No se pudo actualizar el estado.');
    }
  }

  async function handleDeletePerfil(storeUid: string) {
    if (!isAdmin) return;
    try {
      const target = allProfiles.find((p) => p.id === storeUid);
      const linked = target?.rol === 'cajero' ? [] : getLinkedCashierIds(storeUid);
      await deletePerfilAcceso(storeUid, linked);
      showToast(
        target?.rol === 'cajero'
          ? 'Perfil de cajero eliminado'
          : linked.length > 0
          ? `Tienda y ${linked.length} cajero(s) eliminados`
          : 'Perfil eliminado'
      );
    } catch {
      showToast('No se pudo eliminar el perfil.');
    }
  }

  async function handleLoadDemoData(overrideVertical?: BusinessVertical) {
    if (!user || !isAdmin) return;
    const targetVertical = overrideVertical || adminPreviewVertical;
    const vMeta = getVerticalMeta(targetVertical);
    setLoadingDemo(true);
    try {
      await seedAdminDemoStore(user.uid, targetVertical);
      showToast(
        `¡Demo de 15 días cargada para ${vMeta.emoji} ${vMeta.nombre}! Catálogo, ventas y clientes listos.`
      );
    } catch (err) {
      console.error('Error cargando demo:', err);
      showToast(`No se pudo cargar la demo de ${vMeta.nombreCorto}. Intenta nuevamente.`);
    } finally {
      setLoadingDemo(false);
    }
  }

  async function handleClearDemoData() {
    if (!user || !isAdmin) return;
    setLoadingDemo(true);
    try {
      await clearAdminDemoStore(user.uid);
      showToast('Datos de demostración limpiados en segundos.');
    } catch (err) {
      console.error('Error limpiando demo:', err);
      showToast('No se pudo limpiar la demo. Intenta nuevamente.');
    } finally {
      setLoadingDemo(false);
    }
  }

  function handleLaunchPlanDemo(plan: PlanTier) {
    setAdminPreviewPlan(plan);
    setShowPitchModal(false);
    if (plan === 'basico') {
      setActiveTab('vender');
      showToast('Mostrando Plan Básico: Mostrador rápido + Stock + Fiados WhatsApp');
    } else if (plan === 'pro') {
      setActiveTab('indicadores');
      showToast('Mostrando Plan Pro: Reportes de ventas por categoría, horarios pico y PDF');
    } else {
      setActiveTab('indicadores');
      setShowAiModal(true);
      showToast('Mostrando Plan Top + IA: Coach Comercial en vivo');
    }
  }

  const canUseAiCoach = hasPlanAccess(effectivePlan, 'top') && isOwnerMode;
  const showCreditOrClientsTab = verticalMeta.creditMode !== 'none' || isOwnerMode;

  const mobileTabCount =
    2 + // Vender + Conteo/Insumos
    (showCreditOrClientsTab ? 1 : 0) +
    (isOwnerMode ? 1 : 0) + // Reportes
    (isAdmin && isOwnerMode ? 1 : 0); // Admin
  const mobileNavColsClass = `cols-${mobileTabCount}`;

  // Strict pre-app protection with a single unified tree (no abrupt unmount cut between splash & login)
  if (!authReady || !user) {
    return (
      <LoginHeroGate
        authReady={authReady}
        onStoreLogin={handleStoreLogin}
        onAdminLogin={handleAdminLogin}
        errorMessage={authNotice?.message}
        needsExternalBrowser={authNotice?.needsBrowser}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        {/* Proud Store Identity Stage (Full-width prominence on Mobile & Desktop) */}
        <div className="store-hero-bar">
          <div className="store-hero-inner">
            <div className="store-hero-identity">
              <div className="brand-mark store-hero-emblem" aria-hidden="true">
                <span className="store-hero-emoji">{verticalMeta.emoji}</span>
              </div>
              <div className="store-hero-text">
                <div className="store-hero-kicker">
                  <span>{verticalMeta.nombreCorto}</span>
                  {resolvedTienda.ciudad && <span>· {resolvedTienda.ciudad}</span>}
                </div>
                <h1 className="store-hero-title">
                  {resolvedTienda.nombreNegocio || 'APPTIENDO'}
                </h1>
              </div>
            </div>

            <div className="store-hero-controls">
              <div className="brand-meta-row">
                <span className={`plan-pill tier-${effectivePlan}`}>
                  {effectivePlan === 'top' && <Crown size={10} />}
                  {effectivePlan === 'pro' && <Sparkles size={10} />}
                  {PLANS[effectivePlan].badge}
                </span>
                {user && !isLicensePaused && (
                  isCashierAccount ? (
                    <span
                      className="operador-switch-btn cajero"
                      style={{ cursor: 'default' }}
                      title="Sesión exclusiva de cajero"
                    >
                      <UserCheck size={11} />
                      <span>Cajero: {operador.nombre}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={`operador-switch-btn ${operador.rol}`}
                      onClick={() => setShowOperadorModal(true)}
                      title="Cambiar entre perfil Dueño y Cajero"
                    >
                      {operador.rol === 'dueno' ? (
                        <ShieldCheck size={11} />
                      ) : (
                        <UserCheck size={11} />
                      )}
                      <span>
                        {operador.rol === 'dueno' ? 'Dueño' : `Cajero: ${operador.nombre}`}
                      </span>
                    </button>
                  )
                )}
              </div>

              <div className="topbar-actions">
                {user && !isLicensePaused && (
                  <button
                    type="button"
                    className="btn btn-cierre-quick btn-sm topbar-cierre-btn"
                    onClick={() => setShowCierreModal(true)}
                    title="Confirmar Cierre de Caja y enviar informe al dueño por WhatsApp"
                  >
                    <Lock size={13} />
                    <span className="cierre-label-full">Cerrar Caja</span>
                    <span className="cierre-label-short">Cierre</span>
                  </button>
                )}
                {canUseAiCoach && !isLicensePaused && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm topbar-ai-btn"
                    onClick={() => setShowAiModal(true)}
                    title="Abrir Coach IA APPTIENDO"
                  >
                    <Sparkles size={14} />
                    <span className="ai-label-full">Coach IA</span>
                    <span className="ai-label-short">IA</span>
                  </button>
                )}
                {isOwnerMode && (
                  <button
                    type="button"
                    className="icon-btn"
                    title="Configurar mi negocio, cajeros y caja registradora"
                    aria-label="Configurar mi negocio, cajeros y caja registradora"
                    onClick={() => setShowTiendaModal(true)}
                  >
                    <Settings size={17} />
                  </button>
                )}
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
                    <span className="hide-xs">
                      {user.displayName?.split(' ')[0] ||
                        myAccessProfile?.nombrePropietario?.split(' ')[0] ||
                        myAccessProfile?.usuario ||
                        'Mi negocio'}
                    </span>
                    <LogOut size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="auth-btn"
                    onClick={() => setShowAuthModal(true)}
                  >
                    <LogIn size={15} />
                    <span>Entrar</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Desktop Navigation Strip (Never squeezes the store name!) */}
        <div className="desktop-nav-bar">
          <nav className="desktop-nav" aria-label="Navegación principal">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'vender' ? 'active' : ''}`}
              onClick={() => setActiveTab('vender')}
            >
              <ShoppingBag size={16} />
              {verticalMeta.labels.tabVender}
            </button>
            {showCreditOrClientsTab && (
              <button
                type="button"
                className={`nav-tab ${activeTab === 'fiados' ? 'active' : ''}`}
                onClick={() => setActiveTab('fiados')}
              >
                {verticalMeta.creditMode === 'none' ? (
                  <Users size={16} />
                ) : (
                  <BookOpenCheck size={16} />
                )}
                {verticalMeta.labels.tabFiados}
                {verticalMeta.creditMode !== 'none' && quickStats.deudoresCount > 0 && (
                  <span className="nav-badge">{quickStats.deudoresCount}</span>
                )}
              </button>
            )}
            <button
              type="button"
              className={`nav-tab ${activeTab === 'inventario' ? 'active' : ''}`}
              onClick={() => setActiveTab('inventario')}
            >
              <Boxes size={16} />
              {verticalMeta.labels.tabInventario}
            </button>
            {isOwnerMode && (
              <button
                type="button"
                className={`nav-tab ${activeTab === 'indicadores' ? 'active' : ''}`}
                onClick={() => setActiveTab('indicadores')}
              >
                <BarChart3 size={16} />
                Reportes
              </button>
            )}
            {isAdmin && isOwnerMode && (
              <button
                type="button"
                className={`nav-tab ${activeTab === 'admin' ? 'active' : ''}`}
                onClick={() => setActiveTab('admin')}
              >
                <ShieldCheck size={16} />
                Admin
                {allProfiles.filter((p) => p.rol !== 'cajero').length > 0 && (
                  <span className="nav-badge">
                    {allProfiles.filter((p) => p.rol !== 'cajero').length}
                  </span>
                )}
              </button>
            )}
            {user && !isLicensePaused && (
              <button
                type="button"
                className="nav-tab nav-cierre-tab"
                onClick={() => setShowCierreModal(true)}
                title="Confirmar Cierre de Caja y enviar arqueo por WhatsApp"
              >
                <Lock size={15} />
                Cerrar Caja
              </button>
            )}
          </nav>
        </div>

        {/* Fixed Top Navigation Tabs for Mobile & Tablet */}
        <nav
          className={`mobile-top-nav ${mobileNavColsClass}`}
          aria-label="Navegación rápida superior"
        >
          <button
            type="button"
            className={`mobile-top-tab ${activeTab === 'vender' ? 'active' : ''}`}
            onClick={() => setActiveTab('vender')}
          >
            <ShoppingBag size={15} />
            <span>{verticalMeta.labels.tabVender}</span>
          </button>
          {showCreditOrClientsTab && (
            <button
              type="button"
              className={`mobile-top-tab ${activeTab === 'fiados' ? 'active' : ''}`}
              onClick={() => setActiveTab('fiados')}
            >
              {verticalMeta.creditMode === 'none' ? (
                <Users size={15} />
              ) : (
                <BookOpenCheck size={15} />
              )}
              <span>
                {verticalMeta.labels.tabFiadosMobile}
                {verticalMeta.creditMode !== 'none' && quickStats.deudoresCount > 0
                  ? ` (${quickStats.deudoresCount})`
                  : ''}
              </span>
            </button>
          )}
          <button
            type="button"
            className={`mobile-top-tab ${activeTab === 'inventario' ? 'active' : ''}`}
            onClick={() => setActiveTab('inventario')}
          >
            <Boxes size={15} />
            <span>{verticalMeta.labels.tabInventarioMobile}</span>
          </button>
          {isOwnerMode && (
            <button
              type="button"
              className={`mobile-top-tab ${activeTab === 'indicadores' ? 'active' : ''}`}
              onClick={() => setActiveTab('indicadores')}
            >
              <BarChart3 size={15} />
              <span>Reportes</span>
            </button>
          )}
          {isAdmin && isOwnerMode && (
            <button
              type="button"
              className={`mobile-top-tab ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <ShieldCheck size={15} />
              <span>Admin</span>
            </button>
          )}
        </nav>

        {/* Cajero Mode Strip (Visible when operating as Cashier) */}
        {user && !isLicensePaused && !isOwnerMode && (
          <div className="cajero-mode-bar">
            <div className="admin-demo-inner">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <UserCheck size={15} />
                {isCashierAccount ? 'Cuenta Cajero:' : 'Modo Cajero:'}{' '}
                <strong>{operador.nombre}</strong>
              </span>
              <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="demo-tier-btn manage"
                  onClick={() => setShowCierreModal(true)}
                >
                  🔒 Cerrar Caja y Enviar al Dueño
                </button>
                {!isCashierAccount && (
                  <button
                    type="button"
                    className="demo-tier-btn"
                    onClick={() => setShowOperadorModal(true)}
                  >
                    Cambiar a Dueño (PIN)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Admin Demo Switcher Strip (Only visible to Administrator in Owner mode) */}
        {isAdmin && isOwnerMode && (
          <div className="admin-demo-bar">
            <div className="admin-demo-inner">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <ShieldCheck size={15} />
                Modo Admin · Demo:
              </span>
              <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  aria-label="Tipo de negocio en vista demo"
                  className="demo-vertical-select"
                  value={adminPreviewVertical}
                  onChange={(e) => {
                    const next = e.target.value as BusinessVertical;
                    setAdminPreviewVertical(next);
                    const vm = getVerticalMeta(next);
                    showToast(`Perfil demo cambiado a ${vm.emoji} ${vm.nombre}`);
                  }}
                >
                  {VERTICAL_LIST.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.emoji} {v.nombreCorto}
                    </option>
                  ))}
                </select>
                {(['basico', 'pro', 'top'] as PlanTier[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`demo-tier-btn ${adminPreviewPlan === t ? 'active' : ''}`}
                    onClick={() => setAdminPreviewPlan(t)}
                  >
                    {PLANS[t].badge}
                  </button>
                ))}
                <button
                  type="button"
                  className="demo-tier-btn pitch"
                  onClick={() => setShowPitchModal(true)}
                >
                  Presentar Planes
                </button>
                <button
                  type="button"
                  className="demo-tier-btn manage"
                  disabled={loadingDemo}
                  onClick={() => handleLoadDemoData(adminPreviewVertical)}
                  title={`Cargar datos demo de 15 días para ${verticalMeta.nombre}`}
                >
                  {loadingDemo ? 'Cargando...' : `✨ Demo ${verticalMeta.nombreCorto}`}
                </button>
                {(ventas.length > 0 || inventario.length > 0) && (
                  <button
                    type="button"
                    className="demo-tier-btn"
                    disabled={loadingDemo}
                    onClick={handleClearDemoData}
                  >
                    {loadingDemo ? 'Limpiando...' : 'Limpiar'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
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
              Abrir en el navegador
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      )}

      {authReady && !user && !authNotice && (
        <div className="status-banner info" style={{ padding: '9px 14px', fontSize: '0.8rem' }}>
          <span>
            Modo vista previa · Toca <strong>Entrar</strong> con el usuario y clave de tu tienda para guardar ventas.
          </span>
        </div>
      )}

      {user && !isAdmin && !isLicensePaused && myTrialStatus.isTrial && (
        <div
          className="status-banner info"
          style={{
            padding: '8px 14px',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Clock size={14} />
            <strong>Prueba guiada activa</strong>
            {myTrialStatus.daysLeft > 0
              ? ` · Te quedan ${myTrialStatus.daysLeft} ${myTrialStatus.daysLeft === 1 ? 'día' : 'días'} (hasta ${myTrialStatus.expiresLabel})`
              : ''}
          </span>
          <button
            type="button"
            className="btn btn-wa btn-sm"
            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
            onClick={() =>
              openWhatsapp(
                ADMIN_WHATSAPP,
                `Hola 👋 Estoy usando mi prueba guiada en *APPTIENDO* con *${myAccessProfile?.nombreTienda || 'mi negocio'}* y quiero activar mi plan definitivo.`
              )
            }
          >
            <MessageCircle size={13} />
            Activar plan definitivo
          </button>
        </div>
      )}

      <main className="main-content">
        {isLicensePaused ? (
          <section className="panel" style={{ maxWidth: 540, margin: '40px auto' }}>
            <div className="empty-state" style={{ padding: '42px 24px' }}>
              {myTrialStatus.isExpired ? (
                <Clock size={42} color="var(--brand-emerald)" />
              ) : (
                <ShieldCheck size={40} color="var(--amber)" />
              )}
              <h3>
                {myTrialStatus.isExpired
                  ? 'Tu prueba guiada de APPTIENDO finalizó'
                  : myAccessProfile
                  ? 'Tu licencia de APPTIENDO está pausada'
                  : 'Acceso reservado para negocios verificados'}
              </h3>
              <p>
                {myTrialStatus.isExpired && myAccessProfile ? (
                  <>
                    Tus ventas, inventario y clientes de{' '}
                    <strong>{myAccessProfile.nombreTienda}</strong> siguen guardados y 100%
                    seguros. Activa tu plan definitivo por WhatsApp para continuar sin perder nada.
                  </>
                ) : myAccessProfile ? (
                  <>
                    Comunícate por WhatsApp con el canal oficial para reactivar el acceso de{' '}
                    <strong>{myAccessProfile.nombreTienda}</strong>.
                  </>
                ) : (
                  <>
                    El acceso a APPTIENDO se activa de forma verificada por nuestro equipo oficial.
                    Solicita tu prueba guiada o credenciales por WhatsApp.
                  </>
                )}
              </p>
              <button
                type="button"
                className="btn btn-wa"
                style={{ marginTop: 10 }}
                onClick={() =>
                  openWhatsapp(
                    ADMIN_WHATSAPP,
                    myTrialStatus.isExpired && myAccessProfile
                      ? `Hola 👋 Finalizó mi prueba guiada de *${myAccessProfile.nombreTienda}* (usuario: ${myAccessProfile.usuario}) y quiero activar mi plan definitivo en *APPTIENDO*.`
                      : myAccessProfile
                      ? `Hola 👋 Solicito reactivar la licencia de mi negocio *${myAccessProfile.nombreTienda}* (usuario: ${myAccessProfile.usuario}).`
                      : `Hola 👋 Quiero activar mi acceso en *APPTIENDO*.`
                  )
                }
              >
                <MessageCircle size={16} />
                {myTrialStatus.isExpired ? 'Activar mi plan por WhatsApp' : 'Contactar canal oficial WhatsApp'}
              </button>
            </div>
          </section>
        ) : (
          <>
            {activeTab === 'vender' && (
              <PosView
                vertical={effectiveVertical}
                tienda={resolvedTienda}
                inventario={inventario}
                ventas={ventas}
                clientes={clientes}
                catalogStats={catalogStats}
                staples={staples}
                onCompleteSale={handleCompleteSale}
                savingSale={savingSale}
                operadorNombre={operador.nombre}
                onNotify={(msg) => showToast(msg)}
                onOpenCierreModal={user && !isLicensePaused ? () => setShowCierreModal(true) : undefined}
              />
            )}

            {activeTab === 'fiados' && (
              <div>
                {verticalMeta.creditMode === 'none' ? (
                  <ClientesPromosView
                    vertical={effectiveVertical}
                    plan={effectivePlan}
                    tienda={resolvedTienda}
                    clientes={clientes}
                    ventas={ventas}
                    inventario={inventario}
                    onToggleAceptaPromos={handleToggleClientePromos}
                  />
                ) : (
                  <>
                    {isOwnerMode && (
                      <div className="clientes-subnav" role="tablist" aria-label="Cartera y Base de Clientes">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={fiadosSubTab === 'libreta'}
                          className={`clientes-subnav-btn ${fiadosSubTab === 'libreta' ? 'active' : ''}`}
                          onClick={() => setFiadosSubTab('libreta')}
                        >
                          <BookOpenCheck size={16} />
                          Libreta de {verticalMeta.labels.tabFiados} ({quickStats.deudoresCount})
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={fiadosSubTab === 'clientes'}
                          className={`clientes-subnav-btn ${fiadosSubTab === 'clientes' ? 'active' : ''}`}
                          onClick={() => setFiadosSubTab('clientes')}
                        >
                          <Users size={16} />
                          Base de Clientes y Promos ({clientes.length})
                        </button>
                      </div>
                    )}

                    {!isOwnerMode || fiadosSubTab === 'libreta' ? (
                      <FiadosView
                        vertical={effectiveVertical}
                        tienda={resolvedTienda}
                        clientes={clientes}
                        movimientos={movimientos}
                        onRegisterAbono={handleRegisterAbono}
                        onRegisterManualFiado={handleRegisterManualFiado}
                        onCreateCliente={handleCreateCliente}
                        onMarkReminderSent={handleMarkReminder}
                      />
                    ) : (
                      <ClientesPromosView
                        vertical={effectiveVertical}
                        plan={effectivePlan}
                        tienda={resolvedTienda}
                        clientes={clientes}
                        ventas={ventas}
                        inventario={inventario}
                        onToggleAceptaPromos={handleToggleClientePromos}
                      />
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'inventario' && (
              <InventarioView
                vertical={effectiveVertical}
                inventario={inventario}
                catalogStats={catalogStats}
                onSaveItem={handleSaveInventoryItem}
                onSaveBatch={handleSaveInventoryBatch}
                onAdjustStock={handleAdjustStock}
                onDeleteItem={handleDeleteInventoryItem}
                canDelete={isOwnerMode}
              />
            )}

            {activeTab === 'indicadores' && isOwnerMode && (
              <IndicadoresView
                vertical={effectiveVertical}
                plan={effectivePlan}
                tienda={resolvedTienda}
                ventas={ventas}
                inventario={inventario}
                clientes={clientes}
                movimientos={movimientos}
                cierres={cierres}
                onGoToFiados={() => setActiveTab('fiados')}
                onGoToInventario={() => setActiveTab('inventario')}
                onOpenAiCoach={() => setShowAiModal(true)}
                onOpenCierreModal={() => setShowCierreModal(true)}
                onDeleteTransactions={handleDeleteTransactions}
              />
            )}

            {activeTab === 'admin' && isAdmin && isOwnerMode && (
              <AdminView
                perfiles={allProfiles}
                analyticsDays={analyticsDays}
                analyticsLeads={analyticsLeads}
                previewPlan={adminPreviewPlan}
                onChangePreviewPlan={(p) => {
                  setAdminPreviewPlan(p);
                  showToast(`Vista comercial cambiada a ${PLANS[p].nombre}`);
                }}
                previewVertical={adminPreviewVertical}
                onChangePreviewVertical={(v) => {
                  setAdminPreviewVertical(v);
                  const vm = getVerticalMeta(v);
                  showToast(`Perfil demo cambiado a ${vm.emoji} ${vm.nombre}`);
                }}
                onSavePerfil={handleSavePerfil}
                onUpdatePlan={handleUpdatePerfilPlan}
                onToggleActivo={handleTogglePerfilActivo}
                onConvertTrialToPaid={handleConvertTrialToPaid}
                onExtendTrial={handleExtendTrial}
                onDeletePerfil={handleDeletePerfil}
                onDeleteLead={async (leadId) => {
                  try {
                    await deleteDoc(doc(db, 'analitica_leads', leadId));
                    showToast('Lead eliminado de la lista.');
                  } catch {
                    showToast('No se pudo eliminar el lead.');
                  }
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Floating Coach IA Launcher (Desktop & non-POS views) */}
      {canUseAiCoach && !isLicensePaused && activeTab !== 'vender' && (
        <button
          type="button"
          className="ai-fab"
          onClick={() => setShowAiModal(true)}
          aria-label="Abrir Coach IA APPTIENDO"
        >
          <Sparkles size={20} />
          <span>Coach IA</span>
        </button>
      )}

      {showPitchModal && isAdmin && isOwnerMode && (
        <PitchModal
          onClose={() => setShowPitchModal(false)}
          onLaunchPlanDemo={handleLaunchPlanDemo}
          hasDemoData={ventas.length > 0 || inventario.length > 0}
          loadingDemo={loadingDemo}
          onLoadDemoData={() => handleLoadDemoData(adminPreviewVertical)}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onStoreLogin={handleStoreLogin}
          onAdminLogin={handleAdminLogin}
          errorMessage={authNotice?.message}
          needsExternalBrowser={authNotice?.needsBrowser}
        />
      )}

      {showTiendaModal && isOwnerMode && (
        <TiendaModal
          tienda={resolvedTienda}
          isOnboarding={onboardingTienda}
          onClose={() => {
            setShowTiendaModal(false);
            setOnboardingTienda(false);
          }}
          onSave={handleSaveTienda}
        />
      )}

      {showOperadorModal && user && !isCashierAccount && (
        <OperadorModal
          storeUid={activeStoreUid || user.uid}
          operador={operador}
          nombrePropietario={resolvedTienda.nombrePropietario}
          cajeros={resolvedTienda.cajeros || []}
          pinDueno={resolvedTienda.pinDueno || ''}
          onSelectOperador={handleSelectOperador}
          onOpenSettings={() => setShowTiendaModal(true)}
          onClose={() => setShowOperadorModal(false)}
        />
      )}

      {showCierreModal && user && (
        <CierreCajaModal
          tienda={resolvedTienda}
          operador={operador}
          ventas={ventas}
          movimientos={movimientos}
          clientes={clientes}
          cierres={cierres}
          onConfirmClose={handleConfirmCierreCaja}
          onClose={() => setShowCierreModal(false)}
        />
      )}

      {canUseAiCoach && (
        <TenderoAiModal
          isOpen={showAiModal}
          onClose={() => setShowAiModal(false)}
          context={{
            tienda: resolvedTienda,
            ventas,
            inventario,
            clientes,
            movimientos,
          }}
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
