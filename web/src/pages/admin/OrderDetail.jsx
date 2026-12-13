// /admin/orders/:id (F47, spec 12.2): everything about one order, every delivery attempt,
// the history with names, and only the action buttons that are valid now (Confirm, Pack,
// Assign a rider, take it away from one, Reschedule, Cancel, Complete without code). The page
// updates by itself (live updates; every 20 seconds if those fail). The server returns the
// valid actions and checks them again, so a page left open never makes a wrong change.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, KeyRound, MessageCircle, PackageX, Phone } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  adminCancelOrder,
  adminCompleteOrder,
  assignRider,
  getAdminOrder,
  getAdminRiders,
  getAdminSlots,
  rescheduleOrder,
  setOrderStatus,
} from '../../api/admin.js';
import { addressLine } from '../../components/address/addressText.js';
import { formatQty, formatRs } from '../../components/catalog/format.js';
import { slotLabel } from '../../components/checkout/slotText.js';
import { telLink, waLink } from '../../components/orders/contact.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Select, Textarea } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge, statusLabel } from '../../components/ui/StatusBadge.jsx';

const when = (iso) =>
  iso
    ? new Intl.DateTimeFormat('en-PK', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(iso))
    : '—';

const ROLE = { ADMIN: 'admin', RIDER: 'rider', CUSTOMER: 'customer' };

export default function OrderDetail() {
  const { id } = useParams();
  const validId = /^\d+$/.test(id);
  const order = useQuery({
    queryKey: ['admin', 'order', id],
    queryFn: () => getAdminOrder(id),
    enabled: validId,
    retry: (count, err) => err.status !== 404 && count < 2,
    refetchInterval: 20_000,
  });

  if (!validId || order.error?.status === 404) {
    return (
      <EmptyState
        icon={PackageX}
        title="Order not found"
        action={
          <Link to="/admin/orders" className="font-medium text-brand hover:underline">
            Back to orders
          </Link>
        }
      />
    );
  }
  if (order.isPending) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading order">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (order.isError) return <Alert>{order.error.message}</Alert>;
  return <OrderView order={order.data} />;
}

function OrderView({ order: o }) {
  const failed = o.needs_action ? o.deliveries[o.deliveries.length - 1] : null;
  return (
    <div className="space-y-5">
      <Link
        to="/admin/orders"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All orders
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-3xl font-bold text-ink">Order #{o.order_id}</h1>
        <StatusBadge status={o.order_status} className="px-3 py-1 text-sm" />
        <span className="text-sm text-muted">Placed {when(o.placed_at)}</span>
      </div>

      {failed && (
        <div
          role="status"
          className="flex gap-2 rounded-card border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            The last delivery failed ({failed.rider_name}: “{failed.failure_reason}”). Assign
            another rider or move the order to another slot.
          </p>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_360px] xl:items-start">
        {/* min-w-0: lets this column shrink on phones; wide tables scroll inside their box */}
        <div className="min-w-0 space-y-5">
          <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
            <Card className="space-y-2 text-sm">
              <h2 className="font-heading text-lg font-bold text-ink">Customer</h2>
              <p className="font-medium text-ink">{o.customer_name}</p>
              <p className="text-muted">{o.customer_email}</p>
              <p className="flex flex-wrap gap-3">
                <a
                  href={telLink(o.customer_phone)}
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" /> {o.customer_phone}
                </a>
                <a
                  href={waLink(o.whatsapp_number)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp{' '}
                  {o.whatsapp_number}
                </a>
              </p>
              {o.customer_status === 'BLOCKED' && (
                <p className="flex items-center gap-2 text-danger">
                  <StatusBadge status="BLOCKED" /> The account of this customer is blocked.
                </p>
              )}
            </Card>
            <Card className="space-y-2 text-sm">
              <h2 className="font-heading text-lg font-bold text-ink">Delivery</h2>
              <p className="text-ink">{addressLine(o)}</p>
              {o.landmark && <p className="text-muted">Landmark: {o.landmark}</p>}
              <p className="text-ink">Slot: {slotLabel(o.slot)}</p>
              {o.customer_note && <p className="text-muted">Note: “{o.customer_note}”</p>}
              <p className="flex flex-wrap items-center gap-2 text-ink">
                Payment: {formatRs(o.payment_amount)} cash <StatusBadge status={o.payment_status} />
              </p>
              {o.collected_by_name && (
                <p className="text-muted">
                  Collected by {o.collected_by_name}, {when(o.collected_at)}
                </p>
              )}
            </Card>
          </div>

          {o.delivery_code && (
            <Card className="flex items-center gap-3 border-accent bg-accent-soft text-sm">
              <KeyRound className="h-5 w-5 text-ink" aria-hidden="true" />
              <p className="text-ink">
                Delivery code{' '}
                <span className="font-heading text-lg font-bold tracking-widest">
                  {o.delivery_code}
                </span>{' '}
                — the customer gives it to the rider. Wrong attempts so far:{' '}
                {o.deliveries.find((d) => d.delivery_status === 'PICKED_UP')?.code_attempts ?? 0} of
                5.
              </p>
            </Card>
          )}

          <Card className="space-y-3">
            <h2 className="font-heading text-lg font-bold text-ink">Items</h2>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="py-2">
                    Fruit
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Amount
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Price
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.items.map((i) => (
                  <tr key={i.order_item_id}>
                    <td className="py-2 text-ink">{i.product_name}</td>
                    <td className="py-2 text-right text-ink">{formatQty(i.quantity, i.unit)}</td>
                    <td className="py-2 text-right text-muted">{formatRs(i.unit_price)}</td>
                    <td className="py-2 text-right text-ink">{formatRs(i.line_total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-line font-semibold">
                  <td className="pt-2 text-ink" colSpan={3}>
                    Total
                  </td>
                  <td className="pt-2 text-right text-ink">{formatRs(o.total_amount)}</td>
                </tr>
              </tfoot>
            </table>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-heading text-lg font-bold text-ink">Delivery attempts</h2>
            {o.deliveries.length === 0 ? (
              <p className="text-sm text-muted">No rider yet.</p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-muted">
                    <tr>
                      {['Rider', 'Status', 'Assigned', 'Picked up', 'Delivered', 'Notes'].map(
                        (h) => (
                          <th key={h} scope="col" className="py-2 pr-3">
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {o.deliveries.map((d) => (
                      <tr key={d.delivery_id}>
                        <td className="py-2 pr-3 text-ink">{d.rider_name}</td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={d.delivery_status} />
                        </td>
                        <td className="py-2 pr-3 text-muted">{when(d.assigned_at)}</td>
                        <td className="py-2 pr-3 text-muted">{when(d.picked_up_at)}</td>
                        <td className="py-2 pr-3 text-muted">{when(d.delivered_at)}</td>
                        <td className="py-2 pr-3 text-muted">
                          {d.failure_reason && (
                            <span className="text-danger">Failed: {d.failure_reason}</span>
                          )}
                          {d.override_reason && (
                            <span>Completed by admin: {d.override_reason}</span>
                          )}
                          {d.code_attempts > 0 && !d.override_reason && (
                            <span className="block">{d.code_attempts} wrong code attempt(s)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="font-heading text-lg font-bold text-ink">History</h2>
            <ol className="space-y-2 text-sm">
              {o.history.map((h, i) => (
                <li key={i} className="flex flex-wrap gap-x-2">
                  <span className="font-medium text-ink">{statusLabel(h.status)}</span>
                  <span className="text-muted">
                    by {h.changed_by_name} ({ROLE[h.changed_by_role] ?? h.changed_by_role}) ·{' '}
                    {when(h.changed_at)}
                  </span>
                </li>
              ))}
              {o.slot_changes.map((c, i) => (
                <li key={`slot-${i}`} className="flex flex-wrap gap-x-2">
                  <span className="font-medium text-ink">Moved to another slot</span>
                  <span className="text-muted">
                    from {slotLabel(c.from)} to {slotLabel(c.to)} by {c.changed_by_name} ·{' '}
                    {when(c.changed_at)}
                    {c.reason && (
                      <span className="block">
                        Reason: {c.reason} ({c.seen_at ? 'seen by the customer' : 'not seen yet'})
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <Actions order={o} />
      </div>
    </div>
  );
}

// The actions panel: only what is valid for the order right now.
function Actions({ order: o }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [reason, setReason] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [slotId, setSlotId] = useState('');

  const active = o.deliveries.find((d) => ['ASSIGNED', 'PICKED_UP'].includes(d.delivery_status));
  const riders = useQuery({
    queryKey: ['admin', 'riders'],
    queryFn: getAdminRiders,
    enabled: o.can_assign,
  });
  const slots = useQuery({
    queryKey: ['admin', 'slots'],
    queryFn: () => getAdminSlots(),
    enabled: o.can_reschedule,
  });

  const act = useMutation({
    mutationFn: ({ run }) => run(),
    onSuccess: (updated, { message }) => {
      queryClient.setQueryData(['admin', 'order', String(o.order_id)], updated);
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'alerts'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'riders'] });
      setError(null);
      setDone(message);
      setConfirmCancel(false);
      setCompleting(false);
      setReason('');
      setSlotId('');
      setMoveReason('');
    },
    onError: (err) => {
      setDone(null);
      setError(err.message);
      // Refused because something changed meanwhile: show the order as it is now.
      queryClient.invalidateQueries({ queryKey: ['admin', 'order', String(o.order_id)] });
    },
  });
  const run = (fn, message) => act.mutate({ run: fn, message });
  const busy = act.isPending;

  const availableRiders = (riders.data ?? []).filter(
    (r) => r.status === 'ACTIVE' && r.is_available && r.rider_id !== active?.rider_id
  );
  const slotLocked =
    !o.can_reschedule && !active && ['PLACED', 'CONFIRMED', 'PACKED'].includes(o.order_status);
  const openSlots = (slots.data ?? []).filter(
    (s) => s.is_active && s.is_future && s.remaining > 0 && s.slot_id !== o.slot_id
  );
  const nothing =
    !o.can_confirm &&
    !o.can_pack &&
    !o.can_assign &&
    !o.can_reschedule &&
    !o.can_cancel &&
    !o.can_admin_complete;

  return (
    <Card className="space-y-4 xl:sticky xl:top-4">
      <h2 className="font-heading text-lg font-bold text-ink">Actions</h2>
      {done && <Alert type="success">{done}</Alert>}
      <Alert>{error}</Alert>

      {nothing && (
        <p className="text-sm text-muted">
          {o.order_status === 'DELIVERED' || o.order_status === 'CANCELLED'
            ? 'This order is finished. Nothing more to do.'
            : 'Nothing to do right now.'}
        </p>
      )}

      {o.can_confirm && (
        <Button
          className="w-full"
          loading={busy}
          onClick={() => run(() => setOrderStatus(o.order_id, 'CONFIRMED'), 'Order confirmed.')}
        >
          Confirm order
        </Button>
      )}
      {o.can_pack && (
        <Button
          className="w-full"
          loading={busy}
          onClick={() => run(() => setOrderStatus(o.order_id, 'PACKED'), 'Order packed.')}
        >
          Mark as packed
        </Button>
      )}

      {o.can_assign && (
        // The key starts the form afresh when the order gets another rider or loses one.
        <RiderActions
          key={active?.delivery_id ?? 'none'}
          active={active}
          riders={availableRiders}
          busy={busy}
          onAssign={(riderId) =>
            run(
              () => assignRider(o.order_id, riderId, active?.delivery_id ?? null),
              'Rider assigned.'
            )
          }
        />
      )}

      {o.can_reschedule && (
        <form
          className="space-y-2 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!slotId) return;
            if (moveReason.trim().length < 5) {
              setError('Give the customer a reason of at least 5 characters.');
              return;
            }
            run(
              () => rescheduleOrder(o.order_id, Number(slotId), moveReason.trim()),
              'Moved to the new slot. The customer gets a notification with your reason.'
            );
          }}
        >
          <Select
            label="Move to another slot"
            value={slotId}
            onChange={(e) => setSlotId(e.target.value)}
          >
            <option value="">Choose a slot</option>
            {openSlots.map((s) => (
              <option key={s.slot_id} value={s.slot_id}>
                {slotLabel(s)} · {s.remaining} left
              </option>
            ))}
          </Select>
          <Textarea
            label="Reason (the customer sees this)"
            rows={2}
            maxLength={200}
            value={moveReason}
            onChange={(e) => setMoveReason(e.target.value)}
            placeholder="For example: the rider could not reach you in time"
          />
          <Button
            type="submit"
            variant="secondary"
            className="w-full"
            disabled={!slotId || !moveReason.trim()}
            loading={busy}
          >
            Reschedule
          </Button>
        </form>
      )}

      {slotLocked && (
        <p className="border-t border-line pt-4 text-sm text-muted">
          Slot: {slotLabel(o.slot)}, chosen by the customer. You can change it only if a delivery
          fails, or the slot has started or is switched off.
        </p>
      )}

      {o.can_admin_complete && (
        <div className="space-y-2 border-t border-line pt-4">
          <p className="text-sm text-muted">
            If the rider cannot enter the code (for example after 5 wrong tries), you can complete
            the delivery with a written reason. The cash is recorded as collected by the rider.
          </p>
          <Button variant="secondary" className="w-full" onClick={() => setCompleting(true)}>
            Complete without code…
          </Button>
        </div>
      )}

      {o.can_cancel && (
        <div className="border-t border-line pt-4">
          <Button
            variant="secondary"
            className="w-full text-danger"
            onClick={() => setConfirmCancel(true)}
          >
            Cancel order
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmCancel}
        title={`Cancel order #${o.order_id}?`}
        confirmLabel="Yes, cancel it"
        danger
        loading={busy}
        error={confirmCancel ? error : null}
        onConfirm={() => run(() => adminCancelOrder(o.order_id), 'Order cancelled.')}
        onCancel={() => setConfirmCancel(false)}
      >
        The stock goes back to the shop and the payment is cancelled. This cannot be undone.
      </ConfirmDialog>

      <ConfirmDialog
        open={completing}
        title="Complete without the code"
        confirmLabel="Mark as delivered"
        loading={busy}
        error={completing ? error : null}
        onConfirm={() => {
          if (reason.trim().length < 10) {
            setError('Give a reason of at least 10 characters.');
            return;
          }
          run(() => adminCompleteOrder(o.order_id, reason.trim()), 'Marked as delivered.');
        }}
        onCancel={() => {
          setCompleting(false);
          setError(null);
        }}
      >
        <Textarea
          label="Reason (at least 10 characters)"
          rows={3}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Customer confirmed on the phone that the fruit arrived"
        />
      </ConfirmDialog>
    </Card>
  );
}

// Nobody has the order: choose a rider. A rider has it (before pickup): say who, and offer to
// take it away, which must be confirmed before another rider can be chosen.
function RiderActions({ active, riders, busy, onAssign }) {
  const [riderId, setRiderId] = useState('');
  const [asking, setAsking] = useState(false);
  const [choosing, setChoosing] = useState(!active);

  if (!choosing) {
    return (
      <div className="space-y-2 border-t border-line pt-4">
        <p className="font-medium text-ink">Claimed by {active.rider_name}</p>
        <p className="text-sm text-muted">Waiting for pickup. You do not need to do anything.</p>
        <Button variant="secondary" className="w-full" onClick={() => setAsking(true)}>
          Take away from this rider…
        </Button>
        <ConfirmDialog
          open={asking}
          title={`Take the order away from ${active.rider_name}?`}
          confirmLabel="Choose another rider"
          danger
          onConfirm={() => {
            setAsking(false);
            setChoosing(true);
          }}
          onCancel={() => setAsking(false)}
        >
          Do this only if this rider cannot deliver it. The order stays with {active.rider_name}{' '}
          until you assign another rider.
        </ConfirmDialog>
      </div>
    );
  }
  return (
    <form
      className="space-y-2 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (riderId) onAssign(Number(riderId));
      }}
    >
      <Select
        label={active ? `Give it to another rider (now: ${active.rider_name})` : 'Assign a rider'}
        value={riderId}
        onChange={(e) => setRiderId(e.target.value)}
        hint="Only available riders are listed."
      >
        <option value="">Choose a rider</option>
        {riders.map((r) => (
          <option key={r.rider_id} value={r.rider_id}>
            {r.full_name} · {r.open_deliveries} open
          </option>
        ))}
      </Select>
      <Button
        type="submit"
        variant="secondary"
        className="w-full"
        disabled={!riderId}
        loading={busy}
      >
        {active ? 'Reassign' : 'Assign'}
      </Button>
      {active && (
        <Button variant="ghost" className="w-full" onClick={() => setChoosing(false)}>
          Keep {active.rider_name}
        </Button>
      )}
    </form>
  );
}
