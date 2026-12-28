import { useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck, ShoppingBag, Store } from 'lucide-react';
import type {
  AuthUser,
  BuyerType,
  SupplierZone,
} from '../types/marketplace';
import { signInWithGoogleForPortal } from '../utils/api';

export type AuthPortalTab = 'buyer' | 'seller' | 'admin';

interface AuthPortalViewProps {
  initialTab?: AuthPortalTab;
  initialResetToken?: string | null;
  suppliers: SupplierZone[];
  onAuthenticated: (token: string, user: AuthUser) => void;
  onResetTokenConsumed?: () => void;
  onBackToStorefront: () => void;
}

export function AuthPortalView({
  initialTab = 'buyer',
  suppliers,
  onAuthenticated,
  onBackToStorefront,
}: AuthPortalViewProps) {
  const [portalTab, setPortalTab] = useState<AuthPortalTab>(initialTab);
  const [phone, setPhone] = useState('');
  const [buyerType, setBuyerType] = useState<BuyerType>('particulier');
  const [zoneId, setZoneId] = useState(suppliers[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPortalTab(initialTab);
    setError('');
  }, [initialTab]);

  useEffect(() => {
    if (!zoneId && suppliers[0]?.id) {
      setZoneId(suppliers[0].id);
    }
  }, [suppliers, zoneId]);

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { user } = await signInWithGoogleForPortal({
        portal: portalTab,
        phone: phone.trim() || undefined,
        buyerType: portalTab === 'buyer' ? buyerType : undefined,
        zoneId: portalTab === 'seller' ? zoneId : undefined,
      });
      onAuthenticated('', user);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Connexion impossible.';
      if (raw.includes('popup-closed-by-user')) {
        setError('Fenêtre de connexion fermée avant la validation.');
      } else if (raw.includes('popup-blocked')) {
        setError('Votre navigateur a bloqué la fenêtre de connexion. Autorisez les pop-ups puis réessayez.');
      } else if (raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string };
          setError(
            parsed.error?.includes('Missing or insufficient permissions')
              ? 'Accès refusé. Vérifiez que vous utilisez le bon onglet ou une adresse autorisée.'
              : parsed.error || 'Connexion impossible.'
          );
        } catch {
          setError('Connexion impossible pour le moment.');
        }
      } else {
        setError(raw);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#F8F9F8] py-10 sm:py-14">
      <div className="mx-auto max-w-lg px-4 sm:px-6">
        <button
          type="button"
          onClick={onBackToStorefront}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retour au marché</span>
        </button>

        <div className="mt-4 rounded-lg border border-[#E2E5E2] bg-white p-6 sm:p-8 shadow-xs">
          <h1 className="font-display text-2xl font-normal text-[#141916] sm:text-3xl">
            Accès à votre espace
          </h1>
          <p className="mt-1.5 text-sm text-[#525C55]">
            Connexion sécurisée avec votre adresse e-mail Google. Vos comptes, commandes et produits sont conservés de manière permanente.
          </p>

          {/* Portal Selector */}
          <div
            role="tablist"
            aria-label="Choisir le type d'espace"
            className="mt-6 grid grid-cols-3 gap-1 rounded-md bg-[#EFF2F0] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={portalTab === 'buyer'}
              onClick={() => {
                setPortalTab('buyer');
                setError('');
              }}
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
              onClick={() => {
                setPortalTab('seller');
                setError('');
              }}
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
              onClick={() => {
                setPortalTab('admin');
                setError('');
              }}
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

          {/* Portal description */}
          <div
            className={`mt-5 rounded-md border px-4 py-3 text-xs leading-relaxed ${
              portalTab === 'admin'
                ? 'border-[#C8D8D0] bg-[#EBF1EE] text-[#141916]'
                : 'border-[#E2E5E2] bg-[#F8F9F8] text-[#525C55]'
            }`}
          >
            {portalTab === 'buyer' ? (
              <p>
                <strong className="text-[#141916]">Espace acheteur :</strong> créez votre compte ou connectez-vous pour composer vos paniers et suivre vos négociations avec notre équipe sur WhatsApp.
              </p>
            ) : portalTab === 'seller' ? (
              <p>
                <strong className="text-[#141916]">Espace vendeur :</strong> publiez vos produits vivriers et suivez leur validation par l’équipe AGRI-D MARKET.
              </p>
            ) : (
              <>
                <p className="font-semibold text-[#1F4A3A]">
                  Accès strictement réservé à l’équipe AGRI-D MARKET
                </p>
                <p className="mt-1 text-[#525C55]">
                  Connectez-vous avec votre compte Google administrateur autorisé (ou une adresse ajoutée par l’administrateur dans <strong>Nos équipes</strong>).
                </p>
              </>
            )}
          </div>

          {/* Optional signup details for buyer/seller */}
          {portalTab !== 'admin' ? (
            <div className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Numéro WhatsApp (pour votre première inscription)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex. 225 01 40 39 38 56"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                />
              </div>

              {portalTab === 'buyer' ? (
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Profil acheteur
                  </label>
                  <select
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
                  <label className="block text-xs font-medium text-[#141916]">
                    Zone d’approvisionnement
                  </label>
                  <select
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
              className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
            >
              {error}
            </p>
          ) : null}

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              void handleGoogleSignIn();
            }}
            className="mt-6 flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-md bg-[#1F4A3A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>
              {submitting
                ? 'Connexion en cours...'
                : portalTab === 'admin'
                ? 'Accéder au Desk Équipe avec Google'
                : portalTab === 'seller'
                ? 'Continuer en tant que vendeur (Google)'
                : 'Continuer en tant qu’acheteur (Google)'}
            </span>
          </button>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-[#6E7871]">
            Votre adresse e-mail est automatiquement vérifiée par Google et votre compte reste enregistré même après déconnexion.
          </p>
        </div>
      </div>
    </main>
  );
}
