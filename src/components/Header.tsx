import { useState } from 'react';
import { Menu, ShoppingBag, User, X } from 'lucide-react';
import type { AuthUser } from '../types/marketplace';

export type AppView = 'storefront' | 'account';

interface HeaderProps {
  brandName?: string;
  activeView: AppView;
  cartCount: number;
  currentUser: AuthUser | null;
  onNavigateHome: () => void;
  onNavigateSection: (sectionId: string) => void;
  onOpenAccount: () => void;
  onOpenAdminProducts?: () => void;
  onOpenCart: () => void;
}

export function Header({
  brandName = 'AGRI-D MARKET',
  activeView,
  cartCount,
  currentUser,
  onNavigateHome,
  onNavigateSection,
  onOpenAccount,
  onOpenAdminProducts,
  onOpenCart,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = currentUser?.role === 'admin';
  const accountLabel = !currentUser
    ? 'Mon compte'
    : isAdmin
    ? 'Espace équipe'
    : currentUser.role === 'seller'
    ? 'Espace vendeur'
    : 'Mon compte';

  const handleMobileAction = (action: () => void) => {
    setMobileMenuOpen(false);
    action();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E5E2] bg-[#F8F9F8]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-[15px] font-semibold tracking-tight text-[#141916] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A3A] focus-visible:ring-offset-2 rounded-sm cursor-pointer sm:text-xl"
        >
          {brandName}
        </button>

        {/* Zone 2: Concise single-line text nav links */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525C55]"
        >
          <button
            type="button"
            onClick={() => onNavigateSection('catalogue')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors duration-150 cursor-pointer hover:text-[#141916] ${
              activeView === 'storefront'
                ? 'border-b border-transparent hover:border-[#141916]'
                : ''
            }`}
          >
            Marché
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('zones')}
            className="whitespace-nowrap shrink-0 pb-0.5 border-b border-transparent hover:border-[#141916] hover:text-[#141916] transition-colors duration-150 cursor-pointer"
          >
            Origines
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('fonctionnement')}
            className="whitespace-nowrap shrink-0 pb-0.5 border-b border-transparent hover:border-[#141916] hover:text-[#141916] transition-colors duration-150 cursor-pointer"
          >
            Comment acheter
          </button>
          {isAdmin && onOpenAdminProducts ? (
            <button
              type="button"
              onClick={onOpenAdminProducts}
              className="whitespace-nowrap shrink-0 pb-0.5 border-b border-transparent text-[#1F4A3A] hover:border-[#1F4A3A] transition-colors duration-150 cursor-pointer"
            >
              Produits
            </button>
          ) : null}
        </nav>

        {/* Zone 3: Visible Account button (mobile + desktop) + Primary Cart button + mobile menu toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={accountLabel}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-md border px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A3A] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'account' || currentUser
                ? 'border-[#1F4A3A] bg-[#EBF1EE] text-[#1F4A3A] hover:bg-[#DCE7E1]'
                : 'border-[#C8D8D0] bg-white text-[#1F4A3A] hover:border-[#1F4A3A] hover:bg-[#EBF1EE]'
            }`}
          >
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">
              {!currentUser ? 'Compte' : isAdmin ? 'Équipe' : currentUser.role === 'seller' ? 'Vendeur' : 'Compte'}
            </span>
            <span className="hidden sm:inline">{accountLabel}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex min-h-[42px] items-center gap-1.5 sm:gap-2 rounded-md bg-[#1F4A3A] px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors duration-150 hover:bg-[#16362A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A3A] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={`Ouvrir le panier (${cartCount} article${cartCount > 1 ? 's' : ''})`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Panier</span>
            <span className="tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex md:hidden min-h-[42px] min-w-[42px] items-center justify-center rounded-md border border-[#E2E5E2] bg-white text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="border-t border-[#E2E5E2] bg-white md:hidden">
          <nav
            aria-label="Navigation mobile"
            className="mx-auto flex max-w-[1200px] flex-col px-4 py-3 text-sm font-medium text-[#141916]"
          >
            <button
              type="button"
              onClick={() => handleMobileAction(() => onNavigateSection('catalogue'))}
              className="flex min-h-[44px] items-center border-b border-[#EFF2F0] text-left cursor-pointer"
            >
              Marché
            </button>
            <button
              type="button"
              onClick={() => handleMobileAction(() => onNavigateSection('zones'))}
              className="flex min-h-[44px] items-center border-b border-[#EFF2F0] text-left cursor-pointer"
            >
              Zones d’origine
            </button>
            <button
              type="button"
              onClick={() => handleMobileAction(() => onNavigateSection('fonctionnement'))}
              className="flex min-h-[44px] items-center border-b border-[#EFF2F0] text-left cursor-pointer"
            >
              Comment acheter
            </button>
            {isAdmin && onOpenAdminProducts ? (
              <button
                type="button"
                onClick={() => handleMobileAction(onOpenAdminProducts)}
                className="flex min-h-[44px] items-center border-b border-[#EFF2F0] text-left text-[#1F4A3A] cursor-pointer"
              >
                Gérer les produits
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => handleMobileAction(onOpenAccount)}
              className="flex min-h-[44px] items-center text-left text-[#1F4A3A] cursor-pointer"
            >
              {accountLabel}
            </button>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
