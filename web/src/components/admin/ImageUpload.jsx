// Picture picker with a preview (spec 12.3 ImageUpload). The file is only chosen here; the
// page uploads it when the form is saved. The browser checks type and size first so the
// admin gets a quick answer, but the server checks again (magic bytes, re-encoding).
import { ImagePlus, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { ProductImage } from '../catalog/ProductImage.jsx';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;

export function ImageUpload({ currentUrl, file, onChange, error, name = 'Product picture' }) {
  const id = useId();
  const [preview, setPreview] = useState(null);
  const [localError, setLocalError] = useState('');

  // Show the chosen file before it is uploaded; free the preview memory afterwards.
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(e) {
    const picked = e.target.files?.[0];
    e.target.value = ''; // choosing the same file again still fires onChange
    if (!picked) return;
    if (!TYPES.includes(picked.type)) {
      setLocalError('Choose a JPG, PNG or WebP picture.');
      return;
    }
    if (picked.size > MAX_BYTES) {
      setLocalError('The picture must be 2 MB or smaller.');
      return;
    }
    setLocalError('');
    onChange(picked);
  }

  const shown = preview ?? currentUrl;
  const message = localError || error;
  return (
    <div>
      <p className="block text-sm font-medium text-ink">{name}</p>
      <div className="mt-1 flex flex-wrap items-center gap-4">
        <ProductImage
          src={shown}
          alt={file ? 'Preview of the chosen picture' : 'Current picture'}
          className="h-32 w-32 rounded-card border border-line"
        />
        <div className="space-y-2">
          <label
            htmlFor={id}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-card border border-line bg-surface px-4 font-medium text-ink
              hover:bg-canvas focus-within:ring-2 focus-within:ring-brand"
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {shown ? 'Choose another picture' : 'Choose a picture'}
            <input
              id={id}
              type="file"
              accept={TYPES.join(',')}
              onChange={choose}
              className="sr-only"
              aria-describedby={`${id}-hint`}
            />
          </label>
          {file && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" /> Keep the current picture
            </button>
          )}
          <p id={`${id}-hint`} className="text-xs text-muted">
            JPG, PNG or WebP, up to 2 MB. It is cropped to a square (800×800).
            {file && ' Saved when you press Save.'}
          </p>
        </div>
      </div>
      {message && (
        <p className="mt-1 text-sm text-danger" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
