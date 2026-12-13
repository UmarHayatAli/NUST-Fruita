// /orders/:id (F23, F24, F25, spec 12.2): items, address, WhatsApp, slot, payment status,
// the rider's first name once claimed, a vertical timeline, and while OUT_FOR_DELIVERY a
// large card with the 4-digit delivery code. The page updates by itself
// (live updates; every 20 seconds if those fail) until DELIVERED or CANCELLED. Cancel is offered while PLACED or CONFIRMED.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, PackageX } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { cancelOrder, getOrder } from '../../api/orders.js';
import { addressLine } from '../../components/address/addressText.js';
import { formatQty, formatRs } from '../../components/catalog/format.js';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { toneFor } from '../../components/catalog/tones.js';
import { slotLabel } from '../../components/checkout/slotText.js';
import { DeliveryCodeCard } from '../../components/orders/DeliveryCodeCard.jsx';
import { ReviewItem } from '../../components/orders/ReviewItem.jsx';
import { OrderTimeline } from '../../components/orders/OrderTimeline.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { placedDate } from '../../components/orders/placedDate.js';

const POLL_MS = 20_000;

export default function OrderDetail() {
  const { id } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const validId = /^\d+$/.test(id);

  const order = useQuery({
    queryKey: ['orders', 'detail', id],
    queryFn: () => getOrder(id),
    enabled: validId,
    retry: (count, err) => err.status !== 404 && count < 2,
    // F24: keep checking while the order can still change.
    refetchInterval: (query) => (query.state.data?.is_final ? false : POLL_MS),
  });
  const cancel = useMutation({
    mutationFn: () => cancelOrder(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['orders', 'detail', id], updated);
      queryClient.invalidateQueries({ queryKey: ['orders', 'list'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] }); // stock went back
      setConfirming(false);
    },
  });

  if (!validId || order.error?.status === 404) {
    return (
      <EmptyState
        display
        icon={PackageX}
        title="Order not found"
        action={
          <Link to="/orders" className="font-medium text-brand hover:underline">
            Back to my orders
          </Link>
        }
      />
    );
  }
  if (order.isPending) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" role="status" aria-label="Loading order">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (order.isError) return <Alert>{order.error.message}</Alert>;

  const o = order.data;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        to="/orders"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My orders
      </Link>

      {location.state?.placed && o.order_status === 'PLACED' && (
        <Alert type="success">
          Order placed! The store will confirm it soon, and your rider will message you on WhatsApp
          ({o.whatsapp_number}).
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-page text-ink">Order #{o.order_id}</h1>
          <p className="text-sm text-muted">Placed {placedDate(o.placed_at)}</p>
        </div>
        <StatusBadge status={o.order_status} className="px-3 py-1 text-sm" />
      </div>

      {o.delivery_code && (
        <DeliveryCodeCard code={o.delivery_code} riderName={o.rider_first_name} />
      )}

      <div className="grid gap-5 md:grid-cols-[1fr_280px] md:items-start">
        <div className="space-y-5">
          <Card className="space-y-3">
            <h2 className="font-heading text-lg font-bold text-ink">Items</h2>
            <ul className="divide-y divide-line">
              {o.items.map((i) => (
                <li key={i.order_item_id} className="flex flex-wrap items-center gap-3 py-3">
                  <span
                    className="shrink-0 rounded-input"
                    style={{ backgroundColor: toneFor(i).soft }}
                  >
                    <ProductImage src={i.image_url} alt="" className="h-14 w-14 p-1" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/product/${i.product_id}`}
                      className="font-medium text-ink hover:text-brand-dark hover:underline"
                    >
                      {i.product_name}
                    </Link>
                    <p className="text-sm text-muted">
                      {formatQty(i.quantity, i.unit)} × {formatRs(i.unit_price)}
                    </p>
                  </div>
                  <span className="font-medium text-ink">{formatRs(i.line_total)}</span>
                  {o.order_status === 'DELIVERED' && (
                    <div className="w-full">
                      <ReviewItem item={i} orderId={o.order_id} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t border-line pt-3 font-semibold text-ink">
              <span>Total (no delivery fee)</span>
              <span>{formatRs(o.total_amount)}</span>
            </div>
          </Card>

          <Card>
            <dl className="grid gap-3 text-sm sm:grid-cols-[140px_1fr]">
              <dt className="text-muted">Deliver to</dt>
              <dd className="text-ink">
                {addressLine(o)}
                {o.landmark && <span className="block text-muted">Landmark: {o.landmark}</span>}
              </dd>
              <dt className="text-muted">WhatsApp</dt>
              <dd className="text-ink">{o.whatsapp_number}</dd>
              <dt className="text-muted">Delivery slot</dt>
              <dd className="text-ink">
                {slotLabel(o.slot)}
                {o.slot_changes.map((c) => (
                  <span key={c.changed_at + c.from.date} className="block text-muted">
                    Moved by the store on {placedDate(c.changed_at)} (it was {slotLabel(c.from)})
                    {c.reason && <span className="block">Reason: {c.reason}</span>}
                  </span>
                ))}
              </dd>
              {o.customer_note && (
                <>
                  <dt className="text-muted">Note</dt>
                  <dd className="text-ink">{o.customer_note}</dd>
                </>
              )}
              <dt className="text-muted">Payment</dt>
              <dd className="flex items-center gap-2 text-ink">
                Cash on delivery <StatusBadge status={o.payment_status} />
              </dd>
              {o.rider_first_name && (
                <>
                  <dt className="text-muted">Rider</dt>
                  <dd className="text-ink">{o.rider_first_name}</dd>
                </>
              )}
            </dl>
          </Card>
        </div>

        <Card className="space-y-4">
          <h2 className="font-heading text-lg font-bold text-ink">Progress</h2>
          <OrderTimeline history={o.history} status={o.order_status} />
          {!o.is_final && <p className="text-xs text-muted">This page updates by itself.</p>}
          {o.can_cancel && (
            <Button
              variant="secondary"
              className="w-full text-danger"
              onClick={() => setConfirming(true)}
            >
              Cancel order
            </Button>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirming}
        title={`Cancel order #${o.order_id}?`}
        confirmLabel="Yes, cancel it"
        danger
        loading={cancel.isPending}
        error={cancel.error?.message}
        onConfirm={() => cancel.mutate()}
        onCancel={() => {
          cancel.reset();
          setConfirming(false);
        }}
      >
        The fruit goes back to the shop and you will not be charged. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
