import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import { Header, type AppView } from './components/Header';
import { StorefrontView } from './components/StorefrontView';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { AuthPortalView, type AuthPortalTab } from './components/AuthPortalView';
import { BuyerSpaceView } from './components/BuyerSpaceView';
import { SellerSpaceView } from './components/SellerSpaceView';
import { SellerDashboard, type TeamTab } from './components/SellerDashboard';
import { SellerProductModal } from './components/SellerProductModal';
import { Footer } from './components/Footer';
import { INITIAL_MARKETPLACE_STATE } from './data/seedData';
import type {
  AdminOverviewData,
  ApprovalStatus,
  AuthUser,
  BuyerType,
  CartItem,
  CustomerDetails,
  MarketplaceSettings,
  Order,
  OrderStatus,
  Product,
  SupplierZone,
  TeamPermissions,
} from './types/marketplace';
import {
  createAdminProduct,
  addAdminOrderTrackingEvent,
  confirmBuyerOrderDelivery,
  createAdminSupplier,
  createAdminTeam,
  createAdminTeamMember,
  createBuyerOrder,
  createSellerProduct,
  deleteAdminOrder,
  deleteAdminProduct,
  deleteAdminSupplier,
  deleteAdminTeam,
  deleteAdminTeamMember,
  deleteSellerProduct,
  fetchAdminExport,
  fetchAdminOverview,
  fetchBuyerOrders,
  fetchPublicCatalog,
  fetchSellerProducts,
  hasTeamPermission,
  isOwnerUser,
  logoutAccount,
  patchAdminOrder,
  patchAdminProductStatus,
  patchAdminProductStock,
  resetAdminCatalog,
  resolveProfileForFirebaseUser,
  setAuthToken,
  subscribeBuyerOrders,
  updateAdminOrderFull,
  updateAdminProduct,
  updateAdminSettings,
  updateAdminSupplier,
  updateAdminTeam,
  updateAdminTeamMember,
  updateSellerProduct,
} from './utils/api';

const CART_STORAGE_KEY = 'agri-d-cart-v1';

function loadSavedCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  // Public catalog state (strictly anonymized from server)
  const [settings, setSettings] = useState<MarketplaceSettings>(
    INITIAL_MARKETPLACE_STATE.settings
  );
  const [suppliers, setSuppliers] = useState<SupplierZone[]>([]);
  const [publicProducts, setPublicProducts] = useState<Product[]>([]);
  const [activeSupplierFilter, setActiveSupplierFilter] = useState('all');

  // Local shopping cart (no credentials, no private data)
  const [cart, setCart] = useState<CartItem[]>(() => loadSavedCart());

  // In-memory authenticated user session (token held strictly in JS memory)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [buyerOrders, setBuyerOrders] = useState<Order[]>([]);
  const [sellerProducts, setSellerProducts] = useState<Product[]>([]);
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);

  // Navigation & overlays
  const [activeView, setActiveView] = useState<AppView>('storefront');
  const [authInitialTab, setAuthInitialTab] = useState<AuthPortalTab>('buyer');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialTab, setCartInitialTab] = useState<'cart' | 'orders'>('cart');
  const [resetPasswordToken, setResetPasswordToken] = useState<string | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<TeamTab>('overview');
  const [adminTabKey, setAdminTabKey] = useState(0);
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [quickEditProduct, setQuickEditProduct] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      const host = window.location.hostname.toLowerCase();
      const canonicalUrl =
        host === 'agridmarket.com' || host === 'www.agridmarket.com'
          ? `https://agridmarket.com${window.location.pathname}`
          : 'https://agridmarket.com/';
      let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = canonicalUrl;

      let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
      if (!ogUrl) {
        ogUrl = document.createElement('meta');
        ogUrl.setAttribute('property', 'og:url');
        document.head.appendChild(ogUrl);
      }
      ogUrl.content = canonicalUrl;
    } catch {
      // Ignore in restricted environments
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const refreshPublicCatalog = useCallback(async () => {
    try {
      const data = await fetchPublicCatalog();
      setSettings(data.settings);
      setSuppliers(data.suppliers);
      setPublicProducts(data.products);
    } catch {
      // Keep current catalog if transient error
    }
  }, []);

  const refreshRoleData = useCallback(async (user: AuthUser) => {
    if (user.role === 'admin') {
      const data = await fetchAdminOverview(user);
      setAdminData(data);
      setSettings(data.settings);
    } else if (user.role === 'seller') {
      const data = await fetchSellerProducts();
      setSellerProducts(data.products);
    } else {
      const data = await fetchBuyerOrders();
      setBuyerOrders(data.orders);
    }
  }, []);

  useEffect(() => {
    void refreshPublicCatalog();
  }, [refreshPublicCatalog]);

  // Auth Readiness Gate: restore persistent Firebase session across refreshes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setBuyerOrders([]);
        setSellerProducts([]);
        setAdminData(null);
        return;
      }
      void resolveProfileForFirebaseUser(fbUser, { createIfMissing: false })
        .then((profile) => {
          if (profile) {
            setCurrentUser(profile);
            void refreshRoleData(profile);
          }
        })
        .catch(() => {
          setCurrentUser(null);
        });
    });
    return () => unsubscribe();
  }, [refreshRoleData]);

  // Live order tracking updates for signed-in buyers
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'buyer') return;
    const unsubscribe = subscribeBuyerOrders(currentUser.id, (orders) => {
      setBuyerOrders(orders);
    });
    return () => unsubscribe();
  }, [currentUser?.id, currentUser?.role]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const handleNavigateHome = () => {
    setActiveView('storefront');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateSection = (sectionId: string) => {
    if (activeView !== 'storefront') {
      setActiveView('storefront');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenPortal = (tab: AuthPortalTab) => {
    setAuthInitialTab(tab);
    setActiveView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAccount = () => {
    setActiveView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAdminProducts = () => {
    setAdminInitialTab('products');
    setAdminTabKey((k) => k + 1);
    setActiveView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickEditProduct = (product: Product) => {
    const fullProduct =
      adminData?.products.find((p) => p.id === product.id) ?? product;
    setQuickEditProduct(fullProduct);
    setQuickEditOpen(true);
  };

  const handleQuickCreateProduct = () => {
    setQuickEditProduct(null);
    setQuickEditOpen(true);
  };

  const handleAuthenticated = async (token: string, user: AuthUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setBuyerOrders([]);
    setSellerProducts([]);
    setAdminData(null);
    try {
      await refreshRoleData(user);
    } catch {
      showToast('Session ouverte, mais certaines données n’ont pas pu être chargées.');
    }
    if (user.role === 'admin') {
      showToast(`Bienvenue dans le Desk Équipe, ${user.name}.`);
    } else if (user.role === 'seller') {
      showToast(`Espace vendeur ouvert : ${user.name}.`);
    } else {
      showToast(`Bienvenue, ${user.name}.`);
    }
    setActiveView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await logoutAccount();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setCurrentUser(null);
    setBuyerOrders([]);
    setSellerProducts([]);
    setAdminData(null);
    setActiveView('storefront');
    showToast('Vous êtes déconnecté.');
  };

  // Cart actions
  const handleAddToCart = (product: Product, variant: string, quantity: number) => {
    if (product.stock <= 0) {
      showToast('Ce produit est actuellement en rupture.');
      return;
    }
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.productId === product.id && item.variant === variant
      );
      const nextCart = [...prev];
      if (existingIndex >= 0) {
        const nextQty = Math.min(product.stock, nextCart[existingIndex].quantity + quantity);
        nextCart[existingIndex] = { ...nextCart[existingIndex], quantity: nextQty };
      } else {
        nextCart.push({
          productId: product.id,
          variant,
          quantity: Math.min(product.stock, quantity),
        });
      }
      return nextCart;
    });
    showToast(`Ajouté au panier : ${product.title}`);
  };

  const handleQuickAdd = (product: Product) => {
    handleAddToCart(
      product,
      product.variants[0] ?? product.unitLabel,
      Math.max(1, product.minOrderQty)
    );
  };

  const handleUpdateCartQty = (productId: string, variant: string, delta: number) => {
    setCart((prev) => {
      const product = publicProducts.find((p) => p.id === productId);
      const maxStock = product ? product.stock : 99;
      return prev
        .map((item) => {
          if (item.productId !== productId || item.variant !== variant) return item;
          const nextQty = Math.min(maxStock, item.quantity + delta);
          return nextQty <= 0 ? null : { ...item, quantity: nextQty };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    });
  };

  const handleRemoveCartItem = (productId: string, variant: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variant === variant))
    );
  };

  // Buyer order creation (strictly server-verified pricing & authenticated buyer)
  const handlePlaceOrder = async (customer: CustomerDetails): Promise<Order | null> => {
    if (!currentUser || (currentUser.role !== 'buyer' && currentUser.role !== 'admin')) {
      showToast('Connectez-vous avec un compte acheteur pour valider.');
      return null;
    }
    const { order } = await createBuyerOrder({ customer, items: cart });
    setCart([]);
    await refreshPublicCatalog();
    await refreshRoleData(currentUser);
    showToast(`Demande #${order.reference} prête pour WhatsApp.`);
    return order;
  };

  // Seller product handlers (strictly own products, always pending approval)
  const handleSellerCreateProduct = async (
    data: Omit<Product, 'id' | 'createdAt'>
  ): Promise<Product> => {
    const { product } = await createSellerProduct(data);
    setSellerProducts((prev) => [product, ...prev]);
    showToast('Produit soumis pour validation par notre équipe.');
    return product;
  };

  const handleSellerUpdateProduct = async (
    id: string,
    data: Omit<Product, 'id' | 'createdAt'>
  ): Promise<Product> => {
    const { product } = await updateSellerProduct(id, data);
    setSellerProducts((prev) => prev.map((p) => (p.id === id ? product : p)));
    await refreshPublicCatalog();
    showToast('Produit mis à jour et renvoyé en validation.');
    return product;
  };

  const handleSellerDeleteProduct = async (id: string) => {
    try {
      await deleteSellerProduct(id);
      setSellerProducts((prev) => prev.filter((p) => p.id !== id));
      await refreshPublicCatalog();
      showToast('Produit retiré de votre espace.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  // Admin handlers (strictly verified by Owner & granular collaborator permissions in Firestore rules)
  const handleAdminUpdateSettings = async (next: MarketplaceSettings) => {
    try {
      const coverOnly = !isOwnerUser(currentUser);
      const { settings: saved } = await updateAdminSettings(next, { coverOnly });
      setSettings(saved);
      setAdminData((prev) => (prev ? { ...prev, settings: saved } : prev));
      showToast(coverOnly ? 'Couverture enregistrée.' : 'Paramètres et couverture enregistrés.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    }
  };

  const handleAdminSaveProduct = async (
    data: Omit<Product, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    const canEditCosts = hasTeamPermission(currentUser, 'costs');
    if (existingId) {
      await updateAdminProduct(existingId, data, { canEditCosts });
      showToast('Produit mis à jour.');
    } else {
      await createAdminProduct(data, { canEditCosts });
      showToast('Produit publié.');
    }
    if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
    await refreshPublicCatalog();
  };

  const handleAdminDeleteProduct = async (productId: string) => {
    try {
      await deleteAdminProduct(productId, {
        canEditCosts: hasTeamPermission(currentUser, 'costs'),
      });
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      await refreshPublicCatalog();
      showToast('Produit supprimé.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleAdminSetApprovalStatus = async (
    productId: string,
    approvalStatus: ApprovalStatus
  ) => {
    try {
      await patchAdminProductStatus(productId, approvalStatus);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      await refreshPublicCatalog();
      showToast(
        approvalStatus === 'approuve'
          ? 'Lot validé et mis en ligne.'
          : approvalStatus === 'pause'
          ? 'Produit mis en pause.'
          : 'Produit placé en attente.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action impossible.');
    }
  };

  const handleAdminAdjustStock = async (productId: string, delta: number) => {
    try {
      await patchAdminProductStock(productId, delta);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      await refreshPublicCatalog();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mise à jour du stock impossible.');
    }
  };

  const handleAdminUpdateOrder = async (
    orderId: string,
    patch: { status?: OrderStatus; negotiatedTotal?: number; teamNote?: string }
  ) => {
    try {
      await patchAdminOrder(orderId, patch);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      if (patch.status) showToast('Statut de transaction mis à jour.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mise à jour impossible.');
    }
  };

  const handleAdminUpdateOrderFull = async (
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
  ) => {
    await updateAdminOrderFull(orderId, payload);
    if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
    showToast(`Transaction #${payload.reference} mise à jour.`);
  };

  const handleAdminUpdateOrderTracking = async (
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
  ) => {
    try {
      await addAdminOrderTrackingEvent(orderId, payload);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      showToast('Suivi de livraison mis à jour pour l’acheteur.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mise à jour du suivi impossible.');
    }
  };

  const handleBuyerConfirmDelivery = async (orderId: string) => {
    try {
      await confirmBuyerOrderDelivery(orderId);
      showToast('Merci ! Réception de votre commande confirmée.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Confirmation impossible.');
    }
  };

  const handleAdminDeleteOrder = async (orderId: string) => {
    try {
      await deleteAdminOrder(orderId);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      showToast('Transaction supprimée.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleAdminSaveSupplier = async (
    data: Omit<SupplierZone, 'id'>,
    existingId?: string
  ) => {
    try {
      if (existingId) {
        const { supplier } = await updateAdminSupplier(existingId, data);
        showToast(`Zone « ${supplier.zoneLabel} » mise à jour.`);
      } else {
        const { supplier } = await createAdminSupplier(data);
        showToast(`Zone « ${supplier.zoneLabel} » ajoutée.`);
      }
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      await refreshPublicCatalog();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Enregistrement de la zone impossible.');
    }
  };

  const handleAdminDeleteSupplier = async (supplierId: string) => {
    try {
      await deleteAdminSupplier(supplierId);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      await refreshPublicCatalog();
      showToast('Zone supprimée (les produits associés ont été rattachés).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleAdminCreateTeam = async (payload: {
    name: string;
    description?: string;
  }) => {
    const { team } = await createAdminTeam(payload);
    if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
    showToast(`Équipe « ${team.name} » créée.`);
  };

  const handleAdminUpdateTeam = async (
    id: string,
    payload: { name: string; description?: string }
  ) => {
    const { team } = await updateAdminTeam(id, payload);
    if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
    showToast(`Équipe « ${team.name} » mise à jour.`);
  };

  const handleAdminExportData = async () => {
    try {
      const snapshot = await fetchAdminExport();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `agrid-market-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast('Sauvegarde JSON téléchargée.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export impossible.');
    }
  };

  const handleAdminDeleteTeam = async (id: string) => {
    try {
      await deleteAdminTeam(id);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      showToast('Équipe supprimée (les comptes restent actifs).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleAdminCreateTeamMember = async (payload: {
    name: string;
    email: string;
    phone: string;
    teamId?: string;
    position?: string;
    permissions?: TeamPermissions;
    password: string;
  }) => {
    const { member } = await createAdminTeamMember(payload);
    if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
    showToast(`Compte collaborateur créé : ${member.name}.`);
  };

  const handleAdminUpdateTeamMember = async (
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
  ) => {
    const { member } = await updateAdminTeamMember(id, payload);
    if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
    if (id === currentUser?.id) setCurrentUser(member);
    showToast(
      payload.role && payload.role !== 'admin'
        ? `${member.name} déplacé vers ${payload.role === 'seller' ? 'Vendeurs' : 'Acheteurs'}.`
        : payload.isActive === false
        ? `Compte suspendu : ${member.name}.`
        : payload.isActive === true
        ? `Compte réactivé : ${member.name}.`
        : `Profil mis à jour : ${member.name}.`
    );
  };

  const handleAdminDeleteTeamMember = async (id: string) => {
    try {
      await deleteAdminTeamMember(id);
      if (currentUser?.role === 'admin') await refreshRoleData(currentUser);
      showToast('Compte équipe retiré.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleAdminResetCatalog = async () => {
    try {
      const data = await resetAdminCatalog();
      setAdminData(data);
      setSettings(data.settings);
      await refreshPublicCatalog();
      showToast('Catalogue de démonstration réinitialisé.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Réinitialisation impossible.');
    }
  };

  const visibleOrdersForCart =
    currentUser?.role === 'admin'
      ? (adminData?.orders ?? []).filter((o) => o.customerUserId === currentUser.id)
      : currentUser?.role === 'buyer'
      ? buyerOrders
      : [];

  const selectedProductSupplier = selectedProduct
    ? suppliers.find((s) => s.id === selectedProduct.supplierId)
    : undefined;

  const canEditProducts = hasTeamPermission(currentUser, 'products');
  const canSeeCosts = hasTeamPermission(currentUser, 'costs');

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F9F8] text-[#141916]">
      <Header
        brandName={settings.brandName}
        activeView={activeView}
        cartCount={cartCount}
        currentUser={currentUser}
        onNavigateHome={handleNavigateHome}
        onNavigateSection={handleNavigateSection}
        onOpenAccount={handleOpenAccount}
        onOpenAdminProducts={canEditProducts ? handleOpenAdminProducts : undefined}
        onOpenCart={() => {
          setCartInitialTab('cart');
          setCartOpen(true);
        }}
      />

      <div className="flex-1">
        {activeView === 'storefront' ? (
          <StorefrontView
            settings={settings}
            suppliers={suppliers}
            products={publicProducts}
            selectedSupplierFilter={activeSupplierFilter}
            currentUser={currentUser}
            isAdmin={canEditProducts}
            onChangeSupplierFilter={setActiveSupplierFilter}
            onSelectProduct={setSelectedProduct}
            onQuickAdd={handleQuickAdd}
            onEditProduct={handleQuickEditProduct}
            onCreateProduct={handleQuickCreateProduct}
            onOpenAdminCatalogue={handleOpenAdminProducts}
            onOpenSeller={() => handleOpenPortal('seller')}
            onOpenPortal={handleOpenPortal}
          />
        ) : !currentUser ? (
          <AuthPortalView
            initialTab={authInitialTab}
            initialResetToken={resetPasswordToken}
            suppliers={suppliers}
            onAuthenticated={handleAuthenticated}
            onResetTokenConsumed={() => setResetPasswordToken(null)}
            onBackToStorefront={handleNavigateHome}
          />
        ) : currentUser.role === 'buyer' ? (
          <BuyerSpaceView
            user={currentUser}
            settings={settings}
            orders={buyerOrders}
            cartCount={cartCount}
            onUserUpdated={setCurrentUser}
            onConfirmDelivery={handleBuyerConfirmDelivery}
            onToast={showToast}
            onBackToStorefront={handleNavigateHome}
            onOpenCart={() => {
              setCartInitialTab('cart');
              setCartOpen(true);
            }}
            onLogout={() => {
              void handleLogout();
            }}
          />
        ) : currentUser.role === 'seller' ? (
          <SellerSpaceView
            user={currentUser}
            settings={settings}
            suppliers={suppliers}
            products={sellerProducts}
            onUserUpdated={setCurrentUser}
            onToast={showToast}
            onCreateProduct={handleSellerCreateProduct}
            onUpdateProduct={handleSellerUpdateProduct}
            onDeleteProduct={handleSellerDeleteProduct}
            onBackToStorefront={handleNavigateHome}
            onLogout={() => {
              void handleLogout();
            }}
          />
        ) : adminData ? (
          <SellerDashboard
            initialTab={adminInitialTab}
            tabRequestKey={adminTabKey}
            currentUser={currentUser}
            settings={adminData.settings}
            suppliers={adminData.suppliers}
            products={adminData.products}
            orders={adminData.orders}
            teams={adminData.teams}
            teamMembers={adminData.teamMembers}
            stats={adminData.stats}
            onUpdateSettings={(next) => {
              void handleAdminUpdateSettings(next);
            }}
            onSaveProduct={handleAdminSaveProduct}
            onDeleteProduct={(id) => {
              void handleAdminDeleteProduct(id);
            }}
            onSetApprovalStatus={(id, status) => {
              void handleAdminSetApprovalStatus(id, status);
            }}
            onAdjustProductStock={(id, delta) => {
              void handleAdminAdjustStock(id, delta);
            }}
            onUpdateOrder={(id, patch) => {
              void handleAdminUpdateOrder(id, patch);
            }}
            onUpdateOrderFull={handleAdminUpdateOrderFull}
            onUpdateOrderTracking={handleAdminUpdateOrderTracking}
            onDeleteOrder={handleAdminDeleteOrder}
            onSaveSupplier={(data, existingId) => {
              void handleAdminSaveSupplier(data, existingId);
            }}
            onDeleteSupplier={handleAdminDeleteSupplier}
            onCreateTeam={handleAdminCreateTeam}
            onUpdateTeam={handleAdminUpdateTeam}
            onDeleteTeam={handleAdminDeleteTeam}
            onCreateTeamMember={handleAdminCreateTeamMember}
            onUpdateTeamMember={handleAdminUpdateTeamMember}
            onDeleteTeamMember={handleAdminDeleteTeamMember}
            onRefreshAdmin={() => {
              if (currentUser?.role === 'admin') {
                void refreshRoleData(currentUser);
                void refreshPublicCatalog();
              }
            }}
            onExportData={handleAdminExportData}
            onResetCatalog={handleAdminResetCatalog}
            onToast={showToast}
            onLogout={() => {
              void handleLogout();
            }}
            onBackToStorefront={handleNavigateHome}
          />
        ) : (
          <div className="mx-auto max-w-lg px-4 py-20 text-center text-sm text-[#525C55]">
            Chargement du Desk Équipe AGRI-D MARKET...
          </div>
        )}
      </div>

      <Footer
        settings={settings}
        onNavigateHome={handleNavigateHome}
        onOpenPortal={handleOpenPortal}
        onOpenOrders={() => {
          if (currentUser?.role === 'buyer') {
            setActiveView('account');
          } else {
            setCartInitialTab('orders');
            setCartOpen(true);
          }
        }}
      />

      <ProductModal
        settings={settings}
        product={selectedProduct}
        supplier={selectedProductSupplier}
        isAdmin={canEditProducts}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onEditProduct={handleQuickEditProduct}
        onFilterBySupplier={(supplierId) => {
          setActiveSupplierFilter(supplierId);
          handleNavigateSection('catalogue');
        }}
      />

      {canEditProducts ? (
        <SellerProductModal
          isOpen={quickEditOpen}
          editingProduct={quickEditProduct}
          suppliers={adminData?.suppliers.length ? adminData.suppliers : suppliers}
          canEditFloorPrice={canSeeCosts}
          onClose={() => {
            setQuickEditOpen(false);
            setQuickEditProduct(null);
          }}
          onSave={handleAdminSaveProduct}
        />
      ) : null}

      <CartDrawer
        isOpen={cartOpen}
        initialTab={cartInitialTab}
        currentUser={currentUser}
        settings={settings}
        cart={cart}
        products={publicProducts}
        suppliers={suppliers}
        orders={visibleOrdersForCart}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onPlaceOrder={handlePlaceOrder}
        onOpenBuyerAuth={() => handleOpenPortal('buyer')}
      />

      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-md bg-[#141916] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      ) : null}
    </div>
  );
}
