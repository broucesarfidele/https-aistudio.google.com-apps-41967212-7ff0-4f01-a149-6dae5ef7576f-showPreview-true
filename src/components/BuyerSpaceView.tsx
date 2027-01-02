import { ArrowLeft, LogOut, MessageCircle, ShoppingBag } from 'lucide-react';
import type { AuthUser, MarketplaceSettings, Order } from '../types/marketplace';
import {
  ORDER_STATUS_META,
  formatDateFr,
  formatFcfa,
  formatPricePerKg,
  formatWeight,
} from '../utils/format';
import {
  buildGeneralInquiryUrl,
  buildOrderNegotiationUrl,
  formatPhoneDisplay,
} from '../utils/whatsapp';

import { EmailStatusBanner } from './EmailStatusBanner';
import { OrderTrackingPanel } from './OrderTrackingPanel';

interface BuyerSpaceViewProps {
  user: AuthUser;
  settings: MarketplaceSettings;
  orders: Order[];
  cartCount: number;
  onUserUpdated: (user: AuthUser) => void;
  onConfirmDelivery: (orderId: string) => Promise<void>;
  onToast: (message: string) => void;
  onBackToStorefront: () => void;
  onOpenCart: () => void;
  onLogout: () => void;
}

export function BuyerSpaceView({
  user,
  settings,
  orders,
  cartCount,
  onUserUpdated,
  onConfirmDelivery,
  onToast,
  onBackToStorefront,
  onOpenCart,
  onLogout,
}: BuyerSpaceViewProps) {
  const buyerTypeLabel =
    user.buyerType === 'commercant'
      ? 'Commerçant / Grossiste'
      : user.buyerType === 'restaurant'
      ? 'Restaurant / Cantine'
      : 'Particulier / Foyer';

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#F8F9F8] py-8 sm:py-12">
      <div className="mx-auto max-w-[1000px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-[#E2E5E2] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retour au marché</span>
            </button>
            <h1 className="mt-2 font-display text-3xl font-normal text-[#141916]">
              Mon espace acheteur
            </h1>
            <p className="mt-1 text-sm text-[#525C55]">
              {user.name} · {buyerTypeLabel} · {user.email}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Ouvrir mon panier ({cartCount})</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        <EmailStatusBanner
          user={user}
          onUserUpdated={onUserUpdated}
          onToast={onToast}
        />

        <section className="mt-6 grid gap-6 md:grid-cols-3">
          <div className="rounded-lg border border-[#E2E5E2] bg-white p-5 md:col-span-2">
            <h2 className="text-base font-semibold text-[#141916]">
              Mes demandes et négociations ({orders.length})
            </h2>
            <p className="mt-1 text-xs text-[#6E7871]">
              Suivez chaque étape de vos commandes en direct jusqu’à destination. Les accords tarifaires sont validés par notre équipe sur WhatsApp.
            </p>

            {orders.length === 0 ? (
              <div className="mt-6 rounded-md border border-dashed border-[#E2E5E2] bg-[#F8F9F8] px-5 py-10 text-center">
                <p className="text-sm font-medium text-[#141916]">
                  Aucune demande enregistrée pour le moment
                </p>
                <p className="mt-1 text-xs text-[#525C55]">
                  Ajoutez vos produits vivriers au panier puis transmettez votre demande à notre équipe.
                </p>
                <button
                  type="button"
                  onClick={onBackToStorefront}
                  className="mt-4 inline-flex min-h-[40px] items-center rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] cursor-pointer"
                >
                  Parcourir le marché
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {orders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const waPrimary = buildOrderNegotiationUrl(
                    settings.centralWhatsappNumber,
                    order
                  );
                  return (
                    <div
                      key={order.id}
                      className="rounded-md border border-[#E2E5E2] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-medium text-[#141916]">
                            #{order.reference}
                          </p>
                          <p className="text-[11px] text-[#6E7871]">
                            {formatDateFr(order.createdAt)} · {formatWeight(order.weightKgTotal)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex rounded border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 border-t border-[#EFF2F0] pt-3 text-xs text-[#525C55]">
                        {order.items.map((item) => (
                          <div
                            key={`${order.id}-${item.productId}-${item.variant}`}
                            className="flex justify-between gap-3"
                          >
                            <span className="truncate">
                              {item.quantity} × {item.title} ({item.variant}
                              {formatPricePerKg(item.unitPrice, item.weightKg)
                                ? ` · ${formatPricePerKg(item.unitPrice, item.weightKg)}`
                                : ''}
                              )
                            </span>
                            <span className="tabular-nums whitespace-nowrap text-[#141916]">
                              {formatFcfa(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <OrderTrackingPanel
                        order={order}
                        onConfirmReceipt={onConfirmDelivery}
                      />

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFF2F0] pt-3">
                        <div className="text-xs">
                          <span className="text-[#6E7871]">
                            {order.negotiatedTotal !== undefined
                              ? 'Montant négocié : '
                              : 'Total estimé : '}
                          </span>
                          <span className="font-semibold tabular-nums text-[#141916]">
                            {formatFcfa(order.negotiatedTotal ?? order.estimatedTotal)}
                          </span>
                        </div>
                        <a
                          href={waPrimary}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#16362A]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Discuter sur WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-5">
              <h2 className="text-sm font-semibold text-[#141916]">
                Besoin d’aide ? Écrivez-nous
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#525C55]">
                Besoin d’un tarif volume ou d’une livraison urgente ? Contactez directement notre équipe :
              </p>
              <div className="mt-4 space-y-2">
                <a
                  href={buildGeneralInquiryUrl(settings.centralWhatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-3 py-2 text-xs font-medium text-white hover:bg-[#16362A]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{formatPhoneDisplay(settings.centralWhatsappNumber)}</span>
                </a>
                {settings.secondaryWhatsappNumber ? (
                  <a
                    href={buildGeneralInquiryUrl(settings.secondaryWhatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md border border-[#1F4A3A] bg-white px-3 py-2 text-xs font-medium text-[#1F4A3A] hover:bg-[#F8F9F8]"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{formatPhoneDisplay(settings.secondaryWhatsappNumber)}</span>
                  </a>
                ) : null}
              </div>
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}
