// One colour per status (spec 13.1), always with the status in words (spec 13.2):
// PLACED grey, CONFIRMED blue, PACKED violet, OUT_FOR_DELIVERY amber, DELIVERED green,
// CANCELLED red, FAILED red outline; payments PENDING grey, COLLECTED green.
// Delivery attempts reuse the family: ASSIGNED blue, PICKED_UP amber.
const STYLES = {
  PLACED: ['Placed', 'bg-stone-100 text-stone-700'],
  CONFIRMED: ['Confirmed', 'bg-blue-100 text-blue-800'],
  PACKED: ['Packed', 'bg-violet-100 text-violet-800'],
  OUT_FOR_DELIVERY: ['Out for delivery', 'bg-amber-100 text-amber-900'],
  DELIVERED: ['Delivered', 'bg-green-100 text-green-800'],
  CANCELLED: ['Cancelled', 'bg-red-100 text-red-800'],
  FAILED: ['Failed', 'border border-red-600 text-red-700'],
  ASSIGNED: ['Assigned', 'bg-blue-100 text-blue-800'],
  PICKED_UP: ['Picked up', 'bg-amber-100 text-amber-900'],
  BLOCKED: ['Blocked', 'bg-red-100 text-red-800'],
  ACTIVE: ['Active', 'bg-green-100 text-green-800'],
  PENDING: ['Payment pending', 'bg-stone-100 text-stone-700'],
  COLLECTED: ['Paid', 'bg-green-100 text-green-800'],
};

export const statusLabel = (status) => STYLES[status]?.[0] ?? status;

export function StatusBadge({ status, className = '' }) {
  const [label, style] = STYLES[status] ?? [status, 'bg-line text-ink'];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}
    >
      {label}
    </span>
  );
}
