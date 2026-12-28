import { useState, useEffect } from 'react';
import { Package } from 'lucide-react';
import {
  getCachedMediaUrl,
  isMediaRef,
  resolveMediaUrl,
} from '../utils/mediaStore';

interface ArtisanImageProps {
  src: string;
  alt: string;
  title?: string;
  category?: string;
  className?: string;
}

export function ArtisanImage({
  src,
  alt,
  title,
  category,
  className = '',
}: ArtisanImageProps) {
  const [hasError, setHasError] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (!src) return '';
    if (isMediaRef(src)) return getCachedMediaUrl(src) ?? '';
    return src;
  });

  useEffect(() => {
    setHasError(false);
    if (!src) {
      setResolvedSrc('');
      return;
    }
    if (!isMediaRef(src)) {
      setResolvedSrc(src);
      return;
    }
    const cached = getCachedMediaUrl(src);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }
    let cancelled = false;
    setResolvedSrc('');
    void resolveMediaUrl(src).then((url) => {
      if (cancelled) return;
      if (url) {
        setResolvedSrc(url);
      } else {
        setHasError(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Subtle neutral placeholder while resolving a stored media asset
  if (src && isMediaRef(src) && !resolvedSrc && !hasError) {
    return (
      <div
        className={`bg-[#EFF2F0] ${className}`}
        role="img"
        aria-label={alt}
      />
    );
  }

  if (!src || !resolvedSrc || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EFF2F0] via-[#E5EAE7] to-[#D8E1DC] p-6 text-center text-[#525C55] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="mb-3 h-7 w-7 stroke-[1.5] text-[#1F4A3A]" aria-hidden="true" />
        {category ? (
          <span className="text-xs font-medium text-[#525C55]">{category}</span>
        ) : null}
        {title ? (
          <span className="mt-1 font-display text-base font-normal text-[#141916] max-w-[18ch] leading-snug">
            {title}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
