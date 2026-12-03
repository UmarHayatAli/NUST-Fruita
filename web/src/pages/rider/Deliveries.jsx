// /rider/deliveries (F33, F34, F36, spec 12.2): tabs Active / Done. An active card shows the
// customer, WhatsApp and call buttons, the full address, note, items and cash to collect,
// with buttons by state: Assigned -> Picked up; Picked up -> Enter code or Mark failed.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Bike, MessageCircle, Phone } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { failDelivery, getDeliveries, pickUp } from '../../api/rider.js';
import { addressLine } from '../../components/address/addressText.js';
import { formatQty, formatRs } from '../../components/catalog/format.js';
import { slotLabel } from '../../components/checkout/slotText.js';
import { telLink, waLink } from '../../components/orders/contact.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Textarea } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

const linkButton = `inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-card border border-line
  bg-surface px-4 font-medium text-ink hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`;

const when = (iso) =>
  new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso)
  );

export default function Deliveries() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'done' ? 'done' : 'active';
  const deliveries = useQuery({
    queryKey: ['rider', 'deliveries', tab],
    queryFn: () => getDeliveries(tab),
    refetchInterval: tab === 'active' ? 30_000 : false,
    refetchOnWindowFocus: 'always',
  });

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-2xl font-bold text-ink">My deliveries</h1>
      {location.state?.notice && <Alert type="success">{location.state.notice}</Alert>}

      <div className="flex gap-2" role="group" aria-label="Show">
        {[
          ['active', 'Active'],
          ['done', 'Done'],
        ].map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? 'primary' : 'secondary'}
            aria-pressed={tab === key}
            className="flex-1"
            onClick={() => setParams(key === 'done' ? { tab: 'done' } : {})}
          >
            {label}
          </Button>
        ))}
      </div>

      {deliveries.isPending ? (
        <div className="space-y-3" role="status" aria-label="Loading deliveries">
          <Skeleton className="h-48 w-full" />
        </div>
      ) : deliveries.isError ? (
        <div className="space-y-3">
          <Alert>{deliveries.error.message}</Alert>
          <Button variant="secondary" onClick={() => deliveries.refetch()}>
            Try again
          </Button>
        </div>
      ) : deliveries.data.length === 0 ? (
        <EmptyState
          icon={Bike}
          title={tab === 'active' ? 'No active deliveries' : 'Nothing delivered yet'}
          action={
            <Link to="/rider" className="font-medium text-brand hover:underline">
              See available orders
            </Link>
          }
        />
      ) : (
        <ul className="space-y-4" aria-label={tab === 'active' ? 'Active deliveries' : 'Done'}>
          {deliveries.data.map((d) => (
            <li key={d.delivery_id}>
              {tab === 'active' ? <ActiveCard delivery={d} /> : <DoneCard delivery={d} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DoneCard({ delivery: d }) {
  return (
    <Card className="space-y-1 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-heading font-semibold text-ink">Order #{d.order_id}</span>
        <StatusBadge status={d.delivery_status} />
      </div>
      <p className="text-muted">{slotLabel(d.slot)}</p>
      {d.delivered_at && (
        <p className="text-ink">
          Delivered {when(d.delivered_at)} · {formatRs(d.total_amount)} collected
        </p>
      )}
      {d.failure_reason && <p className="text-danger">Failed: {d.failure_reason}</p>}
    </Card>
  );
}

function ActiveCard({ delivery: d }) {
  const queryClient = useQueryClient();
  const [failing, setFailing] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['rider'] });

  // If the admin changed the delivery meanwhile, the list is refreshed along with the error.
  const pick = useMutation({ mutationFn: () => pickUp(d.delivery_id), onSettled: refresh });
  const fail = useMutation({
    mutationFn: () => failDelivery(d.delivery_id, reason.trim()),
    onSuccess: () => {
      setFailing(false);
      refresh();
    },
  });

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-heading font-semibold text-ink">Order #{d.order_id}</span>
        <StatusBadge status={d.delivery_status} />
      </div>
      <div className="space-y-1 text-sm">
        <p className="text-base font-medium text-ink">{d.customer_name}</p>
        <p className="text-ink">{addressLine(d)}</p>
        {d.landmark && <p className="text-muted">Landmark: {d.landmark}</p>}
        {d.customer_note && <p className="text-muted">Note: “{d.customer_note}”</p>}
        <p className="text-ink">Slot: {slotLabel(d.slot)}</p>
      </div>
      <ul className="text-sm text-ink" aria-label="Items">
        {d.items.map((i) => (
          <li key={i.product_name}>
            {formatQty(i.quantity, i.unit)} {i.product_name}
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2 rounded-input bg-accent-soft p-3 font-semibold text-ink">
        <Banknote className="h-5 w-5" aria-hidden="true" /> Collect {formatRs(d.total_amount)} cash
      </p>
      <div className="flex flex-wrap gap-2">
        <a href={waLink(d.whatsapp_number)} target="_blank" rel="noreferrer" className={linkButton}>
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> WhatsApp
        </a>
        <a href={telLink(d.customer_phone)} className={linkButton}>
          <Phone className="h-5 w-5" aria-hidden="true" /> Call
        </a>
      </div>

      <Alert>{pick.error?.message}</Alert>
      {d.delivery_status === 'ASSIGNED' ? (
        <Button className="w-full" loading={pick.isPending} onClick={() => pick.mutate()}>
          Picked up
        </Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/rider/deliveries/${d.delivery_id}/complete`}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-brand px-4 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97]
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Enter code
          </Link>
          <Button
            variant="secondary"
            className="flex-1 text-danger"
            onClick={() => setFailing(true)}
          >
            Mark failed
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={failing}
        title={`Could not deliver order #${d.order_id}?`}
        confirmLabel="Mark failed"
        danger
        loading={fail.isPending}
        error={reasonError ?? fail.error?.message}
        onConfirm={() => {
          if (reason.trim().length < 5) {
            setReasonError('Give a reason of at least 5 characters.');
            return;
          }
          setReasonError(null);
          fail.mutate();
        }}
        onCancel={() => {
          setFailing(false);
          setReasonError(null);
          fail.reset();
        }}
      >
        <p className="mb-3">
          The order goes back to the store list and the admin is told. Keep the fruit safe until the
          store contacts you.
        </p>
        <Textarea
          label="Reason"
          rows={3}
          maxLength={200}
          placeholder="e.g. Customer not answering the phone"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </Card>
  );
}
