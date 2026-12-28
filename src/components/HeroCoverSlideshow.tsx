import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { HeroCoverConfig, Product } from '../types/marketplace';
import { ArtisanImage } from './ArtisanImage';

interface SlideItem {
  url: string;
  alt: string;
  title: string;
  category: string;
}

interface HeroCoverSlideshowProps {
  heroCover: HeroCoverConfig;
  products?: Product[];
  /** Compact mode for the dashboard live preview */
  compact?: boolean;
}

function buildSlidePool(heroCover: HeroCoverConfig, products: Product[] = []): SlideItem[] {
  const seen = new Set<string>();
  const slides: SlideItem[] = [];

  const pushUnique = (item: SlideItem) => {
    const clean = item.url.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    slides.push({ ...item, url: clean });
  };

  pushUnique({
    url: heroCover.mainImageUrl,
    alt: 'Image principale de couverture AGRI-D MARKET',
    title: 'AGRI-D MARKET',
    category: 'Marché vivrier',
  });
  pushUnique({
    url: heroCover.topRightImageUrl,
    alt: 'Sélection vivrière AGRI-D MARKET',
    title: 'Sélection vivrière',
    category: 'Qualité vérifiée',
  });
  pushUnique({
    url: heroCover.bottomRightImageUrl,
    alt: 'Arrivages du jour AGRI-D MARKET',
    title: 'Arrivages du jour',
    category: 'Détail & Gros',
  });

  if (heroCover.rotateWithProducts !== false) {
    for (const p of products) {
      if (slides.length >= 10) break;
      if (p.approvalStatus && p.approvalStatus !== 'approuve') continue;
      if (!p.imageUrl) continue;
      pushUnique({
        url: p.imageUrl,
        alt: p.imageAlt || p.title,
        title: p.title,
        category: p.category,
      });
    }
  }

  return slides;
}

function CrossfadeFrame({
  slides,
  activeIndex,
  className,
  fallbackTitle,
  fallbackCategory,
}: {
  slides: SlideItem[];
  activeIndex: number;
  className?: string;
  fallbackTitle: string;
  fallbackCategory: string;
}) {
  return (
    <div className={`relative overflow-hidden rounded-lg bg-[#EFF2F0] ${className ?? ''}`}>
      {slides.map((slide, idx) => {
        const active = idx === activeIndex;
        return (
          <div
            key={`${slide.url}-${idx}`}
            aria-hidden={!active}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              active ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <ArtisanImage
              src={slide.url}
              alt={slide.alt}
              title={slide.title || fallbackTitle}
              category={slide.category || fallbackCategory}
              className="h-full w-full object-cover"
            />
          </div>
        );
      })}
    </div>
  );
}

export function HeroCoverSlideshow({
  heroCover,
  products = [],
  compact = false,
}: HeroCoverSlideshowProps) {
  const slides = useMemo(
    () => buildSlidePool(heroCover, products),
    [heroCover, products]
  );

  const autoRotate = heroCover.autoRotate !== false;
  const intervalMs = Math.min(15, Math.max(2, Number(heroCover.rotationIntervalSec) || 5)) * 1000;

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (index >= slides.length) {
      setIndex(0);
    }
  }, [index, slides.length]);

  const canLoop = slides.length > 1;
  const isPlaying = canLoop && autoRotate && !paused && !hovered && !reducedMotion;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, intervalMs, slides.length]);

  const goPrev = () => setIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setIndex((prev) => (prev + 1) % slides.length);

  const mainIdx = slides.length > 0 ? index % slides.length : 0;
  const topRightIdx = slides.length > 1 ? (index + 1) % slides.length : 0;
  const bottomRightIdx = slides.length > 2 ? (index + 2) % slides.length : topRightIdx;

  return (
    <div
      className={compact ? 'space-y-2' : 'flex h-full flex-col gap-2.5 lg:col-span-7'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {heroCover.layout === 'single' ? (
        <div
          className={`relative w-full ${
            compact ? 'aspect-[16/9]' : 'aspect-[16/10] lg:aspect-auto lg:min-h-[420px] lg:flex-1'
          }`}
        >
          <CrossfadeFrame
            slides={slides}
            activeIndex={mainIdx}
            className="h-full w-full"
            fallbackTitle="AGRI-D MARKET"
            fallbackCategory="Produits vivriers"
          />
          {canLoop && !compact ? (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Image précédente"
                className="absolute left-3 top-1/2 z-20 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#141916] shadow-sm transition hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Image suivante"
                className="absolute right-3 top-1/2 z-20 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#141916] shadow-sm transition hover:bg-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      ) : (
        <div
          className={`grid grid-cols-12 ${
            compact ? 'gap-2 aspect-[16/9]' : 'gap-3 aspect-[16/10] lg:aspect-auto lg:min-h-[420px] lg:flex-1'
          }`}
        >
          <CrossfadeFrame
            slides={slides}
            activeIndex={mainIdx}
            className="col-span-7 h-full"
            fallbackTitle="Maraîchage frais"
            fallbackCategory="Arrivage quotidien"
          />
          <div className={`col-span-5 grid grid-rows-2 ${compact ? 'gap-2' : 'gap-3'}`}>
            <CrossfadeFrame
              slides={slides}
              activeIndex={topRightIdx}
              className="h-full"
              fallbackTitle="Sélection vivrière"
              fallbackCategory="Qualité vérifiée"
            />
            <CrossfadeFrame
              slides={slides}
              activeIndex={bottomRightIdx}
              className="h-full"
              fallbackTitle="Arrivages du jour"
              fallbackCategory="Détail & Gros"
            />
          </div>
        </div>
      )}

      {canLoop ? (
        <div className="flex items-center justify-between gap-3 px-0.5">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Diapositives">
            {slides.map((slide, idx) => {
              const active = idx === mainIdx;
              return (
                <button
                  key={`dot-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Afficher l’image ${idx + 1} : ${slide.title}`}
                  onClick={() => setIndex(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    active ? 'w-6 bg-[#1F4A3A]' : 'w-1.5 bg-[#C5CCC7] hover:bg-[#8E9992]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            {autoRotate && !reducedMotion ? (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Reprendre la rotation' : 'Mettre en pause la rotation'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#525C55] transition hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
              >
                {paused ? (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            ) : null}
            <button
              type="button"
              onClick={goPrev}
              aria-label="Image précédente"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#525C55] transition hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Image suivante"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#525C55] transition hover:bg-[#EFF2F0] hover:text-[#141916] cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
