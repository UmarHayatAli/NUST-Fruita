// A product picture from /uploads. If the file is missing or broken, a plain fruit icon is
// shown instead, so a card never shows a broken-image symbol.
import { Apple } from 'lucide-react';
import { useState } from 'react';

export function ProductImage({ src, alt, className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-brand-soft ${className}`}
        role="img"
        aria-label={alt}
      >
        <Apple className="h-1/3 w-1/3 text-brand" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      width="800"
      height="800"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
