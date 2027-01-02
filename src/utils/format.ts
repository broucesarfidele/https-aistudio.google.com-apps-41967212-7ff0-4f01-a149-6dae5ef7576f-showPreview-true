import type {
  DeliveryZone,
  MarketplaceState,
  OrderStatus,
  PriceTier,
  Product,
} from '../types/marketplace';
import { DEFAULT_HERO_COVER, INITIAL_MARKETPLACE_STATE } from '../data/seedData';

const STORAGE_KEY = 'agri-d-market-v1';

export function normalizePriceTiers(product: Partial<Product>): PriceTier[] {
  if (Array.isArray(product.priceTiers) && product.priceTiers.length > 0) {
    return [...product.priceTiers]
      .filter((t) => typeof t.price === 'number' && t.price > 0 && t.minQty >= 1)
      .sort((a, b) => a.minQty - b.minQty);
  }
  const basePrice = typeof product.price === 'number' ? product.price : 0;
  const tiers: PriceTier[] = [
    { id: 'tier-base', label: 'Détail', minQty: 1, price: basePrice },
  ];
  if (
    typeof product.wholesalePrice === 'number' &&
    product.wholesalePrice > 0 &&
    typeof product.wholesaleMinQty === 'number' &&
    product.wholesaleMinQty > 1 &&
    product.wholesalePrice !== basePrice
  ) {
    tiers.push({
      id: 'tier-bulk',
      label: 'Gros',
      minQty: product.wholesaleMinQty,
      price: product.wholesalePrice,
    });
  }
  return tiers;
}

export function formatFcfa(amount: number): string {
  const rounded = Math.round(amount);
  return `${new Intl.NumberFormat('fr-FR').format(rounded)} FCFA`;
}

export function getPricePerKg(price: number, weightKg: number): number | null {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(weightKg) || weightKg <= 0) {
    return null;
  }
  return Math.round(price / weightKg);
}

export function formatPricePerKg(price: number, weightKg: number): string | null {
  const perKg = getPricePerKg(price, weightKg);
  if (perKg === null) return null;
  return `${new Intl.NumberFormat('fr-FR').format(perKg)} FCFA / kg`;
}

// Alias used by whatsapp.ts helper
export const formatEuroLikeFcfa = formatFcfa;

export function formatWeight(kg: number): string {
  if (kg >= 1000) {
    return `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} t`;
  }
  return `${kg.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`;
}

export function formatDateFr(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function createOrderReference(existingCount: number): string {
  const number = 4081 + existingCount;
  return `AGD-${number}`;
}

export const DELIVERY_ZONE_META: Record<
  DeliveryZone,
  { label: string; delay: string; feeLabel: string }
> = {
  urbaine: {
    label: 'Zone urbaine',
    delay: '12 h – 24 h',
    feeLabel: '2 500 FCFA (offerte dès 150 000 FCFA)',
  },
  peripherie: {
    label: 'Périphérie / Banlieue',
    delay: '24 h – 36 h',
    feeLabel: '4 500 FCFA',
  },
  regionale: {
    label: 'Inter-villes / Régional',
    delay: '48 h – 72 h',
    feeLabel: '9 000 FCFA',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; textClass: string; bgClass: string }
> = {
  nouvelle: {
    label: 'Nouvelle demande',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50 border-amber-200',
  },
  negociation_whatsapp: {
    label: 'Négociation WhatsApp',
    textClass: 'text-[#1F4A3A]',
    bgClass: 'bg-[#EBF1EE] border-[#C8D8D0]',
  },
  confirmee: {
    label: 'Confirmée',
    textClass: 'text-sky-800',
    bgClass: 'bg-sky-50 border-sky-200',
  },
  en_livraison: {
    label: 'En livraison',
    textClass: 'text-slate-800',
    bgClass: 'bg-slate-100 border-slate-200',
  },
  livree: {
    label: 'Livrée',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50 border-emerald-200',
  },
  annulee: {
    label: 'Annulée',
    textClass: 'text-red-800',
    bgClass: 'bg-red-50 border-red-200',
  },
};

export function loadMarketplaceState(): MarketplaceState {
  if (typeof window === 'undefined') {
    return INITIAL_MARKETPLACE_STATE;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_MARKETPLACE_STATE;
    const parsed = JSON.parse(raw) as Partial<MarketplaceState>;
    if (
      !parsed.settings ||
      !Array.isArray(parsed.suppliers) ||
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.orders) ||
      !Array.isArray(parsed.cart)
    ) {
      return INITIAL_MARKETPLACE_STATE;
    }
    const savedPrimary = parsed.settings.centralWhatsappNumber;
    const migratedPrimary =
      !savedPrimary || savedPrimary === '2250700000000'
        ? INITIAL_MARKETPLACE_STATE.settings.centralWhatsappNumber
        : savedPrimary;
    return {
      settings: {
        ...INITIAL_MARKETPLACE_STATE.settings,
        ...parsed.settings,
        centralWhatsappNumber: migratedPrimary,
        secondaryWhatsappNumber:
          parsed.settings.secondaryWhatsappNumber ||
          INITIAL_MARKETPLACE_STATE.settings.secondaryWhatsappNumber,
        contactEmail:
          parsed.settings.contactEmail ||
          INITIAL_MARKETPLACE_STATE.settings.contactEmail,
        heroCover: {
          ...DEFAULT_HERO_COVER,
          ...(parsed.settings.heroCover ?? {}),
        },
      },
      suppliers:
        parsed.suppliers.length > 0
          ? parsed.suppliers
          : INITIAL_MARKETPLACE_STATE.suppliers,
      products: parsed.products.map((p) => ({
        ...p,
        priceTiers: normalizePriceTiers(p),
      })),
      orders: parsed.orders,
      cart: parsed.cart,
      activeSupplierFilter:
        typeof parsed.activeSupplierFilter === 'string'
          ? parsed.activeSupplierFilter
          : 'all',
    };
  } catch {
    return INITIAL_MARKETPLACE_STATE;
  }
}

export function saveMarketplaceState(state: MarketplaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
