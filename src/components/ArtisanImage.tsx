import { useState, useEffect } from 'react';
import { Package } from 'lucide-react';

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

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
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
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
