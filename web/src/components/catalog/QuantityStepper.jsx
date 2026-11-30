// Quantity stepper (F14, spec 12.3): − and + buttons around the amount. KG moves in steps of
// 0.25 (minimum 0.25), DOZEN and PIECE in whole units. It never goes above `max` (the stock).
import { Minus, Plus } from 'lucide-react';
import { formatQty, stepFor } from './format.js';

// Rounds to the step, so 0.1 + 0.2 style float errors never show up.
const snap = (value, step) => Math.round(value / step) * step;

// moreDisabled: also turn off + (e.g. a cart line already at the stock limit).
export function QuantityStepper({
  value,
  onChange,
  unit,
  max,
  disabled = false,
  moreDisabled = false,
}) {
  const step = stepFor(unit);
  const top = snap(Math.floor(Number(max) / step) * step, step);
  const canLess = !disabled && value - step >= step - 1e-9;
  const canMore = !disabled && !moreDisabled && value + step <= top + 1e-9;

  const button = `flex h-11 w-11 items-center justify-center text-ink hover:bg-brand-soft
    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand
    disabled:cursor-not-allowed disabled:opacity-40`;

  return (
    <div className="inline-flex items-center rounded-card border border-line bg-surface">
      <button
        type="button"
        className={`${button} rounded-l-card`}
        onClick={() => onChange(snap(value - step, step))}
        disabled={!canLess}
        aria-label="Less"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <output className="min-w-24 px-2 text-center font-medium text-ink" aria-live="polite">
        {formatQty(value, unit)}
      </output>
      <button
        type="button"
        className={`${button} rounded-r-card`}
        onClick={() => onChange(snap(value + step, step))}
        disabled={!canMore}
        aria-label="More"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
