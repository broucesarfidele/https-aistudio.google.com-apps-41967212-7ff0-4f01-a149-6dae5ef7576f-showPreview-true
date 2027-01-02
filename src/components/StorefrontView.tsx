import { useMemo, useState } from 'react';
import { ArrowRight, MessageCircle, Package, Pencil, Plus, Search, User, X } from 'lucide-react';
import type {
  AuthUser,
  MarketplaceSettings,
  Product,
  ProductCategory,
  SupplierZone,
} from '../types/marketplace';
import type { AuthPortalTab } from './AuthPortalView';
import { PRODUCT_CATEGORIES } from '../data/seedData';
import {
  formatFcfa,
  formatPricePerKg,
  formatWeight,
  getPricePerKg,
  normalizePriceTiers,
} from '../utils/format';
import {
  buildGeneralInquiryUrl,
  buildProductNegotiationUrl,
} from '../utils/whatsapp';
import { ArtisanImage } from './ArtisanImage';
import { HeroCoverSlideshow } from './HeroCoverSlideshow';

type SortOption = 'featured' | 'price-kg-asc' | 'price-asc' | 'price-desc' | 'newest';

interface StorefrontViewProps {
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
  selectedSupplierFilter: string;
  currentUser?: AuthUser | null;
  isAdmin?: boolean;
  onChangeSupplierFilter: (supplierId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onEditProduct?: (product: Product) => void;
  onCreateProduct?: () => void;
  onOpenAdminCatalogue?: () => void;
  onOpenSeller: () => void;
  onOpenPortal?: (tab: AuthPortalTab) => void;
}

export function StorefrontView({
  settings,
  suppliers,
  products,
  selectedSupplierFilter,
  currentUser = null,
  isAdmin = false,
  onChangeSupplierFilter,
  onSelectProduct,
  onQuickAdd,
  onEditProduct,
  onCreateProduct,
  onOpenAdminCatalogue,
  onOpenSeller,
  onOpenPortal,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Tous' | ProductCategory>('Tous');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const normalizeText = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const supplierMap = useMemo(() => {
    const map = new Map<string, SupplierZone>();
    suppliers.forEach((s) => map.set(s.id, s));
    return map;
  }, [suppliers]);

  // Buyers only ever see approved products
  const approvedProducts = useMemo(
    () => products.filter((p) => p.approvalStatus === 'approuve'),
    [products]
  );

  const matchesQuery = (product: Product, queryStr: string) => {
    const tokens = normalizeText(queryStr.trim())
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return true;
    const supplier = supplierMap.get(product.supplierId);
    // Never search internalName/internalPhone so confidential info stays hidden
    const haystack = normalizeText(
      [
        product.title,
        product.category,
        product.unitLabel,
        product.description,
        product.originNote,
        product.variants.join(' '),
        product.tag ?? '',
        supplier?.zoneLabel ?? '',
        supplier?.city ?? '',
        supplier?.region ?? '',
      ].join(' ')
    );
    return tokens.every((tok) => haystack.includes(tok));
  };

  const quickSearchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return approvedProducts.filter((product) => matchesQuery(product, q));
  }, [approvedProducts, searchQuery, supplierMap]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = searchQuery.trim();

    const matches = approvedProducts.filter((product) => {
      if (selectedCategory !== 'Tous' && product.category !== selectedCategory) {
        return false;
      }
      if (selectedSupplierFilter !== 'all' && product.supplierId !== selectedSupplierFilter) {
        return false;
      }
      if (normalizedQuery) {
        return matchesQuery(product, normalizedQuery);
      }
      return true;
    });

    const sorted = [...matches];
    if (sortBy === 'price-kg-asc') {
      sorted.sort((a, b) => {
        const aBase = normalizePriceTiers(a)[0]?.price ?? a.price;
        const bBase = normalizePriceTiers(b)[0]?.price ?? b.price;
        const aKg = getPricePerKg(aBase, a.weightKg) ?? Number.POSITIVE_INFINITY;
        const bKg = getPricePerKg(bBase, b.weightKg) ?? Number.POSITIVE_INFINITY;
        return aKg - bKg;
      });
    } else if (sortBy === 'price-asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'newest') {
      sorted.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return sorted;
  }, [
    approvedProducts,
    selectedCategory,
    selectedSupplierFilter,
    searchQuery,
    sortBy,
    supplierMap,
  ]);

  const activeFilterSupplier =
    selectedSupplierFilter !== 'all' ? supplierMap.get(selectedSupplierFilter) : undefined;

  const scrollToCatalogue = () => {
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectSupplierZone = (supplierId: string) => {
    onChangeSupplierFilter(supplierId);
    setSelectedCategory('Tous');
    scrollToCatalogue();
  };

  const clearFilters = () => {
    setSelectedCategory('Tous');
    setSearchQuery('');
    onChangeSupplierFilter('all');
    setSortBy('featured');
  };

  const generalWhatsappUrl = buildGeneralInquiryUrl(settings.centralWhatsappNumber);

  const quickKeywords = ['Riz', 'Plantain', 'Igname', 'Tomate', 'Huile', 'Oignon'];

  const handleDirectSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedCategory('Tous');
    onChangeSupplierFilter('all');
    setSearchFocused(false);
    scrollToCatalogue();
  };

  const handleQuickKeyword = (term: string) => {
    setSearchQuery(term);
    setSelectedCategory('Tous');
    onChangeSupplierFilter('all');
    setSearchFocused(false);
    scrollToCatalogue();
  };

  return (
    <main>
      {/* Prominent Direct Search Bar for instant product lookup */}
      <section className="border-b border-[#E2E5E2] bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="relative">
            <form
              onSubmit={handleDirectSearchSubmit}
              className="flex items-center gap-2"
              role="search"
              aria-label="Recherche directe sur AGRI-D MARKET"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F4A3A]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => {
                    // Delay closing slightly so clicks on dropdown results register
                    window.setTimeout(() => setSearchFocused(false), 180);
                  }}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un produit, une catégorie ou une zone (ex. riz, plantain, igname, Bouaké)..."
                  className="min-h-[44px] w-full rounded-md border border-[#C8D8D0] bg-[#F8F9F8] pl-10 pr-10 py-2 text-sm text-[#141916] placeholder:text-[#6E7871] focus:border-[#1F4A3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1F4A3A]/20"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#525C55] hover:bg-[#E2E5E2] hover:text-[#141916] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 sm:px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#16362A] whitespace-nowrap cursor-pointer"
              >
                <Search className="h-4 w-4 sm:hidden" aria-hidden="true" />
                <span className="hidden sm:inline">Rechercher</span>
              </button>
            </form>

            {/* Instant Search Suggestions Dropdown */}
            {searchFocused && searchQuery.trim().length > 0 ? (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-lg border border-[#E2E5E2] bg-white shadow-lg">
                {quickSearchResults.length === 0 ? (
                  <div className="px-4 py-4 text-center text-xs text-[#525C55]">
                    Aucun produit trouvé pour «{' '}
                    <span className="font-semibold text-[#141916]">{searchQuery.trim()}</span> ».{' '}
                    <a
                      href={generalWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#1F4A3A] hover:underline"
                    >
                      Demander sur WhatsApp
                    </a>
                  </div>
                ) : (
                  <>
                    <ul className="max-h-72 divide-y divide-[#EFF2F0] overflow-y-auto">
                      {quickSearchResults.slice(0, 6).map((product) => {
                        const sup = supplierMap.get(product.supplierId);
                        const basePrice = normalizePriceTiers(product)[0]?.price ?? product.price;
                        return (
                          <li key={product.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setSearchFocused(false);
                                onSelectProduct(product);
                              }}
                              className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#F8F9F8] cursor-pointer"
                            >
                              <div className="h-11 w-11 shrink-0 overflow-hidden rounded bg-[#EFF2F0]">
                                <ArtisanImage
                                  src={product.imageUrl}
                                  alt={product.imageAlt || product.title}
                                  title={product.title}
                                  category={product.category}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-[#141916]">
                                  {product.title}
                                </p>
                                <p className="truncate text-xs text-[#525C55]">
                                  {product.category}
                                  {sup?.city ? ` · ${sup.city}` : ''} · {product.unitLabel}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <span className="block font-mono text-xs font-semibold tabular-nums text-[#141916]">
                                  {formatFcfa(basePrice)}
                                </span>
                                {formatPricePerKg(basePrice, product.weightKg) ? (
                                  <span className="block text-[11px] font-medium tabular-nums text-[#1F4A3A]">
                                    {formatPricePerKg(basePrice, product.weightKg)}
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSelectedCategory('Tous');
                        onChangeSupplierFilter('all');
                        setSearchFocused(false);
                        scrollToCatalogue();
                      }}
                      className="flex w-full items-center justify-between border-t border-[#E2E5E2] bg-[#F8F9F8] px-4 py-2.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] cursor-pointer"
                    >
                      <span>
                        Voir les {quickSearchResults.length} résultat
                        {quickSearchResults.length > 1 ? 's' : ''} dans le catalogue
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>

          {/* Quick Search Keywords */}
          <div className="mt-2.5 flex items-center gap-2 overflow-x-auto pb-0.5 text-xs">
            <span className="shrink-0 text-[#6E7871]">Recherches rapides :</span>
            {quickKeywords.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handleQuickKeyword(term)}
                className="shrink-0 rounded border border-[#E2E5E2] bg-[#F8F9F8] px-2.5 py-0.5 text-xs font-medium text-[#525C55] transition-colors hover:border-[#1F4A3A] hover:bg-[#EBF1EE] hover:text-[#1F4A3A] whitespace-nowrap cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Section 1: Storefront Hero — Clean Multi-Photo Composition (No English Signage) */}
      <section className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6 lg:px-8 lg:pt-12 lg:pb-16">
        <div className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="text-xs font-medium text-[#525C55]">
              {settings.heroCover.eyebrow}
            </p>
            <h1 className="mt-4 font-display text-[clamp(2.25rem,3.8vw,3.35rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#141916] [text-wrap:balance]">
              {settings.heroCover.title}
            </h1>
            <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-[#525C55]">
              {settings.heroCover.subtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={scrollToCatalogue}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1F4A3A] px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#16362A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A3A] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explorer le marché</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href={generalWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#1F4A3A]/30 bg-white px-5 py-2.5 text-sm font-medium text-[#1F4A3A] transition-colors duration-150 hover:border-[#1F4A3A] hover:bg-[#EBF1EE] whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Écrire sur WhatsApp</span>
              </a>
            </div>

            {/* Direct Account Access Strip on Homepage */}
            {onOpenPortal ? (
              <div className="mt-6 border-t border-[#E2E5E2] pt-4">
                {currentUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-[#525C55]">
                      <User className="h-4 w-4 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
                      <span>
                        Connecté :{' '}
                        <span className="font-semibold text-[#141916]">
                          {currentUser.name}
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPortal(
                          currentUser.role === 'admin'
                            ? 'admin'
                            : currentUser.role === 'seller'
                              ? 'seller'
                              : 'buyer'
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#C8D8D0] bg-[#EBF1EE] px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#DCE7E1] whitespace-nowrap cursor-pointer"
                    >
                      <span>
                        {currentUser.role === 'admin'
                          ? 'Ouvrir le Desk Équipe'
                          : currentUser.role === 'seller'
                            ? 'Ouvrir mon espace vendeur'
                            : 'Ouvrir mon compte'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] mr-1">
                      <User className="h-3.5 w-3.5 text-[#1F4A3A]" aria-hidden="true" />
                      Mon compte :
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenPortal('buyer')}
                      className="inline-flex min-h-[34px] items-center rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#141916] hover:border-[#1F4A3A] hover:text-[#1F4A3A] whitespace-nowrap cursor-pointer"
                    >
                      Acheteur
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPortal('seller')}
                      className="inline-flex min-h-[34px] items-center rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#141916] hover:border-[#1F4A3A] hover:text-[#1F4A3A] whitespace-nowrap cursor-pointer"
                    >
                      Vendeur
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPortal('admin')}
                      className="inline-flex min-h-[34px] items-center rounded-md border border-[#E2E5E2] bg-white px-3 py-1 text-xs font-medium text-[#525C55] hover:border-[#1F4A3A] hover:text-[#1F4A3A] whitespace-nowrap cursor-pointer"
                    >
                      Équipe
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Editable cover layout with automatic looping slideshow */}
          <HeroCoverSlideshow heroCover={settings.heroCover} products={products} />
        </div>

        {/* Full-width 4-column commitment strip below hero */}
        <div className="mt-10 grid grid-cols-2 gap-y-6 gap-x-8 border-t border-b border-[#E2E5E2] py-6 lg:grid-cols-4">
          <div>
            <p className="font-mono text-lg font-medium tabular-nums text-[#141916]">
              {suppliers.length} zones
            </p>
            <p className="mt-1 text-xs text-[#525C55]">Bassins vivriers vérifiés</p>
          </div>
          <div>
            <p className="font-mono text-lg font-medium tabular-nums text-[#141916]">
              Détail & Gros
            </p>
            <p className="mt-1 text-xs text-[#525C55]">Tarifs dégressifs dès 4 à 6 unités</p>
          </div>
          <div>
            <p className="font-mono text-lg font-medium tabular-nums text-[#141916]">
              1 canal unique
            </p>
            <p className="mt-1 text-xs text-[#525C55]">Marché négocié via AGRI-D WhatsApp</p>
          </div>
          <div>
            <p className="font-mono text-lg font-medium tabular-nums text-[#141916]">
              12 h – 72 h
            </p>
            <p className="mt-1 text-xs text-[#525C55]">Livraison urbaine et régionale</p>
          </div>
        </div>
      </section>

      {/* Section 2: Filterable Staple Food Catalog */}
      <section
        id="catalogue"
        className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16 scroll-mt-20"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-3xl font-normal tracking-[-0.01em] text-[#141916]">
              Produits vivriers disponibles
            </h2>
            <p className="mt-2 text-sm text-[#525C55]">
              {filteredProducts.length} référence{filteredProducts.length > 1 ? 's' : ''}
              {activeFilterSupplier
                ? ` · ${activeFilterSupplier.zoneLabel}`
                : ' · Tous les prix sont indiqués par sac/lot et ramenés au kilo pour comparer facilement'}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block sm:w-64">
              <span className="sr-only">Rechercher un produit vivrier</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7871]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Riz, plantain, igname, tomate..."
                className="min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white pl-9 pr-8 py-2 text-sm text-[#141916] placeholder:text-[#6E7871] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </label>

            <label className="block">
              <span className="sr-only">Trier les produits</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A] sm:w-auto"
              >
                <option value="featured">Trier : Sélection</option>
                <option value="price-kg-asc">Prix au kilo croissant</option>
                <option value="price-asc">Prix du lot croissant</option>
                <option value="price-desc">Prix du lot décroissant</option>
                <option value="newest">Arrivages récents</option>
              </select>
            </label>
          </div>
        </div>

        {/* Category segmented filter bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E5E2] pb-4">
          <div
            role="tablist"
            aria-label="Filtrer par catégorie vivrière"
            className="flex flex-wrap items-center gap-1 rounded-md bg-[#EFF2F0] p-1"
          >
            {(['Tous', ...PRODUCT_CATEGORIES] as const).map((category) => {
              const isSelected = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCategory(category)}
                  className={`min-h-[36px] rounded px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white text-[#141916] shadow-xs'
                      : 'text-[#525C55] hover:text-[#141916]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {activeFilterSupplier || selectedCategory !== 'Tous' || searchQuery ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Réinitialiser les filtres</span>
            </button>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="mt-5 flex flex-col gap-3 rounded-lg border border-[#C8D8D0] bg-[#EBF1EE] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-[#1F4A3A]">
              Mode équipe actif : cliquez sur <span className="font-semibold">Modifier</span> sur n’importe quel produit pour le mettre à jour directement.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {onCreateProduct ? (
                <button
                  type="button"
                  onClick={onCreateProduct}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nouveau produit</span>
                </button>
              ) : null}
              {onOpenAdminCatalogue ? (
                <button
                  type="button"
                  onClick={onOpenAdminCatalogue}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#1F4A3A]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#F8F9F8] whitespace-nowrap cursor-pointer"
                >
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gérer tout le catalogue</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="mt-12 rounded-lg border border-[#E2E5E2] bg-white px-6 py-16 text-center">
            <h3 className="font-display text-xl text-[#141916]">
              Aucun produit trouvé pour ce filtre
            </h3>
            <p className="mt-2 text-sm text-[#525C55]">
              Vous recherchez un volume précis ou une autre denrée ? Écrivez directement à notre équipe sur WhatsApp.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[40px] items-center rounded-md border border-[#E2E5E2] bg-white px-5 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
              >
                Voir tout le marché
              </button>
              <a
                href={generalWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Demander sur WhatsApp</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-8 lg:gap-y-12">
            {filteredProducts.map((product) => {
              const supplier = supplierMap.get(product.supplierId);
              const isOutOfStock = product.stock <= 0;
              const quickWhatsappUrl = buildProductNegotiationUrl(
                settings.centralWhatsappNumber,
                product,
                product.variants[0] ?? product.unitLabel,
                product.minOrderQty
              );

              return (
                <article
                  key={product.id}
                  className="group flex h-full flex-col transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#EFF2F0]">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A3A] focus-visible:ring-inset cursor-pointer"
                      aria-label={`Voir la fiche de ${product.title}`}
                    >
                      <ArtisanImage
                        src={product.imageUrl}
                        alt={product.imageAlt || product.title}
                        title={product.title}
                        category={product.category}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>

                    {isAdmin && onEditProduct ? (
                      <button
                        type="button"
                        onClick={() => onEditProduct(product)}
                        className="absolute left-3 top-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#16362A] cursor-pointer"
                        aria-label={`Modifier ${product.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Modifier</span>
                      </button>
                    ) : null}

                    <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                      <a
                        href={quickWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md bg-white/95 text-[#1F4A3A] shadow-sm transition-colors duration-150 hover:bg-[#1F4A3A] hover:text-white"
                        title="Négocier ce lot avec l’équipe AGRI-D sur WhatsApp"
                        aria-label={`Négocier ${product.title} sur WhatsApp`}
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => onQuickAdd(product)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-white/95 px-3 py-1.5 text-xs font-medium text-[#141916] shadow-sm transition-colors duration-150 hover:bg-[#1F4A3A] hover:text-white disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                        aria-label={`Ajouter ${product.title} au panier`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isOutOfStock ? 'Épuisé' : 'Ajouter'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-1 flex-col">
                    {/* Strictly anonymized supplier zone — never leaks vendor identity or phone */}
                    <div className="flex items-center gap-1.5 text-xs text-[#525C55]">
                      <span>{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{supplier?.city ?? 'Origine vérifiée'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">{product.unitLabel}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="mt-1.5 text-left text-base font-semibold leading-snug text-[#141916] group-hover:text-[#1F4A3A] transition-colors cursor-pointer"
                    >
                      {product.title}
                    </button>

                    {(() => {
                      const tiers = normalizePriceTiers(product);
                      const baseTier = tiers[0];
                      const bestBulkTier = tiers.length > 1 ? tiers[tiers.length - 1] : null;
                      const basePricePerKg = formatPricePerKg(baseTier.price, product.weightKg);
                      const bulkPricePerKg = bestBulkTier
                        ? formatPricePerKg(bestBulkTier.price, product.weightKg)
                        : null;
                      return (
                        <>
                          {bestBulkTier ? (
                            <p className="mt-1 text-xs text-[#6E7871]">
                              {tiers.length} paliers · dès {bestBulkTier.minQty} u. :{' '}
                              <span className="font-medium tabular-nums text-[#525C55]">
                                {formatFcfa(bestBulkTier.price)}
                              </span>
                              {bulkPricePerKg ? (
                                <span className="tabular-nums text-[#1F4A3A]">
                                  {' '}({bulkPricePerKg})
                                </span>
                              ) : null}
                            </p>
                          ) : (
                            <p className="mt-1 text-xs text-[#6E7871]">
                              Tarif unique ({baseTier.label})
                            </p>
                          )}

                          <div className="mt-auto flex items-end justify-between gap-3 pt-3 border-t border-[#E2E5E2]/70">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-x-1">
                                <span className="text-[15px] font-semibold tabular-nums text-[#141916]">
                                  {formatFcfa(baseTier.price)}
                                </span>
                                <span className="text-[11px] text-[#6E7871]">
                                  / {product.unitLabel}
                                </span>
                              </div>
                              {basePricePerKg ? (
                                <span className="mt-0.5 block text-xs font-semibold tabular-nums text-[#1F4A3A]">
                                  soit {basePricePerKg}
                                </span>
                              ) : null}
                            </div>
                            <span
                              className={`shrink-0 text-xs font-medium tabular-nums ${
                                isOutOfStock
                                  ? 'text-red-700'
                                  : product.stock <= 5
                                  ? 'text-amber-800'
                                  : 'text-[#525C55]'
                              }`}
                            >
                              {isOutOfStock
                                ? 'Rupture'
                                : `${product.stock} dispos · ${formatWeight(product.weightKg)}`}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Anonymized Verified Supply Zones */}
      <section id="zones" className="border-t border-[#E2E5E2] bg-white scroll-mt-20">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-3xl font-normal tracking-[-0.01em] text-[#141916]">
                Zones d’approvisionnement vérifiées
              </h2>
              <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-[#525C55]">
                Pour garantir des prix équitables et un suivi logistique fiable, l’équipe AGRI-D MARKET contractualise directement avec les bassins de production et centralise toute négociation commerciale.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSeller}
              className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#1F4A3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Proposer un lot vendeur</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((zone) => {
              const count = approvedProducts.filter((p) => p.supplierId === zone.id).length;
              return (
                <div
                  key={zone.id}
                  className="flex flex-col justify-between border-t border-[#E2E5E2] pt-5"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-[#525C55]">
                      <span>{zone.specialty}</span>
                      <span aria-hidden="true">·</span>
                      <span>Région {zone.region}</span>
                    </div>
                    <h3 className="mt-2 font-display text-xl font-normal text-[#141916]">
                      {zone.zoneLabel}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#525C55]">
                      {zone.summary}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between text-xs">
                    <span className="text-[#6E7871]">Délai : {zone.deliveryDelay}</span>
                    <button
                      type="button"
                      onClick={() => handleSelectSupplierZone(zone.id)}
                      className="font-medium text-[#1F4A3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Voir les lots ({count})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: Centralized WhatsApp Negotiation Flow */}
      <section
        id="fonctionnement"
        className="border-t border-[#E2E5E2] bg-[#F8F9F8] scroll-mt-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <h2 className="font-display text-3xl font-normal tracking-[-0.01em] text-[#141916] [text-wrap:balance]">
                Un interlocuteur unique pour des marchés fluides et sécurisés
              </h2>
              <p className="mt-4 max-w-[44ch] text-sm leading-relaxed text-[#525C55]">
                Acheteurs particuliers, restaurants et commerçants passent par le desk WhatsApp AGRI-D MARKET pour obtenir le meilleur tarif selon le volume et la zone de livraison.
              </p>
              <a
                href={generalWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Contacter le desk AGRI-D</span>
              </a>
            </div>
            <div className="grid gap-8 sm:grid-cols-3 lg:col-span-7">
              <div>
                <p className="font-mono text-xs text-[#6E7871]">01</p>
                <h3 className="mt-2 text-base font-semibold text-[#141916]">
                  Composez votre panier
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525C55]">
                  Sélectionnez vos sacs, régimes ou paniers. Le poids total, le tarif gros et la livraison sont estimés automatiquement.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs text-[#6E7871]">02</p>
                <h3 className="mt-2 text-base font-semibold text-[#141916]">
                  Négociation WhatsApp
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525C55]">
                  Votre demande part en un clic vers l’équipe AGRI-D MARKET avec sa référence exacte pour négocier le prix final.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs text-[#6E7871]">03</p>
                <h3 className="mt-2 text-base font-semibold text-[#141916]">
                  Expédition coordonnée
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525C55]">
                  Dès accord validé, notre équipe coordonne le fournisseur vérifié et assure le suivi jusqu’à réception.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
