import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Loader2, RotateCcw, Upload } from 'lucide-react';
import type { HeroCoverConfig, HeroCoverLayout } from '../types/marketplace';
import { DEFAULT_HERO_COVER } from '../data/seedData';
import { formatFileSizeFr } from '../utils/imageUpload';
import { compressAndUploadImage } from '../utils/mediaStore';
import { ArtisanImage } from './ArtisanImage';
import { ImagePickerField } from './ImagePickerField';

interface HeroCoverEditorProps {
  heroCover: HeroCoverConfig;
  onSaveHeroCover: (next: HeroCoverConfig) => void;
}

type CoverSlot = 'mainImageUrl' | 'topRightImageUrl' | 'bottomRightImageUrl';

export function HeroCoverEditor({
  heroCover,
  onSaveHeroCover,
}: HeroCoverEditorProps) {
  const [draft, setDraft] = useState<HeroCoverConfig>(heroCover);
  const [uploadingSlot, setUploadingSlot] = useState<CoverSlot | null>(null);
  const [slotMessage, setSlotMessage] = useState('');
  const [slotError, setSlotError] = useState('');
  const mainInputRef = useRef<HTMLInputElement | null>(null);
  const topInputRef = useRef<HTMLInputElement | null>(null);
  const bottomInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(heroCover);
  }, [heroCover]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(heroCover);

  const handleQuickUpload = async (
    slot: CoverSlot,
    maxWidth: number,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSlotError('');
    setSlotMessage('');
    setUploadingSlot(slot);
    try {
      const uploaded = await compressAndUploadImage(file, maxWidth);
      setDraft((prev) => ({ ...prev, [slot]: uploaded.ref }));
      setSlotMessage(
        `Photo chargée (${formatFileSizeFr(uploaded.originalBytes)} → ${formatFileSizeFr(uploaded.sizeBytes)}). Pensez à cliquer sur « Appliquer la couverture sur le site ».`
      );
    } catch (err) {
      setSlotError(
        err instanceof Error ? err.message : 'Impossible d’importer cette photo.'
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSlotMessage('');
    onSaveHeroCover({
      ...draft,
      eyebrow: draft.eyebrow.trim() || DEFAULT_HERO_COVER.eyebrow,
      title: draft.title.trim() || DEFAULT_HERO_COVER.title,
      subtitle: draft.subtitle.trim() || DEFAULT_HERO_COVER.subtitle,
      mainImageUrl: draft.mainImageUrl.trim() || DEFAULT_HERO_COVER.mainImageUrl,
      topRightImageUrl:
        draft.topRightImageUrl.trim() || DEFAULT_HERO_COVER.topRightImageUrl,
      bottomRightImageUrl:
        draft.bottomRightImageUrl.trim() || DEFAULT_HERO_COVER.bottomRightImageUrl,
    });
  };

  const handleReset = () => {
    setDraft(DEFAULT_HERO_COVER);
    setSlotMessage('');
    setSlotError('');
    onSaveHeroCover(DEFAULT_HERO_COVER);
  };

  const renderSlotOverlayButton = (
    slot: CoverSlot,
    label: string,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    const busy = uploadingSlot === slot;
    return (
      <button
        type="button"
        disabled={Boolean(uploadingSlot)}
        onClick={() => inputRef.current?.click()}
        className="absolute bottom-2.5 right-2.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#141916] shadow-sm hover:bg-white disabled:opacity-70 cursor-pointer"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1F4A3A]" aria-hidden="true" />
        ) : (
          <Upload className="h-3.5 w-3.5 text-[#1F4A3A]" aria-hidden="true" />
        )}
        <span>{busy ? 'Envoi...' : label}</span>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Hidden quick pickers directly linked to preview tiles */}
      <input
        ref={mainInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          void handleQuickUpload('mainImageUrl', 1280, e);
        }}
        className="hidden"
      />
      <input
        ref={topInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          void handleQuickUpload('topRightImageUrl', 900, e);
        }}
        className="hidden"
      />
      <input
        ref={bottomInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          void handleQuickUpload('bottomRightImageUrl', 900, e);
        }}
        className="hidden"
      />

      {/* Live Preview */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5E2] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Aperçu de la couverture du site
            </h2>
            <p className="text-xs text-[#6E7871]">
              Cliquez directement sur « Changer » sur une image pour importer une photo depuis votre appareil, sans lien.
            </p>
          </div>
          <div className="flex rounded-md bg-[#EFF2F0] p-1">
            {(
              [
                { id: 'collage', label: 'Mosaïque 3 photos' },
                { id: 'single', label: 'Grande bannière' },
              ] as { id: HeroCoverLayout; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDraft({ ...draft, layout: opt.id })}
                className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  draft.layout === opt.id
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525C55] hover:text-[#141916]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {slotError ? (
          <p
            role="alert"
            className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {slotError}
          </p>
        ) : null}

        {slotMessage ? (
          <p className="mt-4 rounded border border-[#C8D8D0] bg-[#EBF1EE] px-3 py-2 text-xs text-[#1F4A3A]">
            {slotMessage}
          </p>
        ) : null}

        <div className="mt-5 grid items-stretch gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="text-[11px] font-medium text-[#525C55]">{draft.eyebrow}</p>
            <h3 className="mt-2 font-display text-2xl font-normal leading-tight text-[#141916]">
              {draft.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#525C55] line-clamp-3">
              {draft.subtitle}
            </p>
          </div>

          <div className="lg:col-span-7">
            {draft.layout === 'single' ? (
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-[#EFF2F0]">
                <ArtisanImage
                  src={draft.mainImageUrl}
                  alt="Image principale de couverture"
                  className="h-full w-full object-cover"
                />
                {renderSlotOverlayButton('mainImageUrl', 'Changer la photo', mainInputRef)}
              </div>
            ) : (
              <div className="grid grid-cols-12 gap-2 aspect-[16/9]">
                <div className="relative col-span-7 overflow-hidden rounded-lg bg-[#EFF2F0]">
                  <ArtisanImage
                    src={draft.mainImageUrl}
                    alt="Image principale de couverture"
                    className="h-full w-full object-cover"
                  />
                  {renderSlotOverlayButton('mainImageUrl', 'Changer', mainInputRef)}
                </div>
                <div className="col-span-5 grid grid-rows-2 gap-2">
                  <div className="relative overflow-hidden rounded-lg bg-[#EFF2F0]">
                    <ArtisanImage
                      src={draft.topRightImageUrl}
                      alt="Vignette haut droite"
                      className="h-full w-full object-cover"
                    />
                    {renderSlotOverlayButton('topRightImageUrl', 'Changer', topInputRef)}
                  </div>
                  <div className="relative overflow-hidden rounded-lg bg-[#EFF2F0]">
                    <ArtisanImage
                      src={draft.bottomRightImageUrl}
                      alt="Vignette bas droite"
                      className="h-full w-full object-cover"
                    />
                    {renderSlotOverlayButton('bottomRightImageUrl', 'Changer', bottomInputRef)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Form Controls */}
      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-lg border border-[#E2E5E2] bg-white p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#141916]">
              Bandeau d’introduction (texte court au-dessus du titre)
            </label>
            <input
              type="text"
              value={draft.eyebrow}
              onChange={(e) => setDraft({ ...draft, eyebrow: e.target.value })}
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#141916]">
              Titre principal de la couverture
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="mt-1 min-h-[40px] w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#141916]">
              Sous-titre / annonce de saison
            </label>
            <textarea
              rows={2}
              value={draft.subtitle}
              onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E2E5E2] px-3 py-2 text-sm text-[#141916] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          </div>
        </div>

        {/* Auto-rotation / looping slideshow controls */}
        <div className="space-y-4 rounded-lg border border-[#E2E5E2] bg-[#FAFBF9] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[#141916]">
                Tournage en boucle des images
              </p>
              <p className="text-xs text-[#6E7871]">
                Fait défiler automatiquement les photos de couverture en fondu enchaîné.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141916] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoRotate !== false}
                onChange={(e) => setDraft({ ...draft, autoRotate: e.target.checked })}
                className="h-4 w-4 rounded border-[#C5CCC7] text-[#1F4A3A] focus:ring-[#1F4A3A]"
              />
              <span>{draft.autoRotate !== false ? 'Activé' : 'Désactivé'}</span>
            </label>
          </div>

          {draft.autoRotate !== false ? (
            <div className="grid gap-4 border-t border-[#E2E5E2] pt-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-[#141916]">
                  Vitesse de défilement
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[3, 4, 5, 7].map((sec) => {
                    const selected = (draft.rotationIntervalSec ?? 5) === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDraft({ ...draft, rotationIntervalSec: sec })}
                        className={`min-h-[34px] rounded-md px-3 text-xs font-medium cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#1F4A3A] text-white'
                            : 'border border-[#E2E5E2] bg-white text-[#525C55] hover:border-[#1F4A3A] hover:text-[#141916]'
                        }`}
                      >
                        {sec} s
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-start sm:items-center">
                <label className="inline-flex items-start gap-2 text-xs text-[#2E3631] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.rotateWithProducts !== false}
                    onChange={(e) =>
                      setDraft({ ...draft, rotateWithProducts: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#C5CCC7] text-[#1F4A3A] focus:ring-[#1F4A3A]"
                  />
                  <span>
                    <span className="font-medium text-[#141916]">
                      Inclure aussi les photos des produits
                    </span>
                    <span className="block text-[11px] text-[#6E7871]">
                      Ajoute automatiquement les photos des produits approuvés dans la boucle.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          ) : null}
        </div>

        <div className="divide-y divide-[#EFF2F0] border-t border-[#E2E5E2]">
          <div className="py-5">
            <ImagePickerField
              label={
                draft.layout === 'single'
                  ? 'Image principale de la bannière'
                  : 'Image principale (gauche)'
              }
              value={draft.mainImageUrl}
              onChange={(url) => setDraft({ ...draft, mainImageUrl: url })}
              maxWidth={1280}
              previewAspectClass="aspect-[16/10]"
            />
          </div>

          {draft.layout === 'collage' ? (
            <>
              <div className="py-5">
                <ImagePickerField
                  label="Vignette haut droite"
                  value={draft.topRightImageUrl}
                  onChange={(url) => setDraft({ ...draft, topRightImageUrl: url })}
                  maxWidth={900}
                  previewAspectClass="aspect-[4/3]"
                />
              </div>
              <div className="py-5">
                <ImagePickerField
                  label="Vignette bas droite"
                  value={draft.bottomRightImageUrl}
                  onChange={(url) => setDraft({ ...draft, bottomRightImageUrl: url })}
                  maxWidth={900}
                  previewAspectClass="aspect-[4/3]"
                />
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E5E2] pt-4">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141916] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Rétablir la couverture par défaut</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            {isDirty ? (
              <span className="text-xs font-medium text-amber-800">
                Modifications non enregistrées
              </span>
            ) : null}
            <button
              type="submit"
              disabled={Boolean(uploadingSlot)}
              className="min-h-[42px] rounded-md bg-[#1F4A3A] px-6 py-2 text-sm font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
            >
              Appliquer la couverture sur le site
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
