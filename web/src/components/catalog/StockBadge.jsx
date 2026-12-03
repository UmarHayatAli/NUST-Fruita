// Stock status in words, never colour alone (F08, spec 13.2):
// "In stock", "Only 5 kg left" (low-stock badge in berry, spec 13.1), "Out of stock".
import { formatQty } from './format.js';

const BADGE = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold';

// onColour: a white badge, so the words stay readable on a fruit colour.
export function StockBadge({ status, left, unit, onColour = false }) {
  const ground = (tint) => (onColour ? 'bg-surface' : tint);
  if (status === 'OUT') {
    return <span className={`${BADGE} ${ground('bg-ink/5')} text-muted`}>Out of stock</span>;
  }
  if (status === 'LOW') {
    return (
      <span className={`${BADGE} ${ground('bg-berry/10')} text-berry`}>
        Only {formatQty(left, unit)} left
      </span>
    );
  }
  return (
    <span className={`${BADGE} ${ground('bg-brand-soft')} text-brand-dark`}>
      <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
      In stock
    </span>
  );
}
