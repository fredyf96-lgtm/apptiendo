import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  BookOpenCheck,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Flame,
  Inbox,
  Lock,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCheck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type {
  BusinessVertical,
  CartItem,
  CatalogProduct,
  CatalogStats,
  Cliente,
  MetodoPago,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { getVerticalMeta } from '../config/verticals';
import { getSuggestedSellableCatalog } from '../data/verticalCatalogs';
import { formatCOP, formatWhatsappDisplay, normalizeWhatsappCO } from '../utils/format';
import { buildSaleReceiptMessage, openWhatsapp } from '../utils/whatsapp';
import {
  isWebSerialSupported,
  loadCashDrawerSettings,
  printKitchenComanda,
  printThermalReceipt,
  saveCashDrawerSettings,
  triggerCashDrawerKick,
} from '../utils/cashDrawer';
import {
  canNativeSharePdfFiles,
  deliverTicketPdfAndWhatsapp,
  generateSaleTicketPdfBlob,
  sharePreparedTicketNative,
  triggerTicketPdfDownload,
  type PreparedTicketPdf,
} from '../utils/ticketPdf';
import type { RegisterSepareInput } from '../services/storeService';
import { CatalogDrilldown, type DrilldownSelection } from './CatalogDrilldown';

function defaultDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface PosViewProps {
  vertical?: BusinessVertical;
  tienda: TiendaConfig;
  inventario: ProductoInventario[];
  ventas: Venta[];
  clientes: Cliente[];
  staples: CatalogProduct[];
  catalogStats: CatalogStats | null;
  savingSale: boolean;
  operadorNombre?: string;
  onNotify?: (msg: string) => void;
  onOpenCierreModal?: () => void;
  onCompleteSale: (payload: {
    cart: CartItem[];
    metodoPago: MetodoPago;
    existingCustomer: Cliente | null;
    whatsappInput: string;
    customerNameInput: string;
    sendWhatsapp: boolean;
    nota?: string;
    separeInfo?: RegisterSepareInput;
  }) => Promise<{ ok: boolean; saldoFiadoActual?: number; createdAt?: string }>;
}

interface SellableItem extends DrilldownSelection {
  vendidos: number;
  proveedor?: string;
  talla?: string;
  color?: string;
  stockMinimo?: number;
  isFromSales?: boolean;
  isSuggested?: boolean;
}

type OrderServiceType = 'local' | 'llevar' | 'domicilio';

interface OpenTableState {
  cart: CartItem[];
  kitchenNote: string;
  serviceType: OrderServiceType;
  includeTip: boolean;
}

const RESTAURANT_TABLES = [
  { id: 'mesa-1', label: 'Mesa 1' },
  { id: 'mesa-2', label: 'Mesa 2' },
  { id: 'mesa-3', label: 'Mesa 3' },
  { id: 'mesa-4', label: 'Mesa 4' },
  { id: 'mesa-5', label: 'Mesa 5' },
  { id: 'mesa-6', label: 'Mesa 6' },
  { id: 'mesa-7', label: 'Mesa 7' },
  { id: 'mesa-8', label: 'Mesa 8' },
  { id: 'barra', label: 'Barra' },
  { id: 'llevar', label: 'Para llevar' },
];

function nextDailyTurno(storeId: string): number {
  const today = new Date().toISOString().slice(0, 10);
  const key = `apptiendo_turno_${storeId || 'local'}_${today}`;
  try {
    const prev = Number(localStorage.getItem(key) || '0') || 0;
    const next = prev + 1;
    localStorage.setItem(key, String(next));
    return next;
  } catch {
    return 1;
  }
}

function peekDailyTurno(storeId: string): number {
  const today = new Date().toISOString().slice(0, 10);
  const key = `apptiendo_turno_${storeId || 'local'}_${today}`;
  try {
    return (Number(localStorage.getItem(key) || '0') || 0) + 1;
  } catch {
    return 1;
  }
}

export const PosView: React.FC<PosViewProps> = ({
  vertical = 'tienda',
  tienda,
  inventario,
  ventas,
  clientes,
  staples,
  catalogStats,
  savingSale,
  operadorNombre,
  onNotify,
  onOpenCierreModal,
  onCompleteSale,
}) => {
  const vMeta = getVerticalMeta(vertical);
  const storeStorageKey = `apptiendo_tables_${tienda.ownerId || 'guest'}`;

  const [searchText, setSearchText] = useState('');
  const [selectedOwnCat, setSelectedOwnCat] = useState<string>('TODAS');
  const [resultLimit, setResultLimit] = useState(24);
  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Restaurant open tables state (persisted locally per store)
  const [activeTableId, setActiveTableId] = useState<string>('mesa-1');
  const [openTables, setOpenTables] = useState<Record<string, OpenTableState>>(() => {
    try {
      const raw = localStorage.getItem(storeStorageKey);
      if (raw) return JSON.parse(raw) as Record<string, OpenTableState>;
    } catch {
      // ignore storage errors
    }
    return {};
  });

  // Cart & Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [printTicket, setPrintTicket] = useState<boolean>(
    () => loadCashDrawerSettings().autoPrintReceipt
  );
  const [serviceType, setServiceType] = useState<OrderServiceType>('local');
  const [kitchenNote, setKitchenNote] = useState('');
  const [includeTip, setIncludeTip] = useState(false);
  const [separeAbono, setSepareAbono] = useState('');
  const [separeMetodoAbono, setSepareMetodoAbono] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [separeFechaCompromiso, setSepareFechaCompromiso] = useState(() => defaultDateOffset(15));
  const [formError, setFormError] = useState('');

  // Quick manual sale item ("Valor libre")
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [lastTicketPdf, setLastTicketPdf] = useState<PreparedTicketPdf | null>(null);
  const [expandedSearchGroupKey, setExpandedSearchGroupKey] = useState<string | null>(null);

  const canUseWebSerial = isWebSerialSupported();
  const canSharePdf = canNativeSharePdfFiles();
  const isSearching = searchText.trim().length > 0;

  useEffect(() => {
    setExpandedSearchGroupKey(null);
  }, [searchText]);

  // Never allow fiado/separe in Food / Restaurant verticals
  useEffect(() => {
    if (vMeta.creditMode === 'none' && metodoPago === 'fiado') {
      setMetodoPago('efectivo');
    }
  }, [vMeta.creditMode, metodoPago]);

  // Restore active table cart when switching to restaurante or changing table
  useEffect(() => {
    if (!vMeta.hasTables) return;
    const tbl = openTables[activeTableId];
    setCart(tbl?.cart || []);
    setKitchenNote(tbl?.kitchenNote || '');
    setServiceType(
      activeTableId === 'llevar' ? 'llevar' : tbl?.serviceType || 'local'
    );
    setIncludeTip(Boolean(tbl?.includeTip));
    setPriceDrafts({});
    setFormError('');
  }, [activeTableId, vMeta.hasTables]);

  // Persist current cart & notes back into openTables for restaurante
  function syncTableState(
    nextCart: CartItem[],
    nextNote = kitchenNote,
    nextService = serviceType,
    nextTip = includeTip
  ) {
    if (!vMeta.hasTables) return;
    setOpenTables((prev) => {
      const next = { ...prev };
      if (nextCart.length === 0 && !nextNote.trim()) {
        delete next[activeTableId];
      } else {
        next[activeTableId] = {
          cart: nextCart,
          kitchenNote: nextNote,
          serviceType: nextService,
          includeTip: nextTip,
        };
      }
      try {
        localStorage.setItem(storeStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    setResultLimit(24);
  }, [searchText]);

  // Direct text search over 20,000 master catalog (ONLY for Tienda de Barrio)
  useEffect(() => {
    if (!isSearching || !vMeta.usesMasterCatalog) {
      setCatalogResults([]);
      setCatalogTotalMatches(0);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCatalog(true);
      try {
        const params = new URLSearchParams({
          q: searchText.trim(),
          limit: String(resultLimit),
        });
        const res = await fetch(`/api/catalogo/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Error consultando catálogo');
        const data = await res.json();
        setCatalogResults(data.items || []);
        setCatalogTotalMatches(data.total || 0);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setCatalogResults([]);
        }
      } finally {
        setLoadingCatalog(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isSearching, searchText, resultLimit, vMeta.usesMasterCatalog]);

  // Exclude raw kitchen insumos from POS register (only sellable productos & platos)
  const sellableInventario = useMemo(
    () => inventario.filter((inv) => inv.tipoItem !== 'insumo'),
    [inventario]
  );

  // Suggested base catalog items for Moda (36 Bogotá pijamas), Comidas Rápidas (30 platos), Restaurante (28 platos)
  // Always available even before the business counts/saves its own inventory, just like Tienda's master catalog!
  const suggestedSellableItems = useMemo<SellableItem[]>(() => {
    if (vMeta.usesMasterCatalog) return [];
    const rawCatalog = getSuggestedSellableCatalog(vertical);
    if (rawCatalog.length === 0) return [];

    const existingCodes = new Set(sellableInventario.map((i) => i.codigo.toUpperCase()));
    const existingStyleNames = new Set(
      sellableInventario.map((i) => i.nombre.trim().toLowerCase())
    );
    const out: SellableItem[] = [];

    for (const entry of rawCatalog) {
      if (vMeta.hasSizeColorVariants && entry.tallas && entry.tallas.length > 0) {
        // If user already created this exact pijama style in real inventory, don't duplicate suggested variants
        if (existingStyleNames.has(entry.nombre.trim().toLowerCase())) continue;
        for (const sz of entry.tallas) {
          const code = `${entry.codigo}-${sz}`.toUpperCase();
          if (existingCodes.has(code)) continue;
          out.push({
            key: `sug:${code}`,
            codigo: code,
            nombre: entry.nombre,
            marca: '',
            proveedor: '',
            talla: sz,
            color: '',
            categoria: entry.categoria,
            tamano: `Talla ${sz}`,
            precio: entry.precioVenta,
            costo: entry.precioCosto,
            vendidos: 0,
            isFromSales: false,
            isSuggested: true,
          });
        }
      } else {
        if (
          existingCodes.has(entry.codigo.toUpperCase()) ||
          existingStyleNames.has(entry.nombre.trim().toLowerCase())
        ) {
          continue;
        }
        out.push({
          key: `sug:${entry.codigo}`,
          codigo: entry.codigo,
          nombre: entry.nombre,
          marca: '',
          proveedor: '',
          categoria: entry.categoria,
          tamano: entry.tamano,
          precio: entry.precioVenta,
          costo: entry.precioCosto,
          vendidos: 0,
          isFromSales: false,
          isSuggested: true,
        });
      }
    }

    return out;
  }, [vertical, vMeta.usesMasterCatalog, vMeta.hasSizeColorVariants, sellableInventario]);

  // Dynamic Top 6 (strictly 6 across ALL business verticals — fills from suggested staples until real sales grow)
  const top6Items = useMemo<SellableItem[]>(() => {
    const unitsByCode = new Map<string, number>();
    for (const v of ventas) {
      for (const it of v.items || []) {
        unitsByCode.set(it.codigo, (unitsByCode.get(it.codigo) || 0) + it.cantidad);
      }
    }

    const fromInv: SellableItem[] = sellableInventario
      .map((inv) => {
        const sold = Math.max(inv.ventasTotales || 0, unitsByCode.get(inv.codigo) || 0);
        return {
          key: `inv:${inv.id}`,
          codigo: inv.codigo,
          nombre: inv.nombre,
          marca: inv.marca,
          proveedor: inv.proveedor,
          talla: inv.talla,
          color: inv.color,
          categoria: inv.categoria,
          tamano: inv.tamano,
          precio: inv.precioVenta,
          costo: inv.precioCosto,
          vendidos: sold,
          stock: inv.stock,
          stockMinimo: inv.stockMinimo,
          inventarioId: inv.id,
          isFromSales: sold > 0,
        };
      })
      .sort((a, b) => b.vendidos - a.vendidos || a.nombre.localeCompare(b.nombre));

    if (!vMeta.usesMasterCatalog) {
      const combined: SellableItem[] = [...fromInv.slice(0, 6)];
      if (combined.length < 6) {
        const usedNames = new Set(combined.map((c) => c.nombre.toLowerCase()));
        const rawCatalog = getSuggestedSellableCatalog(vertical);
        const prioritized = [
          ...rawCatalog.filter((r) => r.starter),
          ...rawCatalog.filter((r) => !r.starter),
        ];
        for (const entry of prioritized) {
          if (combined.length >= 6) break;
          if (usedNames.has(entry.nombre.toLowerCase())) continue;
          usedNames.add(entry.nombre.toLowerCase());
          const defaultSize = entry.tallas?.includes('M')
            ? 'M'
            : entry.tallas?.[0];
          const code = defaultSize ? `${entry.codigo}-${defaultSize}` : entry.codigo;
          combined.push({
            key: `sug:${code}`,
            codigo: code,
            nombre: entry.nombre,
            marca: '',
            proveedor: '',
            talla: defaultSize,
            categoria: entry.categoria,
            tamano: defaultSize ? `Talla ${defaultSize}` : entry.tamano,
            precio: entry.precioVenta,
            costo: entry.precioCosto,
            vendidos: 0,
            isFromSales: false,
            isSuggested: true,
          });
        }
      }
      return combined.slice(0, 6);
    }

    const usedCodes = new Set(fromInv.map((i) => i.codigo));
    const combined: SellableItem[] = [...fromInv];

    for (const st of staples) {
      if (combined.length >= 6) break;
      if (usedCodes.has(st.id)) continue;
      usedCodes.add(st.id);
      combined.push({
        key: `cat:${st.id}`,
        codigo: st.id,
        nombre: st.nombre,
        marca: st.marca,
        categoria: st.categoria,
        tamano: st.tamano,
        precio: st.precio,
        costo: Math.round(st.precio * 0.78),
        vendidos: 0,
        isFromSales: false,
      });
    }

    return combined.slice(0, 6);
  }, [sellableInventario, ventas, staples, vMeta.usesMasterCatalog, vertical]);

  // Combined sellable catalog (real store inventory first + vertical suggested base items)
  const mergedNonMasterItems = useMemo<SellableItem[]>(() => {
    if (vMeta.usesMasterCatalog) return [];
    const realItems: SellableItem[] = sellableInventario
      .slice()
      .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0) || a.nombre.localeCompare(b.nombre))
      .map((inv) => ({
        key: `inv:${inv.id}`,
        codigo: inv.codigo,
        nombre: inv.nombre,
        marca: inv.marca,
        proveedor: inv.proveedor,
        talla: inv.talla,
        color: inv.color,
        categoria: inv.categoria,
        tamano: inv.tamano,
        precio: inv.precioVenta,
        costo: inv.precioCosto,
        vendidos: inv.ventasTotales || 0,
        stock: inv.stock,
        stockMinimo: inv.stockMinimo,
        inventarioId: inv.id,
        isFromSales: (inv.ventasTotales || 0) > 0,
        isSuggested: false,
      }));
    return [...realItems, ...suggestedSellableItems];
  }, [vMeta.usesMasterCatalog, sellableInventario, suggestedSellableItems]);

  // Reset category filter if vertical changes
  useEffect(() => {
    setSelectedOwnCat('TODAS');
  }, [vertical]);

  // Own-business + suggested catalog categories (Moda, Comidas Rápidas, Restaurante)
  const ownCatalogCategories = useMemo(() => {
    const counts = new Map<string, number>();
    if (vMeta.hasSizeColorVariants) {
      // Count distinct styles per category so badges show e.g. "PIJAMAS TÉRMICAS (10)" instead of 40 size SKUs
      const styleSets = new Map<string, Set<string>>();
      for (const item of mergedNonMasterItems) {
        const cat = (item.categoria || 'OTROS').toUpperCase();
        if (!styleSets.has(cat)) styleSets.set(cat, new Set());
        styleSets.get(cat)!.add(`${item.nombre.toLowerCase()}||${(item.color || '').toLowerCase()}`);
      }
      for (const [cat, set] of styleSets.entries()) {
        counts.set(cat, set.size);
      }
    } else {
      for (const item of mergedNonMasterItems) {
        const cat = (item.categoria || 'OTROS').toUpperCase();
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }
    const ordered: { name: string; count: number }[] = [];
    for (const c of vMeta.categories) {
      const cnt = counts.get(c) || 0;
      if (cnt > 0) {
        ordered.push({ name: c, count: cnt });
        counts.delete(c);
      }
    }
    for (const [name, count] of counts.entries()) {
      ordered.push({ name, count });
    }
    return ordered;
  }, [mergedNonMasterItems, vMeta.categories, vMeta.hasSizeColorVariants]);

  const ownCatalogItems = useMemo<SellableItem[]>(() => {
    return mergedNonMasterItems.filter((item) =>
      selectedOwnCat === 'TODAS'
        ? true
        : (item.categoria || 'OTROS').toUpperCase() === selectedOwnCat
    );
  }, [mergedNonMasterItems, selectedOwnCat]);

  // Helper: unify Moda/Pijamas items by reference (nombre + color + marca) with sorted sizes
  const groupModaSellableItems = (items: SellableItem[]) => {
    const map = new Map<
      string,
      {
        groupKey: string;
        nombre: string;
        marca: string;
        proveedor: string;
        color: string;
        categoria: string;
        precio: number;
        totalStock: number;
        hasRealStock: boolean;
        isSuggested: boolean;
        variants: { size: string; item: SellableItem }[];
        seenSizes: Set<string>;
      }
    >();
    const sizeOrder = [
      '4', '6', '8', '10', '12', '14', '16',
      'XS', 'S', 'M', 'L', 'XL', 'XXL', 'ÚNICA',
      '35', '36', '37', '38', '39', '40', '41',
    ];
    for (const item of items) {
      const size =
        item.talla?.trim() ||
        item.tamano.match(/talla\s+([A-Za-z0-9/]+)/i)?.[1]?.toUpperCase() ||
        item.tamano ||
        'Única';
      const color =
        item.color?.trim() ||
        (item.tamano.includes('·') ? item.tamano.split('·')[1].trim() : '');
      const groupKey = `${item.nombre.toLowerCase()}||${color.toLowerCase()}||${(item.marca || '').toLowerCase()}`;
      const sizeKey = size.toUpperCase();
      const existing = map.get(groupKey);
      if (existing) {
        // Prefer real inventory variant over suggested if both share the exact same size
        if (existing.seenSizes.has(sizeKey)) continue;
        existing.seenSizes.add(sizeKey);
        existing.variants.push({ size, item });
        if (!item.isSuggested) {
          existing.isSuggested = false;
          existing.hasRealStock = true;
          existing.totalStock += item.stock ?? 0;
        }
      } else {
        const isSug = Boolean(item.isSuggested);
        map.set(groupKey, {
          groupKey,
          nombre: item.nombre,
          marca: (item.marca || '').trim(),
          proveedor: item.proveedor || '',
          color,
          categoria: item.categoria,
          precio: item.precio,
          totalStock: isSug ? 0 : item.stock ?? 0,
          hasRealStock: !isSug,
          isSuggested: isSug,
          variants: [{ size, item }],
          seenSizes: new Set([sizeKey]),
        });
      }
    }
    return Array.from(map.values()).map((g) => ({
      groupKey: g.groupKey,
      nombre: g.nombre,
      marca: g.marca,
      proveedor: g.proveedor,
      color: g.color,
      categoria: g.categoria,
      precio: g.precio,
      totalStock: g.totalStock,
      hasRealStock: g.hasRealStock,
      isSuggested: g.isSuggested,
      variants: g.variants.sort((a, b) => {
        const ia = sizeOrder.indexOf(a.size.toUpperCase());
        const ib = sizeOrder.indexOf(b.size.toUpperCase());
        if (ia >= 0 && ib >= 0) return ia - ib;
        return a.size.localeCompare(b.size);
      }),
    }));
  };

  // Grouped styles with 1-tap size chips for Moda / Pijamas POS
  const modaPosStyleGroups = useMemo(() => {
    if (!vMeta.hasSizeColorVariants) return [];
    return groupModaSellableItems(ownCatalogItems);
  }, [vMeta.hasSizeColorVariants, ownCatalogItems]);

  // Text search combined results (includes real inventory + master catalog for Tienda OR vertical suggested base catalog)
  const textSearchItems = useMemo<SellableItem[]>(() => {
    if (!isSearching) return [];
    const q = searchText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const matchedInv: SellableItem[] = sellableInventario
      .filter((item) => {
        const hay = `${item.nombre} ${item.marca} ${item.proveedor || ''} ${item.codigo} ${item.categoria} ${item.tamano} ${item.talla || ''} ${item.color || ''}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return q.split(/\s+/).every((tok) => hay.includes(tok));
      })
      .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0))
      .map((inv) => ({
        key: `inv:${inv.id}`,
        codigo: inv.codigo,
        nombre: inv.nombre,
        marca: inv.marca,
        proveedor: inv.proveedor,
        talla: inv.talla,
        color: inv.color,
        categoria: inv.categoria,
        tamano: inv.tamano,
        precio: inv.precioVenta,
        costo: inv.precioCosto,
        vendidos: inv.ventasTotales || 0,
        stock: inv.stock,
        stockMinimo: inv.stockMinimo,
        inventarioId: inv.id,
        isFromSales: (inv.ventasTotales || 0) > 0,
      }));

    if (!vMeta.usesMasterCatalog) {
      const matchedSuggested = suggestedSellableItems.filter((item) => {
        const hay = `${item.nombre} ${item.categoria} ${item.tamano} ${item.talla || ''} ${item.codigo}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return q.split(/\s+/).every((tok) => hay.includes(tok));
      });
      // Keep full size sets for Moda before grouping by reference
      const limit = vMeta.hasSizeColorVariants ? 250 : 60;
      return [...matchedInv, ...matchedSuggested].slice(0, limit);
    }

    const invCodes = new Set(matchedInv.map((i) => i.codigo));
    const matchedCat: SellableItem[] = catalogResults
      .filter((p) => !invCodes.has(p.id))
      .map((p) => ({
        key: `cat:${p.id}`,
        codigo: p.id,
        nombre: p.nombre,
        marca: p.marca,
        categoria: p.categoria,
        tamano: p.tamano,
        precio: p.precio || 0,
        costo: Math.round((p.precio || 0) * 0.78),
        vendidos: 0,
      }));

    return [...matchedInv, ...matchedCat];
  }, [
    isSearching,
    searchText,
    sellableInventario,
    catalogResults,
    vMeta.usesMasterCatalog,
    vMeta.hasSizeColorVariants,
    suggestedSellableItems,
  ]);

  const searchModaGroups = useMemo(() => {
    if (!isSearching || !vMeta.hasSizeColorVariants) return [];
    return groupModaSellableItems(textSearchItems);
  }, [isSearching, vMeta.hasSizeColorVariants, textSearchItems]);

  const cartQtyByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      map.set(c.key, c.cantidad);
    }
    return map;
  }, [cart]);

  const normalizedPhone = normalizeWhatsappCO(whatsappInput);
  const matchedCustomer = useMemo(() => {
    if (normalizedPhone.length < 7) return null;
    return (
      clientes.find(
        (c) =>
          c.whatsapp === normalizedPhone ||
          c.whatsapp.endsWith(normalizedPhone) ||
          normalizedPhone.endsWith(c.whatsapp)
      ) || null
    );
  }, [clientes, normalizedPhone]);

  const cartSubtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.precioUnitario * item.cantidad, 0),
    [cart]
  );

  const tipAmount = useMemo(
    () => (vMeta.hasTables && includeTip ? Math.round(cartSubtotal * 0.1) : 0),
    [vMeta.hasTables, includeTip, cartSubtotal]
  );

  const cartTotal = cartSubtotal + tipAmount;

  const totalUnits = useMemo(
    () => cart.reduce((acc, item) => acc + item.cantidad, 0),
    [cart]
  );

  const activeTableLabel = useMemo(() => {
    if (!vMeta.hasTables) return '';
    return RESTAURANT_TABLES.find((t) => t.id === activeTableId)?.label || 'Mesa 1';
  }, [vMeta.hasTables, activeTableId]);

  function updateCart(updater: (prev: CartItem[]) => CartItem[]) {
    setCart((prev) => {
      const next = updater(prev);
      syncTableState(next);
      return next;
    });
  }

  function addItemToCart(
    item: DrilldownSelection & { proveedor?: string; talla?: string; color?: string }
  ) {
    setFormError('');
    const displayName =
      vMeta.hasSizeColorVariants && item.tamano && !item.nombre.includes(item.tamano)
        ? `${item.nombre} (${item.tamano})`
        : item.nombre;

    updateCart((prev) => {
      const idx = prev.findIndex((i) => i.key === item.key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], cantidad: copy[idx].cantidad + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key: item.key,
          codigo: item.codigo,
          nombre: displayName,
          marca: item.marca,
          proveedor: item.proveedor,
          talla: item.talla,
          color: item.color,
          categoria: item.categoria,
          tamano: item.tamano,
          precioUnitario: item.precio,
          precioSugerido: item.precio,
          costoUnitario: item.costo,
          cantidad: 1,
          inventarioId: item.inventarioId,
          stockActual: item.stock,
        },
      ];
    });
  }

  function handleAddQuickManual(e: React.FormEvent) {
    e.preventDefault();
    const price = Math.round(Number(quickPrice) || 0);
    if (!quickName.trim() || price <= 0) return;
    const code = `RAP-${Date.now().toString().slice(-5)}`;
    updateCart((prev) => [
      ...prev,
      {
        key: `manual:${code}`,
        codigo: code,
        nombre: quickName.trim().slice(0, 120),
        marca: tienda.nombreNegocio || 'Local',
        categoria: vMeta.categories[0] || 'GENERAL',
        tamano: '',
        precioUnitario: price,
        precioSugerido: price,
        costoUnitario: Math.round(price * 0.78),
        cantidad: 1,
      },
    ]);
    setQuickName('');
    setQuickPrice('');
    setShowQuickAdd(false);
  }

  function updateQty(key: string, delta: number) {
    updateCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, cantidad: item.cantidad + delta } : item
        )
        .filter((item) => item.cantidad > 0)
    );
  }

  function handlePriceDraftChange(key: string, rawValue: string) {
    const digitsOnly = rawValue.replace(/[^\d]/g, '').slice(0, 8);
    setPriceDrafts((prev) => ({ ...prev, [key]: digitsOnly }));
    const parsed = digitsOnly === '' ? 0 : Math.max(0, Math.round(Number(digitsOnly) || 0));
    updateCart((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, precioUnitario: parsed } : item
      )
    );
  }

  function handlePriceDraftBlur(item: CartItem) {
    const draft = priceDrafts[item.key];
    if (draft === '' && typeof item.precioSugerido === 'number' && item.precioSugerido > 0) {
      updateCart((prev) =>
        prev.map((c) =>
          c.key === item.key ? { ...c, precioUnitario: item.precioSugerido! } : c
        )
      );
    }
    setPriceDrafts((prev) => {
      if (!(item.key in prev)) return prev;
      const next = { ...prev };
      delete next[item.key];
      return next;
    });
  }

  function restoreSuggestedPrice(item: CartItem) {
    const suggested = item.precioSugerido ?? item.precioUnitario;
    setPriceDrafts((prev) => {
      if (!(item.key in prev)) return prev;
      const next = { ...prev };
      delete next[item.key];
      return next;
    });
    updateCart((prev) =>
      prev.map((c) =>
        c.key === item.key ? { ...c, precioUnitario: suggested } : c
      )
    );
  }

  function handleClearCurrentCart() {
    updateCart(() => []);
    setPriceDrafts({});
    setKitchenNote('');
    setIncludeTip(false);
    syncTableState([], '', serviceType, false);
  }

  async function handleManualOpenDrawer() {
    const res = await triggerCashDrawerKick();
    onNotify?.(res.ok ? '💵 Cajón monedero abierto' : res.message);
  }

  function handleSendKitchenComanda() {
    if (cart.length === 0) return;
    const turno = peekDailyTurno(tienda.ownerId);
    const serviceLabel =
      serviceType === 'local'
        ? 'EN LOCAL'
        : serviceType === 'llevar'
        ? 'PARA LLEVAR'
        : 'DOMICILIO';
    const ok = printKitchenComanda({
      tienda,
      items: cart.map((c) => ({ nombre: c.nombre, cantidad: c.cantidad })),
      turnoNumero: turno,
      tipoPedido: serviceLabel,
      mesaLabel: vMeta.hasTables ? `${activeTableLabel} · ${serviceLabel}` : serviceLabel,
      notaCocina: kitchenNote.trim(),
      operadorNombre,
    });
    if (!ok) {
      onNotify?.('Permite ventanas emergentes en tu navegador para imprimir la comanda.');
    }
  }

  async function handleCheckout() {
    setFormError('');
    if (cart.length === 0) {
      setFormError('Toca al menos un producto para cobrar.');
      return;
    }
    if (cart.some((i) => i.precioUnitario <= 0)) {
      setFormError('Revisa que todos los productos tengan un precio mayor a $0.');
      return;
    }
    const effectiveMetodo: MetodoPago =
      vMeta.creditMode === 'none' && metodoPago === 'fiado' ? 'efectivo' : metodoPago;

    if (effectiveMetodo === 'fiado' && normalizedPhone.length < 7) {
      setFormError(
        `Para registrar un ${vMeta.labels.fiadoSingular || 'crédito'}, escribe el WhatsApp del cliente.`
      );
      return;
    }

    const isStructuredSepare = effectiveMetodo === 'fiado' && vMeta.creditMode === 'separe';
    const cleanSepareAbonoNum = Number(String(separeAbono || '').replace(/[^\d]/g, '')) || 0;
    const parsedSepareAbono = isStructuredSepare
      ? Math.min(cartTotal, Math.max(0, Math.round(cleanSepareAbonoNum)))
      : 0;
    if (isStructuredSepare && !separeFechaCompromiso) {
      setFormError('Indica la fecha compromiso para pagar el total del Plan Separe.');
      return;
    }

    const finalCart: CartItem[] =
      tipAmount > 0
        ? [
            ...cart,
            {
              key: `propina:${Date.now()}`,
              codigo: 'PROPINA',
              nombre: 'Propina voluntaria (10%)',
              marca: 'Servicio',
              categoria: 'SERVICIO',
              tamano: '',
              precioUnitario: tipAmount,
              precioSugerido: tipAmount,
              costoUnitario: tipAmount,
              cantidad: 1,
            },
          ]
        : cart;

    let turnoNum: number | undefined;
    const noteParts: string[] = [];
    if (vMeta.hasTables) noteParts.push(activeTableLabel);
    if (vMeta.hasKitchenOrders) {
      turnoNum = nextDailyTurno(tienda.ownerId);
      noteParts.push(`Turno #${String(turnoNum).padStart(2, '0')}`);
      noteParts.push(
        serviceType === 'local'
          ? 'En local'
          : serviceType === 'llevar'
          ? 'Para llevar'
          : 'Domicilio'
      );
      if (kitchenNote.trim()) noteParts.push(kitchenNote.trim());
    }
    if (isStructuredSepare) {
      noteParts.push(
        `Plan Separe · Separó ${formatCOP(parsedSepareAbono)} · Compromiso ${separeFechaCompromiso}`
      );
    }
    const saleNote = noteParts.join(' · ').slice(0, 200);
    const productoResumen = finalCart
      .map((c) => `${c.cantidad}x ${c.nombre}`)
      .join(', ')
      .slice(0, 200);

    const separePayload: RegisterSepareInput | undefined = isStructuredSepare
      ? {
          productoResumen,
          abonoInicial: parsedSepareAbono,
          metodoAbono: separeMetodoAbono,
          fechaCompromiso: separeFechaCompromiso,
        }
      : undefined;

    const shouldSendWhatsapp = (sendWhatsapp || isStructuredSepare) && normalizedPhone.length >= 7;

    const res = await onCompleteSale({
      cart: finalCart,
      metodoPago: effectiveMetodo,
      existingCustomer: matchedCustomer,
      whatsappInput,
      customerNameInput,
      sendWhatsapp: shouldSendWhatsapp,
      nota: saleNote,
      separeInfo: separePayload,
    });

    if (res.ok) {
      // 1. Auto-kick PC Cash Drawer when payment is Efectivo (or Separe initial deposit in Efectivo)
      const hw = loadCashDrawerSettings();
      const receivesCashNow =
        effectiveMetodo === 'efectivo' ||
        (isStructuredSepare && parsedSepareAbono > 0 && separeMetodoAbono === 'efectivo');
      if (receivesCashNow && hw.autoOpenOnCash && canUseWebSerial) {
        triggerCashDrawerKick().then((kick) => {
          if (kick.ok) {
            onNotify?.('💵 Cobro en efectivo registrado · Cajón abierto');
          }
        });
      }

      const saleItems = finalCart.map((c) => ({
        codigo: c.codigo,
        nombre: c.nombre,
        marca: c.marca,
        proveedor: c.proveedor,
        talla: c.talla,
        cantidad: c.cantidad,
        precioUnitario: c.precioUnitario,
        costoUnitario: c.costoUnitario,
        subtotal: c.precioUnitario * c.cantidad,
      }));

      // 2. Optional 58/80mm thermal receipt print
      if (printTicket) {
        printThermalReceipt({
          tienda,
          items: saleItems,
          total: cartTotal,
          metodoPago: effectiveMetodo,
          clienteNombre: matchedCustomer?.nombre || customerNameInput.trim() || undefined,
          operadorNombre,
          nota: saleNote || undefined,
          turnoNumero: turnoNum,
          mesaLabel: vMeta.hasTables ? activeTableLabel : undefined,
          fechaIso: res.createdAt || new Date().toISOString(),
        });
      }

      // 3. WhatsApp receipt + 80mm Ticket PDF (always sent on Plan Separe!)
      if (shouldSendWhatsapp) {
        const clienteLabel =
          matchedCustomer?.nombre || customerNameInput.trim() || 'Cliente';
        const saleDateIso = res.createdAt || new Date().toISOString();
        const saldoSepareRestante = Math.max(0, cartTotal - parsedSepareAbono);
        const separeTicketInfo = isStructuredSepare
          ? {
              producto: productoResumen,
              totalPrenda: cartTotal,
              abonoInicial: parsedSepareAbono,
              saldoRestante: res.saldoFiadoActual ?? saldoSepareRestante,
              fechaCompromiso: separeFechaCompromiso,
            }
          : undefined;
        const msg = buildSaleReceiptMessage({
          tienda,
          clienteNombre: clienteLabel,
          items: saleItems,
          total: cartTotal,
          metodoPago: effectiveMetodo,
          saldoFiadoActual: res.saldoFiadoActual,
          separeInfo: separeTicketInfo,
          fechaIso: saleDateIso,
          operadorNombre,
          includePdfNote: true,
        });
        try {
          const { blob, filename } = await generateSaleTicketPdfBlob({
            tienda,
            clienteNombre: clienteLabel,
            clienteWhatsapp: normalizedPhone,
            items: saleItems,
            total: cartTotal,
            metodoPago: effectiveMetodo,
            saldoFiadoActual: res.saldoFiadoActual,
            separeInfo: separeTicketInfo,
            fechaIso: saleDateIso,
            operadorNombre,
            nota: saleNote || undefined,
            turnoNumero: turnoNum,
            mesaLabel: vMeta.hasTables ? activeTableLabel : undefined,
          });
          const delivered = await deliverTicketPdfAndWhatsapp({
            blob,
            filename,
            title: `${isStructuredSepare ? 'Plan Separe' : 'Ticket de compra'} · ${tienda.nombreNegocio || 'APPTIENDO'}`,
            phone: normalizedPhone,
            message: msg,
            summaryLabel: `${clienteLabel} · ${formatCOP(cartTotal)}`,
            tryNativeFirst: true,
          });
          setLastTicketPdf(delivered.prepared);
          onNotify?.(
            delivered.mode === 'shared_native'
              ? '📄 Ticket PDF y mensaje listos para compartir por WhatsApp'
              : '📄 Ticket PDF descargado y WhatsApp abierto — adjúntalo en el chat'
          );
        } catch {
          openWhatsapp(normalizedPhone, msg);
        }
      }

      setCart([]);
      setPriceDrafts({});
      setWhatsappInput('');
      setCustomerNameInput('');
      setKitchenNote('');
      setIncludeTip(false);
      setSepareAbono('');
      setSepareMetodoAbono('efectivo');
      setSepareFechaCompromiso(defaultDateOffset(15));
      setMetodoPago('efectivo');
      setMobileCartOpen(false);
      syncTableState([], '', serviceType, false);
    }
  }

  const renderProductTile = (item: SellableItem, rank?: number) => {
    const inCartQty = cartQtyByKey.get(item.key) || 0;
    const isLow =
      typeof item.stock === 'number' &&
      typeof item.stockMinimo === 'number' &&
      item.stock <= item.stockMinimo;

    return (
      <div
        key={item.key}
        role="button"
        tabIndex={0}
        className={`register-tile ${inCartQty > 0 ? 'in-cart' : ''}`}
        onClick={() => addItemToCart(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            addItemToCart(item);
          }
        }}
      >
        <div className="register-tile-top">
          {typeof rank === 'number' ? (
            <span className="register-rank">#{rank}</span>
          ) : (
            <span className="register-brand-tag">{item.marca || item.categoria}</span>
          )}
          {inCartQty > 0 ? (
            <span className="register-qty-badge">
              <Check size={12} /> {inCartQty}
            </span>
          ) : isLow ? (
            <span className="stock-pill low">Quedan {item.stock}</span>
          ) : item.isSuggested ? (
            <span className="suggested-pill">Sugerido</span>
          ) : null}
        </div>

        <div className="register-tile-name">{item.nombre}</div>

        <div className="register-tile-sub">
          {vMeta.hasSizeColorVariants && item.tamano ? (
            <span className="moda-variant-pill">{item.tamano}</span>
          ) : (
            [item.marca, item.tamano].filter(Boolean).join(' · ')
          )}
        </div>

        <div className="register-tile-foot">
          <span className="register-tile-price tabular">{formatCOP(item.precio)}</span>
          {inCartQty > 0 ? (
            <div
              className="register-tile-stepper"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="register-step-btn minus"
                aria-label={`Restar 1 ${item.nombre}`}
                onClick={() => updateQty(item.key, -1)}
              >
                <Minus size={14} />
              </button>
              <span className="register-step-qty tabular">{inCartQty}</span>
              <button
                type="button"
                className="register-step-btn plus"
                aria-label={`Sumar 1 ${item.nombre}`}
                onClick={() => addItemToCart(item)}
              >
                <Plus size={14} />
              </button>
            </div>
          ) : (
            <span className="register-add-btn" aria-hidden="true">
              <Plus size={18} />
            </span>
          )}
        </div>
      </div>
    );
  };

  const renderCheckoutBody = () => (
    <>
      {cart.length === 0 ? (
        <div className="empty-state" style={{ padding: '24px 12px' }}>
          <ShoppingBag size={32} />
          <h3>
            {vMeta.hasTables ? `${activeTableLabel} libre` : 'La cuenta está vacía'}
          </h3>
          <p>
            {vMeta.usesMasterCatalog
              ? 'Toca un producto del Top 6, busca arriba o elige en 3 clics por categoría.'
              : 'Toca cualquier producto de tu catálogo o busca arriba para sumar a la cuenta.'}
          </p>
        </div>
      ) : (
        <div className="cart-list">
          {cart.map((item) => {
            const suggested = item.precioSugerido ?? item.precioUnitario;
            const isModified = suggested > 0 && item.precioUnitario !== suggested;
            const inputValue =
              item.key in priceDrafts
                ? priceDrafts[item.key]
                : item.precioUnitario > 0
                ? String(item.precioUnitario)
                : '';

            return (
              <div key={item.key} className="cart-row">
                <div className="cart-row-info">
                  <div className="cart-row-name" title={item.nombre}>
                    {item.nombre}
                  </div>
                  <div className="cart-row-sub">
                    <label
                      className={`cart-price-edit-wrap ${isModified ? 'modified' : ''}`}
                      title="Precio sugerido · toca el valor para modificar"
                    >
                      <span className="cart-price-currency">$</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="price-inline-input tabular"
                        value={inputValue}
                        placeholder={suggested > 0 ? String(suggested) : '0'}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => handlePriceDraftChange(item.key, e.target.value)}
                        onBlur={() => handlePriceDraftBlur(item)}
                        aria-label={`Precio de ${item.nombre}`}
                      />
                      <Pencil size={11} className="cart-price-pencil" aria-hidden="true" />
                    </label>
                    <span
                      className="tabular"
                      style={{ fontWeight: 800, color: 'var(--ink-primary)' }}
                    >
                      = {formatCOP(item.precioUnitario * item.cantidad)}
                    </span>
                  </div>
                  <div className={`cart-price-hint ${isModified ? 'modified' : ''}`}>
                    {isModified ? (
                      <>
                        <span>Valor modificado · sugerido {formatCOP(suggested)}</span>
                        <button
                          type="button"
                          className="cart-price-reset-btn"
                          onClick={() => restoreSuggestedPrice(item)}
                        >
                          <RotateCcw size={10} />
                          Restaurar
                        </button>
                      </>
                    ) : (
                      <span>Precio sugerido · toca el valor para modificar</span>
                    )}
                  </div>
                </div>
                <div className="qty-control">
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => updateQty(item.key, -1)}
                    aria-label="Restar uno"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="qty-val tabular">{item.cantidad}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => updateQty(item.key, 1)}
                    aria-label="Sumar uno"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Kitchen Orders & Service Type (Comidas Rápidas & Restaurante) */}
      {vMeta.hasKitchenOrders && (
        <div className="kitchen-order-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <ChefHat size={14} color="var(--brand-emerald)" />
              Pedido y Cocina · Turno #{String(peekDailyTurno(tienda.ownerId)).padStart(2, '0')}
            </span>
            {cart.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '4px 9px', fontSize: '0.73rem' }}
                onClick={handleSendKitchenComanda}
              >
                <Printer size={12} />
                Comanda
              </button>
            )}
          </div>

          <div className="service-type-row">
            {(
              [
                { id: 'local', label: '🪑 En local' },
                { id: 'llevar', label: '🛍️ Llevar' },
                { id: 'domicilio', label: '🛵 Domicilio' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip ${serviceType === opt.id ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center', fontSize: '0.74rem', padding: '6px 6px' }}
                onClick={() => {
                  setServiceType(opt.id);
                  syncTableState(cart, kitchenNote, opt.id, includeTip);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            className="input"
            style={{ marginTop: 7, fontSize: '0.8rem', padding: '7px 10px' }}
            placeholder="Nota cocina (ej: sin cebolla, salsa aparte, término medio...)"
            value={kitchenNote}
            onChange={(e) => {
              setKitchenNote(e.target.value);
              syncTableState(cart, e.target.value, serviceType, includeTip);
            }}
            maxLength={140}
          />

          {vMeta.hasTables && cartSubtotal > 0 && (
            <label
              className="wa-toggle"
              style={{
                marginTop: 7,
                marginBottom: 0,
                padding: '7px 10px',
                background: '#fff',
                borderColor: 'var(--border-subtle)',
                color: 'var(--ink-primary)',
              }}
            >
              <span style={{ fontSize: '0.76rem' }}>
                Propina voluntaria 10% (+{formatCOP(Math.round(cartSubtotal * 0.1))})
              </span>
              <input
                type="checkbox"
                checked={includeTip}
                onChange={(e) => {
                  setIncludeTip(e.target.checked);
                  syncTableState(cart, kitchenNote, serviceType, e.target.checked);
                }}
              />
            </label>
          )}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <div
          style={{
            fontSize: '0.78rem',
            fontWeight: 800,
            color: 'var(--ink-secondary)',
            marginBottom: 6,
          }}
        >
          ¿Cómo paga el cliente?
        </div>
        <div
          className="method-grid"
          style={{
            margin: '0 0 12px',
            gridTemplateColumns:
              vMeta.creditMode === 'none' ? 'repeat(2, minmax(0, 1fr))' : undefined,
          }}
          role="radiogroup"
          aria-label="Forma de pago"
        >
          <button
            type="button"
            className={`method-btn efectivo ${metodoPago === 'efectivo' ? 'active' : ''}`}
            onClick={() => setMetodoPago('efectivo')}
          >
            <Banknote size={20} />
            Efectivo
          </button>
          <button
            type="button"
            className={`method-btn transferencia ${metodoPago === 'transferencia' ? 'active' : ''}`}
            onClick={() => setMetodoPago('transferencia')}
          >
            <Smartphone size={20} />
            Nequi / Transf.
          </button>
          {vMeta.creditMode !== 'none' && (
            <button
              type="button"
              className={`method-btn fiado ${metodoPago === 'fiado' ? 'active' : ''}`}
              onClick={() => {
                setMetodoPago('fiado');
              }}
            >
              <BookOpenCheck size={20} />
              {vMeta.labels.fiadoMethod}
            </button>
          )}
        </div>

        {/* Structured Plan Separe panel (Moda, Ropa y Pijamas) */}
        {vMeta.creditMode === 'separe' && metodoPago === 'fiado' && (
          <div className="separe-checkout-box">
            <div className="separe-checkout-title">
              <BookOpenCheck size={15} />
              Estructura del Plan Separe
            </div>

            {cart.length > 0 && (
              <div className="separe-summary-line">
                <span>Prenda(s) a separar:</span>
                <strong>{cart.map((c) => `${c.cantidad}x ${c.nombre}`).join(', ')}</strong>
              </div>
            )}

            <div className="field" style={{ marginBottom: 8 }}>
              <label htmlFor="separe-abono-input">
                ¿Cuánto abona hoy para separar? (COP · opcional)
              </label>
              <input
                id="separe-abono-input"
                type="number"
                className="input tabular"
                min={0}
                max={cartTotal || undefined}
                step={1000}
                placeholder="Vacío o 0 = sin abono hoy"
                value={separeAbono}
                onChange={(e) => setSepareAbono(e.target.value)}
              />
              {cartTotal > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                  {[
                    { label: 'Sin abono ($0)', val: '' },
                    { label: '30%', val: String(Math.round((cartTotal * 0.3) / 1000) * 1000) },
                    { label: '50%', val: String(Math.round((cartTotal * 0.5) / 1000) * 1000) },
                    { label: '$20.000', val: String(Math.min(cartTotal, 20000)) },
                    { label: '$50.000', val: String(Math.min(cartTotal, 50000)) },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      className={`chip ${separeAbono === opt.val ? 'active' : ''}`}
                      style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                      onClick={() => setSepareAbono(opt.val)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="form-grid-2" style={{ marginBottom: 8 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="separe-metodo-abono">Abono inicial en</label>
                <select
                  id="separe-metodo-abono"
                  className="select"
                  value={separeMetodoAbono}
                  onChange={(e) =>
                    setSepareMetodoAbono(e.target.value as 'efectivo' | 'transferencia')
                  }
                >
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Nequi / Transf.</option>
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="separe-fecha-input">Fecha compromiso pago</label>
                <input
                  id="separe-fecha-input"
                  type="date"
                  className="input"
                  value={separeFechaCompromiso}
                  onChange={(e) => setSepareFechaCompromiso(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 8 }}>
              {[7, 15, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  className="chip"
                  style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                  onClick={() => setSepareFechaCompromiso(defaultDateOffset(days))}
                >
                  +{days} días
                </button>
              ))}
            </div>

            <div className="separe-balance-row">
              <span>Saldo pendiente por pagar:</span>
              <strong className="tabular">
                {formatCOP(
                  Math.max(
                    0,
                    cartTotal -
                      Math.min(
                        cartTotal,
                        Math.max(0, Math.round(Number(String(separeAbono || '').replace(/[^\d]/g, '')) || 0))
                      )
                  )
                )}
              </strong>
            </div>

            <div className="separe-policy-box" role="note">
              <div className="separe-policy-head">
                <ShieldCheck size={14} />
                <span>Política corta Plan Separe (leer al cliente)</span>
              </div>
              <ul className="separe-policy-list">
                <li>
                  Se aparta la prenda con el abono inicial hasta la <strong>fecha compromiso</strong>.
                </li>
                <li>
                  <strong>Plazo de gracia:</strong> si después de <strong>5 días</strong> de la fecha
                  de compromiso no se completa el saldo, <strong>el producto quedará disponible nuevamente para la venta</strong>.
                </li>
                <li>
                  Al confirmar, llega automáticamente el comprobante y esta política al{' '}
                  <strong>WhatsApp del cliente</strong>.
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor="pos-whatsapp-input">
          <span>
            WhatsApp del cliente{' '}
            {metodoPago === 'fiado'
              ? `(obligatorio para ${vMeta.labels.fiadoSingular})`
              : '(opcional para recibo)'}
          </span>
          {normalizedPhone.length >= 7 && (
            <span style={{ color: 'var(--wa-green-dark)' }}>
              {formatWhatsappDisplay(normalizedPhone)}
            </span>
          )}
        </label>
        <div className="phone-input-group">
          <span className="phone-prefix">
            <MessageCircle size={15} />
            +57
          </span>
          <input
            id="pos-whatsapp-input"
            type="tel"
            inputMode="numeric"
            placeholder="Ej: 313 273 9519"
            value={whatsappInput}
            onChange={(e) => setWhatsappInput(e.target.value)}
          />
        </div>
      </div>

      {matchedCustomer ? (
        <div
          className={`customer-match-box ${matchedCustomer.saldoDeuda > 0 ? 'has-debt' : ''}`}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <UserCheck size={16} />
            <div style={{ minWidth: 0 }}>
              <strong>{matchedCustomer.nombre}</strong>
              <div style={{ fontSize: '0.76rem' }}>
                {matchedCustomer.saldoDeuda > 0
                  ? `Saldo pendiente: ${formatCOP(matchedCustomer.saldoDeuda)}`
                  : 'Al día ($0 pendiente)'}
              </div>
            </div>
          </div>
          {metodoPago === 'fiado' && (
            <span style={{ fontWeight: 800, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
              Queda:{' '}
              {formatCOP(
                matchedCustomer.saldoDeuda +
                  (vMeta.creditMode === 'separe'
                    ? Math.max(
                        0,
                        cartTotal - Math.min(cartTotal, Math.max(0, Math.round(Number(separeAbono) || 0)))
                      )
                    : cartTotal)
              )}
            </span>
          )}
        </div>
      ) : (
        normalizedPhone.length >= 7 && (
          <div className="field">
            <label htmlFor="pos-customer-name">Nombre del cliente</label>
            <input
              id="pos-customer-name"
              type="text"
              className="input"
              placeholder="Ej: Doña Marta, Laura, Carlos..."
              value={customerNameInput}
              onChange={(e) => setCustomerNameInput(e.target.value)}
              maxLength={100}
            />
          </div>
        )
      )}

      {metodoPago === 'fiado' && !whatsappInput && clientes.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div
            style={{
              fontSize: '0.76rem',
              fontWeight: 700,
              color: 'var(--ink-muted)',
              marginBottom: 6,
            }}
          >
            Toca un cliente conocido:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {clientes.slice(0, 6).map((c) => (
              <button
                key={c.id}
                type="button"
                className="chip"
                onClick={() => {
                  setWhatsappInput(
                    c.whatsapp.startsWith('57') ? c.whatsapp.slice(2) : c.whatsapp
                  );
                  setCustomerNameInput(c.nombre);
                }}
              >
                {c.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      {normalizedPhone.length >= 7 && (
        <div style={{ marginBottom: 8 }}>
          {vMeta.creditMode === 'separe' && metodoPago === 'fiado' ? (
            <div className="wa-toggle" style={{ marginBottom: 4 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700 }}>
                <MessageCircle size={17} />
                Envío automático al WhatsApp + Ticket PDF (Plan Separe)
              </span>
              <Check size={16} />
            </div>
          ) : (
            <label className="wa-toggle" style={{ marginBottom: 4 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <MessageCircle size={17} />
                Enviar WhatsApp + Ticket PDF
              </span>
              <input
                type="checkbox"
                checked={sendWhatsapp}
                onChange={(e) => setSendWhatsapp(e.target.checked)}
              />
            </label>
          )}
          <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', padding: '0 4px' }}>
            {vMeta.creditMode === 'separe' && metodoPago === 'fiado'
              ? 'Incluye prenda, abono, saldo, fecha compromiso, política de 5 días y aviso Ley 1581.'
              : 'Genera ticket digital en PDF (80 mm) + mensaje con aviso legal Ley 1581.'}
          </div>
        </div>
      )}

      <label
        className="wa-toggle"
        style={{
          marginBottom: 10,
          padding: '8px 11px',
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--ink-secondary)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.78rem' }}>
          <Printer size={15} />
          Imprimir tirilla térmica (58/80 mm)
        </span>
        <input
          type="checkbox"
          checked={printTicket}
          onChange={(e) => {
            setPrintTicket(e.target.checked);
            saveCashDrawerSettings({ autoPrintReceipt: e.target.checked });
          }}
        />
      </label>

      {formError && (
        <div
          role="alert"
          style={{
            background: 'var(--crimson-soft)',
            color: 'var(--crimson-ink)',
            padding: '10px 12px',
            borderRadius: 10,
            fontSize: '0.84rem',
            fontWeight: 700,
            marginBottom: 10,
          }}
        >
          {formError}
        </div>
      )}

      <div className="checkout-total-bar">
        <span className="checkout-total-label">
          {vMeta.hasTables ? `Total ${activeTableLabel}` : 'Total a cobrar'}
        </span>
        <span className="checkout-total-val tabular">{formatCOP(cartTotal)}</span>
      </div>

      <button
        id="pos-checkout-btn"
        type="button"
        className={`btn btn-block ${
          metodoPago === 'fiado'
            ? 'btn-amber'
            : normalizedPhone.length >= 7 && sendWhatsapp
            ? 'btn-wa'
            : 'btn-primary'
        }`}
        disabled={savingSale || cart.length === 0}
        onClick={handleCheckout}
        style={{ padding: '15px 18px', fontSize: '1rem' }}
      >
        {savingSale ? (
          'Guardando venta...'
        ) : metodoPago === 'fiado' ? (
          <>
            <BookOpenCheck size={19} />
            Confirmar {vMeta.labels.fiadoMethod} ({formatCOP(cartTotal)})
          </>
        ) : normalizedPhone.length >= 7 && sendWhatsapp ? (
          <>
            <MessageCircle size={19} />
            Cobrar + WhatsApp y PDF ({formatCOP(cartTotal)})
          </>
        ) : (
          <>
            <Banknote size={19} />
            {vMeta.hasTables
              ? `Cobrar ${activeTableLabel} (${formatCOP(cartTotal)})`
              : `Confirmar Cobro (${formatCOP(cartTotal)})`}
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="pos-grid">
      {/* Left: Ticket PDF ready strip + Tables (if restaurant) + Search + Top 9 + Catalog */}
      <div className="pos-main-col">
        {lastTicketPdf && (
          <div className="ticket-ready-banner" role="status">
            <div className="ticket-ready-info">
              <FileText size={18} color="var(--brand-emerald)" />
              <div style={{ minWidth: 0 }}>
                <strong>Ticket PDF listo · {lastTicketPdf.summaryLabel}</strong>
                <span>
                  {canSharePdf
                    ? 'Toca Compartir PDF para adjuntarlo directo en WhatsApp, o descárgalo.'
                    : 'El ticket PDF ya se descargó en tu PC. Arrástralo al chat de WhatsApp abierto.'}
                </span>
              </div>
            </div>
            <div className="ticket-ready-actions">
              {canSharePdf && (
                <button
                  type="button"
                  className="btn btn-wa btn-sm"
                  onClick={async () => {
                    const res = await sharePreparedTicketNative(lastTicketPdf);
                    if (res === 'unsupported') {
                      triggerTicketPdfDownload(lastTicketPdf.blob, lastTicketPdf.filename);
                      openWhatsapp(lastTicketPdf.phone, lastTicketPdf.message);
                    }
                  }}
                >
                  <Share2 size={14} />
                  Compartir PDF
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  triggerTicketPdfDownload(lastTicketPdf.blob, lastTicketPdf.filename)
                }
              >
                <Download size={14} />
                PDF
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openWhatsapp(lastTicketPdf.phone, lastTicketPdf.message)}
              >
                <MessageCircle size={14} />
                WhatsApp
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setLastTicketPdf(null)}
                aria-label="Cerrar aviso de ticket PDF"
                title="Cerrar"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}
        {/* Open Tables Bar (Restaurante & Bar) */}
        {vMeta.hasTables && (
          <section className="drilldown-card" style={{ marginBottom: 14 }} aria-label="Cuentas abiertas por mesa">
            <div className="register-section-head" style={{ marginTop: 0 }}>
              <h2 className="register-section-title">
                <UtensilsCrossed size={17} color="var(--brand-emerald)" />
                Cuentas Abiertas por Mesa
              </h2>
              <span className="register-section-hint">
                {Object.keys(openTables).length} ocupadas
              </span>
            </div>
            <div className="tables-grid">
              {RESTAURANT_TABLES.map((t) => {
                const state = openTables[t.id];
                const isSelected = activeTableId === t.id;
                const count = state ? state.cart.reduce((s, i) => s + i.cantidad, 0) : 0;
                const sum = state
                  ? state.cart.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0)
                  : 0;
                const isOccupied = count > 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`table-pill ${isSelected ? 'selected' : ''} ${
                      isOccupied ? 'occupied' : ''
                    }`}
                    onClick={() => setActiveTableId(t.id)}
                  >
                    <strong>{t.label}</strong>
                    <span>
                      {isOccupied ? `${formatCOP(sum)} · ${count}` : 'Libre'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 1. Direct Text Search */}
        <section className="register-search-card" aria-label="Buscar producto por texto">
          <div className="register-search-row">
            <div className="search-wrap" style={{ flex: 1 }}>
              <Search size={20} className="search-icon" />
              <input
                id="pos-search-input"
                type="search"
                className="search-input register-search-input"
                placeholder={vMeta.labels.searchPlaceholder}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                autoComplete="off"
              />
              {searchText && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchText('')}
                  aria-label="Limpiar búsqueda"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <button
              type="button"
              className={`btn ${showQuickAdd ? 'btn-primary' : 'btn-secondary'} register-free-btn`}
              onClick={() => setShowQuickAdd((v) => !v)}
            >
              <Plus size={16} />
              <span>Valor libre</span>
            </button>
            {onOpenCierreModal && (
              <button
                type="button"
                className="btn btn-cierre-quick register-free-btn"
                onClick={onOpenCierreModal}
                title="Cerrar turno y enviar arqueo de caja por WhatsApp"
              >
                <Lock size={15} />
                <span>Cerrar Caja</span>
              </button>
            )}
          </div>

          {showQuickAdd && (
            <form onSubmit={handleAddQuickManual} className="register-free-form">
              <input
                type="text"
                className="input"
                placeholder={vMeta.labels.createProductPlaceholder}
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                style={{ flex: '2 1 160px' }}
                required
              />
              <input
                type="number"
                className="input"
                placeholder="Valor $"
                value={quickPrice}
                onChange={(e) => setQuickPrice(e.target.value)}
                min={50}
                step={50}
                style={{ flex: '1 1 100px' }}
                required
              />
              <button type="submit" className="btn btn-primary">
                Sumar
              </button>
            </form>
          )}
        </section>

        {/* When typing text -> show immediate direct results */}
        {isSearching ? (
          <section aria-label="Resultados de búsqueda por texto">
            <div className="register-section-head">
              <h2 className="register-section-title">
                Resultados para "{searchText.trim()}"
              </h2>
              <span className="register-section-hint">
                {loadingCatalog
                  ? 'Buscando...'
                  : vMeta.hasSizeColorVariants
                  ? `${searchModaGroups.length} ${searchModaGroups.length === 1 ? 'referencia' : 'referencias'} · toca para elegir talla`
                  : `${(vMeta.usesMasterCatalog ? catalogTotalMatches : textSearchItems.length).toLocaleString('es-CO')} encontrados`}
              </span>
            </div>

            {textSearchItems.length === 0 && !loadingCatalog ? (
              <div className="panel">
                <div className="empty-state">
                  <Search size={28} />
                  <h3>No encontramos "{searchText.trim()}"</h3>
                  <p>
                    Prueba otra palabra o toca <strong>+ Valor libre</strong> arriba para cobrarlo
                    al instante.
                  </p>
                </div>
              </div>
            ) : vMeta.hasSizeColorVariants ? (
              <div className="moda-pos-grid">
                {searchModaGroups.map((group) => {
                  const isExpanded =
                    searchModaGroups.length === 1 || expandedSearchGroupKey === group.groupKey;
                  const cartBreakdown = group.variants
                    .map(({ size, item }) => ({
                      size,
                      qty: cartQtyByKey.get(item.key) || 0,
                    }))
                    .filter((x) => x.qty > 0);
                  const totalInCart = cartBreakdown.reduce((acc, x) => acc + x.qty, 0);

                  return (
                    <div
                      key={group.groupKey}
                      className={`moda-pos-card moda-search-card ${isExpanded ? 'expanded' : ''} ${
                        totalInCart > 0 ? 'has-in-cart' : ''
                      }`}
                    >
                      <button
                        type="button"
                        className="moda-search-card-trigger"
                        onClick={() =>
                          setExpandedSearchGroupKey((prev) =>
                            prev === group.groupKey ? null : group.groupKey
                          )
                        }
                        aria-expanded={isExpanded}
                      >
                        <div className="moda-pos-card-top">
                          <span className="register-brand-tag">
                            {group.marca || group.categoria}
                          </span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {group.isSuggested ? (
                              <span className="suggested-pill">Sugerida</span>
                            ) : (
                              <span className="stock-pill">Stock: {group.totalStock}</span>
                            )}
                            <span className="tabular moda-pos-price">
                              {formatCOP(group.precio)}
                            </span>
                          </div>
                        </div>

                        <div className="moda-pos-name">{group.nombre}</div>

                        {(group.color || group.proveedor) && (
                          <div className="moda-pos-sub">
                            {[group.color, group.proveedor ? `Prov: ${group.proveedor}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}

                        <div className="moda-search-card-foot">
                          <div className="moda-search-sizes-preview">
                            {cartBreakdown.length > 0 ? (
                              <span className="moda-search-incart-pill">
                                En cuenta:{' '}
                                {cartBreakdown.map((b) => `${b.qty}x ${b.size}`).join(', ')}
                              </span>
                            ) : (
                              <span>
                                {group.variants.length}{' '}
                                {group.variants.length === 1 ? 'talla' : 'tallas'}:{' '}
                                <strong>{group.variants.map((v) => v.size).join(' · ')}</strong>
                              </span>
                            )}
                          </div>
                          <span className="moda-search-toggle-pill">
                            {isExpanded ? (
                              <>
                                Ocultar <ChevronUp size={14} />
                              </>
                            ) : (
                              <>
                                Elegir talla <ChevronDown size={14} />
                              </>
                            )}
                          </span>
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="moda-search-sizes-drawer">
                          <div className="moda-search-drawer-hint">
                            Toca la talla para sumar a la cuenta (o − para restar):
                          </div>
                          <div className="moda-pos-sizes">
                            {group.variants.map(({ size, item }) => {
                              const inCart = cartQtyByKey.get(item.key) || 0;
                              const isSug = Boolean(item.isSuggested);
                              const low =
                                !isSug &&
                                typeof item.stock === 'number' &&
                                item.stock <= (item.stockMinimo ?? 2);
                              const out =
                                !isSug && typeof item.stock === 'number' && item.stock <= 0;
                              return (
                                <div
                                  key={item.key}
                                  className={`moda-size-tap-wrap ${inCart > 0 ? 'in-cart' : ''}`}
                                >
                                  {inCart > 0 && (
                                    <button
                                      type="button"
                                      className="moda-size-minus-btn"
                                      aria-label={`Restar 1 talla ${size} de ${group.nombre}`}
                                      onClick={() => updateQty(item.key, -1)}
                                    >
                                      <Minus size={13} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className={`moda-size-tap-btn ${inCart > 0 ? 'in-cart' : ''} ${low ? 'low' : ''}`}
                                    onClick={() => addItemToCart(item)}
                                    title={
                                      isSug
                                        ? `Sumar Talla ${size} (catálogo sugerido)`
                                        : `Sumar Talla ${size} · Stock: ${item.stock ?? 0}`
                                    }
                                  >
                                    <strong>{size}</strong>
                                    <span>
                                      {inCart > 0
                                        ? `✓ ${inCart} (+)`
                                        : isSug
                                        ? '+'
                                        : out
                                        ? '0'
                                        : `${item.stock ?? 0}`}
                                    </span>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="register-grid">
                  {textSearchItems.map((item) => renderProductTile(item))}
                </div>
                {vMeta.usesMasterCatalog &&
                  catalogResults.length < catalogTotalMatches &&
                  resultLimit < 120 && (
                    <div style={{ textAlign: 'center', marginTop: 14 }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setResultLimit((prev) => Math.min(120, prev + 24))}
                      >
                        Mostrar más ({catalogResults.length} de{' '}
                        {catalogTotalMatches.toLocaleString('es-CO')})
                      </button>
                    </div>
                  )}
              </>
            )}
          </section>
        ) : (
          <>
            {/* 2. Los 6 que más vendes (strictly 6 across ALL verticals) */}
            {top6Items.length > 0 && (
              <section className="drilldown-card" aria-label="Los 6 productos más vendidos">
                <div className="register-section-head" style={{ marginTop: 0 }}>
                  <h2 className="register-section-title">
                    <Flame size={18} color="var(--amber)" />
                    Los 6 que más vendes
                  </h2>
                  <span className="register-section-hint">1 toque para sumar · − para restar</span>
                </div>
                <div className="register-grid">
                  {top6Items.map((item, idx) => renderProductTile(item, idx + 1))}
                </div>
              </section>
            )}

            {/* 3. Master 3-Click Grocery Catalog (Tienda) OR Style+Size Cards (Moda) OR Menu Category Grid (Food) */}
            {vMeta.usesMasterCatalog ? (
              <CatalogDrilldown
                mode="pos"
                catalogStats={catalogStats}
                inventario={sellableInventario}
                cartQtyByKey={cartQtyByKey}
                onSelectProduct={addItemToCart}
                onDecrementProduct={(sel) => updateQty(sel.key, -1)}
              />
            ) : (
              <section className="drilldown-card" aria-label="Catálogo por categoría">
                <div className="register-section-head" style={{ marginTop: 0 }}>
                  <h2 className="register-section-title">
                    <span>{vMeta.emoji}</span>
                    {vMeta.hasSizeColorVariants
                      ? 'Pijamas y estilos por categoría · Toca la talla'
                      : `${vMeta.nombreCorto} · Carta por categoría`}
                  </h2>
                  <span className="register-section-hint">
                    {vMeta.hasSizeColorVariants
                      ? `${modaPosStyleGroups.length} estilos`
                      : `${ownCatalogItems.length} platos`}
                  </span>
                </div>

                {mergedNonMasterItems.length === 0 ? (
                  <div className="empty-state" style={{ padding: '24px 12px' }}>
                    <ShoppingBag size={30} />
                    <h3>
                      {vMeta.hasKitchenOrders
                        ? 'Aún no has cargado platos en tu carta'
                        : 'Aún no has cargado tus prendas'}
                    </h3>
                    <p>
                      Ve a la pestaña <strong>{vMeta.labels.tabInventario}</strong> para crear tus
                      referencias con precio, o usa <strong>+ Valor libre</strong> arriba para
                      vender ya mismo.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="category-chips-scroll" style={{ marginBottom: 12 }}>
                      <button
                        type="button"
                        className={`chip ${selectedOwnCat === 'TODAS' ? 'active' : ''}`}
                        onClick={() => setSelectedOwnCat('TODAS')}
                      >
                        Todas (
                        {vMeta.hasSizeColorVariants
                          ? ownCatalogCategories.reduce((acc, c) => acc + c.count, 0)
                          : mergedNonMasterItems.length}
                        )
                      </button>
                      {ownCatalogCategories.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          className={`chip ${selectedOwnCat === c.name ? 'active' : ''}`}
                          onClick={() => setSelectedOwnCat(c.name)}
                        >
                          {c.name} ({c.count})
                        </button>
                      ))}
                    </div>

                    {vMeta.hasSizeColorVariants ? (
                      <div className="moda-pos-grid">
                        {modaPosStyleGroups.map((group) => (
                          <div key={group.groupKey} className="moda-pos-card">
                            <div className="moda-pos-card-top">
                              <span className="register-brand-tag">
                                {group.marca || group.categoria}
                              </span>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                {group.isSuggested && (
                                  <span className="suggested-pill">Sugerida</span>
                                )}
                                <span className="tabular moda-pos-price">
                                  {formatCOP(group.precio)}
                                </span>
                              </div>
                            </div>
                            <div className="moda-pos-name">{group.nombre}</div>
                            {(group.color || group.proveedor) && (
                              <div className="moda-pos-sub">
                                {[group.color, group.proveedor ? `Prov: ${group.proveedor}` : '']
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                            <div className="moda-pos-sizes">
                              {group.variants.map(({ size, item }) => {
                                const inCart = cartQtyByKey.get(item.key) || 0;
                                const isSug = Boolean(item.isSuggested);
                                const low =
                                  !isSug &&
                                  typeof item.stock === 'number' &&
                                  item.stock <= (item.stockMinimo ?? 2);
                                const out =
                                  !isSug &&
                                  typeof item.stock === 'number' &&
                                  item.stock <= 0;
                                return (
                                  <div
                                    key={item.key}
                                    className={`moda-size-tap-wrap ${inCart > 0 ? 'in-cart' : ''}`}
                                  >
                                    {inCart > 0 && (
                                      <button
                                        type="button"
                                        className="moda-size-minus-btn"
                                        aria-label={`Restar 1 talla ${size} de ${group.nombre}`}
                                        onClick={() => updateQty(item.key, -1)}
                                      >
                                        <Minus size={13} />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className={`moda-size-tap-btn ${inCart > 0 ? 'in-cart' : ''} ${low ? 'low' : ''}`}
                                      onClick={() => addItemToCart(item)}
                                      title={
                                        isSug
                                          ? `Sumar Talla ${size} (catálogo sugerido)`
                                          : `Sumar Talla ${size} · Stock: ${item.stock ?? 0}`
                                      }
                                    >
                                      <strong>{size}</strong>
                                      <span>
                                        {inCart > 0
                                          ? `✓ ${inCart} (+)`
                                          : isSug
                                          ? '+'
                                          : out
                                          ? '0'
                                          : `${item.stock ?? 0}`}
                                      </span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="register-grid">
                        {ownCatalogItems.map((item) => renderProductTile(item))}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* Desktop Right Sticky Checkout Column */}
      <aside className="panel cart-panel desktop-cart-only" aria-label="Cuenta actual y cobro">
        <div className="panel-header">
          <h2 className="panel-title">
            <ShoppingBag size={18} />
            {vMeta.hasTables ? activeTableLabel : 'Cuenta del Cliente'}
            {totalUnits > 0 && <span className="nav-badge">{totalUnits}</span>}
          </h2>
          <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
            {canUseWebSerial && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="Abrir cajón monedero manualmente"
                onClick={handleManualOpenDrawer}
              >
                <Inbox size={14} />
                Cajón
              </button>
            )}
            {cart.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClearCurrentCart}
              >
                <Trash2 size={14} />
                Limpiar
              </button>
            )}
          </div>
        </div>
        <div className="panel-body">{renderCheckoutBody()}</div>
      </aside>

      {/* Mobile / Tablet Floating Pay Bar (Always reachable without scrolling down) */}
      <div className="floating-pay-bar">
        <div className="floating-pay-inner">
          <div className="floating-pay-info">
            <div className="floating-pay-meta">
              {vMeta.hasTables ? `${activeTableLabel} · ` : ''}
              {totalUnits === 0
                ? 'Cuenta vacía'
                : `${totalUnits} ${totalUnits === 1 ? 'producto' : 'productos'}`}
            </div>
            <div className="floating-pay-total tabular">{formatCOP(cartTotal)}</div>
          </div>
          <button
            type="button"
            className="btn btn-primary floating-pay-cta"
            onClick={() => setMobileCartOpen(true)}
          >
            <Banknote size={19} />
            {cart.length > 0 ? 'Cobrar →' : 'Ver cuenta'}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Checkout Bottom Sheet */}
      {mobileCartOpen && (
        <div className="sheet-backdrop" onClick={() => setMobileCartOpen(false)}>
          <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShoppingBag size={18} />
                {vMeta.hasTables ? `Cobrar ${activeTableLabel}` : 'Cobrar Cuenta'}
                {totalUnits > 0 && <span className="nav-badge">{totalUnits} uds</span>}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleClearCurrentCart}
                  >
                    Limpiar
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setMobileCartOpen(false)}
                  aria-label="Cerrar cobro"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="modal-body">{renderCheckoutBody()}</div>
          </div>
        </div>
      )}
    </div>
  );
};
