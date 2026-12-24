import { useEffect, useState, type FormEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import type { HeroCoverConfig, HeroCoverLayout } from '../types/marketplace';
import { DEFAULT_HERO_COVER } from '../data/seedData';
import { ArtisanImage } from './ArtisanImage';
import { ImagePickerField } from './ImagePickerField';

interface HeroCoverEditorProps {
  heroCover: HeroCoverConfig;
  onSaveHeroCover: (next: HeroCoverConfig) => void;
}

export function HeroCoverEditor({
  heroCover,
  onSaveHeroCover,
}: HeroCoverEditorProps) {
  const [draft, setDraft] = useState<HeroCoverConfig>(heroCover);

  useEffect(() => {
    setDraft(heroCover);
  }, [heroCover]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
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
    onSaveHeroCover(DEFAULT_HERO_COVER);
  };

  return (
    <div className="space-y-6">
      {/* Live Preview */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5E2] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#141916]">
              Aperçu de la couverture du site
            </h2>
            <p className="text-xs text-[#6E7871]">
              Visualisez immédiatement vos changements avant de les enregistrer sur la page d’accueil.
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
              <div className="aspect-[16/9] w-full overflow-hidden rounded-lg bg-[#EFF2F0]">
                <ArtisanImage
                  src={draft.mainImageUrl}
                  alt="Image principale de couverture"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="grid grid-cols-12 gap-2 aspect-[16/9]">
                <div className="col-span-7 overflow-hidden rounded-lg bg-[#EFF2F0]">
                  <ArtisanImage
                    src={draft.mainImageUrl}
                    alt="Image principale de couverture"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="col-span-5 grid grid-rows-2 gap-2">
                  <div className="overflow-hidden rounded-lg bg-[#EFF2F0]">
                    <ArtisanImage
                      src={draft.topRightImageUrl}
                      alt="Vignette haut droite"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="overflow-hidden rounded-lg bg-[#EFF2F0]">
                    <ArtisanImage
                      src={draft.bottomRightImageUrl}
                      alt="Vignette bas droite"
                      className="h-full w-full object-cover"
                    />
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

          <button
            type="submit"
            className="min-h-[42px] rounded-md bg-[#1F4A3A] px-6 py-2 text-sm font-medium text-white hover:bg-[#16362A] cursor-pointer"
          >
            Appliquer la couverture sur le site
          </button>
        </div>
      </form>
    </div>
  );
}
