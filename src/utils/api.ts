import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, OperationType, handleFirestoreError } from '../firebase';
import { ensureStoredImageUrl } from './mediaStore';
import { INITIAL_MARKETPLACE_STATE } from '../data/seedData';
import { TEAM_PERMISSION_KEYS } from '../types/marketplace';
import type {
  AdminOverviewData,
  AdminStats,
  ApprovalStatus,
  AuthStatus,
  AuthUser,
  BuyerType,
  CustomerDetails,
  DeliveryZone,
  EmailAudience,
  EmailAutomationSettings,
  EmailLogEntry,
  EmailOverviewData,
  EmailProviderKind,
  HeroCoverConfig,
  MarketplaceSettings,
  Order,
  OrderItem,
  OrderStatus,
  OrderTracking,
  OrderTrackingEvent,
  PriceTier,
  Product,
  ProductCategory,
  SupplierZone,
  TeamGroup,
  TeamPermissionKey,
  TeamPermissions,
  UserRole,
} from '../types/marketplace';

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'broucesarfidele@gmail.com',
  'favorcompanies@gmail.com',
];

const DEFAULT_EMAIL_AUTOMATION: EmailAutomationSettings = {
  welcomeEnabled: true,
  transactionalEnabled: true,
  reminderEnabled: false,
  reminderIntervalDays: 14,
  buyerReminderSubject: 'Vos produits vivriers négociés vous attendent sur AGRI-D MARKET',
  buyerReminderMessage:
    'Bonjour,\n\nNotre équipe AGRI-D MARKET reste à votre écoute pour négocier vos prochains approvisionnements en produits vivriers au meilleur tarif sur WhatsApp.\n\nComposez votre panier quand vous êtes prêt.',
  sellerReminderSubject: 'Publiez vos nouveaux lots sur AGRI-D MARKET',
  sellerReminderMessage:
    'Bonjour,\n\nDe nouveaux acheteurs recherchent des produits vivriers frais chaque semaine. Publiez vos disponibilités depuis votre espace vendeur et notre équipe s’occupe de la négociation.',
};

const DEFAULT_TEAMS: Omit<TeamGroup, 'createdAt'>[] = [
  {
    id: 'team-direction',
    name: 'Direction & Stratégie',
    description: 'Pilotage global du marché, tarifs et supervision des équipes.',
  },
  {
    id: 'team-nego',
    name: 'Cellule Négociation WhatsApp',
    description: 'Traitement centralisé des demandes acheteurs et offres vendeurs.',
  },
  {
    id: 'team-logistique',
    name: 'Approvisionnement & Logistique',
    description: 'Coordination des zones de collecte et suivi des livraisons.',
  },
];

// Kept for minimal compatibility with legacy imports
export function setAuthToken(_token: string | null): void {}
export function getAuthToken(): string | null {
  return null;
}

function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
  return `${prefix}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanNum(value: unknown, fallback = 0, min = 0, max = 1000000000): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeImageUrl(url: unknown): string {
  const s = cleanStr(url, 2000);
  if (!s) return INITIAL_MARKETPLACE_STATE.settings.heroCover.mainImageUrl;
  if (/^media:[a-zA-Z0-9_-]{1,128}$/.test(s)) {
    return s;
  }
  if (s.startsWith('data:')) {
    throw new Error(
      'Utilisez le bouton « Importer depuis mon appareil » pour optimiser automatiquement la photo avant enregistrement.'
    );
  }
  if (s.startsWith('/') || /^https?:\/\//i.test(s)) {
    return s;
  }
  throw new Error('L’adresse de l’image doit commencer par https://, / ou provenir de l’import photo.');
}

function normalizeEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 160) : '';
}

function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return BOOTSTRAPPED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

async function hashEmailKey(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toIsoDate(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function normalizePermissions(raw: unknown): TeamPermissions {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    products: src.products === true,
    orders: src.orders === true,
    cover: src.cover === true,
    users: src.users === true,
    emails: src.emails === true,
    costs: src.costs === true,
  };
}

export function isOwnerUser(user: AuthUser | null | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  return user.isOwner === true || isBootstrappedAdminEmail(user.email);
}

export function hasTeamPermission(
  user: AuthUser | null | undefined,
  perm: TeamPermissionKey
): boolean {
  if (!user || user.role !== 'admin' || user.isActive === false) return false;
  if (isOwnerUser(user)) return true;
  return user.permissions?.[perm] === true;
}

function sanitizePermissionsPayload(raw?: Partial<TeamPermissions>): TeamPermissions {
  const out: TeamPermissions = {
    products: false,
    orders: false,
    cover: false,
    users: false,
    emails: false,
    costs: false,
  };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of TEAM_PERMISSION_KEYS) {
    out[key] = raw[key] === true;
  }
  return out;
}

function mapUserDoc(id: string, data: Record<string, unknown>): AuthUser {
  const email = String(data.email ?? '');
  const role = (data.role === 'admin' || data.role === 'seller' ? data.role : 'buyer') as UserRole;
  const ownerFlag = role === 'admin' && isBootstrappedAdminEmail(email);
  const user: AuthUser = {
    id,
    name: String(data.name ?? ''),
    email,
    phone: String(data.phone ?? ''),
    role,
    isActive: data.isActive !== false,
    emailVerified: data.emailVerified === true,
    emailOptIn: data.emailOptIn !== false,
    createdAt: toIsoDate(data.createdAt),
    ...(role === 'admin' ? { isOwner: ownerFlag } : {}),
  };
  if (role === 'admin' && data.permissions && typeof data.permissions === 'object') {
    user.permissions = normalizePermissions(data.permissions);
  }
  if (typeof data.buyerType === 'string') user.buyerType = data.buyerType as BuyerType;
  if (typeof data.zoneId === 'string') user.zoneId = data.zoneId;
  if (typeof data.teamId === 'string') user.teamId = data.teamId;
  if (typeof data.position === 'string') user.position = data.position;
  if (typeof data.lastReminderSentAt === 'string') user.lastReminderSentAt = data.lastReminderSentAt;
  return user;
}

function mapSettingsDoc(data: Record<string, unknown>): MarketplaceSettings {
  const base = INITIAL_MARKETPLACE_STATE.settings;
  const hc = (data.heroCover ?? {}) as Record<string, unknown>;
  const heroCover: HeroCoverConfig = {
    layout: hc.layout === 'single' ? 'single' : 'collage',
    eyebrow: String(hc.eyebrow ?? base.heroCover.eyebrow),
    title: String(hc.title ?? base.heroCover.title),
    subtitle: String(hc.subtitle ?? base.heroCover.subtitle),
    mainImageUrl: String(hc.mainImageUrl ?? base.heroCover.mainImageUrl),
    topRightImageUrl: String(hc.topRightImageUrl ?? base.heroCover.topRightImageUrl),
    bottomRightImageUrl: String(hc.bottomRightImageUrl ?? base.heroCover.bottomRightImageUrl),
    autoRotate: typeof hc.autoRotate === 'boolean' ? hc.autoRotate : true,
    rotationIntervalSec:
      typeof hc.rotationIntervalSec === 'number'
        ? Math.min(15, Math.max(2, Math.round(hc.rotationIntervalSec)))
        : 5,
    rotateWithProducts:
      typeof hc.rotateWithProducts === 'boolean' ? hc.rotateWithProducts : true,
  };
  return {
    brandName: String(data.brandName ?? base.brandName),
    centralWhatsappNumber: String(data.centralWhatsappNumber ?? base.centralWhatsappNumber),
    secondaryWhatsappNumber: String(data.secondaryWhatsappNumber ?? base.secondaryWhatsappNumber),
    contactEmail: String(data.contactEmail ?? base.contactEmail),
    teamDisplayName: String(data.teamDisplayName ?? base.teamDisplayName),
    freeShippingThreshold: Number(data.freeShippingThreshold ?? base.freeShippingThreshold),
    currencyCode: 'FCFA',
    footerTagline: typeof data.footerTagline === 'string' ? data.footerTagline : undefined,
    heroCover,
  };
}

function mapSupplierPublic(id: string, data: Record<string, unknown>): SupplierZone {
  return {
    id,
    zoneLabel: String(data.zoneLabel ?? ''),
    city: String(data.city ?? ''),
    region: String(data.region ?? ''),
    specialty: String(data.specialty ?? 'Céréales') as ProductCategory,
    deliveryDelay: String(data.deliveryDelay ?? '24 h – 48 h'),
    summary: String(data.summary ?? ''),
    internalName: '',
    internalPhone: '',
  };
}

function mapProduct(
  id: string,
  data: Record<string, unknown>,
  floorPrice = 0
): Product {
  const tiers = Array.isArray(data.priceTiers) ? (data.priceTiers as PriceTier[]) : [];
  const variants = Array.isArray(data.variants) ? (data.variants as string[]) : ['Standard'];
  return {
    id,
    supplierId: String(data.supplierId ?? ''),
    ownerUserId: typeof data.ownerUserId === 'string' ? data.ownerUserId : undefined,
    title: String(data.title ?? ''),
    category: String(data.category ?? 'Céréales') as ProductCategory,
    unitLabel: String(data.unitLabel ?? 'Unité'),
    weightKg: Number(data.weightKg ?? 1),
    price: Number(data.price ?? 0),
    wholesalePrice: Number(data.wholesalePrice ?? 0),
    wholesaleMinQty: Number(data.wholesaleMinQty ?? 5),
    priceTiers: tiers.length > 0 ? tiers : [{ id: 't-1', label: 'Détail', minQty: 1, price: Number(data.price ?? 0) }],
    floorPrice,
    minOrderQty: Number(data.minOrderQty ?? 1),
    stock: Number(data.stock ?? 0),
    imageUrl: String(data.imageUrl ?? INITIAL_MARKETPLACE_STATE.settings.heroCover.mainImageUrl),
    imageAlt: String(data.imageAlt ?? data.title ?? ''),
    description: String(data.description ?? ''),
    originNote: String(data.originNote ?? ''),
    conservation: String(data.conservation ?? ''),
    variants: variants.length > 0 ? variants : ['Standard'],
    tag: typeof data.tag === 'string' ? data.tag : undefined,
    approvalStatus: (data.approvalStatus === 'en_attente' || data.approvalStatus === 'pause'
      ? data.approvalStatus
      : 'approuve') as ApprovalStatus,
    createdAt: toIsoDate(data.createdAt),
  };
}

function mapTracking(raw: unknown): OrderTracking | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const t = raw as Record<string, unknown>;
  const eventsRaw = Array.isArray(t.events) ? t.events : [];
  const events: OrderTrackingEvent[] = eventsRaw
    .filter((ev): ev is Record<string, unknown> => Boolean(ev && typeof ev === 'object'))
    .slice(0, 30)
    .map((ev, idx) => ({
      id: cleanStr(ev.id, 64) || `ev_${idx}`,
      label: cleanStr(ev.label, 140),
      location: cleanStr(ev.location, 120) || undefined,
      note: cleanStr(ev.note, 300) || undefined,
      timestamp: typeof ev.timestamp === 'string' && ev.timestamp ? ev.timestamp : new Date().toISOString(),
    }))
    .filter((ev) => Boolean(ev.label));
  return {
    currentLocation: cleanStr(t.currentLocation, 160) || undefined,
    estimatedDelivery: cleanStr(t.estimatedDelivery, 120) || undefined,
    carrierName: cleanStr(t.carrierName, 100) || undefined,
    carrierPhone: cleanStr(t.carrierPhone, 40) || undefined,
    events,
    buyerConfirmedAt: cleanStr(t.buyerConfirmedAt, 60) || undefined,
    updatedAt: cleanStr(t.updatedAt, 60) || undefined,
  };
}

function sanitizeTrackingForFirestore(tracking: OrderTracking): Record<string, unknown> {
  const cleanEvents = (Array.isArray(tracking.events) ? tracking.events : [])
    .slice(-30)
    .map((ev) =>
      stripUndefined({
        id: cleanStr(ev.id, 64) || makeId('ev'),
        label: cleanStr(ev.label, 140),
        location: cleanStr(ev.location, 120) || undefined,
        note: cleanStr(ev.note, 300) || undefined,
        timestamp: cleanStr(ev.timestamp, 60) || new Date().toISOString(),
      })
    )
    .filter((ev) => Boolean(ev.label));

  return stripUndefined({
    currentLocation: cleanStr(tracking.currentLocation, 160) || undefined,
    estimatedDelivery: cleanStr(tracking.estimatedDelivery, 120) || undefined,
    carrierName: cleanStr(tracking.carrierName, 100) || undefined,
    carrierPhone: cleanStr(tracking.carrierPhone, 40) || undefined,
    events: cleanEvents,
    buyerConfirmedAt: cleanStr(tracking.buyerConfirmedAt, 60) || undefined,
    updatedAt: new Date().toISOString(),
  });
}

function mapOrder(id: string, data: Record<string, unknown>): Order {
  const c = (data.customer ?? {}) as Record<string, unknown>;
  const customer: CustomerDetails = {
    fullName: String(c.fullName ?? ''),
    phone: String(c.phone ?? ''),
    buyerType: (c.buyerType === 'commercant' || c.buyerType === 'restaurant' ? c.buyerType : 'particulier') as BuyerType,
    address: String(c.address ?? ''),
    city: String(c.city ?? ''),
    deliveryZone: (c.deliveryZone === 'peripherie' || c.deliveryZone === 'regionale' ? c.deliveryZone : 'urbaine') as DeliveryZone,
    note: typeof c.note === 'string' ? c.note : undefined,
  };
  return {
    id,
    reference: String(data.reference ?? ''),
    customerUserId: typeof data.customerUserId === 'string' ? data.customerUserId : undefined,
    createdAt: toIsoDate(data.createdAt),
    status: String(data.status ?? 'nouvelle') as OrderStatus,
    customer,
    items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
    weightKgTotal: Number(data.weightKgTotal ?? 0),
    subtotal: Number(data.subtotal ?? 0),
    shippingEstimate: Number(data.shippingEstimate ?? 0),
    estimatedTotal: Number(data.estimatedTotal ?? 0),
    negotiatedTotal: typeof data.negotiatedTotal === 'number' ? data.negotiatedTotal : undefined,
    teamNote: typeof data.teamNote === 'string' ? data.teamNote : undefined,
    tracking: mapTracking(data.tracking),
  };
}

function buildProductPayloads(
  id: string,
  data: Omit<Product, 'id' | 'createdAt'>,
  options: { isCreate: boolean; ownerUserId?: string; approvalStatus: ApprovalStatus }
) {
  const cleanTiers = (Array.isArray(data.priceTiers) && data.priceTiers.length > 0
    ? data.priceTiers
    : [{ id: 't-1', label: 'Détail', minQty: 1, price: cleanNum(data.price, 0) }]
  )
    .slice(0, 20)
    .map((tier, idx) => ({
      id: cleanStr(tier.id, 60) || `t-${idx + 1}`,
      label: cleanStr(tier.label, 40) || 'Tarif',
      minQty: Math.max(1, Math.round(cleanNum(tier.minQty, 1, 1, 100000))),
      price: Math.round(cleanNum(tier.price, 0, 0, 100000000)),
    }))
    .sort((a, b) => a.minQty - b.minQty);

  const basePrice = cleanTiers[0]?.price ?? Math.round(cleanNum(data.price, 0, 0, 100000000));
  const bulkTier = cleanTiers.length > 1 ? cleanTiers[1] : cleanTiers[0];
  const cleanVariants = (Array.isArray(data.variants) ? data.variants : [])
    .map((v) => cleanStr(v, 80))
    .filter(Boolean)
    .slice(0, 20);
  if (cleanVariants.length === 0) cleanVariants.push('Standard');

  const productDoc = stripUndefined({
    id,
    supplierId: cleanStr(data.supplierId, 128),
    ownerUserId: options.ownerUserId ? cleanStr(options.ownerUserId, 128) : undefined,
    title: cleanStr(data.title, 140),
    category: data.category,
    unitLabel: cleanStr(data.unitLabel, 60) || 'Unité',
    weightKg: cleanNum(data.weightKg, 1, 0.01, 100000),
    price: basePrice,
    wholesalePrice: bulkTier ? bulkTier.price : basePrice,
    wholesaleMinQty: bulkTier ? bulkTier.minQty : 1,
    priceTiers: cleanTiers,
    minOrderQty: Math.max(1, Math.round(cleanNum(data.minOrderQty, 1, 1, 100000))),
    stock: Math.max(0, Math.round(cleanNum(data.stock, 0, 0, 1000000))),
    imageUrl: sanitizeImageUrl(data.imageUrl),
    imageAlt: cleanStr(data.imageAlt || data.title, 240),
    description: cleanStr(data.description, 1500),
    originNote: cleanStr(data.originNote, 200),
    conservation: cleanStr(data.conservation, 200),
    variants: cleanVariants,
    tag: cleanStr(data.tag, 60) || undefined,
    approvalStatus: options.approvalStatus,
    ...(options.isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });

  const costDoc = stripUndefined({
    id,
    ownerUserId: options.ownerUserId ? cleanStr(options.ownerUserId, 128) : undefined,
    floorPrice: Math.round(cleanNum(data.floorPrice, 0, 0, 100000000)),
    updatedAt: serverTimestamp(),
  });

  return { productDoc, costDoc };
}

function buildSettingsPayload(settings: MarketplaceSettings) {
  return stripUndefined({
    brandName: cleanStr(settings.brandName, 80) || 'AGRI-D MARKET',
    centralWhatsappNumber: cleanStr(settings.centralWhatsappNumber, 30) || '2250140393856',
    secondaryWhatsappNumber: cleanStr(settings.secondaryWhatsappNumber, 30) || undefined,
    contactEmail: cleanStr(settings.contactEmail, 120) || undefined,
    teamDisplayName: cleanStr(settings.teamDisplayName, 80) || 'Desk Négociation AGRI-D',
    freeShippingThreshold: Math.round(cleanNum(settings.freeShippingThreshold, 150000, 0, 100000000)),
    currencyCode: 'FCFA',
    footerTagline: cleanStr(settings.footerTagline, 300) || undefined,
    heroCover: {
      layout: settings.heroCover.layout === 'single' ? 'single' : 'collage',
      eyebrow: cleanStr(settings.heroCover.eyebrow, 160),
      title: cleanStr(settings.heroCover.title, 200),
      subtitle: cleanStr(settings.heroCover.subtitle, 600),
      mainImageUrl: sanitizeImageUrl(settings.heroCover.mainImageUrl),
      topRightImageUrl: sanitizeImageUrl(settings.heroCover.topRightImageUrl),
      bottomRightImageUrl: sanitizeImageUrl(settings.heroCover.bottomRightImageUrl),
      autoRotate: settings.heroCover.autoRotate !== false,
      rotationIntervalSec: Math.min(
        15,
        Math.max(2, Math.round(cleanNum(settings.heroCover.rotationIntervalSec, 5, 2, 15)))
      ),
      rotateWithProducts: settings.heroCover.rotateWithProducts !== false,
    },
    updatedAt: serverTimestamp(),
  });
}

function computeShippingEstimate(subtotal: number, zone: DeliveryZone, freeThreshold: number): number {
  if (subtotal >= freeThreshold && zone === 'urbaine') return 0;
  if (zone === 'urbaine') return 2500;
  if (zone === 'peripherie') return 4500;
  return 7500;
}

function computeAdminStats(
  users: AuthUser[],
  products: Product[],
  orders: Order[]
): AdminStats {
  const buyerCount = users.filter((u) => u.role === 'buyer').length;
  const sellerCount = users.filter((u) => u.role === 'seller').length;
  const teamCount = users.filter((u) => u.role === 'admin').length;
  const pendingProductsCount = products.filter((p) => p.approvalStatus === 'en_attente').length;
  const activeNegotiations = orders.filter(
    (o) => o.status === 'nouvelle' || o.status === 'negociation_whatsapp'
  ).length;

  let confirmedRevenue = 0;
  let grossMarginEstimate = 0;
  for (const order of orders) {
    if (order.status === 'confirmee' || order.status === 'en_livraison' || order.status === 'livree') {
      const revenue = typeof order.negotiatedTotal === 'number' ? order.negotiatedTotal : order.subtotal;
      confirmedRevenue += revenue;
      const floorTotal = order.items.reduce(
        (sum, item) => sum + (item.floorPrice || 0) * item.quantity,
        0
      );
      grossMarginEstimate += Math.max(0, revenue - floorTotal);
    }
  }
  return {
    buyerCount,
    sellerCount,
    teamCount,
    totalOrders: orders.length,
    activeNegotiations,
    confirmedRevenue,
    grossMarginEstimate,
    pendingProductsCount,
  };
}

// ── Public Catalog ──
export async function fetchPublicCatalog(): Promise<{
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
}> {
  const fallbackSuppliers: SupplierZone[] = INITIAL_MARKETPLACE_STATE.suppliers.map((s) => ({
    ...s,
    internalName: '',
    internalPhone: '',
  }));
  const fallbackProducts: Product[] = INITIAL_MARKETPLACE_STATE.products.map((p) => ({
    ...p,
    floorPrice: 0,
  }));

  try {
    const [settingsSnap, suppliersSnap, productsSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'marketplace')),
      getDocs(query(collection(db, 'suppliersPublic'), limit(50))),
      getDocs(
        query(
          collection(db, 'products'),
          where('approvalStatus', '==', 'approuve'),
          limit(100)
        )
      ),
    ]);

    const settings = settingsSnap.exists()
      ? mapSettingsDoc(settingsSnap.data() as Record<string, unknown>)
      : INITIAL_MARKETPLACE_STATE.settings;

    const suppliers =
      suppliersSnap.empty
        ? fallbackSuppliers
        : suppliersSnap.docs.map((d) => mapSupplierPublic(d.id, d.data() as Record<string, unknown>));

    const products =
      productsSnap.empty
        ? fallbackProducts
        : productsSnap.docs
            .map((d) => mapProduct(d.id, d.data() as Record<string, unknown>, 0))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { settings, suppliers, products };
  } catch (error) {
    console.warn('Chargement catalogue Firestore impossible, affichage de secours:', error);
    return {
      settings: INITIAL_MARKETPLACE_STATE.settings,
      suppliers: fallbackSuppliers,
      products: fallbackProducts,
    };
  }
}

// ── Auth Status (server email config check only, zero secrets) ──
export async function fetchAuthStatus(): Promise<AuthStatus> {
  try {
    const res = await fetch('/api/emails/status');
    if (res.ok) {
      const json = (await res.json()) as { configured?: boolean };
      return {
        adminConfigured: true,
        canClaimAdmin: false,
        envPasscodeEnabled: false,
        emailConfigured: Boolean(json.configured),
      };
    }
  } catch {
    // Ignore transient network errors
  }
  return {
    adminConfigured: true,
    canClaimAdmin: false,
    envPasscodeEnabled: false,
    emailConfigured: false,
  };
}

async function fetchEmailProviderStatus(): Promise<{
  configured: boolean;
  provider: EmailProviderKind;
  fromAddress: string;
}> {
  try {
    const res = await fetch('/api/emails/status');
    if (res.ok) {
      const json = (await res.json()) as {
        configured?: boolean;
        provider?: EmailProviderKind;
        fromAddress?: string;
      };
      return {
        configured: Boolean(json.configured),
        provider: json.provider ?? 'none',
        fromAddress: json.fromAddress ?? '',
      };
    }
  } catch {
    // Ignore
  }
  return { configured: false, provider: 'none', fromAddress: '' };
}

// ── Resolve / Provision Profile after Google Sign-In ──
async function resolveInvitedTeamDoc(email: string): Promise<{
  inviteId: string;
  data: Record<string, unknown>;
} | null> {
  try {
    const inviteId = await hashEmailKey(email);
    const snap = await getDoc(doc(db, 'teamInvites', inviteId));
    if (snap.exists() && snap.data().isActive === true) {
      return { inviteId, data: snap.data() as Record<string, unknown> };
    }
  } catch {
    // Non-invited users get PERMISSION_DENIED on missing/other invite docs — expected.
  }
  return null;
}

export function formatAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const raw = err instanceof Error ? err.message : String(err ?? '');

  if (code === 'auth/email-already-in-use' || raw.includes('email-already-in-use')) {
    return 'Cette adresse e-mail possède déjà un compte. Cliquez sur « Se connecter » ou sur « Mot de passe oublié ? ».';
  }
  if (code === 'auth/invalid-email' || raw.includes('invalid-email')) {
    return 'Cette adresse e-mail ne semble pas valide. Vérifiez l’orthographe.';
  }
  if (code === 'auth/weak-password' || raw.includes('weak-password')) {
    return 'Choisissez un mot de passe d’au moins 6 caractères.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    raw.includes('invalid-credential') ||
    raw.includes('wrong-password') ||
    raw.includes('user-not-found')
  ) {
    return 'E-mail ou mot de passe incorrect. Vérifiez vos informations ou créez un compte.';
  }
  if (code === 'auth/too-many-requests' || raw.includes('too-many-requests')) {
    return 'Trop de tentatives. Patientez quelques instants avant de réessayer.';
  }
  if (code === 'auth/operation-not-allowed' || raw.includes('operation-not-allowed')) {
    return 'La connexion par e-mail et mot de passe n’est pas encore activée dans Firebase. Utilisez Google en attendant ou activez « E-mail/Mot de passe » dans la console Firebase.';
  }
  if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
    return 'Ce nom de domaine n’est pas encore autorisé dans Firebase (Authentication → Paramètres → Domaines autorisés).';
  }
  if (code === 'auth/network-request-failed' || raw.includes('network-request-failed')) {
    return 'Connexion Internet instable. Vérifiez votre réseau puis réessayez.';
  }
  if (code === 'auth/popup-closed-by-user' || raw.includes('popup-closed-by-user')) {
    return 'Fenêtre de connexion Google fermée avant la validation.';
  }
  if (code === 'auth/popup-blocked' || raw.includes('popup-blocked')) {
    return 'Votre navigateur a bloqué la fenêtre Google. Autorisez les pop-ups ou utilisez votre e-mail et mot de passe.';
  }
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      return parsed.error?.includes('Missing or insufficient permissions')
        ? 'Accès refusé. Vérifiez que vous utilisez le bon onglet ou une adresse autorisée.'
        : parsed.error || 'Connexion impossible pour le moment.';
    } catch {
      return 'Connexion impossible pour le moment.';
    }
  }
  return raw || 'Connexion impossible pour le moment.';
}

export async function resolveProfileForFirebaseUser(
  fbUser: FirebaseUser,
  options: {
    portal?: 'buyer' | 'seller' | 'admin';
    name?: string;
    phone?: string;
    buyerType?: BuyerType;
    zoneId?: string;
    createIfMissing?: boolean;
  } = {}
): Promise<AuthUser | null> {
  const email = normalizeEmail(fbUser.email);
  if (!email) {
    throw new Error('Votre compte ne fournit pas d’adresse e-mail.');
  }

  const userRef = doc(db, 'users', fbUser.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
  }

  if (snap.exists()) {
    const existing = mapUserDoc(snap.id, snap.data() as Record<string, unknown>);
    if (existing.isActive === false) {
      await signOut(auth);
      throw new Error('Ce compte a été suspendu par l’équipe AGRI-D MARKET.');
    }
    // Sync emailVerified flag if user recently confirmed their email address
    if (fbUser.emailVerified && !existing.emailVerified) {
      try {
        await updateDoc(userRef, {
          emailVerified: true,
          updatedAt: serverTimestamp(),
        });
        existing.emailVerified = true;
      } catch {
        // Non-blocking sync
      }
    }
    if (options.portal === 'admin' && existing.role !== 'admin') {
      if (fbUser.emailVerified && isBootstrappedAdminEmail(email)) {
        await updateDoc(userRef, { role: 'admin', updatedAt: serverTimestamp() });
        return { ...existing, role: 'admin' };
      }
      throw new Error(
        'Ce compte n’est pas autorisé sur le Desk Équipe Pro. Demandez à l’administrateur d’ajouter votre adresse e-mail dans Nos équipes.'
      );
    }
    if (options.portal && options.portal !== 'admin' && existing.role === 'admin') {
      return existing;
    }
    if (options.portal && options.portal !== 'admin' && existing.role !== options.portal) {
      throw new Error(
        `Ce compte est déjà enregistré en tant que ${existing.role === 'seller' ? 'vendeur' : 'acheteur'}. Utilisez l’onglet correspondant.`
      );
    }
    return existing;
  }

  if (options.createIfMissing === false) {
    return null;
  }

  // First-time sign-in / registration — admin elevation strictly requires a verified email
  const invited = fbUser.emailVerified ? await resolveInvitedTeamDoc(email) : null;
  const isOwnerAdmin = fbUser.emailVerified && isBootstrappedAdminEmail(email);

  let assignedRole: UserRole;
  if (isOwnerAdmin || invited) {
    assignedRole = 'admin';
  } else if (options.portal === 'admin') {
    await signOut(auth);
    throw new Error(
      fbUser.emailVerified
        ? 'Accès réservé à l’équipe AGRI-D MARKET. Votre adresse e-mail doit d’abord être ajoutée par l’administrateur dans Nos équipes.'
        : 'Accès Équipe Pro réservé aux adresses e-mail vérifiées. Utilisez Google pour vous connecter au Desk Équipe.'
    );
  } else if (options.portal === 'seller') {
    assignedRole = 'seller';
  } else {
    assignedRole = 'buyer';
  }

  const displayName =
    cleanStr(
      options.name ||
        (invited?.data.name as string | undefined) ||
        fbUser.displayName ||
        email.split('@')[0],
      100
    ) || 'Utilisateur';

  const newProfile = stripUndefined({
    id: fbUser.uid,
    name: displayName,
    email,
    phone: cleanStr((invited?.data.phone as string | undefined) || options.phone || '', 40),
    role: assignedRole,
    buyerType: assignedRole === 'buyer' ? options.buyerType ?? 'particulier' : undefined,
    zoneId: assignedRole === 'seller' && options.zoneId ? cleanStr(options.zoneId, 128) : undefined,
    teamId:
      assignedRole === 'admin' && typeof invited?.data.teamId === 'string' && invited.data.teamId
        ? cleanStr(invited.data.teamId, 128)
        : undefined,
    position:
      assignedRole === 'admin' && typeof invited?.data.position === 'string' && invited.data.position
        ? cleanStr(invited.data.position, 100)
        : isOwnerAdmin
        ? 'Administrateur principal'
        : undefined,
    inviteId: assignedRole === 'admin' && invited ? invited.inviteId : undefined,
    permissions:
      assignedRole === 'admin' && invited && invited.data.permissions && typeof invited.data.permissions === 'object'
        ? (invited.data.permissions as Record<string, boolean>)
        : undefined,
    isActive: true,
    emailVerified: fbUser.emailVerified === true,
    emailOptIn: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(userRef, newProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
  }

  return mapUserDoc(fbUser.uid, {
    ...newProfile,
    createdAt: new Date().toISOString(),
  });
}

export async function signInWithGoogleForPortal(options: {
  portal: 'buyer' | 'seller' | 'admin';
  phone?: string;
  buyerType?: BuyerType;
  zoneId?: string;
}): Promise<{ user: AuthUser }> {
  const credential = await signInWithPopup(auth, googleProvider);
  const user = await resolveProfileForFirebaseUser(credential.user, {
    ...options,
    createIfMissing: true,
  });
  if (!user) {
    throw new Error('Impossible de créer ou charger votre profil utilisateur.');
  }
  return { user };
}

export async function registerWithEmailPassword(options: {
  portal: 'buyer' | 'seller';
  name: string;
  email: string;
  password: string;
  phone?: string;
  buyerType?: BuyerType;
  zoneId?: string;
}): Promise<{ user: AuthUser; verificationEmailSent: boolean }> {
  const cleanName = cleanStr(options.name, 100);
  const cleanEmail = normalizeEmail(options.email);
  if (!cleanName) {
    throw new Error('Indiquez votre nom ou le nom de votre boutique.');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Indiquez une adresse e-mail valide.');
  }
  if (!options.password || options.password.length < 6) {
    throw new Error('Votre mot de passe doit contenir au moins 6 caractères.');
  }

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, options.password);
  try {
    await updateProfile(credential.user, { displayName: cleanName });
  } catch {
    // Non-blocking profile displayName update
  }

  const user = await resolveProfileForFirebaseUser(credential.user, {
    portal: options.portal,
    name: cleanName,
    phone: options.phone,
    buyerType: options.buyerType,
    zoneId: options.zoneId,
    createIfMissing: true,
  });

  if (!user) {
    throw new Error('Votre compte a été créé mais le profil n’a pas pu être chargé. Réessayez de vous connecter.');
  }

  let verificationEmailSent = false;
  try {
    await sendEmailVerification(credential.user);
    verificationEmailSent = true;
  } catch {
    // Non-blocking: user can already use their account immediately and resend later
  }

  return { user, verificationEmailSent };
}

export async function signInWithEmailPassword(options: {
  portal: 'buyer' | 'seller' | 'admin';
  email: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  const cleanEmail = normalizeEmail(options.email);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Indiquez une adresse e-mail valide.');
  }
  if (!options.password) {
    throw new Error('Saisissez votre mot de passe.');
  }

  const credential = await signInWithEmailAndPassword(auth, cleanEmail, options.password);
  const user = await resolveProfileForFirebaseUser(credential.user, {
    portal: options.portal,
    createIfMissing: options.portal !== 'admin',
  });

  if (!user) {
    await signOut(auth);
    throw new Error(
      options.portal === 'admin'
        ? 'Accès réservé à l’équipe AGRI-D MARKET.'
        : 'Profil introuvable pour ce compte.'
    );
  }

  return { user };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Indiquez une adresse e-mail valide.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    // Do not reveal whether an email exists (anti-enumeration), only surface real config/network errors.
    if (code === 'auth/user-not-found') {
      return;
    }
    throw err;
  }
}

export async function changeCurrentUserPassword(newPassword: string): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Connexion requise pour modifier votre mot de passe.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Le nouveau mot de passe doit contenir au moins 6 caractères.');
  }
  try {
    await updatePassword(current, newPassword);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (code === 'auth/requires-recent-login') {
      throw new Error(
        'Par sécurité, déconnectez-vous puis reconnectez-vous avant de changer votre mot de passe.'
      );
    }
    throw new Error(formatAuthError(err));
  }
}

export async function logoutAccount(): Promise<{ ok: boolean }> {
  await signOut(auth);
  return { ok: true };
}

export async function updateEmailPreferences(emailOptIn: boolean): Promise<{ user: AuthUser }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Connexion requise.');
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      emailOptIn: Boolean(emailOptIn),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(userRef);
    return { user: mapUserDoc(snap.id, snap.data() as Record<string, unknown>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function resendVerificationEmail(): Promise<{
  ok: boolean;
  alreadyVerified?: boolean;
  status: 'envoye' | 'simule' | 'erreur';
}> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Connectez-vous pour renvoyer le lien de confirmation.');
  }
  try {
    await reload(current);
  } catch {
    // Ignore transient reload error
  }
  if (current.emailVerified) {
    try {
      await updateDoc(doc(db, 'users', current.uid), {
        emailVerified: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking
    }
    return { ok: true, alreadyVerified: true, status: 'envoye' };
  }
  try {
    await sendEmailVerification(current);
    return { ok: true, status: 'envoye' };
  } catch {
    return { ok: false, status: 'erreur' };
  }
}

// ── Buyer Orders ──
export async function fetchBuyerOrders(): Promise<{ orders: Order[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { orders: [] };
  try {
    const snap = await getDocs(
      query(
        collection(db, 'orders'),
        where('customerUserId', '==', uid),
        limit(100)
      )
    );
    const orders = snap.docs
      .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { orders };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export function subscribeBuyerOrders(
  uid: string,
  onOrders: (orders: Order[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('customerUserId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const orders = snap.docs
        .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onOrders(orders);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function confirmBuyerOrderDelivery(orderId: string): Promise<{ order: Order }> {
  const ref = doc(db, 'orders', orderId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Commande introuvable.');
    const prev = snap.data() as Record<string, unknown>;
    const prevTracking = (prev.tracking && typeof prev.tracking === 'object'
      ? prev.tracking
      : {}) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const nextTracking = stripUndefined({
      ...prevTracking,
      buyerConfirmedAt: nowIso,
      updatedAt: nowIso,
    });
    await updateDoc(ref, {
      status: 'livree',
      tracking: nextTracking,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(ref);
    return { order: mapOrder(updatedSnap.id, updatedSnap.data() as Record<string, unknown>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function createBuyerOrder(payload: {
  customer: CustomerDetails;
  items: { productId: string; variant: string; quantity: number }[];
}): Promise<{ order: Order }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Connectez-vous pour envoyer une demande.');

  const settingsSnap = await getDoc(doc(db, 'settings', 'marketplace'));
  const settings = settingsSnap.exists()
    ? mapSettingsDoc(settingsSnap.data() as Record<string, unknown>)
    : INITIAL_MARKETPLACE_STATE.settings;

  const orderItems: OrderItem[] = [];
  let subtotal = 0;
  let weightKgTotal = 0;

  for (const raw of payload.items.slice(0, 50)) {
    const qty = Math.max(1, Math.round(cleanNum(raw.quantity, 1, 1, 10000)));
    const prodSnap = await getDoc(doc(db, 'products', raw.productId));
    let product: Product | undefined;
    if (prodSnap.exists()) {
      product = mapProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>, 0);
    } else {
      product = INITIAL_MARKETPLACE_STATE.products.find((p) => p.id === raw.productId);
    }
    if (!product) continue;

    // Resolve tier unit price cleanly
    const sortedTiers = [...product.priceTiers].sort((a, b) => b.minQty - a.minQty);
    const activeTier = sortedTiers.find((t) => qty >= t.minQty);
    const unitPrice = activeTier ? activeTier.price : product.price;

    orderItems.push({
      productId: product.id,
      supplierId: product.supplierId,
      title: product.title,
      variant: cleanStr(raw.variant, 80) || product.variants[0] || 'Standard',
      unitLabel: product.unitLabel,
      unitPrice,
      floorPrice: 0, // Never exposed to buyers
      weightKg: product.weightKg,
      quantity: qty,
      imageUrl: product.imageUrl,
    });
    subtotal += unitPrice * qty;
    weightKgTotal += product.weightKg * qty;
  }

  if (orderItems.length === 0) {
    throw new Error('Votre panier est vide ou les produits sélectionnés ne sont plus disponibles.');
  }

  const shippingEstimate = computeShippingEstimate(
    subtotal,
    payload.customer.deliveryZone,
    settings.freeShippingThreshold
  );
  const estimatedTotal = subtotal + shippingEstimate;
  const orderId = makeId('ord');
  const reference = `AGD-${Math.floor(1000 + Math.random() * 9000)}`;

  const orderDoc = stripUndefined({
    id: orderId,
    reference,
    customerUserId: uid,
    status: 'nouvelle',
    customer: stripUndefined({
      fullName: cleanStr(payload.customer.fullName, 100),
      phone: cleanStr(payload.customer.phone, 40),
      buyerType: payload.customer.buyerType,
      address: cleanStr(payload.customer.address, 240),
      city: cleanStr(payload.customer.city, 80),
      deliveryZone: payload.customer.deliveryZone,
      note: cleanStr(payload.customer.note, 500) || undefined,
    }),
    items: orderItems,
    weightKgTotal: Math.round(weightKgTotal * 100) / 100,
    subtotal: Math.round(subtotal),
    shippingEstimate: Math.round(shippingEstimate),
    estimatedTotal: Math.round(estimatedTotal),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'orders', orderId), orderDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
  }

  return {
    order: mapOrder(orderId, { ...orderDoc, createdAt: new Date().toISOString() }),
  };
}

// ── Seller Products ──
export async function fetchSellerProducts(): Promise<{ products: Product[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { products: [] };
  try {
    const [prodSnap, costSnap] = await Promise.all([
      getDocs(query(collection(db, 'products'), where('ownerUserId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'productCosts'), where('ownerUserId', '==', uid), limit(100))),
    ]);
    const costMap = new Map<string, number>();
    costSnap.docs.forEach((d) => costMap.set(d.id, Number(d.data().floorPrice ?? 0)));

    const products = prodSnap.docs
      .map((d) => mapProduct(d.id, d.data() as Record<string, unknown>, costMap.get(d.id) ?? 0))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { products };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function createSellerProduct(
  data: Omit<Product, 'id' | 'createdAt'>
): Promise<{ product: Product }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Connexion requise.');
  const storedImageUrl = await ensureStoredImageUrl(data.imageUrl, 900);
  const id = makeId('prod');
  const { productDoc, costDoc } = buildProductPayloads(id, { ...data, imageUrl: storedImageUrl }, {
    isCreate: true,
    ownerUserId: uid,
    approvalStatus: 'en_attente',
  });
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', id), productDoc);
    batch.set(doc(db, 'productCosts', id), costDoc);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `products/${id}`);
  }
  return {
    product: mapProduct(id, { ...productDoc, createdAt: new Date().toISOString() }, Number(costDoc.floorPrice ?? 0)),
  };
}

export async function updateSellerProduct(
  id: string,
  data: Omit<Product, 'id' | 'createdAt'>
): Promise<{ product: Product }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Connexion requise.');
  const storedImageUrl = await ensureStoredImageUrl(data.imageUrl, 900);
  const { productDoc, costDoc } = buildProductPayloads(id, { ...data, imageUrl: storedImageUrl }, {
    isCreate: false,
    ownerUserId: uid,
    approvalStatus: 'en_attente',
  });
  const updatePayload: Record<string, unknown> = { ...productDoc };
  if (!('tag' in productDoc)) {
    updatePayload.tag = deleteField();
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', id), updatePayload);
    batch.set(doc(db, 'productCosts', id), costDoc);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
  }
  return {
    product: mapProduct(id, productDoc, Number(costDoc.floorPrice ?? 0)),
  };
}

export async function deleteSellerProduct(id: string): Promise<{ ok: boolean }> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', id));
    batch.delete(doc(db, 'productCosts', id));
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
  }
}

// ── Admin Overview & Full Control (strictly permission-aware) ──
export async function fetchAdminOverview(currentUser?: AuthUser | null): Promise<AdminOverviewData> {
  const owner = !currentUser || isOwnerUser(currentUser);
  const canProducts = owner || hasTeamPermission(currentUser, 'products');
  const canOrders = owner || hasTeamPermission(currentUser, 'orders');
  const canUsers = owner || hasTeamPermission(currentUser, 'users');
  const canCosts = owner || hasTeamPermission(currentUser, 'costs');

  try {
    const [
      settingsSnap,
      supPubSnap,
      supPrivSnap,
      prodSnap,
      costSnap,
      ordSnap,
      teamsSnap,
      usersSnap,
      invitesSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'settings', 'marketplace')),
      getDocs(query(collection(db, 'suppliersPublic'), limit(100))),
      canCosts
        ? getDocs(query(collection(db, 'suppliersPrivate'), limit(100)))
        : Promise.resolve(null),
      canProducts || canOrders
        ? getDocs(query(collection(db, 'products'), limit(200)))
        : Promise.resolve(null),
      canCosts
        ? getDocs(query(collection(db, 'productCosts'), limit(200)))
        : Promise.resolve(null),
      canOrders
        ? getDocs(query(collection(db, 'orders'), limit(200)))
        : Promise.resolve(null),
      owner
        ? getDocs(query(collection(db, 'teams'), limit(50)))
        : Promise.resolve(null),
      owner
        ? getDocs(query(collection(db, 'users'), limit(500)))
        : canUsers
        ? getDocs(
            query(
              collection(db, 'users'),
              where('role', 'in', ['buyer', 'seller']),
              limit(500)
            )
          )
        : Promise.resolve(null),
      owner
        ? getDocs(query(collection(db, 'teamInvites'), limit(200)))
        : Promise.resolve(null),
    ]);

    const settings = settingsSnap.exists()
      ? mapSettingsDoc(settingsSnap.data() as Record<string, unknown>)
      : INITIAL_MARKETPLACE_STATE.settings;

    const privMap = new Map<string, { internalName: string; internalPhone: string }>();
    supPrivSnap?.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      privMap.set(d.id, {
        internalName: String(data.internalName ?? ''),
        internalPhone: String(data.internalPhone ?? ''),
      });
    });

    const suppliers: SupplierZone[] = supPubSnap.docs.map((d) => {
      const pub = mapSupplierPublic(d.id, d.data() as Record<string, unknown>);
      const priv = privMap.get(d.id);
      return {
        ...pub,
        internalName: priv?.internalName ?? '',
        internalPhone: priv?.internalPhone ?? '',
      };
    });

    const costMap = new Map<string, number>();
    costSnap?.docs.forEach((d) => costMap.set(d.id, Number(d.data().floorPrice ?? 0)));

    const products = prodSnap
      ? prodSnap.docs
          .map((d) => mapProduct(d.id, d.data() as Record<string, unknown>, costMap.get(d.id) ?? 0))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [];

    const orders = ordSnap
      ? ordSnap.docs
          .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [];

    const teams: TeamGroup[] = teamsSnap
      ? teamsSnap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            name: String(data.name ?? ''),
            description: typeof data.description === 'string' ? data.description : undefined,
            createdAt: toIsoDate(data.createdAt),
          };
        })
      : [];

    const allUsers = usersSnap
      ? usersSnap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
      : [];
    const existingAdminEmails = new Set(
      allUsers.filter((u) => u.role === 'admin').map((u) => normalizeEmail(u.email))
    );

    const pendingTeamMembers: AuthUser[] = invitesSnap
      ? invitesSnap.docs
          .map((d) => d.data() as Record<string, unknown>)
          .filter((inv) => !existingAdminEmails.has(normalizeEmail(inv.email)))
          .map((inv) => ({
            id: `invite_${String(inv.id)}`,
            name: String(inv.name ?? ''),
            email: String(inv.email ?? ''),
            phone: String(inv.phone ?? ''),
            role: 'admin' as const,
            teamId: typeof inv.teamId === 'string' ? inv.teamId : undefined,
            position: typeof inv.position === 'string' && inv.position.trim() ? inv.position.trim() : undefined,
            permissions:
              inv.permissions && typeof inv.permissions === 'object'
                ? normalizePermissions(inv.permissions)
                : normalizePermissions(null),
            isOwner: false,
            isActive: inv.isActive !== false,
            emailVerified: false,
            emailOptIn: true,
            createdAt: toIsoDate(inv.createdAt),
          }))
      : [];

    const teamMembers = owner
      ? [...allUsers.filter((u) => u.role === 'admin'), ...pendingTeamMembers]
      : [];

    return {
      settings,
      suppliers,
      products,
      orders,
      teams,
      teamMembers,
      stats: computeAdminStats(allUsers, products, orders),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'admin/overview');
  }
}

export async function updateAdminSettings(
  settings: MarketplaceSettings,
  options?: { coverOnly?: boolean }
): Promise<{ settings: MarketplaceSettings }> {
  try {
    const [mainImageUrl, topRightImageUrl, bottomRightImageUrl] = await Promise.all([
      ensureStoredImageUrl(settings.heroCover.mainImageUrl, 1280),
      ensureStoredImageUrl(settings.heroCover.topRightImageUrl, 900),
      ensureStoredImageUrl(settings.heroCover.bottomRightImageUrl, 900),
    ]);
    const normalizedSettings: MarketplaceSettings = {
      ...settings,
      heroCover: {
        ...settings.heroCover,
        mainImageUrl,
        topRightImageUrl,
        bottomRightImageUrl,
      },
    };
    if (options?.coverOnly) {
      const heroCover: HeroCoverConfig = {
        layout: normalizedSettings.heroCover.layout === 'single' ? 'single' : 'collage',
        eyebrow: cleanStr(normalizedSettings.heroCover.eyebrow, 160),
        title: cleanStr(normalizedSettings.heroCover.title, 200),
        subtitle: cleanStr(normalizedSettings.heroCover.subtitle, 600),
        mainImageUrl: sanitizeImageUrl(normalizedSettings.heroCover.mainImageUrl),
        topRightImageUrl: sanitizeImageUrl(normalizedSettings.heroCover.topRightImageUrl),
        bottomRightImageUrl: sanitizeImageUrl(normalizedSettings.heroCover.bottomRightImageUrl),
        autoRotate: normalizedSettings.heroCover.autoRotate !== false,
        rotationIntervalSec: Math.min(
          15,
          Math.max(2, Math.round(cleanNum(normalizedSettings.heroCover.rotationIntervalSec, 5, 2, 15)))
        ),
        rotateWithProducts: normalizedSettings.heroCover.rotateWithProducts !== false,
      };
      await updateDoc(doc(db, 'settings', 'marketplace'), {
        heroCover,
        updatedAt: serverTimestamp(),
      });
      return { settings: { ...normalizedSettings, heroCover } };
    }
    const payload = buildSettingsPayload(normalizedSettings);
    await setDoc(doc(db, 'settings', 'marketplace'), payload);
    return { settings: mapSettingsDoc(payload) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/marketplace');
  }
}

export async function createAdminProduct(
  data: Omit<Product, 'id' | 'createdAt'>,
  options?: { canEditCosts?: boolean }
): Promise<{ product: Product }> {
  const canEditCosts = options?.canEditCosts !== false;
  const storedImageUrl = await ensureStoredImageUrl(data.imageUrl, 900);
  const id = makeId('prod');
  const { productDoc, costDoc } = buildProductPayloads(id, { ...data, imageUrl: storedImageUrl }, {
    isCreate: true,
    ownerUserId: data.ownerUserId,
    approvalStatus: data.approvalStatus || 'approuve',
  });
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', id), productDoc);
    if (canEditCosts) {
      batch.set(doc(db, 'productCosts', id), costDoc);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `products/${id}`);
  }
  return {
    product: mapProduct(
      id,
      { ...productDoc, createdAt: new Date().toISOString() },
      canEditCosts ? Number(costDoc.floorPrice ?? 0) : 0
    ),
  };
}

export async function updateAdminProduct(
  id: string,
  data: Omit<Product, 'id' | 'createdAt'>,
  options?: { canEditCosts?: boolean }
): Promise<{ product: Product }> {
  const canEditCosts = options?.canEditCosts !== false;
  const storedImageUrl = await ensureStoredImageUrl(data.imageUrl, 900);
  const prodRef = doc(db, 'products', id);
  const existingSnap = await getDoc(prodRef);
  const existingOwnerId =
    existingSnap.exists() && typeof existingSnap.data().ownerUserId === 'string'
      ? (existingSnap.data().ownerUserId as string)
      : undefined;
  const resolvedOwnerId = data.ownerUserId || existingOwnerId;

  const { productDoc, costDoc } = buildProductPayloads(id, { ...data, imageUrl: storedImageUrl }, {
    isCreate: !existingSnap.exists(),
    ownerUserId: resolvedOwnerId,
    approvalStatus: data.approvalStatus || 'approuve',
  });

  try {
    const batch = writeBatch(db);
    if (existingSnap.exists()) {
      const updatePayload: Record<string, unknown> = { ...productDoc };
      if (!('tag' in productDoc)) {
        updatePayload.tag = deleteField();
      }
      batch.update(prodRef, updatePayload);
    } else {
      batch.set(prodRef, productDoc);
    }
    if (canEditCosts) {
      batch.set(doc(db, 'productCosts', id), costDoc);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
  }
  return {
    product: mapProduct(
      id,
      {
        ...productDoc,
        createdAt: existingSnap.exists()
          ? toIsoDate(existingSnap.data().createdAt)
          : new Date().toISOString(),
      },
      canEditCosts ? Number(costDoc.floorPrice ?? 0) : 0
    ),
  };
}

export async function deleteAdminProduct(
  id: string,
  options?: { canEditCosts?: boolean }
): Promise<{ ok: boolean }> {
  const canEditCosts = options?.canEditCosts !== false;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', id));
    if (canEditCosts) {
      batch.delete(doc(db, 'productCosts', id));
    }
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
  }
}

export async function patchAdminProductStatus(
  id: string,
  approvalStatus: ApprovalStatus
): Promise<{ product: Product }> {
  const ref = doc(db, 'products', id);
  try {
    await updateDoc(ref, { approvalStatus, updatedAt: serverTimestamp() });
    const [prodSnap, costSnap] = await Promise.all([
      getDoc(ref),
      getDoc(doc(db, 'productCosts', id)),
    ]);
    return {
      product: mapProduct(
        id,
        prodSnap.data() as Record<string, unknown>,
        costSnap.exists() ? Number(costSnap.data().floorPrice ?? 0) : 0
      ),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
  }
}

export async function patchAdminProductStock(
  id: string,
  delta: number
): Promise<{ product: Product }> {
  const ref = doc(db, 'products', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Produit introuvable.');
    const nextStock = Math.max(0, Math.min(1000000, Number(snap.data().stock ?? 0) + Math.round(delta)));
    await updateDoc(ref, { stock: nextStock, updatedAt: serverTimestamp() });
    const costSnap = await getDoc(doc(db, 'productCosts', id));
    return {
      product: mapProduct(
        id,
        { ...(snap.data() as Record<string, unknown>), stock: nextStock },
        costSnap.exists() ? Number(costSnap.data().floorPrice ?? 0) : 0
      ),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
  }
}

export async function patchAdminOrder(
  id: string,
  patch: { status?: OrderStatus; negotiatedTotal?: number | null; teamNote?: string }
): Promise<{ order: Order }> {
  const ref = doc(db, 'orders', id);
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status) updateData.status = patch.status;
  if (patch.negotiatedTotal === null) updateData.negotiatedTotal = deleteField();
  else if (typeof patch.negotiatedTotal === 'number') {
    updateData.negotiatedTotal = Math.round(cleanNum(patch.negotiatedTotal, 0, 0, 1000000000));
  }
  if (typeof patch.teamNote === 'string') {
    const note = cleanStr(patch.teamNote, 1000);
    updateData.teamNote = note ? note : deleteField();
  }
  try {
    await updateDoc(ref, updateData);
    const snap = await getDoc(ref);
    return { order: mapOrder(snap.id, snap.data() as Record<string, unknown>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

export async function addAdminOrderTrackingEvent(
  id: string,
  payload: {
    status?: OrderStatus;
    currentLocation?: string;
    estimatedDelivery?: string;
    carrierName?: string;
    carrierPhone?: string;
    eventLabel?: string;
    eventLocation?: string;
    eventNote?: string;
  }
): Promise<{ order: Order }> {
  const ref = doc(db, 'orders', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Commande introuvable.');
    const prev = snap.data() as Record<string, unknown>;
    const prevTracking = mapTracking(prev.tracking) ?? { events: [] };
    const nextEvents: OrderTrackingEvent[] = [...prevTracking.events];
    const cleanLabel = cleanStr(payload.eventLabel, 140);
    if (cleanLabel) {
      nextEvents.push({
        id: makeId('ev'),
        label: cleanLabel,
        location: cleanStr(payload.eventLocation, 120) || undefined,
        note: cleanStr(payload.eventNote, 300) || undefined,
        timestamp: new Date().toISOString(),
      });
    }
    const nextTracking = sanitizeTrackingForFirestore({
      currentLocation:
        payload.currentLocation !== undefined
          ? payload.currentLocation
          : prevTracking.currentLocation,
      estimatedDelivery:
        payload.estimatedDelivery !== undefined
          ? payload.estimatedDelivery
          : prevTracking.estimatedDelivery,
      carrierName:
        payload.carrierName !== undefined
          ? payload.carrierName
          : prevTracking.carrierName,
      carrierPhone:
        payload.carrierPhone !== undefined
          ? payload.carrierPhone
          : prevTracking.carrierPhone,
      events: nextEvents,
      buyerConfirmedAt: prevTracking.buyerConfirmedAt,
    });
    const updateData: Record<string, unknown> = {
      tracking: nextTracking,
      updatedAt: serverTimestamp(),
    };
    if (payload.status) {
      updateData.status = payload.status;
    }
    await updateDoc(ref, updateData);
    const updatedSnap = await getDoc(ref);
    return { order: mapOrder(updatedSnap.id, updatedSnap.data() as Record<string, unknown>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

export async function updateAdminOrderFull(
  id: string,
  payload: {
    reference?: string;
    status?: OrderStatus;
    customer?: CustomerDetails;
    items?: Order['items'];
    shippingEstimate?: number;
    negotiatedTotal?: number | null;
    teamNote?: string;
    tracking?: OrderTracking | null;
  }
): Promise<{ order: Order }> {
  const ref = doc(db, 'orders', id);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) throw new Error('Commande introuvable.');
    const prev = existingSnap.data() as Record<string, unknown>;
    const items = Array.isArray(payload.items) ? payload.items.slice(0, 50) : (prev.items as OrderItem[]);
    const subtotal = items.reduce((sum, i) => sum + Number(i.unitPrice ?? 0) * Number(i.quantity ?? 1), 0);
    const weightKgTotal = items.reduce((sum, i) => sum + Number(i.weightKg ?? 0) * Number(i.quantity ?? 1), 0);
    const shippingEstimate = Math.round(cleanNum(payload.shippingEstimate ?? prev.shippingEstimate, 0, 0, 100000000));
    const customerRaw = payload.customer ?? (prev.customer as CustomerDetails);

    const updateData: Record<string, unknown> = stripUndefined({
      reference: cleanStr(payload.reference ?? prev.reference, 40),
      status: payload.status ?? prev.status,
      customer: stripUndefined({
        fullName: cleanStr(customerRaw.fullName, 100),
        phone: cleanStr(customerRaw.phone, 40),
        buyerType: customerRaw.buyerType,
        address: cleanStr(customerRaw.address, 240),
        city: cleanStr(customerRaw.city, 80),
        deliveryZone: customerRaw.deliveryZone,
        note: cleanStr(customerRaw.note, 500) || undefined,
      }),
      items,
      weightKgTotal: Math.round(weightKgTotal * 100) / 100,
      subtotal: Math.round(subtotal),
      shippingEstimate,
      estimatedTotal: Math.round(subtotal + shippingEstimate),
      negotiatedTotal:
        payload.negotiatedTotal === null
          ? deleteField()
          : typeof payload.negotiatedTotal === 'number'
          ? Math.round(cleanNum(payload.negotiatedTotal, 0, 0, 1000000000))
          : prev.negotiatedTotal,
      teamNote:
        typeof payload.teamNote === 'string'
          ? cleanStr(payload.teamNote, 1000) || deleteField()
          : prev.teamNote,
      tracking:
        payload.tracking === null
          ? deleteField()
          : payload.tracking !== undefined
          ? sanitizeTrackingForFirestore(payload.tracking)
          : prev.tracking,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(ref, updateData);
    const updatedSnap = await getDoc(ref);
    return { order: mapOrder(updatedSnap.id, updatedSnap.data() as Record<string, unknown>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

export async function deleteAdminOrder(id: string): Promise<{ ok: boolean }> {
  try {
    await deleteDoc(doc(db, 'orders', id));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `orders/${id}`);
  }
}

export async function createAdminSupplier(
  data: Omit<SupplierZone, 'id'>
): Promise<{ supplier: SupplierZone }> {
  const id = makeId('sup');
  const pub = {
    id,
    zoneLabel: cleanStr(data.zoneLabel, 120),
    city: cleanStr(data.city, 80),
    region: cleanStr(data.region, 80),
    specialty: data.specialty,
    deliveryDelay: cleanStr(data.deliveryDelay, 60) || '24 h – 48 h',
    summary: cleanStr(data.summary, 400),
    updatedAt: serverTimestamp(),
  };
  const priv = {
    id,
    internalName: cleanStr(data.internalName, 120) || pub.zoneLabel,
    internalPhone: cleanStr(data.internalPhone, 40) || 'N/A',
    updatedAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'suppliersPublic', id), pub);
    batch.set(doc(db, 'suppliersPrivate', id), priv);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `suppliersPublic/${id}`);
  }
  return { supplier: { ...data, id } };
}

export async function updateAdminSupplier(
  id: string,
  data: Omit<SupplierZone, 'id'>
): Promise<{ supplier: SupplierZone }> {
  const pub = {
    id,
    zoneLabel: cleanStr(data.zoneLabel, 120),
    city: cleanStr(data.city, 80),
    region: cleanStr(data.region, 80),
    specialty: data.specialty,
    deliveryDelay: cleanStr(data.deliveryDelay, 60) || '24 h – 48 h',
    summary: cleanStr(data.summary, 400),
    updatedAt: serverTimestamp(),
  };
  const priv = {
    id,
    internalName: cleanStr(data.internalName, 120) || pub.zoneLabel,
    internalPhone: cleanStr(data.internalPhone, 40) || 'N/A',
    updatedAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'suppliersPublic', id), pub);
    batch.set(doc(db, 'suppliersPrivate', id), priv);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `suppliersPublic/${id}`);
  }
  return { supplier: { ...data, id } };
}

export async function deleteAdminSupplier(id: string): Promise<{ ok: boolean }> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'suppliersPublic', id));
    batch.delete(doc(db, 'suppliersPrivate', id));
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `suppliersPublic/${id}`);
  }
}

// ── Pro Teams & Collaborator Invitations ──
export async function createAdminTeam(payload: {
  name: string;
  description?: string;
}): Promise<{ team: TeamGroup }> {
  const id = makeId('team');
  const docData = stripUndefined({
    id,
    name: cleanStr(payload.name, 100),
    description: cleanStr(payload.description, 300) || undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'teams', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teams/${id}`);
  }
  return {
    team: {
      id,
      name: String(docData.name),
      description: typeof docData.description === 'string' ? docData.description : undefined,
      createdAt: new Date().toISOString(),
    },
  };
}

export async function updateAdminTeam(
  id: string,
  payload: { name: string; description?: string }
): Promise<{ team: TeamGroup }> {
  const ref = doc(db, 'teams', id);
  try {
    await updateDoc(ref, {
      name: cleanStr(payload.name, 100),
      description: cleanStr(payload.description, 300) ? cleanStr(payload.description, 300) : deleteField(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    const data = snap.data() as Record<string, unknown>;
    return {
      team: {
        id,
        name: String(data.name ?? ''),
        description: typeof data.description === 'string' ? data.description : undefined,
        createdAt: toIsoDate(data.createdAt),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teams/${id}`);
  }
}

export async function deleteAdminTeam(id: string): Promise<{ ok: boolean }> {
  try {
    await deleteDoc(doc(db, 'teams', id));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `teams/${id}`);
  }
}

export async function createAdminTeamMember(payload: {
  name: string;
  email: string;
  phone: string;
  teamId?: string;
  position?: string;
  permissions?: Partial<TeamPermissions>;
  password?: string;
}): Promise<{ member: AuthUser }> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Connexion propriétaire requise.');
  const email = normalizeEmail(payload.email);
  if (!email || !email.includes('@')) {
    throw new Error('Veuillez saisir une adresse e-mail valide.');
  }
  const cleanPerms = sanitizePermissionsPayload(payload.permissions);
  const inviteId = await hashEmailKey(email);
  const inviteDoc = stripUndefined({
    id: inviteId,
    email,
    name: cleanStr(payload.name, 100),
    phone: cleanStr(payload.phone, 40),
    teamId: cleanStr(payload.teamId, 128) || undefined,
    position: cleanStr(payload.position, 100) || undefined,
    permissions: cleanPerms,
    isActive: true,
    invitedBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'teamInvites', inviteId), inviteDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teamInvites/${inviteId}`);
  }
  return {
    member: {
      id: `invite_${inviteId}`,
      name: String(inviteDoc.name),
      email,
      phone: String(inviteDoc.phone ?? ''),
      role: 'admin',
      teamId: typeof inviteDoc.teamId === 'string' ? inviteDoc.teamId : undefined,
      position: typeof inviteDoc.position === 'string' && inviteDoc.position.trim() ? inviteDoc.position.trim() : undefined,
      permissions: cleanPerms,
      isOwner: false,
      isActive: true,
      emailVerified: false,
      emailOptIn: true,
      createdAt: new Date().toISOString(),
    },
  };
}

export async function updateAdminTeamMember(
  id: string,
  payload: {
    name?: string;
    email?: string;
    phone?: string;
    role?: 'buyer' | 'seller' | 'admin';
    buyerType?: BuyerType;
    zoneId?: string;
    teamId?: string;
    position?: string;
    permissions?: Partial<TeamPermissions>;
    isActive?: boolean;
    emailVerified?: boolean;
    emailOptIn?: boolean;
  }
): Promise<{ member: AuthUser }> {
  if (id.startsWith('invite_')) {
    const oldInviteId = id.slice('invite_'.length);
    const oldRef = doc(db, 'teamInvites', oldInviteId);
    try {
      const oldSnap = await getDoc(oldRef);
      if (!oldSnap.exists()) {
        throw new Error('Invitation introuvable.');
      }
      const existingData = oldSnap.data() as Record<string, unknown>;
      const existingEmail = normalizeEmail(existingData.email);
      const hasNewEmail = typeof payload.email === 'string';
      const nextEmail = hasNewEmail ? normalizeEmail(payload.email) : existingEmail;
      if (hasNewEmail && (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail))) {
        throw new Error('Indiquez une adresse e-mail valide.');
      }

      const nextName =
        typeof payload.name === 'string' ? cleanStr(payload.name, 100) : String(existingData.name ?? '');
      if (!nextName) {
        throw new Error('Le nom du collaborateur est requis.');
      }
      const nextPhone =
        typeof payload.phone === 'string' ? cleanStr(payload.phone, 40) : String(existingData.phone ?? '');
      const nextTeamId =
        typeof payload.teamId === 'string'
          ? payload.teamId
            ? cleanStr(payload.teamId, 128)
            : undefined
          : typeof existingData.teamId === 'string'
          ? existingData.teamId
          : undefined;
      const nextPosition =
        typeof payload.position === 'string'
          ? payload.position
            ? cleanStr(payload.position, 100)
            : undefined
          : typeof existingData.position === 'string'
          ? existingData.position
          : undefined;
      const nextPermissions = payload.permissions
        ? sanitizePermissionsPayload(payload.permissions)
        : existingData.permissions && typeof existingData.permissions === 'object'
        ? normalizePermissions(existingData.permissions)
        : normalizePermissions(null);
      const nextActive =
        typeof payload.isActive === 'boolean' ? payload.isActive : existingData.isActive !== false;

      if (nextEmail !== existingEmail) {
        const newInviteId = await hashEmailKey(nextEmail);
        const newRef = doc(db, 'teamInvites', newInviteId);
        const existingTarget = await getDoc(newRef);
        if (existingTarget.exists()) {
          throw new Error('Une invitation existe déjà pour cette adresse e-mail.');
        }
        const newInviteDoc = stripUndefined({
          id: newInviteId,
          email: nextEmail,
          name: nextName,
          phone: nextPhone,
          teamId: nextTeamId,
          position: nextPosition,
          permissions: nextPermissions,
          isActive: nextActive,
          invitedBy: auth.currentUser?.uid ?? String(existingData.invitedBy ?? ''),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const batch = writeBatch(db);
        batch.set(newRef, newInviteDoc);
        batch.delete(oldRef);
        await batch.commit();
        return {
          member: {
            id: `invite_${newInviteId}`,
            name: nextName,
            email: nextEmail,
            phone: nextPhone,
            role: 'admin',
            teamId: nextTeamId,
            position: nextPosition,
            permissions: nextPermissions,
            isOwner: false,
            isActive: nextActive,
            emailVerified: false,
            emailOptIn: true,
            createdAt: toIsoDate(existingData.createdAt),
          },
        };
      }

      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof payload.name === 'string') patch.name = nextName;
      if (typeof payload.phone === 'string') patch.phone = nextPhone;
      if (typeof payload.teamId === 'string') {
        patch.teamId = nextTeamId ?? deleteField();
      }
      if (typeof payload.position === 'string') {
        patch.position = nextPosition ?? deleteField();
      }
      if (payload.permissions) {
        patch.permissions = nextPermissions;
      }
      if (typeof payload.isActive === 'boolean') patch.isActive = nextActive;

      await updateDoc(oldRef, patch);
      return {
        member: {
          id,
          name: nextName,
          email: existingEmail,
          phone: nextPhone,
          role: 'admin',
          teamId: nextTeamId,
          position: nextPosition,
          permissions: nextPermissions,
          isOwner: false,
          isActive: nextActive,
          emailVerified: false,
          emailOptIn: true,
          createdAt: toIsoDate(existingData.createdAt),
        },
      };
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('Invitation') ||
          err.message.includes('adresse e-mail') ||
          err.message.includes('nom du collaborateur'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `teamInvites/${oldInviteId}`);
    }
  }

  const ref = doc(db, 'users', id);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      throw new Error('Compte introuvable.');
    }
    const existingData = existingSnap.data() as Record<string, unknown>;
    const isTargetOwner = BOOTSTRAPPED_ADMIN_EMAILS.includes(normalizeEmail(existingData.email));

    const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof payload.name === 'string') patch.name = cleanStr(payload.name, 100);
    if (typeof payload.email === 'string') {
      const nextEmail = normalizeEmail(payload.email);
      if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        throw new Error('Indiquez une adresse e-mail valide.');
      }
      patch.email = nextEmail;
    }
    if (typeof payload.phone === 'string') patch.phone = cleanStr(payload.phone, 40);
    if (typeof payload.emailVerified === 'boolean') patch.emailVerified = payload.emailVerified;
    if (typeof payload.emailOptIn === 'boolean') patch.emailOptIn = payload.emailOptIn;

    if (isTargetOwner) {
      if (payload.role && payload.role !== 'admin') {
        throw new Error('Le rôle d’un compte Propriétaire ne peut pas être retiré.');
      }
      if (payload.isActive === false) {
        throw new Error('Un compte Propriétaire ne peut pas être suspendu.');
      }
      if (typeof payload.teamId === 'string') {
        patch.teamId = payload.teamId ? cleanStr(payload.teamId, 128) : deleteField();
      }
      if (typeof payload.position === 'string') {
        patch.position = payload.position ? cleanStr(payload.position, 100) : deleteField();
      }
    } else {
      if (typeof payload.isActive === 'boolean') patch.isActive = payload.isActive;

      if (payload.role === 'buyer') {
        patch.role = 'buyer';
        patch.buyerType = payload.buyerType ?? 'particulier';
        if ('zoneId' in existingData) patch.zoneId = deleteField();
        if ('teamId' in existingData) patch.teamId = deleteField();
        if ('position' in existingData) patch.position = deleteField();
        if ('permissions' in existingData) patch.permissions = deleteField();
        if ('inviteId' in existingData) patch.inviteId = deleteField();
      } else if (payload.role === 'seller') {
        patch.role = 'seller';
        if (typeof payload.zoneId === 'string') {
          patch.zoneId = payload.zoneId ? cleanStr(payload.zoneId, 128) : deleteField();
        }
        if ('buyerType' in existingData) patch.buyerType = deleteField();
        if ('teamId' in existingData) patch.teamId = deleteField();
        if ('position' in existingData) patch.position = deleteField();
        if ('permissions' in existingData) patch.permissions = deleteField();
        if ('inviteId' in existingData) patch.inviteId = deleteField();
      } else {
        if (payload.role === 'admin') {
          patch.role = 'admin';
          if ('buyerType' in existingData) patch.buyerType = deleteField();
          if ('zoneId' in existingData) patch.zoneId = deleteField();
        }
        if (typeof payload.teamId === 'string') {
          patch.teamId = payload.teamId ? cleanStr(payload.teamId, 128) : deleteField();
        }
        if (typeof payload.position === 'string') {
          patch.position = payload.position ? cleanStr(payload.position, 100) : deleteField();
        }
        if (payload.permissions) {
          patch.permissions = sanitizePermissionsPayload(payload.permissions);
        }
      }
    }

    await updateDoc(ref, patch);
    const snap = await getDoc(ref);
    return { member: mapUserDoc(snap.id, snap.data() as Record<string, unknown>) };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Propriétaire') ||
        err.message.includes('introuvable') ||
        err.message.includes('adresse e-mail'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${id}`);
  }
}

export async function deleteAdminTeamMember(id: string): Promise<{ ok: boolean }> {
  if (id.startsWith('invite_')) {
    const inviteId = id.slice('invite_'.length);
    try {
      await deleteDoc(doc(db, 'teamInvites', inviteId));
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teamInvites/${inviteId}`);
    }
  }
  if (id === auth.currentUser?.uid) {
    throw new Error('Vous ne pouvez pas supprimer votre propre compte actif.');
  }
  try {
    const ref = doc(db, 'users', id);
    const snap = await getDoc(ref);
    const batch = writeBatch(db);
    batch.delete(ref);
    if (snap.exists()) {
      const email = normalizeEmail(snap.data().email);
      if (email) {
        const inviteId = await hashEmailKey(email);
        batch.delete(doc(db, 'teamInvites', inviteId));
      }
    }
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
  }
}

// ── Admin Buyers & Sellers Accounts ──
export async function fetchAdminUsers(): Promise<{ users: AuthUser[] }> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users'),
        where('role', 'in', ['buyer', 'seller']),
        limit(500)
      )
    );
    const users = snap.docs
      .map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { users };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function createAdminUser(payload: {
  role: 'buyer' | 'seller';
  name: string;
  email: string;
  phone: string;
  password?: string;
  buyerType?: BuyerType;
  zoneId?: string;
  emailVerified?: boolean;
  emailOptIn?: boolean;
}): Promise<{ user: AuthUser }> {
  const id = makeId('usr');
  const docData = stripUndefined({
    id,
    name: cleanStr(payload.name, 100),
    email: normalizeEmail(payload.email),
    phone: cleanStr(payload.phone, 40),
    role: payload.role,
    buyerType: payload.role === 'buyer' ? payload.buyerType ?? 'particulier' : undefined,
    zoneId: payload.role === 'seller' && payload.zoneId ? cleanStr(payload.zoneId, 128) : undefined,
    isActive: true,
    emailVerified: Boolean(payload.emailVerified),
    emailOptIn: payload.emailOptIn !== false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'users', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${id}`);
  }
  return { user: mapUserDoc(id, { ...docData, createdAt: new Date().toISOString() }) };
}

export async function updateAdminUser(
  id: string,
  payload: {
    name?: string;
    email?: string;
    phone?: string;
    role?: 'buyer' | 'seller' | 'admin';
    buyerType?: BuyerType;
    zoneId?: string;
    teamId?: string;
    position?: string;
    permissions?: Partial<TeamPermissions>;
    emailVerified?: boolean;
    emailOptIn?: boolean;
    isActive?: boolean;
  }
): Promise<{ user: AuthUser }> {
  const ref = doc(db, 'users', id);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      throw new Error('Compte introuvable.');
    }
    const existingData = existingSnap.data() as Record<string, unknown>;
    const isTargetOwner = BOOTSTRAPPED_ADMIN_EMAILS.includes(normalizeEmail(existingData.email));

    const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof payload.name === 'string') patch.name = cleanStr(payload.name, 100);
    if (typeof payload.email === 'string') {
      const nextEmail = normalizeEmail(payload.email);
      if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        throw new Error('Indiquez une adresse e-mail valide.');
      }
      patch.email = nextEmail;
    }
    if (typeof payload.phone === 'string') patch.phone = cleanStr(payload.phone, 40);
    if (typeof payload.emailVerified === 'boolean') patch.emailVerified = payload.emailVerified;
    if (typeof payload.emailOptIn === 'boolean') patch.emailOptIn = payload.emailOptIn;

    if (isTargetOwner) {
      if (payload.role && payload.role !== 'admin') {
        throw new Error('Le rôle d’un compte Propriétaire ne peut pas être retiré.');
      }
      if (payload.isActive === false) {
        throw new Error('Un compte Propriétaire ne peut pas être suspendu.');
      }
      if (typeof payload.teamId === 'string') {
        patch.teamId = payload.teamId ? cleanStr(payload.teamId, 128) : deleteField();
      }
      if (typeof payload.position === 'string') {
        patch.position = payload.position ? cleanStr(payload.position, 100) : deleteField();
      }
    } else {
      if (typeof payload.isActive === 'boolean') patch.isActive = payload.isActive;

      if (payload.role === 'buyer') {
        patch.role = 'buyer';
        patch.buyerType = payload.buyerType ?? 'particulier';
        if ('zoneId' in existingData) patch.zoneId = deleteField();
        if ('teamId' in existingData) patch.teamId = deleteField();
        if ('position' in existingData) patch.position = deleteField();
        if ('permissions' in existingData) patch.permissions = deleteField();
        if ('inviteId' in existingData) patch.inviteId = deleteField();
      } else if (payload.role === 'seller') {
        patch.role = 'seller';
        if (typeof payload.zoneId === 'string') {
          patch.zoneId = payload.zoneId ? cleanStr(payload.zoneId, 128) : deleteField();
        }
        if ('buyerType' in existingData) patch.buyerType = deleteField();
        if ('teamId' in existingData) patch.teamId = deleteField();
        if ('position' in existingData) patch.position = deleteField();
        if ('permissions' in existingData) patch.permissions = deleteField();
        if ('inviteId' in existingData) patch.inviteId = deleteField();
      } else if (payload.role === 'admin') {
        patch.role = 'admin';
        patch.permissions = sanitizePermissionsPayload(payload.permissions ?? {});
        if ('buyerType' in existingData) patch.buyerType = deleteField();
        if ('zoneId' in existingData) patch.zoneId = deleteField();
        if (typeof payload.teamId === 'string') {
          patch.teamId = payload.teamId ? cleanStr(payload.teamId, 128) : deleteField();
        }
        if (typeof payload.position === 'string') {
          patch.position = payload.position ? cleanStr(payload.position, 100) : deleteField();
        }
      } else {
        if (payload.buyerType) patch.buyerType = payload.buyerType;
        if (typeof payload.zoneId === 'string') {
          patch.zoneId = payload.zoneId ? cleanStr(payload.zoneId, 128) : deleteField();
        }
        if (typeof payload.teamId === 'string') {
          patch.teamId = payload.teamId ? cleanStr(payload.teamId, 128) : deleteField();
        }
        if (typeof payload.position === 'string') {
          patch.position = payload.position ? cleanStr(payload.position, 100) : deleteField();
        }
        if (payload.permissions) {
          patch.permissions = sanitizePermissionsPayload(payload.permissions);
        }
      }
    }

    await updateDoc(ref, patch);
    const snap = await getDoc(ref);
    return { user: mapUserDoc(snap.id, snap.data() as Record<string, unknown>) };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Propriétaire') ||
        err.message.includes('introuvable') ||
        err.message.includes('adresse e-mail'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${id}`);
  }
}

export async function deleteAdminUser(
  id: string,
  removeProducts = false
): Promise<{ ok: boolean; removedProducts?: number }> {
  try {
    const userRef = doc(db, 'users', id);
    const userSnap = await getDoc(userRef);
    let removedProducts = 0;

    const batch = writeBatch(db);
    if (userSnap.exists() && userSnap.data().role === 'seller') {
      const prodSnap = await getDocs(
        query(collection(db, 'products'), where('ownerUserId', '==', id), limit(100))
      );
      if (removeProducts) {
        prodSnap.docs.forEach((pDoc) => {
          batch.delete(pDoc.ref);
          batch.delete(doc(db, 'productCosts', pDoc.id));
          removedProducts += 1;
        });
      } else {
        prodSnap.docs.forEach((pDoc) => {
          batch.update(pDoc.ref, { ownerUserId: deleteField(), updatedAt: serverTimestamp() });
          batch.update(doc(db, 'productCosts', pDoc.id), {
            ownerUserId: deleteField(),
            updatedAt: serverTimestamp(),
          });
        });
      }
    }

    batch.delete(userRef);
    await batch.commit();
    return { ok: true, removedProducts };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
  }
}

// ── Admin Emails & Logs (Firestore journal mode until Resend/SMTP is activated) ──
export async function fetchAdminEmails(options?: {
  canReadUsers?: boolean;
}): Promise<EmailOverviewData> {
  const canReadUsers = options?.canReadUsers !== false;
  try {
    const [providerInfo, autoSnap, logsSnap, usersSnap] = await Promise.all([
      fetchEmailProviderStatus(),
      getDoc(doc(db, 'emailAutomation', 'config')),
      getDocs(query(collection(db, 'emailLogs'), limit(100))),
      canReadUsers
        ? getDocs(
            query(
              collection(db, 'users'),
              where('role', 'in', ['buyer', 'seller']),
              limit(500)
            )
          )
        : Promise.resolve(null),
    ]);

    const automation: EmailAutomationSettings = autoSnap.exists()
      ? { ...DEFAULT_EMAIL_AUTOMATION, ...(autoSnap.data() as Partial<EmailAutomationSettings>) }
      : DEFAULT_EMAIL_AUTOMATION;

    const logs: EmailLogEntry[] = logsSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          type: String(data.type ?? 'campaign') as EmailLogEntry['type'],
          recipientEmail: String(data.recipientEmail ?? ''),
          recipientName: String(data.recipientName ?? ''),
          subject: String(data.subject ?? ''),
          status: (data.status === 'envoye' || data.status === 'erreur' ? data.status : 'simule') as EmailLogEntry['status'],
          provider: (data.provider === 'resend' || data.provider === 'smtp' ? data.provider : 'none') as EmailProviderKind,
          error: typeof data.error === 'string' ? data.error : undefined,
          createdAt: toIsoDate(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const activeUsers = usersSnap
      ? usersSnap.docs
          .map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
          .filter((u) => u.isActive !== false)
      : [];

    return {
      configured: providerInfo.configured,
      provider: providerInfo.provider,
      fromAddress: providerInfo.fromAddress,
      automation,
      stats: {
        totalRecipients: activeUsers.length,
        verifiedCount: activeUsers.filter((u) => u.emailVerified).length,
        unverifiedCount: activeUsers.filter((u) => !u.emailVerified).length,
        optedInCount: activeUsers.filter((u) => u.emailOptIn !== false).length,
        buyersOptInCount: activeUsers.filter((u) => u.role === 'buyer' && u.emailOptIn !== false).length,
        sellersOptInCount: activeUsers.filter((u) => u.role === 'seller' && u.emailOptIn !== false).length,
        sentCount: logs.filter((l) => l.status === 'envoye').length,
        simulatedCount: logs.filter((l) => l.status === 'simule').length,
        errorCount: logs.filter((l) => l.status === 'erreur').length,
      },
      logs: logs.slice(0, 60),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'emailAutomation/config');
  }
}

export async function updateAdminEmailSettings(
  payload: Partial<EmailAutomationSettings>
): Promise<{ automation: EmailAutomationSettings }> {
  const next: EmailAutomationSettings = {
    welcomeEnabled: payload.welcomeEnabled ?? DEFAULT_EMAIL_AUTOMATION.welcomeEnabled,
    transactionalEnabled: payload.transactionalEnabled ?? DEFAULT_EMAIL_AUTOMATION.transactionalEnabled,
    reminderEnabled: payload.reminderEnabled ?? DEFAULT_EMAIL_AUTOMATION.reminderEnabled,
    reminderIntervalDays: Math.min(365, Math.max(1, Math.round(cleanNum(payload.reminderIntervalDays, 14, 1, 365)))),
    buyerReminderSubject: cleanStr(payload.buyerReminderSubject ?? DEFAULT_EMAIL_AUTOMATION.buyerReminderSubject, 200),
    buyerReminderMessage: cleanStr(payload.buyerReminderMessage ?? DEFAULT_EMAIL_AUTOMATION.buyerReminderMessage, 2000),
    sellerReminderSubject: cleanStr(payload.sellerReminderSubject ?? DEFAULT_EMAIL_AUTOMATION.sellerReminderSubject, 200),
    sellerReminderMessage: cleanStr(payload.sellerReminderMessage ?? DEFAULT_EMAIL_AUTOMATION.sellerReminderMessage, 2000),
  };
  try {
    await setDoc(doc(db, 'emailAutomation', 'config'), { ...next, updatedAt: serverTimestamp() });
    return { automation: next };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'emailAutomation/config');
  }
}

async function appendEmailLog(entry: Omit<EmailLogEntry, 'id' | 'createdAt'>): Promise<EmailLogEntry> {
  const id = makeId('eml');
  const docData = stripUndefined({
    id,
    type: entry.type,
    recipientEmail: cleanStr(entry.recipientEmail, 160),
    recipientName: cleanStr(entry.recipientName, 120),
    subject: cleanStr(entry.subject, 200),
    status: entry.status,
    provider: entry.provider,
    error: entry.error ? cleanStr(entry.error, 400) : undefined,
    createdAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'emailLogs', id), docData);
  return { ...entry, id, createdAt: new Date().toISOString() };
}

interface ServerSendEmailResult {
  configured: boolean;
  provider: EmailProviderKind;
  sent: number;
  simulated: number;
  errors: number;
  results: Array<{
    email: string;
    status: 'envoye' | 'simule' | 'erreur';
    provider: EmailProviderKind;
    error?: string;
  }>;
}

async function callServerSendEmails(payload: {
  recipients: Array<{ email: string; name?: string }>;
  subject: string;
  headline?: string;
  message: string;
  ctaLabel?: string;
}): Promise<ServerSendEmailResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Connexion requise pour envoyer des e-mails.');
  }
  const token = await user.getIdToken();
  const res = await fetch('/api/emails/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as Partial<ServerSendEmailResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `Échec de l’envoi (${res.status}).`);
  }
  return {
    configured: Boolean(json.configured),
    provider: json.provider ?? 'none',
    sent: Number(json.sent ?? 0),
    simulated: Number(json.simulated ?? 0),
    errors: Number(json.errors ?? 0),
    results: Array.isArray(json.results) ? json.results : [],
  };
}

export async function sendAdminTestEmail(toEmail?: string): Promise<{ log: EmailLogEntry }> {
  const target = normalizeEmail(toEmail || auth.currentUser?.email);
  const recipientName = auth.currentUser?.displayName || 'Test Équipe';
  const subject = 'Test e-mail AGRI-D MARKET';
  const message =
    'Ceci est un e-mail de test envoyé depuis votre tableau de bord AGRI-D MARKET.\n\nSi vous recevez ce message, votre service d’envoi d’e-mails est bien connecté et opérationnel.';

  const dispatch = await callServerSendEmails({
    recipients: [{ email: target, name: recipientName }],
    subject,
    headline: 'Connexion e-mail confirmée',
    message,
    ctaLabel: 'Ouvrir AGRI-D MARKET',
  });
  const item = dispatch.results[0];
  const log = await appendEmailLog({
    type: 'campaign',
    recipientEmail: target,
    recipientName,
    subject,
    status: item?.status ?? (dispatch.configured ? 'erreur' : 'simule'),
    provider: item?.provider ?? dispatch.provider,
    error: item?.error,
  });
  return { log };
}

export async function runAdminAutoReminders(): Promise<{
  eligible: number;
  sent: number;
  simulated: number;
  errors: number;
}> {
  const [autoSnap, usersSnap] = await Promise.all([
    getDoc(doc(db, 'emailAutomation', 'config')),
    getDocs(
      query(
        collection(db, 'users'),
        where('role', 'in', ['buyer', 'seller']),
        limit(500)
      )
    ),
  ]);
  const automation: EmailAutomationSettings = autoSnap.exists()
    ? { ...DEFAULT_EMAIL_AUTOMATION, ...(autoSnap.data() as Partial<EmailAutomationSettings>) }
    : DEFAULT_EMAIL_AUTOMATION;

  const targets = usersSnap.docs
    .map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
    .filter((u) => u.isActive !== false && u.emailOptIn !== false && (u.role === 'buyer' || u.role === 'seller'));

  const batch = targets.slice(0, 50);
  const buyers = batch.filter((u) => u.role === 'buyer');
  const sellers = batch.filter((u) => u.role === 'seller');

  let sent = 0;
  let simulated = 0;
  let errors = 0;

  const sendGroup = async (
    group: typeof batch,
    subject: string,
    message: string
  ) => {
    if (group.length === 0) return;
    const dispatch = await callServerSendEmails({
      recipients: group.map((u) => ({ email: u.email, name: u.name })),
      subject,
      message,
      ctaLabel: 'Retourner sur AGRI-D MARKET',
    });
    sent += dispatch.sent;
    simulated += dispatch.simulated;
    errors += dispatch.errors;

    for (const u of group) {
      const outcome = dispatch.results.find((r) => r.email === u.email.toLowerCase());
      await appendEmailLog({
        type: 'auto_reminder',
        recipientEmail: u.email,
        recipientName: u.name,
        subject: cleanStr(subject, 200),
        status: outcome?.status ?? (dispatch.configured ? 'erreur' : 'simule'),
        provider: outcome?.provider ?? dispatch.provider,
        error: outcome?.error,
      });
      if (outcome?.status === 'envoye') {
        try {
          await updateDoc(doc(db, 'users', u.id), {
            lastReminderSentAt: new Date().toISOString(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking: reminder email was already sent.
        }
      }
    }
  };

  await sendGroup(buyers, automation.buyerReminderSubject, automation.buyerReminderMessage);
  await sendGroup(sellers, automation.sellerReminderSubject, automation.sellerReminderMessage);

  return { eligible: targets.length, sent, simulated, errors };
}

export async function markUserReminderSent(
  userId: string,
  sentAt: string | null = new Date().toISOString()
): Promise<{ lastReminderSentAt?: string }> {
  const ref = doc(db, 'users', userId);
  const cleanTimestamp = sentAt ? cleanStr(sentAt, 60) : null;
  try {
    await updateDoc(ref, {
      lastReminderSentAt: cleanTimestamp ?? deleteField(),
      updatedAt: serverTimestamp(),
    });
    return { lastReminderSentAt: cleanTimestamp ?? undefined };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function sendAdminEmailCampaign(payload: {
  audience: EmailAudience;
  subject: string;
  headline?: string;
  message: string;
  ctaLabel?: string;
}): Promise<{ targeted: number; sent: number; simulated: number; errors: number }> {
  const usersSnap =
    payload.audience === 'team'
      ? await getDocs(query(collection(db, 'users'), limit(500)))
      : await getDocs(
          query(
            collection(db, 'users'),
            where('role', 'in', ['buyer', 'seller']),
            limit(500)
          )
        );
  const all = usersSnap.docs
    .map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
    .filter((u) => u.isActive !== false);

  const targets = all.filter((u) => {
    if (payload.audience === 'buyers') return u.role === 'buyer' && u.emailOptIn !== false;
    if (payload.audience === 'sellers') return u.role === 'seller' && u.emailOptIn !== false;
    if (payload.audience === 'team') return u.role === 'admin';
    if (payload.audience === 'unverified') return !u.emailVerified;
    return u.emailOptIn !== false;
  });

  const batch = targets.slice(0, 50);
  if (batch.length === 0) {
    return { targeted: 0, sent: 0, simulated: 0, errors: 0 };
  }

  const dispatch = await callServerSendEmails({
    recipients: batch.map((u) => ({ email: u.email, name: u.name })),
    subject: cleanStr(payload.subject, 200),
    headline: payload.headline ? cleanStr(payload.headline, 160) : undefined,
    message: cleanStr(payload.message, 5000),
    ctaLabel: payload.ctaLabel ? cleanStr(payload.ctaLabel, 80) : undefined,
  });

  for (const u of batch) {
    const outcome = dispatch.results.find((r) => r.email === u.email.toLowerCase());
    await appendEmailLog({
      type: 'campaign',
      recipientEmail: u.email,
      recipientName: u.name,
      subject: cleanStr(payload.subject, 200),
      status: outcome?.status ?? (dispatch.configured ? 'erreur' : 'simule'),
      provider: outcome?.provider ?? dispatch.provider,
      error: outcome?.error,
    });
  }

  return {
    targeted: targets.length,
    sent: dispatch.sent,
    simulated: dispatch.simulated,
    errors: dispatch.errors,
  };
}

export async function clearAdminEmailLogs(): Promise<{ ok: boolean }> {
  try {
    const snap = await getDocs(query(collection(db, 'emailLogs'), limit(200)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'emailLogs');
  }
}

// ── Export & Catalog Initialization ──
export async function fetchAdminExport(): Promise<Record<string, unknown>> {
  const [overview, usersRes, emailsRes] = await Promise.all([
    fetchAdminOverview(),
    fetchAdminUsers(),
    fetchAdminEmails(),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    settings: overview.settings,
    suppliers: overview.suppliers,
    products: overview.products,
    orders: overview.orders,
    teams: overview.teams,
    teamMembers: overview.teamMembers,
    users: usersRes.users,
    emailAutomation: emailsRes.automation,
    emailLogs: emailsRes.logs,
  };
}

export async function resetAdminCatalog(): Promise<AdminOverviewData> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'marketplace'), buildSettingsPayload(INITIAL_MARKETPLACE_STATE.settings));

    for (const s of INITIAL_MARKETPLACE_STATE.suppliers) {
      batch.set(doc(db, 'suppliersPublic', s.id), {
        id: s.id,
        zoneLabel: s.zoneLabel,
        city: s.city,
        region: s.region,
        specialty: s.specialty,
        deliveryDelay: s.deliveryDelay,
        summary: s.summary,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'suppliersPrivate', s.id), {
        id: s.id,
        internalName: s.internalName,
        internalPhone: s.internalPhone,
        updatedAt: serverTimestamp(),
      });
    }

    for (const p of INITIAL_MARKETPLACE_STATE.products) {
      const { productDoc, costDoc } = buildProductPayloads(p.id, p, {
        isCreate: true,
        approvalStatus: p.approvalStatus,
      });
      batch.set(doc(db, 'products', p.id), productDoc);
      batch.set(doc(db, 'productCosts', p.id), costDoc);
    }

    for (const t of DEFAULT_TEAMS) {
      batch.set(doc(db, 'teams', t.id), stripUndefined({
        id: t.id,
        name: t.name,
        description: t.description,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }

    batch.set(doc(db, 'emailAutomation', 'config'), {
      ...DEFAULT_EMAIL_AUTOMATION,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return await fetchAdminOverview();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'resetAdminCatalog');
  }
}
