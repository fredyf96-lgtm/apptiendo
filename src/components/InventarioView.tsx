import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Search,
  Shirt,
  ShoppingCart,
  Sparkles,
  Trash2,
  Truck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type {
  BusinessVertical,
  CatalogProduct,
  CatalogStats,
  InventoryItemType,
  ProductoInventario,
} from '../types';
import { getVerticalMeta } from '../config/verticals';
import {
  getSuggestedInsumosCatalog,
  getSuggestedSellableCatalog,
  type SuggestedCatalogItem,
} from '../data/verticalCatalogs';
import type { InventoryItemInput } from '../services/storeService';
import { formatCOP } from '../utils/format';
import { CatalogDrilldown, type DrilldownSelection } from './CatalogDrilldown';

interface InventarioViewProps {
  vertical?: BusinessVertical;
  inventario: ProductoInventario[];
  catalogStats: CatalogStats | null;
  onSaveItem: (item: InventoryItemInput) => Promise<boolean>;
  onSaveBatch?: (items: InventoryItemInput[]) => Promise<boolean>;
  onAdjustStock: (item: ProductoInventario, delta: number) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  canDelete?: boolean;
}

const QUICK_COUNT_PACKS = [0, 1, 6, 12, 24, 30];

const SIZE_SCALES: Record<
  'letras' | 'infantil' | 'jeans' | 'calzado',
  { label: string; sizes: string[] }
> = {
  letras: { label: 'Pijamas / Ropa (XS - XXL)', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única'] },
  infantil: { label: 'Infantil (4 - 14)', sizes: ['4', '6', '8', '10', '12', '14'] },
  jeans: { label: 'Pantalones / Jeans (6 - 16)', sizes: ['6', '8', '10', '12', '14', '16'] },
  calzado: { label: 'Calzado (35 - 41)', sizes: ['35', '36', '37', '38', '39', '40', '41'] },
};

function extractSizeFromItem(item: ProductoInventario): string {
  if (item.talla && item.talla.trim()) return item.talla.trim();
  const match = (item.tamano || '').match(/talla\s+([A-Za-z0-9/ÁÉÍÓÚáéíóú]+)/i);
  if (match) return match[1].toUpperCase();
  return item.tamano || 'Única';
}

function extractColorFromItem(item: ProductoInventario): string {
  if (item.color && item.color.trim()) return item.color.trim();
  const parts = (item.tamano || '').split('·').map((s) => s.trim());
  if (parts.length > 1) return parts[1];
  return '';
}

export const InventarioView: React.FC<InventarioViewProps> = ({
  vertical = 'tienda',
  inventario,
  catalogStats,
  onSaveItem,
  onSaveBatch,
  onAdjustStock,
  onDeleteItem,
  canDelete = true,
}) => {
  const vMeta = getVerticalMeta(vertical);

  // For food verticals: separate raw kitchen ingredients (Insumos) from sellable Menu (Platos)
  const [foodSubTab, setFoodSubTab] = useState<'insumo' | 'plato'>('insumo');

  // Search
  const [searchText, setSearchText] = useState('');
  const [expandedSearchGroupKey, setExpandedSearchGroupKey] = useState<string | null>(null);
  const [resultLimit, setResultLimit] = useState(24);
  const [catalogResults, setCatalogResults] = useState<CatalogProduct[]>([]);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  useEffect(() => {
    setExpandedSearchGroupKey(null);
  }, [searchText]);

  // Filters
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Quick Count + Price + Supplier Modal
  const [countTarget, setCountTarget] = useState<
    (DrilldownSelection & { proveedor?: string; tipoItem?: InventoryItemType; talla?: string; color?: string }) | null
  >(null);
  const [countMode, setCountMode] = useState<'exact' | 'add'>('exact');
  const [countQty, setCountQty] = useState<string>('0');
  const [confirmPrice, setConfirmPrice] = useState<string>('');
  const [confirmProvider, setConfirmProvider] = useState<string>('');
  const [confirmBrand, setConfirmBrand] = useState<string>('');
  const [confirmMinStock, setConfirmMinStock] = useState<string>('3');
  const [savingCount, setSavingCount] = useState(false);

  // Manual Create Modal (supports Style+Size Matrix for Moda, Insumo vs Plato for Food, Product for Tienda)
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [marca, setMarca] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [categoria, setCategoria] = useState(vMeta.categories[0] || 'ABARROTES');
  const [tamano, setTamano] = useState('');
  const [colorInput, setColorInput] = useState('');
  const [sizeScale, setSizeScale] = useState<'letras' | 'infantil' | 'jeans' | 'calzado'>('letras');
  const [sizeCounts, setSizeCounts] = useState<Record<string, string>>({
    S: '4',
    M: '6',
    L: '4',
    XL: '2',
  });
  const [precioVenta, setPrecioVenta] = useState('');
  const [stock, setStock] = useState('10');
  const [stockMinimo, setStockMinimo] = useState('3');
  const [savingManual, setSavingManual] = useState(false);

  // Suggested base catalog UI state (for Moda/Pijamas, Comidas Rápidas, Restaurante)
  const [suggestedCatFilter, setSuggestedCatFilter] = useState<string>('TODAS');
  const [showSuggestedPanel, setShowSuggestedPanel] = useState<boolean>(true);
  const [loadingSuggestedBase, setLoadingSuggestedBase] = useState<boolean>(false);

  const isSearching = searchText.trim().length > 0;
  const activeFoodMode = vMeta.usesKitchenIngredients ? foodSubTab : null;

  useEffect(() => {
    setResultLimit(24);
  }, [searchText]);

  // Reset food subtab & suggested filters when switching verticals
  useEffect(() => {
    if (vMeta.usesKitchenIngredients) {
      setFoodSubTab('insumo');
    }
    setOnlyLowStock(false);
    setSuggestedCatFilter('TODAS');
    setShowSuggestedPanel(true);
  }, [vertical, vMeta.usesKitchenIngredients]);

  useEffect(() => {
    setSuggestedCatFilter('TODAS');
  }, [foodSubTab]);

  // Direct text search over the 20,000-item grocery catalog (ONLY for Tienda de Barrio)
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

  // Scope inventory by food subtab when in Comidas Rápidas / Restaurante
  const scopedInventario = useMemo(() => {
    if (!vMeta.usesKitchenIngredients) return inventario;
    if (foodSubTab === 'insumo') {
      return inventario.filter((i) => i.tipoItem === 'insumo');
    }
    return inventario.filter((i) => i.tipoItem !== 'insumo');
  }, [inventario, vMeta.usesKitchenIngredients, foodSubTab]);

  const insumosCount = useMemo(
    () => inventario.filter((i) => i.tipoItem === 'insumo').length,
    [inventario]
  );
  const platosCount = useMemo(
    () => inventario.filter((i) => i.tipoItem !== 'insumo').length,
    [inventario]
  );

  const invByCode = useMemo(
    () => new Map(inventario.map((i) => [i.codigo, i])),
    [inventario]
  );

  const existingScopedNames = useMemo(
    () => new Set(scopedInventario.map((i) => i.nombre.trim().toLowerCase())),
    [scopedInventario]
  );

  // Vertical-specific suggested base catalog (Moda 36 Bogotá pijamas, Food 24 insumos / 28-30 platos)
  const suggestedCatalogList = useMemo<SuggestedCatalogItem[]>(() => {
    if (vMeta.usesMasterCatalog) return [];
    if (vMeta.usesKitchenIngredients) {
      return foodSubTab === 'insumo'
        ? getSuggestedInsumosCatalog(vertical)
        : getSuggestedSellableCatalog(vertical);
    }
    return getSuggestedSellableCatalog(vertical);
  }, [vMeta.usesMasterCatalog, vMeta.usesKitchenIngredients, foodSubTab, vertical]);

  const suggestedCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of suggestedCatalogList) {
      const c = item.categoria.toUpperCase();
      counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [suggestedCatalogList]);

  const filteredSuggestedList = useMemo(() => {
    if (suggestedCatFilter === 'TODAS') return suggestedCatalogList;
    return suggestedCatalogList.filter(
      (i) => i.categoria.toUpperCase() === suggestedCatFilter
    );
  }, [suggestedCatalogList, suggestedCatFilter]);

  const suggestedPendingStarterCount = useMemo(() => {
    if (vMeta.hasSizeColorVariants) {
      return suggestedCatalogList.filter(
        (s) => s.starter && !existingScopedNames.has(s.nombre.trim().toLowerCase())
      ).length;
    }
    return suggestedCatalogList.filter(
      (s) => !existingScopedNames.has(s.nombre.trim().toLowerCase()) && !invByCode.has(s.codigo)
    ).length;
  }, [suggestedCatalogList, existingScopedNames, invByCode, vMeta.hasSizeColorVariants]);

  // Combined search results (store inventory first, then master catalog for tienda OR vertical suggested catalog)
  const textSearchItems = useMemo(() => {
    if (!isSearching) return [];
    const q = searchText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const matchedInv = scopedInventario
      .filter((item) => {
        const hay = `${item.nombre} ${item.marca} ${item.proveedor || ''} ${item.codigo} ${item.categoria} ${item.tamano} ${item.talla || ''} ${item.color || ''}`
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
        proveedor: inv.proveedor || '',
        tipoItem: inv.tipoItem,
        talla: inv.talla,
        color: inv.color,
        categoria: inv.categoria,
        tamano: inv.tamano,
        precio: inv.precioVenta,
        costo: inv.precioCosto,
        stock: inv.stock,
        stockMinimo: inv.stockMinimo,
        inventarioId: inv.id,
        suggestedRef: undefined as SuggestedCatalogItem | undefined,
      }));

    if (!vMeta.usesMasterCatalog) {
      const seenNames = new Set(matchedInv.map((m) => m.nombre.trim().toLowerCase()));
      const matchedSug = suggestedCatalogList
        .filter((s) => {
          if (seenNames.has(s.nombre.trim().toLowerCase())) return false;
          const hay = `${s.nombre} ${s.categoria} ${s.tamano} ${(s.tallas || []).join(' ')} ${s.codigo}`
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          return q.split(/\s+/).every((tok) => hay.includes(tok));
        })
        .map((s) => ({
          key: `sug:${s.codigo}`,
          codigo: s.codigo,
          nombre: s.nombre,
          marca: '',
          proveedor: '',
          tipoItem: s.tipoItem,
          talla: undefined as string | undefined,
          color: undefined as string | undefined,
          categoria: s.categoria,
          tamano: s.tallas ? `Tallas: ${s.tallas.join(', ')}` : s.tamano,
          precio: s.precioVenta,
          costo: s.precioCosto,
          stock: undefined as number | undefined,
          stockMinimo: s.stockMinimo,
          inventarioId: undefined as string | undefined,
          suggestedRef: s as SuggestedCatalogItem | undefined,
        }));
      return [...matchedInv, ...matchedSug];
    }

    const seen = new Set(matchedInv.map((m) => m.codigo));
    const matchedCat = catalogResults
      .filter((p) => !seen.has(p.id))
      .map((p) => {
        const inv = invByCode.get(p.id);
        return {
          key: inv ? `inv:${inv.id}` : `cat:${p.id}`,
          codigo: p.id,
          nombre: p.nombre,
          marca: p.marca,
          proveedor: inv?.proveedor || '',
          tipoItem: inv?.tipoItem,
          talla: inv?.talla,
          color: inv?.color,
          categoria: p.categoria,
          tamano: p.tamano,
          precio: inv ? inv.precioVenta : p.precio || 0,
          costo: inv ? inv.precioCosto : 0,
          stock: inv?.stock,
          stockMinimo: inv?.stockMinimo,
          inventarioId: inv?.id,
          suggestedRef: undefined as SuggestedCatalogItem | undefined,
        };
      });

    return [...matchedInv, ...matchedCat];
  }, [
    isSearching,
    searchText,
    scopedInventario,
    vMeta.usesMasterCatalog,
    catalogResults,
    invByCode,
    suggestedCatalogList,
  ]);

  const searchModaGroups = useMemo(() => {
    if (!isSearching || !vMeta.hasSizeColorVariants) return [];
    const sizeOrder = [
      '4', '6', '8', '10', '12', '14', '16',
      'XS', 'S', 'M', 'L', 'XL', 'XXL', 'ÚNICA',
      '35', '36', '37', '38', '39', '40', '41',
    ];
    const map = new Map<
      string,
      {
        groupKey: string;
        nombre: string;
        marca: string;
        proveedor: string;
        categoria: string;
        color: string;
        precio: number;
        totalStock: number;
        hasRealStock: boolean;
        suggestedRef?: SuggestedCatalogItem;
        suggestedSizes: string[];
        variants: { size: string; item: (typeof textSearchItems)[number]; invMatch?: ProductoInventario }[];
      }
    >();

    for (const item of textSearchItems) {
      if (item.suggestedRef) {
        const groupKey = `sug||${item.nombre.toLowerCase()}||${item.categoria.toLowerCase()}`;
        if (!map.has(groupKey)) {
          map.set(groupKey, {
            groupKey,
            nombre: item.nombre,
            marca: '',
            proveedor: '',
            categoria: item.categoria,
            color: '',
            precio: item.precio,
            totalStock: 0,
            hasRealStock: false,
            suggestedRef: item.suggestedRef,
            suggestedSizes: item.suggestedRef.tallas || ['S', 'M', 'L', 'XL'],
            variants: [],
          });
        }
        continue;
      }

      const invMatch = item.inventarioId
        ? inventario.find((i) => i.id === item.inventarioId)
        : undefined;
      const color = invMatch ? extractColorFromItem(invMatch) : item.color || '';
      const size = invMatch
        ? extractSizeFromItem(invMatch)
        : item.talla?.trim() || item.tamano || 'Única';
      const groupKey = `${item.nombre.toLowerCase()}||${color.toLowerCase()}||${(item.marca || '').toLowerCase()}`;
      const existing = map.get(groupKey);
      if (existing) {
        existing.totalStock += item.stock ?? 0;
        if (!existing.proveedor && item.proveedor) existing.proveedor = item.proveedor;
        existing.variants.push({ size, item, invMatch });
      } else {
        map.set(groupKey, {
          groupKey,
          nombre: item.nombre,
          marca: (item.marca || '').trim(),
          proveedor: item.proveedor || '',
          categoria: item.categoria,
          color,
          precio: item.precio,
          totalStock: item.stock ?? 0,
          hasRealStock: true,
          suggestedSizes: [],
          variants: [{ size, item, invMatch }],
        });
      }
    }

    return Array.from(map.values()).map((g) => ({
      ...g,
      variants: g.variants.sort((a, b) => {
        const ia = sizeOrder.indexOf(a.size.toUpperCase());
        const ib = sizeOrder.indexOf(b.size.toUpperCase());
        if (ia >= 0 && ib >= 0) return ia - ib;
        return a.size.localeCompare(b.size);
      }),
    }));
  }, [isSearching, vMeta.hasSizeColorVariants, textSearchItems, inventario]);

  const filteredStockList = useMemo(() => {
    return scopedInventario
      .filter((i) => (!onlyLowStock ? true : i.stock <= i.stockMinimo))
      .sort((a, b) => a.stock - b.stock);
  }, [scopedInventario, onlyLowStock]);

  // Grouped style cards for Moda (Estilo + Color + Marca -> array of size SKUs)
  const modaStyleGroups = useMemo(() => {
    if (!vMeta.hasSizeColorVariants) return [];
    const map = new Map<
      string,
      {
        groupKey: string;
        nombre: string;
        marca: string;
        proveedor: string;
        categoria: string;
        color: string;
        precioVenta: number;
        totalStock: number;
        hasLow: boolean;
        variants: { size: string; item: ProductoInventario }[];
      }
    >();

    for (const item of filteredStockList) {
      const color = extractColorFromItem(item);
      const size = extractSizeFromItem(item);
      const groupKey = `${item.nombre.toLowerCase()}||${color.toLowerCase()}||${(item.marca || '').toLowerCase()}`;
      const existing = map.get(groupKey);
      if (existing) {
        existing.totalStock += item.stock;
        if (item.stock <= item.stockMinimo) existing.hasLow = true;
        if (!existing.proveedor && item.proveedor) existing.proveedor = item.proveedor;
        existing.variants.push({ size, item });
      } else {
        map.set(groupKey, {
          groupKey,
          nombre: item.nombre,
          marca: (item.marca || '').trim(),
          proveedor: item.proveedor || '',
          categoria: item.categoria,
          color,
          precioVenta: item.precioVenta,
          totalStock: item.stock,
          hasLow: item.stock <= item.stockMinimo,
          variants: [{ size, item }],
        });
      }
    }

    const sizeOrder = [
      '4', '6', '8', '10', '12', '14', '16',
      'XS', 'S', 'M', 'L', 'XL', 'XXL', 'ÚNICA',
      '35', '36', '37', '38', '39', '40', '41',
    ];
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        variants: g.variants.sort((a, b) => {
          const ia = sizeOrder.indexOf(a.size.toUpperCase());
          const ib = sizeOrder.indexOf(b.size.toUpperCase());
          if (ia >= 0 && ib >= 0) return ia - ib;
          return a.size.localeCompare(b.size);
        }),
      }))
      .sort((a, b) => Number(b.hasLow) - Number(a.hasLow) || a.totalStock - b.totalStock);
  }, [vMeta.hasSizeColorVariants, filteredStockList]);

  // Suggestions to restock ("Sugerencia de surtido") ONLY derived from low stock / high sales
  const restockSuggestions = useMemo(() => {
    const source = vMeta.usesKitchenIngredients
      ? inventario.filter((i) => i.tipoItem === 'insumo')
      : inventario;
    return source
      .filter((i) => i.stock <= i.stockMinimo)
      .sort((a, b) => (b.ventasTotales || 0) - (a.ventasTotales || 0) || a.stock - b.stock);
  }, [inventario, vMeta.usesKitchenIngredients]);

  const lowStockCount = useMemo(
    () => scopedInventario.filter((i) => i.stock <= i.stockMinimo).length,
    [scopedInventario]
  );

  const totalUnitsCounted = useMemo(
    () => scopedInventario.reduce((acc, i) => acc + i.stock, 0),
    [scopedInventario]
  );

  const uniqueProvidersCount = useMemo(() => {
    const set = new Set(
      scopedInventario
        .map((i) => (i.proveedor || '').trim())
        .filter((p) => p && p !== 'Cocina Interna')
    );
    return set.size;
  }, [scopedInventario]);

  function openQuickCount(
    item: DrilldownSelection & {
      proveedor?: string;
      tipoItem?: InventoryItemType;
      talla?: string;
      color?: string;
    }
  ) {
    const liveInv =
      (item.inventarioId && inventario.find((i) => i.id === item.inventarioId)) ||
      invByCode.get(item.codigo);

    const resolved = liveInv
      ? {
          key: `inv:${liveInv.id}`,
          codigo: liveInv.codigo,
          nombre: liveInv.nombre,
          marca: liveInv.marca,
          proveedor: liveInv.proveedor || '',
          tipoItem: liveInv.tipoItem,
          talla: liveInv.talla,
          color: liveInv.color,
          categoria: liveInv.categoria,
          tamano: liveInv.tamano,
          precio: liveInv.precioVenta,
          costo: liveInv.precioCosto,
          stock: liveInv.stock,
          stockMinimo: liveInv.stockMinimo,
          inventarioId: liveInv.id,
        }
      : item;

    setCountTarget(resolved);
    setCountMode(liveInv ? 'exact' : 'add');
    setCountQty(String(liveInv ? liveInv.stock : 12));
    setConfirmPrice(String(resolved.precio || 0));
    setConfirmBrand(resolved.marca || '');
    setConfirmProvider(resolved.proveedor || '');
    setConfirmMinStock(String(resolved.stockMinimo ?? 3));
  }

  function adjustConfirmPrice(delta: number) {
    const current = Math.max(0, Math.round(Number(confirmPrice) || 0));
    setConfirmPrice(String(Math.max(0, current + delta)));
  }

  async function handleConfirmCount(e: React.FormEvent) {
    e.preventDefault();
    if (!countTarget || savingCount) return;
    setSavingCount(true);
    try {
      const qtyVal = Math.max(0, Math.round(Number(countQty) || 0));
      const baseStock = typeof countTarget.stock === 'number' ? countTarget.stock : 0;
      const nextStock = countMode === 'exact' ? qtyVal : baseStock + qtyVal;
      const nextPrice =
        countTarget.tipoItem === 'insumo'
          ? 0
          : Math.max(0, Math.round(Number(confirmPrice) || 0));
      const nextMin = Math.max(0, Math.round(Number(confirmMinStock) || 3));

      const ok = await onSaveItem({
        id: countTarget.inventarioId,
        codigo: countTarget.codigo,
        nombre: countTarget.nombre,
        marca:
          confirmBrand.trim() ||
          (vMeta.usesMasterCatalog ? countTarget.marca || 'Genérica' : ''),
        proveedor: confirmProvider.trim(),
        tipoItem:
          countTarget.tipoItem ||
          (vMeta.usesKitchenIngredients ? foodSubTab : 'producto'),
        ...(countTarget.talla ? { talla: countTarget.talla } : {}),
        ...(countTarget.color ? { color: countTarget.color } : {}),
        categoria: countTarget.categoria || 'ABARROTES',
        tamano: countTarget.tamano || '',
        precioVenta: nextPrice,
        precioCosto: countTarget.costo || 0,
        stock: nextStock,
        stockMinimo: nextMin,
      });

      if (ok) {
        setCountTarget(null);
      }
    } finally {
      setSavingCount(false);
    }
  }

  function openNewManual() {
    const defaultCats =
      vMeta.usesKitchenIngredients && foodSubTab === 'insumo'
        ? vMeta.ingredientCategories || vMeta.categories
        : vMeta.categories;
    setCodigo('');
    setNombre('');
    setMarca('');
    setProveedor('');
    setCategoria(defaultCats[0] || 'ABARROTES');
    setTamano('');
    setColorInput('');
    setSizeScale('letras');
    setSizeCounts({ S: '4', M: '6', L: '4', XL: '2' });
    setPrecioVenta('');
    setStock('10');
    setStockMinimo('3');
    setManualModalOpen(true);
  }

  // Open pre-filled count/style modal from a suggested vertical catalog item (no brand/supplier forced)
  function openFromSuggested(sug: SuggestedCatalogItem) {
    if (vMeta.hasSizeColorVariants) {
      const isKids = sug.tallas?.some((t) => ['4', '6', '8', '10', '12', '14'].includes(t));
      const scale: 'letras' | 'infantil' = isKids ? 'infantil' : 'letras';
      const initialCounts: Record<string, string> = {};
      const targetSizes = sug.tallas && sug.tallas.length > 0 ? sug.tallas : ['S', 'M', 'L', 'XL'];
      for (const sz of targetSizes) {
        initialCounts[sz] = String(sug.stockSugerido || 3);
      }
      setCodigo(sug.codigo);
      setNombre(sug.nombre);
      setMarca('');
      setProveedor('');
      setCategoria(sug.categoria);
      setTamano('');
      setColorInput('');
      setSizeScale(scale);
      setSizeCounts(initialCounts);
      setPrecioVenta(String(sug.precioVenta || 0));
      setStock(String(sug.stockSugerido || 3));
      setStockMinimo(String(sug.stockMinimo || 2));
      setManualModalOpen(true);
      return;
    }

    openQuickCount({
      key: `sug:${sug.codigo}`,
      codigo: sug.codigo,
      nombre: sug.nombre,
      marca: '',
      proveedor: '',
      tipoItem: sug.tipoItem,
      categoria: sug.categoria,
      tamano: sug.tamano,
      precio: sug.precioVenta,
      costo: sug.precioCosto,
      stockMinimo: sug.stockMinimo,
    });
    setCountMode('exact');
    setCountQty(String(sug.stockSugerido || 10));
  }

  // One-click starter pack loader into real store inventory (skips any already registered items)
  async function handleLoadSuggestedStarter() {
    if (loadingSuggestedBase || suggestedCatalogList.length === 0) return;
    setLoadingSuggestedBase(true);
    try {
      const batchItems: InventoryItemInput[] = [];

      if (vMeta.hasSizeColorVariants) {
        // Load Top 12 starter Bogotá pijamas in sizes S, M, L (36 clean SKU records, no brand/supplier)
        const starters = suggestedCatalogList.filter(
          (s) => s.starter && !existingScopedNames.has(s.nombre.trim().toLowerCase())
        );
        for (const s of starters) {
          const coreSizes =
            s.tallas && s.tallas.length > 0
              ? s.tallas.filter((sz) => ['S', 'M', 'L', 'Única'].includes(sz))
              : ['S', 'M', 'L'];
          const finalSizes = coreSizes.length > 0 ? coreSizes : s.tallas!.slice(0, 3);
          for (const sz of finalSizes) {
            const code = `${s.codigo}-${sz}`.slice(0, 40);
            if (invByCode.has(code)) continue;
            batchItems.push({
              codigo: code,
              nombre: s.nombre,
              marca: '',
              proveedor: '',
              tipoItem: 'producto',
              talla: sz,
              color: '',
              categoria: s.categoria,
              tamano: `Talla ${sz}`,
              precioVenta: s.precioVenta,
              precioCosto: s.precioCosto,
              stock: s.stockSugerido || 3,
              stockMinimo: s.stockMinimo || 2,
            });
          }
        }
      } else {
        for (const s of suggestedCatalogList) {
          if (
            existingScopedNames.has(s.nombre.trim().toLowerCase()) ||
            invByCode.has(s.codigo)
          ) {
            continue;
          }
          batchItems.push({
            codigo: s.codigo,
            nombre: s.nombre,
            marca: '',
            proveedor: '',
            tipoItem: s.tipoItem,
            categoria: s.categoria,
            tamano: s.tamano,
            precioVenta: s.tipoItem === 'insumo' ? 0 : s.precioVenta,
            precioCosto: s.precioCosto,
            stock: s.stockSugerido,
            stockMinimo: s.stockMinimo,
          });
        }
      }

      if (batchItems.length === 0) return;

      if (onSaveBatch) {
        await onSaveBatch(batchItems);
      } else {
        for (const bi of batchItems) {
          await onSaveItem(bi);
        }
      }
    } finally {
      setLoadingSuggestedBase(false);
    }
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim() || savingManual) return;
    setSavingManual(true);
    try {
      const isInsumo = vMeta.usesKitchenIngredients && foodSubTab === 'insumo';
      const itemType: InventoryItemType = vMeta.usesKitchenIngredients
        ? foodSubTab
        : 'producto';

      // MODA: Save ALL entered sizes under the same style in 1 atomic batch!
      if (vMeta.hasSizeColorVariants) {
        const activeSizes = SIZE_SCALES[sizeScale].sizes
          .map((sz) => ({
            size: sz,
            qty: Math.max(0, Math.round(Number(sizeCounts[sz]) || 0)),
          }))
          .filter((entry) => entry.qty > 0);

        const sizesToCreate =
          activeSizes.length > 0 ? activeSizes : [{ size: 'Única', qty: Math.max(0, Math.round(Number(stock) || 1)) }];

        const cleanColor = colorInput.trim();
        const codeBase = (
          codigo.trim() ||
          `M-${nombre.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toUpperCase() || 'EST'}-${Date.now().toString().slice(-3)}`
        ).slice(0, 28);

        const batchItems: InventoryItemInput[] = sizesToCreate.map(({ size, qty }) => {
          const labelTamano = cleanColor ? `Talla ${size} · ${cleanColor}` : `Talla ${size}`;
          return {
            codigo: `${codeBase}-${size.replace(/\s+/g, '')}`.slice(0, 40),
            nombre: nombre.trim(),
            marca: marca.trim(),
            proveedor: proveedor.trim(),
            tipoItem: 'producto',
            talla: size,
            color: cleanColor,
            categoria: categoria.trim() || 'PIJAMAS TÉRMICAS',
            tamano: labelTamano,
            precioVenta: Math.max(0, Math.round(Number(precioVenta) || 0)),
            precioCosto: 0,
            stock: qty,
            stockMinimo: Math.max(0, Math.round(Number(stockMinimo) || 2)),
          };
        });

        let ok = false;
        if (onSaveBatch && batchItems.length > 1) {
          ok = await onSaveBatch(batchItems);
        } else {
          ok = true;
          for (const bi of batchItems) {
            const singleOk = await onSaveItem(bi);
            if (!singleOk) ok = false;
          }
        }
        if (ok) {
          setManualModalOpen(false);
        }
        return;
      }

      const ok = await onSaveItem({
        codigo: codigo.trim(),
        nombre: nombre.trim(),
        marca: marca.trim(),
        proveedor: proveedor.trim(),
        tipoItem: itemType,
        categoria: categoria.trim() || vMeta.categories[0] || 'ABARROTES',
        tamano: tamano.trim(),
        precioVenta: isInsumo ? 0 : Math.max(0, Math.round(Number(precioVenta) || 0)),
        precioCosto: 0,
        stock: Math.max(0, Math.round(Number(stock) || 0)),
        stockMinimo: Math.max(0, Math.round(Number(stockMinimo) || 3)),
      });
      if (ok) {
        setManualModalOpen(false);
      }
    } finally {
      setSavingManual(false);
    }
  }

  const parsedCountQty = Math.max(0, Math.round(Number(countQty) || 0));
  const parsedCurrentStock =
    countTarget && typeof countTarget.stock === 'number' ? countTarget.stock : 0;
  const resultingStock =
    countMode === 'exact' ? parsedCountQty : parsedCurrentStock + parsedCountQty;
  const parsedConfirmPrice = Math.max(0, Math.round(Number(confirmPrice) || 0));

  const manualCategories =
    vMeta.usesKitchenIngredients && foodSubTab === 'insumo'
      ? vMeta.ingredientCategories || vMeta.categories
      : vMeta.categories;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Food verticals: Clean switcher between Insumos de Cocina (Conteo) and Carta/Platos */}
      {vMeta.usesKitchenIngredients && (
        <div className="clientes-subnav" role="tablist" aria-label="Insumos de cocina y Carta de platos">
          <button
            type="button"
            role="tab"
            aria-selected={foodSubTab === 'insumo'}
            className={`clientes-subnav-btn ${foodSubTab === 'insumo' ? 'active' : ''}`}
            onClick={() => {
              setFoodSubTab('insumo');
              setOnlyLowStock(false);
            }}
          >
            <ChefHat size={16} />
            Conteo de Insumos ({insumosCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={foodSubTab === 'plato'}
            className={`clientes-subnav-btn ${foodSubTab === 'plato' ? 'active' : ''}`}
            onClick={() => {
              setFoodSubTab('plato');
              setOnlyLowStock(false);
            }}
          >
            <UtensilsCrossed size={16} />
            Carta / Platos a la Venta ({platosCount})
          </button>
        </div>
      )}

      {/* Compact KPI Strip */}
      <div className="daily-strip" style={{ marginBottom: 0 }}>
        <div className="strip-card">
          <div className="strip-label">
            {activeFoodMode === 'insumo'
              ? 'Insumos en conteo'
              : activeFoodMode === 'plato'
              ? 'Platos en carta'
              : vMeta.hasSizeColorVariants
              ? 'Referencias / Tallas'
              : 'Productos en conteo'}
          </div>
          <div className="strip-value tabular">{scopedInventario.length}</div>
          <div className="strip-sub">
            {activeFoodMode === 'insumo'
              ? 'Queso, carne, pan, arroz y materia prima'
              : vMeta.hasSizeColorVariants
              ? `${modaStyleGroups.length} estilos registrados`
              : 'Se descuentan automáticamente al vender'}
          </div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Unidades contadas</div>
          <div className="strip-value emerald tabular">{totalUnitsCounted.toLocaleString('es-CO')}</div>
          <div className="strip-sub">Existencias totales actuales</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Sugeridos para surtir</div>
          <div className={`strip-value tabular ${lowStockCount > 0 ? 'crimson' : 'emerald'}`}>
            {lowStockCount}
          </div>
          <div className="strip-sub">Por debajo del mínimo definido</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">
            {vMeta.usesMasterCatalog ? 'Proveedores / Catálogo' : 'Proveedores registrados'}
          </div>
          <div className="strip-value tabular">
            {uniqueProvidersCount > 0
              ? uniqueProvidersCount
              : vMeta.usesMasterCatalog
              ? (catalogStats?.total || 20000).toLocaleString('es-CO')
              : '0'}
          </div>
          <div className="strip-sub">
            {uniqueProvidersCount > 0
              ? 'Vinculados para sugerencia de surtido'
              : 'Agrega proveedor al contar o crear'}
          </div>
        </div>
      </div>

      {/* Suggestion to restock banner (Surtir ONLY appears as an automated suggestion!) */}
      {restockSuggestions.length > 0 && activeFoodMode !== 'plato' && (
        <div className="restock-suggestion-banner">
          <div className="restock-suggestion-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShoppingCart size={17} color="var(--crimson-ink)" />
              <div>
                <strong>
                  Sugerencia de surtido ({restockSuggestions.length}{' '}
                  {activeFoodMode === 'insumo' ? 'insumos' : 'productos'} bajos)
                </strong>
                <span>
                  Basada en tu último conteo físico y ritmo de ventas.
                </span>
              </div>
            </div>
            <button
              type="button"
              className={`chip ${onlyLowStock ? 'active' : ''}`}
              onClick={() => setOnlyLowStock((v) => !v)}
            >
              {onlyLowStock ? 'Ver todo el conteo' : 'Ver lista a surtir'}
            </button>
          </div>
          <div className="restock-suggestion-pills">
            {restockSuggestions.slice(0, 6).map((item) => (
              <span key={item.id} className="suggestion-pill">
                <strong>{item.nombre}</strong>
                {item.talla ? ` (${item.talla})` : ''} · Quedan {item.stock}
                {item.proveedor ? ` · Prov: ${item.proveedor}` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 1. AGILE SEARCH BAR FOR COUNTING */}
      <div className="register-search-card">
        <div className="register-search-row">
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={20} className="search-icon" />
            <input
              type="search"
              className="search-input register-search-input"
              placeholder={
                activeFoodMode === 'plato'
                  ? 'Buscar plato o bebida de la carta para ajustar precio...'
                  : vMeta.labels.stockSearchPlaceholder
              }
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              aria-label="Buscar para contar inventario"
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
          >
            <PackagePlus size={16} />
            {vMeta.hasSizeColorVariants
              ? 'Nuevo estilo'
              : activeFoodMode === 'insumo'
              ? 'Nuevo insumo'
              : activeFoodMode === 'plato'
              ? 'Nuevo plato'
              : 'Crear producto'}
          </button>
        </div>
        <p style={{ margin: '8px 2px 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          {activeFoodMode === 'insumo' ? (
            <>
              Registra el <strong>conteo físico de tus insumos de cocina</strong> (queso, pan, arroz,
              carnes) con su <strong>marca y proveedor</strong>.
            </>
          ) : vMeta.hasSizeColorVariants ? (
            <>
              Agrupa cada <strong>estilo con sus tallas (S, M, L, XL...)</strong>, marca y proveedor
              para llevar conteo real y analizar qué tallas rotan más.
            </>
          ) : (
            <>
              Toca cualquier producto para <strong>contar unidades</strong>, registrar su{' '}
              <strong>marca y proveedor</strong> y confirmar su precio de venta.
            </>
          )}
        </p>
      </div>

      {/* 2. SEARCH RESULTS OR 3-CLICK VISUAL CARD DRILL-DOWN (Tienda only) */}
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
                : vMeta.hasSizeColorVariants
                ? `${searchModaGroups.length} ${searchModaGroups.length === 1 ? 'referencia' : 'referencias'} · toca para ver tallas`
                : `${(vMeta.usesMasterCatalog ? Math.max(textSearchItems.length, catalogTotalMatches) : textSearchItems.length).toLocaleString('es-CO')} encontrados`}
            </span>
          </div>

          {textSearchItems.length === 0 && !loadingCatalog ? (
            <div className="panel" style={{ padding: 26, textAlign: 'center' }}>
              <p style={{ margin: '0 0 12px', color: 'var(--ink-secondary)' }}>
                No encontramos “{searchText.trim()}” en tu conteo
                {vMeta.usesMasterCatalog ? ' ni en el catálogo' : ''}.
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
                Crear “{searchText.trim()}”
              </button>
            </div>
          ) : vMeta.hasSizeColorVariants ? (
            <div className="moda-pos-grid">
              {searchModaGroups.map((group) => {
                const isExpanded =
                  searchModaGroups.length === 1 || expandedSearchGroupKey === group.groupKey;
                const sizeLabels = group.hasRealStock
                  ? group.variants.map((v) => v.size)
                  : group.suggestedSizes;

                return (
                  <div
                    key={group.groupKey}
                    className={`moda-pos-card moda-search-card ${isExpanded ? 'expanded' : ''}`}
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
                          {group.hasRealStock ? (
                            <span className="stock-pill">Conteo: {group.totalStock}</span>
                          ) : (
                            <span className="suggested-pill">Base sugerida</span>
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
                          <span>
                            {sizeLabels.length}{' '}
                            {sizeLabels.length === 1 ? 'talla' : 'tallas'}:{' '}
                            <strong>{sizeLabels.join(' · ')}</strong>
                          </span>
                        </div>
                        <span className="moda-search-toggle-pill">
                          {isExpanded ? (
                            <>
                              Ocultar <ChevronUp size={14} />
                            </>
                          ) : (
                            <>
                              Ver tallas <ChevronDown size={14} />
                            </>
                          )}
                        </span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="moda-search-sizes-drawer">
                        {group.hasRealStock ? (
                          <>
                            <div className="moda-search-drawer-hint">
                              Toca una talla para editar conteo/precio, o ajusta con − / +:
                            </div>
                            <div className="moda-pos-sizes">
                              {group.variants.map(({ size, item, invMatch }) => {
                                const isLow =
                                  typeof item.stock === 'number' &&
                                  typeof item.stockMinimo === 'number' &&
                                  item.stock <= item.stockMinimo;
                                return (
                                  <div key={item.key} className="moda-size-tap-wrap">
                                    {invMatch && (
                                      <button
                                        type="button"
                                        className="moda-size-minus-btn"
                                        aria-label={`Restar 1 talla ${size} de ${group.nombre}`}
                                        disabled={invMatch.stock <= 0}
                                        onClick={() => onAdjustStock(invMatch, -1)}
                                      >
                                        <Minus size={13} />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className={`moda-size-tap-btn ${isLow ? 'low' : ''}`}
                                      onClick={() => openQuickCount(item)}
                                      title={`Contar talla ${size} · Actual: ${item.stock ?? 0}`}
                                    >
                                      <strong>{size}</strong>
                                      <span>{item.stock ?? 0} uds</span>
                                    </button>
                                    {invMatch && (
                                      <button
                                        type="button"
                                        className="moda-size-plus-btn"
                                        aria-label={`Sumar 1 talla ${size} de ${group.nombre}`}
                                        onClick={() => onAdjustStock(invMatch, 1)}
                                      >
                                        <Plus size={13} />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="moda-search-drawer-hint">
                              Base sugerida: toca cualquier talla para registrar el conteo de esta referencia:
                            </div>
                            <div className="moda-pos-sizes">
                              {group.suggestedSizes.map((size) => (
                                <button
                                  key={size}
                                  type="button"
                                  className="moda-size-tap-btn"
                                  onClick={() =>
                                    group.suggestedRef && openFromSuggested(group.suggestedRef)
                                  }
                                >
                                  <strong>{size}</strong>
                                  <span>+ Contar</span>
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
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
                  const invMatch = item.inventarioId
                    ? inventario.find((i) => i.id === item.inventarioId)
                    : undefined;
                  return (
                    <div
                      key={item.key}
                      role="button"
                      tabIndex={0}
                      className={`register-tile ${hasStock && (item.stock ?? 0) > 0 ? 'in-cart' : ''}`}
                      onClick={() => {
                        if (item.suggestedRef) {
                          openFromSuggested(item.suggestedRef);
                        } else {
                          openQuickCount(item);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (item.suggestedRef) {
                            openFromSuggested(item.suggestedRef);
                          } else {
                            openQuickCount(item);
                          }
                        }
                      }}
                    >
                      <div className="register-tile-top">
                        <span className="register-brand-tag">{item.marca || item.categoria}</span>
                        {hasStock ? (
                          <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                            Conteo: {item.stock}
                          </span>
                        ) : (
                          <span className="suggested-pill">Base sugerida</span>
                        )}
                      </div>
                      <div className="register-tile-name">{item.nombre}</div>
                      {(item.tamano || item.proveedor) && (
                        <div className="register-tile-sub">
                          {[item.tamano, item.proveedor ? `Prov: ${item.proveedor}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      <div className="register-tile-foot">
                        <span className="register-tile-price tabular">
                          {item.tipoItem === 'insumo' ? item.tamano || 'Insumo' : formatCOP(item.precio)}
                        </span>
                        {invMatch ? (
                          <div
                            className="register-tile-stepper"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="register-step-btn minus"
                              aria-label={`Restar 1 a ${item.nombre}`}
                              disabled={invMatch.stock <= 0}
                              onClick={() => onAdjustStock(invMatch, -1)}
                            >
                              <Minus size={14} />
                            </button>
                            <span className="register-step-qty tabular">{invMatch.stock}</span>
                            <button
                              type="button"
                              className="register-step-btn plus"
                              aria-label={`Sumar 1 a ${item.nombre}`}
                              onClick={() => onAdjustStock(invMatch, 1)}
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        ) : (
                          <span className="register-add-btn" aria-hidden="true">
                            <ClipboardCheck size={16} />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {vMeta.usesMasterCatalog && catalogTotalMatches > catalogResults.length && (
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
      ) : vMeta.usesMasterCatalog ? (
        <CatalogDrilldown
          mode="inventory"
          catalogStats={catalogStats}
          inventario={inventario}
          onSelectProduct={openQuickCount}
          onDecrementProduct={(sel) => {
            const invMatch = sel.inventarioId
              ? inventario.find((i) => i.id === sel.inventarioId)
              : undefined;
            if (invMatch && invMatch.stock > 0) {
              onAdjustStock(invMatch, -1);
            }
          }}
          onQuickIncrementStock={(sel) => {
            const invMatch = sel.inventarioId
              ? inventario.find((i) => i.id === sel.inventarioId)
              : undefined;
            if (invMatch) {
              onAdjustStock(invMatch, 1);
            }
          }}
        />
      ) : suggestedCatalogList.length > 0 ? (
        /* VERTICAL SUGGESTED BASE CATALOG (Pijamas Bogotá 36, Comidas Rápidas & Restaurante Insumos + Platos) */
        <section className="drilldown-card suggested-catalog-card" aria-label="Inventario base sugerido">
          <div className="suggested-catalog-head">
            <div style={{ minWidth: 0 }}>
              <h3 className="register-section-title" style={{ margin: 0 }}>
                <Sparkles size={17} color="var(--brand-emerald)" />
                {vMeta.hasSizeColorVariants
                  ? `Pijamas sugeridas para Bogotá (${suggestedCatalogList.length} estilos)`
                  : activeFoodMode === 'insumo'
                  ? `Insumos base sugeridos para cocina (${suggestedCatalogList.length})`
                  : `Platos y bebidas sugeridos (${suggestedCatalogList.length})`}
              </h3>
              <p className="suggested-catalog-sub">
                {vMeta.hasSizeColorVariants
                  ? 'Sin marca ni proveedor para arrancar rápido: toca cualquier estilo para contar sus tallas y editar marca o proveedor cuando quieras.'
                  : activeFoodMode === 'insumo'
                  ? 'Base de materia prima clave para tu cocina. Toca cualquiera para registrar cuánto tienes hoy o cárgala completa en 1 clic.'
                  : 'Platos y bebidas de mayor rotación en Colombia. Toca cualquiera para confirmar precio o carga toda la carta base en 1 clic.'}
              </p>
            </div>
            <div className="suggested-catalog-actions">
              {suggestedPendingStarterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={loadingSuggestedBase}
                  onClick={handleLoadSuggestedStarter}
                >
                  <Sparkles size={14} />
                  {loadingSuggestedBase
                    ? 'Cargando base...'
                    : vMeta.hasSizeColorVariants
                    ? `Cargar Top ${suggestedPendingStarterCount} pijamas (S/M/L)`
                    : activeFoodMode === 'insumo'
                    ? `Cargar ${suggestedPendingStarterCount} insumos`
                    : `Cargar ${suggestedPendingStarterCount} platos`}
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowSuggestedPanel((v) => !v)}
                aria-expanded={showSuggestedPanel}
              >
                {showSuggestedPanel ? 'Ocultar base' : 'Ver catálogo base'}
                <ChevronDown
                  size={14}
                  style={{
                    transform: showSuggestedPanel ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>
            </div>
          </div>

          {showSuggestedPanel && (
            <>
              <div className="category-chips-scroll" style={{ marginTop: 12, marginBottom: 12 }}>
                <button
                  type="button"
                  className={`chip ${suggestedCatFilter === 'TODAS' ? 'active' : ''}`}
                  onClick={() => setSuggestedCatFilter('TODAS')}
                >
                  Todas ({suggestedCatalogList.length})
                </button>
                {suggestedCategories.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    className={`chip ${suggestedCatFilter === c.name ? 'active' : ''}`}
                    onClick={() => setSuggestedCatFilter(c.name)}
                  >
                    {c.name} ({c.count})
                  </button>
                ))}
              </div>

              <div className="register-grid">
                {filteredSuggestedList.map((sug) => {
                  const alreadyAdded =
                    existingScopedNames.has(sug.nombre.trim().toLowerCase()) ||
                    invByCode.has(sug.codigo);
                  return (
                    <div
                      key={sug.codigo}
                      role="button"
                      tabIndex={0}
                      className={`register-tile ${alreadyAdded ? 'in-cart' : ''}`}
                      onClick={() => openFromSuggested(sug)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openFromSuggested(sug);
                        }
                      }}
                    >
                      <div className="register-tile-top">
                        <span className="register-brand-tag">{sug.categoria}</span>
                        {alreadyAdded ? (
                          <span className="stock-pill">✓ En tu inventario</span>
                        ) : (
                          <span className="suggested-pill">Sugerido</span>
                        )}
                      </div>
                      <div className="register-tile-name">{sug.nombre}</div>
                      <div className="register-tile-sub">
                        {sug.tallas ? `Tallas: ${sug.tallas.join(' · ')}` : sug.tamano}
                      </div>
                      <div className="register-tile-foot">
                        <span className="register-tile-price tabular">
                          {sug.tipoItem === 'insumo'
                            ? sug.tamano
                            : formatCOP(sug.precioVenta)}
                        </span>
                        <span className="register-add-btn" aria-hidden="true">
                          {alreadyAdded ? <Check size={16} /> : <Plus size={16} />}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : null}

      {/* 3. CURRENT COUNT LIST (Grouped Style+Size Matrix for Moda, Table for others) */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            {vMeta.hasSizeColorVariants ? (
              <>
                <Shirt size={18} />
                Conteo por Estilo y Talla ({modaStyleGroups.length} estilos · {scopedInventario.length} tallas)
              </>
            ) : activeFoodMode === 'insumo' ? (
              <>
                <ChefHat size={18} />
                Conteo de Insumos de Cocina ({scopedInventario.length})
              </>
            ) : activeFoodMode === 'plato' ? (
              <>
                <UtensilsCrossed size={18} />
                Carta / Platos a la Venta ({scopedInventario.length})
              </>
            ) : (
              <>
                <Boxes size={18} />
                Mi Conteo Actual ({scopedInventario.length})
              </>
            )}
          </h3>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`chip ${onlyLowStock ? 'active' : ''}`}
              onClick={() => setOnlyLowStock((v) => !v)}
            >
              <AlertCircle size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
              Sugeridos surtir ({lowStockCount})
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openNewManual}
            >
              <PackagePlus size={14} />
              {vMeta.hasSizeColorVariants
                ? 'Nuevo estilo'
                : activeFoodMode === 'insumo'
                ? 'Nuevo insumo'
                : activeFoodMode === 'plato'
                ? 'Nuevo plato'
                : 'Crear producto'}
            </button>
          </div>
        </div>

        <div className="panel-body">
          {filteredStockList.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 12px' }}>
              <Boxes size={30} />
              <h3>
                {onlyLowStock
                  ? '¡Excelente! Todo tiene buen nivel en tu conteo.'
                  : activeFoodMode === 'insumo'
                  ? 'Aún no has registrado insumos en tu conteo'
                  : 'Aún no has guardado referencias en tu conteo'}
              </h3>
              <p>
                {suggestedCatalogList.length > 0
                  ? 'Toca cualquier opción del catálogo base sugerido arriba para agregarla rápido, o crea una nueva.'
                  : 'Usa el buscador de arriba o crea tu primer registro para llevar conteo exacto.'}
              </p>
            </div>
          ) : vMeta.hasSizeColorVariants ? (
            /* MODA: Style Cards with interactive size count matrix! */
            <div className="moda-style-list">
              {modaStyleGroups.map((group) => (
                <div key={group.groupKey} className="moda-style-card">
                  <div className="moda-style-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="moda-style-meta">
                        {group.marca && (
                          <span className="register-brand-tag">{group.marca}</span>
                        )}
                        <span className={group.marca ? '' : 'register-brand-tag'}>
                          {group.categoria}
                        </span>
                        {group.color && <span>· Color: {group.color}</span>}
                        {group.proveedor && (
                          <span className="provider-chip">
                            <Truck size={11} />
                            {group.proveedor}
                          </span>
                        )}
                      </div>
                      <h4 className="moda-style-name">{group.nombre}</h4>
                    </div>
                    <div className="moda-style-right">
                      <strong className="tabular">{formatCOP(group.precioVenta)}</strong>
                      <span className={`stock-pill ${group.hasLow ? 'low' : ''}`}>
                        Total: {group.totalStock} uds
                      </span>
                    </div>
                  </div>

                  <div className="moda-sizes-row">
                    {group.variants.map(({ size, item }) => {
                      const isLow = item.stock <= item.stockMinimo;
                      return (
                        <div
                          key={item.id}
                          className={`moda-size-box ${isLow ? 'low' : ''}`}
                        >
                          <button
                            type="button"
                            className="moda-size-info"
                            onClick={() =>
                              openQuickCount({
                                key: `inv:${item.id}`,
                                codigo: item.codigo,
                                nombre: item.nombre,
                                marca: item.marca,
                                proveedor: item.proveedor,
                                tipoItem: item.tipoItem,
                                talla: size,
                                color: group.color,
                                categoria: item.categoria,
                                tamano: item.tamano,
                                precio: item.precioVenta,
                                costo: item.precioCosto,
                                stock: item.stock,
                                stockMinimo: item.stockMinimo,
                                inventarioId: item.id,
                              })
                            }
                            title="Tocar para contar o editar precio"
                          >
                            <span className="moda-size-label">Talla {size}</span>
                            <strong className="tabular">
                              {item.stock} {isLow ? '⚠️' : 'uds'}
                            </strong>
                          </button>
                          <div className="moda-size-steppers">
                            <button
                              type="button"
                              aria-label={`Restar 1 a talla ${size}`}
                              onClick={() => onAdjustStock(item, -1)}
                              disabled={item.stock <= 0}
                            >
                              −
                            </button>
                            <button
                              type="button"
                              aria-label={`Sumar 1 a talla ${size}`}
                              onClick={() => onAdjustStock(item, 1)}
                            >
                              +
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                className="danger"
                                aria-label={`Eliminar talla ${size}`}
                                onClick={() => onDeleteItem(item.id)}
                                title="Eliminar talla"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{activeFoodMode === 'insumo' ? 'Insumo / Unidad' : 'Producto / Marca y Proveedor'}</th>
                    {activeFoodMode !== 'insumo' && <th>Precio Venta</th>}
                    <th>Conteo Actual</th>
                    <th>Contar</th>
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
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                            {item.marca ? (
                              <span>Marca: <strong>{item.marca}</strong></span>
                            ) : (
                              <span><strong>{item.categoria}</strong></span>
                            )}
                            {item.proveedor && (
                              <span>· Prov: <strong>{item.proveedor}</strong></span>
                            )}
                            {item.tamano && <span>· {item.tamano}</span>}
                          </div>
                        </td>
                        {activeFoodMode !== 'insumo' && (
                          <td className="tabular" style={{ fontWeight: 800 }}>
                            {formatCOP(item.precioVenta)}
                          </td>
                        )}
                        <td>
                          <span className={`stock-pill ${isLow ? 'low' : ''}`}>
                            {item.stock} {activeFoodMode === 'insumo' ? (item.tamano || 'uds') : 'uds'}{' '}
                            {isLow ? '(Sugerir surtir)' : ''}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <div className="register-tile-stepper">
                              <button
                                type="button"
                                className="register-step-btn minus"
                                aria-label={`Restar 1 a ${item.nombre}`}
                                onClick={() => onAdjustStock(item, -1)}
                                disabled={item.stock <= 0}
                              >
                                <Minus size={14} />
                              </button>
                              <span className="register-step-qty tabular">{item.stock}</span>
                              <button
                                type="button"
                                className="register-step-btn plus"
                                aria-label={`Sumar 1 a ${item.nombre}`}
                                onClick={() => onAdjustStock(item, 1)}
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                openQuickCount({
                                  key: `inv:${item.id}`,
                                  codigo: item.codigo,
                                  nombre: item.nombre,
                                  marca: item.marca,
                                  proveedor: item.proveedor,
                                  tipoItem: item.tipoItem,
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
                              <ClipboardCheck size={13} />
                              Contar
                            </button>
                          </div>
                        </td>
                        <td>
                          {canDelete && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label={`Eliminar ${item.nombre}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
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

      {/* SUPER-FAST MODAL: Contar Unidades + Marca/Proveedor + Confirmar Precio */}
      {countTarget && (
        <div className="modal-backdrop" onClick={() => setCountTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <ClipboardCheck size={18} color="var(--brand-emerald)" />
                  {countTarget.tipoItem === 'insumo'
                    ? 'Contar Insumo de Cocina'
                    : 'Contar y Confirmar Precio'}
                </h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCountTarget(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmCount}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="restock-product-banner">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--brand-emerald-dark)', textTransform: 'uppercase' }}>
                      {[countTarget.marca, countTarget.categoria].filter(Boolean).join(' · ')}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', marginTop: 2 }}>
                      {countTarget.nombre}
                    </div>
                    {countTarget.tamano && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {countTarget.tamano}
                      </div>
                    )}
                  </div>
                  <span className="stock-pill">
                    {typeof countTarget.stock === 'number'
                      ? `Conteo actual: ${countTarget.stock}`
                      : 'Nuevo en conteo'}
                  </span>
                </div>

                {/* Step 1: Exact physical count OR add units */}
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    <button
                      type="button"
                      className={`chip ${countMode === 'exact' ? 'active' : ''}`}
                      onClick={() => {
                        setCountMode('exact');
                        setCountQty(String(parsedCurrentStock));
                      }}
                    >
                      Fijar conteo exacto (=)
                    </button>
                    <button
                      type="button"
                      className={`chip ${countMode === 'add' ? 'active' : ''}`}
                      onClick={() => {
                        setCountMode('add');
                        setCountQty('6');
                      }}
                    >
                      Sumar unidades (+)
                    </button>
                  </div>

                  {countMode === 'add' && (
                    <div className="restock-pack-grid">
                      {QUICK_COUNT_PACKS.map((pack) => (
                        <button
                          key={pack}
                          type="button"
                          className={`restock-pack-btn ${String(pack) === countQty ? 'active' : ''}`}
                          onClick={() => setCountQty(String(pack))}
                        >
                          {pack === 0 ? 'Sin cambio' : `+${pack}`}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="restock-stock-calc">
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', display: 'block' }}>
                        {countMode === 'exact' ? '¿Cuántas unidades contaste?' : 'Unidades a sumar'}
                      </span>
                      <input
                        id="restock-qty"
                        type="number"
                        className="input"
                        style={{ marginTop: 4, fontWeight: 800, fontSize: '1rem' }}
                        value={countQty}
                        onChange={(e) => setCountQty(e.target.value)}
                        min={0}
                        required
                      />
                    </div>
                    <div className="restock-result-box">
                      <span>Conteo quedará en</span>
                      <strong className="tabular">{resultingStock}</strong>
                    </div>
                  </div>
                </div>

                {/* Step 2: Confirm sale price (hidden for raw kitchen insumos) */}
                {countTarget.tipoItem !== 'insumo' && (
                  <div>
                    <label
                      htmlFor="restock-price"
                      style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800, marginBottom: 6 }}
                    >
                      Precio de Venta (COP)
                    </label>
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
                    <div className="restock-price-nudge" style={{ marginTop: 6 }}>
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
                )}

                {/* Step 3: Brand & Supplier for analytics */}
                <div className="form-grid-2">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="count-brand">Marca (opcional)</label>
                    <input
                      id="count-brand"
                      type="text"
                      className="input"
                      placeholder="Opcional · puedes editarla luego"
                      value={confirmBrand}
                      onChange={(e) => setConfirmBrand(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="count-provider">Proveedor (opcional)</label>
                    <input
                      id="count-provider"
                      type="text"
                      className="input"
                      placeholder={vMeta.labels.providerPlaceholder}
                      value={confirmProvider}
                      onChange={(e) => setConfirmProvider(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                </div>

                {/* Min stock alert */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="restock-min">Sugerir surtir cuando baje de:</label>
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

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCountTarget(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingCount}>
                  <Check size={16} />
                  {savingCount
                    ? 'Guardando...'
                    : countTarget.tipoItem === 'insumo'
                    ? `Guardar Conteo (${resultingStock})`
                    : `Guardar Conteo (${resultingStock}) · ${formatCOP(parsedConfirmPrice)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Create Modal (with Style + Multi-Size Matrix for Moda!) */}
      {manualModalOpen && (
        <div className="modal-backdrop" onClick={() => setManualModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {vMeta.hasSizeColorVariants
                  ? 'Crear Estilo Nuevo con Tallas'
                  : activeFoodMode === 'insumo'
                  ? 'Registrar Insumo de Cocina'
                  : activeFoodMode === 'plato'
                  ? 'Crear Plato o Bebida de la Carta'
                  : 'Crear Producto Nuevo'}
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
                  <label htmlFor="inv-name">
                    {vMeta.hasSizeColorVariants
                      ? 'Nombre del estilo / prenda'
                      : activeFoodMode === 'insumo'
                      ? 'Nombre del insumo (queso, pan, arroz, carne...)'
                      : activeFoodMode === 'plato'
                      ? 'Nombre del plato o bebida'
                      : 'Nombre del producto'}
                  </label>
                  <input
                    id="inv-name"
                    type="text"
                    className="input"
                    placeholder={
                      activeFoodMode === 'plato'
                        ? 'Ej: Hamburguesa Doble, Bandeja Paisa, Limonada'
                        : vMeta.labels.createProductPlaceholder
                    }
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    maxLength={160}
                    required
                  />
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="inv-brand">Marca (opcional)</label>
                    <input
                      id="inv-brand"
                      type="text"
                      className="input"
                      placeholder={
                        vMeta.hasSizeColorVariants
                          ? 'Opcional · puedes agregarla luego'
                          : activeFoodMode === 'insumo'
                          ? 'Opcional · Ej: Alpina, Diana, Bimbo'
                          : 'Opcional · Ej: Diana, Colanta'
                      }
                      value={marca}
                      onChange={(e) => setMarca(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inv-provider">Proveedor (opcional)</label>
                    <input
                      id="inv-provider"
                      type="text"
                      className="input"
                      placeholder={vMeta.labels.providerPlaceholder}
                      value={proveedor}
                      onChange={(e) => setProveedor(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="inv-cat">Categoría</label>
                  <select
                    id="inv-cat"
                    className="select"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                  >
                    {manualCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {vMeta.hasSizeColorVariants ? (
                  <div className="team-config-box" style={{ marginBottom: 12 }}>
                    <div className="field" style={{ marginBottom: 10 }}>
                      <label htmlFor="inv-color">Color / Estampado (opcional)</label>
                      <input
                        id="inv-color"
                        type="text"
                        className="input"
                        placeholder="Ej: Rosado, Negro, Azul Cielo, Cuadros"
                        value={colorInput}
                        onChange={(e) => setColorInput(e.target.value)}
                        maxLength={32}
                      />
                    </div>

                    <div style={{ fontSize: '0.78rem', fontWeight: 800, marginBottom: 6 }}>
                      Curva de tallas (escribe cuántas unidades cuentas en cada talla):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                      {(Object.keys(SIZE_SCALES) as ('letras' | 'infantil' | 'jeans' | 'calzado')[]).map((sk) => (
                        <button
                          key={sk}
                          type="button"
                          className={`chip ${sizeScale === sk ? 'active' : ''}`}
                          style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                          onClick={() => {
                            setSizeScale(sk);
                            setSizeCounts({});
                          }}
                        >
                          {SIZE_SCALES[sk].label}
                        </button>
                      ))}
                    </div>

                    <div className="size-matrix-grid">
                      {SIZE_SCALES[sizeScale].sizes.map((sz) => (
                        <label key={sz} className="size-matrix-cell">
                          <span>Talla {sz}</span>
                          <input
                            type="number"
                            className="input tabular"
                            min={0}
                            placeholder="0"
                            value={sizeCounts[sz] || ''}
                            onChange={(e) =>
                              setSizeCounts((prev) => ({ ...prev, [sz]: e.target.value }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="inv-size">{vMeta.labels.sizeFieldLabel}</label>
                    <input
                      id="inv-size"
                      type="text"
                      className="input"
                      placeholder={vMeta.labels.sizePlaceholder}
                      value={tamano}
                      onChange={(e) => setTamano(e.target.value)}
                      maxLength={60}
                    />
                  </div>
                )}

                {activeFoodMode !== 'insumo' && (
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
                )}

                <div className="form-grid-2">
                  {!vMeta.hasSizeColorVariants && (
                    <div className="field">
                      <label htmlFor="inv-stock">
                        {activeFoodMode === 'insumo'
                          ? 'Conteo actual disponible'
                          : 'Conteo actual (uds)'}
                      </label>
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
                  )}
                  <div className="field">
                    <label htmlFor="inv-min">Sugerir surtir si baja de</label>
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
                <button type="submit" className="btn btn-primary" disabled={savingManual}>
                  <Package size={15} />
                  {savingManual
                    ? 'Guardando...'
                    : vMeta.hasSizeColorVariants
                    ? 'Guardar Estilo y Tallas'
                    : 'Guardar en Conteo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
