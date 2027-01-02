import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, MessageCircle, RefreshCw, Send, Trash2 } from 'lucide-react';
import type {
  AuthUser,
  EmailAudience,
  EmailAutomationSettings,
  EmailLogEntry,
  EmailOverviewData,
} from '../types/marketplace';
import {
  clearAdminEmailLogs,
  fetchAdminEmails,
  runAdminAutoReminders,
  sendAdminEmailCampaign,
  sendAdminTestEmail,
  updateAdminEmailSettings,
} from '../utils/api';
import { formatDateFr } from '../utils/format';
import { WhatsAppRemindersPanel } from './WhatsAppRemindersPanel';

interface EmailAutomationPanelProps {
  currentUser: AuthUser;
  canReadUsers?: boolean;
  canAccessEmails?: boolean;
  onToast: (message: string) => void;
}

const LOG_TYPE_LABELS: Record<EmailLogEntry['type'], string> = {
  welcome_verification: 'Bienvenue / Vérif.',
  verification_resend: 'Renvoi vérif.',
  password_reset: 'Réinit. mot de passe',
  order_confirmation: 'Demande reçue',
  order_status: 'Suivi commande',
  product_status: 'Statut produit',
  auto_reminder: 'Rappel auto',
  campaign: 'Campagne',
};

export function EmailAutomationPanel({
  currentUser,
  canReadUsers = true,
  canAccessEmails = true,
  onToast,
}: EmailAutomationPanelProps) {
  const [channel, setChannel] = useState<'whatsapp' | 'email'>(
    canReadUsers ? 'whatsapp' : 'email'
  );
  const [data, setData] = useState<EmailOverviewData | null>(null);
  const [loading, setLoading] = useState(canAccessEmails);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Automation form draft
  const [automation, setAutomation] = useState<EmailAutomationSettings | null>(null);
  const [savingAuto, setSavingAuto] = useState(false);
  const [runningReminders, setRunningReminders] = useState(false);

  // Test email
  const [testEmail, setTestEmail] = useState(currentUser.email);
  const [sendingTest, setSendingTest] = useState(false);

  // Campaign composer
  const [audience, setAudience] = useState<EmailAudience>('all');
  const [subject, setSubject] = useState(
    'Restez connecté à vos vivriers négociés sur AGRI-D MARKET'
  );
  const [headline, setHeadline] = useState('');
  const [message, setMessage] = useState(
    'Notre équipe AGRI-D MARKET reste à votre service pour vos approvisionnements en produits vivriers de première nécessité.\n\nAcheteurs : composez votre panier et laissez notre équipe négocier les meilleurs tarifs sur WhatsApp.\nVendeurs : publiez vos nouveaux lots pour toucher des clients qualifiés sans effort.'
  );
  const [ctaLabel, setCtaLabel] = useState('Accéder à AGRI-D MARKET');
  const [sendingCampaign, setSendingCampaign] = useState(false);

  const loadEmails = useCallback(async () => {
    if (!canAccessEmails) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const overview = await fetchAdminEmails({ canReadUsers });
      setData(overview);
      setAutomation(overview.automation);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de charger la gestion e-mails.'
      );
    } finally {
      setLoading(false);
    }
  }, [canAccessEmails, canReadUsers]);

  useEffect(() => {
    void loadEmails();
  }, [loadEmails]);

  const handleSaveAutomation = async (e: FormEvent) => {
    e.preventDefault();
    if (!automation) return;
    setSavingAuto(true);
    try {
      const { automation: saved } = await updateAdminEmailSettings(automation);
      setAutomation(saved);
      setData((prev) => (prev ? { ...prev, automation: saved } : prev));
      onToast('Paramètres d’e-mails automatiques enregistrés.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSavingAuto(false);
    }
  };

  const handleRunReminders = async () => {
    setRunningReminders(true);
    try {
      const res = await runAdminAutoReminders();
      await loadEmails();
      if (res.eligible === 0) {
        onToast('Aucun utilisateur n’est actuellement éligible au rappel automatique.');
      } else if (res.sent > 0) {
        onToast(
          `Rappels envoyés : ${res.sent}/${res.eligible}${res.errors > 0 ? ` (${res.errors} erreur)` : ''}.`
        );
      } else if (res.simulated > 0) {
        onToast(
          `${res.simulated} rappel(s) préparé(s) dans le journal (ajoutez un service d’envoi dans les Secrets pour l’envoi réel).`
        );
      } else {
        onToast(`Aucun rappel envoyé (${res.errors} erreur).`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Exécution impossible.');
    } finally {
      setRunningReminders(false);
    }
  };

  const handleSendTest = async (e: FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    try {
      const { log } = await sendAdminTestEmail(testEmail.trim());
      await loadEmails();
      if (log.status === 'envoye') {
        onToast(`E-mail de test envoyé à ${log.recipientEmail}.`);
      } else if (log.status === 'simule') {
        onToast('Test enregistré en mode journal (configurez RESEND_API_KEY ou SMTP_*).');
      } else {
        onToast(`Échec du test : ${log.error || 'erreur d’envoi'}`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Test impossible.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSendingCampaign(true);
    try {
      const res = await sendAdminEmailCampaign({
        audience,
        subject: subject.trim(),
        headline: headline.trim() || undefined,
        message: message.trim(),
        ctaLabel: ctaLabel.trim() || undefined,
      });
      await loadEmails();
      if (res.sent > 0) {
        onToast(
          `Campagne envoyée : ${res.sent}/${res.targeted}${res.errors > 0 ? ` (${res.errors} erreur)` : ''}.`
        );
      } else if (res.simulated > 0) {
        onToast(
          `${res.simulated} e-mail(s) préparé(s) dans le journal (service d’envoi réel non encore configuré).`
        );
      } else {
        onToast(`Échec de l’envoi (${res.errors} erreur).`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Envoi de la campagne impossible.');
    } finally {
      setSendingCampaign(false);
    }
  };

  const effectiveChannel =
    channel === 'whatsapp' && canReadUsers
      ? 'whatsapp'
      : canAccessEmails
      ? 'email'
      : 'whatsapp';

  const channelSwitcher =
    canReadUsers && canAccessEmails ? (
      <div className="inline-flex rounded-md border border-[#E2E5E2] bg-white p-1">
        <button
          type="button"
          onClick={() => setChannel('whatsapp')}
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
            effectiveChannel === 'whatsapp'
              ? 'bg-[#1F4A3A] text-white'
              : 'text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916]'
          }`}
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Relances WhatsApp (gratuit)</span>
        </button>
        <button
          type="button"
          onClick={() => setChannel('email')}
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
            effectiveChannel === 'email'
              ? 'bg-[#1F4A3A] text-white'
              : 'text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916]'
          }`}
        >
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          <span>E-mails & Automatisations</span>
        </button>
      </div>
    ) : null;

  if (effectiveChannel === 'whatsapp' && canReadUsers) {
    return (
      <div className="space-y-6">
        {channelSwitcher}
        <WhatsAppRemindersPanel onToast={onToast} />
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        {channelSwitcher}
        <div className="rounded-lg border border-[#E2E5E2] bg-white p-8 text-center text-sm text-[#525C55]">
          Chargement de l’espace e-mails et relances...
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-6">
        {channelSwitcher}
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error}
        </div>
      </div>
    );
  }

  if (!data || !automation) return null;

  return (
    <div className="space-y-6">
      {channelSwitcher}
      {/* Provider Connection Status */}
      <div
        className={`rounded-lg border p-5 ${
          data.configured
            ? 'border-[#C8D8D0] bg-[#EBF1EE]'
            : 'border-amber-200 bg-amber-50'
        }`}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            {data.configured ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
            ) : (
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            )}
            <div className="text-xs leading-relaxed">
              <p className="text-sm font-semibold text-[#141916]">
                {data.configured
                  ? `Service d’envoi actif (${data.provider === 'resend' ? 'Resend' : 'SMTP'})`
                  : 'Mode journal — Envoi réel en attente de configuration'}
              </p>
              <p className="mt-0.5 text-[#525C55]">
                {data.configured
                  ? data.provider === 'resend' && data.fromAddress === 'onboarding@resend.dev'
                    ? `Expéditeur de test : ${data.fromAddress}. Les tests partent vers l’e-mail de votre compte Resend ; ajoutez EMAIL_FROM avec un domaine vérifié sur Resend pour écrire à tous vos clients.`
                    : `Expéditeur configuré : ${data.fromAddress}. Les e-mails de test, rappels et campagnes partent réellement.`
                  : 'Les e-mails sont déjà préparés et enregistrés ci-dessous. Pour qu’ils arrivent dans les boîtes de vos utilisateurs, ajoutez RESEND_API_KEY (recommandé) ou SMTP_HOST / SMTP_USER / SMTP_PASS dans les Secrets serveur, ainsi que EMAIL_FROM.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSendTest} className="flex flex-wrap gap-2 shrink-0">
            <input
              type="email"
              required
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="test@domaine.com"
              className="min-h-[38px] w-52 rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
            <button
              type="submit"
              disabled={sendingTest}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sendingTest ? 'Test...' : 'Tester'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E2E5E2] rounded-lg border border-[#E2E5E2] bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">E-mails vérifiés</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#1F4A3A]">
            {data.stats.verifiedCount}/{data.stats.totalRecipients}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">
            {data.stats.unverifiedCount} en attente
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">Abonnés aux rappels</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {data.stats.optedInCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">
            {data.stats.buyersOptInCount} acheteurs · {data.stats.sellersOptInCount} vendeurs
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">E-mails envoyés</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {data.stats.sentCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">Livrés via serveur</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E7871]">Préparés / Erreurs</p>
          <p className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#141916]">
            {data.stats.simulatedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#525C55]">
            {data.stats.errorCount} erreur(s)
          </p>
        </div>
      </div>

      {/* Automation Settings */}
      <form
        onSubmit={handleSaveAutomation}
        className="rounded-lg border border-[#E2E5E2] bg-white p-6 space-y-5"
      >
        <div className="flex flex-col gap-3 border-b border-[#E2E5E2] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Automatisations et rappels périodiques
            </h2>
            <p className="mt-0.5 text-xs text-[#525C55]">
              Gardez le lien avec vos acheteurs et vendeurs grâce à des messages utiles et personnalisés (avec lien de désabonnement inclus).
            </p>
          </div>
          <button
            type="button"
            disabled={runningReminders || !canReadUsers}
            onClick={() => {
              void handleRunReminders();
            }}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-60 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{runningReminders ? 'Exécution...' : 'Lancer les rappels'}</span>
          </button>
        </div>

        {!canReadUsers ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            L’envoi de rappels ou de campagnes aux clients nécessite également le droit « Utilisateurs » (ou le rôle Propriétaire).
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex items-start gap-2.5 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={automation.welcomeEnabled}
              onChange={(e) =>
                setAutomation({ ...automation, welcomeEnabled: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-[#CBD2CD] text-[#1F4A3A]"
            />
            <span>
              <strong className="block text-[#141916]">Bienvenue & vérification</strong>
              <span className="text-[#525C55]">
                Envoie le lien de confirmation à chaque création de compte.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={automation.transactionalEnabled}
              onChange={(e) =>
                setAutomation({ ...automation, transactionalEnabled: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-[#CBD2CD] text-[#1F4A3A]"
            />
            <span>
              <strong className="block text-[#141916]">Suivi des échanges</strong>
              <span className="text-[#525C55]">
                Alerte acheteurs et vendeurs lors des commandes et validations.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={automation.reminderEnabled}
              onChange={(e) =>
                setAutomation({ ...automation, reminderEnabled: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-[#CBD2CD] text-[#1F4A3A]"
            />
            <span>
              <strong className="block text-[#141916]">Rappels périodiques</strong>
              <span className="text-[#525C55]">
                Relance automatique des comptes abonnés selon la fréquence choisie.
              </span>
            </span>
          </label>
        </div>

        <div className="max-w-xs">
          <label className="block text-xs font-medium text-[#141916]">
            Fréquence des rappels automatiques (jours)
          </label>
          <input
            type="number"
            min="1"
            max="365"
            value={automation.reminderIntervalDays}
            onChange={(e) =>
              setAutomation({
                ...automation,
                reminderIntervalDays: Math.max(1, parseInt(e.target.value, 10) || 14),
              })
            }
            className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 font-mono text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-md border border-[#E2E5E2] p-4">
            <p className="text-xs font-semibold text-[#141916]">
              Modèle de rappel — Acheteurs
            </p>
            <div>
              <label className="block text-[11px] font-medium text-[#525C55]">
                Objet
              </label>
              <input
                type="text"
                value={automation.buyerReminderSubject}
                onChange={(e) =>
                  setAutomation({ ...automation, buyerReminderSubject: e.target.value })
                }
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-xs text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#525C55]">
                Message
              </label>
              <textarea
                rows={4}
                value={automation.buyerReminderMessage}
                onChange={(e) =>
                  setAutomation({ ...automation, buyerReminderMessage: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-xs leading-relaxed text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-[#E2E5E2] p-4">
            <p className="text-xs font-semibold text-[#141916]">
              Modèle de rappel — Vendeurs
            </p>
            <div>
              <label className="block text-[11px] font-medium text-[#525C55]">
                Objet
              </label>
              <input
                type="text"
                value={automation.sellerReminderSubject}
                onChange={(e) =>
                  setAutomation({ ...automation, sellerReminderSubject: e.target.value })
                }
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 text-xs text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#525C55]">
                Message
              </label>
              <textarea
                rows={4}
                value={automation.sellerReminderMessage}
                onChange={(e) =>
                  setAutomation({ ...automation, sellerReminderMessage: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-xs leading-relaxed text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#EFF2F0] pt-4">
          <button
            type="submit"
            disabled={savingAuto}
            className="min-h-[40px] rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
          >
            {savingAuto ? 'Enregistrement...' : 'Enregistrer les automatisations'}
          </button>
        </div>
      </form>

      {/* Manual Campaign Composer */}
      <form
        onSubmit={handleSendCampaign}
        className="rounded-lg border border-[#E2E5E2] bg-white p-6 space-y-4"
      >
        <div className="border-b border-[#E2E5E2] pb-3">
          <h2 className="text-base font-semibold text-[#141916]">
            Envoyer une campagne ou relance ciblée
          </h2>
          <p className="mt-0.5 text-xs text-[#525C55]">
            Envoyez une annonce, une offre saisonnière ou un rappel de vos services aux comptes inscrits.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Destinataires
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as EmailAudience)}
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            >
              <option value="all">Tous les comptes abonnés</option>
              <option value="buyers">Acheteurs abonnés uniquement</option>
              <option value="sellers">Vendeurs abonnés uniquement</option>
              <option value="inactive_14d">Acheteurs & vendeurs inactifs (+14 jours)</option>
              <option value="unverified">Comptes avec e-mail non vérifié</option>
              <option value="team">Équipe Pro uniquement</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Texte du bouton d’action
            </label>
            <input
              type="text"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              placeholder="Ex. Découvrir le marché"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Objet de l’e-mail *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Titre principal (optionnel)
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Reprend l’objet si vide"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#141916]">
            Message *
          </label>
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm leading-relaxed text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFF2F0] pt-4">
          {!canReadUsers ? (
            <p className="text-xs text-amber-900">
              Droit « Utilisateurs » requis pour envoyer une campagne aux comptes inscrits.
            </p>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={sendingCampaign || !canReadUsers}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{sendingCampaign ? 'Envoi en cours...' : 'Envoyer la campagne'}</span>
          </button>
        </div>
      </form>

      {/* Email History Log */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white">
        <div className="flex items-center justify-between border-b border-[#E2E5E2] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Journal récent des e-mails ({data.logs.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#525C55]">
              Historique confidentiel des envois et rappels préparés (sans jamais exposer les liens de sécurité).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data.logs.length > 0 ? (
              confirmClear ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void clearAdminEmailLogs()
                        .then(() => {
                          setConfirmClear(false);
                          onToast('Journal d’e-mails vidé.');
                          return loadEmails();
                        })
                        .catch((err) =>
                          onToast(err instanceof Error ? err.message : 'Erreur.')
                        );
                    }}
                    className="min-h-[34px] rounded-md bg-red-700 px-3 py-1 text-xs font-medium text-white cursor-pointer"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[34px] rounded-md border border-[#E2E5E2] px-2.5 py-1 text-xs text-[#525C55] cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Vider</span>
                </button>
              )
            ) : null}
            <button
              type="button"
              onClick={() => {
                void loadEmails();
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {data.logs.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[#6E7871]">
            Aucun e-mail enregistré pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5E2] bg-[#F8F9F8] text-[#525C55]">
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Destinataire</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Objet</th>
                  <th className="px-4 py-2.5 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF2F0]">
                {data.logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[#6E7871]">
                      {formatDateFr(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[#141916]">
                        {log.recipientName || '—'}
                      </p>
                      <p className="text-[11px] text-[#6E7871]">{log.recipientEmail}</p>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[#525C55]">
                      {LOG_TYPE_LABELS[log.type] || log.type}
                    </td>
                    <td className="px-4 py-2.5 text-[#141916]">
                      <p className="line-clamp-1">{log.subject}</p>
                      {log.error ? (
                        <p className="mt-0.5 text-[11px] text-amber-800 line-clamp-1">
                          {log.error}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {log.status === 'envoye' ? (
                        <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                          Envoyé
                        </span>
                      ) : log.status === 'simule' ? (
                        <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Journal
                        </span>
                      ) : (
                        <span className="inline-flex rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">
                          Erreur
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
