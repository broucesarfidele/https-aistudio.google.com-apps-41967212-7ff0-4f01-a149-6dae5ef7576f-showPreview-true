import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react';
import type { AuthUser, BuyerType, SupplierZone } from '../types/marketplace';
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUsers,
  updateAdminUser,
} from '../utils/api';
import { downloadUsersExcelReport } from '../utils/excelExport';
import { formatDateFr } from '../utils/format';

interface AdminUsersPanelProps {
  suppliers: SupplierZone[];
  canDelete?: boolean;
  onToast: (message: string) => void;
  onDataChanged: () => void;
}

export function AdminUsersPanel({
  suppliers,
  canDelete = true,
  onToast,
  onDataChanged,
}: AdminUsersPanelProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'all' | 'buyer' | 'seller'>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [removeSellerProducts, setRemoveSellerProducts] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteInModal, setConfirmDeleteInModal] = useState(false);

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [newRole, setNewRole] = useState<'buyer' | 'seller'>('buyer');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newBuyerType, setNewBuyerType] = useState<BuyerType>('particulier');
  const [newZoneId, setNewZoneId] = useState(suppliers[0]?.id ?? '');
  const [newVerified, setNewVerified] = useState(true);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');

  // Edit modal
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<'buyer' | 'seller'>('buyer');
  const [editBuyerType, setEditBuyerType] = useState<BuyerType>('particulier');
  const [editZoneId, setEditZoneId] = useState('');
  const [editVerified, setEditVerified] = useState(false);
  const [editOptIn, setEditOptIn] = useState(true);
  const [editActive, setEditActive] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminUsers();
      setUsers(res.users);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Chargement des comptes impossible.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const supplierMap = useMemo(() => {
    const map = new Map<string, SupplierZone>();
    suppliers.forEach((s) => map.set(s.id, s));
    return map;
  }, [suppliers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const buyerCount = users.filter((u) => u.role === 'buyer').length;
  const sellerCount = users.filter((u) => u.role === 'seller').length;

  const openEdit = (user: AuthUser) => {
    setEditing(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPhone(user.phone);
    setEditRole(user.role === 'seller' ? 'seller' : 'buyer');
    setEditBuyerType(user.buyerType ?? 'particulier');
    setEditZoneId(user.zoneId ?? suppliers[0]?.id ?? '');
    setEditVerified(Boolean(user.emailVerified));
    setEditOptIn(user.emailOptIn !== false);
    setEditActive(user.isActive !== false);
    setEditNewPassword('');
    setEditError('');
    setConfirmDeleteInModal(false);
    setRemoveSellerProducts(false);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreateBusy(true);
    try {
      const { user } = await createAdminUser({
        role: newRole,
        name: newName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim(),
        password: newPassword || undefined,
        buyerType: newRole === 'buyer' ? newBuyerType : undefined,
        zoneId: newRole === 'seller' ? newZoneId : undefined,
        emailVerified: newVerified,
        emailOptIn: true,
      });
      setUsers((prev) => [user, ...prev]);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setShowCreate(false);
      onToast(`Compte ${newRole === 'seller' ? 'vendeur' : 'acheteur'} créé : ${user.name}.`);
      onDataChanged();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');
    setEditBusy(true);
    try {
      const { user } = await updateAdminUser(editing.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        role: editRole,
        buyerType: editRole === 'buyer' ? editBuyerType : undefined,
        zoneId: editRole === 'seller' ? editZoneId : undefined,
        emailVerified: editVerified,
        emailOptIn: editOptIn,
        isActive: editActive,
        newPassword: editNewPassword || undefined,
      });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      setEditing(null);
      onToast(`Compte mis à jour : ${user.name}.`);
      onDataChanged();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Modification impossible.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleToggleActive = async (user: AuthUser) => {
    try {
      const nextActive = user.isActive === false;
      const { user: updated } = await updateAdminUser(user.id, { isActive: nextActive });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      onToast(
        updated.isActive !== false
          ? `Compte réactivé : ${updated.name}.`
          : `Compte suspendu : ${updated.name}.`
      );
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action impossible.');
    }
  };

  const handleDelete = async (user: AuthUser) => {
    setDeletingId(user.id);
    try {
      const shouldRemoveProducts = user.role === 'seller' && removeSellerProducts;
      const res = await deleteAdminUser(user.id, shouldRemoveProducts);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setConfirmDeleteId(null);
      setConfirmDeleteInModal(false);
      setRemoveSellerProducts(false);
      if (editing?.id === user.id) {
        setEditing(null);
      }
      const removedCount = res.removedProducts ?? 0;
      onToast(
        removedCount > 0
          ? `Compte supprimé : ${user.name} (${removedCount} produit(s) retiré(s)).`
          : `Compte supprimé : ${user.name}.`
      );
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-[#E2E5E2] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E2E5E2] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Comptes acheteurs & vendeurs ({users.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#525C55]">
              {buyerCount} acheteur(s) · {sellerCount} vendeur(s). Modifiez, suspendez ou supprimez définitivement un compte à tout moment.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadUsersExcelReport({
                  users,
                  suppliers,
                  includeTeam: false,
                });
                onToast(`Export Excel téléchargé (${users.length} compte(s) classés par catégorie).`);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreate((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ajouter un compte</span>
            </button>
          </div>
        </div>

        {showCreate ? (
          <form
            onSubmit={handleCreate}
            className="grid gap-3 border-b border-[#E2E5E2] bg-[#F8F9F8] p-6 sm:grid-cols-2"
          >
            <div>
              <label className="block text-xs font-medium text-[#141916]">Type de compte</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'buyer' | 'seller')}
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
              >
                <option value="buyer">Acheteur</option>
                <option value="seller">Vendeur</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">Nom complet *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">Adresse e-mail *</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">Téléphone WhatsApp</label>
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm tabular-nums"
              />
            </div>
            {newRole === 'buyer' ? (
              <div>
                <label className="block text-xs font-medium text-[#141916]">Profil acheteur</label>
                <select
                  value={newBuyerType}
                  onChange={(e) => setNewBuyerType(e.target.value as BuyerType)}
                  className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
                >
                  <option value="particulier">Particulier / Foyer</option>
                  <option value="commercant">Commerçant / Grossiste</option>
                  <option value="restaurant">Restaurant / Cantine</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#141916]">Zone vendeur</label>
                <select
                  value={newZoneId}
                  onChange={(e) => setNewZoneId(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.zoneLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-2 text-xs text-[#525C55]">
              La connexion s’effectue via l’adresse Google de l’utilisateur ; aucun mot de passe n’a besoin d’être stocké ici.
            </div>
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-[#525C55] cursor-pointer">
              <input
                type="checkbox"
                checked={newVerified}
                onChange={(e) => setNewVerified(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#CBD2CD] text-[#1F4A3A]"
              />
              <span>Marquer l’adresse e-mail comme déjà vérifiée</span>
            </label>
            {createError ? (
              <p className="sm:col-span-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {createError}
              </p>
            ) : null}
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[36px] rounded-md border border-[#E2E5E2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141916] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={createBusy}
                className="min-h-[36px] rounded-md bg-[#1F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
              >
                {createBusy ? 'Création...' : 'Créer le compte'}
              </button>
            </div>
          </form>
        ) : null}

        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-[#EFF2F0] px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 rounded-md bg-[#EFF2F0] p-1">
            {(
              [
                { id: 'all', label: `Tous (${users.length})` },
                { id: 'buyer', label: `Acheteurs (${buyerCount})` },
                { id: 'seller', label: `Vendeurs (${sellerCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRoleFilter(opt.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  roleFilter === opt.id
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525C55] hover:text-[#141916]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7871]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher nom, e-mail, téléphone..."
              className="min-h-[36px] w-full rounded-md border border-[#E2E5E2] bg-white pl-8 pr-3 py-1 text-xs sm:w-64 focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
        </div>

        {/* List */}
        {loading ? (
          <p className="px-6 py-10 text-center text-xs text-[#6E7871]">
            Chargement des comptes...
          </p>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-[#6E7871]">
            Aucun compte acheteur ou vendeur trouvé.
          </p>
        ) : (
          <div className="divide-y divide-[#EFF2F0]">
            {filtered.map((user) => {
              const active = user.isActive !== false;
              const zone = user.zoneId ? supplierMap.get(user.zoneId) : undefined;
              return (
                <div key={user.id} className="px-6 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-[#141916]">{user.name}</p>
                        <span className="inline-flex rounded border border-[#E2E5E2] bg-[#F8F9F8] px-2 py-0.5 text-[10px] font-medium text-[#525C55]">
                          {user.role === 'seller' ? 'Vendeur' : 'Acheteur'}
                        </span>
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-medium ${
                            active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {active ? 'Actif' : 'Suspendu'}
                        </span>
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-medium ${
                            user.emailVerified
                              ? 'border-[#C8D8D0] bg-[#EBF1EE] text-[#1F4A3A]'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {user.emailVerified ? 'E-mail vérifié' : 'À vérifier'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#525C55]">
                        {user.email}
                        {user.phone ? ` · ${user.phone}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6E7871]">
                        Inscrit le {formatDateFr(user.createdAt)}
                        {user.role === 'seller' && zone ? ` · ${zone.zoneLabel}` : ''}
                        {user.role === 'buyer' && user.buyerType ? ` · ${user.buyerType}` : ''}
                        {user.emailOptIn === false ? ' · Désabonné des rappels' : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(user)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Modifier</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleToggleActive(user);
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{active ? 'Suspendre' : 'Réactiver'}</span>
                      </button>
                      {canDelete ? (
                        confirmDeleteId === user.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === user.id}
                              onClick={() => {
                                void handleDelete(user);
                              }}
                              className="min-h-[34px] rounded-md bg-red-700 px-3 py-1 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                            >
                              {deletingId === user.id ? 'Suppression...' : 'Confirmer'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === user.id}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setRemoveSellerProducts(false);
                              }}
                              className="min-h-[34px] rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(user.id);
                              setRemoveSellerProducts(false);
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            aria-label={`Supprimer le compte de ${user.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Supprimer</span>
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>
                  {canDelete && confirmDeleteId === user.id && user.role === 'seller' ? (
                    <div className="mt-3 rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-900">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={removeSellerProducts}
                          onChange={(e) => setRemoveSellerProducts(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-red-300 text-red-700"
                        />
                        <span>
                          Supprimer aussi les produits publiés par ce vendeur (sinon ils restent dans le catalogue).
                        </span>
                      </label>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit User Modal */}
      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Modifier le compte utilisateur"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E5E2] pb-3">
              <h3 className="font-display text-xl text-[#141916]">
                Modifier {editing.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141916]">Nom *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">Type de compte</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as 'buyer' | 'seller')}
                    className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="buyer">Acheteur</option>
                    <option value="seller">Vendeur</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141916]">E-mail *</label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">WhatsApp</label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-sm tabular-nums"
                  />
                </div>
              </div>
              {editRole === 'buyer' ? (
                <div>
                  <label className="block text-xs font-medium text-[#141916]">Profil acheteur</label>
                  <select
                    value={editBuyerType}
                    onChange={(e) => setEditBuyerType(e.target.value as BuyerType)}
                    className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="particulier">Particulier / Foyer</option>
                    <option value="commercant">Commerçant / Grossiste</option>
                    <option value="restaurant">Restaurant / Cantine</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#141916]">Zone vendeur</label>
                  <select
                    value={editZoneId}
                    onChange={(e) => setEditZoneId(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.zoneLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                    className="h-3.5 w-3.5 rounded text-[#1F4A3A]"
                  />
                  <span>Compte actif (autorisé à se connecter)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editVerified}
                    onChange={(e) => setEditVerified(e.target.checked)}
                    className="h-3.5 w-3.5 rounded text-[#1F4A3A]"
                  />
                  <span>Adresse e-mail vérifiée</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editOptIn}
                    onChange={(e) => setEditOptIn(e.target.checked)}
                    className="h-3.5 w-3.5 rounded text-[#1F4A3A]"
                  />
                  <span>Abonné aux e-mails de rappel automatique</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Nouveau mot de passe (laisser vide pour conserver)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                  placeholder="Min. 6 caractères"
                  className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-sm"
                />
              </div>

              {editError ? (
                <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {editError}
                </p>
              ) : null}

              {canDelete && confirmDeleteInModal && editing.role === 'seller' ? (
                <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-900">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeSellerProducts}
                      onChange={(e) => setRemoveSellerProducts(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-red-300 text-red-700"
                    />
                    <span>Supprimer aussi ses produits publiés</span>
                  </label>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E5E2] pt-4">
                {canDelete ? (
                  confirmDeleteInModal ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingId === editing.id}
                        onClick={() => {
                          void handleDelete(editing);
                        }}
                        className="min-h-[38px] rounded-md bg-red-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingId === editing.id ? 'Suppression...' : 'Confirmer la suppression'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === editing.id}
                        onClick={() => {
                          setConfirmDeleteInModal(false);
                          setRemoveSellerProducts(false);
                        }}
                        className="min-h-[38px] rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs text-[#525C55] cursor-pointer"
                      >
                        Non
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteInModal(true);
                        setRemoveSellerProducts(false);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Supprimer ce compte</span>
                    </button>
                  )
                ) : (
                  <span className="text-[11px] text-[#6E7871]">
                    Suppression définitive réservée aux Propriétaires
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="min-h-[38px] rounded-md border border-[#E2E5E2] bg-white px-4 py-1.5 text-xs font-medium text-[#141916] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={editBusy}
                    className="min-h-[38px] rounded-md bg-[#1F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
                  >
                    {editBusy ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
