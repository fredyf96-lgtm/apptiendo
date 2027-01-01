import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  KeyRound,
  Lock,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { BusinessVertical, OperadorRol, PerfilAcceso, PlanTier } from '../types';
import { PLANS } from '../config/plans';
import { getVerticalMeta, resolveVertical, VERTICAL_LIST } from '../config/verticals';
import { formatShortDateTime, formatWhatsappDisplay, normalizeWhatsappCO } from '../utils/format';
import { openWhatsapp } from '../utils/whatsapp';

interface AdminViewProps {
  perfiles: PerfilAcceso[];
  previewPlan: PlanTier;
  onChangePreviewPlan: (plan: PlanTier) => void;
  previewVertical: BusinessVertical;
  onChangePreviewVertical: (vertical: BusinessVertical) => void;
  onSavePerfil: (data: {
    storeUid?: string;
    rol?: OperadorRol;
    tiendaOwnerId?: string;
    rubro?: BusinessVertical;
    usuario: string;
    password?: string;
    nombreTienda: string;
    nombrePropietario: string;
    whatsapp: string;
    ciudad: string;
    plan: PlanTier;
    activo: boolean;
    notasAdmin: string;
    isEdit?: boolean;
  }) => Promise<{ ok: boolean; usuario?: string; error?: string }>;
  onUpdatePlan: (perfil: PerfilAcceso, plan: PlanTier) => Promise<void>;
  onToggleActivo: (perfil: PerfilAcceso) => Promise<void>;
  onDeletePerfil: (storeUid: string) => Promise<void>;
}

function generateQuickPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export const AdminView: React.FC<AdminViewProps> = ({
  perfiles,
  previewPlan,
  onChangePreviewPlan,
  previewVertical,
  onChangePreviewVertical,
  onSavePerfil,
  onUpdatePlan,
  onToggleActivo,
  onDeletePerfil,
}) => {
  const [search, setSearch] = useState('');
  const [filterPlan, setFilterPlan] = useState<'todos' | PlanTier>('todos');

  // Create / Edit Store (Dueño) OR Cashier (Cajero) modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalRole, setModalRole] = useState<OperadorRol>('dueno');
  const [parentStore, setParentStore] = useState<PerfilAcceso | null>(null);
  const [isEdit, setIsEdit] = useState(false);
  const [editUid, setEditUid] = useState('');
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [nombreTienda, setNombreTienda] = useState('');
  const [nombrePropietario, setNombrePropietario] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [rubro, setRubro] = useState<BusinessVertical>('tienda');
  const [plan, setPlan] = useState<PlanTier>('basico');
  const [activo, setActivo] = useState(true);
  const [notasAdmin, setNotasAdmin] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Newly created credentials confirmation dialog (kept only in memory, never in DB)
  const [createdCreds, setCreatedCreds] = useState<{
    rol: OperadorRol;
    nombreTienda: string;
    nombrePersona: string;
    usuario: string;
    password: string;
    whatsapp: string;
    plan: PlanTier;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Separate owner stores from dedicated cashier accounts linked to them
  const { ownerStores, cashiersByStore, totalCashiers } = useMemo(() => {
    const owners: PerfilAcceso[] = [];
    const byStore = new Map<string, PerfilAcceso[]>();
    let cCount = 0;

    for (const p of perfiles) {
      if (p.rol === 'cajero' && p.tiendaOwnerId) {
        cCount++;
        const list = byStore.get(p.tiendaOwnerId) || [];
        list.push(p);
        byStore.set(p.tiendaOwnerId, list);
      } else {
        owners.push(p);
      }
    }

    for (const list of byStore.values()) {
      list.sort((a, b) => (a.nombrePropietario || a.usuario).localeCompare(b.nombrePropietario || b.usuario));
    }

    return { ownerStores: owners, cashiersByStore: byStore, totalCashiers: cCount };
  }, [perfiles]);

  const summary = useMemo(() => {
    const activos = ownerStores.filter((p) => p.activo).length;
    const basico = ownerStores.filter((p) => p.plan === 'basico').length;
    const pro = ownerStores.filter((p) => p.plan === 'pro').length;
    const top = ownerStores.filter((p) => p.plan === 'top').length;
    return { activos, basico, pro, top };
  }, [ownerStores]);

  const filteredStores = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ownerStores
      .filter((p) => {
        if (filterPlan !== 'todos' && p.plan !== filterPlan) return false;
        if (!q) return true;
        const storeMatch =
          p.nombreTienda.toLowerCase().includes(q) ||
          (p.usuario || '').toLowerCase().includes(q) ||
          p.nombrePropietario.toLowerCase().includes(q) ||
          p.ciudad.toLowerCase().includes(q) ||
          p.whatsapp.includes(q);
        if (storeMatch) return true;
        const linked = cashiersByStore.get(p.id) || [];
        return linked.some(
          (c) =>
            (c.nombrePropietario || '').toLowerCase().includes(q) ||
            (c.usuario || '').toLowerCase().includes(q) ||
            (c.whatsapp || '').includes(q)
        );
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [ownerStores, cashiersByStore, search, filterPlan]);

  function openCreateStore(defaultPlan: PlanTier = 'basico') {
    setModalRole('dueno');
    setParentStore(null);
    setIsEdit(false);
    setEditUid('');
    setUsuario('');
    setPassword(generateQuickPin());
    setNombreTienda('');
    setNombrePropietario('');
    setWhatsapp('');
    setCiudad('');
    setRubro(previewVertical);
    setPlan(defaultPlan);
    setActivo(true);
    setNotasAdmin('');
    setFormError('');
    setModalOpen(true);
  }

  function openEditStore(p: PerfilAcceso) {
    setModalRole('dueno');
    setParentStore(null);
    setIsEdit(true);
    setEditUid(p.id);
    setUsuario(p.usuario || '');
    setPassword('');
    setNombreTienda(p.nombreTienda);
    setNombrePropietario(p.nombrePropietario);
    setWhatsapp(p.whatsapp);
    setCiudad(p.ciudad);
    setRubro(resolveVertical(p.rubro));
    setPlan(p.plan);
    setActivo(p.activo);
    setNotasAdmin(p.notasAdmin);
    setFormError('');
    setModalOpen(true);
  }

  function openCreateCashier(store: PerfilAcceso) {
    setModalRole('cajero');
    setParentStore(store);
    setIsEdit(false);
    setEditUid('');
    setUsuario('');
    setPassword(generateQuickPin());
    setNombreTienda(store.nombreTienda);
    setNombrePropietario('');
    setWhatsapp('');
    setCiudad(store.ciudad);
    setRubro(resolveVertical(store.rubro));
    setPlan(store.plan);
    setActivo(true);
    setNotasAdmin('');
    setFormError('');
    setModalOpen(true);
  }

  function openEditCashier(cashier: PerfilAcceso, store: PerfilAcceso) {
    setModalRole('cajero');
    setParentStore(store);
    setIsEdit(true);
    setEditUid(cashier.id);
    setUsuario(cashier.usuario || '');
    setPassword('');
    setNombreTienda(store.nombreTienda);
    setNombrePropietario(cashier.nombrePropietario);
    setWhatsapp(cashier.whatsapp);
    setCiudad(store.ciudad);
    setRubro(resolveVertical(store.rubro));
    setPlan(store.plan);
    setActivo(cashier.activo);
    setNotasAdmin(cashier.notasAdmin);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (modalRole === 'cajero') {
      if (!parentStore) {
        setFormError('No se encontró la tienda asociada para este cajero.');
        return;
      }
      if (!nombrePropietario.trim()) {
        setFormError('Escribe el nombre del cajero (ej: Marta o Andrés).');
        return;
      }
    } else if (!nombreTienda.trim()) {
      setFormError('Escribe el nombre de la tienda.');
      return;
    }

    if (!isEdit && usuario.trim().length < 3) {
      setFormError('El usuario o celular de ingreso debe tener al menos 3 caracteres.');
      return;
    }
    if (!isEdit && password.trim().length < 6) {
      setFormError('La clave de acceso debe tener mínimo 6 caracteres.');
      return;
    }

    const resolvedStoreName =
      modalRole === 'cajero' && parentStore ? parentStore.nombreTienda : nombreTienda.trim();
    const resolvedPlan = modalRole === 'cajero' && parentStore ? parentStore.plan : plan;
    const resolvedCity = modalRole === 'cajero' && parentStore ? parentStore.ciudad : ciudad.trim();
    const resolvedRubro: BusinessVertical =
      modalRole === 'cajero' && parentStore ? resolveVertical(parentStore.rubro) : rubro;

    setSaving(true);
    const res = await onSavePerfil({
      storeUid: isEdit ? editUid : undefined,
      rol: modalRole,
      tiendaOwnerId: modalRole === 'cajero' && parentStore ? parentStore.id : undefined,
      rubro: resolvedRubro,
      usuario: usuario.trim(),
      password: password.trim(),
      nombreTienda: resolvedStoreName,
      nombrePropietario: nombrePropietario.trim(),
      whatsapp: normalizeWhatsappCO(whatsapp),
      ciudad: resolvedCity,
      plan: resolvedPlan,
      activo,
      notasAdmin: notasAdmin.trim(),
      isEdit,
    });
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error || 'No se pudo guardar el perfil.');
      return;
    }

    setModalOpen(false);
    if (!isEdit) {
      const targetWa =
        normalizeWhatsappCO(whatsapp) ||
        (modalRole === 'cajero' && parentStore ? parentStore.whatsapp : '');
      setCreatedCreds({
        rol: modalRole,
        nombreTienda: resolvedStoreName,
        nombrePersona: nombrePropietario.trim(),
        usuario: res.usuario || usuario.trim(),
        password: password.trim(),
        whatsapp: targetWa,
        plan: resolvedPlan,
      });
      setCopiedCreds(false);
    }
  }

  function buildAccessWhatsappMsg(params: {
    rol: OperadorRol;
    nombreTienda: string;
    nombrePersona: string;
    usuario: string;
    password?: string;
    plan: PlanTier;
  }): string {
    const appUrl = window.location.origin;
    const planInfo = PLANS[params.plan];

    if (params.rol === 'cajero') {
      const lines = [
        `¡Hola *${params.nombrePersona || 'Cajero'}*! 👋`,
        `Ya quedó creado tu acceso exclusivo de *Cajero* para *${params.nombreTienda}* en *APPTIENDO* (con tu propia clave, aparte de la del dueño).`,
        '',
        `🔗 Ingresa aquí desde tu celular o computador:`,
        appUrl,
        '',
        `👤 *Usuario Cajero:* ${params.usuario}`,
      ];
      if (params.password) {
        lines.push(`🔑 *Clave Cajero:* ${params.password}`);
      }
      lines.push('');
      lines.push(
        'Toca *Entrar → Ingreso Tienda*, escribe tu usuario y clave, ¡y listo para facturar, anotar fiados, contar inventario y enviar tu Cierre de Caja al dueño!'
      );
      return lines.join('\n');
    }

    const lines = [
      `¡Hola *${params.nombrePersona || params.nombreTienda}*! 👋`,
      `Ya quedó creado tu acceso de *Dueño* a *APPTIENDO* para *${params.nombreTienda}* con el *${planInfo.nombre}* (no necesitas cuenta de Google).`,
      '',
      `🔗 Ingresa aquí desde tu celular o computador:`,
      appUrl,
      '',
      `👤 *Usuario Dueño:* ${params.usuario}`,
    ];
    if (params.password) {
      lines.push(`🔑 *Clave Dueño:* ${params.password}`);
    }
    lines.push('');
    lines.push(
      'Toca *Entrar → Ingreso Tienda*, escribe tu usuario y clave, ¡y listo para vender, auditar cajeros y llevar tus fiados por WhatsApp!'
    );
    return lines.join('\n');
  }

  return (
    <div>
      {/* Admin Header & Commercial Demo Switcher */}
      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <ShieldCheck size={20} color="var(--brand-emerald)" />
              Panel de Administrador · Tiendas, Cajeros y Planes
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Crea accesos de Dueño y perfiles de Cajero con usuario y clave propios para cada tienda (sin cuentas de Google).
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openCreateStore('basico')}>
            <Plus size={16} />
            Crear Acceso de Tienda
          </button>
        </div>

        <div className="panel-body">
          <div className="admin-vertical-strip">
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-secondary)', marginBottom: 6 }}>
              4 Perfiles de Negocio disponibles (toca uno para simular en vivo):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {VERTICAL_LIST.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`chip ${previewVertical === v.id ? 'active' : ''}`}
                  style={{ fontSize: '0.78rem', padding: '6px 11px' }}
                  onClick={() => onChangePreviewVertical(v.id)}
                  title={v.descripcion}
                >
                  {v.emoji} {v.nombreCorto}
                </button>
              ))}
            </div>
          </div>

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
                      onClick={() => openCreateStore(tier)}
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
          <div className="strip-value tabular">{ownerStores.length}</div>
          <div className="strip-sub">
            {summary.activos} activas · {totalCashiers}{' '}
            {totalCashiers === 1 ? 'cajero con clave' : 'cajeros con clave'}
          </div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Plan Básico</div>
          <div className="strip-value tabular">{summary.basico}</div>
          <div className="strip-sub">POS + Stock + Fiados</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Plan Pro</div>
          <div className="strip-value emerald tabular">{summary.pro}</div>
          <div className="strip-sub">Reportes detallados</div>
        </div>
        <div className="strip-card">
          <div className="strip-label">Plan Top + IA</div>
          <div className="strip-value amber tabular">{summary.top}</div>
          <div className="strip-sub">Incluye Coach IA</div>
        </div>
      </div>

      {/* Stores & Linked Cashiers Table */}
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
                {t === 'todos' ? `Todas (${ownerStores.length})` : PLANS[t].badge}
              </button>
            ))}
          </div>
          <div className="search-wrap" style={{ width: 290, maxWidth: '100%' }}>
            <Search size={16} className="search-icon" />
            <input
              type="search"
              className="search-input"
              style={{ padding: '9px 12px 9px 38px', fontSize: '0.85rem' }}
              placeholder="Buscar tienda, dueño, cajero o ciudad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="panel-body">
          {filteredStores.length === 0 ? (
            <div className="empty-state">
              <Store size={34} />
              <h3>Aún no has creado accesos de tiendas</h3>
              <p>
                Crea el primer usuario y clave para una tienda cliente. Luego podrás agregarle perfiles de cajero con su propia clave aparte de la del dueño.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 8 }}
                onClick={() => openCreateStore('basico')}
              >
                <Plus size={15} />
                Crear primer acceso
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tienda / Perfil</th>
                    <th>Usuario de ingreso</th>
                    <th>Plan Asignado</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStores.map((p) => {
                    const linkedCashiers = cashiersByStore.get(p.id) || [];
                    const storeVert = getVerticalMeta(p.rubro);
                    return (
                      <React.Fragment key={p.id}>
                        <tr>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontWeight: 800 }}>{p.nombreTienda}</strong>
                              <span className="admin-role-pill count" title={storeVert.nombre}>
                                {storeVert.emoji} {storeVert.nombreCorto}
                              </span>
                              <span className="admin-role-pill dueno">
                                <ShieldCheck size={11} />
                                Dueño
                              </span>
                              {linkedCashiers.length > 0 && (
                                <span className="admin-role-pill count">
                                  <Users size={11} />
                                  {linkedCashiers.length}{' '}
                                  {linkedCashiers.length === 1 ? 'cajero' : 'cajeros'}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 2 }}>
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
                            <div className="mono-num" style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                              {p.usuario}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                              Act.: {formatShortDateTime(p.updatedAt)}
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
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                title="Agregar perfil de cajero con su propia clave para esta tienda"
                                onClick={() => openCreateCashier(p)}
                              >
                                <UserPlus size={14} />
                                + Cajero
                              </button>
                              {p.whatsapp && (
                                <button
                                  type="button"
                                  className="btn btn-wa btn-sm"
                                  title="Enviar enlace al dueño por WhatsApp"
                                  onClick={() =>
                                    openWhatsapp(
                                      p.whatsapp,
                                      buildAccessWhatsappMsg({
                                        rol: 'dueno',
                                        nombreTienda: p.nombreTienda,
                                        nombrePersona: p.nombrePropietario,
                                        usuario: p.usuario,
                                        plan: p.plan,
                                      })
                                    )
                                  }
                                >
                                  <MessageCircle size={14} />
                                  WhatsApp
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEditStore(p)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                title={p.activo ? 'Pausar acceso de la tienda' : 'Reactivar acceso'}
                                onClick={() => onToggleActivo(p)}
                              >
                                {p.activo ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                title="Eliminar tienda y sus cajeros"
                                onClick={() => onDeletePerfil(p.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Linked Dedicated Cashier Sub-rows */}
                        {linkedCashiers.map((c) => {
                          const effectiveActive = p.activo && c.activo;
                          const waTarget = c.whatsapp || p.whatsapp;
                          return (
                            <tr key={c.id} className="admin-cajero-subrow">
                              <td>
                                <div className="admin-cajero-indent">
                                  <span className="admin-cajero-branch" aria-hidden="true">↳</span>
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                      <strong style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                                        {c.nombrePropietario || c.usuario}
                                      </strong>
                                      <span className="admin-role-pill cajero">
                                        <UserCheck size={11} />
                                        Cajero (clave propia)
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                                      {c.whatsapp
                                        ? formatWhatsappDisplay(c.whatsapp)
                                        : 'Sin WhatsApp propio'}
                                      {c.notasAdmin ? ` · ${c.notasAdmin}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <div className="mono-num" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                                  {c.usuario}
                                </div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                                  Solo mostrador · Sin reportes
                                </div>
                              </td>
                              <td>
                                <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                                  Heredado: {PLANS[p.plan].badge}
                                </span>
                              </td>
                              <td>
                                <span className={`mora-badge ${effectiveActive ? 'ok' : 'late'}`}>
                                  {!p.activo
                                    ? 'Tienda pausada'
                                    : c.activo
                                    ? 'Activo'
                                    : 'Pausado'}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                                  {waTarget && (
                                    <button
                                      type="button"
                                      className="btn btn-wa btn-sm"
                                      title="Enviar acceso de cajero por WhatsApp"
                                      onClick={() =>
                                        openWhatsapp(
                                          waTarget,
                                          buildAccessWhatsappMsg({
                                            rol: 'cajero',
                                            nombreTienda: p.nombreTienda,
                                            nombrePersona: c.nombrePropietario,
                                            usuario: c.usuario,
                                            plan: p.plan,
                                          })
                                        )
                                      }
                                    >
                                      <MessageCircle size={13} />
                                      WhatsApp
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => openEditCashier(c, p)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    title={c.activo ? 'Pausar solo este cajero' : 'Reactivar cajero'}
                                    onClick={() => onToggleActivo(c)}
                                  >
                                    {c.activo ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    title="Eliminar perfil de cajero"
                                    onClick={() => onDeletePerfil(c.id)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modal: Create/Edit Store Access OR Dedicated Cashier Account */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {modalRole === 'cajero' ? (
                    <>
                      <UserPlus size={18} color="var(--brand-emerald)" />
                      {isEdit ? 'Editar Perfil de Cajero' : 'Agregar Cajero con Clave Propia'}
                    </>
                  ) : isEdit ? (
                    'Editar Tienda (Dueño)'
                  ) : (
                    'Crear Acceso de Tienda (Dueño)'
                  )}
                </h3>
                {modalRole === 'cajero' && parentStore && (
                  <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    Tienda: <strong>{parentStore.nombreTienda}</strong> · Dueño:{' '}
                    {parentStore.nombrePropietario || parentStore.usuario} · Plan{' '}
                    {PLANS[parentStore.plan].badge}
                  </p>
                )}
              </div>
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
                {modalRole === 'cajero' ? (
                  <>
                    <div className="operador-security-note" style={{ marginBottom: 12 }}>
                      <Lock size={15} />
                      <span>
                        Este cajero entrará con su <strong>propio usuario y clave</strong> (aparte de la del dueño). Solo verá <strong>Facturar, Fiados, Inventario y Cierre de Caja</strong>; no podrá ver Reportes, Auditoría ni eliminar productos.
                      </span>
                    </div>

                    <div className="form-grid-2">
                      <div className="field">
                        <label htmlFor="adm-cajero-name">Nombre del cajero</label>
                        <input
                          id="adm-cajero-name"
                          type="text"
                          className="input"
                          placeholder="Ej: Marta López"
                          value={nombrePropietario}
                          onChange={(e) => setNombrePropietario(e.target.value)}
                          maxLength={100}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="adm-cajero-wa">WhatsApp del cajero (opcional)</label>
                        <input
                          id="adm-cajero-wa"
                          type="tel"
                          inputMode="numeric"
                          className="input"
                          placeholder="310 555 1234"
                          value={whatsapp}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWhatsapp(val);
                            if (!isEdit && (!usuario || usuario === whatsapp.replace(/\D/g, ''))) {
                              setUsuario(val.replace(/\D/g, ''));
                            }
                          }}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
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
                        <label htmlFor="adm-owner">Nombre del dueño</label>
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
                        <label htmlFor="adm-wa">WhatsApp del dueño (+57)</label>
                        <input
                          id="adm-wa"
                          type="tel"
                          inputMode="numeric"
                          className="input"
                          placeholder="300 123 4567"
                          value={whatsapp}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWhatsapp(val);
                            if (!isEdit && (!usuario || usuario === whatsapp.replace(/\D/g, ''))) {
                              setUsuario(val.replace(/\D/g, ''));
                            }
                          }}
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
                  </>
                )}

                <div
                  style={{
                    background: 'var(--brand-emerald-soft)',
                    border: '1px solid var(--brand-emerald-mid)',
                    borderRadius: 12,
                    padding: 12,
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      color: 'var(--brand-emerald-dark)',
                      marginBottom: 8,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <KeyRound size={14} />
                    {modalRole === 'cajero'
                      ? 'Usuario y clave exclusivos del cajero (aparte del dueño)'
                      : 'Credenciales de ingreso del dueño (sin cuenta de Google)'}
                  </div>

                  <div className="form-grid-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="adm-user">
                        {modalRole === 'cajero' ? 'Usuario o celular del cajero' : 'Usuario o celular'}
                      </label>
                      <input
                        id="adm-user"
                        type="text"
                        className="input mono-num"
                        placeholder={
                          modalRole === 'cajero'
                            ? 'Ej: marta.caja o 3105551234'
                            : 'Ej: 3001234567 o donjose'
                        }
                        value={usuario}
                        onChange={(e) => setUsuario(e.target.value)}
                        disabled={isEdit}
                        required
                      />
                    </div>
                    {!isEdit && (
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="adm-pass">
                          <span>Clave (mín. 6)</span>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: '0 4px', fontSize: '0.72rem' }}
                            onClick={() => setPassword(generateQuickPin())}
                          >
                            <RefreshCw size={11} /> Generar
                          </button>
                        </label>
                        <input
                          id="adm-pass"
                          type="text"
                          className="input mono-num"
                          placeholder="Mínimo 6 dígitos"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          minLength={6}
                          required
                        />
                      </div>
                    )}
                  </div>
                </div>

                {modalRole === 'dueno' && (
                  <>
                    <div className="field">
                      <label>Tipo de negocio (Perfil comercial)</label>
                      <div className="vertical-picker-grid">
                        {VERTICAL_LIST.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            className={`vertical-pick-btn ${rubro === v.id ? 'active' : ''}`}
                            onClick={() => setRubro(v.id)}
                          >
                            <span style={{ fontSize: '1.05rem' }}>{v.emoji}</span>
                            <strong>{v.nombreCorto}</strong>
                          </button>
                        ))}
                      </div>
                      <small style={{ display: 'block', marginTop: 4, fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                        {getVerticalMeta(rubro).descripcion}
                      </small>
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
                  </>
                )}

                <div className="field" style={{ marginTop: 10 }}>
                  <label htmlFor="adm-notes">
                    {modalRole === 'cajero'
                      ? 'Nota interna del cajero (ej: Turno mañana)'
                      : 'Notas comerciales privadas (solo visibles para ti)'}
                  </label>
                  <input
                    id="adm-notes"
                    type="text"
                    className="input"
                    placeholder={
                      modalRole === 'cajero'
                        ? 'Ej: Turno tarde, fines de semana...'
                        : 'Ej: Pago mensual el día 5, prueba 15 días...'
                    }
                    value={notasAdmin}
                    onChange={(e) => setNotasAdmin(e.target.value)}
                    maxLength={250}
                  />
                </div>

                <label
                  className="wa-toggle"
                  style={{
                    background: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <span>
                    {modalRole === 'cajero'
                      ? 'Cajero activo (puede iniciar sesión en caja)'
                      : 'Licencia activa (puede usar la app)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                  />
                </label>

                {formError && (
                  <div
                    role="alert"
                    style={{
                      background: 'var(--crimson-soft)',
                      color: 'var(--crimson-ink)',
                      padding: '9px 12px',
                      borderRadius: 10,
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      marginTop: 8,
                    }}
                  >
                    {formError}
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving
                    ? 'Guardando...'
                    : isEdit
                    ? 'Guardar Cambios'
                    : modalRole === 'cajero'
                    ? 'Crear Cajero con Clave'
                    : 'Crear Usuario y Tienda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credentials Ready Modal (shown once right after creation so Admin can send via WhatsApp) */}
      {createdCreds && (
        <div className="modal-backdrop" onClick={() => setCreatedCreds(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={19} color="var(--brand-emerald)" />
                {createdCreds.rol === 'cajero'
                  ? `Cajero Creado · ${createdCreds.nombreTienda}`
                  : `Acceso Creado · ${createdCreds.nombreTienda}`}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCreatedCreds(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                {createdCreds.rol === 'cajero'
                  ? 'Comparte este usuario y clave con el cajero (o con el dueño) por WhatsApp. Por seguridad, la clave no queda guardada en texto visible al cerrar esta ventana.'
                  : 'Comparte estos datos con el tendero por WhatsApp. Por seguridad, la clave no queda guardada en texto visible después de cerrar esta ventana.'}
              </p>
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>Perfil: </span>
                  <strong>
                    {createdCreds.rol === 'cajero'
                      ? `Cajero (${createdCreds.nombrePersona})`
                      : `Dueño (${createdCreds.nombrePersona || createdCreds.nombreTienda})`}
                  </strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>Usuario: </span>
                  <strong className="mono-num" style={{ fontSize: '1rem' }}>
                    {createdCreds.usuario}
                  </strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>Clave: </span>
                  <strong className="mono-num" style={{ fontSize: '1rem' }}>
                    {createdCreds.password}
                  </strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>Plan: </span>
                  <strong>{PLANS[createdCreds.plan].nombre}</strong>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const text = buildAccessWhatsappMsg(createdCreds);
                  navigator.clipboard?.writeText(text).catch(() => {});
                  setCopiedCreds(true);
                }}
              >
                {copiedCreds ? <Check size={15} /> : <Copy size={15} />}
                {copiedCreds ? 'Copiado' : 'Copiar'}
              </button>
              <button
                type="button"
                className="btn btn-wa"
                onClick={() => {
                  openWhatsapp(
                    createdCreds.whatsapp,
                    buildAccessWhatsappMsg(createdCreds)
                  );
                }}
              >
                <MessageCircle size={16} />
                Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
