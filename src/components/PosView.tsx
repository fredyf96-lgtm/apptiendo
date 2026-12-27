import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  BookOpenCheck,
  Filter,
  Flame,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  BrandFacet,
  CartItem,
  CatalogProduct,
  CatalogStats,
  Cliente,
  MetodoPago,
  ProductoInventario,
  TiendaConfig,
  Venta,
} from '../types';
import { formatCOP, formatWhatsappDisplay, normalizeWhatsappCO } from '../utils/format';
import { buildSaleReceiptMessage, openWhatsapp } from '../utils/whatsapp';

interface PosViewProps {
  tienda: TiendaConfig;
  inventario: ProductoInventario[];
  ventas: Venta[];
  clientes: Cliente[];
  catalogStats: CatalogStats | null;
  staples: CatalogProduct[];
  onCompleteSale: (payload: {
    cart: CartItem[];
    metodoPago: MetodoPago;
    existingCustomer: Cliente | null;
    whatsappInput: string;
    customerNameInput: string;
    sendWhatsapp: boolean;
  }) => Promise<{
    ok: boolean;
    saldoFiadoActual?: number;
    createdAt?: string;
    whatsappUrl?: string;
  }>;
  savingSale: boolean;
}

const QUICK_TYPES = [
  'Arroz',
  'Aceite',
  'Leche',
  'Huevos',
  'Pan',
  'Café',
  'Azúcar',
  'Gaseosa',
  'Atún',
  'Cerveza',
  'Pasta',
  'Jabón',
  'Chocolate',
  'Harina',
];

type PosMode = 'top' | 'texto' | 'categorias';

interface QuickTopEntry {
  key: string;
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  tamano: string;
  precio: number;
  costo: number;
  vendidos: number;
  stock?: number;
  inventarioId?: string;
  isFromSales: boolean;
}

export const PosView: React.FC<PosViewProps> = ({
  tienda,
  inventario,
  ventas,
  clientes,
  catalogStats,
  staples,
  onCompleteSale,
  savingSale,
}) => {
  // 3 clean POS modes: Top 9 Sales | Text Search | Categories (Category · Type · Brand)
  const [posMode, setPosMode] = useState<PosMode>('top');
  const [textQuery, setTextQuery] = useState('');
  const textInputRef = useRef<HTMLInputElement | null>(null);

  // Consolidated category filters
  const [selectedCategory, setSelectedCategory] = useState('TODOS');
  const [selectedType, setSelectedType] = useState('TODOS');
  const [selectedBrand, setSelectedBrand] = useState('TODAS');
  const [resultLimit, setResultLimit] = useState(30);

  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [brandFacets, setBrandFacets] = useState<BrandFacet[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const TOP_COUNT = 9;

  // Cart & Mobile Floating Checkout Sheet
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [formError, setFormError] = useState('');

  // Quick manual sale item
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');

  const activeQuery =
    posMode === 'texto'
      ? textQuery.trim()
      : posMode === 'categorias' && selectedType !== 'TODOS'
      ? selectedType
      : '';
  const activeCategory = posMode === 'categorias' ? selectedCategory : 'TODOS';
  const activeBrand = posMode === 'categorias' ? selectedBrand : 'TODAS';

  useEffect(() => {
    setSelectedBrand('TODAS');
    setResultLimit(30);
  }, [posMode, selectedCategory, selectedType, textQuery]);

  useEffect(() => {
    if (posMode === 'texto') {
      setTimeout(() => textInputRef.current?.focus(), 60);
    }
  }, [posMode]);

  // Debounced search against the 20,250-item catalog API when in texto or categorias mode
  useEffect(() => {
    if (posMode === 'top') return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCatalog(true);
      try {
        const params = new URLSearchParams();
        if (activeQuery) params.set('q', activeQuery);
        if (activeCategory !== 'TODOS') params.set('categoria', activeCategory);
        if (activeBrand !== 'TODAS') params.set('marca', activeBrand);
        params.set('limit', String(resultLimit));
        const res = await fetch(`/api/catalogo/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Error consultando catálogo');
        const data = await res.json();
        setCatalogResults(data.items || []);
        setCatalogTotalMatches(data.total || 0);
        setBrandFacets(data.brands || []);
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
  }, [posMode, activeQuery, activeCategory, activeBrand, resultLimit]);

  // Dynamic Top 9 Quick-Access items that auto-update with every sale
  const quickTopItems = useMemo<QuickTopEntry[]>(() => {
    const unitsByCode = new Map<string, number>();
    for (const v of ventas) {
      for (const it of v.items || []) {
        unitsByCode.set(it.codigo, (unitsByCode.get(it.codigo) || 0) + it.cantidad);
      }
    }

    const fromInv: QuickTopEntry[] = inventario
      .map((inv) => {
        const sold = Math.max(inv.ventasTotales || 0, unitsByCode.get(inv.codigo) || 0);
        return {
          key: `inv:${inv.id}`,
          codigo: inv.codigo,
          nombre: inv.nombre,
          marca: inv.marca,
          categoria: inv.categoria,
          tamano: inv.tamano,
          precio: inv.precioVenta,
          costo: inv.precioCosto,
          vendidos: sold,
          stock: inv.stock,
          inventarioId: inv.id,
          isFromSales: sold > 0,
        };
      })
      .sort((a, b) => b.vendidos - a.vendidos || a.nombre.localeCompare(b.nombre));

    const usedCodes = new Set(fromInv.map((i) => i.codigo));
    const combined: QuickTopEntry[] = [...fromInv];

    for (const st of staples) {
      if (combined.length >= TOP_COUNT) break;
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

    return combined.slice(0, TOP_COUNT);
  }, [inventario, ventas, staples]);

  const inventoryMatches = useMemo(() => {
    if (posMode === 'top') return [];
    const q = activeQuery
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    return inventario
      .filter((item) => {
        if (
          activeCategory !== 'TODOS' &&
          item.categoria.toUpperCase() !== activeCategory.toUpperCase()
        ) {
          return false;
        }
        if (
          activeBrand !== 'TODAS' &&
          item.marca.toLowerCase() !== activeBrand.toLowerCase()
        ) {
          return false;
        }
        if (!q) return true;
        const hay = `${item.nombre} ${item.marca} ${item.codigo} ${item.categoria}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return q.split(/\s+/).every((tok) => hay.includes(tok));
      })
      .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0))
      .slice(0, 12);
  }, [posMode, inventario, activeQuery, activeCategory, activeBrand]);

  const inventoryCodes = useMemo(
    () => new Set(inventario.map((i) => i.codigo)),
    [inventario]
  );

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

  const cartTotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.precioUnitario * item.cantidad, 0),
    [cart]
  );

  const totalUnits = useMemo(
    () => cart.reduce((acc, item) => acc + item.cantidad, 0),
    [cart]
  );

  function addEntryToCart(entry: QuickTopEntry) {
    setFormError('');
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === entry.key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], cantidad: copy[idx].cantidad + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key: entry.key,
          codigo: entry.codigo,
          nombre: entry.nombre,
          marca: entry.marca,
          categoria: entry.categoria,
          tamano: entry.tamano,
          precioUnitario: entry.precio,
          costoUnitario: entry.costo,
          cantidad: 1,
          inventarioId: entry.inventarioId,
          stockActual: entry.stock,
        },
      ];
    });
  }

  function addInventoryToCart(inv: ProductoInventario) {
    setFormError('');
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === `inv:${inv.id}`);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], cantidad: copy[idx].cantidad + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key: `inv:${inv.id}`,
          codigo: inv.codigo,
          nombre: inv.nombre,
          marca: inv.marca,
          categoria: inv.categoria,
          tamano: inv.tamano,
          precioUnitario: inv.precioVenta,
          costoUnitario: inv.precioCosto,
          cantidad: 1,
          inventarioId: inv.id,
          stockActual: inv.stock,
        },
      ];
    });
  }

  function addCatalogToCart(prod: CatalogProduct) {
    setFormError('');
    const invMatch = inventario.find((i) => i.codigo === prod.id);
    if (invMatch) {
      addInventoryToCart(invMatch);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === `cat:${prod.id}`);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], cantidad: copy[idx].cantidad + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key: `cat:${prod.id}`,
          codigo: prod.id,
          nombre: prod.nombre,
          marca: prod.marca,
          categoria: prod.categoria,
          tamano: prod.tamano,
          precioUnitario: prod.precio || 0,
          costoUnitario: Math.round((prod.precio || 0) * 0.78),
          cantidad: 1,
        },
      ];
    });
  }

  function handleAddQuickManual(e: React.FormEvent) {
    e.preventDefault();
    const price = Math.round(Number(quickPrice) || 0);
    if (!quickName.trim() || price <= 0) return;
    const code = `RAP-${Date.now().toString().slice(-5)}`;
    setCart((prev) => [
      ...prev,
      {
        key: `manual:${code}`,
        codigo: code,
        nombre: quickName.trim().slice(0, 120),
        marca: 'Tienda',
        categoria: 'ABARROTES',
        tamano: '',
        precioUnitario: price,
        costoUnitario: Math.round(price * 0.78),
        cantidad: 1,
      },
    ]);
    setQuickName('');
    setQuickPrice('');
    setShowQuickAdd(false);
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, cantidad: item.cantidad + delta } : item
        )
        .filter((item) => item.cantidad > 0)
    );
  }

  function updateItemPrice(key: string, nextPrice: number) {
    setCart((prev) =>
      prev.map((item) =>
        item.key === key
          ? { ...item, precioUnitario: Math.max(0, Math.round(nextPrice || 0)) }
          : item
      )
    );
  }

  async function handleCheckout() {
    setFormError('');
    if (cart.length === 0) {
      setFormError('Agrega al menos un producto para registrar la venta.');
      return;
    }
    if (cart.some((i) => i.precioUnitario <= 0)) {
      setFormError('Revisa que todos los productos tengan un precio mayor a $0.');
      return;
    }
    if (metodoPago === 'fiado' && normalizedPhone.length < 7) {
      setFormError('Para fiar, ingresa el número de WhatsApp del cliente.');
      return;
    }

    const res = await onCompleteSale({
      cart,
      metodoPago,
      existingCustomer: matchedCustomer,
      whatsappInput,
      customerNameInput,
      sendWhatsapp: sendWhatsapp && normalizedPhone.length >= 7,
    });

    if (res.ok) {
      if (sendWhatsapp && normalizedPhone.length >= 7) {
        const msg = buildSaleReceiptMessage({
          tienda,
          clienteNombre:
            matchedCustomer?.nombre || customerNameInput.trim() || 'Cliente',
          items: cart.map((c) => ({
            codigo: c.codigo,
            nombre: c.nombre,
            cantidad: c.cantidad,
            precioUnitario: c.precioUnitario,
            costoUnitario: c.costoUnitario,
            subtotal: c.precioUnitario * c.cantidad,
          })),
          total: cartTotal,
          metodoPago,
          saldoFiadoActual: res.saldoFiadoActual,
          fechaIso: res.createdAt || new Date().toISOString(),
        });
        openWhatsapp(normalizedPhone, msg);
      }

      setCart([]);
      setWhatsappInput('');
      setCustomerNameInput('');
      setMetodoPago('efectivo');
      setMobileCartOpen(false);
    }
  }

  const realSalesTopCount = quickTopItems.filter((i) => i.isFromSales).length;
  const hasActiveConsolidatedFilters =
    selectedCategory !== 'TODOS' || selectedType !== 'TODOS' || selectedBrand !== 'TODAS';

  // Reusable Checkout Content (rendered in desktop sticky sidebar AND mobile floating bottom sheet)
  const renderCheckoutBody = () => (
    <>
      {cart.length === 0 ? (
        <div className="empty-state" style={{ padding: '20px 10px' }}>
          <ShoppingBag size={28} />
          <h3>Toca productos para armar la cuenta</h3>
          <p>
            Cada venta actualiza tu Top 9, descuenta inventario y envía el comprobante
            por WhatsApp en 1 toque.
          </p>
        </div>
      ) : (
        <div className="cart-list">
          {cart.map((item) => (
            <div key={item.key} className="cart-row">
              <div className="cart-row-info">
                <div className="cart-row-name" title={item.nombre}>
                  {item.nombre}
                </div>
                <div className="cart-row-sub">
                  <span>$</span>
                  <input
                    type="number"
                    className="price-inline-input tabular"
                    value={item.precioUnitario}
                    min={0}
                    step={50}
                    onChange={(e) =>
                      updateItemPrice(item.key, Number(e.target.value))
                    }
                    aria-label={`Precio de ${item.nombre}`}
                  />
                  <span
                    className="tabular"
                    style={{ fontWeight: 700, color: 'var(--ink-primary)' }}
                  >
                    = {formatCOP(item.precioUnitario * item.cantidad)}
                  </span>
                </div>
              </div>
              <div className="qty-control">
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => updateQty(item.key, -1)}
                  aria-label="Restar uno"
                >
                  <Minus size={14} />
                </button>
                <span className="qty-val tabular">{item.cantidad}</span>
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => updateQty(item.key, 1)}
                  aria-label="Sumar uno"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Payment Method */}
      <div className="method-grid" role="radiogroup" aria-label="Forma de pago">
        <button
          type="button"
          className={`method-btn efectivo ${metodoPago === 'efectivo' ? 'active' : ''}`}
          onClick={() => setMetodoPago('efectivo')}
        >
          <Banknote size={18} />
          Efectivo
        </button>
        <button
          type="button"
          className={`method-btn transferencia ${metodoPago === 'transferencia' ? 'active' : ''}`}
          onClick={() => setMetodoPago('transferencia')}
        >
          <Smartphone size={18} />
          Nequi / Transf.
        </button>
        <button
          type="button"
          className={`method-btn fiado ${metodoPago === 'fiado' ? 'active' : ''}`}
          onClick={() => setMetodoPago('fiado')}
        >
          <BookOpenCheck size={18} />
          Fiado
        </button>
      </div>

      {/* WhatsApp-first customer input */}
      <div className="field">
        <label htmlFor="pos-whatsapp-input">
          <span>
            WhatsApp del cliente{' '}
            {metodoPago === 'fiado' ? '(obligatorio)' : '(opcional)'}
          </span>
          {normalizedPhone.length >= 7 && (
            <span style={{ color: 'var(--wa-green-dark)' }}>
              {formatWhatsappDisplay(normalizedPhone)}
            </span>
          )}
        </label>
        <div className="phone-input-group">
          <span className="phone-prefix">
            <MessageCircle size={14} />
            +57
          </span>
          <input
            id="pos-whatsapp-input"
            type="tel"
            inputMode="numeric"
            placeholder="313 273 9519"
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
              <div style={{ fontSize: '0.75rem' }}>
                {matchedCustomer.saldoDeuda > 0
                  ? `Saldo actual: ${formatCOP(matchedCustomer.saldoDeuda)}`
                  : 'Cliente al día ($0 pendiente)'}
              </div>
            </div>
          </div>
          {metodoPago === 'fiado' && (
            <span style={{ fontWeight: 800, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
              Nuevo: {formatCOP(matchedCustomer.saldoDeuda + cartTotal)}
            </span>
          )}
        </div>
      ) : (
        normalizedPhone.length >= 7 && (
          <div className="field">
            <label htmlFor="pos-customer-name">Nombre del cliente nuevo</label>
            <input
              id="pos-customer-name"
              type="text"
              className="input"
              placeholder="Ej: Doña Marta, Don Carlos..."
              value={customerNameInput}
              onChange={(e) => setCustomerNameInput(e.target.value)}
              maxLength={100}
            />
          </div>
        )
      )}

      {metodoPago === 'fiado' && !whatsappInput && clientes.length > 0 && (
        <div style={{ marginBottom: 11 }}>
          <div
            style={{
              fontSize: '0.74rem',
              fontWeight: 700,
              color: 'var(--ink-muted)',
              marginBottom: 6,
            }}
          >
            Clientes frecuentes:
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
                {c.saldoDeuda > 0 ? ` · ${formatCOP(c.saldoDeuda)}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}

      {normalizedPhone.length >= 7 && (
        <label className="wa-toggle">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <MessageCircle size={16} />
            Enviar comprobante por WhatsApp
          </span>
          <input
            type="checkbox"
            checked={sendWhatsapp}
            onChange={(e) => setSendWhatsapp(e.target.checked)}
          />
        </label>
      )}

      {formError && (
        <div
          role="alert"
          style={{
            background: 'var(--crimson-soft)',
            color: 'var(--crimson-ink)',
            padding: '9px 12px',
            borderRadius: 10,
            fontSize: '0.82rem',
            fontWeight: 600,
            marginBottom: 10,
          }}
        >
          {formError}
        </div>
      )}

      <div className="checkout-total-bar">
        <span className="checkout-total-label">Total a cobrar</span>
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
        style={{ padding: '14px 18px', fontSize: '0.96rem' }}
      >
        {savingSale ? (
          'Registrando...'
        ) : metodoPago === 'fiado' ? (
          <>
            <BookOpenCheck size={18} />
            Anotar Fiado{' '}
            {normalizedPhone.length >= 7 && sendWhatsapp ? 'y Enviar WhatsApp' : ''}
          </>
        ) : normalizedPhone.length >= 7 && sendWhatsapp ? (
          <>
            <MessageCircle size={18} />
            Cobrar y Enviar por WhatsApp
          </>
        ) : (
          <>
            <Banknote size={18} />
            Registrar Venta ({formatCOP(cartTotal)})
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="pos-grid">
      {/* Left: Unified 3-Tab POS Selector (Top 9 | Por Texto | Por Categorías) */}
      <div className="pos-main-col">
        <section className="panel" aria-label="Selector rápido de productos">
          <div className="panel-header pos-tabs-header">
            <div className="pos-three-tabs" role="tablist" aria-label="Modo de búsqueda">
              <button
                type="button"
                role="tab"
                aria-selected={posMode === 'top'}
                className={`pos-mode-tab ${posMode === 'top' ? 'active' : ''}`}
                onClick={() => setPosMode('top')}
              >
                <Flame size={15} />
                <span>Top 9</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={posMode === 'texto'}
                className={`pos-mode-tab ${posMode === 'texto' ? 'active' : ''}`}
                onClick={() => setPosMode('texto')}
              >
                <Search size={15} />
                <span>Por Texto</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={posMode === 'categorias'}
                className={`pos-mode-tab ${posMode === 'categorias' ? 'active' : ''}`}
                onClick={() => setPosMode('categorias')}
              >
                <SlidersHorizontal size={15} />
                <span>Categorías</span>
                {hasActiveConsolidatedFilters && <span className="filter-dot" />}
              </button>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowQuickAdd((v) => !v)}
            >
              <Plus size={14} />
              Venta libre
            </button>
          </div>

          <div className="panel-body" style={{ padding: '12px 14px' }}>
            {showQuickAdd && (
              <form
                onSubmit={handleAddQuickManual}
                style={{
                  background: 'var(--bg-subtle)',
                  padding: 12,
                  borderRadius: 12,
                  marginBottom: 12,
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <input
                  type="text"
                  className="input"
                  placeholder="Ej: Pan fresco, Recarga, Hielo..."
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  style={{ flex: '2 1 160px' }}
                  required
                />
                <input
                  type="number"
                  className="input"
                  placeholder="Precio $"
                  value={quickPrice}
                  onChange={(e) => setQuickPrice(e.target.value)}
                  min={50}
                  step={50}
                  style={{ flex: '1 1 100px' }}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Agregar
                </button>
              </form>
            )}

            {/* TAB 1: TOP 9 MÁS VENDIDOS */}
            {posMode === 'top' && (
              <div>
                <div className="section-sublabel" style={{ marginTop: 2 }}>
                  <span>Top 9 Más Vendidos · 1 toque para sumar</span>
                  <span className="mora-badge ok" style={{ fontSize: '0.68rem', textTransform: 'none' }}>
                    {realSalesTopCount > 0 ? `${realSalesTopCount} de tus ventas` : 'Se actualiza solo'}
                  </span>
                </div>

                <div className="quick-top-grid">
                  {quickTopItems.map((entry, idx) => (
                    <button
                      key={entry.key}
                      type="button"
                      className={`quick-top-btn ${entry.isFromSales ? 'is-hot' : ''}`}
                      onClick={() => addEntryToCart(entry)}
                    >
                      <div className="quick-top-head">
                        <span className="quick-rank">#{idx + 1}</span>
                        {entry.isFromSales ? (
                          <span className="quick-sold">{entry.vendidos} vend.</span>
                        ) : (
                          <span className="quick-sold base">Básico</span>
                        )}
                      </div>
                      <div className="quick-top-name">{entry.nombre}</div>
                      <div className="quick-top-foot">
                        <span className="tabular">{formatCOP(entry.precio)}</span>
                        <Plus size={14} />
                      </div>
                    </button>
                  ))}
                </div>

                <div className="top-helper-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => setPosMode('texto')}
                  >
                    <Search size={14} />
                    Buscar por texto
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => setPosMode('categorias')}
                  >
                    <SlidersHorizontal size={14} />
                    Explorar categorías
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: BÚSQUEDA POR TEXTO */}
            {posMode === 'texto' && (
              <div>
                <div className="search-wrap">
                  <Search size={18} className="search-icon" />
                  <input
                    ref={textInputRef}
                    id="pos-search-input"
                    type="search"
                    className="search-input"
                    placeholder="Escribe producto, marca o código (ej: arroz diana, leche colanta)..."
                    value={textQuery}
                    onChange={(e) => setTextQuery(e.target.value)}
                    autoComplete="off"
                  />
                  {textQuery && (
                    <button
                      type="button"
                      className="search-clear"
                      onClick={() => setTextQuery('')}
                      aria-label="Limpiar búsqueda"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: BÚSQUEDA POR CATEGORÍAS (Categoría · Tipo · Marca) */}
            {posMode === 'categorias' && (
              <div className="consolidated-filter-box">
                <div className="filter-select-grid">
                  <div className="filter-field">
                    <label htmlFor="flt-cat">Categoría</label>
                    <select
                      id="flt-cat"
                      className="select"
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                    >
                      <option value="TODOS">
                        Todas ({(catalogStats?.total || 20250).toLocaleString('es-CO')})
                      </option>
                      {catalogStats?.categorias.map((cat) => (
                        <option key={cat.categoria} value={cat.categoria}>
                          {cat.categoria} ({cat.total.toLocaleString('es-CO')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="filter-field">
                    <label htmlFor="flt-type">Tipo de artículo</label>
                    <select
                      id="flt-type"
                      className="select"
                      value={selectedType}
                      onChange={(e) => setSelectedType(e.target.value)}
                    >
                      <option value="TODOS">Todos los tipos</option>
                      {QUICK_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="filter-field">
                    <label htmlFor="flt-brand">
                      Marca {brandFacets.length > 0 ? `(${brandFacets.length})` : ''}
                    </label>
                    <select
                      id="flt-brand"
                      className="select"
                      value={selectedBrand}
                      onChange={(e) => setSelectedBrand(e.target.value)}
                    >
                      <option value="TODAS">Todas las marcas</option>
                      {brandFacets.map((b) => (
                        <option key={b.marca} value={b.marca}>
                          {b.marca} ({b.total})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="chip-row" style={{ paddingTop: 10 }}>
                  {QUICK_TYPES.slice(0, 10).map((t) => {
                    const active = selectedType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        className={`chip ${active ? 'active' : ''}`}
                        onClick={() => setSelectedType(active ? 'TODOS' : t)}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>

                {hasActiveConsolidatedFilters && (
                  <div className="active-filters-foot">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Filter size={13} />
                      {catalogTotalMatches.toLocaleString('es-CO')} artículos coinciden
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setSelectedCategory('TODOS');
                        setSelectedType('TODOS');
                        setSelectedBrand('TODAS');
                      }}
                    >
                      Limpiar filtros
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Results Area for Tabs 2 & 3 (Por Texto / Categorías) */}
            {posMode !== 'top' && (
              <>
                {inventoryMatches.length > 0 && (
                  <>
                    <div className="section-sublabel">
                      <span>En tu inventario ({inventoryMatches.length})</span>
                      <span>Toca para sumar</span>
                    </div>
                    <div className="product-grid">
                      {inventoryMatches.map((item) => {
                        const isLow = item.stock <= item.stockMinimo;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="product-card"
                            onClick={() => addInventoryToCart(item)}
                          >
                            <div>
                              <div className="product-meta-top">
                                <span className="cat-tag">{item.marca || item.categoria}</span>
                                <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                                  {item.stock} uds
                                </span>
                              </div>
                              <div className="product-name" style={{ marginTop: 5 }}>
                                {item.nombre}
                              </div>
                              <div className="product-brand">
                                {item.categoria}
                                {item.tamano ? ` · ${item.tamano}` : ''}
                              </div>
                            </div>
                            <div className="product-footer">
                              <span className="product-price tabular">
                                {formatCOP(item.precioVenta)}
                              </span>
                              <span className="add-circle" aria-hidden="true">
                                <Plus size={15} />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <div className="section-sublabel">
                  <span>
                    {activeQuery || hasActiveConsolidatedFilters
                      ? `Resultados (${catalogTotalMatches.toLocaleString('es-CO')})`
                      : `Catálogo (${(catalogStats?.total || 20250).toLocaleString('es-CO')} productos)`}
                  </span>
                  {loadingCatalog && <span>Buscando...</span>}
                </div>

                {catalogResults.length === 0 && !loadingCatalog ? (
                  <div className="empty-state">
                    <Search size={26} />
                    <h3>Sin resultados con este filtro</h3>
                    <p>Prueba otra palabra o usa "Venta libre" para cobrar al instante.</p>
                  </div>
                ) : (
                  <>
                    <div className="product-grid">
                      {catalogResults
                        .filter((p) => !inventoryCodes.has(p.id))
                        .map((prod) => (
                          <button
                            key={prod.id}
                            type="button"
                            className="product-card"
                            onClick={() => addCatalogToCart(prod)}
                          >
                            <div>
                              <div className="product-meta-top">
                                <span className="cat-tag">{prod.marca || prod.categoria}</span>
                                <span className="stock-pill catalog">Catálogo</span>
                              </div>
                              <div className="product-name" style={{ marginTop: 5 }}>
                                {prod.nombre}
                              </div>
                              <div className="product-brand">
                                {prod.categoria}
                                {prod.tamano ? ` · ${prod.tamano}` : ''}
                              </div>
                            </div>
                            <div className="product-footer">
                              <span className="product-price tabular">
                                {formatCOP(prod.precio)}
                              </span>
                              <span className="add-circle" aria-hidden="true">
                                <Plus size={15} />
                              </span>
                            </div>
                          </button>
                        ))}
                    </div>

                    {catalogResults.length < catalogTotalMatches && resultLimit < 150 && (
                      <div style={{ textAlign: 'center', marginTop: 14 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setResultLimit((prev) => Math.min(150, prev + 36))}
                        >
                          Ver más ({catalogResults.length} de{' '}
                          {catalogTotalMatches.toLocaleString('es-CO')})
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Desktop Right Sticky Checkout Column */}
      <aside className="panel cart-panel desktop-cart-only" aria-label="Cuenta actual y cobro">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sparkles size={18} />
            Cuenta Actual
            {totalUnits > 0 && <span className="nav-badge">{totalUnits} uds</span>}
          </h2>
          {cart.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setCart([])}
            >
              <Trash2 size={14} />
              Vaciar
            </button>
          )}
        </div>
        <div className="panel-body">{renderCheckoutBody()}</div>
      </aside>

      {/* Mobile / Tablet Floating Pay Bar — Always accessible without scrolling down! */}
      <div className={`floating-pay-bar ${cart.length > 0 ? 'has-items' : ''}`}>
        <div className="floating-pay-inner">
          <div className="floating-pay-summary">
            <span className="floating-pay-count">
              <ShoppingBag size={15} />
              {totalUnits} {totalUnits === 1 ? 'producto' : 'productos'}
            </span>
            <strong className="floating-pay-total tabular">{formatCOP(cartTotal)}</strong>
          </div>
          <button
            type="button"
            className="btn btn-primary floating-pay-cta"
            onClick={() => setMobileCartOpen(true)}
          >
            <Banknote size={18} />
            {cart.length > 0 ? 'Pagar / Cobrar' : 'Ver Cuenta'}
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
                Cobrar Cuenta
                {totalUnits > 0 && <span className="nav-badge">{totalUnits} uds</span>}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setCart([])}
                  >
                    Vaciar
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
