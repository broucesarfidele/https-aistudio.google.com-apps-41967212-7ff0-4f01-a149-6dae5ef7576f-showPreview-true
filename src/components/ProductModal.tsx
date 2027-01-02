import { useEffect, useState } from 'react';
import { MessageCircle, Minus, Pencil, Plus, ShoppingBag, X } from 'lucide-react';
import type { MarketplaceSettings, Product, SupplierZone } from '../types/marketplace';
import {
  formatFcfa,
  formatPricePerKg,
  formatWeight,
  normalizePriceTiers,
} from '../utils/format';
import {
  buildProductNegotiationUrl,
  getActivePriceTier,
} from '../utils/whatsapp';
import { ArtisanImage } from './ArtisanImage';

interface ProductModalProps {
  settings: MarketplaceSettings;
  product: Product | null;
  supplier: SupplierZone | undefined;
  isAdmin?: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => void;
  onFilterBySupplier: (supplierId: string) => void;
  onEditProduct?: (product: Product) => void;
}

export function ProductModal({
  settings,
  product,
  supplier,
  isAdmin = false,
  onClose,
  onAddToCart,
  onFilterBySupplier,
  onEditProduct,
}: ProductModalProps) {
  const [selectedVariant, setSelectedVariant] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0] ?? product.unitLabel);
      setQuantity(Math.max(1, product.minOrderQty));
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const maxQty = Math.max(product.stock, 0);
  const isOutOfStock = maxQty <= 0;
  const tiers = normalizePriceTiers(product);
  const activeTier = getActivePriceTier(product, quantity);
  const effectiveUnitPrice = activeTier.price;
  const activePricePerKg = formatPricePerKg(effectiveUnitPrice, product.weightKg);
  const isDiscountTier = tiers.length > 1 && activeTier.minQty > tiers[0].minQty;
  const totalWeight = product.weightKg * quantity;
  const negotiateUrl = buildProductNegotiationUrl(
    settings.centralWhatsappNumber,
    product,
    selectedVariant || product.unitLabel,
    quantity
  );

  const handleConfirmAdd = () => {
    if (isOutOfStock) return;
    onAddToCart(product, selectedVariant || product.unitLabel, Math.min(quantity, maxQty));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 inline-flex h-[42px] w-[42px] items-center justify-center rounded-md border border-[#E2E5E2] bg-white/95 text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
          aria-label="Fermer la fiche produit"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="grid md:grid-cols-12">
          <div className="bg-[#EFF2F0] md:col-span-6">
            <div className="aspect-[4/3] h-full w-full md:aspect-auto md:min-h-[480px]">
              <ArtisanImage
                src={product.imageUrl}
                alt={product.imageAlt || product.title}
                title={product.title}
                category={product.category}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="flex flex-col p-6 sm:p-8 md:col-span-6">
            <div className="flex items-center gap-1.5 text-xs text-[#525C55] pr-10">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              {supplier ? (
                <button
                  type="button"
                  onClick={() => {
                    onFilterBySupplier(supplier.id);
                    onClose();
                  }}
                  className="hover:text-[#1F4A3A] hover:underline cursor-pointer"
                >
                  {supplier.zoneLabel}
                </button>
              ) : (
                <span>Bassin vérifié</span>
              )}
            </div>

            <h2
              id="pdp-title"
              className="mt-3 font-display text-2xl font-normal leading-tight text-[#141916] sm:text-3xl"
            >
              {product.title}
            </h2>

            <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="text-xl font-semibold tabular-nums text-[#141916]">
                {formatFcfa(effectiveUnitPrice)}
              </span>
              <span className="text-xs text-[#525C55]">/ {product.unitLabel}</span>
              {isDiscountTier ? (
                <span className="text-xs font-medium text-[#1F4A3A]">
                  Palier « {activeTier.label} » appliqué
                </span>
              ) : null}
            </div>

            {activePricePerKg ? (
              <p className="mt-2 inline-flex self-start items-center rounded border border-[#C8D8D0] bg-[#EBF1EE] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#1F4A3A]">
                Soit {activePricePerKg}
              </p>
            ) : null}

            {/* Dynamic Price Tiers Grid — clickable to jump quantity to that tier */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {tiers.map((tier) => {
                const isActive = activeTier.id === tier.id;
                const disabledTier = maxQty > 0 && tier.minQty > maxQty;
                const tierPricePerKg = formatPricePerKg(tier.price, product.weightKg);
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={disabledTier}
                    onClick={() => setQuantity(Math.min(maxQty, Math.max(1, tier.minQty)))}
                    className={`rounded-md border px-3 py-2 text-left text-xs transition-colors disabled:opacity-45 cursor-pointer ${
                      isActive
                        ? 'border-[#1F4A3A] bg-[#EBF1EE]'
                        : 'border-[#E2E5E2] bg-[#F8F9F8] hover:border-[#141916]'
                    }`}
                  >
                    <p
                      className={`font-medium truncate ${
                        isActive ? 'text-[#1F4A3A]' : 'text-[#525C55]'
                      }`}
                    >
                      {tier.label} (dès {tier.minQty})
                    </p>
                    <p
                      className={`mt-0.5 font-mono font-semibold tabular-nums ${
                        isActive ? 'text-[#1F4A3A]' : 'text-[#141916]'
                      }`}
                    >
                      {formatFcfa(tier.price)}
                    </p>
                    {tierPricePerKg ? (
                      <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[#1F4A3A]">
                        {tierPricePerKg}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#525C55]">
              {product.description}
            </p>

            {/* Variant Selector */}
            {product.variants.length > 0 ? (
              <div className="mt-5">
                <span className="block text-xs font-medium text-[#141916]">
                  Format / Qualité
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const active = selectedVariant === variant;
                    return (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`min-h-[38px] rounded-md border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1F4A3A] bg-[#EBF1EE] text-[#1F4A3A]'
                            : 'border-[#E2E5E2] bg-white text-[#525C55] hover:border-[#141916] hover:text-[#141916]'
                        }`}
                      >
                        {variant}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Quantity + Primary Add CTA */}
            <div className="mt-5">
              <span className="block text-xs font-medium text-[#141916]">
                Choisir la quantité
              </span>
              <div className="mt-2 flex items-stretch gap-3">
                <div className="flex items-center rounded-md border border-[#E2E5E2] bg-white">
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity <= Math.max(1, product.minOrderQty)}
                    onClick={() =>
                      setQuantity((q) => Math.max(Math.max(1, product.minOrderQty), q - 1))
                    }
                    className="inline-flex h-12 w-12 items-center justify-center text-[#141916] hover:bg-[#EFF2F0] disabled:opacity-40 cursor-pointer"
                    aria-label="Réduire la quantité"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums text-[#141916]">
                    {isOutOfStock ? 0 : quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="inline-flex h-12 w-12 items-center justify-center text-[#141916] hover:bg-[#EFF2F0] disabled:opacity-40 cursor-pointer"
                    aria-label="Augmenter la quantité"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={handleConfirmAdd}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#16362A] disabled:cursor-not-allowed disabled:bg-[#B9C0BC] cursor-pointer"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {isOutOfStock
                      ? 'Rupture'
                      : `Ajouter · ${formatFcfa(effectiveUnitPrice * quantity)}`}
                  </span>
                </button>
              </div>
            </div>

            {/* Centralized WhatsApp Negotiation Action */}
            <a
              href={negotiateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#1F4A3A]/35 bg-[#F8F9F8] px-4 py-2 text-sm font-medium text-[#1F4A3A] transition-colors hover:border-[#1F4A3A] hover:bg-[#EBF1EE]"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Discuter du prix sur WhatsApp</span>
            </a>

            {isAdmin && onEditProduct ? (
              <button
                type="button"
                onClick={() => {
                  const current = product;
                  onClose();
                  onEditProduct(current);
                }}
                className="mt-2.5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#141916] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2A332D] cursor-pointer"
              >
                <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Modifier ce produit</span>
              </button>
            ) : null}

            {/* Specs */}
            <dl className="mt-6 divide-y divide-[#E2E5E2] border-t border-b border-[#E2E5E2] text-xs">
              {activePricePerKg ? (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[#6E7871]">Prix au kilo ({activeTier.label})</dt>
                  <dd className="text-right font-semibold tabular-nums text-[#1F4A3A]">
                    {activePricePerKg}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E7871]">
                  Poids total ({quantity} {quantity > 1 ? 'lots' : 'lot'})
                </dt>
                <dd className="text-right font-medium tabular-nums text-[#141916]">
                  {formatWeight(totalWeight)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E7871]">Origine vérifiée</dt>
                <dd className="text-right font-medium text-[#141916]">{product.originNote}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E7871]">Conservation</dt>
                <dd className="text-right font-medium text-[#141916]">
                  {product.conservation}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E7871]">Stock disponible</dt>
                <dd className="text-right font-medium tabular-nums text-[#141916]">
                  {isOutOfStock ? 'Rupture' : `${product.stock} lots en stock`}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
