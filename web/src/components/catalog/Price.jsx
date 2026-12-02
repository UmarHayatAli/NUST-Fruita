// "Rs 350 / kg" (F08). Prices use the accent colour family (spec 13.1) but stay dark enough
// to read: the number is in ink, bold.
import { formatRs, unitLabel } from './format.js';

export function Price({ price, unit, className = '' }) {
  return (
    <p className={`text-ink ${className}`}>
      <span className="font-heading font-bold">{formatRs(price)}</span>
      <span className="text-muted"> / {unitLabel(unit)}</span>
    </p>
  );
}
