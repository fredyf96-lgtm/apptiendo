import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  FolderOpen,
  Minus,
  Package,
  Plus,
  ShoppingBasket,
  Tag,
} from 'lucide-react';
import type { BrandFacet, CatalogProduct, CatalogStats, ProductoInventario } from '../types';
import { formatCOP } from '../utils/format';

export interface DrilldownSelection {
  key: string;
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  tamano: string;
  precio: number;
  costo: number;
  stock?: number;
  stockMinimo?: number;
  inventarioId?: string;
}

interface CatalogDrilldownProps {
  mode: 'pos' | 'inventory';
  catalogStats: CatalogStats | null;
  inventario: ProductoInventario[];
  cartQtyByKey?: Map<string, number>;
  onSelectProduct: (item: DrilldownSelection) => void;
  onDecrementProduct?: (item: DrilldownSelection) => void;
  onQuickIncrementStock?: (item: DrilldownSelection) => void;
}

interface TypeOption {
  tipo: string;
  query: string;
  total: number;
}

const CAT_LABELS: Record<string, { label: string; emoji: string }> = {
  ABARROTES: { label: 'Abarrotes', emoji: '🛒' },
  DESAYUNO: { label: 'Desayuno', emoji: '☕' },
  'ASEO PERSONAL': { label: 'Aseo Personal', emoji: '🧴' },
  DROGUERIA: { label: 'Droguería', emoji: '💊' },
  'LINEA HOGAR': { label: 'Línea Hogar', emoji: '🏠' },
  DESECHABLES: { label: 'Desechables', emoji: '🥤' },
  'LINEA HIGIENICA': { label: 'Línea Higiénica', emoji: '🧻' },
};

export const CatalogDrilldown: React.FC<CatalogDrilldownProps> = ({
  mode,
  catalogStats,
  inventario,
  cartQtyByKey,
  onSelectProduct,
  onDecrementProduct,
  onQuickIncrementStock,
}) => {
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<TypeOption | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);

  const [types, setTypes] = useState<TypeOption[]>([]);
  const [brands, setBrands] = useState<BrandFacet[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(false);

  // Step 2: Load types for selected category
  useEffect(() => {
    if (!selectedCat) {
      setTypes([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/catalogo/types?categoria=${encodeURIComponent(selectedCat)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { types: [] }))
      .then((d) => setTypes(d.types || []))
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [selectedCat]);

  // Step 3: Load brands for selected category + type
  useEffect(() => {
    if (!selectedCat || !selectedType) {
      setBrands([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({
      categoria: selectedCat,
      tipo: selectedType.tipo,
    });
    fetch(`/api/catalogo/brands?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { brands: [] }))
      .then((d) => setBrands(d.brands || []))
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [selectedCat, selectedType]);

  // Step 4: Load exact presentations for selected category + type + brand
  useEffect(() => {
    if (!selectedCat || !selectedType || !selectedBrand) {
      setProducts([]);
      setTotalProducts(0);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({
      categoria: selectedCat,
      tipo: selectedType.tipo,
      limit: '48',
    });
    if (selectedBrand !== '__TODAS__') {
      params.set('marca', selectedBrand);
    }
    fetch(`/api/catalogo/search?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { items: [], total: 0 }))
      .then((d) => {
        setProducts(d.items || []);
        setTotalProducts(d.total || 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [selectedCat, selectedType, selectedBrand]);

  // Merge store inventory matches for Step 4
  const mergedPresentations = useMemo<DrilldownSelection[]>(() => {
    if (!selectedCat || !selectedType || !selectedBrand) return [];

    const invByCode = new Map(inventario.map((i) => [i.codigo, i]));
    const normQuery = selectedType.query
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    const storeMatches: DrilldownSelection[] = inventario
      .filter((i) => {
        if (i.categoria.toUpperCase() !== selectedCat.toUpperCase()) return false;
        const nameNorm = `${i.nombre} ${i.marca}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (!nameNorm.includes(normQuery)) return false;
        if (
          selectedBrand !== '__TODAS__' &&
          i.marca.toLowerCase() !== selectedBrand.toLowerCase()
        ) {
          return false;
        }
        return true;
      })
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

    const seen = new Set(storeMatches.map((s) => s.codigo));
    const catMatches: DrilldownSelection[] = products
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

    return [...storeMatches, ...catMatches];
  }, [selectedCat, selectedType, selectedBrand, inventario, products]);

  function handleBack() {
    if (selectedBrand) {
      setSelectedBrand(null);
    } else if (selectedType) {
      setSelectedType(null);
    } else if (selectedCat) {
      setSelectedCat(null);
    }
  }

  function resetAll() {
    setSelectedCat(null);
    setSelectedType(null);
    setSelectedBrand(null);
  }

  const stepNumber = !selectedCat ? 1 : !selectedType ? 2 : !selectedBrand ? 3 : 4;
  const stepPrompt =
    stepNumber === 1
      ? 'Paso 1: Elige una categoría'
      : stepNumber === 2
      ? 'Paso 2: Elige el tipo de producto'
      : stepNumber === 3
      ? 'Paso 3: Elige la marca'
      : mode === 'pos'
      ? 'Toca la presentación para facturar'
      : 'Toca la presentación para contar unidades y confirmar precio';

  const catDisplay = selectedCat ? CAT_LABELS[selectedCat]?.label || selectedCat : '';

  return (
    <section className="drilldown-card" aria-label="Búsqueda por tarjetas paso a paso">
      <div className="drilldown-header">
        <div>
          <h3 className="drilldown-title">
            <FolderOpen size={17} color="var(--brand-emerald)" />
            Buscar por Categorías (3 clics)
          </h3>
          <p className="drilldown-step-label">{stepPrompt}</p>
        </div>
        {selectedCat && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleBack}>
            <ArrowLeft size={14} />
            Atrás
          </button>
        )}
      </div>

      {/* Clickable Breadcrumb Trail: Categorías > Abarrotes > Arroz > Diana */}
      {selectedCat && (
        <div className="drilldown-breadcrumbs" aria-label="Ruta actual">
          <button type="button" className="crumb-btn" onClick={resetAll}>
            Categorías
          </button>
          <ChevronRight size={13} />
          <button
            type="button"
            className={`crumb-btn ${!selectedType ? 'current' : ''}`}
            onClick={() => {
              setSelectedType(null);
              setSelectedBrand(null);
            }}
          >
            {catDisplay}
          </button>
          {selectedType && (
            <>
              <ChevronRight size={13} />
              <button
                type="button"
                className={`crumb-btn ${!selectedBrand ? 'current' : ''}`}
                onClick={() => setSelectedBrand(null)}
              >
                {selectedType.tipo}
              </button>
            </>
          )}
          {selectedBrand && (
            <>
              <ChevronRight size={13} />
              <span className="crumb-btn current">
                {selectedBrand === '__TODAS__' ? 'Todas las marcas' : selectedBrand}
              </span>
            </>
          )}
        </div>
      )}

      {/* STEP 1: CATEGORIES */}
      {stepNumber === 1 && (
        <div className="drill-choice-grid">
          {(catalogStats?.categorias || []).map((c) => {
            const meta = CAT_LABELS[c.categoria] || { label: c.categoria, emoji: '📦' };
            return (
              <button
                key={c.categoria}
                type="button"
                className="drill-choice-card"
                onClick={() => setSelectedCat(c.categoria)}
              >
                <span className="drill-emoji" aria-hidden="true">
                  {meta.emoji}
                </span>
                <div className="drill-choice-text">
                  <strong>{meta.label}</strong>
                  <span>{c.total.toLocaleString('es-CO')} artículos</span>
                </div>
                <ChevronRight size={16} className="drill-arrow" />
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 2: PRODUCT TYPES INSIDE CATEGORY */}
      {stepNumber === 2 && (
        loading ? (
          <div className="drill-loading">Cargando tipos de {catDisplay}...</div>
        ) : (
          <div className="drill-choice-grid">
            {types.map((t) => (
              <button
                key={t.tipo}
                type="button"
                className="drill-choice-card"
                onClick={() => setSelectedType(t)}
              >
                <ShoppingBasket size={18} color="var(--brand-emerald)" />
                <div className="drill-choice-text">
                  <strong>{t.tipo}</strong>
                  <span>{t.total} opciones</span>
                </div>
                <ChevronRight size={16} className="drill-arrow" />
              </button>
            ))}
          </div>
        )
      )}

      {/* STEP 3: BRANDS INSIDE CATEGORY + TYPE */}
      {stepNumber === 3 && (
        loading ? (
          <div className="drill-loading">Cargando marcas de {selectedType?.tipo}...</div>
        ) : (
          <div className="drill-choice-grid">
            <button
              type="button"
              className="drill-choice-card all-brands"
              onClick={() => setSelectedBrand('__TODAS__')}
            >
              <Tag size={17} color="var(--brand-emerald)" />
              <div className="drill-choice-text">
                <strong>Todas las marcas</strong>
                <span>Ver presentaciones</span>
              </div>
              <ChevronRight size={16} className="drill-arrow" />
            </button>
            {brands.map((b) => (
              <button
                key={b.marca}
                type="button"
                className="drill-choice-card"
                onClick={() => setSelectedBrand(b.marca)}
              >
                <Tag size={16} color="var(--ink-muted)" />
                <div className="drill-choice-text">
                  <strong>{b.marca}</strong>
                  <span>
                    {b.total} {b.total === 1 ? 'presentación' : 'presentaciones'}
                  </span>
                </div>
                <ChevronRight size={16} className="drill-arrow" />
              </button>
            ))}
          </div>
        )
      )}

      {/* STEP 4: EXACT PRESENTATIONS (1 CLICK TO BILL OR RESTOCK!) */}
      {stepNumber === 4 && (
        loading ? (
          <div className="drill-loading">Cargando presentaciones...</div>
        ) : mergedPresentations.length === 0 ? (
          <div className="drill-loading">
            No encontramos presentaciones para esta selección. Prueba con "Todas las marcas".
          </div>
        ) : (
          <>
            <div className="register-grid">
              {mergedPresentations.map((item) => {
                const qty = cartQtyByKey?.get(item.key) || 0;
                const hasStock = typeof item.stock === 'number';
                const isLow =
                  hasStock &&
                  typeof item.stockMinimo === 'number' &&
                  item.stock! <= item.stockMinimo;
                const showPosStepper = mode === 'pos' && qty > 0 && Boolean(onDecrementProduct);
                const showInvStepper =
                  mode === 'inventory' &&
                  hasStock &&
                  Boolean(item.inventarioId) &&
                  Boolean(onDecrementProduct) &&
                  Boolean(onQuickIncrementStock);

                return (
                  <div
                    key={item.key}
                    role="button"
                    tabIndex={0}
                    className={`register-tile ${qty > 0 ? 'in-cart' : ''}`}
                    onClick={() => onSelectProduct(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectProduct(item);
                      }
                    }}
                  >
                    <div className="register-tile-top">
                      <span className="register-brand-tag">{item.marca}</span>
                      {mode === 'pos' && qty > 0 ? (
                        <span className="register-qty-badge">
                          <Check size={12} /> {qty}
                        </span>
                      ) : hasStock ? (
                        <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                          Conteo: {item.stock}
                        </span>
                      ) : null}
                    </div>
                    <div className="register-tile-name">{item.nombre}</div>
                    {item.tamano && <div className="register-tile-sub">{item.tamano}</div>}
                    <div className="register-tile-foot">
                      <span className="register-tile-price tabular">
                        {formatCOP(item.precio)}
                      </span>
                      {showPosStepper ? (
                        <div
                          className="register-tile-stepper"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="register-step-btn minus"
                            aria-label={`Restar 1 ${item.nombre}`}
                            onClick={() => onDecrementProduct?.(item)}
                          >
                            <Minus size={14} />
                          </button>
                          <span className="register-step-qty tabular">{qty}</span>
                          <button
                            type="button"
                            className="register-step-btn plus"
                            aria-label={`Sumar 1 ${item.nombre}`}
                            onClick={() => onSelectProduct(item)}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      ) : showInvStepper ? (
                        <div
                          className="register-tile-stepper"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="register-step-btn minus"
                            aria-label={`Restar 1 unidad a ${item.nombre}`}
                            disabled={(item.stock ?? 0) <= 0}
                            onClick={() => onDecrementProduct?.(item)}
                          >
                            <Minus size={14} />
                          </button>
                          <span className="register-step-qty tabular">{item.stock}</span>
                          <button
                            type="button"
                            className="register-step-btn plus"
                            aria-label={`Sumar 1 unidad a ${item.nombre}`}
                            onClick={() => onQuickIncrementStock?.(item)}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      ) : (
                        <span className="register-add-btn" aria-hidden="true">
                          {mode === 'pos' ? <Plus size={18} /> : <Package size={16} />}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {totalProducts > mergedPresentations.length && (
              <p style={{ margin: '10px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)', textAlign: 'center' }}>
                Mostrando {mergedPresentations.length} presentaciones principales.
              </p>
            )}
          </>
        )
      )}
    </section>
  );
};
