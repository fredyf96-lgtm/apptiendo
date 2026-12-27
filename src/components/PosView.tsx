import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Flame,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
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
];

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
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('TODOS');
  const [selectedBrand, setSelectedBrand] = useState('TODAS');
  const [resultLimit, setResultLimit] = useState(36);

  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [brandFacets, setBrandFacets] = useState<BrandFacet[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Top 15 / 20 Quick-Access panel
  const [topCount, setTopCount] = useState<15 | 20>(15);
  const [topExpanded, setTopExpanded] = useState(true);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [formError, setFormError] = useState('');

  // Quick manual sale item
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');

  // Reset brand and page size when main search or category changes
  useEffect(() => {
    setSelectedBrand('TODAS');
    setResultLimit(36);
  }, [query, selectedCategory]);

  // Debounced search against the 20,250-item catalog API with brand facets
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCatalog(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set('q', query.trim());
        if (selectedCategory !== 'TODOS') params.set('categoria', selectedCategory);
        if (selectedBrand !== 'TODAS') params.set('marca', selectedBrand);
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
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedCategory, selectedBrand, resultLimit]);

  // Dynamic Top 15 / 20 Quick-Access items that auto-update with every sale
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

    // Fill remaining slots up to topCount with real Colombian tienda staples
    for (const st of staples) {
      if (combined.length >= topCount) break;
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

    return combined.slice(0, topCount);
  }, [inventario, ventas, staples, topCount]);

  const inventoryMatches = useMemo(() => {
    const q = query
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    return inventario
      .filter((item) => {
        if (
          selectedCategory !== 'TODOS' &&
          item.categoria.toUpperCase() !== selectedCategory.toUpperCase()
        ) {
          return false;
        }
        if (
          selectedBrand !== 'TODAS' &&
          item.marca.toLowerCase() !== selectedBrand.toLowerCase()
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
      .slice(0, 16);
  }, [inventario, query, selectedCategory, selectedBrand]);

  const inventoryCodes = useMemo(
    () => new Set(inventario.map((i) => i.codigo)),
    [inventario]
  );

  // Match customer automatically by WhatsApp digits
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
    }
  }

  const categories = useMemo(() => {
    const base = [{ categoria: 'TODOS', total: catalogStats?.total || 0 }];
    if (catalogStats?.categorias) {
      base.push(...catalogStats.categorias);
    }
    return base;
  }, [catalogStats]);

  const realSalesTopCount = quickTopItems.filter((i) => i.isFromSales).length;

  return (
    <div className="pos-grid">
      {/* Left: Dynamic Top 15/20 Quick-Bill + Type/Brand Search */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Dynamic Top 15 / 20 Quick-Access Panel */}
        <section className="panel" aria-label="Acceso rápido más vendidos">
          <div className="panel-header" style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="panel-title" style={{ fontSize: '0.96rem' }}>
                <Flame size={18} color="var(--amber)" />
                Acceso Rápido · Top {topCount} Más Vendidos
              </h2>
              <span className="mora-badge ok" style={{ fontSize: '0.7rem' }}>
                {realSalesTopCount > 0
                  ? `${realSalesTopCount} actualizados con tus ventas`
                  : 'Se actualiza automático al vender'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div className="subtabs" style={{ padding: 2 }}>
                <button
                  type="button"
                  className={`subtab ${topCount === 15 ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => setTopCount(15)}
                >
                  Top 15
                </button>
                <button
                  type="button"
                  className={`subtab ${topCount === 20 ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => setTopCount(20)}
                >
                  Top 20
                </button>
              </div>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 32, height: 32 }}
                onClick={() => setTopExpanded((v) => !v)}
                aria-label={topExpanded ? 'Contraer acceso rápido' : 'Expandir acceso rápido'}
              >
                {topExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
          </div>

          {topExpanded && (
            <div className="panel-body" style={{ padding: '12px 14px' }}>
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
            </div>
          )}
        </section>

        {/* Smart Search by Article Type + Brand Facets */}
        <section className="panel" aria-label="Buscador rápido por tipo y marca">
          <div className="panel-header">
            <h2 className="panel-title">
              <ShoppingBag size={18} />
              Buscar por Tipo de Artículo y Marca
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowQuickAdd((v) => !v)}
            >
              <Plus size={15} />
              Venta libre
            </button>
          </div>

          <div className="panel-body">
            {showQuickAdd && (
              <form
                onSubmit={handleAddQuickManual}
                style={{
                  background: 'var(--bg-subtle)',
                  padding: 12,
                  borderRadius: 12,
                  marginBottom: 14,
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <input
                  type="text"
                  className="input"
                  placeholder="Ej: Pan fresco, Recarga, Bolsa de hielo..."
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  style={{ flex: '2 1 180px' }}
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
                  style={{ flex: '1 1 110px' }}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Agregar
                </button>
              </form>
            )}

            <div className="search-wrap">
              <Search size={18} className="search-icon" />
              <input
                id="pos-search-input"
                type="search"
                className="search-input"
                placeholder={`Escribe el tipo de artículo (ej: arroz, aceite, leche, café, huevos)...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar búsqueda"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* 1-tap Article Type Shortcuts */}
            <div className="chip-row" aria-label="Tipos de artículo rápidos">
              {QUICK_TYPES.map((t) => {
                const isActive = query.trim().toLowerCase() === t.toLowerCase();
                return (
                  <button
                    key={t}
                    type="button"
                    className={`chip type-chip ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCategory('TODOS');
                      setQuery(isActive ? '' : t);
                    }}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            {/* Dynamic Brand Facets when searching a type (e.g. "arroz" -> Roa, Diana, Supremo...) */}
            {query.trim() && brandFacets.length > 1 && (
              <div className="brand-filter-box">
                <div className="brand-filter-label">
                  <Tag size={13} />
                  Marcas de "{query.trim()}":
                </div>
                <div className="chip-row" style={{ padding: '4px 0 2px' }}>
                  <button
                    type="button"
                    className={`chip ${selectedBrand === 'TODAS' ? 'active' : ''}`}
                    onClick={() => setSelectedBrand('TODAS')}
                  >
                    Todas ({brandFacets.reduce((acc, b) => acc + b.total, 0)})
                  </button>
                  {brandFacets.map((b) => (
                    <button
                      key={b.marca}
                      type="button"
                      className={`chip ${selectedBrand === b.marca ? 'active' : ''}`}
                      onClick={() =>
                        setSelectedBrand(selectedBrand === b.marca ? 'TODAS' : b.marca)
                      }
                    >
                      {b.marca} ({b.total})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Category filter */}
            {!query.trim() && (
              <div className="chip-row" role="tablist" aria-label="Categorías">
                {categories.map((cat) => (
                  <button
                    key={cat.categoria}
                    type="button"
                    className={`chip ${selectedCategory === cat.categoria ? 'active' : ''}`}
                    onClick={() => setSelectedCategory(cat.categoria)}
                  >
                    {cat.categoria === 'TODOS'
                      ? `Todos (${cat.total.toLocaleString('es-CO')})`
                      : cat.categoria}
                  </button>
                ))}
              </div>
            )}

            {inventoryMatches.length > 0 && (
              <>
                <div className="section-sublabel">
                  <span>En tu inventario ({inventoryMatches.length})</span>
                  <span>Toca para agregar</span>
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
                              Stock: {item.stock}
                            </span>
                          </div>
                          <div className="product-name" style={{ marginTop: 6 }}>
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
                            <Plus size={16} />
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
                {query.trim()
                  ? `Todos los tipos y marcas de "${query.trim()}" (${catalogTotalMatches.toLocaleString('es-CO')} encontrados)`
                  : `Catálogo maestro (${(catalogStats?.total || 20250).toLocaleString('es-CO')} productos)`}
              </span>
              {loadingCatalog && <span>Buscando...</span>}
            </div>

            {catalogResults.length === 0 && !loadingCatalog ? (
              <div className="empty-state">
                <Search size={28} />
                <h3>Sin resultados para "{query}"</h3>
                <p>Prueba con otra palabra o usa "Venta libre" arriba para cobrar al instante.</p>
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
                          <div className="product-name" style={{ marginTop: 6 }}>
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
                            <Plus size={16} />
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
                      onClick={() => setResultLimit((prev) => Math.min(150, prev + 48))}
                    >
                      Ver más resultados ({catalogResults.length} de{' '}
                      {catalogTotalMatches.toLocaleString('es-CO')})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Right: Fast Checkout & Automatic WhatsApp */}
      <aside className="panel cart-panel" aria-label="Cuenta actual y cobro">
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

        <div className="panel-body">
          {cart.length === 0 ? (
            <div className="empty-state" style={{ padding: '22px 10px' }}>
              <ShoppingBag size={30} />
              <h3>Toca un producto del Top o del buscador</h3>
              <p>
                Cada venta actualiza tu Top 20 más vendidos, descuenta inventario y prepara
                el comprobante por WhatsApp en 1 toque.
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
                      <span>Precio:</span>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <UserCheck size={16} />
                <div>
                  <strong>{matchedCustomer.nombre}</strong>
                  <div style={{ fontSize: '0.75rem' }}>
                    {matchedCustomer.saldoDeuda > 0
                      ? `Saldo fiado actual: ${formatCOP(matchedCustomer.saldoDeuda)}`
                      : 'Cliente al día ($0 pendiente)'}
                  </div>
                </div>
              </div>
              {metodoPago === 'fiado' && (
                <span style={{ fontWeight: 800, fontSize: '0.78rem' }}>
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
        </div>
      </aside>
    </div>
  );
};
