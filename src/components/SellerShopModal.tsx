import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ProductCategory, SupplierZone } from '../types/marketplace';
import { PRODUCT_CATEGORIES } from '../data/seedData';

interface SellerShopModalProps {
  isOpen: boolean;
  editingSupplier?: SupplierZone | null;
  onClose: () => void;
  onSaveSupplier: (data: Omit<SupplierZone, 'id'>, existingId?: string) => void;
}

export function SellerShopModal({
  isOpen,
  editingSupplier = null,
  onClose,
  onSaveSupplier,
}: SellerShopModalProps) {
  const [zoneLabel, setZoneLabel] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [specialty, setSpecialty] = useState<ProductCategory>('Céréales');
  const [deliveryDelay, setDeliveryDelay] = useState('24 h – 48 h');
  const [summary, setSummary] = useState('');
  const [internalName, setInternalName] = useState('');
  const [internalPhone, setInternalPhone] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (editingSupplier) {
        setZoneLabel(editingSupplier.zoneLabel);
        setCity(editingSupplier.city);
        setRegion(editingSupplier.region);
        setSpecialty(editingSupplier.specialty);
        setDeliveryDelay(editingSupplier.deliveryDelay);
        setSummary(editingSupplier.summary);
        setInternalName(editingSupplier.internalName);
        setInternalPhone(editingSupplier.internalPhone);
      } else {
        setZoneLabel('');
        setCity('');
        setRegion('');
        setSpecialty('Céréales');
        setDeliveryDelay('24 h – 48 h');
        setSummary('');
        setInternalName('');
        setInternalPhone('');
      }
    }
  }, [isOpen, editingSupplier]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!zoneLabel.trim() || !city.trim() || !internalName.trim()) return;
    onSaveSupplier(
      {
        zoneLabel: zoneLabel.trim(),
        city: city.trim(),
        region: region.trim() || 'Intérieur',
        specialty,
        deliveryDelay: deliveryDelay.trim() || '24 h – 48 h',
        summary:
          summary.trim() ||
          'Bassin vivrier vérifié fournissant des produits triés en sacs et cagettes.',
        internalName: internalName.trim(),
        internalPhone: internalPhone.trim(),
      },
      editingSupplier?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seller-zone-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
          <h2
            id="seller-zone-modal-title"
            className="font-display text-xl font-normal text-[#141916]"
          >
            {editingSupplier ? 'Modifier la zone fournisseur' : 'Ajouter une zone fournisseur'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Libellé public anonyme (affiché aux acheteurs) *
            </label>
            <input
              type="text"
              required
              value={zoneLabel}
              onChange={(e) => setZoneLabel(e.target.value)}
              placeholder="Ex. Zone Daloa · Vivriers frais"
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141916]">Ville *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Daloa"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">Région</label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Centre-Ouest"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">Spécialité</label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value as ProductCategory)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Délai estimé
              </label>
              <input
                type="text"
                value={deliveryDelay}
                onChange={(e) => setDeliveryDelay(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>
          </div>

          <div className="rounded-md border border-[#C8D8D0] bg-[#F8F9F8] p-4 space-y-3">
            <p className="text-xs font-medium text-[#1F4A3A]">
              Données confidentielles équipe (jamais visibles des acheteurs)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={internalName}
                onChange={(e) => setInternalName(e.target.value)}
                placeholder="Nom coopérative / fournisseur *"
                className="min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
              <input
                type="tel"
                value={internalPhone}
                onChange={(e) => setInternalPhone(e.target.value)}
                placeholder="WhatsApp fournisseur"
                className="min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141916]">
              Description publique de la zone
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Denrées disponibles, régularité des arrivages..."
              className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-[#E2E5E2] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A] cursor-pointer"
            >
              Enregistrer la zone
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
