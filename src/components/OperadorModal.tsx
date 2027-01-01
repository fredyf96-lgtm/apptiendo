import React, { useState } from 'react';
import { Lock, Settings, ShieldCheck, UserCheck, Users, X } from 'lucide-react';
import type { CajeroPerfil, OperadorActivo } from '../types';
import { verifyOwnerPin } from '../utils/pinHash';

interface OperadorModalProps {
  storeUid: string;
  operador: OperadorActivo;
  nombrePropietario: string;
  cajeros: CajeroPerfil[];
  pinDueno: string;
  onSelectOperador: (op: OperadorActivo) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const OperadorModal: React.FC<OperadorModalProps> = ({
  storeUid,
  operador,
  nombrePropietario,
  cajeros,
  pinDueno,
  onSelectOperador,
  onOpenSettings,
  onClose,
}) => {
  const [askOwnerPin, setAskOwnerPin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const activeCajeros = cajeros.filter((c) => c.activo);
  const displayCajeros: CajeroPerfil[] =
    activeCajeros.length > 0
      ? activeCajeros
      : [{ id: 'cajero-turno', nombre: 'Cajero de Turno', activo: true }];

  function handleChooseOwner() {
    if (operador.rol === 'dueno') {
      onClose();
      return;
    }
    setAskOwnerPin(true);
    setPinInput('');
    setPinError('');
  }

  async function handleVerifyOwnerPin(e: React.FormEvent) {
    e.preventDefault();
    const ok = await verifyOwnerPin(storeUid, pinInput, pinDueno);
    if (ok) {
      onSelectOperador({
        id: 'dueno',
        nombre: nombrePropietario.trim() || 'Dueño',
        rol: 'dueno',
      });
      onClose();
    } else {
      setPinError('PIN incorrecto. Verifica con el dueño de la tienda.');
    }
  }

  function handleChooseCashier(c: CajeroPerfil) {
    onSelectOperador({
      id: c.id,
      nombre: c.nombre,
      rol: 'cajero',
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={18} color="var(--brand-emerald)" />
              Cambiar Perfil de Operador
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Cada venta, abono y cierre queda registrado a nombre de quien atiende.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {askOwnerPin ? (
            <form onSubmit={handleVerifyOwnerPin} className="pin-verify-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Lock size={18} color="var(--brand-emerald)" />
                <strong>Ingresa el PIN del Dueño</strong>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                El Modo Dueño desbloquea Reportes, Auditoría del Día y Configuración de la tienda.
                {!(pinDueno || '').trim() && (
                  <span style={{ display: 'block', marginTop: 4, color: 'var(--amber-ink)', fontWeight: 700 }}>
                    PIN inicial por defecto: 1234 (cámbialo en Configuración).
                  </span>
                )}
              </p>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                className="input pin-input tabular"
                placeholder="••••"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, ''));
                  setPinError('');
                }}
                autoFocus
                required
              />
              {pinError && (
                <div style={{ color: 'var(--crimson-ink)', fontSize: '0.8rem', fontWeight: 700, marginTop: 6 }}>
                  {pinError}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAskOwnerPin(false)}
                >
                  Volver
                </button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  Desbloquear Modo Dueño
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Owner Option */}
              <button
                type="button"
                className={`operador-option ${operador.rol === 'dueno' ? 'active' : ''}`}
                onClick={handleChooseOwner}
              >
                <div className="operador-avatar dueno">
                  <ShieldCheck size={20} />
                </div>
                <div className="operador-info">
                  <strong>
                    {nombrePropietario.trim() || 'Dueño'} · Perfil Dueño
                  </strong>
                  <span>Acceso total: Facturar, Reportes, Auditoría del Día, Equipo y Configuración.</span>
                </div>
                {operador.rol === 'dueno' ? (
                  <span className="mora-badge ok">Activo</span>
                ) : (
                  <span className="mora-badge">
                    <Lock size={11} /> PIN
                  </span>
                )}
              </button>

              {/* Cashiers Section */}
              <div>
                <div className="section-sublabel" style={{ marginBottom: 8 }}>
                  <span>Perfiles de Cajero (Modo Mostrador Seguro)</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {displayCajeros.map((c) => {
                    const isActive = operador.rol === 'cajero' && operador.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`operador-option ${isActive ? 'active' : ''}`}
                        onClick={() => handleChooseCashier(c)}
                      >
                        <div className="operador-avatar cajero">
                          <UserCheck size={19} />
                        </div>
                        <div className="operador-info">
                          <strong>{c.nombre} · Cajero</strong>
                          <span>
                            Puede facturar, cobrar fiados, contar inventario y hacer Cierre de Caja al dueño.
                          </span>
                        </div>
                        {isActive && <span className="mora-badge ok">En turno</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="operador-security-note">
                <Lock size={14} />
                <span>
                  En <strong>Modo Cajero</strong> quedan protegidos los Reportes privados, la Auditoría y la eliminación de productos. Para volver a <strong>Dueño</strong> se pide tu PIN.
                </span>
              </div>

              {operador.rol === 'dueno' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                >
                  <Settings size={14} />
                  Crear / editar cajeros, WhatsApp del dueño y PIN
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
