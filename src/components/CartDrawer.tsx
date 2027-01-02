import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  BuyerType,
  CartItem,
  CustomerDetails,
  DeliveryZone,
  MarketplaceSettings,
  Order,
  Product,
  SupplierZone,
} from '../types/marketplace';
import {
  DELIVERY_ZONE_META,
  ORDER_STATUS_META,
  formatDateFr,
  formatFcfa,
  formatPricePerKg,
  formatWeight,
} from '../utils/format';
import {
  buildOrderNegotiationUrl,
  formatPhoneDisplay,
  getActivePriceTier,
  getDeliveryFeeForZone,
} from '../utils/whatsapp';
import { ArtisanImage } from './ArtisanImage';
import { OrderTrackingPanel } from './OrderTrackingPanel';

type DrawerTab = 'cart' | 'checkout' | 'confirmation' | 'orders';

interface CartDrawerProps {
  isOpen: boolean;
  initialTab?: 'cart' | 'orders';
  currentUser: AuthUser | null;
  settings: MarketplaceSettings;
  cart: CartItem[];
  products: Product[];
  suppliers: SupplierZone[];
  orders: Order[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, variant: string, delta: number) => void;
  onRemoveItem: (productId: string, variant: string) => void;
  onPlaceOrder: (customer: CustomerDetails) => Promise<Order | null>;
  onOpenBuyerAuth: () => void;
}

const EMPTY_CUSTOMER: CustomerDetails = {
  fullName: '',
  phone: '',
  buyerType: 'particulier',
  address: '',
  city: 'Abidjan',
  deliveryZone: 'urbaine',
  note: '',
};

export function CartDrawer({
  isOpen,
  initialTab = 'cart',
  currentUser,
  settings,
  cart,
  products,
  suppliers,
  orders,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onPlaceOrder,
  onOpenBuyerAuth,
}: CartDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [customer, setCustomer] = useState<CustomerDetails>(EMPTY_CUSTOMER);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const canPlaceBuyerOrder = Boolean(
    currentUser && (currentUser.role === 'buyer' || currentUser.role === 'admin')
  );

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setFormError('');
      if (currentUser) {
        setCustomer((prev) => ({
          ...prev,
          fullName: prev.fullName || currentUser.name,
          phone: prev.phone || currentUser.phone,
          buyerType: currentUser.buyerType ?? prev.buyerType,
        }));
      }
    }
  }, [isOpen, initialTab, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const enrichedItems = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const supplier = suppliers.find((s) => s.id === product.supplierId);
      const activeTier = getActivePriceTier(product, item.quantity);
      const effectiveUnit = activeTier.price;
      const isBulk = activeTier.minQty > 1;
      return { item, product, supplier, effectiveUnit, isBulk, tierLabel: activeTier.label };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const subtotal = enrichedItems.reduce(
    (sum, entry) => sum + entry.effectiveUnit * entry.item.quantity,
    0
  );
  const totalWeightKg = enrichedItems.reduce(
    (sum, entry) => sum + entry.product.weightKg * entry.item.quantity,
    0
  );
  const shippingEstimate = getDeliveryFeeForZone(
    customer.deliveryZone,
    subtotal,
    settings.freeShippingThreshold
  );
  const estimatedTotal = subtotal + shippingEstimate;
  const remainingForFreeShipping = Math.max(
    0,
    settings.freeShippingThreshold - subtotal
  );

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canPlaceBuyerOrder) {
      setFormError('Connectez-vous avec un compte acheteur pour envoyer votre demande.');
      return;
    }
    if (!customer.fullName.trim() || !customer.phone.trim() || !customer.address.trim()) {
      setFormError(
        'Merci de renseigner votre nom, votre numéro WhatsApp et votre quartier/adresse.'
      );
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const created = await onPlaceOrder({
        fullName: customer.fullName.trim(),
        phone: customer.phone.trim(),
        buyerType: customer.buyerType,
        address: customer.address.trim(),
        city: customer.city.trim() || 'Abidjan',
        deliveryZone: customer.deliveryZone,
        note: customer.note?.trim() || undefined,
      });
      if (created) {
        setConfirmedOrder(created);
        setCustomer(EMPTY_CUSTOMER);
        setTab('confirmation');
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer la demande.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Panier et demandes AGRI-D MARKET"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setTab('cart')}
              className={`text-sm font-medium pb-0.5 border-b transition-colors cursor-pointer ${
                tab === 'cart' || tab === 'checkout' || tab === 'confirmation'
                  ? 'border-[#1F4A3A] text-[#141916]'
                  : 'border-transparent text-[#6E7871] hover:text-[#141916]'
              }`}
            >
              Panier ({cart.reduce((s, c) => s + c.quantity, 0)})
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`text-sm font-medium pb-0.5 border-b transition-colors cursor-pointer ${
                tab === 'orders'
                  ? 'border-[#1F4A3A] text-[#141916]'
                  : 'border-transparent text-[#6E7871] hover:text-[#141916]'
              }`}
            >
              Mes demandes ({canPlaceBuyerOrder ? orders.length : 0})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
            aria-label="Fermer le panier"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tab: Cart Items */}
        {tab === 'cart' ? (
          <>
            {enrichedItems.length > 0 ? (
              <div className="border-b border-[#E2E5E2] bg-[#F8F9F8] px-6 py-3">
                <p className="text-xs text-[#525C55]">
                  {remainingForFreeShipping > 0 ? (
                    <>
                      Encore{' '}
                      <span className="font-semibold tabular-nums text-[#141916]">
                        {formatFcfa(remainingForFreeShipping)}
                      </span>{' '}
                      pour la livraison urbaine offerte.
                    </>
                  ) : (
                    <span className="font-medium text-[#1F4A3A]">
                      Livraison urbaine offerte débloquée.
                    </span>
                  )}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E5E2]">
                  <div
                    className="h-full bg-[#1F4A3A] transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        (subtotal / settings.freeShippingThreshold) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {enrichedItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-12">
                  <p className="font-display text-xl text-[#141916]">
                    Votre panier est vide
                  </p>
                  <p className="mt-2 max-w-[30ch] text-sm text-[#525C55]">
                    Ajoutez des sacs, régimes ou paniers vivriers pour lancer une négociation avec l’équipe AGRI-D MARKET.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-6 inline-flex min-h-[40px] items-center rounded-md border border-[#E2E5E2] bg-white px-5 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                  >
                    Parcourir le marché
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#E2E5E2]">
                  {enrichedItems.map(
                    ({ item, product, supplier, effectiveUnit, isBulk, tierLabel }) => (
                      <li
                        key={`${item.productId}-${item.variant}`}
                        className="flex gap-4 py-4"
                      >
                        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-md bg-[#EFF2F0]">
                          <ArtisanImage
                            src={product.imageUrl}
                            alt={product.imageAlt || product.title}
                            title={product.title}
                            category={product.category}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#141916]">
                                {product.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[#525C55]">
                                {item.variant} · {supplier?.city ?? 'Zone vérifiée'}
                              </p>
                              {formatPricePerKg(effectiveUnit, product.weightKg) ? (
                                <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#1F4A3A]">
                                  {formatPricePerKg(effectiveUnit, product.weightKg)}
                                </p>
                              ) : null}
                              {isBulk ? (
                                <p className="mt-0.5 text-[11px] font-medium text-[#525C55]">
                                  Palier {tierLabel} ({formatFcfa(effectiveUnit)}/u)
                                </p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.productId, item.variant)}
                              className="inline-flex h-9 w-9 items-center justify-center rounded text-[#6E7871] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                              aria-label={`Retirer ${product.title}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="mt-auto flex items-center justify-between pt-3">
                            <div className="flex items-center rounded border border-[#E2E5E2]">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(item.productId, item.variant, -1)
                                }
                                className="inline-flex h-10 w-10 items-center justify-center text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                                aria-label="Réduire la quantité"
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-9 text-center text-xs font-semibold tabular-nums text-[#141916]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={item.quantity >= product.stock}
                                onClick={() =>
                                  onUpdateQuantity(item.productId, item.variant, 1)
                                }
                                className="inline-flex h-10 w-10 items-center justify-center text-[#141916] hover:bg-[#EFF2F0] disabled:opacity-40 cursor-pointer"
                                aria-label="Augmenter la quantité"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <span className="text-sm font-semibold tabular-nums text-[#141916]">
                              {formatFcfa(effectiveUnit * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </li>
                    )
                  )}
                </ul>
              )}
            </div>

            {enrichedItems.length > 0 ? (
              <div className="border-t border-[#E2E5E2] bg-[#F8F9F8] px-6 py-5">
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between text-[#525C55]">
                    <dt>Poids total estimé</dt>
                    <dd className="tabular-nums text-[#141916]">
                      {formatWeight(totalWeightKg)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#525C55]">
                    <dt>Sous-total indicatif</dt>
                    <dd className="tabular-nums text-[#141916]">{formatFcfa(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[#E2E5E2] pt-3 text-base font-semibold text-[#141916]">
                    <dt>Total estimé</dt>
                    <dd className="tabular-nums">{formatFcfa(subtotal)}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => {
                    if (!canPlaceBuyerOrder) {
                      setTab('checkout');
                      return;
                    }
                    setTab('checkout');
                  }}
                  className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#16362A] cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {canPlaceBuyerOrder
                      ? 'Commander & ouvrir WhatsApp'
                      : 'Se connecter pour commander'}
                  </span>
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {/* Tab: Checkout / Negotiation Request Form */}
        {tab === 'checkout' && !canPlaceBuyerOrder ? (
          <div className="flex flex-1 flex-col justify-center px-6 py-10 text-center">
            <h3 className="font-display text-2xl text-[#141916]">
              Compte acheteur requis
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#525C55]">
              {currentUser?.role === 'seller'
                ? 'Vous êtes actuellement connecté en tant que Vendeur. Connectez-vous avec un compte Acheteur pour commander.'
                : 'Créez gratuitement votre compte acheteur ou connectez-vous pour enregistrer votre panier et négocier directement avec notre équipe.'}
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBuyerAuth();
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[#1F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#16362A] cursor-pointer"
              >
                Créer un compte ou se connecter
              </button>
              <button
                type="button"
                onClick={() => setTab('cart')}
                className="inline-flex min-h-[40px] w-full items-center justify-center text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
              >
                Revenir au panier
              </button>
            </div>
          </div>
        ) : null}

        {tab === 'checkout' && canPlaceBuyerOrder ? (
          <form onSubmit={handleCheckoutSubmit} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <button
                type="button"
                onClick={() => setTab('cart')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Revenir au panier</span>
              </button>

              <div>
                <h3 className="font-display text-xl text-[#141916]">
                  Vos informations de livraison
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                  Notre équipe reçoit votre commande et vous confirme le prix final directement sur WhatsApp.
                </p>
              </div>

              {formError ? (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {formError}
                </div>
              ) : null}

              <div>
                <span className="block text-xs font-medium text-[#141916]">
                  Type d’acheteur
                </span>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'particulier', label: 'Particulier' },
                      { id: 'restaurant', label: 'Restaurant' },
                      { id: 'commercant', label: 'Commerçant' },
                    ] as { id: BuyerType; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCustomer({ ...customer, buyerType: opt.id })}
                      className={`min-h-[38px] rounded-md border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                        customer.buyerType === opt.id
                          ? 'border-[#1F4A3A] bg-[#EBF1EE] text-[#1F4A3A]'
                          : 'border-[#E2E5E2] bg-white text-[#525C55]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Nom complet / Structure *
                </label>
                <input
                  type="text"
                  required
                  value={customer.fullName}
                  onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
                  placeholder="Ex. Restaurant Les Saveurs"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Numéro WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  placeholder="Ex. 225 07 00 00 00 00"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Zone de livraison
                </label>
                <select
                  value={customer.deliveryZone}
                  onChange={(e) =>
                    setCustomer({
                      ...customer,
                      deliveryZone: e.target.value as DeliveryZone,
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                >
                  {(Object.keys(DELIVERY_ZONE_META) as DeliveryZone[]).map((z) => (
                    <option key={z} value={z}>
                      {DELIVERY_ZONE_META[z].label} ({DELIVERY_ZONE_META[z].delay})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#6E7871]">
                  {DELIVERY_ZONE_META[customer.deliveryZone].feeLabel}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#141916]">
                    Quartier / Repère *
                  </label>
                  <input
                    type="text"
                    required
                    value={customer.address}
                    onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                    placeholder="Cocody Angré 8e tranche"
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">Ville *</label>
                  <input
                    type="text"
                    required
                    value={customer.city}
                    onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
                    placeholder="Abidjan"
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Précisions de négociation (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={customer.note}
                  onChange={(e) => setCustomer({ ...customer, note: e.target.value })}
                  placeholder="Budget cible, créneau de livraison, fréquence hebdomadaire..."
                  className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                />
              </div>
            </div>

            <div className="border-t border-[#E2E5E2] bg-[#F8F9F8] px-6 py-5 space-y-2">
              <div className="flex justify-between text-xs text-[#525C55]">
                <span>Livraison estimée ({formatWeight(totalWeightKg)})</span>
                <span className="tabular-nums text-[#141916]">
                  {shippingEstimate === 0 ? 'Offerte' : formatFcfa(shippingEstimate)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#141916]">
                <span>Total estimé</span>
                <span className="tabular-nums">{formatFcfa(estimatedTotal)}</span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center rounded-md bg-[#1F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Enregistrement...' : 'Envoyer et ouvrir WhatsApp'}
              </button>
            </div>
          </form>
        ) : null}

        {/* Tab: Order Confirmation with Direct Central WhatsApp Link */}
        {tab === 'confirmation' && confirmedOrder ? (
          <div className="flex flex-1 flex-col justify-between overflow-y-auto px-6 py-8">
            <div>
              <CheckCircle2 className="h-10 w-10 text-[#1F4A3A]" aria-hidden="true" />
              <p className="mt-4 font-mono text-xs text-[#525C55]">
                Numéro de commande #{confirmedOrder.reference}
              </p>
              <h3 className="mt-1 font-display text-2xl text-[#141916]">
                Votre commande est prête !
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#525C55]">
                Ouvrez le chat WhatsApp ci-dessous pour échanger directement avec{' '}
                <strong className="font-medium text-[#141916]">
                  {settings.teamDisplayName}
                </strong>{' '}
                et finaliser le prix livré.
              </p>

              <a
                href={buildOrderNegotiationUrl(
                  settings.centralWhatsappNumber,
                  confirmedOrder
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-3 text-sm font-medium text-white hover:bg-[#16362A]"
              >
                <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  WhatsApp 1 · {formatPhoneDisplay(settings.centralWhatsappNumber)}
                </span>
              </a>

              {settings.secondaryWhatsappNumber ? (
                <a
                  href={buildOrderNegotiationUrl(
                    settings.secondaryWhatsappNumber,
                    confirmedOrder
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-[#1F4A3A]/35 bg-[#F8F9F8] px-4 py-2 text-xs font-medium text-[#1F4A3A] hover:border-[#1F4A3A] hover:bg-[#EBF1EE]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    WhatsApp 2 · {formatPhoneDisplay(settings.secondaryWhatsappNumber)}
                  </span>
                </a>
              ) : null}

              {settings.contactEmail ? (
                <p className="mt-2 text-center text-[11px] text-[#6E7871]">
                  Ou par e-mail :{' '}
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="font-medium text-[#525C55] hover:underline"
                  >
                    {settings.contactEmail}
                  </a>
                </p>
              ) : null}

              <div className="mt-6 border-t border-b border-[#E2E5E2] py-4 space-y-2 text-xs">
                {confirmedOrder.items.map((item) => (
                  <div
                    key={`${item.productId}-${item.variant}`}
                    className="flex justify-between gap-4"
                  >
                    <span className="text-[#141916]">
                      {item.quantity} × {item.title}{' '}
                      <span className="text-[#6E7871]">
                        ({item.variant}
                        {formatPricePerKg(item.unitPrice, item.weightKg)
                          ? ` · ${formatPricePerKg(item.unitPrice, item.weightKg)}`
                          : ''}
                        )
                      </span>
                    </span>
                    <span className="tabular-nums shrink-0 text-[#141916]">
                      {formatFcfa(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t border-[#EFF2F0] text-[#525C55]">
                  <span>Poids estimé</span>
                  <span className="tabular-nums">
                    {formatWeight(confirmedOrder.weightKgTotal)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-sm text-[#141916]">
                  <span>Total estimé</span>
                  <span className="tabular-nums">
                    {formatFcfa(confirmedOrder.estimatedTotal)}
                  </span>
                </div>
              </div>

              <div className="mt-5 text-xs text-[#525C55] space-y-1">
                <p className="font-medium text-[#141916]">Livraison prévue</p>
                <p>
                  {confirmedOrder.customer.address}, {confirmedOrder.customer.city}
                </p>
                <p>Contact client : {confirmedOrder.customer.phone}</p>
              </div>
            </div>

            <div className="mt-8 space-y-2">
              <button
                type="button"
                onClick={() => setTab('orders')}
                className="inline-flex min-h-[42px] w-full items-center justify-center rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
              >
                Voir le suivi des demandes
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[42px] w-full items-center justify-center text-sm font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
              >
                Retourner au marché
              </button>
            </div>
          </div>
        ) : null}

        {/* Tab: Recent Requests History */}
        {tab === 'orders' ? (
          <div className="flex-1 overflow-y-auto px-6 py-4">
            {!canPlaceBuyerOrder ? (
              <div className="py-14 text-center">
                <p className="font-display text-xl text-[#141916]">
                  Connectez-vous pour voir vos demandes
                </p>
                <p className="mt-2 text-sm text-[#525C55]">
                  Pour préserver la confidentialité des marchés, chaque acheteur consulte uniquement ses propres demandes.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBuyerAuth();
                  }}
                  className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A] cursor-pointer"
                >
                  Accéder à mon compte acheteur
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="py-16 text-center">
                <p className="font-display text-xl text-[#141916]">Aucune demande</p>
                <p className="mt-2 text-sm text-[#525C55]">
                  Vos demandes de marché et leur statut de négociation apparaîtront ici.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E2E5E2]">
                {orders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const resumeUrl = buildOrderNegotiationUrl(
                    settings.centralWhatsappNumber,
                    order
                  );
                  return (
                    <li key={order.id} className="py-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-medium text-[#141916]">
                            #{order.reference}
                          </p>
                          <p className="mt-0.5 text-xs text-[#6E7871]">
                            {formatDateFr(order.createdAt)} · {order.customer.fullName}
                          </p>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-[#525C55]">
                        {order.items.map((item) => (
                          <div
                            key={`${order.id}-${item.productId}-${item.variant}`}
                            className="flex justify-between gap-3"
                          >
                            <span className="truncate">
                              {item.quantity} × {item.title}
                              {formatPricePerKg(item.unitPrice, item.weightKg) ? (
                                <span className="text-[#6E7871]">
                                  {' '}({formatPricePerKg(item.unitPrice, item.weightKg)})
                                </span>
                              ) : null}
                            </span>
                            <span className="tabular-nums shrink-0 text-[#141916]">
                              {formatFcfa(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <OrderTrackingPanel order={order} compact />

                      <div className="mt-3 flex items-center justify-between pt-2 border-t border-[#EFF2F0]">
                        <span className="text-xs font-semibold tabular-nums text-[#141916]">
                          {order.negotiatedTotal !== undefined
                            ? `Négocié : ${formatFcfa(order.negotiatedTotal)}`
                            : `Indicatif : ${formatFcfa(order.estimatedTotal)}`}
                        </span>
                        <a
                          href={resumeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4A3A] hover:underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Chat WhatsApp</span>
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
