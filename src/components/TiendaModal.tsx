import React, { useState } from 'react';
import { Lock, Plus, Trash2, Users, X } from 'lucide-react';
import type { CajeroPerfil, TiendaConfig } from '../types';

interface TiendaModalProps {
  tienda: TiendaConfig;
  isOnboarding?: boolean;
  onClose: () => void;
  onSave: (data: Omit<TiendaConfig, 'ownerId' | 'updatedAt'>) => Promise<boolean>;
}

export const TiendaModal: React.FC<TiendaModalProps> = ({
  tienda,
  isOnboarding = false,
  onClose,
  onSave,
}) => {
  const [nombreNegocio, setNombreNegocio] = useState(tienda.nombreNegocio);
  const [nombrePropietario, setNombrePropietario] = useState(tienda.nombrePropietario);
  const [whatsappTienda, setWhatsappTienda] = useState(tienda.whatsappTienda);
  const [whatsappDueno, setWhatsappDueno] = useState(
    tienda.whatsappDueno || tienda.whatsappTienda || ''
  );
  const [pinDuenoInput, setPinDuenoInput] = useState('');
  const hasSavedPin = Boolean((tienda.pinDueno || '').trim());
  const [cajeros, setCajeros] = useState<CajeroPerfil[]>(
    tienda.cajeros && tienda.cajeros.length > 0
      ? tienda.cajeros
      : [{ id: 'cajero-1', nombre: 'Cajero Mañana', activo: true }]
  );
  const [newCashierName, setNewCashierName] = useState('');
  const [ciudad, setCiudad] = useState(tienda.ciudad);
  const [metaDiaria, setMetaDiaria] = useState(String(tienda.metaDiaria || 500000));
  const [mensajePieRecibo, setMensajePieRecibo] = useState(tienda.mensajePieRecibo);
  const [saving, setSaving] = useState(false);

  function handleAddCashier() {
    const clean = newCashierName.trim();
    if (!clean || cajeros.length >= 15) return;
    setCajeros((prev) => [
      ...prev,
      { id: `caj-${Date.now().toString(36)}`, nombre: clean.slice(0, 60), activo: true },
    ]);
    setNewCashierName('');
  }

  function handleRemoveCashier(id: string) {
    setCajeros((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const cleanPin = pinDuenoInput.replace(/\D/g, '').slice(0, 6);
    const resolvedPin =
      cleanPin.length >= 4 ? cleanPin : tienda.pinDueno || '';
    const ok = await onSave({
      nombreNegocio: nombreNegocio.trim() || 'Mi Tienda',
      nombrePropietario: nombrePropietario.trim(),
      whatsappTienda: whatsappTienda.trim(),
      whatsappDueno: whatsappDueno.trim() || whatsappTienda.trim(),
      pinDueno: resolvedPin,
      cajeros,
      ciudad: ciudad.trim(),
      metaDiaria: Math.max(0, Math.round(Number(metaDiaria) || 0)),
      mensajePieRecibo: mensajePieRecibo.trim(),
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card tienda-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">
              {isOnboarding ? '¡Bienvenido! Crea el perfil de tu tienda' : 'Configurar Mi Tienda y Equipo'}
            </h3>
            {isOnboarding && (
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Solo te toma 10 segundos y quedará listo para tus comprobantes por WhatsApp
              </p>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="field">
              <label htmlFor="cfg-negocio">Nombre de tu tienda</label>
              <input
                id="cfg-negocio"
                type="text"
                className="input"
                placeholder="Ej: Tienda Don Fabián"
                value={nombreNegocio}
                onChange={(e) => setNombreNegocio(e.target.value)}
                maxLength={100}
                required
              />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="cfg-owner">Nombre del Dueño</label>
                <input
                  id="cfg-owner"
                  type="text"
                  className="input"
                  value={nombrePropietario}
                  onChange={(e) => setNombrePropietario(e.target.value)}
                  maxLength={100}
                />
              </div>
              <div className="field">
                <label htmlFor="cfg-city">Ciudad / Barrio</label>
                <input
                  id="cfg-city"
                  type="text"
                  className="input"
                  placeholder="Ej: Bogotá"
                  value={ciudad}
                  onChange={(e) => setCiudad(e.target.value)}
                  maxLength={80}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="cfg-wa">WhatsApp de la tienda</label>
                <input
                  id="cfg-wa"
                  type="tel"
                  className="input"
                  placeholder="313 273 9519"
                  value={whatsappTienda}
                  onChange={(e) => setWhatsappTienda(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="cfg-meta">Meta diaria (COP)</label>
                <input
                  id="cfg-meta"
                  type="number"
                  className="input"
                  value={metaDiaria}
                  onChange={(e) => setMetaDiaria(e.target.value)}
                  min={0}
                  step={10000}
                />
              </div>
            </div>

            {/* Owner Audit & Cashier Team Section */}
            <div className="team-config-box">
              <div className="team-config-title">
                <Users size={15} color="var(--brand-emerald)" />
                <strong>Perfiles de Dueño, Cajeros y Cierre por WhatsApp</strong>
              </div>

              <div className="form-grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="cfg-wa-owner">WhatsApp del Dueño (recibe cierres)</label>
                  <input
                    id="cfg-wa-owner"
                    type="tel"
                    className="input"
                    placeholder="Ej: 313 273 9519"
                    value={whatsappDueno}
                    onChange={(e) => setWhatsappDueno(e.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="cfg-pin">
                    <Lock size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    PIN del Dueño (4–6 dígitos)
                  </label>
                  <input
                    id="cfg-pin"
                    type="password"
                    inputMode="numeric"
                    className="input tabular"
                    placeholder={hasSavedPin ? '•••• (dejar vacío para conservar)' : '1234 (por defecto)'}
                    maxLength={6}
                    value={pinDuenoInput}
                    onChange={(e) => setPinDuenoInput(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>
                  Cajeros registrados ({cajeros.length})
                </label>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Nombre del cajero (Ej: Marta, Andrés...)"
                    value={newCashierName}
                    onChange={(e) => setNewCashierName(e.target.value)}
                    maxLength={60}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleAddCashier}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    <Plus size={14} />
                    Agregar
                  </button>
                </div>

                {cajeros.length > 0 && (
                  <div className="cajero-chip-list">
                    {cajeros.map((c) => (
                      <div key={c.id} className="cajero-chip-row">
                        <span>{c.nombre}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 26, height: 26 }}
                          onClick={() => handleRemoveCashier(c.id)}
                          aria-label={`Quitar cajero ${c.nombre}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="cfg-footer">Mensaje de pie en comprobantes WhatsApp</label>
              <textarea
                id="cfg-footer"
                className="textarea"
                rows={2}
                value={mensajePieRecibo}
                onChange={(e) => setMensajePieRecibo(e.target.value)}
                maxLength={200}
              />
              <small style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                Todos los comprobantes incluyen automáticamente el aviso legal de Tratamiento de Datos (Ley 1581 de 2012).
              </small>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
