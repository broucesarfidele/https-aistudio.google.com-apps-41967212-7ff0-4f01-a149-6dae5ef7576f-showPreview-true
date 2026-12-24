import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutDashboard,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  ApprovalStatus,
  HeroCoverConfig,
  MarketplaceSettings,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  SupplierZone,
} from '../types/marketplace';
import { AGRID_PHOTO_OPTIONS, PRODUCT_CATEGORIES } from '../data/seedData';
import {
  ORDER_STATUS_META,
  createId,
  formatDateFr,
  formatFcfa,
  formatWeight,
  normalizePriceTiers,
} from '../utils/format';
import {
  buildSellerSubmissionUrl,
  buildTeamBuyerFollowUpUrl,
  buildWhatsappUrl,
  formatPhoneDisplay,
  sanitizeWhatsappNumber,
} from '../utils/whatsapp';
import { ArtisanImage } from './ArtisanImage';
import { HeroCoverEditor } from './HeroCoverEditor';
import { SellerProductModal } from './SellerProductModal';
import { SellerShopModal } from './SellerShopModal';

type ProRoleMode = 'team' | 'supplier';
type TeamTab = 'overview' | 'orders' | 'products' | 'cover' | 'settings';

interface SellerDashboardProps {
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
  orders: Order[];
  onUpdateSettings: (next: MarketplaceSettings) => void;
  onSaveProduct: (data: Omit<Product, 'id' | 'createdAt'>, existingId?: string) => void;
  onDeleteProduct: (productId: string) => void;
  onSetApprovalStatus: (productId: string, status: ApprovalStatus) => void;
  onAdjustProductStock: (productId: string, delta: number) => void;
  onUpdateOrder: (
    orderId: string,
    patch: { status?: OrderStatus; negotiatedTotal?: number; teamNote?: string }
  ) => void;
  onCreateSupplier: (data: Omit<SupplierZone, 'id'>) => void;
  onBackToStorefront: () => void;
}

export function SellerDashboard({
  settings,
  suppliers,
  products,
  orders,
  onUpdateSettings,
  onSaveProduct,
  onDeleteProduct,
  onSetApprovalStatus,
  onAdjustProductStock,
  onUpdateOrder,
  onCreateSupplier,
  onBackToStorefront,
}: SellerDashboardProps) {
  const [roleMode, setRoleMode] = useState<ProRoleMode>('team');
  const [tab, setTab] = useState<TeamTab>('overview');
  const [productSearch, setProductSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Team settings draft
  const [waDraft, setWaDraft] = useState(settings.centralWhatsappNumber);
  const [waSecondaryDraft, setWaSecondaryDraft] = useState(
    settings.secondaryWhatsappNumber
  );
  const [emailDraft, setEmailDraft] = useState(settings.contactEmail);
  const [teamNameDraft, setTeamNameDraft] = useState(settings.teamDisplayName);
  const [freeThresholdDraft, setFreeThresholdDraft] = useState(
    String(settings.freeShippingThreshold)
  );

  // Supplier lot submission state
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supZoneId, setSupZoneId] = useState(suppliers[0]?.id ?? '');
  const [supTitle, setSupTitle] = useState('');
  const [supCategory, setSupCategory] = useState<ProductCategory>('Céréales');
  const [supUnit, setSupUnit] = useState('Sac 50 kg');
  const [supWeight, setSupWeight] = useState('50');
  const [supStock, setSupStock] = useState('20');
  const [supFloorPrice, setSupFloorPrice] = useState('');
  const [supDesc, setSupDesc] = useState('');
  const [submittedLotUrls, setSubmittedLotUrls] = useState<{
    primary: string;
    secondary: string | null;
    productTitle: string;
  } | null>(null);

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
        sum + o.items.reduce((s, item) => s + item.floorPrice * item.quantity, 0),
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
      centralWhatsappNumber: cleaned || settings.centralWhatsappNumber,
      secondaryWhatsappNumber: cleanedSecondary,
      contactEmail: emailDraft.trim(),
      teamDisplayName: teamNameDraft.trim() || settings.teamDisplayName,
      freeShippingThreshold:
        Math.max(0, parseInt(freeThresholdDraft, 10)) || settings.freeShippingThreshold,
    });
  };

  const handleSubmitSupplierLot = (e: FormEvent) => {
    e.preventDefault();
    const floor = Number(supFloorPrice);
    const qty = parseInt(supStock, 10) || 1;
    const weight = Number(supWeight.replace(',', '.')) || 1;
    if (!supTitle.trim() || !supName.trim() || !supPhone.trim() || floor <= 0) return;

    const chosenZone = supplierMap.get(supZoneId) ?? suppliers[0];
    const matchedPhoto =
      AGRID_PHOTO_OPTIONS.find((opt) => opt.category === supCategory)?.url ??
      AGRID_PHOTO_OPTIONS[0].url;

    // Add as pending approval so AGRI-D team controls pricing & publication
    onSaveProduct({
      supplierId: chosenZone.id,
      title: supTitle.trim(),
      category: supCategory,
      unitLabel: supUnit.trim() || 'Sac 25 kg',
      weightKg: weight,
      price: Math.round(floor * 1.22), // Indicative starting margin before team review
      wholesalePrice: Math.round(floor * 1.12),
      wholesaleMinQty: 5,
      priceTiers: [
        { id: createId('tier'), label: 'Détail', minQty: 1, price: Math.round(floor * 1.22) },
        { id: createId('tier'), label: 'Gros', minQty: 5, price: Math.round(floor * 1.12) },
      ],
      floorPrice: Math.round(floor),
      minOrderQty: 1,
      stock: qty,
      imageUrl: matchedPhoto,
      imageAlt: supTitle.trim(),
      description:
        supDesc.trim() ||
        `Lot soumis par un fournisseur vérifié (${chosenZone.city}). En attente de validation et fixation du prix final par l’équipe AGRI-D MARKET.`,
      originNote: chosenZone.zoneLabel,
      conservation: 'À confirmer lors de la validation qualité',
      variants: [supUnit.trim() || 'Standard'],
      approvalStatus: 'en_attente',
    });

    const lotPayload = {
      supplierName: supName.trim(),
      supplierPhone: supPhone.trim(),
      zone: chosenZone.zoneLabel,
      productTitle: supTitle.trim(),
      unitLabel: supUnit.trim() || 'Sac',
      quantity: qty,
      floorPrice: floor,
    };
    const waUrl = buildSellerSubmissionUrl(settings.centralWhatsappNumber, lotPayload);
    const waSecondaryUrl = settings.secondaryWhatsappNumber
      ? buildSellerSubmissionUrl(settings.secondaryWhatsappNumber, lotPayload)
      : null;
    setSubmittedLotUrls({
      primary: waUrl,
      secondary: waSecondaryUrl,
      productTitle: supTitle.trim(),
    });
    setSupTitle('');
    setSupFloorPrice('');
    setSupDesc('');
  };

  const navItems: { id: TeamTab; label: string; icon: typeof LayoutDashboard }[] = [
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
    { id: 'settings', label: 'WhatsApp & Zones', icon: Settings },
  ];

  const handleSaveHeroCover = (heroCover: HeroCoverConfig) => {
    onUpdateSettings({
      ...settings,
      heroCover,
    });
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8F9F8]">
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
        {/* Header + Role Perspective Switch */}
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
              {roleMode === 'team' ? 'Desk Équipe AGRI-D' : 'Dépôt Vendeur'}
            </h1>
            <p className="mt-1 text-xs text-[#525C55]">
              {roleMode === 'team'
                ? `WhatsApp : ${formatPhoneDisplay(settings.centralWhatsappNumber)}${
                    settings.secondaryWhatsappNumber
                      ? ` / ${formatPhoneDisplay(settings.secondaryWhatsappNumber)}`
                      : ''
                  }${settings.contactEmail ? ` · ${settings.contactEmail}` : ''}`
                : 'Soumettez vos lots vivriers à l’équipe AGRI-D MARKET pour validation et mise en vente.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Mode Switch */}
            <div
              role="tablist"
              aria-label="Choisir l'espace professionnel"
              className="flex rounded-md bg-[#EFF2F0] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleMode === 'team'}
                onClick={() => setRoleMode('team')}
                className={`min-h-[36px] rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  roleMode === 'team'
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525C55] hover:text-[#141916]'
                }`}
              >
                Desk Équipe
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleMode === 'supplier'}
                onClick={() => {
                  setRoleMode('supplier');
                  setSubmittedLotUrls(null);
                }}
                className={`min-h-[36px] rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  roleMode === 'supplier'
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525C55] hover:text-[#141916]'
                }`}
              >
                Dépôt Vendeur
              </button>
            </div>

            {roleMode === 'team' ? (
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
          </div>
        </div>

        {/* MODE 1: TEAM NEGOTIATION DESK */}
        {roleMode === 'team' ? (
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
                  <div className="grid grid-cols-2 divide-y divide-[#E2E5E2] rounded-lg border border-[#E2E5E2] bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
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
                    <div className="p-5">
                      <p className="text-xs text-[#6E7871]">Marge brute estimée</p>
                      <p className="mt-2 font-mono text-xl font-medium tabular-nums text-[#1F4A3A]">
                        {formatFcfa(metrics.grossMargin)}
                      </p>
                      <p className="mt-1 text-xs text-[#525C55]">Client vs plancher</p>
                    </div>
                    <div className="p-5">
                      <p className="text-xs text-[#6E7871]">Lots vendeurs</p>
                      <p className="mt-2 font-mono text-xl font-medium tabular-nums text-[#141916]">
                        {metrics.approvedProducts}
                      </p>
                      <p className="mt-1 text-xs text-[#525C55]">
                        {metrics.pendingProducts} en attente
                      </p>
                    </div>
                  </div>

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
                </div>
              ) : null}

              {/* Orders & Negotiations Queue */}
              {tab === 'orders' ? (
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
                                    </div>
                                  </div>
                                </div>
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
              {tab === 'products' ? (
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
                                <p className="font-mono text-xs font-medium tabular-nums text-[#141916]">
                                  {formatFcfa(normalizePriceTiers(product)[0]?.price ?? product.price)}
                                </p>
                                <p className="text-[11px] text-[#6E7871] tabular-nums">
                                  {normalizePriceTiers(product).length} palier{normalizePriceTiers(product).length > 1 ? 's' : ''} · Coût {formatFcfa(product.floorPrice)}
                                </p>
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
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProduct(product);
                                        setProductModalOpen(true);
                                      }}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded text-[#525C55] hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
                                      title="Modifier"
                                      aria-label={`Modifier ${product.title}`}
                                    >
                                      <Pencil className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(product.id)}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded text-[#525C55] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                      title="Supprimer"
                                      aria-label={`Supprimer ${product.title}`}
                                    >
                                      <Trash2 className="h-4 w-4" aria-hidden="true" />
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
              {tab === 'cover' ? (
                <HeroCoverEditor
                  heroCover={settings.heroCover}
                  onSaveHeroCover={handleSaveHeroCover}
                />
              ) : null}

              {/* Settings: Central WhatsApp Number & Supply Zones */}
              {tab === 'settings' ? (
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
                        onClick={() => setZoneModalOpen(true)}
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
                          <a
                            href={buildWhatsappUrl(
                              sup.internalPhone,
                              `Bonjour ${sup.internalName}, ici l’équipe AGRI-D MARKET.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F4A3A] hover:underline whitespace-nowrap"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Contacter ce fournisseur</span>
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          /* MODE 2: SUPPLIER LOT SUBMISSION PORTAL */
          <div className="mt-8 mx-auto max-w-2xl">
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-6 sm:p-8">
              <h2 className="font-display text-2xl font-normal text-[#141916]">
                Proposer un lot à l’équipe AGRI-D MARKET
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#525C55]">
                Renseignez votre stock disponible et votre prix plancher. L’équipe AGRI-D MARKET valide la qualité, négocie directement les débouchés avec les acheteurs et vous contacte sur WhatsApp dès qu’un marché est confirmé.
              </p>

              {submittedLotUrls ? (
                <div className="mt-6 rounded-md border border-[#C8D8D0] bg-[#EBF1EE] p-5">
                  <CheckCircle2 className="h-6 w-6 text-[#1F4A3A]" aria-hidden="true" />
                  <h3 className="mt-2 text-base font-semibold text-[#141916]">
                    Lot enregistré en attente de validation
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
                    Cliquez ci-dessous pour transmettre immédiatement votre offre à notre équipe de négociation sur WhatsApp.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <a
                      href={submittedLotUrls.primary}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A]"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>WhatsApp 1 · {formatPhoneDisplay(settings.centralWhatsappNumber)}</span>
                    </a>
                    {submittedLotUrls.secondary ? (
                      <a
                        href={submittedLotUrls.secondary}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-[#1F4A3A] bg-white px-4 py-2 text-sm font-medium text-[#1F4A3A] hover:bg-[#F8F9F8]"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span>WhatsApp 2 · {formatPhoneDisplay(settings.secondaryWhatsappNumber)}</span>
                      </a>
                    ) : null}
                    {settings.contactEmail ? (
                      <a
                        href={`mailto:${settings.contactEmail}?subject=${encodeURIComponent(`Proposition de lot : ${submittedLotUrls.productTitle}`)}`}
                        className="inline-flex min-h-[42px] items-center rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0]"
                      >
                        <span>{settings.contactEmail}</span>
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setSubmittedLotUrls(null)}
                      className="inline-flex min-h-[42px] items-center rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                    >
                      Soumettre un autre lot
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitSupplierLot} className="mt-6 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Votre nom / coopérative *
                      </label>
                      <input
                        type="text"
                        required
                        value={supName}
                        onChange={(e) => setSupName(e.target.value)}
                        placeholder="Ex. Coopérative Espoir"
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Votre numéro WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={supPhone}
                        onChange={(e) => setSupPhone(e.target.value)}
                        placeholder="225 05 00 00 00 00"
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#141916]">
                        Produit vivrier proposé *
                      </label>
                      <input
                        type="text"
                        required
                        value={supTitle}
                        onChange={(e) => setSupTitle(e.target.value)}
                        placeholder="Ex. Sacs de maïs jaune sec récolte de saison"
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Catégorie
                      </label>
                      <select
                        value={supCategory}
                        onChange={(e) => setSupCategory(e.target.value as ProductCategory)}
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      >
                        {PRODUCT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Zone de collecte
                      </label>
                      <select
                        value={supZoneId}
                        onChange={(e) => setSupZoneId(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      >
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.zoneLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Conditionnement *
                      </label>
                      <input
                        type="text"
                        required
                        value={supUnit}
                        onChange={(e) => setSupUnit(e.target.value)}
                        placeholder="Sac 50 kg"
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Poids unitaire (kg)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={supWeight}
                        onChange={(e) => setSupWeight(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Quantité disponible *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={supStock}
                        onChange={(e) => setSupStock(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141916]">
                        Prix plancher souhaité (FCFA / u.) *
                      </label>
                      <input
                        type="number"
                        min="100"
                        step="50"
                        required
                        value={supFloorPrice}
                        onChange={(e) => setSupFloorPrice(e.target.value)}
                        placeholder="13000"
                        className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#141916]">
                        Détails qualité & disponibilité
                      </label>
                      <textarea
                        rows={3}
                        value={supDesc}
                        onChange={(e) => setSupDesc(e.target.value)}
                        placeholder="Date de récolte, lieu exact de chargement, possibilité d’approvisionnement régulier..."
                        className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#16362A] cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Soumettre le lot à l’équipe AGRI-D</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      <SellerProductModal
        isOpen={productModalOpen}
        editingProduct={editingProduct}
        suppliers={suppliers}
        onClose={() => setProductModalOpen(false)}
        onSave={onSaveProduct}
      />

      <SellerShopModal
        isOpen={zoneModalOpen}
        onClose={() => setZoneModalOpen(false)}
        onCreateSupplier={onCreateSupplier}
      />
    </div>
  );
}
