import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Undo2,
} from 'lucide-react';
import type { AuthUser } from '../types/marketplace';
import { fetchAdminUsers, markUserReminderSent } from '../utils/api';
import { formatDateFr } from '../utils/format';
import {
  buildUserReminderWhatsappUrl,
  formatPhoneDisplay,
  formatReminderMessage,
  normalizeIvoryCoastPhone,
} from '../utils/whatsapp';

type TemplateMode = 'buyer' | 'seller' | 'promo';
type RecipientFilter = 'due' | 'all' | 'buyer' | 'seller';

interface ReminderTemplates {
  buyer: string;
  seller: string;
  promo: string;
}

const TEMPLATES_STORAGE_KEY = 'agrid-wa-reminder-templates-v1';

const DEFAULT_TEMPLATES: ReminderTemplates = {
  buyer:
    'Bonjour {nom}, c’est l’équipe AGRI-D MARKET ! Nos produits vivriers de première nécessité (riz, plantain, igname, tomate, huile…) sont disponibles aujourd’hui. Consultez le catalogue et négociez directement votre meilleur tarif livré : {site}',
  seller:
    'Bonjour {nom}, ici l’équipe AGRI-D MARKET. Vous avez de nouveaux lots vivriers disponibles ? Publiez-les sur votre espace vendeur et nous nous occupons de la négociation avec nos acheteurs qualifiés : {site}',
  promo:
    'Bonjour {nom} ! Nouvel arrivage sur AGRI-D MARKET aujourd’hui. Commandez en détail ou en gros avec livraison rapide en Côte d’Ivoire : {site}',
};

function loadTemplates(): ReminderTemplates {
  if (typeof window === 'undefined') return { ...DEFAULT_TEMPLATES };
  try {
    const raw = window.localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TEMPLATES };
    const parsed = JSON.parse(raw) as Partial<ReminderTemplates>;
    return {
      buyer: typeof parsed.buyer === 'string' && parsed.buyer.trim() ? parsed.buyer : DEFAULT_TEMPLATES.buyer,
      seller: typeof parsed.seller === 'string' && parsed.seller.trim() ? parsed.seller : DEFAULT_TEMPLATES.seller,
      promo: typeof parsed.promo === 'string' && parsed.promo.trim() ? parsed.promo : DEFAULT_TEMPLATES.promo,
    };
  } catch {
    return { ...DEFAULT_TEMPLATES };
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function getDaysSince(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return (Date.now() - ms) / (1000 * 60 * 60 * 24);
}

function isSameCalendarDay(iso?: string): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function formatLastReminderLabel(iso?: string): string {
  if (!iso) return 'Jamais relancé';
  if (isSameCalendarDay(iso)) return 'Relancé aujourd’hui';
  const days = getDaysSince(iso);
  if (days === null) return `Le ${formatDateFr(iso)}`;
  const rounded = Math.floor(days);
  if (rounded <= 1) return 'Relancé hier';
  if (rounded < 30) return `Il y a ${rounded} jours`;
  return `Le ${formatDateFr(iso)}`;
}

interface WhatsAppRemindersPanelProps {
  onToast: (message: string) => void;
}

export function WhatsAppRemindersPanel({ onToast }: WhatsAppRemindersPanelProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [templates, setTemplates] = useState<ReminderTemplates>(loadTemplates);
  const [templateMode, setTemplateMode] = useState<TemplateMode>('buyer');
  const [filter, setFilter] = useState<RecipientFilter>('due');
  const [intervalDays, setIntervalDays] = useState<number>(1);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<'msg' | 'nums' | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
    } catch {
      // Ignore quota errors
    }
  }, [templates]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminUsers();
      setUsers(res.users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de charger la liste des utilisateurs.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const activeUsersWithPhone = useMemo(
    () =>
      users.filter(
        (u) => u.isActive !== false && Boolean(normalizeIvoryCoastPhone(u.phone))
      ),
    [users]
  );

  const missingPhoneCount = useMemo(
    () =>
      users.filter(
        (u) => u.isActive !== false && !normalizeIvoryCoastPhone(u.phone)
      ).length,
    [users]
  );

  const isDue = useCallback(
    (user: AuthUser): boolean => {
      if (!user.lastReminderSentAt) return true;
      if (intervalDays === 1) {
        return !isSameCalendarDay(user.lastReminderSentAt);
      }
      const days = getDaysSince(user.lastReminderSentAt);
      return days === null || days >= intervalDays;
    },
    [intervalDays]
  );

  const stats = useMemo(() => {
    const total = activeUsersWithPhone.length;
    const dueCount = activeUsersWithPhone.filter(isDue).length;
    const todayCount = activeUsersWithPhone.filter((u) =>
      isSameCalendarDay(u.lastReminderSentAt)
    ).length;
    const buyersCount = activeUsersWithPhone.filter((u) => u.role === 'buyer').length;
    const sellersCount = activeUsersWithPhone.filter((u) => u.role === 'seller').length;
    const progressPct = total > 0 ? Math.min(100, Math.round((todayCount / total) * 100)) : 0;
    return { total, dueCount, todayCount, buyersCount, sellersCount, progressPct };
  }, [activeUsersWithPhone, isDue]);

  const filteredRecipients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeUsersWithPhone
      .filter((u) => {
        if (filter === 'due' && !isDue(u)) return false;
        if (filter === 'buyer' && u.role !== 'buyer') return false;
        if (filter === 'seller' && u.role !== 'seller') return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aDue = isDue(a) ? 0 : 1;
        const bDue = isDue(b) ? 0 : 1;
        if (aDue !== bDue) return aDue - bDue;
        return (a.lastReminderSentAt ?? '').localeCompare(b.lastReminderSentAt ?? '');
      });
  }, [activeUsersWithPhone, filter, isDue, search]);

  const activeTemplate = templates[templateMode];

  const getMessageForUser = useCallback(
    (user: AuthUser): string => {
      if (templateMode === 'promo') {
        return formatReminderMessage(templates.promo, user);
      }
      const chosen = user.role === 'seller' ? templates.seller : templates.buyer;
      return formatReminderMessage(chosen, user);
    },
    [templateMode, templates]
  );

  const previewText = useMemo(() => {
    const sample =
      templateMode === 'seller'
        ? { name: 'Kouassi Yao', role: 'seller' }
        : { name: 'Aïcha Koné', role: 'buyer' };
    return formatReminderMessage(activeTemplate, sample);
  }, [activeTemplate, templateMode]);

  const handleMarkSent = async (user: AuthUser, markAsSent: boolean) => {
    setBusyUserId(user.id);
    const nextIso = markAsSent ? new Date().toISOString() : null;
    try {
      const res = await markUserReminderSent(user.id, nextIso);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id ? { ...u, lastReminderSentAt: res.lastReminderSentAt } : u
        )
      );
      if (!markAsSent) {
        onToast(`Relance réinitialisée pour ${user.name}.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Mise à jour impossible.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCopyMessage = async () => {
    const ok = await copyText(previewText);
    if (ok) {
      setCopiedId('msg');
      onToast('Message copié dans le presse-papiers.');
      window.setTimeout(() => setCopiedId((c) => (c === 'msg' ? null : c)), 2000);
    } else {
      onToast('Impossible de copier automatiquement.');
    }
  };

  const handleCopyNumbers = async () => {
    const numbers = Array.from(
      new Set(
        filteredRecipients
          .map((u) => normalizeIvoryCoastPhone(u.phone))
          .filter(Boolean)
          .map((d) => `+${d}`)
      )
    );
    if (numbers.length === 0) {
      onToast('Aucun numéro WhatsApp dans cette sélection.');
      return;
    }
    const ok = await copyText(numbers.join('\n'));
    if (ok) {
      setCopiedId('nums');
      onToast(`${numbers.length} numéro(s) WhatsApp copié(s) pour votre liste de diffusion.`);
      window.setTimeout(() => setCopiedId((c) => (c === 'nums' ? null : c)), 2000);
    } else {
      onToast('Impossible de copier automatiquement.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro & Free Broadcast Tip */}
      <div className="rounded-lg border border-[#C8D8D0] bg-[#EBF1EE] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
            <div className="text-xs leading-relaxed">
              <p className="text-sm font-semibold text-[#141916]">
                Relances WhatsApp 100 % gratuites
              </p>
              <p className="mt-0.5 text-[#525C55]">
                Aucun abonnement SMS nécessaire : envoyez des rappels personnalisés en un clic depuis votre WhatsApp ou copiez vos numéros filtrés dans une <strong>liste de diffusion WhatsApp Business</strong> (gratuit jusqu’à 256 contacts). Chaque clic enregistre automatiquement la date de relance pour toute l’équipe.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadUsers();
            }}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md border border-[#1F4A3A]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#F8F9F8] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E2E5E2] rounded-lg border border-[#E2E5E2] bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">Contacts WhatsApp</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {stats.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">
            {stats.buyersCount} acheteurs · {stats.sellersCount} vendeurs
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">À relancer</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#1F4A3A]">
            {stats.dueCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">
            Cadence : {intervalDays === 1 ? 'quotidienne' : `${intervalDays} jours`}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">Relancés aujourd’hui</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {stats.todayCount}/{stats.total}
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFF2F0]">
            <div
              className="h-full bg-[#1F4A3A] transition-all duration-300"
              style={{ width: `${stats.progressPct}%` }}
            />
          </div>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">Sans téléphone</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {missingPhoneCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">À relancer par e-mail</p>
        </div>
      </div>

      {/* Message Template Composer */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 border-b border-[#E2E5E2] pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Messages prêts à envoyer
            </h2>
            <p className="mt-0.5 text-xs text-[#525C55]">
              Personnalisation automatique avec <code className="rounded bg-[#EFF2F0] px-1">{'{nom}'}</code> et <code className="rounded bg-[#EFF2F0] px-1">{'{site}'}</code>. En mode Acheteurs / Vendeurs, le bon texte s’adapte tout seul au rôle du destinataire.
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-md bg-[#EFF2F0] p-1 shrink-0">
            {(
              [
                { id: 'buyer', label: 'Acheteurs' },
                { id: 'seller', label: 'Vendeurs' },
                { id: 'promo', label: 'Offre / Libre' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTemplateMode(opt.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  templateMode === opt.id
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525C55] hover:text-[#141916]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-2">
            <label className="block text-xs font-medium text-[#141916]">
              Texte du modèle « {templateMode === 'buyer' ? 'Acheteurs' : templateMode === 'seller' ? 'Vendeurs' : 'Offre / Libre'} »
            </label>
            <textarea
              rows={4}
              value={activeTemplate}
              onChange={(e) =>
                setTemplates((prev) => ({ ...prev, [templateMode]: e.target.value }))
              }
              className="w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm leading-relaxed text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E7871]">
              <button
                type="button"
                onClick={() =>
                  setTemplates((prev) => ({
                    ...prev,
                    [templateMode]: DEFAULT_TEMPLATES[templateMode],
                  }))
                }
                className="inline-flex items-center gap-1 hover:text-[#141916] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Rétablir le texte par défaut</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleCopyMessage();
                }}
                className="inline-flex items-center gap-1 font-medium text-[#1F4A3A] hover:underline cursor-pointer"
              >
                {copiedId === 'msg' ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copié</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copier le message</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6E7871]">
              Aperçu du message
            </p>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#141916]">
              {previewText}
            </p>
          </div>
        </div>
      </div>

      {/* Recipients List */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E2E5E2] px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Liste des contacts à relancer ({filteredRecipients.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#525C55]">
              Cliquez sur « Envoyer sur WhatsApp » pour ouvrir la discussion pré-remplie et cocher automatiquement le suivi.
            </p>
          </div>
          <button
            type="button"
            disabled={filteredRecipients.length === 0}
            onClick={() => {
              void handleCopyNumbers();
            }}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {copiedId === 'nums' ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Copier les numéros ({filteredRecipients.length})</span>
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-[#EFF2F0] px-6 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 rounded-md bg-[#EFF2F0] p-1">
              {(
                [
                  { id: 'due', label: `À relancer (${stats.dueCount})` },
                  { id: 'all', label: `Tous (${stats.total})` },
                  { id: 'buyer', label: `Acheteurs (${stats.buyersCount})` },
                  { id: 'seller', label: `Vendeurs (${stats.sellersCount})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    filter === opt.id
                      ? 'bg-white text-[#141916] shadow-xs'
                      : 'text-[#525C55] hover:text-[#141916]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              value={intervalDays}
              onChange={(e) => setIntervalDays(Number(e.target.value) || 1)}
              aria-label="Fréquence de relance"
              className="min-h-[34px] rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs font-medium text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
            >
              <option value={1}>Rythme : chaque jour</option>
              <option value={3}>Rythme : tous les 3 jours</option>
              <option value={7}>Rythme : chaque semaine</option>
              <option value={14}>Rythme : tous les 14 jours</option>
              <option value={30}>Rythme : chaque mois</option>
            </select>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7871]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher nom, numéro..."
              className="min-h-[34px] w-full rounded-md border border-[#E2E5E2] bg-white pl-8 pr-3 py-1 text-xs lg:w-56 focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
        </div>

        {/* Rows */}
        {loading ? (
          <div className="px-6 py-10 text-center text-xs text-[#6E7871]">
            Chargement des contacts...
          </div>
        ) : error ? (
          <div className="m-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {error}
          </div>
        ) : filteredRecipients.length === 0 ? (
          <div className="px-6 py-12 text-center">
            {filter === 'due' && stats.total > 0 ? (
              <div className="mx-auto max-w-sm space-y-1.5">
                <CheckCircle2 className="mx-auto h-6 w-6 text-[#1F4A3A]" aria-hidden="true" />
                <p className="text-sm font-medium text-[#141916]">
                  Tous vos contacts ont déjà été relancés !
                </p>
                <p className="text-xs text-[#6E7871]">
                  Passez sur « Tous » pour revoir la liste complète ou ajustez la fréquence ci-dessus.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#6E7871]">
                Aucun contact actif avec un numéro WhatsApp valide pour cette sélection.
              </p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#EFF2F0]">
            {filteredRecipients.map((user) => {
              const remindedToday = isSameCalendarDay(user.lastReminderSentAt);
              const message = getMessageForUser(user);
              const waUrl = buildUserReminderWhatsappUrl(user.phone, message);
              const busy = busyUserId === user.id;

              return (
                <div
                  key={user.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-[#141916]">{user.name}</p>
                      <span className="inline-flex rounded border border-[#E2E5E2] bg-[#F8F9F8] px-2 py-0.5 text-[10px] font-medium text-[#525C55]">
                        {user.role === 'seller' ? 'Vendeur' : 'Acheteur'}
                      </span>
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-medium ${
                          remindedToday
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {formatLastReminderLabel(user.lastReminderSentAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs tabular-nums text-[#525C55]">
                      {formatPhoneDisplay(user.phone)}
                      {user.email ? ` · ${user.email}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (!remindedToday) {
                            void handleMarkSent(user, true);
                          }
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Envoyer sur WhatsApp</span>
                      </a>
                    ) : null}

                    {remindedToday ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void handleMarkSent(user, false);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1.5 text-xs text-[#525C55] hover:bg-[#EFF2F0] disabled:opacity-60 cursor-pointer"
                        title="Retirer le marquage du jour"
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Annuler</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void handleMarkSent(user, true);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] disabled:opacity-60 cursor-pointer"
                        title="Marquer comme déjà relancé aujourd’hui"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Marquer fait</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
