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

export type UserRole = 'admin' | 'buyer' | 'seller';

export type TeamPermissionKey =
  | 'products'
  | 'orders'
  | 'cover'
  | 'users'
  | 'emails'
  | 'costs';

export type TeamPermissions = Record<TeamPermissionKey, boolean>;

export const TEAM_PERMISSION_KEYS: TeamPermissionKey[] = [
  'products',
  'orders',
  'cover',
  'users',
  'emails',
  'costs',
];

export const DEFAULT_COLLABORATOR_PERMISSIONS: TeamPermissions = {
  products: true,
  orders: true,
  cover: false,
  users: false,
  emails: false,
  costs: false,
};

export const OWNER_PERMISSIONS: TeamPermissions = {
  products: true,
  orders: true,
  cover: true,
  users: true,
  emails: true,
  costs: true,
};

export const TEAM_PERMISSION_META: {
  key: TeamPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'products',
    label: 'Catalogue produits',
    description: 'Voir, créer, modifier, valider et ajuster le stock des produits.',
  },
  {
    key: 'orders',
    label: 'Négociations & commandes',
    description: 'Suivre les demandes clients, négocier sur WhatsApp et changer le statut.',
  },
  {
    key: 'cover',
    label: 'Couverture du site',
    description: 'Modifier la bannière et les textes d’accueil (sans toucher aux numéros WhatsApp).',
  },
  {
    key: 'users',
    label: 'Utilisateurs (sans suppression)',
    description: 'Consulter, modifier ou suspendre les comptes acheteurs et vendeurs.',
  },
  {
    key: 'emails',
    label: 'E-mails & relances',
    description: 'Gérer les modèles d’e-mails et consulter le journal des envois.',
  },
  {
    key: 'costs',
    label: 'Coûts, marges & fournisseurs',
    description: 'Donnée sensible : prix planchers, marges brutes et coordonnées fournisseurs.',
  },
];

export interface TeamPolePreset {
  id: 'team-direction' | 'team-logistique' | 'team-nego';
  label: string;
  shortLabel: string;
  summary: string;
  permissions: TeamPermissions;
}

export const TEAM_POLE_PRESETS: TeamPolePreset[] = [
  {
    id: 'team-direction',
    label: 'Direction & Stratégie',
    shortLabel: 'Direction & Stratégie',
    summary:
      'Accès opérationnel complet (y compris coûts, marges et e-mails). La gestion des équipes, numéros WhatsApp officiels, zones fournisseurs, export et suppression de comptes restent réservés aux Propriétaires.',
    permissions: {
      products: true,
      orders: true,
      cover: true,
      users: true,
      emails: true,
      costs: true,
    },
  },
  {
    id: 'team-logistique',
    label: 'Approvisionnement & Logistique',
    shortLabel: 'Approvisionnement & Logistique',
    summary:
      'Catalogue produits et suivi des commandes/livraisons. Coûts planchers et contacts fournisseurs décochés par défaut (à activer seulement pour le responsable si besoin).',
    permissions: {
      products: true,
      orders: true,
      cover: false,
      users: false,
      emails: false,
      costs: false,
    },
  },
  {
    id: 'team-nego',
    label: 'Cellule Négociation WhatsApp',
    shortLabel: 'Cellule Négociation WhatsApp',
    summary:
      'Négociations, commandes et fiches clients (sans suppression). Aucun accès aux prix planchers, marges, contacts fournisseurs ni réglages du site.',
    permissions: {
      products: false,
      orders: true,
      cover: false,
      users: true,
      emails: false,
      costs: false,
    },
  },
];

export function matchPolePreset(team?: { id: string; name: string }): TeamPolePreset | undefined {
  if (!team) return undefined;
  const byId = TEAM_POLE_PRESETS.find((p) => p.id === team.id);
  if (byId) return byId;
  const lower = team.name.toLowerCase();
  if (lower.includes('direction') || lower.includes('strat')) {
    return TEAM_POLE_PRESETS.find((p) => p.id === 'team-direction');
  }
  if (lower.includes('appro') || lower.includes('logistiq') || lower.includes('collecte')) {
    return TEAM_POLE_PRESETS.find((p) => p.id === 'team-logistique');
  }
  if (lower.includes('nego') || lower.includes('négo') || lower.includes('whatsapp')) {
    return TEAM_POLE_PRESETS.find((p) => p.id === 'team-nego');
  }
  return undefined;
}

export interface TeamGroup {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  buyerType?: BuyerType;
  zoneId?: string;
  teamId?: string;
  position?: string;
  permissions?: TeamPermissions;
  isOwner?: boolean;
  isActive?: boolean;
  emailVerified?: boolean;
  emailOptIn?: boolean;
  lastReminderSentAt?: string;
  createdAt: string;
  isEnvAdmin?: boolean;
}

export interface AuthStatus {
  adminConfigured: boolean;
  canClaimAdmin: boolean;
  envPasscodeEnabled: boolean;
  emailConfigured: boolean;
}

export type EmailProviderKind = 'resend' | 'smtp' | 'none';
export type EmailAudience = 'all' | 'buyers' | 'sellers' | 'team' | 'unverified' | 'inactive_14d';

export interface EmailAutomationSettings {
  welcomeEnabled: boolean;
  transactionalEnabled: boolean;
  reminderEnabled: boolean;
  reminderIntervalDays: number;
  buyerReminderSubject: string;
  buyerReminderMessage: string;
  sellerReminderSubject: string;
  sellerReminderMessage: string;
}

export interface EmailLogEntry {
  id: string;
  type:
    | 'welcome_verification'
    | 'verification_resend'
    | 'password_reset'
    | 'order_confirmation'
    | 'order_status'
    | 'product_status'
    | 'auto_reminder'
    | 'campaign';
  recipientEmail: string;
  recipientName: string;
  subject: string;
  status: 'envoye' | 'simule' | 'erreur';
  provider: EmailProviderKind;
  error?: string;
  createdAt: string;
}

export interface EmailOverviewData {
  configured: boolean;
  provider: EmailProviderKind;
  fromAddress: string;
  automation: EmailAutomationSettings;
  stats: {
    totalRecipients: number;
    verifiedCount: number;
    unverifiedCount: number;
    optedInCount: number;
    buyersOptInCount: number;
    sellersOptInCount: number;
    sentCount: number;
    simulatedCount: number;
    errorCount: number;
  };
  logs: EmailLogEntry[];
}

export interface AdminStats {
  buyerCount: number;
  sellerCount: number;
  teamCount: number;
  totalOrders: number;
  activeNegotiations: number;
  confirmedRevenue: number;
  grossMarginEstimate: number;
  pendingProductsCount: number;
}

export interface AdminOverviewData {
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
  orders: Order[];
  teams: TeamGroup[];
  teamMembers: AuthUser[];
  stats: AdminStats;
}

export interface Product {
  id: string;
  supplierId: string;
  ownerUserId?: string; // Seller user id when submitted by a seller account
  title: string;
  category: ProductCategory;
  unitLabel: string; // e.g. "Sac 25 kg", "Régime", "Panier 10 kg"
  weightKg: number;
  price: number; // Public base unit price (synced to lowest minQty tier)
  wholesalePrice: number; // Indicative bulk price (synced for compatibility)
  wholesaleMinQty: number; // Qty threshold for bulk tier
  priceTiers: PriceTier[]; // Editable dynamic price tiers (add / edit / delete)
  floorPrice: number; // Confidential supplier floor cost (team-only & submitting seller)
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

export interface OrderTrackingEvent {
  id: string;
  label: string;
  location?: string;
  note?: string;
  timestamp: string;
}

export interface OrderTracking {
  currentLocation?: string;
  estimatedDelivery?: string;
  carrierName?: string;
  carrierPhone?: string;
  events: OrderTrackingEvent[];
  buyerConfirmedAt?: string;
  updatedAt?: string;
}

export interface Order {
  id: string;
  reference: string;
  customerUserId?: string;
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
  tracking?: OrderTracking; // Buyer-visible delivery tracking (never contains supplier PII)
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
  autoRotate?: boolean;
  rotationIntervalSec?: number;
  rotateWithProducts?: boolean;
}

export interface MarketplaceSettings {
  brandName: string;
  centralWhatsappNumber: string; // Primary WhatsApp desk e.g. "2250140393856"
  secondaryWhatsappNumber: string; // Secondary WhatsApp line e.g. "2250584652968"
  contactEmail: string; // Official email e.g. "favorcompanies@gmail.com"
  teamDisplayName: string;
  freeShippingThreshold: number;
  currencyCode: 'FCFA';
  footerTagline?: string;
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
