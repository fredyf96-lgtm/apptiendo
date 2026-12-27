import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  BookOpenCheck,
  Check,
  Flame,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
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

interface SellableItem {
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
  stockMinimo?: number;
  inventarioId?: string;
  isFromSales?: boolean;
}

const SIMPLE_CATEGORIES = [
  { id: 'TOP', label: 'Más vendidos' },
  { id: 'ABARROTES', label: 'Abarrotes' },
  { id: 'DESAYUNO', label: 'Desayuno' },
  { id: 'ASEO PERSONAL', label: 'Aseo' },
  { id: 'DROGUERIA', label: 'Droguería' },
  { id: 'LINEA HOGAR', label: 'Hogar' },
  { id: 'DESECHABLES', label: 'Desechables' },
];

export const PosView: React.FC<PosViewProps> = ({
  tienda,
  inventario,
  ventas,
  clientes,
  staples,
  onCompleteSale,
  savingSale,
}) => {
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('TOP');
  const [resultLimit, setResultLimit] = useState(24);

  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Cart & Mobile Floating Checkout Sheet
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [formError, setFormError] = useState('');

  // Quick manual sale item ("Valor libre")
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');

  const isSearching = searchText.trim().length > 0;
  const isBrowsingCategory = !isSearching && selectedCategory !== 'TOP';

  useEffect(() => {
    setResultLimit(24);
  }, [searchText, selectedCategory]);

  // Fetch catalog results whenever searching by text or picking a category
  useEffect(() => {
    if (!isSearching && !isBrowsingCategory) {
      setCatalogResults([]);
      setCatalogTotalMatches(0);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCatalog(true);
      try {
        const params = new URLSearchParams();
        if (isSearching) params.set('q', searchText.trim());
        if (isBrowsingCategory) params.set('categoria', selectedCategory);
        params.set('limit', String(resultLimit));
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
  }, [isSearching, isBrowsingCategory, searchText, selectedCategory, resultLimit]);

  // Dynamic Top 9 (auto-updates with every sale, filled with staples if fewer than 9 sold)
  const top9Items = useMemo<SellableItem[]>(() => {
    const unitsByCode = new Map<string, number>();
    for (const v of ventas) {
      for (const it of v.items || []) {
        unitsByCode.set(it.codigo, (unitsByCode.get(it.codigo) || 0) + it.cantidad);
      }
    }

    const fromInv: SellableItem[] = inventario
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
          stockMinimo: inv.stockMinimo,
          inventarioId: inv.id,
          isFromSales: sold > 0,
        };
      })
      .sort((a, b) => b.vendidos - a.vendidos || a.nombre.localeCompare(b.nombre));

    const usedCodes = new Set(fromInv.map((i) => i.codigo));
    const combined: SellableItem[] = [...fromInv];

    for (const st of staples) {
      if (combined.length >= 9) break;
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

    return combined.slice(0, 9);
  }, [inventario, ventas, staples]);

  // Unified filtered list when searching or browsing a category (store inventory first, then catalog)
  const filteredItems = useMemo<SellableItem[]>(() => {
    if (!isSearching && !isBrowsingCategory) return [];

    const q = searchText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const matchedInv: SellableItem[] = inventario
      .filter((item) => {
        if (
          isBrowsingCategory &&
          item.categoria.toUpperCase() !== selectedCategory.toUpperCase()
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
      .map((inv) => ({
        key: `inv:${inv.id}`,
        codigo: inv.codigo,
        nombre: inv.nombre,
        marca: inv.marca,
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
  }, [isSearching, isBrowsingCategory, searchText, selectedCategory, inventario, catalogResults]);

  // Quick lookup of quantity already in cart per item key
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

  const cartTotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.precioUnitario * item.cantidad, 0),
    [cart]
  );

  const totalUnits = useMemo(
    () => cart.reduce((acc, item) => acc + item.cantidad, 0),
    [cart]
  );

  function addItemToCart(item: SellableItem) {
    setFormError('');
    setCart((prev) => {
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
          nombre: item.nombre,
          marca: item.marca,
          categoria: item.categoria,
          tamano: item.tamano,
          precioUnitario: item.precio,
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
      setFormError('Toca al menos un producto para cobrar.');
      return;
    }
    if (cart.some((i) => i.precioUnitario <= 0)) {
      setFormError('Revisa que todos los productos tengan un precio mayor a $0.');
      return;
    }
    if (metodoPago === 'fiado' && normalizedPhone.length < 7) {
      setFormError('Para fiar, escribe el número de WhatsApp del cliente.');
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

  const displayedItems = isSearching || isBrowsingCategory ? filteredItems : top9Items;

  const renderProductTile = (item: SellableItem, rank?: number) => {
    const inCartQty = cartQtyByKey.get(item.key) || 0;
    const isLow =
      typeof item.stock === 'number' &&
      typeof item.stockMinimo === 'number' &&
      item.stock <= item.stockMinimo;

    return (
      <button
        key={item.key}
        type="button"
        className={`register-tile ${inCartQty > 0 ? 'in-cart' : ''}`}
        onClick={() => addItemToCart(item)}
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
          ) : null}
        </div>

        <div className="register-tile-name">{item.nombre}</div>

        <div className="register-tile-sub">
          {item.marca}
          {item.tamano ? ` · ${item.tamano}` : ''}
        </div>

        <div className="register-tile-foot">
          <span className="register-tile-price tabular">{formatCOP(item.precio)}</span>
          <span className="register-add-btn" aria-hidden="true">
            <Plus size={18} />
          </span>
        </div>
      </button>
    );
  };

  // Reusable Checkout Content (Desktop right column + Mobile bottom sheet)
  const renderCheckoutBody = () => (
    <>
      {cart.length === 0 ? (
        <div className="empty-state" style={{ padding: '24px 12px' }}>
          <ShoppingBag size={32} />
          <h3>La cuenta está vacía</h3>
          <p>
            Toca los productos de la izquierda para ir sumándolos aquí y cobrar en segundos.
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
                    style={{ fontWeight: 800, color: 'var(--ink-primary)' }}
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
          ))}
        </div>
      )}

      {/* Payment Method */}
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
        <div className="method-grid" style={{ margin: '0 0 12px' }} role="radiogroup" aria-label="Forma de pago">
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
          <button
            type="button"
            className={`method-btn fiado ${metodoPago === 'fiado' ? 'active' : ''}`}
            onClick={() => setMetodoPago('fiado')}
          >
            <BookOpenCheck size={20} />
            Fiado
          </button>
        </div>
      </div>

      {/* WhatsApp-first customer input */}
      <div className="field">
        <label htmlFor="pos-whatsapp-input">
          <span>
            WhatsApp del cliente{' '}
            {metodoPago === 'fiado' ? '(obligatorio para fiar)' : '(opcional para recibo)'}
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
                  ? `Debe: ${formatCOP(matchedCustomer.saldoDeuda)}`
                  : 'Al día ($0 pendiente)'}
              </div>
            </div>
          </div>
          {metodoPago === 'fiado' && (
            <span style={{ fontWeight: 800, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
              Queda: {formatCOP(matchedCustomer.saldoDeuda + cartTotal)}
            </span>
          )}
        </div>
      ) : (
        normalizedPhone.length >= 7 && (
          <div className="field">
            <label htmlFor="pos-customer-name">Nombre del vecino</label>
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
        <label className="wa-toggle">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <MessageCircle size={17} />
            Enviar recibo por WhatsApp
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
        style={{ padding: '15px 18px', fontSize: '1rem' }}
      >
        {savingSale ? (
          'Guardando venta...'
        ) : metodoPago === 'fiado' ? (
          <>
            <BookOpenCheck size={19} />
            Confirmar Fiado ({formatCOP(cartTotal)})
          </>
        ) : normalizedPhone.length >= 7 && sendWhatsapp ? (
          <>
            <MessageCircle size={19} />
            Cobrar y Enviar WhatsApp ({formatCOP(cartTotal)})
          </>
        ) : (
          <>
            <Banknote size={19} />
            Confirmar Cobro ({formatCOP(cartTotal)})
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="pos-grid">
      {/* Left: Single-Screen, Ultra-Clear Cash Register */}
      <div className="pos-main-col">
        {/* Big Search Bar + Quick Free Value Button — Always Visible */}
        <section className="register-search-card" aria-label="Buscar producto para facturar">
          <div className="register-search-row">
            <div className="search-wrap" style={{ flex: 1 }}>
              <Search size={20} className="search-icon" />
              <input
                id="pos-search-input"
                type="search"
                className="search-input register-search-input"
                placeholder="¿Qué lleva el cliente? (arroz, leche, huevos...)"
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
          </div>

          {showQuickAdd && (
            <form onSubmit={handleAddQuickManual} className="register-free-form">
              <input
                type="text"
                className="input"
                placeholder="Producto (ej: Pan fresco, Recarga...)"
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

          {/* Simple 1-row Category Pills — Everything visible on screen, no dropdowns */}
          <div className="chip-row register-cat-row" role="tablist" aria-label="Categorías rápidas">
            {SIMPLE_CATEGORIES.map((cat) => {
              const isActive = !isSearching && selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`register-cat-pill ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    setSearchText('');
                    setSelectedCategory(cat.id);
                  }}
                >
                  {cat.id === 'TOP' && <Flame size={14} />}
                  {cat.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Products Area — Big, Clear, Touch-Friendly Cards */}
        <section aria-label="Productos para agregar a la cuenta">
          <div className="register-section-head">
            <h2 className="register-section-title">
              {isSearching ? (
                <>Resultados para "{searchText.trim()}"</>
              ) : isBrowsingCategory ? (
                <>
                  {SIMPLE_CATEGORIES.find((c) => c.id === selectedCategory)?.label ||
                    selectedCategory}
                </>
              ) : (
                <>
                  <Flame size={17} color="var(--amber)" />
                  Los 9 que más vendes
                </>
              )}
            </h2>
            <span className="register-section-hint">
              {loadingCatalog
                ? 'Buscando...'
                : isSearching || isBrowsingCategory
                ? `${catalogTotalMatches.toLocaleString('es-CO')} productos`
                : 'Toca para sumar'}
            </span>
          </div>

          {displayedItems.length === 0 && !loadingCatalog ? (
            <div className="panel">
              <div className="empty-state">
                <Search size={28} />
                <h3>No encontramos "{searchText.trim()}"</h3>
                <p>
                  Intenta con otra palabra o toca <strong>+ Valor libre</strong> arriba para cobrarlo
                  al instante.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="register-grid">
                {displayedItems.map((item, idx) =>
                  renderProductTile(
                    item,
                    !isSearching && !isBrowsingCategory ? idx + 1 : undefined
                  )
                )}
              </div>

              {(isSearching || isBrowsingCategory) &&
                catalogResults.length < catalogTotalMatches &&
                resultLimit < 120 && (
                  <div style={{ textAlign: 'center', marginTop: 14 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setResultLimit((prev) => Math.min(120, prev + 24))}
                    >
                      Mostrar más productos ({catalogResults.length} de{' '}
                      {catalogTotalMatches.toLocaleString('es-CO')})
                    </button>
                  </div>
                )}
            </>
          )}
        </section>
      </div>

      {/* Desktop Right Sticky Checkout Column */}
      <aside className="panel cart-panel desktop-cart-only" aria-label="Cuenta actual y cobro">
        <div className="panel-header">
          <h2 className="panel-title">
            <ShoppingBag size={18} />
            Cuenta del Cliente
            {totalUnits > 0 && <span className="nav-badge">{totalUnits}</span>}
          </h2>
          {cart.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setCart([])}
            >
              <Trash2 size={14} />
              Limpiar
            </button>
          )}
        </div>
        <div className="panel-body">{renderCheckoutBody()}</div>
      </aside>

      {/* Mobile / Tablet Big Floating Pay Bar — Always Visible! */}
      <div className={`floating-pay-bar ${cart.length > 0 ? 'has-items' : ''}`}>
        <div className="floating-pay-inner">
          <div className="floating-pay-summary">
            <span className="floating-pay-count">
              <ShoppingBag size={15} />
              {totalUnits === 0
                ? 'Toca productos arriba'
                : `${totalUnits} ${totalUnits === 1 ? 'producto' : 'productos'}`}
            </span>
            <strong className="floating-pay-total tabular">{formatCOP(cartTotal)}</strong>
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
