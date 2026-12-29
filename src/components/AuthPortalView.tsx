import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
} from 'lucide-react';
import type {
  AuthUser,
  BuyerType,
  SupplierZone,
} from '../types/marketplace';
import {
  formatAuthError,
  registerWithEmailPassword,
  requestPasswordReset,
  signInWithEmailPassword,
  signInWithGoogleForPortal,
} from '../utils/api';

export type AuthPortalTab = 'buyer' | 'seller' | 'admin';
type AuthMode = 'register' | 'login' | 'reset';

interface AuthPortalViewProps {
  initialTab?: AuthPortalTab;
  initialResetToken?: string | null;
  suppliers: SupplierZone[];
  onAuthenticated: (token: string, user: AuthUser) => void;
  onResetTokenConsumed?: () => void;
  onBackToStorefront: () => void;
}

function getPasswordStrength(pwd: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
  barClass: string;
} {
  if (!pwd) return { level: 0, label: '', barClass: 'bg-[#E2E5E2]' };
  if (pwd.length < 6) {
    return { level: 1, label: 'Trop court (6 min.)', barClass: 'bg-red-500' };
  }
  const hasMix =
    (/[A-Z]/.test(pwd) ? 1 : 0) +
    (/[0-9]/.test(pwd) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(pwd) ? 1 : 0);
  if (pwd.length >= 10 && hasMix >= 2) {
    return { level: 3, label: 'Mot de passe fort', barClass: 'bg-[#1F4A3A]' };
  }
  if (pwd.length >= 8 && hasMix >= 1) {
    return { level: 2, label: 'Mot de passe correct', barClass: 'bg-amber-500' };
  }
  return { level: 2, label: 'Valide (ajoutez des chiffres pour renforcer)', barClass: 'bg-amber-500' };
}

export function AuthPortalView({
  initialTab = 'buyer',
  suppliers,
  onAuthenticated,
  onBackToStorefront,
}: AuthPortalViewProps) {
  const [portalTab, setPortalTab] = useState<AuthPortalTab>(initialTab);
  const [mode, setMode] = useState<AuthMode>(initialTab === 'admin' ? 'login' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [buyerType, setBuyerType] = useState<BuyerType>('particulier');
  const [zoneId, setZoneId] = useState(suppliers[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setPortalTab(initialTab);
    setMode(initialTab === 'admin' ? 'login' : 'register');
    setError('');
    setSuccessMsg('');
  }, [initialTab]);

  useEffect(() => {
    if (!zoneId && suppliers[0]?.id) {
      setZoneId(suppliers[0].id);
    }
  }, [suppliers, zoneId]);

  const switchPortal = (nextTab: AuthPortalTab) => {
    setPortalTab(nextTab);
    setMode(nextTab === 'admin' ? 'login' : 'register');
    setError('');
    setSuccessMsg('');
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      if (mode === 'reset') {
        await requestPasswordReset(email);
        setSuccessMsg(
          'Si un compte correspond à cette adresse e-mail, un lien pour choisir un nouveau mot de passe vient d’être envoyé. Pensez à vérifier vos courriers indésirables.'
        );
        return;
      }

      if (mode === 'register' && portalTab !== 'admin') {
        const { user } = await registerWithEmailPassword({
          portal: portalTab,
          name,
          email,
          password,
          phone: phone.trim() || undefined,
          buyerType: portalTab === 'buyer' ? buyerType : undefined,
          zoneId: portalTab === 'seller' ? zoneId : undefined,
        });
        onAuthenticated('', user);
        return;
      }

      const { user } = await signInWithEmailPassword({
        portal: portalTab,
        email,
        password,
      });
      onAuthenticated('', user);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccessMsg('');
    setGoogleSubmitting(true);
    try {
      const { user } = await signInWithGoogleForPortal({
        portal: portalTab,
        phone: phone.trim() || undefined,
        buyerType: portalTab === 'buyer' ? buyerType : undefined,
        zoneId: portalTab === 'seller' ? zoneId : undefined,
      });
      onAuthenticated('', user);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const strength = getPasswordStrength(password);
  const busy = submitting || googleSubmitting;

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#F8F9F8] py-8 sm:py-12">
      <div className="mx-auto max-w-lg px-4 sm:px-6">
        <button
          type="button"
          onClick={onBackToStorefront}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retour au marché</span>
        </button>

        <div className="mt-4 rounded-lg border border-[#E2E5E2] bg-white p-5 sm:p-8 shadow-xs">
          <h1 className="font-display text-2xl font-normal text-[#141916] sm:text-3xl">
            {mode === 'reset'
              ? 'Mot de passe oublié'
              : mode === 'register' && portalTab !== 'admin'
              ? 'Créer votre compte'
              : 'Se connecter'}
          </h1>
          <p className="mt-1.5 text-sm text-[#525C55]">
            {mode === 'reset'
              ? 'Entrez votre adresse e-mail pour recevoir un lien sécurisé de réinitialisation.'
              : portalTab === 'admin'
              ? 'Accès réservé à l’équipe autorisée AGRI-D MARKET.'
              : 'Créez votre compte en quelques secondes avec votre e-mail et un mot de passe, ou continuez avec Google.'}
          </p>

          {/* Portal Selector */}
          <div
            role="tablist"
            aria-label="Choisir le type d'espace"
            className="mt-5 grid grid-cols-3 gap-1 rounded-md bg-[#EFF2F0] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={portalTab === 'buyer'}
              onClick={() => switchPortal('buyer')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                portalTab === 'buyer'
                  ? 'bg-white text-[#141916] shadow-xs'
                  : 'text-[#525C55] hover:text-[#141916]'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Acheteur</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portalTab === 'seller'}
              onClick={() => switchPortal('seller')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                portalTab === 'seller'
                  ? 'bg-white text-[#141916] shadow-xs'
                  : 'text-[#525C55] hover:text-[#141916]'
              }`}
            >
              <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Vendeur</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portalTab === 'admin'}
              onClick={() => switchPortal('admin')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                portalTab === 'admin'
                  ? 'bg-white text-[#1F4A3A] shadow-xs'
                  : 'text-[#525C55] hover:text-[#141916]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Équipe Pro</span>
            </button>
          </div>

          {/* Mode Toggle for Buyer / Seller */}
          {portalTab !== 'admin' && mode !== 'reset' ? (
            <div className="mt-4 grid grid-cols-2 border-b border-[#E2E5E2]">
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`min-h-[40px] border-b-2 pb-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'border-[#1F4A3A] text-[#1F4A3A]'
                    : 'border-transparent text-[#525C55] hover:text-[#141916]'
                }`}
              >
                Créer un compte
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`min-h-[40px] border-b-2 pb-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'border-[#1F4A3A] text-[#1F4A3A]'
                    : 'border-transparent text-[#525C55] hover:text-[#141916]'
                }`}
              >
                Déjà inscrit ? Connexion
              </button>
            </div>
          ) : null}

          {portalTab === 'admin' ? (
            <div className="mt-4 rounded-md border border-[#C8D8D0] bg-[#EBF1EE] px-4 py-3 text-xs leading-relaxed text-[#141916]">
              <p className="font-semibold text-[#1F4A3A]">
                Accès strictement réservé à l’équipe AGRI-D MARKET
              </p>
              <p className="mt-1 text-[#525C55]">
                Connectez-vous avec votre compte Google administrateur autorisé (ou une adresse ajoutée dans <strong>Nos équipes</strong>).
              </p>
            </div>
          ) : null}

          {/* Email / Password Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
            {mode === 'register' && portalTab !== 'admin' ? (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-[#141916]"
                >
                  {portalTab === 'seller' ? 'Votre nom ou boutique *' : 'Votre nom complet *'}
                </label>
                <div className="relative mt-1">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7871]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={portalTab === 'seller' ? 'Ex. Coopérative Bouaké' : 'Ex. Kouassi Yao'}
                    className="min-h-[42px] w-full rounded-md border border-[#E2E5E2] pl-9 pr-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[#141916]"
              >
                Adresse e-mail *
              </label>
              <div className="relative mt-1">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7871]"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemple@email.com"
                  className="min-h-[42px] w-full rounded-md border border-[#E2E5E2] pl-9 pr-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                />
              </div>
            </div>

            {mode !== 'reset' ? (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-[#141916]"
                  >
                    Mot de passe *
                  </label>
                  {mode === 'login' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-[#1F4A3A] hover:underline cursor-pointer"
                    >
                      Mot de passe oublié ?
                    </button>
                  ) : null}
                </div>
                <div className="relative mt-1">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7871]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 6 : undefined}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'register'
                        ? 'Minimum 6 caractères'
                        : 'Votre mot de passe'
                    }
                    className="min-h-[42px] w-full rounded-md border border-[#E2E5E2] pl-9 pr-11 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {mode === 'register' && password.length > 0 ? (
                  <div className="mt-2">
                    <div className="grid grid-cols-3 gap-1">
                      {[1, 2, 3].map((idx) => (
                        <span
                          key={idx}
                          className={`h-1 rounded-full transition-colors ${
                            strength.level >= idx ? strength.barClass : 'bg-[#E2E5E2]'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-[#525C55]">{strength.label}</p>
                  </div>
                ) : mode === 'register' ? (
                  <p className="mt-1 text-[11px] text-[#6E7871]">
                    Au moins 6 caractères — utilisez l’icône œil pour vérifier votre saisie.
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Compact optional fields only during account creation */}
            {mode === 'register' && portalTab !== 'admin' ? (
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="auth-phone"
                    className="block text-xs font-medium text-[#525C55]"
                  >
                    WhatsApp (optionnel)
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ex. 225 01 40 39 38 56"
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                  />
                </div>

                {portalTab === 'buyer' ? (
                  <div>
                    <label
                      htmlFor="auth-buyer-type"
                      className="block text-xs font-medium text-[#525C55]"
                    >
                      Profil acheteur
                    </label>
                    <select
                      id="auth-buyer-type"
                      value={buyerType}
                      onChange={(e) => setBuyerType(e.target.value as BuyerType)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                    >
                      <option value="particulier">Particulier / Foyer</option>
                      <option value="commercant">Commerçant / Grossiste</option>
                      <option value="restaurant">Restaurant / Cantine</option>
                    </select>
                  </div>
                ) : suppliers.length > 0 ? (
                  <div>
                    <label
                      htmlFor="auth-zone"
                      className="block text-xs font-medium text-[#525C55]"
                    >
                      Zone de collecte
                    </label>
                    <select
                      id="auth-zone"
                      value={zoneId}
                      onChange={(e) => setZoneId(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                    >
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.zoneLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-800"
              >
                {error}
              </p>
            ) : null}

            {successMsg ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-[#C8D8D0] bg-[#EBF1EE] px-3 py-2.5 text-xs leading-relaxed text-[#141916]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? mode === 'reset'
                  ? 'Envoi en cours...'
                  : mode === 'register'
                  ? 'Création du compte...'
                  : 'Connexion en cours...'
                : mode === 'reset'
                ? 'Envoyer le lien de réinitialisation'
                : mode === 'register' && portalTab !== 'admin'
                ? portalTab === 'seller'
                  ? 'Créer mon compte vendeur'
                  : 'Créer mon compte acheteur'
                : 'Se connecter'}
            </button>

            {mode === 'reset' ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full py-1 text-center text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
              >
                Retour à la connexion
              </button>
            ) : null}
          </form>

          {/* Divider + 1-click Google Option */}
          {mode !== 'reset' ? (
            <>
              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-[#E2E5E2]" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#6E7871]">
                  ou
                </span>
                <span className="h-px flex-1 bg-[#E2E5E2]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void handleGoogleSignIn();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-md border border-[#CBD2CD] bg-white px-5 py-2.5 text-sm font-medium text-[#141916] transition-colors hover:border-[#1F4A3A] hover:bg-[#F8F9F8] disabled:opacity-60 cursor-pointer"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#1F4A3A"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>
                  {googleSubmitting
                    ? 'Connexion Google...'
                    : portalTab === 'admin'
                    ? 'Accéder au Desk Équipe avec Google'
                    : 'Continuer en 1 clic avec Google'}
                </span>
              </button>
            </>
          ) : null}

          <p className="mt-4 text-center text-[11px] leading-relaxed text-[#6E7871]">
            Votre mot de passe est chiffré de manière sécurisée et votre compte reste actif même après déconnexion.
          </p>
        </div>
      </div>
    </main>
  );
}
