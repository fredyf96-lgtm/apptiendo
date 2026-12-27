import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  BookOpenCheck,
  Check,
  Flame,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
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
import { CatalogDrilldown, type DrilldownSelection } from './CatalogDrilldown';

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
  operadorNombre?: string;
}

interface SellableItem extends DrilldownSelection {
  vendidos: number;
  isFromSales?: boolean;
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
  operadorNombre,
}) => {
  const [searchText, setSearchText] = useState('');
  const [resultLimit, setResultLimit] = useState(24);
  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Cart & Mobile Floating Checkout Sheet
  const [cart, setCart] = useState<CartItem[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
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

  useEffect(() => {
    setResultLimit(24);
  }, [searchText]);

  // Direct text search ("¿Qué lleva el cliente?")
  useEffect(() => {
    if (!isSearching) {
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
  }, [isSearching, searchText, resultLimit]);

  // Dynamic Top 9 (completely separate from category drill-down!)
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

  // Text search combined results (store inventory first, then 20,250 catalog)
  const textSearchItems = useMemo<SellableItem[]>(() => {
    if (!isSearching) return [];
    const q = searchText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const matchedInv: SellableItem[] = inventario
      .filter((item) => {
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
  }, [isSearching, searchText, inventario, catalogResults]);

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

  function addItemToCart(item: DrilldownSelection) {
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
    setCart((prev) =>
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
    setCart((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, precioUnitario: parsed } : item
      )
    );
  }

  function handlePriceDraftBlur(item: CartItem) {
    const draft = priceDrafts[item.key];
    if (draft === '' && typeof item.precioSugerido === 'number' && item.precioSugerido > 0) {
      setCart((prev) =>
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
    setCart((prev) =>
      prev.map((c) =>
        c.key === item.key ? { ...c, precioUnitario: suggested } : c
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
          operadorNombre,
        });
        openWhatsapp(normalizedPhone, msg);
      }

      setCart([]);
      setPriceDrafts({});
      setWhatsappInput('');
      setCustomerNameInput('');
      setMetodoPago('efectivo');
      setMobileCartOpen(false);
    }
  }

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

  const renderCheckoutBody = () => (
    <>
      {cart.length === 0 ? (
        <div className="empty-state" style={{ padding: '24px 12px' }}>
          <ShoppingBag size={32} />
          <h3>La cuenta está vacía</h3>
          <p>
            Toca un producto del Top 9, busca arriba o elige en 3 clics por categoría.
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
          style={{ margin: '0 0 12px' }}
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
        <div style={{ marginBottom: 10 }}>
          <label className="wa-toggle" style={{ marginBottom: 4 }}>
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
          <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', padding: '0 4px' }}>
            Incluye aviso legal de tratamiento de datos (Ley 1581 de 2012).
          </div>
        </div>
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
      {/* Left: 1. Big Text Search | 2. Separated Top 9 | 3. Separated 3-Click Category Drill-down */}
      <div className="pos-main-col">
        {/* 1. Always-visible Direct Text Search ("¿Qué lleva el cliente?") */}
        <section className="register-search-card" aria-label="Buscar producto por texto">
          <div className="register-search-row">
            <div className="search-wrap" style={{ flex: 1 }}>
              <Search size={20} className="search-icon" />
              <input
                id="pos-search-input"
                type="search"
                className="search-input register-search-input"
                placeholder="¿Qué lleva el cliente? (arroz diana, leche, huevos...)"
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
                  : `${catalogTotalMatches.toLocaleString('es-CO')} encontrados`}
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
            ) : (
              <>
                <div className="register-grid">
                  {textSearchItems.map((item) => renderProductTile(item))}
                </div>
                {catalogResults.length < catalogTotalMatches && resultLimit < 120 && (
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
            {/* 2. SEPARATED BLOCK A: Los 9 que más vendes */}
            <section className="drilldown-card" aria-label="Los 9 productos más vendidos">
              <div className="register-section-head" style={{ marginTop: 0 }}>
                <h2 className="register-section-title">
                  <Flame size={18} color="var(--amber)" />
                  Los 9 que más vendes
                </h2>
                <span className="register-section-hint">1 toque para sumar</span>
              </div>
              <div className="register-grid">
                {top9Items.map((item, idx) => renderProductTile(item, idx + 1))}
              </div>
            </section>

            {/* 3. SEPARATED BLOCK B: 3-Click Category -> Type -> Brand -> Presentation Cards */}
            <CatalogDrilldown
              mode="pos"
              catalogStats={catalogStats}
              inventario={inventario}
              cartQtyByKey={cartQtyByKey}
              onSelectProduct={addItemToCart}
            />
          </>
        )}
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
              onClick={() => {
                  setCart([]);
                  setPriceDrafts({});
                }}
            >
              <Trash2 size={14} />
              Limpiar
            </button>
          )}
        </div>
        <div className="panel-body">{renderCheckoutBody()}</div>
      </aside>

      {/* Mobile / Tablet Big Floating Pay Bar */}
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
                    onClick={() => {
                  setCart([]);
                  setPriceDrafts({});
                }}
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
