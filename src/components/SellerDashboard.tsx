import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
  Truck,
  UserCog,
  Users,
} from 'lucide-react';
import type {
  AdminStats,
  ApprovalStatus,
  AuthUser,
  BuyerType,
  HeroCoverConfig,
  MarketplaceSettings,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  SupplierZone,
  TeamGroup,
  TeamPermissions,
} from '../types/marketplace';
import { hasTeamPermission, isOwnerUser } from '../utils/api';
import { PRODUCT_CATEGORIES } from '../data/seedData';
import {
  ORDER_STATUS_META,
  formatDateFr,
  formatFcfa,
  formatPricePerKg,
  formatWeight,
  normalizePriceTiers,
} from '../utils/format';
import {
  buildTeamBuyerFollowUpUrl,
  buildWhatsappUrl,
  formatPhoneDisplay,
  sanitizeWhatsappNumber,
} from '../utils/whatsapp';
import { ArtisanImage } from './ArtisanImage';
import { HeroCoverEditor } from './HeroCoverEditor';
import { SellerProductModal } from './SellerProductModal';
import { SellerShopModal } from './SellerShopModal';
import { TeamManagementPanel } from './TeamManagementPanel';
import { EmailAutomationPanel } from './EmailAutomationPanel';
import { AdminUsersPanel } from './AdminUsersPanel';
import { AdminOrderEditModal } from './AdminOrderEditModal';
import { AdminOrderTrackingForm } from './AdminOrderTrackingForm';
import { AdminReportsPanel } from './AdminReportsPanel';

export type TeamTab = 'overview' | 'orders' | 'products' | 'cover' | 'users' | 'team' | 'emails' | 'reports' | 'settings';

interface SellerDashboardProps {
  initialTab?: TeamTab;
  tabRequestKey?: number;
  currentUser: AuthUser;
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
  orders: Order[];
  teams: TeamGroup[];
  teamMembers: AuthUser[];
  stats: AdminStats | null;
  onUpdateSettings: (next: MarketplaceSettings) => void;
  onSaveProduct: (data: Omit<Product, 'id' | 'createdAt'>, existingId?: string) => Promise<void> | void;
  onDeleteProduct: (productId: string) => void;
  onSetApprovalStatus: (productId: string, status: ApprovalStatus) => void;
  onAdjustProductStock: (productId: string, delta: number) => void;
  onUpdateOrder: (
    orderId: string,
    patch: { status?: OrderStatus; negotiatedTotal?: number; teamNote?: string }
  ) => void;
  onUpdateOrderFull: (
    orderId: string,
    payload: {
      reference: string;
      status: OrderStatus;
      customer: Order['customer'];
      items: Order['items'];
      shippingEstimate: number;
      negotiatedTotal: number | null;
      teamNote: string;
    }
  ) => Promise<void>;
  onUpdateOrderTracking: (
    orderId: string,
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
  ) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onSaveSupplier: (data: Omit<SupplierZone, 'id'>, existingId?: string) => void;
  onDeleteSupplier: (supplierId: string) => Promise<void>;
  onCreateTeam: (payload: { name: string; description?: string }) => Promise<void>;
  onUpdateTeam: (id: string, payload: { name: string; description?: string }) => Promise<void>;
  onDeleteTeam: (id: string) => Promise<void>;
  onCreateTeamMember: (payload: {
    name: string;
    email: string;
    phone: string;
    teamId?: string;
    position?: string;
    permissions?: TeamPermissions;
    password: string;
  }) => Promise<void>;
  onUpdateTeamMember: (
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
      permissions?: TeamPermissions;
      isActive?: boolean;
      emailVerified?: boolean;
      emailOptIn?: boolean;
    }
  ) => Promise<void>;
  onDeleteTeamMember: (id: string) => Promise<void>;
  onRefreshAdmin: () => void;
  onExportData: () => Promise<void>;
  onResetCatalog: () => Promise<void>;
  onToast: (message: string) => void;
  onLogout: () => void;
  onBackToStorefront: () => void;
}

export function SellerDashboard({
  initialTab = 'overview',
  tabRequestKey = 0,
  currentUser,
  settings,
  suppliers,
  products,
  orders,
  teams,
  teamMembers,
  stats,
  onUpdateSettings,
  onSaveProduct,
  onDeleteProduct,
  onSetApprovalStatus,
  onAdjustProductStock,
  onUpdateOrder,
  onUpdateOrderFull,
  onUpdateOrderTracking,
  onDeleteOrder,
  onSaveSupplier,
  onDeleteSupplier,
  onCreateTeam,
  onUpdateTeam,
  onDeleteTeam,
  onCreateTeamMember,
  onUpdateTeamMember,
  onDeleteTeamMember,
  onRefreshAdmin,
  onExportData,
  onResetCatalog,
  onToast,
  onLogout,
  onBackToStorefront,
}: SellerDashboardProps) {
  const owner = isOwnerUser(currentUser);
  const canProducts = hasTeamPermission(currentUser, 'products');
  const canOrders = hasTeamPermission(currentUser, 'orders');
  const canCover = hasTeamPermission(currentUser, 'cover');
  const canUsers = hasTeamPermission(currentUser, 'users');
  const canEmails = hasTeamPermission(currentUser, 'emails');
  const canCosts = hasTeamPermission(currentUser, 'costs');

  const isTabAllowed = (t: TeamTab): boolean => {
    if (t === 'overview') return true;
    if (t === 'orders') return canOrders;
    if (t === 'products') return canProducts;
    if (t === 'cover') return canCover;
    if (t === 'users') return canUsers;
    if (t === 'emails') return owner || canEmails || canUsers;
    if (t === 'reports') return owner || canUsers || (canOrders && canCosts);
    return owner; // 'team' & 'settings' are Owner-only
  };

  const [tab, setTab] = useState<TeamTab>(isTabAllowed(initialTab) ? initialTab : 'overview');

  useEffect(() => {
    setTab(isTabAllowed(initialTab) ? initialTab : 'overview');
  }, [initialTab, tabRequestKey, owner, canOrders, canProducts, canCover, canUsers, canEmails, canCosts]);
  const [productSearch, setProductSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierZone | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [confirmDeleteZoneId, setConfirmDeleteZoneId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Team settings draft
  const [brandNameDraft, setBrandNameDraft] = useState(settings.brandName);
  const [footerTaglineDraft, setFooterTaglineDraft] = useState(
    settings.footerTagline ?? ''
  );
  const [waDraft, setWaDraft] = useState(settings.centralWhatsappNumber);
  const [waSecondaryDraft, setWaSecondaryDraft] = useState(
    settings.secondaryWhatsappNumber
  );
  const [emailDraft, setEmailDraft] = useState(settings.contactEmail);
  const [teamNameDraft, setTeamNameDraft] = useState(settings.teamDisplayName);
  const [freeThresholdDraft, setFreeThresholdDraft] = useState(
    String(settings.freeShippingThreshold)
  );

  const supplierMap = useMemo(() => {
    const map = new Map<string, SupplierZone>();
    suppliers.forEach((s) => map.set(s.id, s));
    return map;
  }, [suppliers]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const sup = supplierMap.get(p.supplierId);
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (sup?.zoneLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, supplierMap]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const metrics = useMemo(() => {
    const floorMap = new Map<string, number>();
    products.forEach((p) => floorMap.set(p.id, p.floorPrice || 0));
    const activeOrders = orders.filter((o) => o.status !== 'annulee');
    const revenue = activeOrders.reduce(
      (sum, o) => sum + (o.negotiatedTotal ?? o.estimatedTotal),
      0
    );
    const inNegotiation = activeOrders.filter(
      (o) => o.status === 'nouvelle' || o.status === 'negociation_whatsapp'
    ).length;
    const totalSupplierCost = activeOrders.reduce(
      (sum, o) =>
        sum +
        o.items.reduce((s, item) => {
          const unitFloor = item.floorPrice > 0 ? item.floorPrice : floorMap.get(item.productId) ?? 0;
          return s + unitFloor * item.quantity;
        }, 0),
      0
    );
    const grossMargin = Math.max(0, revenue - totalSupplierCost);
    const pendingProducts = products.filter((p) => p.approvalStatus === 'en_attente').length;
    const approvedProducts = products.filter((p) => p.approvalStatus === 'approuve').length;
    return { revenue, inNegotiation, grossMargin, pendingProducts, approvedProducts };
  }, [orders, products]);

  const revenueByCategory = useMemo(() => {
    const totals: Record<ProductCategory, number> = {
      Céréales: 0,
      Tubercules: 0,
      Légumes: 0,
      Légumineuses: 0,
      'Huiles & Épices': 0,
    };
    const catMap = new Map<string, ProductCategory>();
    products.forEach((p) => catMap.set(p.id, p.category));
    orders.forEach((o) => {
      if (o.status === 'annulee') return;
      o.items.forEach((item) => {
        const cat = catMap.get(item.productId) ?? 'Céréales';
        totals[cat] += item.unitPrice * item.quantity;
      });
    });
    const max = Math.max(...Object.values(totals), 1);
    return PRODUCT_CATEGORIES.map((category) => ({
      category,
      revenue: totals[category],
      percent: (totals[category] / max) * 100,
    }));
  }, [orders, products]);

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeWhatsappNumber(waDraft);
    const cleanedSecondary = sanitizeWhatsappNumber(waSecondaryDraft);
    onUpdateSettings({
      ...settings,
      brandName: brandNameDraft.trim() || settings.brandName,
      footerTagline: footerTaglineDraft.trim(),
      centralWhatsappNumber: cleaned || settings.centralWhatsappNumber,
      secondaryWhatsappNumber: cleanedSecondary,
      contactEmail: emailDraft.trim(),
      teamDisplayName: teamNameDraft.trim() || settings.teamDisplayName,
      freeShippingThreshold:
        Math.max(0, parseInt(freeThresholdDraft, 10)) || settings.freeShippingThreshold,
    });
  };

  const allNavItems: { id: TeamTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
    {
      id: 'orders',
      label: `Négociations (${orders.length})`,
      icon: ShoppingBag,
    },
    {
      id: 'products',
      label: `Catalogue (${products.length})`,
      icon: Package,
    },
    { id: 'cover', label: 'Couverture du site', icon: ImageIcon },
    {
      id: 'users',
      label: `Utilisateurs (${(stats?.buyerCount ?? 0) + (stats?.sellerCount ?? 0)})`,
      icon: UserCog,
    },
    { id: 'team', label: `Nos équipes (${teams.length})`, icon: Users },
    { id: 'reports', label: 'Marges & Excel', icon: FileSpreadsheet },
    { id: 'emails', label: 'Relances & E-mails', icon: MessageCircle },
    { id: 'settings', label: 'Site, WhatsApp & Zones', icon: Settings },
  ];
  const navItems = allNavItems.filter((item) => isTabAllowed(item.id));

  const handleSaveHeroCover = (heroCover: HeroCoverConfig) => {
    onUpdateSettings({
      ...settings,
      heroCover,
    });
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8F9F8]">
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
        {/* Admin Header */}
        <div className="flex flex-col gap-4 border-b border-[#E2E5E2] pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retour au marché</span>
            </button>
            <h1 className="mt-2 font-display text-3xl font-normal tracking-[-0.01em] text-[#141916]">
              Desk Équipe AGRI-D
            </h1>
            <p className="mt-1 text-xs text-[#525C55]">
              Connecté : {currentUser.name} ({currentUser.email}) ·{' '}
              <span className="font-medium text-[#1F4A3A]">
                {owner ? 'Propriétaire (accès complet)' : 'Collaborateur (accès limité)'}
              </span>
              {owner ? (
                <>
                  {' '}· WhatsApp : {formatPhoneDisplay(settings.centralWhatsappNumber)}
                  {settings.secondaryWhatsappNumber
                    ? ` / ${formatPhoneDisplay(settings.secondaryWhatsappNumber)}`
                    : ''}
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canProducts ? (
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-2 text-sm font-medium text-white hover:bg-[#16362A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nouveau produit</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        {/* TEAM NEGOTIATION DESK (Admin only) */}
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
            <aside className="lg:col-span-3">
              <nav
                aria-label="Navigation desk équipe"
                className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:pb-0"
              >
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`flex min-h-[42px] items-center gap-2.5 rounded-md px-3.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#EBF1EE] text-[#1F4A3A]'
                          : 'text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>

            <div className="min-w-0 lg:col-span-9">
              {/* Overview */}
              {tab === 'overview' ? (
                <div className="space-y-8">
                  {owner && products.length === 0 ? (
                    <div className="flex flex-col gap-3 rounded-lg border border-[#C8D8D0] bg-[#EBF1EE] p-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-[#1F4A3A]">
                          Base de données connectée — Catalogue initial prêt à enregistrer
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          Votre base permanente Firestore est vide pour le moment. Enregistrez les paramètres, zones fournisseurs, équipes et produits de départ en un clic pour commencer à tout modifier.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onResetCatalog}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap cursor-pointer"
                      >
                        Initialiser le catalogue
                      </button>
                    </div>
                  ) : null}

                  {canOrders || canProducts || canCosts ? (
                    <div className="grid grid-cols-2 divide-y divide-[#E2E5E2] rounded-lg border border-[#E2E5E2] bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
                      {canOrders ? (
                        <>
                          <div className="p-5">
                            <p className="text-xs text-[#6E7871]">Volume négocié</p>
                            <p className="mt-2 font-mono text-xl font-medium tabular-nums text-[#141916]">
                              {formatFcfa(metrics.revenue)}
                            </p>
                            <p className="mt-1 text-xs text-[#525C55]">Hors annulées</p>
                          </div>
                          <div className="p-5">
                            <p className="text-xs text-[#6E7871]">Négociations ouvertes</p>
                            <p className="mt-2 font-mono text-xl font-medium tabular-nums text-[#141916]">
                              {metrics.inNegotiation}
                            </p>
                            <p className="mt-1 text-xs text-[#525C55]">À clôturer sur WhatsApp</p>
                          </div>
                        </>
                      ) : null}
                      {canCosts ? (
                        <div className="p-5">
                          <p className="text-xs text-[#6E7871]">Marge brute estimée</p>
                          <p className="mt-2 font-mono text-xl font-medium tabular-nums text-[#1F4A3A]">
                            {formatFcfa(metrics.grossMargin)}
                          </p>
                          <p className="mt-1 text-xs text-[#525C55]">Client vs plancher</p>
                        </div>
                      ) : null}
                      {canProducts ? (
                        <div className="p-5">
                          <p className="text-xs text-[#6E7871]">Lots vendeurs</p>
                          <p className="mt-2 font-mono text-xl font-medium tabular-nums text-[#141916]">
                            {metrics.approvedProducts}
                          </p>
                          <p className="mt-1 text-xs text-[#525C55]">
                            {metrics.pendingProducts} en attente
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
                      <h2 className="text-base font-semibold text-[#141916]">
                        Bienvenue dans votre espace collaborateur
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                        Utilisez le menu de gauche pour accéder uniquement aux modules autorisés par le Propriétaire. Si vous avez besoin d’un accès supplémentaire, demandez-le lui.
                      </p>
                    </div>
                  )}

                  {canProducts ? (
                    <div className="rounded-lg border border-[#C8D8D0] bg-[#EBF1EE] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#1F4A3A]">
                          Catalogue produits ({products.length})
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          Modifiez rapidement les prix, paliers dégressifs, stocks, descriptions et photos de tous les articles, ou ajoutez un nouveau produit.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setTab('products')}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Modifier les produits</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(null);
                            setProductModalOpen(true);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-[#1F4A3A]/30 bg-white px-4 py-2 text-xs font-medium text-[#1F4A3A] hover:bg-[#F8F9F8] whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Nouveau</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {canOrders ? (
                    <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 className="text-base font-semibold text-[#141916]">
                          Demande par catégorie vivrière
                        </h2>
                        <span className="text-xs text-[#6E7871] tabular-nums">
                          Total : {formatFcfa(metrics.revenue)}
                        </span>
                      </div>
                      <div className="mt-6 space-y-4">
                        {revenueByCategory.map((row) => (
                          <div
                            key={row.category}
                            className="grid grid-cols-12 items-center gap-3 text-sm"
                          >
                            <span className="col-span-4 sm:col-span-3 text-xs font-medium text-[#525C55]">
                              {row.category}
                            </span>
                            <div className="col-span-5 sm:col-span-7 h-3 overflow-hidden rounded-sm bg-[#EFF2F0]">
                              <div
                                className="h-full bg-[#1F4A3A] transition-all duration-300"
                                style={{
                                  width: `${row.revenue > 0 ? Math.max(row.percent, 4) : 0}%`,
                                }}
                              />
                            </div>
                            <span className="col-span-3 sm:col-span-2 text-right font-mono text-xs tabular-nums text-[#141916]">
                              {formatFcfa(row.revenue)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {owner ? (
                    <div className="rounded-lg border border-[#E2E5E2] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#141916]">
                          Monopole de négociation WhatsApp
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          Toutes les demandes clients et offres vendeurs convergent vers{' '}
                          <span className="font-mono font-medium text-[#141916]">
                            {formatPhoneDisplay(settings.centralWhatsappNumber)}
                          </span>
                          {settings.secondaryWhatsappNumber ? (
                            <>
                              {' / '}
                              <span className="font-mono font-medium text-[#141916]">
                                {formatPhoneDisplay(settings.secondaryWhatsappNumber)}
                              </span>
                            </>
                          ) : null}
                          {settings.contactEmail ? (
                            <>
                              {' · '}
                              <span className="font-medium text-[#141916]">
                                {settings.contactEmail}
                              </span>
                            </>
                          ) : null}
                          . Les coordonnées fournisseurs ne sont jamais affichées côté acheteur.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('settings')}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Modifier les contacts
                      </button>
                    </div>
                  ) : null}

                  {canUsers ? (
                    <div className="rounded-lg border border-[#E2E5E2] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#141916]">
                          Comptes utilisateurs (acheteurs & vendeurs)
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          {stats?.buyerCount ?? 0} acheteur{(stats?.buyerCount ?? 0) > 1 ? 's' : ''} · {stats?.sellerCount ?? 0} vendeur{(stats?.sellerCount ?? 0) > 1 ? 's' : ''}.{' '}
                          {owner
                            ? 'Créez, modifiez, suspendez ou supprimez définitivement un compte utilisateur depuis cet espace.'
                            : 'Consultez, modifiez ou suspendez les comptes utilisateurs (la suppression définitive reste réservée au Propriétaire).'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{owner ? 'Gérer / supprimer des comptes' : 'Gérer les comptes'}</span>
                      </button>
                    </div>
                  ) : null}

                  {owner ? (
                    <div className="rounded-lg border border-[#E2E5E2] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#141916]">
                          Nos équipes et collaborateurs
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          {teams.length} équipe{teams.length > 1 ? 's' : ''} / pôle{teams.length > 1 ? 's' : ''} configuré{teams.length > 1 ? 's' : ''} · {teamMembers.filter((m) => m.isActive !== false).length} compte{teamMembers.filter((m) => m.isActive !== false).length > 1 ? 's' : ''} actif{teamMembers.filter((m) => m.isActive !== false).length > 1 ? 's' : ''}. Ajoutez des collaborateurs et choisissez précisément leurs droits d’accès.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('team')}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Gérer nos équipes</span>
                      </button>
                    </div>
                  ) : null}

                  {owner || canUsers || canEmails ? (
                    <div className="rounded-lg border border-[#E2E5E2] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#141916]">
                          Relances gratuites (WhatsApp & E-mails)
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          Rappelez vos services gratuitement à vos acheteurs et vendeurs grâce aux <strong>messages WhatsApp pré-remplis</strong>, à la copie rapide des numéros pour vos listes de diffusion WhatsApp Business et au suivi quotidien partagé.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('emails')}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-4 py-2 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ouvrir les relances</span>
                      </button>
                    </div>
                  ) : null}

                  {owner || canUsers || (canOrders && canCosts) ? (
                    <div className="rounded-lg border border-[#C8D8D0] bg-[#EBF1EE]/60 p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#1F4A3A]">
                          Tableaux Excel : Utilisateurs & Marges financières
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                          Téléchargez vos classeurs <strong>.xlsx</strong> (importables dans Google Sheets) : répertoire des utilisateurs par catégorie et suivi des marges <strong>produits, livraisons et globales</strong> avec formules automatiques.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('reports')}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ouvrir Marges & Excel</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Orders & Negotiations Queue */}
              {tab === 'orders' && canOrders ? (
                <div className="rounded-lg border border-[#E2E5E2] bg-white">
                  <div className="flex flex-col gap-3 border-b border-[#E2E5E2] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="text-base font-semibold text-[#141916]">
                      File de négociation ({filteredOrders.length})
                    </h2>
                    <div className="flex flex-wrap gap-1 rounded-md bg-[#EFF2F0] p-1">
                      {(
                        [
                          { id: 'all', label: 'Toutes' },
                          { id: 'nouvelle', label: 'Nouvelles' },
                          { id: 'negociation_whatsapp', label: 'En négo.' },
                          { id: 'confirmee', label: 'Confirmées' },
                          { id: 'en_livraison', label: 'En livraison' },
                          { id: 'livree', label: 'Livrées' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOrderFilter(opt.id)}
                          className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                            orderFilter === opt.id
                              ? 'bg-white text-[#141916] shadow-xs'
                              : 'text-[#525C55] hover:text-[#141916]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <p className="px-6 py-16 text-center text-sm text-[#525C55]">
                      Aucune demande dans ce statut.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EFF2F0]">
                      {filteredOrders.map((order) => {
                        const expanded = expandedOrderId === order.id;
                        const statusMeta = ORDER_STATUS_META[order.status];
                        const buyerChatUrl = buildTeamBuyerFollowUpUrl(
                          order.customer.phone,
                          order
                        );
                        const floorCost = order.items.reduce(
                          (s, item) => s + item.floorPrice * item.quantity,
                          0
                        );
                        const currentFinal = order.negotiatedTotal ?? order.estimatedTotal;
                        const estMargin = currentFinal - floorCost;

                        return (
                          <div key={order.id} className="px-6 py-4">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedOrderId(expanded ? null : order.id)
                                    }
                                    className="font-mono text-sm font-medium text-[#141916] hover:text-[#1F4A3A] hover:underline cursor-pointer"
                                  >
                                    #{order.reference}
                                  </button>
                                  <span className="text-[#CBD1CD]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-xs text-[#525C55]">
                                    {formatDateFr(order.createdAt)} ·{' '}
                                    {formatWeight(order.weightKgTotal)}
                                  </span>
                                </div>
                                <p className="mt-1 text-sm text-[#141916]">
                                  {order.customer.fullName}{' '}
                                  <span className="text-xs text-[#6E7871]">
                                    ({order.customer.buyerType} · {order.customer.city})
                                  </span>
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-3">
                                <span className="font-mono text-sm font-medium tabular-nums text-[#141916]">
                                  {formatFcfa(currentFinal)}
                                </span>
                                <a
                                  href={buyerChatUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#1F4A3A]/35 bg-[#EBF1EE] px-2.5 py-1 text-xs font-medium text-[#1F4A3A] hover:border-[#1F4A3A]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Chat client</span>
                                </a>
                                <select
                                  aria-label={`Changer le statut de ${order.reference}`}
                                  value={order.status}
                                  onChange={(e) =>
                                    onUpdateOrder(order.id, {
                                      status: e.target.value as OrderStatus,
                                    })
                                  }
                                  className={`min-h-[34px] rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer focus:outline-none ${statusMeta.bgClass} ${statusMeta.textClass}`}
                                >
                                  <option value="nouvelle">Nouvelle demande</option>
                                  <option value="negociation_whatsapp">
                                    Négociation WhatsApp
                                  </option>
                                  <option value="confirmee">Confirmée</option>
                                  <option value="en_livraison">En livraison</option>
                                  <option value="livree">Livrée</option>
                                  <option value="annulee">Annulée</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedOrderId(expanded ? null : order.id)
                                  }
                                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                                    expanded
                                      ? 'border-[#1F4A3A] bg-[#EBF1EE] text-[#1F4A3A]'
                                      : 'border-[#E2E5E2] bg-white text-[#141916] hover:bg-[#EFF2F0]'
                                  }`}
                                  title="Mettre à jour le suivi de livraison visible par l’acheteur"
                                >
                                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Suivi</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingOrder(order)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                                  title="Modifier tous les détails de la transaction"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Modifier</span>
                                </button>
                                {confirmDeleteOrderId === order.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void onDeleteOrder(order.id).then(() =>
                                          setConfirmDeleteOrderId(null)
                                        );
                                      }}
                                      className="min-h-[34px] rounded-md bg-red-700 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                                    >
                                      Confirmer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteOrderId(null)}
                                      className="min-h-[34px] rounded-md border border-[#E2E5E2] px-2 py-1 text-xs text-[#525C55] cursor-pointer"
                                    >
                                      Non
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteOrderId(order.id)}
                                    className="inline-flex min-h-[34px] items-center rounded-md border border-red-200 bg-white px-2 py-1 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                                    aria-label={`Supprimer la transaction ${order.reference}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {expanded ? (
                              <div className="mt-4 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-4 text-xs space-y-4">
                                <div className="grid gap-4 md:grid-cols-2">
                                  <div>
                                    <p className="font-semibold text-[#141916]">
                                      Détail des lots & fournisseurs internes
                                    </p>
                                    <ul className="mt-2 space-y-2">
                                      {order.items.map((item) => {
                                        const sup = supplierMap.get(item.supplierId);
                                        const supWa = sup?.internalPhone
                                          ? buildWhatsappUrl(
                                              sup.internalPhone,
                                              `Bonjour ${sup.internalName}, équipe AGRI-D MARKET pour le dossier #${order.reference} : ${item.quantity} × ${item.title} (${item.variant}). Merci de confirmer disponibilité immédiate.`
                                            )
                                          : null;
                                        return (
                                          <li
                                            key={`${order.id}-${item.productId}-${item.variant}`}
                                            className="rounded border border-[#E2E5E2] bg-white p-2.5"
                                          >
                                            <div className="flex justify-between gap-2 font-medium text-[#141916]">
                                              <span>
                                                {item.quantity} × {item.title}
                                              </span>
                                              <span className="tabular-nums">
                                                {formatFcfa(item.unitPrice * item.quantity)}
                                              </span>
                                            </div>
                                            {canCosts ? (
                                              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[#525C55]">
                                                <span>
                                                  Coût plancher :{' '}
                                                  {formatFcfa(item.floorPrice * item.quantity)} ·{' '}
                                                  {sup?.internalName ?? 'Fournisseur'}
                                                </span>
                                                {supWa ? (
                                                  <a
                                                    href={supWa}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="font-medium text-[#1F4A3A] hover:underline"
                                                  >
                                                    WhatsApp fournisseur
                                                  </a>
                                                ) : null}
                                              </div>
                                            ) : null}
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  </div>

                                  <div className="space-y-3">
                                    <div>
                                      <p className="font-semibold text-[#141916]">
                                        Coordonnées client & livraison
                                      </p>
                                      <p className="mt-1 text-[#525C55]">
                                        {order.customer.fullName} · {order.customer.phone}
                                      </p>
                                      <p className="text-[#525C55]">
                                        {order.customer.address}, {order.customer.city}
                                      </p>
                                      {order.customer.note ? (
                                        <p className="mt-1 text-[#141916]">
                                          Note client : {order.customer.note}
                                        </p>
                                      ) : null}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 border-t border-[#E2E5E2] pt-3">
                                      <div>
                                        <label className="block font-medium text-[#141916]">
                                          Prix final négocié (FCFA)
                                        </label>
                                        <input
                                          type="number"
                                          min="0"
                                          step="500"
                                          value={
                                            order.negotiatedTotal ?? order.estimatedTotal
                                          }
                                          onChange={(e) => {
                                            const val = parseInt(e.target.value, 10);
                                            if (!Number.isNaN(val) && val >= 0) {
                                              onUpdateOrder(order.id, {
                                                negotiatedTotal: val,
                                              });
                                            }
                                          }}
                                          className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 font-mono tabular-nums text-[#141916]"
                                        />
                                      </div>
                                      {canCosts ? (
                                        <div className="flex flex-col justify-end">
                                          <p className="text-[#6E7871]">Marge brute estimée</p>
                                          <p
                                            className={`font-mono text-sm font-semibold tabular-nums ${
                                              estMargin >= 0
                                                ? 'text-[#1F4A3A]'
                                                : 'text-red-700'
                                            }`}
                                          >
                                            {formatFcfa(estMargin)}
                                          </p>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>

                                <AdminOrderTrackingForm
                                  order={order}
                                  onUpdateTracking={onUpdateOrderTracking}
                                />
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {/* Products & Seller Lots Management */}
              {tab === 'products' && canProducts ? (
                <div className="rounded-lg border border-[#E2E5E2] bg-white">
                  <div className="flex flex-col gap-3 border-b border-[#E2E5E2] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="text-base font-semibold text-[#141916]">
                      Catalogue & validation des lots ({filteredProducts.length})
                    </h2>
                    <label className="relative block sm:w-64">
                      <span className="sr-only">Rechercher dans le catalogue</span>
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7871]"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Filtrer par produit ou zone..."
                        className="min-h-[38px] w-full rounded-md border border-[#E2E5E2] pl-9 pr-3 py-1.5 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </label>
                  </div>

                  {products.length === 0 ? (
                    <div className="flex flex-col gap-3 border-b border-[#E2E5E2] bg-[#EBF1EE] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#1F4A3A]">
                          Aucun produit encore enregistré dans la base Firestore
                        </p>
                        <p className="mt-0.5 text-xs text-[#525C55]">
                          Chargez les 6 produits vivriers et les zones fournisseurs de départ pour pouvoir les modifier librement.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onResetCatalog}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-md bg-[#1F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap cursor-pointer"
                      >
                        Charger les produits initiaux
                      </button>
                    </div>
                  ) : null}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E2E5E2] bg-[#F8F9F8] text-xs font-medium text-[#6E7871]">
                        <tr>
                          <th className="px-6 py-3">Produit</th>
                          <th className="px-4 py-3 text-right">Public / Plancher</th>
                          <th className="px-4 py-3 text-center">Stock</th>
                          <th className="px-4 py-3">Validation</th>
                          <th className="px-6 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFF2F0]">
                        {filteredProducts.map((product) => {
                          const sup = supplierMap.get(product.supplierId);
                          const isDeleting = confirmDeleteId === product.id;
                          return (
                            <tr key={product.id} className="hover:bg-[#F8F9F8]">
                              <td className="px-6 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="h-11 w-14 shrink-0 overflow-hidden rounded bg-[#EFF2F0]">
                                    <ArtisanImage
                                      src={product.imageUrl}
                                      alt={product.title}
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-[#141916] max-w-[220px]">
                                      {product.title}
                                    </p>
                                    <p className="text-xs text-[#6E7871]">
                                      {product.unitLabel} · {sup?.city ?? 'Zone'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {(() => {
                                  const basePrice = normalizePriceTiers(product)[0]?.price ?? product.price;
                                  const perKg = formatPricePerKg(basePrice, product.weightKg);
                                  return (
                                    <>
                                      <p className="font-mono text-xs font-medium tabular-nums text-[#141916]">
                                        {formatFcfa(basePrice)}
                                      </p>
                                      {perKg ? (
                                        <p className="text-[11px] font-medium text-[#1F4A3A] tabular-nums">
                                          {perKg}
                                        </p>
                                      ) : null}
                                      <p className="text-[11px] text-[#6E7871] tabular-nums">
                                        {normalizePriceTiers(product).length} palier{normalizePriceTiers(product).length > 1 ? 's' : ''}
                                        {canCosts ? ` · Coût ${formatFcfa(product.floorPrice)}` : ''}
                                      </p>
                                    </>
                                  );
                                })()}
                              </td>
                              <td className="px-4 py-3">
                                <div className="inline-flex items-center justify-center rounded border border-[#E2E5E2] bg-white mx-auto">
                                  <button
                                    type="button"
                                    disabled={product.stock <= 0}
                                    onClick={() => onAdjustProductStock(product.id, -1)}
                                    className="px-2 py-1 text-xs text-[#525C55] hover:bg-[#EFF2F0] disabled:opacity-40 cursor-pointer"
                                    aria-label="Retirer 1"
                                  >
                                    −
                                  </button>
                                  <span className="w-8 text-center font-mono text-xs font-medium tabular-nums text-[#141916]">
                                    {product.stock}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onAdjustProductStock(product.id, 1)}
                                    className="px-2 py-1 text-xs text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                                    aria-label="Ajouter 1"
                                  >
                                    +
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {product.approvalStatus === 'en_attente' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSetApprovalStatus(product.id, 'approuve')
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    <span>Valider & publier</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSetApprovalStatus(
                                        product.id,
                                        product.approvalStatus === 'approuve'
                                          ? 'pause'
                                          : 'approuve'
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                                      product.approvalStatus === 'approuve'
                                        ? 'border-[#C8D8D0] bg-[#EBF1EE] text-[#1F4A3A]'
                                        : 'border-[#E2E5E2] bg-[#EFF2F0] text-[#525C55]'
                                    }`}
                                  >
                                    {product.approvalStatus === 'approuve' ? (
                                      <>
                                        <Eye className="h-3 w-3" aria-hidden="true" />
                                        <span>En ligne</span>
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                                        <span>En pause</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </td>
                              <td className="px-6 py-3 text-right whitespace-nowrap">
                                {isDeleting ? (
                                  <div className="inline-flex items-center gap-2 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteProduct(product.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="font-medium text-red-700 hover:underline cursor-pointer"
                                    >
                                      Confirmer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="text-[#525C55] hover:underline cursor-pointer"
                                    >
                                      Non
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProduct(product);
                                        setProductModalOpen(true);
                                      }}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                                      aria-label={`Modifier ${product.title}`}
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Modifier</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(product.id)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                                      aria-label={`Supprimer ${product.title}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Supprimer</span>
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {/* Site Cover Images & Headline Editor */}
              {tab === 'cover' && canCover ? (
                <HeroCoverEditor
                  heroCover={settings.heroCover}
                  onSaveHeroCover={handleSaveHeroCover}
                />
              ) : null}

              {/* Settings: Central WhatsApp Number & Supply Zones */}
              {tab === 'settings' && owner ? (
                <div className="space-y-6">
                  <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
                    <h2 className="text-base font-semibold text-[#141916]">
                      Coordonnées centrales AGRI-D MARKET
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                      Ces deux lignes WhatsApp et cet e-mail sont affichés sur le marché et utilisés par tous les boutons de négociation (format international sans « + », ex. <span className="font-mono">2250140393856</span>).
                    </p>

                    <form onSubmit={handleSaveSettings} className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          Nom du marketplace *
                        </label>
                        <input
                          type="text"
                          required
                          value={brandNameDraft}
                          onChange={(e) => setBrandNameDraft(e.target.value)}
                          placeholder="AGRI-D MARKET"
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          Slogan de pied de page
                        </label>
                        <input
                          type="text"
                          value={footerTaglineDraft}
                          onChange={(e) => setFooterTaglineDraft(e.target.value)}
                          placeholder="Produits vivriers de première nécessité..."
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          WhatsApp principal *
                        </label>
                        <input
                          type="text"
                          required
                          value={waDraft}
                          onChange={(e) => setWaDraft(e.target.value)}
                          placeholder="2250140393856"
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 font-mono text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          WhatsApp secondaire
                        </label>
                        <input
                          type="text"
                          value={waSecondaryDraft}
                          onChange={(e) => setWaSecondaryDraft(e.target.value)}
                          placeholder="2250584652968"
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 font-mono text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          E-mail officiel
                        </label>
                        <input
                          type="email"
                          value={emailDraft}
                          onChange={(e) => setEmailDraft(e.target.value)}
                          placeholder="favorcompanies@gmail.com"
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          Nom affiché du desk
                        </label>
                        <input
                          type="text"
                          value={teamNameDraft}
                          onChange={(e) => setTeamNameDraft(e.target.value)}
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141916]">
                          Seuil livraison urbaine offerte (FCFA)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="5000"
                          value={freeThresholdDraft}
                          onChange={(e) => setFreeThresholdDraft(e.target.value)}
                          className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 font-mono text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
                        />
                      </div>
                      <div className="sm:col-span-2 flex justify-end border-t border-[#EFF2F0] pt-4">
                        <button
                          type="submit"
                          className="min-h-[40px] rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A] cursor-pointer"
                        >
                          Enregistrer les coordonnées
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
                    <div className="flex items-center justify-between gap-4 border-b border-[#E2E5E2] pb-4">
                      <div>
                        <h2 className="text-base font-semibold text-[#141916]">
                          Zones fournisseurs (répertoire confidentiel)
                        </h2>
                        <p className="mt-0.5 text-xs text-[#525C55]">
                          Seul le libellé public anonyme apparaît aux acheteurs.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSupplier(null);
                          setZoneModalOpen(true);
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ajouter une zone</span>
                      </button>
                    </div>

                    <div className="divide-y divide-[#EFF2F0]">
                      {suppliers.map((sup) => (
                        <div
                          key={sup.id}
                          className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="text-sm font-medium text-[#141916]">
                              {sup.zoneLabel}
                            </p>
                            <p className="text-xs text-[#6E7871]">
                              Interne : {sup.internalName} · {sup.internalPhone}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={buildWhatsappUrl(
                                sup.internalPhone,
                                `Bonjour ${sup.internalName}, ici l’équipe AGRI-D MARKET.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSupplier(sup);
                                setZoneModalOpen(true);
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Modifier</span>
                            </button>
                            {confirmDeleteZoneId === sup.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void onDeleteSupplier(sup.id).then(() =>
                                      setConfirmDeleteZoneId(null)
                                    );
                                  }}
                                  className="min-h-[32px] rounded-md bg-red-700 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                                >
                                  Confirmer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteZoneId(null)}
                                  className="min-h-[32px] rounded-md border border-[#E2E5E2] px-2 py-1 text-xs text-[#525C55] cursor-pointer"
                                >
                                  Non
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteZoneId(sup.id)}
                                className="inline-flex min-h-[32px] items-center rounded-md border border-red-200 bg-white px-2 py-1 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                                aria-label={`Supprimer la zone ${sup.zoneLabel}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
                    <h2 className="text-base font-semibold text-[#141916]">
                      Sauvegarde & maintenance des données
                    </h2>
                    <p className="mt-1 text-xs text-[#525C55]">
                      Téléchargez une copie complète de vos données (sans mots de passe ni jetons) ou réinitialisez uniquement le catalogue de démonstration.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          void onExportData();
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-4 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Exporter les données (JSON)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onResetCatalog();
                        }}
                        className="inline-flex min-h-[38px] items-center rounded-md border border-red-200 bg-white px-4 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        Réinitialiser le catalogue de démo
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Buyer, Seller & Team Accounts Management */}
              {tab === 'users' && canUsers ? (
                <AdminUsersPanel
                  suppliers={suppliers}
                  currentUser={currentUser}
                  isOwner={owner}
                  teams={teams}
                  teamMembers={teamMembers}
                  canDelete={owner}
                  onUpdateTeamMember={owner ? onUpdateTeamMember : undefined}
                  onDeleteTeamMember={owner ? onDeleteTeamMember : undefined}
                  onOpenTeamTab={owner ? () => setTab('team') : undefined}
                  onToast={onToast}
                  onDataChanged={onRefreshAdmin}
                />
              ) : null}

              {/* Pro Teams & Collaborators Management (Owner ONLY) */}
              {tab === 'team' && owner ? (
                <TeamManagementPanel
                  currentUser={currentUser}
                  teams={teams}
                  teamMembers={teamMembers}
                  suppliers={suppliers}
                  stats={stats}
                  onCreateTeam={onCreateTeam}
                  onUpdateTeam={onUpdateTeam}
                  onDeleteTeam={onDeleteTeam}
                  onCreateTeamMember={onCreateTeamMember}
                  onUpdateTeamMember={onUpdateTeamMember}
                  onDeleteTeamMember={onDeleteTeamMember}
                  onToast={onToast}
                />
              ) : null}

              {/* Financial Margins & Excel (.xlsx) Exports */}
              {tab === 'reports' && (owner || canUsers || (canOrders && canCosts)) ? (
                <AdminReportsPanel
                  orders={orders}
                  products={products}
                  suppliers={suppliers}
                  teams={teams}
                  teamMembers={teamMembers}
                  buyerCount={stats?.buyerCount ?? 0}
                  sellerCount={stats?.sellerCount ?? 0}
                  isOwner={owner}
                  canUsers={canUsers}
                  canOrders={canOrders}
                  canCosts={canCosts}
                  onToast={onToast}
                />
              ) : null}

              {/* Free WhatsApp Reminders & Automated Emails / Campaigns */}
              {tab === 'emails' && (owner || canEmails || canUsers) ? (
                <EmailAutomationPanel
                  currentUser={currentUser}
                  canReadUsers={owner || canUsers}
                  canAccessEmails={owner || canEmails}
                  onToast={onToast}
                />
              ) : null}
            </div>
          </div>
      </div>

      <SellerProductModal
        isOpen={productModalOpen}
        editingProduct={editingProduct}
        suppliers={suppliers}
        canEditFloorPrice={canCosts}
        onClose={() => setProductModalOpen(false)}
        onSave={onSaveProduct}
      />

      <SellerShopModal
        isOpen={zoneModalOpen}
        editingSupplier={editingSupplier}
        onClose={() => {
          setZoneModalOpen(false);
          setEditingSupplier(null);
        }}
        onSaveSupplier={onSaveSupplier}
      />

      <AdminOrderEditModal
        order={editingOrder}
        suppliers={suppliers}
        onClose={() => setEditingOrder(null)}
        onSave={onUpdateOrderFull}
      />
    </div>
  );
}
