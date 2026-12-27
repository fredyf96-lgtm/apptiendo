import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  Check,
  Package,
  PackagePlus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { CatalogProduct, CatalogStats, ProductoInventario } from '../types';
import { formatCOP } from '../utils/format';
import { CatalogDrilldown, type DrilldownSelection } from './CatalogDrilldown';

interface InventarioViewProps {
  inventario: ProductoInventario[];
  catalogStats: CatalogStats | null;
  onSaveItem: (item: {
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
  }) => Promise<boolean>;
  onAdjustStock: (item: ProductoInventario, delta: number) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const QUICK_ADD_PACKS = [0, 1, 6, 12, 24, 30];

export const InventarioView: React.FC<InventarioViewProps> = ({
  inventario,
  catalogStats,
  onSaveItem,
  onAdjustStock,
  onDeleteItem,
}) => {
  // Unified agile text search (same fast experience as Facturar)
  const [searchText, setSearchText] = useState('');
  const [resultLimit, setResultLimit] = useState(24);
  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Stock table filter
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Quick Restock + Price Confirmation Modal (triggered by tapping any search/drilldown card or row)
  const [restockTarget, setRestockTarget] = useState<DrilldownSelection | null>(null);
  const [unitsToAdd, setUnitsToAdd] = useState<string>('12');
  const [confirmPrice, setConfirmPrice] = useState<string>('');
  const [confirmCost, setConfirmCost] = useState<string>('');
  const [confirmMinStock, setConfirmMinStock] = useState<string>('3');
  const [savingRestock, setSavingRestock] = useState(false);

  // Full Manual Add / Full Edit Modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [marca, setMarca] = useState('');
  const [categoria, setCategoria] = useState('ABARROTES');
  const [tamano, setTamano] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [precioCosto, setPrecioCosto] = useState('');
  const [stock, setStock] = useState('12');
  const [stockMinimo, setStockMinimo] = useState('3');

  const isSearching = searchText.trim().length > 0;

  useEffect(() => {
    setResultLimit(24);
  }, [searchText]);

  // Direct text search over the 20,250-item catalog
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

  const invByCode = useMemo(
    () => new Map(inventario.map((i) => [i.codigo, i])),
    [inventario]
  );

  // Combined search results (store inventory first, then master catalog)
  const textSearchItems = useMemo<DrilldownSelection[]>(() => {
    if (!isSearching) return [];
    const q = searchText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const matchedInv: DrilldownSelection[] = inventario
      .filter((item) => {
        const hay = `${item.nombre} ${item.marca} ${item.codigo} ${item.categoria}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return q.split(/\s+/).every((tok) => hay.includes(tok));
      })
      .sort((a, b) => a.stock - b.stock)
      .map((inv) => ({
        key: `inv:${inv.id}`,
        codigo: inv.codigo,
        nombre: inv.nombre,
        marca: inv.marca,
        categoria: inv.categoria,
        tamano: inv.tamano,
        precio: inv.precioVenta,
        costo: inv.precioCosto,
        stock: inv.stock,
        stockMinimo: inv.stockMinimo,
        inventarioId: inv.id,
      }));

    const seen = new Set(matchedInv.map((m) => m.codigo));
    const matchedCat: DrilldownSelection[] = catalogResults
      .filter((p) => !seen.has(p.id))
      .map((p) => {
        const inv = invByCode.get(p.id);
        return {
          key: inv ? `inv:${inv.id}` : `cat:${p.id}`,
          codigo: p.id,
          nombre: p.nombre,
          marca: p.marca,
          categoria: p.categoria,
          tamano: p.tamano,
          precio: inv ? inv.precioVenta : p.precio || 0,
          costo: inv ? inv.precioCosto : Math.round((p.precio || 0) * 0.78),
          stock: inv?.stock,
          stockMinimo: inv?.stockMinimo,
          inventarioId: inv?.id,
        };
      });

    return [...matchedInv, ...matchedCat];
  }, [isSearching, searchText, inventario, catalogResults, invByCode]);

  const filteredStockList = useMemo(() => {
    return inventario
      .filter((i) => (!onlyLowStock ? true : i.stock <= i.stockMinimo))
      .sort((a, b) => a.stock - b.stock);
  }, [inventario, onlyLowStock]);

  const lowStockCount = useMemo(
    () => inventario.filter((i) => i.stock <= i.stockMinimo).length,
    [inventario]
  );

  const inventoryValue = useMemo(
    () => inventario.reduce((acc, i) => acc + i.stock * i.precioVenta, 0),
    [inventario]
  );

  function openQuickRestock(item: DrilldownSelection) {
    // Always resolve latest inventory state in case the item is already in the store
    const liveInv =
      (item.inventarioId && inventario.find((i) => i.id === item.inventarioId)) ||
      invByCode.get(item.codigo);

    const resolved: DrilldownSelection = liveInv
      ? {
          key: `inv:${liveInv.id}`,
          codigo: liveInv.codigo,
          nombre: liveInv.nombre,
          marca: liveInv.marca,
          categoria: liveInv.categoria,
          tamano: liveInv.tamano,
          precio: liveInv.precioVenta,
          costo: liveInv.precioCosto,
          stock: liveInv.stock,
          stockMinimo: liveInv.stockMinimo,
          inventarioId: liveInv.id,
        }
      : item;

    setRestockTarget(resolved);
    setUnitsToAdd(liveInv ? '6' : '12');
    setConfirmPrice(String(resolved.precio || 0));
    setConfirmCost(
      String(resolved.costo || Math.round((resolved.precio || 0) * 0.78))
    );
    setConfirmMinStock(String(resolved.stockMinimo ?? 3));
  }

  function adjustConfirmPrice(delta: number) {
    const current = Math.max(0, Math.round(Number(confirmPrice) || 0));
    const next = Math.max(0, current + delta);
    setConfirmPrice(String(next));
  }

  async function handleConfirmRestock(e: React.FormEvent) {
    e.preventDefault();
    if (!restockTarget || savingRestock) return;
    setSavingRestock(true);
    try {
      const addQty = Math.max(0, Math.round(Number(unitsToAdd) || 0));
      const baseStock = typeof restockTarget.stock === 'number' ? restockTarget.stock : 0;
      const nextStock = baseStock + addQty;
      const nextPrice = Math.max(0, Math.round(Number(confirmPrice) || 0));
      const nextCost = Math.max(
        0,
        Math.round(Number(confirmCost) || Math.round(nextPrice * 0.78))
      );
      const nextMin = Math.max(0, Math.round(Number(confirmMinStock) || 3));

      const ok = await onSaveItem({
        id: restockTarget.inventarioId,
        codigo: restockTarget.codigo,
        nombre: restockTarget.nombre,
        marca: restockTarget.marca || 'Genérica',
        categoria: restockTarget.categoria || 'ABARROTES',
        tamano: restockTarget.tamano || '',
        precioVenta: nextPrice,
        precioCosto: nextCost,
        stock: nextStock,
        stockMinimo: nextMin,
      });

      if (ok) {
        setRestockTarget(null);
      }
    } finally {
      setSavingRestock(false);
    }
  }

  function openNewManual() {
    setEditId(undefined);
    setCodigo('');
    setNombre('');
    setMarca('');
    setCategoria('ABARROTES');
    setTamano('');
    setPrecioVenta('');
    setPrecioCosto('');
    setStock('12');
    setStockMinimo('3');
    setManualModalOpen(true);
  }

  function openEdit(item: ProductoInventario) {
    setEditId(item.id);
    setCodigo(item.codigo);
    setNombre(item.nombre);
    setMarca(item.marca);
    setCategoria(item.categoria);
    setTamano(item.tamano);
    setPrecioVenta(String(item.precioVenta));
    setPrecioCosto(String(item.precioCosto));
    setStock(String(item.stock));
    setStockMinimo(String(item.stockMinimo));
    setManualModalOpen(true);
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const ok = await onSaveItem({
      id: editId,
      codigo: codigo.trim(),
      nombre: nombre.trim(),
      marca: marca.trim() || 'Genérica',
      categoria: categoria.trim() || 'ABARROTES',
      tamano: tamano.trim(),
      precioVenta: Math.round(Number(precioVenta) || 0),
      precioCosto: Math.round(Number(precioCosto) || 0),
      stock: Math.round(Number(stock) || 0),
      stockMinimo: Math.round(Number(stockMinimo) || 3),
    });
    if (ok) {
      setManualModalOpen(false);
    }
  }

  const parsedAddQty = Math.max(0, Math.round(Number(unitsToAdd) || 0));
  const parsedCurrentStock =
    restockTarget && typeof restockTarget.stock === 'number' ? restockTarget.stock : 0;
  const resultingStock = parsedCurrentStock + parsedAddQty;
  const parsedConfirmPrice = Math.max(0, Math.round(Number(confirmPrice) || 0));
  const parsedConfirmCost = Math.max(0, Math.round(Number(confirmCost) || 0));
  const liveMarginPct =
    parsedConfirmPrice > 0
      ? Math.round(((parsedConfirmPrice - parsedConfirmCost) / parsedConfirmPrice) * 100)
      : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Compact KPI Strip */}
      <div className="daily-strip" style={{ marginBottom: 0 }}>
        <div className="strip-card">
          <div className="strip-label">Productos en mi tienda</div>
          <div className="strip-value tabular">{inventario.length}</div>
          <div className="strip-sub">Se descuentan al vender</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Alertas de stock bajo</div>
          <div className={`strip-value tabular ${lowStockCount > 0 ? 'crimson' : 'emerald'}`}>
            {lowStockCount}
          </div>
          <div className="strip-sub">Por debajo del mínimo</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Valor inventario (venta)</div>
          <div className="strip-value emerald tabular">{formatCOP(inventoryValue)}</div>
          <div className="strip-sub">Mercancía disponible en estante</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Catálogo maestro listo</div>
          <div className="strip-value tabular">
            {(catalogStats?.total || 20250).toLocaleString('es-CO')}
          </div>
          <div className="strip-sub">Búsqueda ágil para surtir</div>
        </div>
      </div>

      {/* 1. AGILE SEARCH BAR (Identical speed to Facturar, but adds stock & confirms price) */}
      <div className="register-search-card">
        <div className="register-search-row">
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={20} className="search-icon" />
            <input
              type="search"
              className="search-input register-search-input"
              placeholder="¿Qué producto vas a surtir? Ej: arroz diana, leche, aceite..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              aria-label="Buscar producto para surtir inventario"
            />
            {searchText && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchText('')}
                aria-label="Limpiar búsqueda"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary register-free-btn"
            onClick={openNewManual}
            title="Crear un producto nuevo que no esté en el catálogo"
          >
            <PackagePlus size={16} />
            Nuevo
          </button>
        </div>
        <p style={{ margin: '8px 2px 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          Toca cualquier producto para <strong>sumar unidades al inventario</strong> y{' '}
          <strong>confirmar su precio de venta</strong> en segundos.
        </p>
      </div>

      {/* 2. SEARCH RESULTS OR 3-CLICK VISUAL CARD DRILL-DOWN */}
      {isSearching ? (
        <section>
          <div className="register-section-head">
            <h3 className="register-section-title">
              <Search size={17} color="var(--brand-emerald)" />
              Resultados para “{searchText.trim()}”
            </h3>
            <span className="register-section-hint">
              {loadingCatalog
                ? 'Buscando...'
                : `${Math.max(textSearchItems.length, catalogTotalMatches).toLocaleString('es-CO')} encontrados`}
            </span>
          </div>

          {textSearchItems.length === 0 && !loadingCatalog ? (
            <div className="panel" style={{ padding: 26, textAlign: 'center' }}>
              <p style={{ margin: '0 0 12px', color: 'var(--ink-secondary)' }}>
                No encontramos “{searchText.trim()}” en tu inventario ni en el catálogo.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  openNewManual();
                  setNombre(searchText.trim());
                }}
              >
                <PackagePlus size={15} />
                Crear “{searchText.trim()}” manualmente
              </button>
            </div>
          ) : (
            <>
              <div className="register-grid">
                {textSearchItems.map((item) => {
                  const hasStock = typeof item.stock === 'number';
                  const isLow =
                    hasStock &&
                    typeof item.stockMinimo === 'number' &&
                    item.stock! <= item.stockMinimo;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className="register-tile"
                      onClick={() => openQuickRestock(item)}
                    >
                      <div className="register-tile-top">
                        <span className="register-brand-tag">{item.marca}</span>
                        {hasStock ? (
                          <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                            Stock: {item.stock}
                          </span>
                        ) : (
                          <span className="register-rank">Catálogo</span>
                        )}
                      </div>
                      <div className="register-tile-name">{item.nombre}</div>
                      {item.tamano && <div className="register-tile-sub">{item.tamano}</div>}
                      <div className="register-tile-foot">
                        <span className="register-tile-price tabular">
                          {formatCOP(item.precio)}
                        </span>
                        <span className="register-add-btn" aria-hidden="true">
                          <Package size={16} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {catalogTotalMatches > catalogResults.length && (
                <div style={{ textAlign: 'center', marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setResultLimit((prev) => prev + 24)}
                  >
                    Ver más resultados
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <CatalogDrilldown
          mode="inventory"
          catalogStats={catalogStats}
          inventario={inventario}
          onSelectProduct={openQuickRestock}
        />
      )}

      {/* 3. COMPACT CURRENT STORE STOCK TABLE */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Boxes size={18} />
            Mi Stock Actual ({inventario.length})
          </h3>
          <button
            type="button"
            className={`chip ${onlyLowStock ? 'active' : ''}`}
            onClick={() => setOnlyLowStock((v) => !v)}
          >
            <AlertCircle size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
            Solo stock bajo ({lowStockCount})
          </button>
        </div>

        <div className="panel-body">
          {filteredStockList.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 12px' }}>
              <Boxes size={30} />
              <h3>
                {onlyLowStock
                  ? '¡Excelente! No tienes productos con stock bajo.'
                  : 'Aún no has surtido productos en tu inventario'}
              </h3>
              <p>
                Usa el buscador de arriba o las tarjetas de categorías para sumar tus primeros
                productos y confirmar sus precios.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Precio Venta</th>
                    <th>Stock</th>
                    <th>Surtir rápido</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStockList.map((item) => {
                    const isLow = item.stock <= item.stockMinimo;
                    return (
                      <tr key={item.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{item.nombre}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                            {item.marca} · {item.categoria}
                          </div>
                        </td>
                        <td className="tabular" style={{ fontWeight: 800 }}>
                          {formatCOP(item.precioVenta)}
                        </td>
                        <td>
                          <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                            {item.stock} uds {isLow ? '(Bajo)' : ''}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                openQuickRestock({
                                  key: `inv:${item.id}`,
                                  codigo: item.codigo,
                                  nombre: item.nombre,
                                  marca: item.marca,
                                  categoria: item.categoria,
                                  tamano: item.tamano,
                                  precio: item.precioVenta,
                                  costo: item.precioCosto,
                                  stock: item.stock,
                                  stockMinimo: item.stockMinimo,
                                  inventarioId: item.id,
                                })
                              }
                            >
                              <Tag size={13} />
                              Surtir / Precio
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onAdjustStock(item, 1)}
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onAdjustStock(item, 6)}
                            >
                              +6
                            </button>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEdit(item)}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label={`Eliminar ${item.nombre}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* SUPER-FAST MODAL: Surtir Unidades + Confirmar Precio */}
      {restockTarget && (
        <div className="modal-backdrop" onClick={() => setRestockTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Package size={18} color="var(--brand-emerald)" />
                  Surtir y Confirmar Precio
                </h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setRestockTarget(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmRestock}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Product summary banner */}
                <div className="restock-product-banner">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--brand-emerald-dark)', textTransform: 'uppercase' }}>
                      {restockTarget.marca} · {restockTarget.categoria}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', marginTop: 2 }}>
                      {restockTarget.nombre}
                    </div>
                    {restockTarget.tamano && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {restockTarget.tamano}
                      </div>
                    )}
                  </div>
                  <span className="stock-pill">
                    {typeof restockTarget.stock === 'number'
                      ? `Tienes: ${restockTarget.stock} uds`
                      : 'Nuevo en tienda'}
                  </span>
                </div>

                {/* Step 1: Units to add */}
                <div>
                  <label
                    htmlFor="restock-qty"
                    style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800, marginBottom: 8 }}
                  >
                    1. ¿Cuántas unidades agregas al inventario?
                  </label>
                  <div className="restock-pack-grid">
                    {QUICK_ADD_PACKS.map((pack) => {
                      const active = String(pack) === unitsToAdd;
                      return (
                        <button
                          key={pack}
                          type="button"
                          className={`restock-pack-btn ${active ? 'active' : ''}`}
                          onClick={() => setUnitsToAdd(String(pack))}
                        >
                          {pack === 0 ? 'Solo precio' : `+${pack}`}
                        </button>
                      );
                    })}
                  </div>
                  <div className="restock-stock-calc">
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', display: 'block' }}>
                        Otra cantidad
                      </span>
                      <input
                        id="restock-qty"
                        type="number"
                        className="input"
                        style={{ marginTop: 4, fontWeight: 800, fontSize: '1rem' }}
                        value={unitsToAdd}
                        onChange={(e) => setUnitsToAdd(e.target.value)}
                        min={0}
                        required
                      />
                    </div>
                    <div className="restock-result-box">
                      <span>Stock quedará en</span>
                      <strong className="tabular">{resultingStock} uds</strong>
                    </div>
                  </div>
                </div>

                {/* Step 2: Confirm sale price */}
                <div>
                  <label
                    htmlFor="restock-price"
                    style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800, marginBottom: 6 }}
                  >
                    2. Confirmar Precio de Venta (COP)
                  </label>
                  <div className="restock-price-row">
                    <input
                      id="restock-price"
                      type="number"
                      className="input restock-price-input tabular"
                      value={confirmPrice}
                      onChange={(e) => setConfirmPrice(e.target.value)}
                      min={0}
                      step={50}
                      required
                    />
                  </div>
                  <div className="restock-price-nudge">
                    {[-500, -100, 100, 500].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => adjustConfirmPrice(delta)}
                      >
                        {delta > 0 ? `+$${delta}` : `-$${Math.abs(delta)}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional cost & min stock */}
                <div className="form-grid-2">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="restock-cost">
                      Costo aprox. ({liveMarginPct >= 0 ? `Margen ~${liveMarginPct}%` : 'Revisar'})
                    </label>
                    <input
                      id="restock-cost"
                      type="number"
                      className="input"
                      value={confirmCost}
                      onChange={(e) => setConfirmCost(e.target.value)}
                      min={0}
                      step={50}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="restock-min">Avisar si baja de (uds)</label>
                    <input
                      id="restock-min"
                      type="number"
                      className="input"
                      value={confirmMinStock}
                      onChange={(e) => setConfirmMinStock(e.target.value)}
                      min={0}
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRestockTarget(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingRestock}>
                  <Check size={16} />
                  {savingRestock
                    ? 'Guardando...'
                    : parsedAddQty > 0
                    ? `Confirmar Precio y Sumar +${parsedAddQty}`
                    : `Confirmar Precio (${formatCOP(parsedConfirmPrice)})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Create / Full Edit Modal */}
      {manualModalOpen && (
        <div className="modal-backdrop" onClick={() => setManualModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editId ? 'Editar Producto' : 'Crear Producto Nuevo'}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setManualModalOpen(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveManual}>
              <div className="modal-body">
                <div className="field">
                  <label htmlFor="inv-name">Nombre del producto</label>
                  <input
                    id="inv-name"
                    type="text"
                    className="input"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    maxLength={160}
                    required
                  />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="inv-brand">Marca</label>
                    <input
                      id="inv-brand"
                      type="text"
                      className="input"
                      value={marca}
                      onChange={(e) => setMarca(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inv-cat">Categoría</label>
                    <select
                      id="inv-cat"
                      className="select"
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value)}
                    >
                      <option value="ABARROTES">ABARROTES</option>
                      <option value="DESAYUNO">DESAYUNO</option>
                      <option value="DROGUERIA">DROGUERIA</option>
                      <option value="ASEO PERSONAL">ASEO PERSONAL</option>
                      <option value="DESECHABLES">DESECHABLES</option>
                      <option value="LINEA HOGAR">LINEA HOGAR</option>
                      <option value="LINEA HIGIENICA">LINEA HIGIENICA</option>
                      <option value="BEBIDAS">BEBIDAS</option>
                    </select>
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="inv-pv">Precio de venta (COP)</label>
                    <input
                      id="inv-pv"
                      type="number"
                      className="input"
                      value={precioVenta}
                      onChange={(e) => setPrecioVenta(e.target.value)}
                      min={0}
                      step={50}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inv-pc">Precio de costo (COP)</label>
                    <input
                      id="inv-pc"
                      type="number"
                      className="input"
                      value={precioCosto}
                      onChange={(e) => setPrecioCosto(e.target.value)}
                      min={0}
                      step={50}
                    />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="inv-stock">Stock actual</label>
                    <input
                      id="inv-stock"
                      type="number"
                      className="input"
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      min={0}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inv-min">Alerta stock mínimo</label>
                    <input
                      id="inv-min"
                      type="number"
                      className="input"
                      value={stockMinimo}
                      onChange={(e) => setStockMinimo(e.target.value)}
                      min={0}
                      required
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setManualModalOpen(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Guardar en Inventario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
