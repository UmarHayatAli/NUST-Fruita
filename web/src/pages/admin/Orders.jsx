// /admin/orders (F47, spec 12.2): filter bar (search, status, dates, hostel), table (id,
// placed, customer, slot, destination, total, status, rider); a row opens the order page.
// Above the table: failed deliveries that need action, and new orders waiting (F43).
// Filters live in the URL, so a link or Back shows the same list.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ORDER_STATUSES } from '@fruita/shared';
import { getAdminOrders, getAlerts } from '../../api/admin.js';
import { getHostels } from '../../api/me.js';
import { formatRs } from '../../components/catalog/format.js';
import { Pagination } from '../../components/catalog/Pagination.jsx';
import { dayLabel, timeRange } from '../../components/checkout/slotText.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge, statusLabel } from '../../components/ui/StatusBadge.jsx';

const PAGE_SIZE = 20;
const field = `min-h-11 rounded-input border border-line bg-surface px-3 text-ink
  focus:outline-none focus:ring-2 focus:ring-brand`;

const placedText = (iso) =>
  new Intl.DateTimeFormat('en-PK', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));

// Short destination for the table: "Ghazali, Room 214" or "G-11/2".
export const destination = (o) =>
  o.delivery_type === 'HOSTEL'
    ? [o.hostel_name, o.room_no && `Room ${o.room_no}`].filter(Boolean).join(', ')
    : o.street_area || o.city;

export default function Orders() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [searchText, setSearchText] = useState(q);
  useEffect(() => setSearchText(q), [q]);

  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (!value) next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  const orders = useQuery({
    queryKey: ['admin', 'orders', params.toString()],
    queryFn: () => getAdminOrders({ ...Object.fromEntries(params), page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const alerts = useQuery({
    queryKey: ['admin', 'alerts'],
    queryFn: getAlerts,
    refetchInterval: 60_000,
  });
  const hostels = useQuery({ queryKey: ['catalog', 'hostels'], queryFn: getHostels });
  const anyFilter = [...params.keys()].some((k) => k !== 'page');

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-3xl font-bold text-ink">Orders</h1>

      {alerts.data?.failed_deliveries.length > 0 && (
        <div
          role="status"
          className="space-y-2 rounded-card border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {alerts.data.failed_deliveries.length} failed{' '}
            {alerts.data.failed_deliveries.length === 1 ? 'delivery needs' : 'deliveries need'} a
            new rider or slot
          </p>
          <ul className="space-y-1 pl-6">
            {alerts.data.failed_deliveries.map((f) => (
              <li key={f.failed_delivery_id}>
                <Link to={`/admin/orders/${f.order_id}`} className="font-medium underline">
                  Order #{f.order_id}
                </Link>{' '}
                — {f.rider_name}: “{f.failure_reason}”
              </li>
            ))}
          </ul>
        </div>
      )}
      {alerts.data?.new_orders_count > 0 && params.get('status') !== 'PLACED' && (
        <Alert type="info">
          {alerts.data.new_orders_count} new order{alerts.data.new_orders_count === 1 ? '' : 's'}{' '}
          waiting for confirmation.{' '}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => update({ status: 'PLACED' })}
          >
            Show them
          </button>
        </Alert>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: searchText.trim() });
          }}
        >
          <label htmlFor="order-search" className="sr-only">
            Search by order number or customer
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id="order-search"
              type="search"
              placeholder="Order # or customer"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className={`${field} w-56 pl-9`}
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <label className="text-sm">
          <span className="sr-only">Status</span>
          <select
            value={params.get('status') ?? ''}
            onChange={(e) => update({ status: e.target.value })}
            className={field}
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs text-muted">
          Placed from
          <input
            type="date"
            value={params.get('from') ?? ''}
            onChange={(e) => update({ from: e.target.value })}
            className={field}
          />
        </label>
        <label className="flex flex-col text-xs text-muted">
          to
          <input
            type="date"
            value={params.get('to') ?? ''}
            onChange={(e) => update({ to: e.target.value })}
            className={field}
          />
        </label>
        <label className="text-sm">
          <span className="sr-only">Hostel</span>
          <select
            value={params.get('hostel_id') ?? ''}
            onChange={(e) => update({ hostel_id: e.target.value })}
            className={field}
          >
            <option value="">All destinations</option>
            {(hostels.data ?? []).map((h) => (
              <option key={h.hostel_id} value={h.hostel_id}>
                {h.hostel_name}
              </option>
            ))}
          </select>
        </label>
        {anyFilter && (
          <button
            type="button"
            onClick={() => setParams({})}
            className="min-h-11 px-2 text-sm font-medium text-brand hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {orders.isPending ? (
        <div className="space-y-2" role="status" aria-label="Loading orders">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : orders.isError ? (
        <div className="space-y-3">
          <Alert>
            {orders.error.status === 422 ? 'Some filters are not valid.' : orders.error.message}
          </Alert>
          <Button variant="secondary" onClick={() => setParams({})}>
            Clear filters
          </Button>
        </div>
      ) : orders.data.total === 0 ? (
        <EmptyState icon={ClipboardList} title="No orders found">
          {anyFilter ? 'No order matches these filters.' : 'No orders yet.'}
        </EmptyState>
      ) : (
        <div className={`space-y-4 ${orders.isPlaceholderData ? 'opacity-60' : ''}`}>
          <p className="text-sm text-muted">
            {orders.data.total} order{orders.data.total === 1 ? '' : 's'}
          </p>
          {/* relative: keeps hidden labels inside the scroll box on phones */}
          <div className="relative overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
                <tr>
                  {[
                    'Order',
                    'Placed',
                    'Customer',
                    'Slot',
                    'Destination',
                    'Total',
                    'Status',
                    'Rider',
                  ].map((h) => (
                    <th key={h} scope="col" className="px-3 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.data.data.map((o) => (
                  <tr
                    key={o.order_id}
                    onClick={() => navigate(`/admin/orders/${o.order_id}`)}
                    className="cursor-pointer hover:bg-canvas"
                  >
                    <td className="px-3 py-2">
                      <Link
                        to={`/admin/orders/${o.order_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-semibold text-brand hover:underline"
                      >
                        #{o.order_id}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-muted">{placedText(o.placed_at)}</td>
                    <td className="px-3 py-2">
                      <span className="block text-ink">{o.customer_name}</span>
                      <span className="block text-xs text-muted">{o.customer_email}</span>
                    </td>
                    <td className="px-3 py-2 text-ink">
                      {dayLabel(o.slot.date)}
                      <span className="block text-xs text-muted">
                        {timeRange(o.slot.start_time, o.slot.end_time)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-ink">{destination(o)}</td>
                    <td className="px-3 py-2 font-medium text-ink">{formatRs(o.total_amount)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={o.order_status} />
                    </td>
                    <td className="px-3 py-2 text-ink">{o.rider_name ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={orders.data.page}
            pageSize={orders.data.page_size}
            total={orders.data.total}
            onPage={(page) => update({ page })}
          />
        </div>
      )}
    </div>
  );
}
