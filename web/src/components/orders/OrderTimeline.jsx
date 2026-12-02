// Vertical status timeline (F24, spec 12.3 OrderTimeline) from order_status_history.
// Steps that happened show their time and who did it; the steps still to come are greyed.
// A cancelled order ends at "Cancelled".
import { Check, Circle, X } from 'lucide-react';
import { statusLabel } from '../ui/StatusBadge.jsx';

const FLOW = ['PLACED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const BY = { YOU: 'by you', ADMIN: 'by the store', RIDER: 'by your rider', CUSTOMER: 'by you' };

const when = new Intl.DateTimeFormat('en-PK', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export function OrderTimeline({ history, status }) {
  const done = new Map(history.map((h) => [h.status, h]));
  const steps =
    status === 'CANCELLED'
      ? [...history.map((h) => h.status).filter((s) => s !== 'CANCELLED'), 'CANCELLED']
      : FLOW;

  return (
    <ol className="relative space-y-5 border-l-2 border-line pl-6" aria-label="Order progress">
      {steps.map((step) => {
        const entry = done.get(step);
        const cancelled = step === 'CANCELLED';
        const Icon = cancelled ? X : entry ? Check : Circle;
        return (
          <li key={step} className="relative">
            <span
              className={`absolute -left-[35px] flex h-6 w-6 items-center justify-center rounded-full ${
                cancelled
                  ? 'bg-danger text-white'
                  : entry
                    ? 'bg-brand text-white'
                    : 'border-2 border-line bg-surface text-line'
              }`}
              aria-hidden="true"
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <p className={`font-medium ${entry ? 'text-ink' : 'text-muted'}`}>
              {statusLabel(step)}
              {!entry && <span className="sr-only"> (not yet)</span>}
            </p>
            {entry && (
              <p className="text-sm text-muted">
                {when.format(new Date(entry.changed_at))} · {BY[entry.changed_by] ?? ''}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
