import { Mail, MessageCircle } from 'lucide-react';
import type { MarketplaceSettings } from '../types/marketplace';
import {
  buildGeneralInquiryUrl,
  formatPhoneDisplay,
} from '../utils/whatsapp';

interface FooterProps {
  settings: MarketplaceSettings;
  onNavigateHome: () => void;
  onOpenSeller: () => void;
  onOpenOrders: () => void;
  onResetDemoData: () => void;
}

export function Footer({
  settings,
  onNavigateHome,
  onOpenSeller,
  onOpenOrders,
  onResetDemoData,
}: FooterProps) {
  return (
    <footer className="border-t border-[#E2E5E2] bg-white">
      <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="font-display text-lg font-semibold text-[#141916] cursor-pointer"
            >
              AGRI-D MARKET
            </button>
            <p className="max-w-[44ch] text-xs leading-relaxed text-[#6E7871]">
              Produits vivriers de première nécessité · Négociation exclusive par notre équipe sur WhatsApp.
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#525C55]">
              <a
                href={buildGeneralInquiryUrl(settings.centralWhatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#1F4A3A] hover:underline whitespace-nowrap tabular-nums"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formatPhoneDisplay(settings.centralWhatsappNumber)}</span>
              </a>
              {settings.secondaryWhatsappNumber ? (
                <a
                  href={buildGeneralInquiryUrl(settings.secondaryWhatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#1F4A3A] hover:underline whitespace-nowrap tabular-nums"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{formatPhoneDisplay(settings.secondaryWhatsappNumber)}</span>
                </a>
              ) : null}
              {settings.contactEmail ? (
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="inline-flex items-center gap-1.5 text-[#525C55] hover:text-[#141916] hover:underline whitespace-nowrap"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{settings.contactEmail}</span>
                </a>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#525C55]">
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-[#141916] whitespace-nowrap cursor-pointer"
            >
              Marché
            </button>
            <button
              type="button"
              onClick={onOpenOrders}
              className="hover:text-[#141916] whitespace-nowrap cursor-pointer"
            >
              Suivi demandes
            </button>
            <button
              type="button"
              onClick={onOpenSeller}
              className="hover:text-[#141916] whitespace-nowrap cursor-pointer"
            >
              Espace pro
            </button>
            <button
              type="button"
              onClick={onResetDemoData}
              className="text-[#6E7871] hover:text-[#141916] whitespace-nowrap cursor-pointer"
            >
              Réinitialiser
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
