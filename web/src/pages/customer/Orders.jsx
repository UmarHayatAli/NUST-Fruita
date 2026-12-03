// /orders (F23, spec 12.2): the customer's orders, newest first: number, date, delivery
// slot, items, total and a status badge. Each row opens the order page.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getOrders } from '../../api/orders.js';
import { formatRs } from '../../components/catalog/format.js';
import { Pagination } from '../../components/catalog/Pagination.jsx';
import { slotLabel } from '../../components/checkout/slotText.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

export const placedDate = (iso) =>
  new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso)
  );

export default function Orders() {
  const [page, setPage] = useState(1);
  const orders = useQuery({
    queryKey: ['orders', 'list', page],
    queryFn: () => getOrders(page),
    placeholderData: keepPreviousData,
  });

  if (orders.isPending) {
    return (
      <div className="mx-auto max-w-3xl space-y-3" role="status" aria-label="Loading your orders">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }
  if (orders.isError) {
    return (
      <div className="space-y-3">
        <Alert>{orders.error.message}</Alert>
        <Button variant="secondary" onClick={() => orders.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (orders.data.total === 0) {
    return (
      <EmptyState
        display
        icon={ReceiptText}
        title="No orders yet"
        action={
          <Link
            to="/shop"
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97]"
          >
            Browse fruit
          </Link>
        }
      >
        Your orders will appear here after checkout.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-display text-page text-ink">My orders</h1>
      <ul className="space-y-3" aria-label="Your orders">
        {orders.data.data.map((o) => (
          <li key={o.order_id}>
            <Link
              to={`/orders/${o.order_id}`}
              className="flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card hover:shadow-modal
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading font-semibold text-ink">Order #{o.order_id}</span>
                  <StatusBadge status={o.order_status} />
                </div>
                <p className="text-sm text-muted">
                  Placed {placedDate(o.placed_at)} · {o.item_count} item
                  {o.item_count === 1 ? '' : 's'}
                </p>
                <p className="text-sm text-muted">Delivery: {slotLabel(o.slot)}</p>
              </div>
              <span className="font-semibold text-ink">{formatRs(o.total_amount)}</span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <Pagination
        page={orders.data.page}
        pageSize={orders.data.page_size}
        total={orders.data.total}
        onPage={(p) => {
          setPage(p);
          window.scrollTo({ top: 0 });
        }}
      />
    </div>
  );
}
