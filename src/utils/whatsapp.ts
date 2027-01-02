import type { CustomerDetails, Order, Product } from '../types/marketplace';
import { formatEuroLikeFcfa, formatWeight } from './format';

export function sanitizeWhatsappNumber(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export function normalizeIvoryCoastPhone(raw: string): string {
  let digits = sanitizeWhatsappNumber(raw);
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && /^(01|05|07)/.test(digits)) {
    digits = `225${digits}`;
  }
  return digits.length >= 8 ? digits : '';
}

export function formatPhoneDisplay(raw: string): string {
  const digits = normalizeIvoryCoastPhone(raw) || sanitizeWhatsappNumber(raw);
  if (digits.startsWith('225') && digits.length === 13) {
    const local = digits.slice(3);
    return `+225 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }
  return digits ? `+${digits}` : raw;
}

export function buildWhatsappUrl(centralNumber: string, message: string): string {
  const digits = normalizeIvoryCoastPhone(centralNumber) || sanitizeWhatsappNumber(centralNumber) || '2250140393856';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildUserReminderWhatsappUrl(phone: string, message: string): string | null {
  const digits = normalizeIvoryCoastPhone(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function formatReminderMessage(
  template: string,
  user: { name: string; role: string },
  siteUrl = 'https://agridmarket.com'
): string {
  const fullName = user.name.trim() || 'client';
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const roleLabel = user.role === 'seller' ? 'vendeur' : 'acheteur';
  return template
    .replace(/\{nom_complet\}/gi, fullName)
    .replace(/\{nom\}/gi, firstName)
    .replace(/\{role\}/gi, roleLabel)
    .replace(/\{site\}/gi, siteUrl);
}

export function buildGeneralInquiryUrl(centralNumber: string): string {
  const message = [
    'Bonjour l’équipe AGRI-D MARKET,',
    'Je souhaite obtenir un tarif et vérifier la disponibilité de produits vivriers.',
  ].join('\n');
  return buildWhatsappUrl(centralNumber, message);
}

export function getActivePriceTier(product: Product, quantity: number) {
  const sorted = [...(product.priceTiers ?? [])]
    .filter((t) => t.price > 0 && t.minQty >= 1)
    .sort((a, b) => a.minQty - b.minQty);

  if (sorted.length === 0) {
    return {
      id: 'fallback',
      label: quantity >= product.wholesaleMinQty ? 'Gros' : 'Détail',
      minQty: quantity >= product.wholesaleMinQty ? product.wholesaleMinQty : 1,
      price: quantity >= product.wholesaleMinQty ? product.wholesalePrice : product.price,
    };
  }

  let matched = sorted[0];
  for (const tier of sorted) {
    if (quantity >= tier.minQty) {
      matched = tier;
    }
  }
  return matched;
}

export function buildProductNegotiationUrl(
  centralNumber: string,
  product: Product,
  variant: string,
  quantity: number
): string {
  const activeTier = getActivePriceTier(product, quantity);
  const effectiveUnit = activeTier.price;
  const lineTotal = effectiveUnit * quantity;
  const totalWeight = product.weightKg * quantity;
  const message = [
    'Bonjour l’équipe AGRI-D MARKET,',
    'Je souhaite négocier le marché suivant :',
    `• Produit : ${product.title}`,
    `• Format / Qualité : ${variant}`,
    `• Conditionnement : ${product.unitLabel}`,
    `• Palier : ${activeTier.label} (dès ${activeTier.minQty} u.)`,
    `• Quantité : ${quantity} (≈ ${formatWeight(totalWeight)})`,
    `• Tarif indicatif : ${formatEuroLikeFcfa(lineTotal)} (${formatEuroLikeFcfa(effectiveUnit)} / unité)`,
    '',
    'Merci de me confirmer le meilleur prix livré et le délai.',
  ].join('\n');
  return buildWhatsappUrl(centralNumber, message);
}

export function buildOrderNegotiationUrl(centralNumber: string, order: Order): string {
  const lines = order.items.map(
    (item) =>
      `• ${item.quantity} × ${item.title} (${item.variant}, ${item.unitLabel}) — ${formatEuroLikeFcfa(
        item.unitPrice * item.quantity
      )}`
  );

  const buyerTypeLabel =
    order.customer.buyerType === 'commercant'
      ? 'Commerçant / Grossiste'
      : order.customer.buyerType === 'restaurant'
      ? 'Restaurant / Cantine'
      : 'Particulier / Foyer';

  const message = [
    `Bonjour l’équipe AGRI-D MARKET,`,
    `Nouvelle demande de marché — Réf. #${order.reference}`,
    '',
    ...lines,
    '',
    `Poids estimé : ${formatWeight(order.weightKgTotal)}`,
    `Total indicatif : ${formatEuroLikeFcfa(order.estimatedTotal)} (livraison estimée incluse)`,
    `Profil acheteur : ${buyerTypeLabel}`,
    `Client : ${order.customer.fullName} (${order.customer.phone})`,
    `Zone / Adresse : ${order.customer.address}, ${order.customer.city}`,
    order.customer.note ? `Précisions : ${order.customer.note}` : '',
    '',
    'Je reste disponible sur ce chat pour finaliser la négociation.',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  return buildWhatsappUrl(centralNumber, message);
}

export function buildSellerSubmissionUrl(
  centralNumber: string,
  payload: {
    supplierName: string;
    supplierPhone: string;
    zone: string;
    productTitle: string;
    unitLabel: string;
    quantity: number;
    floorPrice: number;
  }
): string {
  const message = [
    'Bonjour l’équipe AGRI-D MARKET,',
    'Je soumets un nouveau lot vivrier à commercialiser :',
    `• Produit : ${payload.productTitle}`,
    `• Conditionnement : ${payload.unitLabel}`,
    `• Stock disponible : ${payload.quantity} unités`,
    `• Prix plancher fournisseur : ${formatEuroLikeFcfa(payload.floorPrice)} / unité`,
    `• Zone de collecte : ${payload.zone}`,
    `• Contact fournisseur : ${payload.supplierName} (${payload.supplierPhone})`,
    '',
    'Merci de valider ce lot et de lancer la mise en marché.',
  ].join('\n');
  return buildWhatsappUrl(centralNumber, message);
}

export function buildTeamBuyerFollowUpUrl(
  buyerPhone: string,
  order: Order
): string {
  const finalAmount = order.negotiatedTotal ?? order.estimatedTotal;
  const message = [
    `Bonjour ${order.customer.fullName},`,
    `Ici l’équipe AGRI-D MARKET concernant votre demande #${order.reference}.`,
    `Nous confirmons la disponibilité de vos produits (${formatWeight(order.weightKgTotal)}).`,
    `Montant final proposé : ${formatEuroLikeFcfa(finalAmount)}.`,
    'Souhaitez-vous valider la livraison ?',
  ].join('\n');
  return buildWhatsappUrl(buyerPhone, message);
}

export function getUnitPriceForQuantity(product: Product, quantity: number): number {
  return getActivePriceTier(product, quantity).price;
}

export function getDeliveryFeeForZone(
  zone: CustomerDetails['deliveryZone'],
  subtotal: number,
  freeThreshold: number
): number {
  if (subtotal <= 0) return 0;
  if (zone === 'urbaine' && subtotal >= freeThreshold) return 0;
  if (zone === 'urbaine') return 2500;
  if (zone === 'peripherie') return 4500;
  return 9000;
}
