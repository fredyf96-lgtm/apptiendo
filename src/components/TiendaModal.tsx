import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { TiendaConfig } from '../types';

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
  const [ciudad, setCiudad] = useState(tienda.ciudad);
  const [metaDiaria, setMetaDiaria] = useState(String(tienda.metaDiaria || 500000));
  const [mensajePieRecibo, setMensajePieRecibo] = useState(tienda.mensajePieRecibo);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const ok = await onSave({
      nombreNegocio: nombreNegocio.trim() || 'Mi Tienda',
      nombrePropietario: nombrePropietario.trim(),
      whatsappTienda: whatsappTienda.trim(),
      ciudad: ciudad.trim(),
      metaDiaria: Math.max(0, Math.round(Number(metaDiaria) || 0)),
      mensajePieRecibo: mensajePieRecibo.trim(),
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">
              {isOnboarding ? '¡Bienvenido! Crea el perfil de tu tienda' : 'Configurar Mi Tienda'}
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
                <label htmlFor="cfg-owner">Propietario</label>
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

            <div className="field">
              <label htmlFor="cfg-footer">Mensaje de pie en comprobantes WhatsApp</label>
              <textarea
                id="cfg-footer"
                className="textarea"
                rows={2}
                value={mensajePieRecibo}
                onChange={(e) => setMensajePieRecibo(e.target.value)}
                maxLength={200}
              />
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
