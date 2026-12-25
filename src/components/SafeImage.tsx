import { useEffect, useState } from 'react';
import { Shirt } from 'lucide-react';
import { getProductImage } from '../lib/storeService';

interface SafeImageProps {
  productId?: string;
  imageUrl?: string;
  hasCustomImage?: boolean;
  directSrc?: string;
  alt: string;
  className?: string;
}

export function SafeImage({
  productId,
  imageUrl,
  hasCustomImage,
  directSrc,
  alt,
  className = 'w-full h-full object-cover',
}: SafeImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string>(directSrc || imageUrl || '');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (directSrc) {
      setResolvedSrc(directSrc);
      return;
    }
    if (!hasCustomImage) {
      setResolvedSrc(imageUrl || '');
      return;
    }
    if (!productId) {
      setResolvedSrc('');
      return;
    }

    let cancelled = false;
    setResolvedSrc('');
    getProductImage(productId)
      .then((dataUrl) => {
        if (!cancelled) {
          if (dataUrl) {
            setResolvedSrc(dataUrl);
          } else {
            setFailed(true);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [productId, imageUrl, hasCustomImage, directSrc]);

  if (failed || !resolvedSrc) {
    return (
      <div
        className="w-full h-full bg-[#EEEEF0] flex flex-col items-center justify-center text-[#787B85] p-4 select-none"
        aria-label={alt}
      >
        <Shirt className="w-8 h-8 stroke-[1.25] mb-2" aria-hidden="true" />
        <span className="text-xs text-center line-clamp-2 max-w-[160px]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
