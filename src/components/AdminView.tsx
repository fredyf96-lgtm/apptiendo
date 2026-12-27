import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type { PerfilAcceso, PlanTier } from '../types';
import { PLANS } from '../config/plans';
import { formatShortDateTime, formatWhatsappDisplay, normalizeWhatsappCO } from '../utils/format';
import { openWhatsapp } from '../utils/whatsapp';

interface AdminViewProps {
  perfiles: PerfilAcceso[];
  previewPlan: PlanTier;
  onChangePreviewPlan: (plan: PlanTier) => void;
  onSavePerfil: (data: {
    email: string;
    nombreTienda: string;
    nombrePropietario: string;
    whatsapp: string;
    ciudad: string;
    plan: PlanTier;
    activo: boolean;
    notasAdmin: string;
    isEdit?: boolean;
    createdAt?: string;
  }) => Promise<boolean>;
  onUpdatePlan: (perfil: PerfilAcceso, plan: PlanTier) => Promise<void>;
  onToggleActivo: (perfil: PerfilAcceso) => Promise<void>;
  onDeletePerfil: (emailKey: string) => Promise<void>;
}

export const AdminView: React.FC<AdminViewProps> = ({
  perfiles,
  previewPlan,
  onChangePreviewPlan,
  onSavePerfil,
  onUpdatePlan,
  onToggleActivo,
  onDeletePerfil,
}) => {
  const [search, setSearch] = useState('');
  const [filterPlan, setFilterPlan] = useState<'todos' | PlanTier>('todos');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [createdAtOrig, setCreatedAtOrig] = useState('');
  const [email, setEmail] = useState('');
  const [nombreTienda, setNombreTienda] = useState('');
  const [nombrePropietario, setNombrePropietario] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [plan, setPlan] = useState<PlanTier>('basico');
  const [activo, setActivo] = useState(true);
  const [notasAdmin, setNotasAdmin] = useState('');
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => {
    const activos = perfiles.filter((p) => p.activo).length;
    const basico = perfiles.filter((p) => p.plan === 'basico').length;
    const pro = perfiles.filter((p) => p.plan === 'pro').length;
    const top = perfiles.filter((p) => p.plan === 'top').length;
    return { activos, basico, pro, top };
  }, [perfiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return perfiles
      .filter((p) => {
        if (filterPlan !== 'todos' && p.plan !== filterPlan) return false;
        if (!q) return true;
        return (
          p.nombreTienda.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.nombrePropietario.toLowerCase().includes(q) ||
          p.ciudad.toLowerCase().includes(q) ||
          p.whatsapp.includes(q)
        );
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [perfiles, search, filterPlan]);

  function openCreate(defaultPlan: PlanTier = 'basico') {
    setIsEdit(false);
    setCreatedAtOrig('');
    setEmail('');
    setNombreTienda('');
    setNombrePropietario('');
    setWhatsapp('');
    setCiudad('');
    setPlan(defaultPlan);
    setActivo(true);
    setNotasAdmin('');
    setModalOpen(true);
  }

  function openEdit(p: PerfilAcceso) {
    setIsEdit(true);
    setCreatedAtOrig(p.createdAt);
    setEmail(p.email);
    setNombreTienda(p.nombreTienda);
    setNombrePropietario(p.nombrePropietario);
    setWhatsapp(p.whatsapp);
    setCiudad(p.ciudad);
    setPlan(p.plan);
    setActivo(p.activo);
    setNotasAdmin(p.notasAdmin);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@') || !nombreTienda.trim()) return;
    setSaving(true);
    const ok = await onSavePerfil({
      email: cleanEmail,
      nombreTienda: nombreTienda.trim(),
      nombrePropietario: nombrePropietario.trim(),
      whatsapp: normalizeWhatsappCO(whatsapp),
      ciudad: ciudad.trim(),
      plan,
      activo,
      notasAdmin: notasAdmin.trim(),
      isEdit,
      createdAt: createdAtOrig,
    });
    setSaving(false);
    if (ok) setModalOpen(false);
  }

  function sendWelcomeWhatsapp(p: PerfilAcceso) {
    const appUrl = window.location.origin;
    const planInfo = PLANS[p.plan];
    const msg = [
      `¡Hola *${p.nombrePropietario || p.nombreTienda}*! 👋`,
      `Ya quedó activo tu acceso a *APPTIENDO* para *${p.nombreTienda}* con el *${planInfo.nombre}*.`,
      '',
      `🔗 Ingresa aquí desde tu celular o computador:`,
      appUrl,
      '',
      `📧 Inicia sesión con tu correo de Google: *${p.email}*`,
      '',
      '¡Listo para vender más rápido, controlar inventario y llevar tus fiados por WhatsApp!',
    ].join('\n');
    openWhatsapp(p.whatsapp, msg);
  }

  return (
    <div>
      {/* Admin Header & Commercial Demo Switcher */}
      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <ShieldCheck size={20} color="var(--brand-emerald)" />
              Panel de Administrador · Gestión de Perfiles y Planes
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Solo tú como administrador puedes crear tiendas, asignar planes y activar o pausar accesos.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openCreate('basico')}>
            <Plus size={16} />
            Crear Perfil de Tienda
          </button>
        </div>

        <div className="panel-body">
          <div className="plans-showcase-grid">
            {(['basico', 'pro', 'top'] as PlanTier[]).map((tier) => {
              const meta = PLANS[tier];
              const isSelectedDemo = previewPlan === tier;
              const count =
                tier === 'basico'
                  ? summary.basico
                  : tier === 'pro'
                  ? summary.pro
                  : summary.top;
              return (
                <div
                  key={tier}
                  className={`plan-card tier-${tier} ${isSelectedDemo ? 'is-active-demo' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className={`plan-pill tier-${tier}`}>
                      {tier === 'top' && <Crown size={12} />}
                      {tier === 'pro' && <Sparkles size={12} />}
                      {meta.nombre}
                    </span>
                    <span className="tabular" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                      {count} {count === 1 ? 'tienda' : 'tiendas'}
                    </span>
                  </div>
                  <div className="plan-price tabular">{meta.precioSugerido}</div>
                  <p className="plan-tagline">{meta.tagline}</p>
                  <ul className="plan-feature-list">
                    {meta.features.map((f) => (
                      <li key={f}>
                        <CheckCircle2 size={14} />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 8 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isSelectedDemo ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: 1 }}
                      onClick={() => onChangePreviewPlan(tier)}
                    >
                      {isSelectedDemo ? 'Viendo esta demo' : 'Simular vista'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => openCreate(tier)}
                    >
                      + Crear
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Summary KPIs */}
      <div className="daily-strip">
        <div className="strip-card">
          <div className="strip-label">Tiendas creadas</div>
          <div className="strip-value tabular">{perfiles.length}</div>
          <div className="strip-sub">{summary.activos} activas actualmente</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Plan Básico</div>
          <div className="strip-value tabular">{summary.basico}</div>
          <div className="strip-sub">POS + Inventario + Fiados</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Plan Pro</div>
          <div className="strip-value emerald tabular">{summary.pro}</div>
          <div className="strip-sub">Reportes detallados para tenderos</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Plan Top + IA</div>
          <div className="strip-value amber tabular">{summary.top}</div>
          <div className="strip-sub">Incluye Coach IA comercial</div>
        </div>
      </div>

      {/* Stores Table */}
      <section className="panel">
        <div className="panel-header">
          <div className="subtabs">
            {(['todos', 'basico', 'pro', 'top'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`subtab ${filterPlan === t ? 'active' : ''}`}
                onClick={() => setFilterPlan(t)}
              >
                {t === 'todos' ? `Todas (${perfiles.length})` : PLANS[t].badge}
              </button>
            ))}
          </div>
          <div className="search-wrap" style={{ width: 290, maxWidth: '100%' }}>
            <Search size={16} className="search-icon" />
            <input
              type="search"
              className="search-input"
              style={{ padding: '9px 12px 9px 38px', fontSize: '0.85rem' }}
              placeholder="Buscar tienda, correo o ciudad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="panel-body">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <Store size={34} />
              <h3>Aún no has creado perfiles de tiendas</h3>
              <p>
                Crea el primer perfil asignando el correo de Google del tendero y el plan
                (Básico, Pro o Top). Cuando inicie sesión, verá automáticamente su versión.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 8 }}
                onClick={() => openCreate('pro')}
              >
                <Plus size={15} />
                Crear primer perfil
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tienda / Tendero</th>
                    <th>Correo Google</th>
                    <th>Plan Asignado</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 800 }}>{p.nombreTienda}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                          {p.nombrePropietario || 'Sin propietario'}
                          {p.ciudad ? ` · ${p.ciudad}` : ''}
                          {p.whatsapp ? ` · ${formatWhatsappDisplay(p.whatsapp)}` : ''}
                        </div>
                        {p.notasAdmin && (
                          <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                            {p.notasAdmin}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{p.email}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                          Actualizado: {formatShortDateTime(p.updatedAt)}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'inline-flex', gap: 4 }}>
                          {(['basico', 'pro', 'top'] as PlanTier[]).map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              className={`chip ${p.plan === tier ? 'active' : ''}`}
                              style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                              onClick={() => onUpdatePlan(p, tier)}
                            >
                              {PLANS[tier].badge}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span className={`mora-badge ${p.activo ? 'ok' : 'late'}`}>
                          {p.activo ? 'Activo' : 'Pausado'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                          {p.whatsapp && (
                            <button
                              type="button"
                              className="btn btn-wa btn-sm"
                              title="Enviar acceso por WhatsApp"
                              onClick={() => sendWelcomeWhatsapp(p)}
                            >
                              <MessageCircle size={14} />
                              Enviar acceso
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEdit(p)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title={p.activo ? 'Pausar acceso' : 'Reactivar acceso'}
                            onClick={() => onToggleActivo(p)}
                          >
                            {p.activo ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Eliminar perfil"
                            onClick={() => onDeletePerfil(p.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modal: Create/Edit Store Profile */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {isEdit ? 'Editar Perfil de Tienda' : 'Crear Nuevo Perfil de Tienda'}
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
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="field">
                  <label htmlFor="adm-email">Correo de Google del tendero</label>
                  <input
                    id="adm-email"
                    type="email"
                    className="input"
                    placeholder="ej: tiendadonpepe@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isEdit}
                    required
                  />
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="adm-store">Nombre de la tienda</label>
                    <input
                      id="adm-store"
                      type="text"
                      className="input"
                      placeholder="Ej: Tienda La Esquina"
                      value={nombreTienda}
                      onChange={(e) => setNombreTienda(e.target.value)}
                      maxLength={100}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="adm-owner">Nombre del tendero</label>
                    <input
                      id="adm-owner"
                      type="text"
                      className="input"
                      placeholder="Ej: Don José"
                      value={nombrePropietario}
                      onChange={(e) => setNombrePropietario(e.target.value)}
                      maxLength={100}
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="adm-wa">WhatsApp (+57)</label>
                    <input
                      id="adm-wa"
                      type="tel"
                      className="input"
                      placeholder="300 123 4567"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="adm-city">Ciudad / Barrio</label>
                    <input
                      id="adm-city"
                      type="text"
                      className="input"
                      placeholder="Ej: Medellín · Belén"
                      value={ciudad}
                      onChange={(e) => setCiudad(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Plan asignado</label>
                  <div className="method-grid" style={{ margin: '4px 0 0' }}>
                    {(['basico', 'pro', 'top'] as PlanTier[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`method-btn ${
                          t === 'basico'
                            ? 'efectivo'
                            : t === 'pro'
                            ? 'transferencia'
                            : 'fiado'
                        } ${plan === t ? 'active' : ''}`}
                        onClick={() => setPlan(t)}
                      >
                        <strong>{PLANS[t].badge}</strong>
                        <span style={{ fontSize: '0.68rem', fontWeight: 500 }}>
                          {t === 'basico'
                            ? 'POS + Fiados'
                            : t === 'pro'
                            ? '+ Reportes Pro'
                            : '+ Coach IA'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field" style={{ marginTop: 10 }}>
                  <label htmlFor="adm-notes">Notas comerciales (solo visibles para ti)</label>
                  <input
                    id="adm-notes"
                    type="text"
                    className="input"
                    placeholder="Ej: Pago mensual el día 5, demo 15 días..."
                    value={notasAdmin}
                    onChange={(e) => setNotasAdmin(e.target.value)}
                    maxLength={250}
                  />
                </div>

                <label className="wa-toggle" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)', color: 'var(--ink-primary)' }}>
                  <span>Licencia activa (puede usar la app)</span>
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                  />
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : isEdit ? 'Guardar Cambios' : 'Crear Perfil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
