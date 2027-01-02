import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  CheckSquare,
  ListChecks,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BusinessVertical,
  CierreCaja,
  MovimientoCartera,
  Venta,
} from '../types';
import { getVerticalMeta } from '../config/verticals';
import { formatCOP, formatShortDateTime } from '../utils/format';

export type DeleteTransactionsMode = 'select' | 'day' | 'range';

export interface DeleteTransactionsRequest {
  targetSales: Venta[];
  extraMovimientosToDelete: MovimientoCartera[];
  extraCierresToDelete: CierreCaja[];
  revertInventoryAndDebt: boolean;
  summaryLabel: string;
}

interface DeleteTransactionsModalProps {
  vertical: BusinessVertical;
  ventas: Venta[];
  movimientos: MovimientoCartera[];
  cierres: CierreCaja[];
  initialSaleId?: string | null;
  onConfirmDelete: (req: DeleteTransactionsRequest) => Promise<boolean>;
  onClose: () => void;
}

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localDateOfIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return toLocalDateStr(d);
}

function offsetLocalDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return toLocalDateStr(d);
}

export const DeleteTransactionsModal: React.FC<DeleteTransactionsModalProps> = ({
  vertical,
  ventas,
  movimientos,
  cierres,
  initialSaleId = null,
  onConfirmDelete,
  onClose,
}) => {
  const vMeta = getVerticalMeta(vertical);
  const isSepare = vMeta.creditMode === 'separe';
  const hasCredit = vMeta.creditMode !== 'none';
  const unitPlural = vMeta.usesKitchenIngredients ? 'pedidos' : 'ventas';

  const [mode, setMode] = useState<DeleteTransactionsMode>('select');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() =>
    initialSaleId ? new Set([initialSaleId]) : new Set()
  );
  const [filterText, setFilterText] = useState('');

  // Single day & date range
  const [singleDay, setSingleDay] = useState<string>(() => toLocalDateStr(new Date()));
  const [rangeFrom, setRangeFrom] = useState<string>(() => offsetLocalDateStr(6));
  const [rangeTo, setRangeTo] = useState<string>(() => toLocalDateStr(new Date()));

  // Safety toggles
  const [revertInventoryAndDebt, setRevertInventoryAndDebt] = useState(true);
  const [includeExtraDayRecords, setIncludeExtraDayRecords] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const sortedSales = useMemo(
    () =>
      [...ventas].sort(
        (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
      ),
    [ventas]
  );

  const filteredSelectSales = useMemo(() => {
    const q = filterText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!q) return sortedSales;
    return sortedSales.filter((v) => {
      const itemsStr = (v.items || []).map((i) => i.nombre).join(' ');
      const hay = `${v.clienteNombre} ${v.clienteWhatsapp} ${v.operadorNombre || ''} ${v.metodoPago} ${itemsStr} ${v.total}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [sortedSales, filterText]);

  const normalizedRange = useMemo(() => {
    const from = rangeFrom <= rangeTo ? rangeFrom : rangeTo;
    const to = rangeFrom <= rangeTo ? rangeTo : rangeFrom;
    return { from, to };
  }, [rangeFrom, rangeTo]);

  // Compute exact targets for the currently active tab
  const preview = useMemo(() => {
    if (mode === 'select') {
      const targetSales = sortedSales.filter((v) => selectedIds.has(v.id));
      const saleIdSet = new Set(targetSales.map((s) => s.id));
      const linkedMovs = movimientos.filter((m) => m.ventaId && saleIdSet.has(m.ventaId));
      return {
        targetSales,
        linkedMovsCount: linkedMovs.length,
        extraMovs: [] as MovimientoCartera[],
        extraCierres: [] as CierreCaja[],
        totalAmount: targetSales.reduce((acc, s) => acc + s.total, 0),
        summaryLabel:
          targetSales.length === 1
            ? `1 transacción (${formatCOP(targetSales[0].total)})`
            : `${targetSales.length} transacciones seleccionadas`,
      };
    }

    const matchesDate = (iso: string): boolean => {
      const dStr = localDateOfIso(iso);
      if (!dStr) return false;
      if (mode === 'day') return dStr === singleDay;
      return dStr >= normalizedRange.from && dStr <= normalizedRange.to;
    };

    const targetSales = sortedSales.filter((v) => matchesDate(v.createdAt));
    const saleIdSet = new Set(targetSales.map((s) => s.id));
    const linkedMovs = movimientos.filter((m) => m.ventaId && saleIdSet.has(m.ventaId));
    const extraMovs = includeExtraDayRecords
      ? movimientos.filter((m) => matchesDate(m.createdAt) && !(m.ventaId && saleIdSet.has(m.ventaId)))
      : [];
    const extraCierres = includeExtraDayRecords
      ? cierres.filter((c) => matchesDate(c.createdAt))
      : [];

    return {
      targetSales,
      linkedMovsCount: linkedMovs.length,
      extraMovs,
      extraCierres,
      totalAmount: targetSales.reduce((acc, s) => acc + s.total, 0),
      summaryLabel:
        mode === 'day'
          ? `día completo (${singleDay})`
          : `corte ${normalizedRange.from} a ${normalizedRange.to}`,
    };
  }, [
    mode,
    sortedSales,
    selectedIds,
    movimientos,
    cierres,
    singleDay,
    normalizedRange,
    includeExtraDayRecords,
  ]);

  const totalItemsToDelete =
    preview.targetSales.length + preview.extraMovs.length + preview.extraCierres.length;

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const v of filteredSelectSales) {
        next.add(v.id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function applyAllHistoryRange() {
    if (sortedSales.length === 0) return;
    const oldest = localDateOfIso(sortedSales[sortedSales.length - 1].createdAt) || offsetLocalDateStr(30);
    const newest = localDateOfIso(sortedSales[0].createdAt) || toLocalDateStr(new Date());
    setRangeFrom(oldest);
    setRangeTo(newest);
  }

  async function handleConfirm() {
    if (deleting || totalItemsToDelete === 0) return;
    setDeleting(true);
    try {
      const ok = await onConfirmDelete({
        targetSales: preview.targetSales,
        extraMovimientosToDelete: preview.extraMovs,
        extraCierresToDelete: preview.extraCierres,
        revertInventoryAndDebt,
        summaryLabel: preview.summaryLabel,
      });
      if (ok) {
        onClose();
      }
    } finally {
      setDeleting(false);
    }
  }

  function labelMethod(m: Venta['metodoPago']): string {
    if (m === 'efectivo') return 'Efectivo';
    if (m === 'transferencia') return 'Nequi/Transf.';
    return isSepare ? 'Plan Separe' : 'Fiado';
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card delete-tx-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-tx-title"
      >
        <div className="modal-header">
          <div>
            <h3
              id="delete-tx-title"
              className="modal-title"
              style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <Trash2 size={18} color="#dc2626" />
              Borrar Transacciones
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.77rem', color: 'var(--ink-muted)' }}>
              Elimina 1 transacción, varias seleccionadas, un día completo o un corte de días.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body delete-tx-body">
          {/* Mode selector tabs */}
          <div className="delete-tx-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'select'}
              className={`delete-tx-tab ${mode === 'select' ? 'active' : ''}`}
              onClick={() => setMode('select')}
            >
              <ListChecks size={15} />
              <span>1 o varias</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'day'}
              className={`delete-tx-tab ${mode === 'day' ? 'active' : ''}`}
              onClick={() => setMode('day')}
            >
              <Calendar size={15} />
              <span>Un día</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'range'}
              className={`delete-tx-tab ${mode === 'range' ? 'active' : ''}`}
              onClick={() => setMode('range')}
            >
              <CalendarRange size={15} />
              <span>Corte de días</span>
            </button>
          </div>

          {/* MODE 1: Select 1 or multiple */}
          {mode === 'select' && (
            <div className="delete-tx-panel">
              <div className="delete-tx-search-bar">
                <div className="search-wrap" style={{ flex: 1 }}>
                  <Search size={15} className="search-icon" />
                  <input
                    type="search"
                    className="search-input"
                    style={{ height: 36, fontSize: '0.82rem', paddingLeft: 34 }}
                    placeholder="Filtrar por cliente, producto, cajero o valor..."
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={selectAllVisible}
                  disabled={filteredSelectSales.length === 0}
                >
                  Todas ({filteredSelectSales.length})
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={clearSelection}
                  >
                    Limpiar
                  </button>
                )}
              </div>

              {filteredSelectSales.length === 0 ? (
                <div className="delete-tx-empty">
                  No hay {unitPlural} que coincidan con el filtro.
                </div>
              ) : (
                <div className="delete-tx-list">
                  {filteredSelectSales.slice(0, 80).map((v) => {
                    const checked = selectedIds.has(v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        className={`delete-tx-row ${checked ? 'selected' : ''}`}
                        onClick={() => toggleOne(v.id)}
                      >
                        <span className="delete-tx-check">
                          {checked ? (
                            <CheckSquare size={18} color="#dc2626" />
                          ) : (
                            <Square size={18} color="var(--ink-muted)" />
                          )}
                        </span>
                        <div className="delete-tx-row-main">
                          <div className="delete-tx-row-top">
                            <strong>{v.clienteNombre || 'Cliente mostrador'}</strong>
                            <span className="tabular delete-tx-amt">{formatCOP(v.total)}</span>
                          </div>
                          <div className="delete-tx-row-sub">
                            <span>{formatShortDateTime(v.createdAt)}</span>
                            <span>·</span>
                            <span>{labelMethod(v.metodoPago)}</span>
                            {v.operadorNombre && (
                              <>
                                <span>·</span>
                                <span>{v.operadorNombre}</span>
                              </>
                            )}
                          </div>
                          <div className="delete-tx-row-items">
                            {(v.items || [])
                              .slice(0, 2)
                              .map((it) => `${it.cantidad}x ${it.nombre}`)
                              .join(', ')}
                            {(v.items || []).length > 2
                              ? ` +${(v.items || []).length - 2} más`
                              : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {filteredSelectSales.length > 80 && (
                    <div className="delete-tx-more-note">
                      Mostrando las últimas 80 transacciones. Usa el filtro o la pestaña{' '}
                      <strong>Corte de días</strong> para borrar rangos grandes.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MODE 2: Single complete day */}
          {mode === 'day' && (
            <div className="delete-tx-panel">
              <div className="field" style={{ marginBottom: 8 }}>
                <label htmlFor="delete-single-day">Selecciona el día completo a borrar</label>
                <input
                  id="delete-single-day"
                  type="date"
                  className="input"
                  value={singleDay}
                  onChange={(e) => setSingleDay(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`chip ${singleDay === toLocalDateStr(new Date()) ? 'active' : ''}`}
                  onClick={() => setSingleDay(toLocalDateStr(new Date()))}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  className={`chip ${singleDay === offsetLocalDateStr(1) ? 'active' : ''}`}
                  onClick={() => setSingleDay(offsetLocalDateStr(1))}
                >
                  Ayer
                </button>
              </div>
            </div>
          )}

          {/* MODE 3: Date range ("Corte de días") */}
          {mode === 'range' && (
            <div className="delete-tx-panel">
              <div className="form-grid-2" style={{ marginBottom: 8 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="delete-range-from">Desde</label>
                  <input
                    id="delete-range-from"
                    type="date"
                    className="input"
                    value={rangeFrom}
                    onChange={(e) => setRangeFrom(e.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="delete-range-to">Hasta</label>
                  <input
                    id="delete-range-to"
                    type="date"
                    className="input"
                    value={rangeTo}
                    onChange={(e) => setRangeTo(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    setRangeFrom(offsetLocalDateStr(6));
                    setRangeTo(toLocalDateStr(new Date()));
                  }}
                >
                  Últimos 7 días
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    setRangeFrom(offsetLocalDateStr(14));
                    setRangeTo(toLocalDateStr(new Date()));
                  }}
                >
                  Últimos 15 días
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    setRangeFrom(offsetLocalDateStr(29));
                    setRangeTo(toLocalDateStr(new Date()));
                  }}
                >
                  Últimos 30 días
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={applyAllHistoryRange}
                  disabled={sortedSales.length === 0}
                >
                  Todo el histórico
                </button>
              </div>
            </div>
          )}

          {/* Safety checkboxes */}
          <div className="delete-tx-options">
            <label className="delete-tx-checkbox">
              <input
                type="checkbox"
                checked={revertInventoryAndDebt}
                onChange={(e) => setRevertInventoryAndDebt(e.target.checked)}
              />
              <span>
                <strong>Devolver unidades al inventario</strong>
                {hasCredit
                  ? ` y ajustar saldos de ${isSepare ? 'Plan Separe' : 'Fiados'}`
                  : ''}
              </span>
            </label>

            {mode !== 'select' && (
              <label className="delete-tx-checkbox">
                <input
                  type="checkbox"
                  checked={includeExtraDayRecords}
                  onChange={(e) => setIncludeExtraDayRecords(e.target.checked)}
                />
                <span>
                  Borrar también <strong>abonos manuales y cierres de caja</strong> de ese{' '}
                  {mode === 'day' ? 'día' : 'corte'}
                </span>
              </label>
            )}
          </div>

          {/* Live Impact Preview */}
          <div className={`delete-tx-summary ${totalItemsToDelete > 0 ? 'danger' : ''}`}>
            <AlertTriangle
              size={18}
              color={totalItemsToDelete > 0 ? '#dc2626' : 'var(--ink-muted)'}
              style={{ flexShrink: 0, marginTop: 1 }}
            />
            <div style={{ minWidth: 0 }}>
              {totalItemsToDelete === 0 ? (
                <span>
                  {mode === 'select'
                    ? 'Selecciona al menos 1 transacción de la lista para borrar.'
                    : 'No hay transacciones ni registros en la fecha seleccionada.'}
                </span>
              ) : (
                <>
                  <strong>
                    Se borrarán permanentemente {preview.targetSales.length}{' '}
                    {preview.targetSales.length === 1 ? 'transacción' : unitPlural} (
                    {formatCOP(preview.totalAmount)})
                  </strong>
                  <div className="delete-tx-summary-sub">
                    {[
                      preview.linkedMovsCount + preview.extraMovs.length > 0
                        ? `${preview.linkedMovsCount + preview.extraMovs.length} mov. de cartera`
                        : '',
                      preview.extraCierres.length > 0
                        ? `${preview.extraCierres.length} ${preview.extraCierres.length === 1 ? 'cierre de caja' : 'cierres de caja'}`
                        : '',
                      revertInventoryAndDebt ? 'Con reversión de inventario/saldos' : 'Sin tocar inventario',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={deleting}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deleting || totalItemsToDelete === 0}
            onClick={handleConfirm}
          >
            <Trash2 size={15} />
            {deleting
              ? 'Borrando...'
              : preview.targetSales.length > 0
              ? `Confirmar borrado (${preview.targetSales.length})`
              : `Confirmar borrado (${totalItemsToDelete})`}
          </button>
        </div>
      </div>
    </div>
  );
};
