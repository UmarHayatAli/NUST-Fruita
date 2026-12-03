// A product picture from /uploads. The shop's photos are cut-out fruit on a transparent
// background, so by default the whole fruit is shown (contain) on the colour of its parent.
// If the file is missing or broken, a plain fruit icon is shown instead, so a card never
// shows a broken-image symbol.
import { Apple } from 'lucide-react';
import { useState } from 'react';

// Loads first. React 18 passes only the lowercase attribute on to the page.
export const FIRST = { fetchpriority: 'high' };

// The address of a product picture. The real photographs replaced the placeholders under the
// same file names (D77), and browsers that saw the placeholders kept them for up to a week. A
// new address (?v=2) makes every browser fetch the photograph again (D80). Uploaded pictures
// get new names anyway; a preview (blob:) is left as it is.
export const photoUrl = (src) => (src?.startsWith('/uploads/') ? `${src}?v=2` : src);

export function ProductImage({ src, alt, className = '', eager = false, fit = 'contain' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center ${className}`} role="img" aria-label={alt}>
        <Apple className="h-1/3 w-1/3 text-brand/60" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={photoUrl(src)}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      {...(eager ? FIRST : {})}
      decoding="async"
      width="800"
      height="800"
      onError={() => setFailed(true)}
      className={`${fit === 'cover' ? 'object-cover' : 'object-contain'} ${className}`}
    />
  );
}
