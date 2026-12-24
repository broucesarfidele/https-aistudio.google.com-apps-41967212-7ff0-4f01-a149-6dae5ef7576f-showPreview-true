import { useEffect, useMemo, useRef, useState } from 'react';
import { Header, type AppView } from './components/Header';
import { StorefrontView } from './components/StorefrontView';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { SellerDashboard } from './components/SellerDashboard';
import { Footer } from './components/Footer';
import { INITIAL_MARKETPLACE_STATE } from './data/seedData';
import type {
  ApprovalStatus,
  CustomerDetails,
  MarketplaceSettings,
  MarketplaceState,
  Order,
  OrderStatus,
  Product,
  SupplierZone,
} from './types/marketplace';
import {
  createId,
  createOrderReference,
  loadMarketplaceState,
  saveMarketplaceState,
} from './utils/format';
import {
  getDeliveryFeeForZone,
  getUnitPriceForQuantity,
} from './utils/whatsapp';

export default function App() {
  const [state, setState] = useState<MarketplaceState>(() => loadMarketplaceState());
  const [activeView, setActiveView] = useState<AppView>('storefront');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialTab, setCartInitialTab] = useState<'cart' | 'orders'>('cart');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveMarketplaceState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  const cartCount = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.quantity, 0),
    [state.cart]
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

  const handleOpenSeller = () => {
    setActiveView('seller');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, variant: string, quantity: number) => {
    if (product.stock <= 0) {
      showToast('Ce produit est actuellement en rupture.');
      return;
    }

    setState((prev) => {
      const existingIndex = prev.cart.findIndex(
        (item) => item.productId === product.id && item.variant === variant
      );
      const nextCart = [...prev.cart];
      if (existingIndex >= 0) {
        const nextQty = Math.min(
          product.stock,
          nextCart[existingIndex].quantity + quantity
        );
        nextCart[existingIndex] = { ...nextCart[existingIndex], quantity: nextQty };
      } else {
        nextCart.push({
          productId: product.id,
          variant,
          quantity: Math.min(product.stock, quantity),
        });
      }
      return { ...prev, cart: nextCart };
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
    setState((prev) => {
      const product = prev.products.find((p) => p.id === productId);
      const maxStock = product ? product.stock : 99;
      const nextCart = prev.cart
        .map((item) => {
          if (item.productId !== productId || item.variant !== variant) return item;
          const nextQty = Math.min(maxStock, item.quantity + delta);
          return nextQty <= 0 ? null : { ...item, quantity: nextQty };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
      return { ...prev, cart: nextCart };
    });
  };

  const handleRemoveCartItem = (productId: string, variant: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter(
        (item) => !(item.productId === productId && item.variant === variant)
      ),
    }));
  };

  const handlePlaceOrder = (customer: CustomerDetails): Order | null => {
    const orderItems = state.cart
      .map((item) => {
        const product = state.products.find((p) => p.id === item.productId);
        if (!product) return null;
        const unitPrice = getUnitPriceForQuantity(product, item.quantity);
        return {
          productId: product.id,
          supplierId: product.supplierId,
          title: product.title,
          variant: item.variant,
          unitLabel: product.unitLabel,
          unitPrice,
          floorPrice: product.floorPrice,
          weightKg: product.weightKg,
          quantity: Math.min(item.quantity, Math.max(product.stock, 1)),
          imageUrl: product.imageUrl,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    if (orderItems.length === 0) return null;

    const subtotal = orderItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const weightKgTotal = orderItems.reduce(
      (sum, item) => sum + item.weightKg * item.quantity,
      0
    );
    const shippingEstimate = getDeliveryFeeForZone(
      customer.deliveryZone,
      subtotal,
      state.settings.freeShippingThreshold
    );

    const newOrder: Order = {
      id: createId('ord'),
      reference: createOrderReference(state.orders.length),
      createdAt: new Date().toISOString(),
      status: 'nouvelle',
      customer,
      items: orderItems,
      weightKgTotal,
      subtotal,
      shippingEstimate,
      estimatedTotal: subtotal + shippingEstimate,
    };

    setState((prev) => {
      const nextProducts = prev.products.map((product) => {
        const purchased = orderItems
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (purchased === 0) return product;
        return { ...product, stock: Math.max(0, product.stock - purchased) };
      });
      return {
        ...prev,
        products: nextProducts,
        orders: [newOrder, ...prev.orders],
        cart: [],
      };
    });

    showToast(`Demande #${newOrder.reference} prête pour WhatsApp.`);
    return newOrder;
  };

  const handleUpdateSettings = (settings: MarketplaceSettings) => {
    setState((prev) => ({ ...prev, settings }));
    showToast('Paramètres et couverture enregistrés.');
  };

  const handleSaveProduct = (
    data: Omit<Product, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    setState((prev) => {
      if (existingId) {
        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === existingId ? { ...p, ...data } : p
          ),
        };
      }
      const created: Product = {
        ...data,
        id: createId('prod'),
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        products: [created, ...prev.products],
      };
    });
    showToast(
      existingId
        ? 'Produit mis à jour.'
        : data.approvalStatus === 'en_attente'
        ? 'Lot soumis pour validation équipe.'
        : 'Produit publié sur le marché.'
    );
  };

  const handleDeleteProduct = (productId: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
      cart: prev.cart.filter((item) => item.productId !== productId),
    }));
    showToast('Produit supprimé.');
  };

  const handleSetApprovalStatus = (productId: string, approvalStatus: ApprovalStatus) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId ? { ...p, approvalStatus } : p
      ),
    }));
    showToast(
      approvalStatus === 'approuve'
        ? 'Lot validé et mis en ligne.'
        : approvalStatus === 'pause'
        ? 'Produit mis en pause.'
        : 'Produit placé en attente.'
    );
  };

  const handleAdjustProductStock = (productId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId ? { ...p, stock: Math.max(0, p.stock + delta) } : p
      ),
    }));
  };

  const handleUpdateOrder = (
    orderId: string,
    patch: { status?: OrderStatus; negotiatedTotal?: number; teamNote?: string }
  ) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((order) =>
        order.id === orderId ? { ...order, ...patch } : order
      ),
    }));
    if (patch.status) {
      showToast('Statut de négociation mis à jour.');
    }
  };

  const handleCreateSupplier = (data: Omit<SupplierZone, 'id'>) => {
    const newSupplier: SupplierZone = {
      ...data,
      id: createId('sup'),
    };
    setState((prev) => ({
      ...prev,
      suppliers: [...prev.suppliers, newSupplier],
    }));
    showToast(`Zone « ${newSupplier.zoneLabel} » ajoutée.`);
  };

  const handleResetDemoData = () => {
    setState(INITIAL_MARKETPLACE_STATE);
    showToast('Données AGRI-D MARKET réinitialisées.');
  };

  const selectedProductSupplier = selectedProduct
    ? state.suppliers.find((s) => s.id === selectedProduct.supplierId)
    : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F9F8] text-[#141916]">
      <Header
        activeView={activeView}
        cartCount={cartCount}
        onNavigateHome={handleNavigateHome}
        onNavigateSection={handleNavigateSection}
        onOpenSeller={handleOpenSeller}
        onOpenCart={() => {
          setCartInitialTab('cart');
          setCartOpen(true);
        }}
      />

      <div className="flex-1">
        {activeView === 'storefront' ? (
          <StorefrontView
            settings={state.settings}
            suppliers={state.suppliers}
            products={state.products}
            selectedSupplierFilter={state.activeSupplierFilter}
            onChangeSupplierFilter={(id) =>
              setState((prev) => ({ ...prev, activeSupplierFilter: id }))
            }
            onSelectProduct={setSelectedProduct}
            onQuickAdd={handleQuickAdd}
            onOpenSeller={handleOpenSeller}
          />
        ) : (
          <SellerDashboard
            settings={state.settings}
            suppliers={state.suppliers}
            products={state.products}
            orders={state.orders}
            onUpdateSettings={handleUpdateSettings}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onSetApprovalStatus={handleSetApprovalStatus}
            onAdjustProductStock={handleAdjustProductStock}
            onUpdateOrder={handleUpdateOrder}
            onCreateSupplier={handleCreateSupplier}
            onBackToStorefront={handleNavigateHome}
          />
        )}
      </div>

      <Footer
        settings={state.settings}
        onNavigateHome={handleNavigateHome}
        onOpenSeller={handleOpenSeller}
        onOpenOrders={() => {
          setCartInitialTab('orders');
          setCartOpen(true);
        }}
        onResetDemoData={handleResetDemoData}
      />

      <ProductModal
        settings={state.settings}
        product={selectedProduct}
        supplier={selectedProductSupplier}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onFilterBySupplier={(supplierId) => {
          setState((prev) => ({ ...prev, activeSupplierFilter: supplierId }));
          handleNavigateSection('catalogue');
        }}
      />

      <CartDrawer
        isOpen={cartOpen}
        initialTab={cartInitialTab}
        settings={state.settings}
        cart={state.cart}
        products={state.products}
        suppliers={state.suppliers}
        orders={state.orders}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onPlaceOrder={handlePlaceOrder}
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
