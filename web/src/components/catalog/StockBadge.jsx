// Stock status in words, never colour alone (F08, spec 13.2):
// "In stock", "Only 5 kg left" (low-stock badge in berry, spec 13.1), "Out of stock".
import { formatQty } from './format.js';

export function StockBadge({ status, left, unit }) {
  if (status === 'OUT') {
    return (
      <span className="inline-flex rounded-full bg-line px-2 py-0.5 text-xs font-medium text-muted">
        Out of stock
      </span>
    );
  }
  if (status === 'LOW') {
    return (
      <span className="inline-flex rounded-full bg-berry/10 px-2 py-0.5 text-xs font-medium text-berry">
        Only {formatQty(left, unit)} left
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-dark">
      In stock
    </span>
  );
}
