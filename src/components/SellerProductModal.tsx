import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type {
  ApprovalStatus,
  PriceTier,
  Product,
  ProductCategory,
  SupplierZone,
} from '../types/marketplace';
import { AGRID_PHOTO_OPTIONS, PRODUCT_CATEGORIES } from '../data/seedData';
import { createId, formatPricePerKg, normalizePriceTiers } from '../utils/format';
import { ImagePickerField } from './ImagePickerField';

interface SellerProductModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  suppliers: SupplierZone[];
  canEditFloorPrice?: boolean;
  onClose: () => void;
  onSave: (data: Omit<Product, 'id' | 'createdAt'>, existingId?: string) => Promise<void> | void;
}

export function SellerProductModal({
  isOpen,
  editingProduct,
  suppliers,
  canEditFloorPrice = true,
  onClose,
  onSave,
}: SellerProductModalProps) {
  const [title, setTitle] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Céréales');
  const [unitLabel, setUnitLabel] = useState('Sac 25 kg');
  const [weightKg, setWeightKg] = useState('25');
  const [floorPrice, setFloorPrice] = useState('');
  const [priceTiers, setPriceTiers] = useState<PriceTier[]>([]);
  const [stock, setStock] = useState('20');
  const [description, setDescription] = useState('');
  const [originNote, setOriginNote] = useState('');
  const [conservation, setConservation] = useState('');
  const [variantsText, setVariantsText] = useState('');
  const [tag, setTag] = useState('');
  const [imageUrl, setImageUrl] = useState<string>(AGRID_PHOTO_OPTIONS[0].url);
  const [imageUploading, setImageUploading] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>('approuve');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setTitle(editingProduct.title);
      setSupplierId(editingProduct.supplierId);
      setCategory(editingProduct.category);
      setUnitLabel(editingProduct.unitLabel);
      setWeightKg(String(editingProduct.weightKg));
      setFloorPrice(String(editingProduct.floorPrice));
      setPriceTiers(normalizePriceTiers(editingProduct));
      setStock(String(editingProduct.stock));
      setDescription(editingProduct.description);
      setOriginNote(editingProduct.originNote);
      setConservation(editingProduct.conservation);
      setVariantsText(editingProduct.variants.join(', '));
      setTag(editingProduct.tag ?? '');
      setImageUrl(editingProduct.imageUrl);
      setApprovalStatus(editingProduct.approvalStatus);
    } else {
      setTitle('');
      setSupplierId(suppliers[0]?.id ?? '');
      setCategory('Céréales');
      setUnitLabel('Sac 25 kg');
      setWeightKg('25');
      setFloorPrice('');
      setPriceTiers([
        { id: createId('tier'), label: 'Détail', minQty: 1, price: 15000 },
        { id: createId('tier'), label: 'Demi-gros', minQty: 5, price: 13800 },
      ]);
      setStock('20');
      setDescription('');
      setOriginNote('');
      setConservation('Stockage au sec');
      setVariantsText('Standard');
      setTag('');
      setImageUrl(AGRID_PHOTO_OPTIONS[0].url);
      setApprovalStatus('approuve');
    }
    setError('');
  }, [isOpen, editingProduct, suppliers]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const previewWeightKg = Number(weightKg.replace(',', '.'));

  const handleAddTier = () => {
    const last = priceTiers[priceTiers.length - 1];
    const nextMinQty = last ? Math.max(2, last.minQty + 5) : 1;
    const nextPrice = last ? Math.max(100, Math.round(last.price * 0.92)) : 10000;
    setPriceTiers([
      ...priceTiers,
      {
        id: createId('tier'),
        label: priceTiers.length === 0 ? 'Détail' : 'Gros',
        minQty: nextMinQty,
        price: nextPrice,
      },
    ]);
  };

  const handleUpdateTier = (
    id: string,
    patch: Partial<Pick<PriceTier, 'label' | 'minQty' | 'price'>>
  ) => {
    setPriceTiers((prev) =>
      prev.map((tier) => (tier.id === id ? { ...tier, ...patch } : tier))
    );
  };

  const handleRemoveTier = (id: string) => {
    if (priceTiers.length <= 1) return;
    setPriceTiers((prev) => prev.filter((tier) => tier.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanedTiers = priceTiers
      .map((t) => ({
        ...t,
        label: t.label.trim() || `Dès ${t.minQty} u.`,
        minQty: Math.max(1, Math.round(Number(t.minQty) || 1)),
        price: Math.round(Number(t.price) || 0),
      }))
      .filter((t) => t.price > 0)
      .sort((a, b) => a.minQty - b.minQty);

    if (!title.trim() || !supplierId) {
      setError('Veuillez renseigner le nom du produit et sa zone d’approvisionnement.');
      return;
    }
    if (cleanedTiers.length === 0) {
      setError('Ajoutez au moins un palier de prix valide en FCFA.');
      return;
    }

    const trimmedImage = imageUrl.trim() || AGRID_PHOTO_OPTIONS[0].url;
    if (
      !trimmedImage.startsWith('data:image/') &&
      !trimmedImage.startsWith('media:') &&
      !trimmedImage.startsWith('/') &&
      !/^https?:\/\//i.test(trimmedImage)
    ) {
      setError('Veuillez choisir une image depuis votre appareil, la galerie ou un lien HTTPS.');
      return;
    }

    const parsedWeight = Number(weightKg.replace(',', '.')) || 1;
    const parsedStock = parseInt(stock, 10);
    if (Number.isNaN(parsedStock) || parsedStock < 0) {
      setError('Le stock doit être un entier positif ou nul.');
      return;
    }

    const baseTier = cleanedTiers[0];
    const bulkTier = cleanedTiers.length > 1 ? cleanedTiers[1] : baseTier;
    const parsedFloor = floorPrice
      ? Math.round(Number(floorPrice))
      : Math.round(baseTier.price * 0.78);

    const variants = variantsText
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await onSave(
        {
          supplierId,
          ownerUserId: editingProduct?.ownerUserId,
          title: title.trim(),
          category,
          unitLabel: unitLabel.trim() || 'Unité',
          weightKg: parsedWeight,
          price: baseTier.price,
          wholesalePrice: bulkTier.price,
          wholesaleMinQty: bulkTier.minQty,
          priceTiers: cleanedTiers,
          floorPrice: Math.max(0, parsedFloor),
          minOrderQty: baseTier.minQty,
          stock: parsedStock,
          imageUrl: trimmedImage,
          imageAlt: title.trim(),
          description:
            description.trim() ||
            'Produit vivrier frais sélectionné et vérifié par l’équipe AGRI-D MARKET.',
          originNote: originNote.trim() || 'Origine vérifiée AGRI-D MARKET',
          conservation: conservation.trim() || 'À conserver au sec et au frais',
          variants: variants.length > 0 ? variants : [unitLabel.trim() || 'Standard'],
          tag: tag.trim() || undefined,
          approvalStatus,
        },
        editingProduct?.id
      );
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Enregistrement impossible.';
      if (raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string };
          setError(parsed.error || 'Enregistrement impossible.');
        } catch {
          setError('Enregistrement impossible.');
        }
      } else {
        setError(raw);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seller-product-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E5E2] px-6 py-4">
          <h2
            id="seller-product-modal-title"
            className="font-display text-xl font-normal text-[#141916]"
          >
            {editingProduct ? 'Modifier le produit, les prix et l’image' : 'Ajouter un produit vivrier'}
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

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {error ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          ) : null}

          {/* Main Product Info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#141916]">
                Nom du produit *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Maïs sec jaune trié"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Zone fournisseur *
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.zoneLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141916]">Catégorie *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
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
                Conditionnement *
              </label>
              <input
                type="text"
                required
                value={unitLabel}
                onChange={(e) => setUnitLabel(e.target.value)}
                placeholder="Sac 25 kg, Régime, Panier 10 kg"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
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
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Stock disponible *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Statut de validation
              </label>
              <select
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value as ApprovalStatus)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
              >
                <option value="approuve">Approuvé (en ligne)</option>
                <option value="en_attente">En attente de validation</option>
                <option value="pause">En pause (masqué)</option>
              </select>
            </div>
          </div>

          {/* Dynamic Price Tiers Section */}
          <div className="rounded-lg border border-[#E2E5E2] bg-[#F8F9F8] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#141916]">
                  Grille de prix (ajouter, modifier ou supprimer)
                </h3>
                <p className="text-xs text-[#525C55]">
                  Définissez autant de paliers que nécessaire : Détail, Demi-gros, Gros, Cantine, Revendeur…
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddTier}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#1F4A3A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ajouter un prix</span>
              </button>
            </div>

            <div className="space-y-2">
              {priceTiers.map((tier, idx) => {
                const tierPricePerKg = formatPricePerKg(tier.price, previewWeightKg);
                return (
                <div
                  key={tier.id}
                  className="rounded-md border border-[#E2E5E2] bg-white p-2.5"
                >
                  <div className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-12 sm:col-span-5">
                      <label className="sr-only">Nom du palier {idx + 1}</label>
                      <input
                        type="text"
                        value={tier.label}
                        onChange={(e) =>
                          handleUpdateTier(tier.id, { label: e.target.value })
                        }
                        placeholder="Ex. Demi-gros"
                        className="min-h-[36px] w-full rounded border border-[#E2E5E2] px-2.5 py-1 text-xs text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-3 flex items-center gap-1.5">
                      <span className="text-[11px] text-[#6E7871] shrink-0">Dès</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={tier.minQty}
                        onChange={(e) =>
                          handleUpdateTier(tier.id, {
                            minQty: Math.max(1, parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="min-h-[36px] w-full rounded border border-[#E2E5E2] px-2 py-1 font-mono text-xs tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#6E7871] shrink-0">u.</span>
                    </div>
                    <div className="col-span-6 sm:col-span-3 flex items-center gap-1">
                      <input
                        type="number"
                        min="50"
                        step="50"
                        value={tier.price}
                        onChange={(e) =>
                          handleUpdateTier(tier.id, {
                            price: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="min-h-[36px] w-full rounded border border-[#E2E5E2] px-2 py-1 font-mono text-xs tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#6E7871] shrink-0">F</span>
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={priceTiers.length <= 1}
                        onClick={() => handleRemoveTier(tier.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-[#6E7871] hover:bg-red-50 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                        title="Supprimer ce prix"
                        aria-label={`Supprimer le palier ${tier.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {tierPricePerKg ? (
                    <p className="mt-1.5 text-right text-[11px] font-medium tabular-nums text-[#1F4A3A]">
                      Soit {tierPricePerKg}
                    </p>
                  ) : null}
                </div>
                );
              })}
            </div>

            {canEditFloorPrice ? (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2E5E2]">
                <label className="text-xs font-medium text-[#1F4A3A]">
                  Prix plancher fournisseur confidentiel (FCFA / u.) :
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={floorPrice}
                  onChange={(e) => setFloorPrice(e.target.value)}
                  placeholder="13200"
                  className="min-h-[36px] w-36 rounded-md border border-[#C8D8D0] bg-white px-2.5 py-1 font-mono text-xs tabular-nums text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
                />
                {formatPricePerKg(Number(floorPrice), previewWeightKg) ? (
                  <span className="text-xs font-medium tabular-nums text-[#1F4A3A]">
                    soit {formatPricePerKg(Number(floorPrice), previewWeightKg)}
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="pt-2 border-t border-[#E2E5E2] text-[11px] text-[#6E7871]">
                Le prix plancher fournisseur est confidentiel et géré uniquement par la direction.
              </p>
            )}
          </div>

          {/* Image Upload / Gallery / URL */}
          <div className="border-t border-[#E2E5E2] pt-4">
            <ImagePickerField
              label="Photo du produit"
              value={imageUrl}
              onChange={setImageUrl}
              maxWidth={900}
              previewAspectClass="aspect-[4/3]"
              onUploadingChange={setImageUploading}
            />
          </div>

          {/* Additional Details */}
          <div className="grid gap-4 sm:grid-cols-2 border-t border-[#E2E5E2] pt-4">
            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Variantes / formats (séparés par des virgules)
              </label>
              <input
                type="text"
                value={variantsText}
                onChange={(e) => setVariantsText(e.target.value)}
                placeholder="Sac 25 kg, Sac 50 kg"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Mention courte (optionnel)
              </label>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Ex. Arrivage frais"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">
                Origine affichée (anonyme)
              </label>
              <input
                type="text"
                value={originNote}
                onChange={(e) => setOriginNote(e.target.value)}
                placeholder="Zone Korhogo · Récolte récente"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141916]">Conservation</label>
              <input
                type="text"
                value={conservation}
                onChange={(e) => setConservation(e.target.value)}
                placeholder="12 mois au sec"
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#141916]">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Qualité, calibrage, conseils de stockage..."
                className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E5E2] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-sm font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || imageUploading}
              className="min-h-[40px] rounded-md bg-[#1F4A3A] px-5 py-2 text-sm font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
            >
              {imageUploading
                ? 'Optimisation photo...'
                : saving
                ? 'Enregistrement...'
                : editingProduct
                ? 'Enregistrer les modifications'
                : 'Publier le produit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
