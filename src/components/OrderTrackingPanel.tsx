import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Truck,
  XCircle,
} from 'lucide-react';
import type { Order, OrderStatus } from '../types/marketplace';
import { formatDateFr } from '../utils/format';
import { formatPhoneDisplay, sanitizeWhatsappNumber } from '../utils/whatsapp';

interface OrderTrackingPanelProps {
  order: Order;
  compact?: boolean;
  onConfirmReceipt?: (orderId: string) => Promise<void>;
}

const TRACKING_STEPS: { id: Exclude<OrderStatus, 'annulee'>; label: string }[] = [
  { id: 'nouvelle', label: 'Demande reçue' },
  { id: 'negociation_whatsapp', label: 'Négociation' },
  { id: 'confirmee', label: 'Confirmée' },
  { id: 'en_livraison', label: 'En livraison' },
  { id: 'livree', label: 'Livrée' },
];

function getStepIndex(status: OrderStatus): number {
  if (status === 'annulee') return -1;
  return TRACKING_STEPS.findIndex((s) => s.id === status);
}

export function OrderTrackingPanel({
  order,
  compact = false,
  onConfirmReceipt,
}: OrderTrackingPanelProps) {
  const [confirmingPrompt, setConfirmingPrompt] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const stepIndex = getStepIndex(order.status);
  const tracking = order.tracking;
  const events = tracking?.events
    ? [...tracking.events].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    : [];

  if (order.status === 'annulee') {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <XCircle className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span>Cette demande a été annulée. Aucune livraison n’est en cours.</span>
      </div>
    );
  }

  const carrierDigits = tracking?.carrierPhone
    ? sanitizeWhatsappNumber(tracking.carrierPhone)
    : '';
  const progressPct =
    stepIndex <= 0 ? 8 : Math.round((stepIndex / (TRACKING_STEPS.length - 1)) * 100);

  if (compact) {
    return (
      <div className="mt-3 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3 text-xs">
        <div className="flex items-center justify-between gap-2 text-[#141916]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Truck className="h-3.5 w-3.5 text-[#1F4A3A]" aria-hidden="true" />
            <span>{TRACKING_STEPS[Math.max(0, stepIndex)]?.label}</span>
          </span>
          <span className="text-[11px] text-[#6E7871]">
            {order.customer.city}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E5E2]">
          <div
            className="h-full bg-[#1F4A3A] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {(tracking?.currentLocation || tracking?.estimatedDelivery) ? (
          <div className="mt-2 space-y-0.5 text-[11px] text-[#525C55]">
            {tracking.currentLocation ? (
              <p className="flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
                <span className="truncate">{tracking.currentLocation}</span>
              </p>
            ) : null}
            {tracking.estimatedDelivery ? (
              <p className="flex items-center gap-1">
                <Clock className="h-3 w-3 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
                <span className="truncate">Livraison estimée : {tracking.estimatedDelivery}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#141916]">
            <Truck className="h-4 w-4 text-[#1F4A3A]" aria-hidden="true" />
            <span>Suivi jusqu’à destination</span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#6E7871]">
            Destination : {order.customer.address}, {order.customer.city}
          </p>
        </div>
        {tracking?.estimatedDelivery ? (
          <span className="inline-flex items-center gap-1 rounded border border-[#C8D8D0] bg-[#EBF1EE] px-2.5 py-1 text-[11px] font-medium text-[#1F4A3A]">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Arrivée estimée : {tracking.estimatedDelivery}</span>
          </span>
        ) : null}
      </div>

      {/* 5-step progress rail */}
      <div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E5E2]">
          <div
            className="h-full bg-[#1F4A3A] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <ol className="mt-2.5 grid grid-cols-5 gap-1">
          {TRACKING_STEPS.map((step, idx) => {
            const done = idx < stepIndex || order.status === 'livree';
            const current = idx === stepIndex && order.status !== 'livree';
            return (
              <li key={step.id} className="text-center">
                <span
                  className={`mx-auto flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold ${
                    done
                      ? 'border-[#1F4A3A] bg-[#1F4A3A] text-white'
                      : current
                      ? 'border-[#1F4A3A] bg-white text-[#1F4A3A] ring-2 ring-[#1F4A3A]/20'
                      : 'border-[#CBD2CD] bg-white text-[#86908A]'
                  }`}
                >
                  {done ? '✓' : idx + 1}
                </span>
                <span
                  className={`mt-1 block text-[10px] leading-tight sm:text-[11px] ${
                    done || current ? 'font-medium text-[#141916]' : 'text-[#6E7871]'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Live logistics details */}
      {(tracking?.currentLocation || tracking?.carrierName || carrierDigits) ? (
        <div className="grid gap-2.5 rounded-md border border-[#E2E5E2] bg-white p-3 text-xs sm:grid-cols-2">
          {tracking?.currentLocation ? (
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
              <div>
                <p className="text-[11px] text-[#6E7871]">Position actuelle</p>
                <p className="font-medium text-[#141916]">{tracking.currentLocation}</p>
              </div>
            </div>
          ) : null}
          {(tracking?.carrierName || carrierDigits) ? (
            <div className="flex items-start gap-2">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
              <div>
                <p className="text-[11px] text-[#6E7871]">Livreur / Transport</p>
                <p className="font-medium text-[#141916]">
                  {tracking?.carrierName || 'Équipe livraison AGRI-D'}
                </p>
                {carrierDigits ? (
                  <a
                    href={`tel:+${carrierDigits}`}
                    className="mt-0.5 inline-block tabular-nums text-[11px] font-medium text-[#1F4A3A] hover:underline"
                  >
                    {formatPhoneDisplay(tracking?.carrierPhone || carrierDigits)}
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Timeline events */}
      {events.length > 0 ? (
        <div className="space-y-2 border-t border-[#E2E5E2] pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6E7871]">
            Journal d’acheminement
          </p>
          <ol className="space-y-2.5 border-l-2 border-[#C8D8D0] pl-3.5">
            {events.map((ev, i) => (
              <li key={ev.id} className="relative text-xs">
                <span
                  className={`absolute -left-[20px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white ${
                    i === 0 ? 'bg-[#1F4A3A]' : 'bg-[#8EA89B]'
                  }`}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-[#141916]">
                    {ev.label}
                    {ev.location ? (
                      <span className="font-normal text-[#525C55]"> — {ev.location}</span>
                    ) : null}
                  </p>
                  <span className="text-[11px] tabular-nums text-[#6E7871]">
                    {formatDateFr(ev.timestamp)}
                  </span>
                </div>
                {ev.note ? (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#525C55]">
                    {ev.note}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="text-[11px] text-[#6E7871]">
          Les étapes détaillées d’acheminement (chargement, départ, arrivée proche) s’afficheront ici automatiquement dès validation de votre commande.
        </p>
      )}

      {/* Buyer confirmation of receipt */}
      {order.status === 'en_livraison' && onConfirmReceipt ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E5E2] pt-3">
          <p className="text-[11px] text-[#525C55]">
            Avez-vous déjà reçu vos produits à destination ?
          </p>
          {confirmingPrompt ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setSubmitting(true);
                  void onConfirmReceipt(order.id).finally(() => {
                    setSubmitting(false);
                    setConfirmingPrompt(false);
                  });
                }}
                className="min-h-[34px] rounded-md bg-[#1F4A3A] px-3 py-1 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Confirmation...' : 'Oui, bien reçus'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmingPrompt(false)}
                className="min-h-[34px] rounded-md border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs text-[#525C55] cursor-pointer"
              >
                Non
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingPrompt(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-3 py-1 text-xs font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Confirmer la réception</span>
            </button>
          )}
        </div>
      ) : tracking?.buyerConfirmedAt ? (
        <div className="flex items-center gap-1.5 border-t border-[#E2E5E2] pt-3 text-[11px] font-medium text-[#1F4A3A]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Réception confirmée par vos soins le {formatDateFr(tracking.buyerConfirmedAt)}.</span>
        </div>
      ) : null}
    </div>
  );
}
