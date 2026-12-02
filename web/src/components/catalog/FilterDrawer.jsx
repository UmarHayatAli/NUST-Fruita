// The shop's filter drawer (spec 12.2): price range and "in stock only". It slides in from
// the right, closes with Esc, the X button or a click outside, and only changes the shop
// when "Apply" is pressed.
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';

export function FilterDrawer({ open, onClose, current, onApply }) {
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [inStock, setInStock] = useState(false);
  const [error, setError] = useState('');
  const firstField = useRef(null);

  // Each time it opens, start from the filters that are in the URL now.
  useEffect(() => {
    if (!open) return undefined;
    setMin(current.min_price ?? '');
    setMax(current.max_price ?? '');
    setInStock(current.in_stock);
    setError('');
    firstField.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  function apply(e) {
    e.preventDefault();
    const lo = min === '' ? undefined : Number(min);
    const hi = max === '' ? undefined : Number(max);
    if ([lo, hi].some((v) => v !== undefined && (!Number.isFinite(v) || v < 0))) {
      setError('Prices must be numbers of 0 or more.');
      return;
    }
    if (lo !== undefined && hi !== undefined && lo > hi) {
      setError('The minimum price cannot be more than the maximum.');
      return;
    }
    onApply({ min_price: lo, max_price: hi, in_stock: inStock });
  }

  return (
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-title"
        onSubmit={apply}
        className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-surface shadow-modal"
      >
        <div className="flex items-center justify-between border-b border-line p-4">
          <h2 id="filter-title" className="font-heading text-lg font-bold text-ink">
            Filters
          </h2>
          <Button variant="ghost" onClick={onClose} aria-label="Close filters" className="px-2">
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-ink">Price (Rs per unit)</legend>
            <div className="grid grid-cols-2 gap-3">
              <Input
                ref={firstField}
                label="Minimum"
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="0"
                value={min}
                onChange={(e) => setMin(e.target.value)}
              />
              <Input
                label="Maximum"
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="Any"
                value={max}
                onChange={(e) => setMax(e.target.value)}
              />
            </div>
          </fieldset>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ink">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="h-5 w-5 rounded border-line text-brand focus:ring-brand"
            />
            In stock only
          </label>

          {error && (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-3 border-t border-line p-4">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => onApply({ min_price: undefined, max_price: undefined, in_stock: false })}
          >
            Clear
          </Button>
          <Button type="submit" className="flex-1">
            Apply
          </Button>
        </div>
      </form>
    </div>
  );
}
