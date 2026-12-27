import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  Check,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CatalogProduct, CatalogStats, ProductoInventario } from '../types';
import { formatCOP } from '../utils/format';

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

export const InventarioView: React.FC<InventarioViewProps> = ({
  inventario,
  catalogStats,
  onSaveItem,
  onAdjustStock,
  onDeleteItem,
}) => {
  const [subtab, setSubtab] = useState<'mio' | 'catalogo'>('mio');
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Master catalog search
  const [catQuery, setCatQuery] = useState('');
  const [catCategory, setCatCategory] = useState('TODOS');
  const [catItems, setCatItems] = useState<CatalogProduct[]>([]);
  const [catTotal, setCatTotal] = useState(0);
  const [loadingCat, setLoadingCat] = useState(false);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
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

  useEffect(() => {
    if (subtab !== 'catalogo') return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCat(true);
      try {
        const params = new URLSearchParams();
        if (catQuery.trim()) params.set('q', catQuery.trim());
        if (catCategory !== 'TODOS') params.set('categoria', catCategory);
        params.set('limit', '36');
        const res = await fetch(`/api/catalogo/search?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        setCatItems(data.items || []);
        setCatTotal(data.total || 0);
      } catch {
        // ignore abort
      } finally {
        setLoadingCat(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [subtab, catQuery, catCategory]);

  const inventoryCodes = useMemo(
    () => new Set(inventario.map((i) => i.codigo)),
    [inventario]
  );

  const filteredInv = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventario
      .filter((i) => {
        if (onlyLowStock && i.stock > i.stockMinimo) return false;
        if (!q) return true;
        return (
          i.nombre.toLowerCase().includes(q) ||
          i.marca.toLowerCase().includes(q) ||
          i.codigo.toLowerCase().includes(q) ||
          i.categoria.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.stock - b.stock);
  }, [inventario, search, onlyLowStock]);

  const lowStockCount = useMemo(
    () => inventario.filter((i) => i.stock <= i.stockMinimo).length,
    [inventario]
  );

  const inventoryValue = useMemo(
    () => inventario.reduce((acc, i) => acc + i.stock * i.precioVenta, 0),
    [inventario]
  );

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
    setModalOpen(true);
  }

  function openFromCatalog(prod: CatalogProduct) {
    setEditId(undefined);
    setCodigo(prod.id);
    setNombre(prod.nombre);
    setMarca(prod.marca);
    setCategoria(prod.categoria);
    setTamano(prod.tamano);
    setPrecioVenta(String(prod.precio || 0));
    setPrecioCosto(String(Math.round((prod.precio || 0) * 0.78)));
    setStock('12');
    setStockMinimo('3');
    setModalOpen(true);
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
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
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
      setModalOpen(false);
    }
  }

  return (
    <div>
      <div className="daily-strip">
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
          <div className="strip-sub">Por debajo del stock mínimo</div>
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
          <div className="strip-sub">Artículos precargados para activar</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="subtabs">
            <button
              type="button"
              className={`subtab ${subtab === 'mio' ? 'active' : ''}`}
              onClick={() => setSubtab('mio')}
            >
              Mi Inventario ({inventario.length})
            </button>
            <button
              type="button"
              className={`subtab ${subtab === 'catalogo' ? 'active' : ''}`}
              onClick={() => setSubtab('catalogo')}
            >
              Catálogo Maestro ({(catalogStats?.total || 20250).toLocaleString('es-CO')})
            </button>
          </div>

          <button type="button" className="btn btn-primary btn-sm" onClick={openNewManual}>
            <PackagePlus size={15} />
            Nuevo Producto
          </button>
        </div>

        <div className="panel-body">
          {subtab === 'mio' ? (
            <>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                <div className="search-wrap" style={{ flex: '1 1 260px' }}>
                  <Search size={18} className="search-icon" />
                  <input
                    type="search"
                    className="search-input"
                    placeholder="Buscar en mi inventario..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className={`chip ${onlyLowStock ? 'active' : ''}`}
                  onClick={() => setOnlyLowStock((v) => !v)}
                  style={{ padding: '0 16px', height: 46 }}
                >
                  <AlertCircle size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                  Solo stock bajo ({lowStockCount})
                </button>
              </div>

              {filteredInv.length === 0 ? (
                <div className="empty-state">
                  <Boxes size={34} />
                  <h3>Tu inventario está listo para arrancar</h3>
                  <p>
                    Explora la pestaña <strong>Catálogo Maestro</strong> con tus 20,250
                    productos o simplemente empieza a vender en el POS: cada artículo vendido
                    se activa automáticamente aquí.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => setSubtab('catalogo')}
                  >
                    Explorar 20,250 productos
                  </button>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Venta</th>
                        <th>Costo / Margen</th>
                        <th>Stock</th>
                        <th>Surtir rápido</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredInv.map((item) => {
                        const margin =
                          item.precioVenta > 0
                            ? Math.round(
                                ((item.precioVenta - item.precioCosto) / item.precioVenta) * 100
                              )
                            : 0;
                        const isLow = item.stock <= item.stockMinimo;
                        return (
                          <tr key={item.id}>
                            <td>
                              <div style={{ fontWeight: 700 }}>{item.nombre}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                                {item.marca} · {item.categoria} · #{item.codigo}
                              </div>
                            </td>
                            <td className="tabular" style={{ fontWeight: 800 }}>
                              {formatCOP(item.precioVenta)}
                            </td>
                            <td className="tabular">
                              <div>{formatCOP(item.precioCosto)}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--brand-emerald)' }}>
                                Margen ~{margin}%
                              </div>
                            </td>
                            <td>
                              <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                                {item.stock} uds {isLow ? '(Bajo)' : ''}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'inline-flex', gap: 5 }}>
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
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => onAdjustStock(item, 12)}
                                >
                                  +12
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
            </>
          ) : (
            <>
              <div className="search-wrap">
                <Search size={18} className="search-icon" />
                <input
                  type="search"
                  className="search-input"
                  placeholder="Busca en los 20,250 productos (nombre, marca o código)..."
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                />
              </div>

              <div className="chip-row">
                <button
                  type="button"
                  className={`chip ${catCategory === 'TODOS' ? 'active' : ''}`}
                  onClick={() => setCatCategory('TODOS')}
                >
                  Todos
                </button>
                {catalogStats?.categorias.map((c) => (
                  <button
                    key={c.categoria}
                    type="button"
                    className={`chip ${catCategory === c.categoria ? 'active' : ''}`}
                    onClick={() => setCatCategory(c.categoria)}
                  >
                    {c.categoria} ({c.total.toLocaleString('es-CO')})
                  </button>
                ))}
              </div>

              <div className="section-sublabel">
                <span>Mostrando {catItems.length} de {catTotal.toLocaleString('es-CO')} resultados</span>
                {loadingCat && <span>Buscando...</span>}
              </div>

              <div className="product-grid">
                {catItems.map((prod) => {
                  const alreadyAdded = inventoryCodes.has(prod.id);
                  return (
                    <div key={prod.id} className="product-card" style={{ cursor: 'default' }}>
                      <div>
                        <div className="product-meta-top">
                          <span className="cat-tag">{prod.categoria}</span>
                          <span className="mono-num" style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                            {prod.id}
                          </span>
                        </div>
                        <div className="product-name" style={{ marginTop: 6 }}>
                          {prod.nombre}
                        </div>
                        <div className="product-brand">
                          {prod.marca}
                          {prod.tamano ? ` · ${prod.tamano}` : ''}
                        </div>
                      </div>
                      <div className="product-footer">
                        <span className="product-price tabular">{formatCOP(prod.precio)}</span>
                        {alreadyAdded ? (
                          <span className="mora-badge ok">
                            <Check size={12} /> En tienda
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openFromCatalog(prod)}
                          >
                            <Plus size={14} /> Activar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal: Guardar / Activar Producto */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editId ? 'Editar Producto' : 'Agregar Producto a mi Tienda'}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave}>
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
                  onClick={() => setModalOpen(false)}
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
