// "Rs 350 / kg" (F08). The number is in ink, semi-bold, with figures of equal width so prices
// line up; the unit is quieter. onColour: on a fruit colour the unit stays in ink, because
// grey is too faint there (contrast).
import { formatRs, unitLabel } from './format.js';

export function Price({ price, unit, className = '', onColour = false }) {
  return (
    <p className={`text-ink ${className}`}>
      <span className="font-semibold tabular-nums">{formatRs(price)}</span>
      <span className={onColour ? 'text-ink' : 'text-muted'}> / {unitLabel(unit)}</span>
    </p>
  );
}
