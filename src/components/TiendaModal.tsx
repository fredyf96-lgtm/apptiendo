import React, { useEffect, useState } from 'react';
import {
  Inbox,
  Lock,
  Plug,
  Plus,
  Printer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { CajeroPerfil, TiendaConfig } from '../types';
import {
  connectCashDrawerPort,
  getCashDrawerStatus,
  loadCashDrawerSettings,
  saveCashDrawerSettings,
  triggerCashDrawerKick,
  type CashDrawerSettings,
  type DrawerPinMode,
} from '../utils/cashDrawer';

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

  // PC POS Cash Drawer & Thermal Printer (stored per local PC)
  const [hwSettings, setHwSettings] = useState<CashDrawerSettings>(() =>
    loadCashDrawerSettings()
  );
  const [drawerStatus, setDrawerStatus] = useState<{
    supported: boolean;
    connected: boolean;
    hasAuthorizedPort: boolean;
    label: string;
  }>({
    supported: false,
    connected: false,
    hasAuthorizedPort: false,
    label: 'Verificando puerto POS...',
  });
  const [drawerFeedback, setDrawerFeedback] = useState('');
  const [busyDrawer, setBusyDrawer] = useState(false);

  async function refreshDrawerStatus() {
    const st = await getCashDrawerStatus();
    setDrawerStatus(st);
  }

  useEffect(() => {
    refreshDrawerStatus();
  }, []);

  function updateHw(patch: Partial<CashDrawerSettings>) {
    const updated = saveCashDrawerSettings(patch);
    setHwSettings(updated);
  }

  async function handleConnectDrawer() {
    setBusyDrawer(true);
    setDrawerFeedback('');
    const res = await connectCashDrawerPort();
    setDrawerFeedback(res.message);
    await refreshDrawerStatus();
    setBusyDrawer(false);
  }

  async function handleTestDrawer() {
    setBusyDrawer(true);
    setDrawerFeedback('');
    const res = await triggerCashDrawerKick(hwSettings.pinMode);
    setDrawerFeedback(res.message);
    await refreshDrawerStatus();
    setBusyDrawer(false);
  }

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
      rubro: tienda.rubro,
      nombreNegocio: nombreNegocio.trim() || 'Mi Negocio',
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
              {isOnboarding ? '¡Bienvenido! Crea el perfil de tu negocio' : 'Configurar Mi Negocio, Equipo y Caja POS'}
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
              <label htmlFor="cfg-negocio">Nombre de tu negocio</label>
              <input
                id="cfg-negocio"
                type="text"
                className="input"
                placeholder="Ej: Tienda Don Fabián / Boutique Dulce Sueño"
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
                <label htmlFor="cfg-wa">WhatsApp del negocio</label>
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

            {/* POS Cash Drawer & Thermal Printer Hardware Box (PC Chrome/Edge) */}
            <div className="team-config-box" style={{ marginBottom: 12 }}>
              <div className="team-config-title">
                <Inbox size={15} color="var(--brand-emerald)" />
                <strong>Cajón Monedero e Impresora POS (PC Chrome / Edge)</strong>
              </div>
              <p style={{ margin: '0 0 9px', fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                Conecta tu impresora térmica (Epson, SAT, DigitalPOS, Xprinter, 3nStar) o cajón USB-RJ11 para que{' '}
                <strong>el cajón se abra automáticamente al cobrar en Efectivo</strong> (en Nequi o Fiado permanece cerrado).
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                }}
              >
                <span
                  className={`mora-badge ${
                    drawerStatus.connected || drawerStatus.hasAuthorizedPort ? 'ok' : ''
                  }`}
                >
                  {drawerStatus.label}
                </span>

                {drawerStatus.supported && (
                  <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyDrawer}
                      onClick={handleConnectDrawer}
                    >
                      <Plug size={13} />
                      {drawerStatus.hasAuthorizedPort ? 'Cambiar puerto' : 'Conectar Cajón USB'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyDrawer || (!drawerStatus.connected && !drawerStatus.hasAuthorizedPort)}
                      onClick={handleTestDrawer}
                    >
                      Probar apertura
                    </button>
                  </div>
                )}
              </div>

              {drawerFeedback && (
                <div
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--brand-emerald-dark)',
                    background: '#fff',
                    border: '1px solid var(--brand-emerald-mid)',
                    borderRadius: 9,
                    padding: '7px 10px',
                    marginBottom: 10,
                  }}
                >
                  {drawerFeedback}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 10 }}>
                <label
                  className="wa-toggle"
                  style={{
                    margin: 0,
                    padding: '8px 10px',
                    background: '#fff',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <span style={{ fontSize: '0.78rem' }}>
                    Abrir cajón automáticamente al cobrar en <strong>Efectivo</strong>
                  </span>
                  <input
                    type="checkbox"
                    checked={hwSettings.autoOpenOnCash}
                    onChange={(e) => updateHw({ autoOpenOnCash: e.target.checked })}
                  />
                </label>

                <label
                  className="wa-toggle"
                  style={{
                    margin: 0,
                    padding: '8px 10px',
                    background: '#fff',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Printer size={13} />
                    Imprimir tirilla POS al finalizar venta (también abre cajón vía driver Windows)
                  </span>
                  <input
                    type="checkbox"
                    checked={hwSettings.autoPrintReceipt}
                    onChange={(e) => updateHw({ autoPrintReceipt: e.target.checked })}
                  />
                </label>
              </div>

              <div className="form-grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="hw-pin">Pulso ESC/POS del cajón</label>
                  <select
                    id="hw-pin"
                    className="select"
                    value={hwSettings.pinMode}
                    onChange={(e) => updateHw({ pinMode: e.target.value as DrawerPinMode })}
                  >
                    <option value="both">Universal (Pin 2 + Pin 5)</option>
                    <option value="pin2">Pin 2 (Epson / SAT / Xprinter)</option>
                    <option value="pin5">Pin 5 (Alternativo)</option>
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="hw-paper">Ancho tirilla / Velocidad</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select
                      id="hw-paper"
                      className="select"
                      value={hwSettings.paperWidthMm}
                      onChange={(e) =>
                        updateHw({ paperWidthMm: Number(e.target.value) === 58 ? 58 : 80 })
                      }
                    >
                      <option value={80}>80 mm</option>
                      <option value={58}>58 mm</option>
                    </select>
                    <select
                      aria-label="Baud rate puerto serial"
                      className="select"
                      value={hwSettings.baudRate}
                      onChange={(e) => updateHw({ baudRate: Number(e.target.value) || 9600 })}
                    >
                      <option value={9600}>9600</option>
                      <option value={19200}>19200</option>
                      <option value={38400}>38400</option>
                      <option value={115200}>115200</option>
                    </select>
                  </div>
                </div>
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
                  Cajeros rápidos en este equipo ({cajeros.length})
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
              <label htmlFor="cfg-footer">Mensaje de pie en comprobantes WhatsApp / Tirilla</label>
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
