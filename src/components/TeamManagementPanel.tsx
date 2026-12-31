import { useMemo, useState, type FormEvent } from 'react';
import {
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_COLLABORATOR_PERMISSIONS,
  OWNER_PERMISSIONS,
  TEAM_PERMISSION_META,
  TEAM_POLE_PRESETS,
  matchPolePreset,
  type AdminStats,
  type AuthUser,
  type BuyerType,
  type SupplierZone,
  type TeamGroup,
  type TeamPermissionKey,
  type TeamPermissions,
} from '../types/marketplace';
import {
  changeCurrentUserPassword,
  isOwnerUser,
  normalizePermissions,
  requestPasswordReset,
} from '../utils/api';

interface TeamManagementPanelProps {
  currentUser: AuthUser;
  teams: TeamGroup[];
  teamMembers: AuthUser[];
  suppliers?: SupplierZone[];
  stats: AdminStats | null;
  onCreateTeam: (payload: { name: string; description?: string }) => Promise<void>;
  onUpdateTeam: (id: string, payload: { name: string; description?: string }) => Promise<void>;
  onDeleteTeam: (id: string) => Promise<void>;
  onCreateTeamMember: (payload: {
    name: string;
    email: string;
    phone: string;
    teamId?: string;
    position?: string;
    permissions?: TeamPermissions;
    password: string;
  }) => Promise<void>;
  onUpdateTeamMember: (
    id: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      role?: 'buyer' | 'seller' | 'admin';
      buyerType?: BuyerType;
      zoneId?: string;
      teamId?: string;
      position?: string;
      permissions?: TeamPermissions;
      isActive?: boolean;
      emailVerified?: boolean;
      emailOptIn?: boolean;
    }
  ) => Promise<void>;
  onDeleteTeamMember: (id: string) => Promise<void>;
  onToast?: (message: string) => void;
}

export function TeamManagementPanel({
  currentUser,
  teams,
  teamMembers,
  suppliers = [],
  stats,
  onCreateTeam,
  onUpdateTeam,
  onDeleteTeam,
  onCreateTeamMember,
  onUpdateTeamMember,
  onDeleteTeamMember,
  onToast,
}: TeamManagementPanelProps) {
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<'all' | 'unassigned' | string>('all');

  // Create team group form
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDesc, setNewTeamDesc] = useState('');
  const [teamGroupBusy, setTeamGroupBusy] = useState(false);
  const [teamGroupError, setTeamGroupError] = useState('');

  // Edit team modal
  const [editingTeam, setEditingTeam] = useState<TeamGroup | null>(null);
  const [editTeamName, setEditTeamName] = useState('');
  const [editTeamDesc, setEditTeamDesc] = useState('');
  const [editTeamBusy, setEditTeamBusy] = useState(false);
  const [editTeamError, setEditTeamError] = useState('');

  // Create member form
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberTeamId, setNewMemberTeamId] = useState('');
  const [newMemberPosition, setNewMemberPosition] = useState('');
  const [newMemberPermissions, setNewMemberPermissions] = useState<TeamPermissions>({
    ...DEFAULT_COLLABORATOR_PERMISSIONS,
  });
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState('');

  // Edit member modal
  const [editingMember, setEditingMember] = useState<AuthUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTeamId, setEditTeamId] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editPermissions, setEditPermissions] = useState<TeamPermissions>({
    ...DEFAULT_COLLABORATOR_PERMISSIONS,
  });
  const [editRole, setEditRole] = useState<'buyer' | 'seller' | 'admin'>('admin');
  const [editBuyerType, setEditBuyerType] = useState<BuyerType>('particulier');
  const [editZoneId, setEditZoneId] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editVerified, setEditVerified] = useState(false);
  const [editOptIn, setEditOptIn] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);
  const [confirmDeleteMemberInModal, setConfirmDeleteMemberInModal] = useState(false);
  const [deletingMemberId, setDeletingMemberId] = useState<string | null>(null);

  const teamMap = useMemo(() => {
    const map = new Map<string, TeamGroup>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  const activeCount = useMemo(
    () => teamMembers.filter((m) => m.isActive !== false).length,
    [teamMembers]
  );

  const filteredMembers = useMemo(() => {
    if (selectedTeamFilter === 'all') return teamMembers;
    if (selectedTeamFilter === 'unassigned') {
      return teamMembers.filter((m) => !m.teamId || !teamMap.has(m.teamId));
    }
    return teamMembers.filter((m) => m.teamId === selectedTeamFilter);
  }, [teamMembers, selectedTeamFilter, teamMap]);

  const handleAddTeamGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    setTeamGroupError('');
    setTeamGroupBusy(true);
    try {
      await onCreateTeam({
        name: newTeamName.trim(),
        description: newTeamDesc.trim() || undefined,
      });
      setNewTeamName('');
      setNewTeamDesc('');
    } catch (err) {
      setTeamGroupError(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setTeamGroupBusy(false);
    }
  };

  const openEditTeamModal = (team: TeamGroup) => {
    setEditingTeam(team);
    setEditTeamName(team.name);
    setEditTeamDesc(team.description ?? '');
    setEditTeamError('');
  };

  const handleSaveTeamEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTeam || !editTeamName.trim()) return;
    setEditTeamError('');
    setEditTeamBusy(true);
    try {
      await onUpdateTeam(editingTeam.id, {
        name: editTeamName.trim(),
        description: editTeamDesc.trim() || undefined,
      });
      setEditingTeam(null);
    } catch (err) {
      setEditTeamError(err instanceof Error ? err.message : 'Modification impossible.');
    } finally {
      setEditTeamBusy(false);
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    setMemberError('');
    setMemberBusy(true);
    try {
      await onCreateTeamMember({
        name: newMemberName.trim(),
        email: newMemberEmail.trim(),
        phone: newMemberPhone.trim(),
        teamId: newMemberTeamId || undefined,
        position: newMemberPosition.trim() || undefined,
        permissions: newMemberPermissions,
        password: newMemberPassword || 'google-auth',
      });
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberPhone('');
      setNewMemberPosition('');
      const currentPreset = matchPolePreset(teamMap.get(newMemberTeamId));
      setNewMemberPermissions(
        currentPreset
          ? { ...currentPreset.permissions }
          : { ...DEFAULT_COLLABORATOR_PERMISSIONS }
      );
      setNewMemberPassword('');
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setMemberBusy(false);
    }
  };

  const openEditModal = (member: AuthUser) => {
    setEditingMember(member);
    setEditName(member.name);
    setEditEmail(member.email);
    setEditPhone(member.phone);
    setEditRole(member.role);
    setEditBuyerType(member.buyerType ?? 'particulier');
    setEditZoneId(member.zoneId ?? suppliers[0]?.id ?? '');
    setEditTeamId(member.teamId ?? '');
    setEditPosition(member.position ?? '');
    setEditPermissions(
      isOwnerUser(member)
        ? { ...OWNER_PERMISSIONS }
        : normalizePermissions(member.permissions)
    );
    setEditActive(member.isActive !== false);
    setEditVerified(Boolean(member.emailVerified));
    setEditOptIn(member.emailOptIn !== false);
    setEditNewPassword('');
    setPasswordNotice('');
    setPasswordError('');
    setEditError('');
    setConfirmDeleteMemberInModal(false);
  };

  const handleConfirmDeleteMember = async (memberId: string) => {
    setDeletingMemberId(memberId);
    try {
      await onDeleteTeamMember(memberId);
      setConfirmDeleteMemberId(null);
      setConfirmDeleteMemberInModal(false);
      if (editingMember?.id === memberId) {
        setEditingMember(null);
      }
    } finally {
      setDeletingMemberId(null);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setEditError('');
    setEditBusy(true);
    const editingIsOwner = isOwnerUser(editingMember);
    const editingIsInvite = editingMember.id.startsWith('invite_');
    const editingIsSelf = editingMember.id === currentUser.id;
    try {
      await onUpdateTeamMember(editingMember.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        ...(editingIsOwner || editingIsInvite
          ? {
              teamId: editTeamId,
              position: editPosition.trim(),
              ...(editingIsInvite ? { permissions: editPermissions, isActive: editActive } : { emailOptIn: editOptIn }),
            }
          : {
              role: editRole,
              ...(editRole === 'buyer'
                ? { buyerType: editBuyerType }
                : editRole === 'seller'
                ? { zoneId: editZoneId }
                : {
                    teamId: editTeamId,
                    position: editPosition.trim(),
                    permissions: editPermissions,
                  }),
              ...(!editingIsSelf ? { isActive: editActive } : {}),
              emailVerified: editVerified,
              emailOptIn: editOptIn,
            }),
      });
      setEditingMember(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Modification impossible.');
    } finally {
      setEditBusy(false);
    }
  };

  const handlePasswordAction = async () => {
    if (!editingMember) return;
    setPasswordError('');
    setPasswordNotice('');
    setPasswordBusy(true);
    try {
      if (editingMember.id === currentUser.id) {
        await changeCurrentUserPassword(editNewPassword);
        setEditNewPassword('');
        setPasswordNotice('Votre mot de passe a été modifié avec succès.');
        onToast?.('Votre mot de passe a été mis à jour.');
      } else {
        const targetEmail = (editEmail || editingMember.email).trim();
        await requestPasswordReset(targetEmail);
        setPasswordNotice(`Lien de réinitialisation envoyé à ${targetEmail} (si le compte existe).`);
        onToast?.(`Lien de réinitialisation envoyé à ${targetEmail}.`);
      }
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E2E5E2] rounded-lg border border-[#E2E5E2] bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E7871]">Équipes / Pôles</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {teams.length}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E7871]">Membres actifs</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#1F4A3A]">
            {activeCount} / {teamMembers.length}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E7871]">Comptes Acheteurs</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {stats?.buyerCount ?? 0}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E7871]">Comptes Vendeurs</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {stats?.sellerCount ?? 0}
          </p>
        </div>
      </div>

      {/* Section 1: Create & Manage Teams / Poles */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
        <h2 className="text-base font-semibold text-[#141916]">
          Nos équipes et pôles ({teams.length})
        </h2>
        <p className="mt-1 text-xs text-[#525C55]">
          Créez de nouvelles équipes au fur et à mesure (ex. Cellule Grossistes, Zone Bouaké, Livraison Nuit) pour organiser vos collaborateurs.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {teams.map((team) => {
            const count = teamMembers.filter((m) => m.teamId === team.id).length;
            const isSelected = selectedTeamFilter === team.id;
            const preset = matchPolePreset(team);
            const activeLabels = preset
              ? TEAM_PERMISSION_META.filter((p) => preset.permissions[p.key]).map((p) => p.label)
              : [];
            return (
              <div
                key={team.id}
                className={`flex items-start justify-between gap-3 rounded-md border p-3.5 transition-colors ${
                  isSelected
                    ? 'border-[#1F4A3A] bg-[#EBF1EE]/60'
                    : 'border-[#E2E5E2] bg-[#F8F9F8]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTeamFilter(isSelected ? 'all' : team.id)
                  }
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="text-sm font-medium text-[#141916]">
                    {team.name}{' '}
                    <span className="font-mono text-xs font-normal text-[#6E7871]">
                      ({count})
                    </span>
                  </p>
                  {team.description ? (
                    <p className="mt-0.5 text-xs text-[#525C55] leading-relaxed">
                      {team.description}
                    </p>
                  ) : null}
                  {preset ? (
                    <p className="mt-1.5 text-[11px] text-[#1F4A3A] leading-relaxed">
                      <span className="font-medium">Profil par défaut :</span>{' '}
                      {preset.id === 'team-direction'
                        ? 'Accès complet (actions sensibles réservées aux Propriétaires)'
                        : activeLabels.join(' · ')}
                    </p>
                  ) : null}
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditTeamModal(team)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525C55] hover:bg-white hover:text-[#141916] cursor-pointer"
                    aria-label={`Modifier l’équipe ${team.name}`}
                    title="Modifier le nom ou la mission"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteTeam(team.id);
                      if (selectedTeamFilter === team.id) {
                        setSelectedTeamFilter('all');
                      }
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6E7871] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    aria-label={`Supprimer l’équipe ${team.name}`}
                    title="Supprimer cette équipe (les membres restent actifs)"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddTeamGroup}
          className="mt-5 grid gap-3 border-t border-[#EFF2F0] pt-5 sm:grid-cols-12"
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-[#141916]">
              Nouvelle équipe *
            </label>
            <input
              type="text"
              required
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="Ex. Cellule Grossistes"
              className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-sm focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-[#141916]">
              Mission (optionnel)
            </label>
            <input
              type="text"
              value={newTeamDesc}
              onChange={(e) => setNewTeamDesc(e.target.value)}
              placeholder="Ex. Suivi des commandes supérieures à 20 sacs"
              className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-sm focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={teamGroupBusy}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{teamGroupBusy ? 'Ajout...' : 'Ajouter l’équipe'}</span>
            </button>
          </div>
          {teamGroupError ? (
            <p
              role="alert"
              className="sm:col-span-12 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {teamGroupError}
            </p>
          ) : null}
        </form>
      </div>

      {/* Section 2: Members List + Filter + Edit/Suspend/Delete */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Membres des équipes ({filteredMembers.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#525C55]">
              Chaque membre possède son propre identifiant et mot de passe individuel. La suppression d’un compte révoque immédiatement son accès (le dernier administrateur actif reste protégé).
            </p>
          </div>
          <select
            value={selectedTeamFilter}
            onChange={(e) => setSelectedTeamFilter(e.target.value)}
            aria-label="Filtrer les membres par équipe"
            className="min-h-[36px] rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs font-medium text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
          >
            <option value="all">Toutes les équipes ({teamMembers.length})</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({teamMembers.filter((m) => m.teamId === t.id).length})
              </option>
            ))}
            <option value="unassigned">Non rattachés</option>
          </select>
        </div>

        <div className="mt-4 divide-y divide-[#EFF2F0]">
          {filteredMembers.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6E7871]">
              Aucun collaborateur dans cette équipe pour le moment. Utilisez le formulaire ci-dessous pour en ajouter un.
            </p>
          ) : (
            filteredMembers.map((member) => {
              const assignedTeam = member.teamId ? teamMap.get(member.teamId) : undefined;
              const isActive = member.isActive !== false;
              const isSelf = member.id === currentUser.id;
              const memberIsOwner = isOwnerUser(member);
              const isPendingInvite = member.id.startsWith('invite_');
              const memberPerms = normalizePermissions(member.permissions);
              const activePermLabels = TEAM_PERMISSION_META.filter((p) => memberPerms[p.key]).map(
                (p) => p.label
              );
              return (
                <div
                  key={member.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-[#141916]">
                        {member.name}
                      </p>
                      {isSelf ? (
                        <span className="inline-flex rounded border border-[#C8D8D0] bg-[#EBF1EE] px-2 py-0.5 text-[10px] font-medium text-[#1F4A3A]">
                          Vous
                        </span>
                      ) : null}
                      {memberIsOwner ? (
                        <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                          Propriétaire · Accès complet
                        </span>
                      ) : null}
                      {isPendingInvite ? (
                        <span className="inline-flex rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-900">
                          En attente de 1re connexion
                        </span>
                      ) : null}
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-medium ${
                          isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isActive ? 'Actif' : 'Désactivé'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#525C55]">
                      {assignedTeam ? assignedTeam.name : 'Non rattaché'}
                      {member.position ? ` · ${member.position}` : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6E7871]">
                      {member.email}
                      {member.phone ? ` · ${member.phone}` : ''}
                    </p>
                    {!memberIsOwner ? (
                      <p className="mt-1 text-[11px] text-[#525C55]">
                        <span className="font-medium text-[#141916]">Accès :</span>{' '}
                        {activePermLabels.length > 0
                          ? activePermLabels.join(' · ')
                          : 'Aucun module autorisé'}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(member)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Modifier</span>
                    </button>
                    {!isSelf && !memberIsOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            void onUpdateTeamMember(member.id, { isActive: !isActive });
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isActive ? 'Suspendre' : 'Réactiver'}</span>
                        </button>
                        {confirmDeleteMemberId === member.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingMemberId === member.id}
                              onClick={() => {
                                void handleConfirmDeleteMember(member.id);
                              }}
                              className="min-h-[34px] rounded-md bg-red-700 px-3 py-1 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                            >
                              {deletingMemberId === member.id ? 'Suppression...' : 'Confirmer'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingMemberId === member.id}
                              onClick={() => setConfirmDeleteMemberId(null)}
                              className="min-h-[34px] rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMemberId(member.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            aria-label={`Supprimer le compte de ${member.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Supprimer</span>
                          </button>
                        )}
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Section 3: Add New Collaborator Form */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
        <h2 className="text-base font-semibold text-[#141916]">
          Autoriser un nouveau collaborateur
        </h2>
        <p className="mt-1 text-xs text-[#525C55]">
          Saisissez l’adresse e-mail Google du collaborateur. Dès qu’il cliquera sur « Accéder au Desk Équipe avec Google », son compte sera automatiquement activé dans l’équipe choisie.
        </p>
        <form onSubmit={handleAddMember} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Nom complet *
            </label>
            <input
              type="text"
              required
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder="Ex. Responsable Logistique"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Téléphone WhatsApp
            </label>
            <input
              type="tel"
              value={newMemberPhone}
              onChange={(e) => setNewMemberPhone(e.target.value)}
              placeholder="Ex. 225 05 84 65 29 68"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Équipe / pôle
            </label>
            <select
              value={newMemberTeamId}
              onChange={(e) => {
                const nextTeamId = e.target.value;
                setNewMemberTeamId(nextTeamId);
                const preset = matchPolePreset(teamMap.get(nextTeamId));
                if (preset) {
                  setNewMemberPermissions({ ...preset.permissions });
                }
              }}
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
            >
              <option value="">Non rattaché</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Poste / fonction
            </label>
            <input
              type="text"
              value={newMemberPosition}
              onChange={(e) => setNewMemberPosition(e.target.value)}
              placeholder="Ex. Agent négociation WhatsApp"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#141916]">
              Adresse e-mail Google autorisée *
            </label>
            <input
              type="email"
              required
              value={newMemberEmail}
              onChange={(e) => setNewMemberEmail(e.target.value)}
              placeholder="collaborateur@gmail.com"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-[#141916]">
                  Droits d’accès autorisés pour ce collaborateur
                </p>
                <p className="mt-0.5 text-[11px] text-[#525C55]">
                  La gestion des équipes, les contacts WhatsApp, les zones fournisseurs, la suppression de comptes et l’export restent réservés aux Propriétaires.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                {TEAM_POLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setNewMemberPermissions({ ...preset.permissions })}
                    title={preset.summary}
                    className="rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141916] hover:border-[#1F4A3A]/50 hover:bg-[#EFF2F0] cursor-pointer"
                  >
                    {preset.shortLabel}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {TEAM_PERMISSION_META.map((perm) => (
                <label
                  key={perm.key}
                  className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#E2E5E2] bg-white p-2.5 text-xs hover:border-[#1F4A3A]/50"
                >
                  <input
                    type="checkbox"
                    checked={newMemberPermissions[perm.key]}
                    onChange={(e) =>
                      setNewMemberPermissions((prev) => ({
                        ...prev,
                        [perm.key as TeamPermissionKey]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#B9C0BC] text-[#1F4A3A] focus:ring-[#1F4A3A]"
                  />
                  <span>
                    <span className="block font-medium text-[#141916]">{perm.label}</span>
                    <span className="mt-0.5 block text-[11px] text-[#6E7871]">
                      {perm.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          {memberError ? (
            <p
              role="alert"
              className="sm:col-span-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {memberError}
            </p>
          ) : null}
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={memberBusy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{memberBusy ? 'Création...' : 'Créer le compte collaborateur'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Edit Collaborator Modal */}
      {editingMember ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Modifier le membre d'équipe"
          onClick={() => setEditingMember(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E5E2] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl text-[#141916]">
                  Modifier {editingMember.name}
                </h3>
                {editingMember.id.startsWith('invite_') ? (
                  <span className="inline-flex rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-900">
                    En attente de 1re connexion
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Nom complet *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                />
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    E-mail *
                  </label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#6E7871]">
                    {editingMember.id.startsWith('invite_')
                      ? 'Met à jour l’adresse e-mail autorisée pour la première connexion.'
                      : 'Met à jour l’e-mail de contact du profil (l’identifiant de connexion reste inchangé).'}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums focus:border-[#1F4A3A] focus:outline-none"
                  />
                </div>
              </div>

              {!isOwnerUser(editingMember) && !editingMember.id.startsWith('invite_') ? (
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Rôle du compte
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as 'buyer' | 'seller' | 'admin')}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  >
                    <option value="admin">Équipe Pro / Collaborateur</option>
                    <option value="buyer">Acheteur</option>
                    <option value="seller">Vendeur</option>
                  </select>
                </div>
              ) : null}

              {editRole === 'buyer' && !isOwnerUser(editingMember) && !editingMember.id.startsWith('invite_') ? (
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Profil acheteur
                  </label>
                  <select
                    value={editBuyerType}
                    onChange={(e) => setEditBuyerType(e.target.value as BuyerType)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  >
                    <option value="particulier">Particulier / Foyer</option>
                    <option value="commercant">Commerçant / Grossiste</option>
                    <option value="restaurant">Restaurant / Cantine</option>
                  </select>
                </div>
              ) : editRole === 'seller' && !isOwnerUser(editingMember) && !editingMember.id.startsWith('invite_') ? (
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Zone vendeur
                  </label>
                  <select
                    value={editZoneId}
                    onChange={(e) => setEditZoneId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  >
                    <option value="">Non rattaché</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.zoneLabel}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#141916]">
                      Équipe / pôle
                    </label>
                    <select
                      value={editTeamId}
                      onChange={(e) => setEditTeamId(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                    >
                      <option value="">Non rattaché</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141916]">
                      Poste / fonction
                    </label>
                    <input
                      type="text"
                      value={editPosition}
                      onChange={(e) => setEditPosition(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3 text-xs">
                {!isOwnerUser(editingMember) && editingMember.id !== currentUser.id ? (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editActive}
                      onChange={(e) => setEditActive(e.target.checked)}
                      className="h-3.5 w-3.5 rounded text-[#1F4A3A]"
                    />
                    <span>Compte actif (autorisé à se connecter)</span>
                  </label>
                ) : null}
                {!editingMember.id.startsWith('invite_') ? (
                  <>
                    {!isOwnerUser(editingMember) ? (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editVerified}
                          onChange={(e) => setEditVerified(e.target.checked)}
                          className="h-3.5 w-3.5 rounded text-[#1F4A3A]"
                        />
                        <span>Adresse e-mail vérifiée</span>
                      </label>
                    ) : null}
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editOptIn}
                        onChange={(e) => setEditOptIn(e.target.checked)}
                        className="h-3.5 w-3.5 rounded text-[#1F4A3A]"
                      />
                      <span>Abonné aux e-mails de rappel automatique</span>
                    </label>
                  </>
                ) : null}
              </div>

              {/* Password section */}
              <div className="rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3.5 space-y-2">
                {editingMember.id === currentUser.id ? (
                  <>
                    <label className="block text-xs font-medium text-[#141916]">
                      Changer mon mot de passe
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="password"
                        value={editNewPassword}
                        onChange={(e) => setEditNewPassword(e.target.value)}
                        placeholder="Min. 6 caractères"
                        className="min-h-[38px] flex-1 rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm focus:border-[#1F4A3A] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={passwordBusy || editNewPassword.length < 6}
                        onClick={() => {
                          void handlePasswordAction();
                        }}
                        className="min-h-[38px] shrink-0 rounded-md border border-[#1F4A3A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-60 cursor-pointer"
                      >
                        {passwordBusy ? 'Mise à jour...' : 'Mettre à jour'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#141916]">Mot de passe</p>
                      <p className="text-[11px] text-[#525C55]">
                        Envoie un lien sécurisé pour créer ou réinitialiser le mot de passe.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={passwordBusy || !editEmail.trim()}
                      onClick={() => {
                        void handlePasswordAction();
                      }}
                      className="min-h-[36px] shrink-0 rounded-md border border-[#1F4A3A] bg-white px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-60 cursor-pointer"
                    >
                      {passwordBusy ? 'Envoi...' : 'Envoyer un lien'}
                    </button>
                  </div>
                )}
                {passwordNotice ? (
                  <p className="text-[11px] font-medium text-[#1F4A3A]">{passwordNotice}</p>
                ) : null}
                {passwordError ? (
                  <p className="text-[11px] font-medium text-red-700">{passwordError}</p>
                ) : null}
              </div>

              {!isOwnerUser(editingMember) && (editRole === 'admin' || editingMember.id.startsWith('invite_')) ? (
                <div className="rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3.5">
                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-semibold text-[#141916]">
                      Droits d’accès autorisés
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {TEAM_POLE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setEditPermissions({ ...preset.permissions })}
                          title={preset.summary}
                          className="rounded border border-[#E2E5E2] bg-white px-2 py-0.5 text-[11px] font-medium text-[#141916] hover:border-[#1F4A3A]/50 hover:bg-[#EFF2F0] cursor-pointer"
                        >
                          {preset.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {TEAM_PERMISSION_META.map((perm) => (
                      <label
                        key={perm.key}
                        className="flex cursor-pointer items-start gap-2 rounded-md border border-[#E2E5E2] bg-white p-2 text-xs hover:border-[#1F4A3A]/50"
                      >
                        <input
                          type="checkbox"
                          checked={editPermissions[perm.key]}
                          onChange={(e) =>
                            setEditPermissions((prev) => ({
                              ...prev,
                              [perm.key as TeamPermissionKey]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-3.5 w-3.5 rounded border-[#B9C0BC] text-[#1F4A3A] focus:ring-[#1F4A3A]"
                        />
                        <span className="font-medium text-[#141916]">{perm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : isOwnerUser(editingMember) ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Compte Propriétaire : dispose toujours de l’accès complet et ne peut pas être restreint ni supprimé.
                </p>
              ) : null}

              {editError ? (
                <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {editError}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E5E2] pt-4">
                {editingMember.id !== currentUser.id && !isOwnerUser(editingMember) ? (
                  confirmDeleteMemberInModal ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingMemberId === editingMember.id}
                        onClick={() => {
                          void handleConfirmDeleteMember(editingMember.id);
                        }}
                        className="inline-flex min-h-[38px] items-center rounded-md bg-red-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingMemberId === editingMember.id ? 'Suppression...' : 'Confirmer la suppression'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingMemberId === editingMember.id}
                        onClick={() => setConfirmDeleteMemberInModal(false)}
                        className="inline-flex min-h-[38px] items-center rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                      >
                        Non
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMemberInModal(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Supprimer ce compte</span>
                    </button>
                  )
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingMember(null)}
                    className="inline-flex min-h-[38px] items-center rounded-md border border-[#E2E5E2] bg-white px-4 py-1.5 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={editBusy}
                    className="inline-flex min-h-[38px] items-center rounded-md bg-[#1F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
                  >
                    {editBusy ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
      {/* Edit Team Group Modal */}
      {editingTeam ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Modifier l'équipe"
          onClick={() => setEditingTeam(null)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E5E2] pb-3">
              <h3 className="font-display text-xl text-[#141916]">
                Modifier l’équipe
              </h3>
              <button
                type="button"
                onClick={() => setEditingTeam(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveTeamEdit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Nom de l’équipe *
                </label>
                <input
                  type="text"
                  required
                  value={editTeamName}
                  onChange={(e) => setEditTeamName(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Mission (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={editTeamDesc}
                  onChange={(e) => setEditTeamDesc(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                />
              </div>
              {editTeamError ? (
                <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {editTeamError}
                </p>
              ) : null}
              <div className="flex justify-end gap-2.5 border-t border-[#E2E5E2] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingTeam(null)}
                  className="min-h-[38px] rounded-md border border-[#E2E5E2] bg-white px-4 py-1.5 text-xs font-medium text-[#141916] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={editTeamBusy}
                  className="min-h-[38px] rounded-md bg-[#1F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
                >
                  {editTeamBusy ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
