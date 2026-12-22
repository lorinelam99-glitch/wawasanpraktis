import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  priority?: boolean;
  width?: number;
  height?: number;
}

const LEGACY_COVER_MAP: Record<string, string> = {
  '/src/assets/images/finance_hero_editorial_1797667772667.jpg':
    '/src/assets/images/investasi_editorial_navy_1797703263724.jpg',
  '/src/assets/images/finance_planning_still_1797667771431.jpg':
    '/src/assets/images/planning_editorial_teal_1797702034629.jpg',
};

function toLocalWebp(src: string): string | null {
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+\.jpg$/i.test(src)) {
    return src.replace(/\.jpg$/i, '.webp');
  }
  return null;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  priority = false,
  width,
  height,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = LEGACY_COVER_MAP[src] || src;
  const webpSrc = toLocalWebp(resolvedSrc);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#EDF4F8] to-[#DBE8F1] dark:from-[#112233] dark:to-[#0B1724] text-[#4A6073] dark:text-[#8DA3B6] px-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-6 h-6 opacity-60" aria-hidden="true" />
        {fallbackLabel && (
          <span className="font-display text-sm font-medium opacity-80 line-clamp-2 max-w-[16rem]">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  const imgProps = {
    src: resolvedSrc,
    alt,
    width,
    height,
    loading: (priority ? 'eager' : 'lazy') as 'eager' | 'lazy',
    decoding: (priority ? 'sync' : 'async') as 'sync' | 'async',
    fetchPriority: (priority ? 'high' : 'auto') as 'high' | 'auto',
    referrerPolicy: 'no-referrer' as const,
    onError: () => setFailed(true),
    className,
  };

  if (webpSrc) {
    return (
      <picture className="block w-full h-full">
        <source srcSet={webpSrc} type="image/webp" />
        <img {...imgProps} />
      </picture>
    );
  }

  return <img {...imgProps} />;
}
