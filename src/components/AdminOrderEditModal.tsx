import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type {
  BuyerType,
  DeliveryZone,
  Order,
  OrderItem,
  OrderStatus,
  SupplierZone,
} from '../types/marketplace';
import { formatFcfa } from '../utils/format';

interface AdminOrderEditModalProps {
  order: Order | null;
  suppliers: SupplierZone[];
  onClose: () => void;
  onSave: (
    orderId: string,
    payload: {
      reference: string;
      status: OrderStatus;
      customer: Order['customer'];
      items: OrderItem[];
      shippingEstimate: number;
      negotiatedTotal: number | null;
      teamNote: string;
    }
  ) => Promise<void>;
}

export function AdminOrderEditModal({
  order,
  suppliers,
  onClose,
  onSave,
}: AdminOrderEditModalProps) {
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState<OrderStatus>('nouvelle');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [buyerType, setBuyerType] = useState<BuyerType>('particulier');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('urbaine');
  const [customerNote, setCustomerNote] = useState('');
  const [items, setItems] = useState<OrderItem[]>([]);
  const [shippingEstimate, setShippingEstimate] = useState('0');
  const [negotiatedTotal, setNegotiatedTotal] = useState('');
  const [teamNote, setTeamNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order) return;
    setReference(order.reference);
    setStatus(order.status);
    setFullName(order.customer.fullName);
    setPhone(order.customer.phone);
    setBuyerType(order.customer.buyerType);
    setAddress(order.customer.address);
    setCity(order.customer.city);
    setDeliveryZone(order.customer.deliveryZone);
    setCustomerNote(order.customer.note ?? '');
    setItems(order.items.map((it) => ({ ...it })));
    setShippingEstimate(String(order.shippingEstimate));
    setNegotiatedTotal(
      order.negotiatedTotal !== undefined ? String(order.negotiatedTotal) : ''
    );
    setTeamNote(order.teamNote ?? '');
    setError('');
  }, [order]);

  if (!order) return null;

  const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const shipping = Math.max(0, Number(shippingEstimate) || 0);
  const estimatedTotal = subtotal + shipping;
  const floorCost = items.reduce((s, it) => s + it.floorPrice * it.quantity, 0);
  const finalAmount = negotiatedTotal.trim() !== '' ? Number(negotiatedTotal) || 0 : estimatedTotal;
  const margin = finalAmount - shipping - floorCost;

  const updateItem = (idx: number, patch: Partial<OrderItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const addEmptyItem = () => {
    setItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        supplierId: suppliers[0]?.id ?? 'sup-nord',
        title: 'Nouveau lot vivrier',
        variant: 'Standard',
        unitLabel: 'Sac',
        unitPrice: 10000,
        floorPrice: 8000,
        weightKg: 25,
        quantity: 1,
        imageUrl: '/src/assets/images/agrid_rice_sack_1798070521163.jpg',
      },
    ]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('Conservez au moins une ligne de produit dans la transaction.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave(order.id, {
        reference: reference.trim() || order.reference,
        status,
        customer: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          buyerType,
          address: address.trim(),
          city: city.trim(),
          deliveryZone,
          note: customerNote.trim() || undefined,
        },
        items,
        shippingEstimate: shipping,
        negotiatedTotal: negotiatedTotal.trim() === '' ? null : Math.max(0, Number(negotiatedTotal) || 0),
        teamNote: teamNote.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Modifier la transaction"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E5E2] pb-3">
          <h3 className="font-display text-xl text-[#141916]">
            Modifier la transaction #{order.reference}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#141916]">Référence</label>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-[#141916]">Statut</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="mt-1 min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm"
              >
                <option value="nouvelle">Nouvelle demande</option>
                <option value="negociation_whatsapp">Négociation WhatsApp</option>
                <option value="confirmee">Confirmée</option>
                <option value="en_livraison">En livraison</option>
                <option value="livree">Livrée</option>
                <option value="annulee">Annulée</option>
              </select>
            </div>
          </div>

          {/* Customer fields */}
          <div className="rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-4 space-y-3">
            <p className="font-semibold text-[#141916]">Coordonnées acheteur & livraison</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-medium text-[#525C55]">Nom complet *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs"
                />
              </div>
              <div>
                <label className="block font-medium text-[#525C55]">WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-[#525C55]">Profil</label>
                <select
                  value={buyerType}
                  onChange={(e) => setBuyerType(e.target.value as BuyerType)}
                  className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs"
                >
                  <option value="particulier">Particulier</option>
                  <option value="commercant">Commerçant</option>
                  <option value="restaurant">Restaurant</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#525C55]">Adresse *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs"
                />
              </div>
              <div>
                <label className="block font-medium text-[#525C55]">Ville *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs"
                />
              </div>
              <div>
                <label className="block font-medium text-[#525C55]">Zone livraison</label>
                <select
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value as DeliveryZone)}
                  className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs"
                >
                  <option value="urbaine">Urbaine</option>
                  <option value="peripherie">Périphérie</option>
                  <option value="regionale">Régionale</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#525C55]">Note acheteur</label>
              <input
                type="text"
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 text-xs"
              />
            </div>
          </div>

          {/* Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-[#141916]">Lignes de produits ({items.length})</p>
              <button
                type="button"
                onClick={addEmptyItem}
                className="inline-flex items-center gap-1 rounded border border-[#1F4A3A] px-2.5 py-1 text-[11px] font-medium text-[#1F4A3A] hover:bg-[#EBF1EE] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Ajouter une ligne</span>
              </button>
            </div>

            {items.map((item, idx) => (
              <div
                key={`${item.productId}-${idx}`}
                className="grid gap-2 rounded-md border border-[#E2E5E2] p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[10px] text-[#6E7871]">Produit</label>
                  <input
                    type="text"
                    required
                    value={item.title}
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                    className="mt-0.5 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2 py-1 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-[#6E7871]">Variante</label>
                  <input
                    type="text"
                    value={item.variant}
                    onChange={(e) => updateItem(idx, { variant: e.target.value })}
                    className="mt-0.5 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2 py-1 text-xs"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-[10px] text-[#6E7871]">Qté</label>
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(idx, { quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
                    }
                    className="mt-0.5 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2 py-1 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-[#6E7871]">Prix U.</label>
                  <input
                    type="number"
                    min="0"
                    value={item.unitPrice}
                    onChange={(e) =>
                      updateItem(idx, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2 py-1 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-[#6E7871]">Plancher</label>
                  <input
                    type="number"
                    min="0"
                    value={item.floorPrice}
                    onChange={(e) =>
                      updateItem(idx, { floorPrice: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 min-h-[34px] w-full rounded border border-[#E2E5E2] px-2 py-1 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                    aria-label="Retirer la ligne"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Financials & Internal note */}
          <div className="grid gap-3 rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-4 sm:grid-cols-3">
            <div>
              <label className="block font-medium text-[#141916]">Livraison (FCFA)</label>
              <input
                type="number"
                min="0"
                value={shippingEstimate}
                onChange={(e) => setShippingEstimate(e.target.value)}
                className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-[#141916]">Montant négocié (opt.)</label>
              <input
                type="number"
                min="0"
                placeholder={String(estimatedTotal)}
                value={negotiatedTotal}
                onChange={(e) => setNegotiatedTotal(e.target.value)}
                className="mt-1 min-h-[36px] w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1 font-mono text-xs"
              />
            </div>
            <div className="flex flex-col justify-end">
              <p className="text-[11px] text-[#6E7871]">
                Indicatif : <strong className="font-mono text-[#141916]">{formatFcfa(estimatedTotal)}</strong>
              </p>
              <p className={`text-[11px] font-semibold ${margin >= 0 ? 'text-[#1F4A3A]' : 'text-red-700'}`}>
                Marge : {formatFcfa(margin)}
              </p>
            </div>
            <div className="sm:col-span-3">
              <label className="block font-medium text-[#141916]">Note interne équipe</label>
              <textarea
                rows={2}
                value={teamNote}
                onChange={(e) => setTeamNote(e.target.value)}
                placeholder="Accord WhatsApp, transporteur, remarques..."
                className="mt-1 w-full rounded border border-[#E2E5E2] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          {error ? (
            <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[#E2E5E2] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-md border border-[#E2E5E2] bg-white px-4 py-1.5 text-xs font-medium text-[#141916] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] rounded-md bg-[#1F4A3A] px-5 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer les modifications'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
