import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, MapPin, Plus, Truck } from 'lucide-react';
import type { Order, OrderStatus } from '../types/marketplace';
import { formatDateFr } from '../utils/format';

interface AdminOrderTrackingFormProps {
  order: Order;
  onUpdateTracking: (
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
}

const QUICK_STAGES: {
  label: string;
  eventLabel: string;
  status: OrderStatus;
  locationHint: string;
}[] = [
  {
    label: 'Préparation',
    eventLabel: 'Commande validée et en cours de préparation',
    status: 'confirmee',
    locationHint: 'Entrepôt de collecte',
  },
  {
    label: 'Départ / En route',
    eventLabel: 'Départ vers le lieu de livraison',
    status: 'en_livraison',
    locationHint: 'En transit',
  },
  {
    label: 'Arrivée proche',
    eventLabel: 'Livreur proche de la destination',
    status: 'en_livraison',
    locationHint: 'Arrivée imminente',
  },
  {
    label: 'Livrée',
    eventLabel: 'Produits livrés à destination',
    status: 'livree',
    locationHint: 'Destination atteinte',
  },
];

export function AdminOrderTrackingForm({
  order,
  onUpdateTracking,
}: AdminOrderTrackingFormProps) {
  const [currentLocation, setCurrentLocation] = useState(
    order.tracking?.currentLocation ?? ''
  );
  const [estimatedDelivery, setEstimatedDelivery] = useState(
    order.tracking?.estimatedDelivery ?? ''
  );
  const [carrierName, setCarrierName] = useState(order.tracking?.carrierName ?? '');
  const [carrierPhone, setCarrierPhone] = useState(order.tracking?.carrierPhone ?? '');
  const [eventLabel, setEventLabel] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventNote, setEventNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCurrentLocation(order.tracking?.currentLocation ?? '');
    setEstimatedDelivery(order.tracking?.estimatedDelivery ?? '');
    setCarrierName(order.tracking?.carrierName ?? '');
    setCarrierPhone(order.tracking?.carrierPhone ?? '');
  }, [
    order.id,
    order.tracking?.currentLocation,
    order.tracking?.estimatedDelivery,
    order.tracking?.carrierName,
    order.tracking?.carrierPhone,
  ]);

  const events = order.tracking?.events
    ? [...order.tracking.events].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    : [];

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateTracking(order.id, {
        currentLocation: currentLocation.trim(),
        estimatedDelivery: estimatedDelivery.trim(),
        carrierName: carrierName.trim(),
        carrierPhone: carrierPhone.trim(),
        eventLabel: eventLabel.trim() || undefined,
        eventLocation: eventLocation.trim() || undefined,
        eventNote: eventNote.trim() || undefined,
      });
      setEventLabel('');
      setEventLocation('');
      setEventNote('');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStage = async (stage: (typeof QUICK_STAGES)[number]) => {
    setSaving(true);
    try {
      const nextLoc = currentLocation.trim() || stage.locationHint;
      await onUpdateTracking(order.id, {
        status: stage.status,
        currentLocation: nextLoc,
        estimatedDelivery: estimatedDelivery.trim(),
        carrierName: carrierName.trim(),
        carrierPhone: carrierPhone.trim(),
        eventLabel: stage.eventLabel,
        eventLocation: nextLoc,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 rounded-md border border-[#C8D8D0] bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFF2F0] pb-2.5">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#141916]">
            <Truck className="h-4 w-4 text-[#1F4A3A]" aria-hidden="true" />
            <span>Suivi de livraison (visible par l’acheteur)</span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#6E7871]">
            Ces informations apparaissent en direct dans l’espace acheteur. N’y indiquez jamais le nom ou le contact d’un fournisseur.
          </p>
        </div>
        {order.tracking?.buyerConfirmedAt ? (
          <span className="inline-flex items-center gap-1 rounded border border-[#C8D8D0] bg-[#EBF1EE] px-2 py-0.5 text-[11px] font-medium text-[#1F4A3A]">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            <span>Reçue par l’acheteur le {formatDateFr(order.tracking.buyerConfirmedAt)}</span>
          </span>
        ) : null}
      </div>

      {/* One-click logistics stage updates */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium text-[#525C55]">Étape rapide :</span>
        {QUICK_STAGES.map((stage) => (
          <button
            key={stage.label}
            type="button"
            disabled={saving}
            onClick={() => {
              void handleQuickStage(stage);
            }}
            className="min-h-[30px] rounded border border-[#E2E5E2] bg-[#F8F9F8] px-2.5 py-1 text-[11px] font-medium text-[#141916] hover:border-[#1F4A3A] hover:bg-[#EBF1EE] disabled:opacity-50 cursor-pointer"
          >
            {stage.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-medium text-[#525C55]">
              Position actuelle
            </label>
            <input
              type="text"
              maxLength={160}
              value={currentLocation}
              onChange={(e) => setCurrentLocation(e.target.value)}
              placeholder="Ex. En transit vers Cocody"
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2.5 py-1 text-xs focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#525C55]">
              Livraison estimée
            </label>
            <input
              type="text"
              maxLength={120}
              value={estimatedDelivery}
              onChange={(e) => setEstimatedDelivery(e.target.value)}
              placeholder="Ex. Aujourd’hui, 15 h – 17 h"
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2.5 py-1 text-xs focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#525C55]">
              Livreur / véhicule
            </label>
            <input
              type="text"
              maxLength={100}
              value={carrierName}
              onChange={(e) => setCarrierName(e.target.value)}
              placeholder="Ex. Livreur Koné · Camionnette"
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2.5 py-1 text-xs focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#525C55]">
              Téléphone livreur (opt.)
            </label>
            <input
              type="tel"
              maxLength={40}
              value={carrierPhone}
              onChange={(e) => setCarrierPhone(e.target.value)}
              placeholder="Ex. +225 07..."
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2.5 py-1 text-xs tabular-nums focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-2.5 rounded-md border border-[#EFF2F0] bg-[#F8F9F8] p-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-[#525C55]">
              Nouvelle étape (optionnel)
            </label>
            <input
              type="text"
              maxLength={140}
              value={eventLabel}
              onChange={(e) => setEventLabel(e.target.value)}
              placeholder="Ex. Chargement terminé"
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-medium text-[#525C55]">
              Lieu
            </label>
            <input
              type="text"
              maxLength={120}
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              placeholder="Ex. Bouaké / Péage"
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-medium text-[#525C55]">
              Message visible par l’acheteur
            </label>
            <input
              type="text"
              maxLength={300}
              value={eventNote}
              onChange={(e) => setEventNote(e.target.value)}
              placeholder="Ex. Colis vérifié, arrivée prévue avant 17 h."
              className="mt-1 min-h-[34px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs focus:border-[#1F4A3A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-12 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3.5 py-1 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Enregistrement...' : 'Mettre à jour le suivi'}</span>
            </button>
          </div>
        </div>
      </form>

      {events.length > 0 ? (
        <ul className="space-y-1.5 border-t border-[#EFF2F0] pt-2.5 text-[11px] text-[#525C55]">
          {events.map((ev) => (
            <li key={ev.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3 w-3 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
                <strong className="font-medium text-[#141916]">{ev.label}</strong>
                {ev.location ? <span>({ev.location})</span> : null}
                {ev.note ? <span className="text-[#6E7871]">— {ev.note}</span> : null}
              </span>
              <span className="tabular-nums text-[#6E7871]">
                {formatDateFr(ev.timestamp)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
