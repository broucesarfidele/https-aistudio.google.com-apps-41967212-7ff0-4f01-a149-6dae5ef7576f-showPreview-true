import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  MarketplaceSettings,
  Product,
  ProductCategory,
  SupplierZone,
} from '../types/marketplace';
import { AGRID_PHOTO_OPTIONS, PRODUCT_CATEGORIES } from '../data/seedData';
import { formatFcfa, formatPricePerKg, formatWeight } from '../utils/format';
import { compressAndUploadImage } from '../utils/mediaStore';
import { buildSellerSubmissionUrl, formatPhoneDisplay } from '../utils/whatsapp';
import { ArtisanImage } from './ArtisanImage';
import { ImagePickerField } from './ImagePickerField';

import { EmailStatusBanner } from './EmailStatusBanner';

interface SellerSpaceViewProps {
  user: AuthUser;
  settings: MarketplaceSettings;
  suppliers: SupplierZone[];
  products: Product[];
  onUserUpdated: (user: AuthUser) => void;
  onToast: (message: string) => void;
  onCreateProduct: (data: Omit<Product, 'id' | 'createdAt'>) => Promise<Product>;
  onUpdateProduct: (id: string, data: Omit<Product, 'id' | 'createdAt'>) => Promise<Product>;
  onDeleteProduct: (id: string) => Promise<void>;
  onBackToStorefront: () => void;
  onLogout: () => void;
}

export function SellerSpaceView({
  user,
  settings,
  suppliers,
  products,
  onUserUpdated,
  onToast,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
  onBackToStorefront,
  onLogout,
}: SellerSpaceViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Céréales');
  const [supplierId, setSupplierId] = useState(user.zoneId || suppliers[0]?.id || '');
  const [unitLabel, setUnitLabel] = useState('Sac 50 kg');
  const [weightKg, setWeightKg] = useState('50');
  const [stock, setStock] = useState('20');
  const [floorPrice, setFloorPrice] = useState('');
  const [description, setDescription] = useState('');
  const [variantsText, setVariantsText] = useState('Standard');
  const [imageUrl, setImageUrl] = useState<string>(AGRID_PHOTO_OPTIONS[0].url);
  const [imageUploading, setImageUploading] = useState(false);
  const [quickPhotoProductId, setQuickPhotoProductId] = useState<string | null>(null);
  const [quickPhotoTarget, setQuickPhotoTarget] = useState<Product | null>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState<{
    productTitle: string;
    primaryUrl: string;
    secondaryUrl: string | null;
  } | null>(null);

  const parseReadableError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : 'Enregistrement impossible.';
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        return parsed.error || 'Enregistrement impossible. Vérifiez votre connexion et réessayez.';
      } catch {
        return 'Enregistrement impossible.';
      }
    }
    return raw;
  };

  const handleQuickPhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = quickPhotoTarget;
    setQuickPhotoTarget(null);
    if (!file || !target) return;

    setQuickPhotoProductId(target.id);
    try {
      const uploaded = await compressAndUploadImage(file, 900);
      await onUpdateProduct(target.id, {
        supplierId: target.supplierId,
        ownerUserId: target.ownerUserId,
        title: target.title,
        category: target.category,
        unitLabel: target.unitLabel,
        weightKg: target.weightKg,
        price: target.price,
        wholesalePrice: target.wholesalePrice,
        wholesaleMinQty: target.wholesaleMinQty,
        priceTiers: target.priceTiers,
        floorPrice: target.floorPrice,
        minOrderQty: target.minOrderQty,
        stock: target.stock,
        imageUrl: uploaded.ref,
        imageAlt: target.imageAlt || target.title,
        description: target.description,
        originNote: target.originNote,
        conservation: target.conservation,
        variants: target.variants,
        tag: target.tag,
        approvalStatus: 'en_attente',
      });
      onToast('Photo mise à jour ! Votre produit sera vérifié par l’équipe AGRI-D.');
    } catch (err) {
      onToast(parseReadableError(err));
    } finally {
      setQuickPhotoProductId(null);
    }
  };

  const openNewForm = () => {
    setEditing(null);
    setTitle('');
    setCategory('Céréales');
    setSupplierId(user.zoneId || suppliers[0]?.id || '');
    setUnitLabel('Sac 50 kg');
    setWeightKg('50');
    setStock('20');
    setFloorPrice('');
    setDescription('');
    setVariantsText('Standard');
    setImageUrl(AGRID_PHOTO_OPTIONS[0].url);
    setError('');
    setFormOpen(true);
  };

  const openEditForm = (product: Product) => {
    setEditing(product);
    setTitle(product.title);
    setCategory(product.category);
    setSupplierId(product.supplierId);
    setUnitLabel(product.unitLabel);
    setWeightKg(String(product.weightKg));
    setStock(String(product.stock));
    setFloorPrice(String(product.floorPrice));
    setDescription(product.description);
    setVariantsText(product.variants.join(', '));
    setImageUrl(product.imageUrl);
    setError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const floor = Number(floorPrice);
    const qty = Number(stock);
    const wt = Number(weightKg);
    if (!title.trim() || !Number.isFinite(floor) || floor <= 0) {
      setError('Veuillez renseigner le nom du produit et un prix plancher valide.');
      return;
    }

    if (imageUploading) {
      setError('Patientez quelques secondes pendant l’optimisation de votre photo.');
      return;
    }
    const cleanImg = imageUrl.trim() || AGRID_PHOTO_OPTIONS[0].url;
    const chosenZone =
      suppliers.find((s) => s.id === supplierId) ?? suppliers[0];
    const variants = variantsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Omit<Product, 'id' | 'createdAt'> = {
      supplierId: chosenZone?.id ?? 'sup-nord',
      title: title.trim(),
      category,
      unitLabel: unitLabel.trim() || 'Sac',
      weightKg: Number.isFinite(wt) && wt > 0 ? wt : 1,
      price: Math.round(floor * 1.22),
      wholesalePrice: Math.round(floor * 1.12),
      wholesaleMinQty: 5,
      priceTiers: [
        { id: 'tier-d', label: 'Détail', minQty: 1, price: Math.round(floor * 1.22) },
        { id: 'tier-g', label: 'Gros', minQty: 5, price: Math.round(floor * 1.12) },
      ],
      floorPrice: Math.round(floor),
      minOrderQty: 1,
      stock: Number.isFinite(qty) && qty >= 0 ? Math.floor(qty) : 0,
      imageUrl: cleanImg,
      imageAlt: title.trim(),
      description:
        description.trim() ||
        'Lot soumis par un vendeur inscrit, en attente de validation par l’équipe AGRI-D MARKET.',
      originNote: chosenZone?.zoneLabel ?? 'Zone vérifiée',
      conservation: 'À confirmer lors de la validation',
      variants: variants.length > 0 ? variants : [unitLabel.trim() || 'Standard'],
      approvalStatus: 'en_attente',
    };

    setSaving(true);
    try {
      if (editing) {
        await onUpdateProduct(editing.id, payload);
      } else {
        await onCreateProduct(payload);
      }
      const waPayload = {
        supplierName: user.name,
        supplierPhone: user.phone,
        zone: chosenZone?.zoneLabel ?? 'Zone vérifiée',
        productTitle: payload.title,
        unitLabel: payload.unitLabel,
        quantity: payload.stock,
        floorPrice: payload.floorPrice,
      };
      setLastSubmitted({
        productTitle: payload.title,
        primaryUrl: buildSellerSubmissionUrl(settings.centralWhatsappNumber, waPayload),
        secondaryUrl: settings.secondaryWhatsappNumber
          ? buildSellerSubmissionUrl(settings.secondaryWhatsappNumber, waPayload)
          : null,
      });
      setFormOpen(false);
    } catch (err) {
      setError(parseReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const renderStatus = (status: Product['approvalStatus']) => {
    if (status === 'approuve') {
      return (
        <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
          En ligne
        </span>
      );
    }
    if (status === 'pause') {
      return (
        <span className="inline-flex rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
          En pause
        </span>
      );
    }
    return (
      <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
        En attente de validation
      </span>
    );
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#F8F9F8] py-8 sm:py-12">
      <div className="mx-auto max-w-[1000px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-[#E2E5E2] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retour au marché</span>
            </button>
            <h1 className="mt-2 font-display text-3xl font-normal text-[#141916]">
              Mon espace vendeur
            </h1>
            <p className="mt-1 text-sm text-[#525C55]">
              {user.name} · {user.email}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Publier un produit</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        <p className="mt-5 rounded-md border border-[#E2E5E2] bg-white px-4 py-3 text-xs leading-relaxed text-[#525C55]">
          Votre compte vendeur vous permet uniquement de publier et gérer vos propres produits. L’équipe AGRI-D MARKET valide chaque lot, fixe les paliers de vente finaux et assure toute la négociation commerciale avec les acheteurs via WhatsApp.
        </p>

        <EmailStatusBanner
          user={user}
          onUserUpdated={onUserUpdated}
          onToast={onToast}
        />

        {lastSubmitted ? (
          <div className="mt-5 rounded-md border border-[#C8D8D0] bg-[#EBF1EE] p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4A3A]" aria-hidden="true" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-[#141916]">
                  « {lastSubmitted.productTitle} » transmis pour validation
                </p>
                <p className="mt-1 text-xs text-[#525C55]">
                  Prévenez notre équipe sur WhatsApp pour accélérer la mise en ligne.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={lastSubmitted.primaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#16362A]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>WhatsApp 1 · {formatPhoneDisplay(settings.centralWhatsappNumber)}</span>
                  </a>
                  {lastSubmitted.secondaryUrl ? (
                    <a
                      href={lastSubmitted.secondaryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#1F4A3A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F4A3A] hover:bg-[#F8F9F8]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp 2 · {formatPhoneDisplay(settings.secondaryWhatsappNumber)}</span>
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setLastSubmitted(null)}
                    className="inline-flex min-h-[36px] items-center px-2 text-xs text-[#525C55] hover:text-[#141916] cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <input
          ref={quickPhotoInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            void handleQuickPhotoSelected(e);
          }}
          className="hidden"
        />

        {/* Product List (strictly seller's own products) */}
        <section className="mt-6 rounded-lg border border-[#E2E5E2] bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#141916]">
            Mes produits publiés ({products.length})
          </h2>

          {products.length === 0 ? (
            <div className="mt-6 rounded-md border border-dashed border-[#E2E5E2] bg-[#F8F9F8] px-5 py-12 text-center">
              <p className="text-sm font-medium text-[#141916]">
                Vous n’avez pas encore publié de produit
              </p>
              <p className="mt-1 text-xs text-[#525C55]">
                Ajoutez vos sacs, régimes ou cagettes avec photo et prix plancher pour soumettre à notre équipe.
              </p>
              <button
                type="button"
                onClick={openNewForm}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#16362A] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Publier mon premier produit</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#EFF2F0]">
              {products.map((product) => {
                const updatingPhoto = quickPhotoProductId === product.id;
                return (
                <div
                  key={product.id}
                  className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      type="button"
                      disabled={Boolean(quickPhotoProductId)}
                      onClick={() => {
                        setQuickPhotoTarget(product);
                        quickPhotoInputRef.current?.click();
                      }}
                      title="Cliquer pour changer la photo du produit"
                      aria-label={`Changer la photo de ${product.title}`}
                      className="group relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-[#EFF2F0] cursor-pointer disabled:opacity-60"
                    >
                      <ArtisanImage
                        src={product.imageUrl}
                        alt={product.title}
                        title={product.title}
                        category={product.category}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                        {updatingPhoto ? (
                          <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
                        ) : (
                          <Camera className="h-4 w-4 text-white" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#141916] truncate">
                          {product.title}
                        </h3>
                        {renderStatus(product.approvalStatus)}
                      </div>
                      <p className="mt-1 text-xs text-[#525C55]">
                        {product.category} · {product.unitLabel} · {formatWeight(product.weightKg)}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-[#6E7871]">
                        Prix plancher proposé : {formatFcfa(product.floorPrice)}
                        {formatPricePerKg(product.floorPrice, product.weightKg) ? (
                          <span className="font-medium text-[#1F4A3A]">
                            {' '}(soit {formatPricePerKg(product.floorPrice, product.weightKg)})
                          </span>
                        ) : null}{' '}
                        · Stock : {product.stock}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={Boolean(quickPhotoProductId)}
                      onClick={() => {
                        setQuickPhotoTarget(product);
                        quickPhotoInputRef.current?.click();
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#1F4A3A]/35 bg-[#EBF1EE] px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:border-[#1F4A3A] disabled:opacity-60 cursor-pointer"
                    >
                      {updatingPhoto ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{updatingPhoto ? 'Envoi...' : 'Photo'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(product)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(product.id)}
                      className="inline-flex min-h-[36px] items-center justify-center rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                      aria-label={`Supprimer ${product.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Modal: Publish / Edit Own Product */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Modifier mon produit' : 'Publier un produit'}
          onClick={() => setFormOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E5E2] pb-4">
              <h2 className="font-display text-xl text-[#141916]">
                {editing ? 'Modifier mon produit' : 'Publier un nouveau produit'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#525C55] hover:bg-[#EFF2F0] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="rounded-md border border-[#E2E5E2] bg-[#F8F9F8] p-3.5">
                <ImagePickerField
                  label="Photo du produit *"
                  value={imageUrl}
                  onChange={setImageUrl}
                  maxWidth={900}
                  onUploadingChange={setImageUploading}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Nom du produit *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex. Riz local étuvé"
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Catégorie
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProductCategory)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Zone de collecte
                  </label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  >
                    {suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.zoneLabel}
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
                    placeholder="Sac 50 kg, Régime..."
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Poids / unité (kg)
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums focus:border-[#1F4A3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Stock disponible *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums focus:border-[#1F4A3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141916]">
                    Prix plancher (FCFA) *
                  </label>
                  <input
                    type="number"
                    min="100"
                    required
                    value={floorPrice}
                    onChange={(e) => setFloorPrice(e.target.value)}
                    placeholder="Ex. 12500"
                    className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm tabular-nums focus:border-[#1F4A3A] focus:outline-none"
                  />
                  {formatPricePerKg(Number(floorPrice), Number(weightKg)) ? (
                    <p className="mt-1 text-[11px] font-medium tabular-nums text-[#1F4A3A]">
                      Soit {formatPricePerKg(Number(floorPrice), Number(weightKg))}
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Variantes (séparées par une virgule)
                </label>
                <input
                  type="text"
                  value={variantsText}
                  onChange={(e) => setVariantsText(e.target.value)}
                  placeholder="Ex. Sac 25 kg, Sac 50 kg"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141916]">
                  Description / qualité du lot
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Précisez la récolte, l’origine exacte ou les conditions de disponibilité..."
                  className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm focus:border-[#1F4A3A] focus:outline-none"
                />
              </div>

              {error ? (
                <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {error}
                </p>
              ) : null}

              <div className="flex justify-end gap-3 border-t border-[#E2E5E2] pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="inline-flex min-h-[40px] items-center rounded-md border border-[#E2E5E2] bg-white px-4 py-2 text-xs font-medium text-[#141916] hover:bg-[#EFF2F0] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving || imageUploading}
                  className="inline-flex min-h-[40px] items-center rounded-md bg-[#1F4A3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
                >
                  {imageUploading
                    ? 'Optimisation photo...'
                    : saving
                    ? 'Envoi...'
                    : editing
                    ? 'Mettre à jour (revalidation)'
                    : 'Soumettre pour validation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
