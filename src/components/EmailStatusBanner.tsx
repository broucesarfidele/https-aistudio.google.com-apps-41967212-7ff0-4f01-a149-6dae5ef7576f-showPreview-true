import { useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import type { AuthUser } from '../types/marketplace';
import { resendVerificationEmail, updateEmailPreferences } from '../utils/api';

interface EmailStatusBannerProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onToast: (message: string) => void;
}

export function EmailStatusBanner({
  user,
  onUserUpdated,
  onToast,
}: EmailStatusBannerProps) {
  const [sending, setSending] = useState(false);
  const [toggling, setToggling] = useState(false);

  const handleResend = async () => {
    setSending(true);
    try {
      const res = await resendVerificationEmail();
      if (res.alreadyVerified) {
        onUserUpdated({ ...user, emailVerified: true });
        onToast('Votre adresse e-mail est déjà confirmée.');
      } else if (res.status === 'envoye') {
        onToast('Lien de confirmation envoyé dans votre boîte e-mail.');
      } else if (res.status === 'simule') {
        onToast('E-mail préparé dans le journal (envoi réel en attente de configuration).');
      } else {
        onToast('Impossible d’envoyer l’e-mail pour le moment.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur d’envoi.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleOptIn = async () => {
    setToggling(true);
    try {
      const nextValue = user.emailOptIn === false;
      const { user: updated } = await updateEmailPreferences(nextValue);
      onUserUpdated(updated);
      onToast(
        updated.emailOptIn
          ? 'Vous recevrez nos rappels et offres par e-mail.'
          : 'Rappels automatiques désactivés pour votre compte.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Mise à jour impossible.');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="mt-5 rounded-md border border-[#E2E5E2] bg-white px-4 py-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          {user.emailVerified ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
          ) : (
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          )}
          <div className="text-xs leading-relaxed">
            <p className="font-medium text-[#141916]">
              {user.emailVerified
                ? `Adresse e-mail confirmée (${user.email})`
                : `Confirmez votre adresse e-mail (${user.email})`}
            </p>
            <p className="text-[#525C55]">
              {user.emailVerified
                ? 'Votre compte reçoit les notifications de suivi de vos échanges avec notre équipe.'
                : 'La confirmation sécurise votre compte et vous permet de récupérer votre accès à tout moment.'}
            </p>
          </div>
        </div>

        {!user.emailVerified ? (
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              void handleResend();
            }}
            className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-md border border-[#1F4A3A] bg-white px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-60 cursor-pointer"
          >
            {sending ? 'Envoi...' : 'Renvoyer le lien'}
          </button>
        ) : null}
      </div>

      <div className="mt-3 border-t border-[#EFF2F0] pt-2.5">
        <label className="inline-flex items-center gap-2 text-xs text-[#525C55] cursor-pointer">
          <input
            type="checkbox"
            checked={user.emailOptIn !== false}
            disabled={toggling}
            onChange={() => {
              void handleToggleOptIn();
            }}
            className="h-3.5 w-3.5 rounded border-[#CBD2CD] text-[#1F4A3A] focus:ring-[#1F4A3A]"
          />
          <span>
            Recevoir les rappels et conseils d’AGRI-D MARKET par e-mail (désinscription possible à tout moment)
          </span>
        </label>
      </div>
    </div>
  );
}
