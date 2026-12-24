export type ProductCategory =
  | 'Céréales'
  | 'Tubercules'
  | 'Légumes'
  | 'Légumineuses'
  | 'Huiles & Épices';

export type OrderStatus =
  | 'nouvelle'
  | 'negociation_whatsapp'
  | 'confirmee'
  | 'en_livraison'
  | 'livree'
  | 'annulee';

export type DeliveryZone = 'urbaine' | 'peripherie' | 'regionale';

export type BuyerType = 'particulier' | 'commercant' | 'restaurant';

export type ApprovalStatus = 'approuve' | 'en_attente' | 'pause';

/**
 * Supplier/cooperative record.
 * IMPORTANT: `internalName` and `internalPhone` are strictly confidential
 * and MUST NEVER be displayed on the buyer-facing storefront so the
 * AGRI-D MARKET team retains exclusive control of market negotiation.
 */
export interface SupplierZone {
  id: string;
  zoneLabel: string; // Public anonymized label e.g. "Zone Korhogo · Coopérative vérifiée"
  city: string;
  region: string;
  specialty: ProductCategory;
  deliveryDelay: string;
  summary: string;
  // Team-only fields
  internalName: string;
  internalPhone: string;
}

export interface PriceTier {
  id: string;
  label: string; // e.g. "Détail", "Demi-gros", "Gros"
  minQty: number;
  price: number; // Unit price (FCFA)
}

export interface Product {
  id: string;
  supplierId: string;
  title: string;
  category: ProductCategory;
  unitLabel: string; // e.g. "Sac 25 kg", "Régime", "Panier 10 kg"
  weightKg: number;
  price: number; // Public base unit price (synced to lowest minQty tier)
  wholesalePrice: number; // Indicative bulk price (synced for compatibility)
  wholesaleMinQty: number; // Qty threshold for bulk tier
  priceTiers: PriceTier[]; // Editable dynamic price tiers (add / edit / delete)
  floorPrice: number; // Confidential supplier floor cost (team-only)
  minOrderQty: number;
  stock: number;
  imageUrl: string;
  imageAlt: string;
  description: string;
  originNote: string;
  conservation: string;
  variants: string[];
  tag?: string;
  approvalStatus: ApprovalStatus;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  variant: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  supplierId: string;
  title: string;
  variant: string;
  unitLabel: string;
  unitPrice: number;
  floorPrice: number;
  weightKg: number;
  quantity: number;
  imageUrl: string;
}

export interface CustomerDetails {
  fullName: string;
  phone: string;
  buyerType: BuyerType;
  address: string;
  city: string;
  deliveryZone: DeliveryZone;
  note?: string;
}

export interface Order {
  id: string;
  reference: string;
  createdAt: string;
  status: OrderStatus;
  customer: CustomerDetails;
  items: OrderItem[];
  weightKgTotal: number;
  subtotal: number;
  shippingEstimate: number;
  estimatedTotal: number;
  negotiatedTotal?: number; // Final price confirmed by AGRI-D team via WhatsApp
  teamNote?: string;
}

export type HeroCoverLayout = 'collage' | 'single';

export interface HeroCoverConfig {
  layout: HeroCoverLayout;
  eyebrow: string;
  title: string;
  subtitle: string;
  mainImageUrl: string;
  topRightImageUrl: string;
  bottomRightImageUrl: string;
}

export interface MarketplaceSettings {
  brandName: string;
  centralWhatsappNumber: string; // Primary WhatsApp desk e.g. "2250140393856"
  secondaryWhatsappNumber: string; // Secondary WhatsApp line e.g. "2250584652968"
  contactEmail: string; // Official email e.g. "favorcompanies@gmail.com"
  teamDisplayName: string;
  freeShippingThreshold: number;
  currencyCode: 'FCFA';
  heroCover: HeroCoverConfig;
}

export interface MarketplaceState {
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
  orders: Order[];
  cart: CartItem[];
  activeSupplierFilter: string; // 'all' or supplier id
}
