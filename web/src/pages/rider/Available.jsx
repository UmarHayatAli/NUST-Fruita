// /rider (F32, spec 12.2): the availability switch, then the orders ready to be claimed,
// earliest slot first, with area, item count and cash. Refetches every 30 s and on focus.
// If another rider was faster, the rider sees "Already claimed" and the list refreshes.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { claimOrder, getAvailable, getRiderMe, setAvailability } from '../../api/rider.js';
import { formatRs } from '../../components/catalog/format.js';
import { slotLabel } from '../../components/checkout/slotText.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Toggle } from '../../components/ui/Toggle.jsx';

const area = (o) =>
  o.delivery_type === 'HOSTEL'
    ? [`${o.hostel_name} Hostel`, o.block_or_wing && `Block ${o.block_or_wing}`]
        .filter(Boolean)
        .join(', ')
    : o.area;

export default function Available() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState(null); // { type, text }
  const me = useQuery({ queryKey: ['rider', 'me'], queryFn: getRiderMe });
  const orders = useQuery({
    queryKey: ['rider', 'available'],
    queryFn: getAvailable,
    refetchInterval: 30_000,
    refetchOnWindowFocus: 'always',
  });

  const toggle = useMutation({
    mutationFn: setAvailability,
    onSuccess: (_data, value) => queryClient.setQueryData(['rider', 'me'], { is_available: value }),
    onError: (err) => setMessage({ type: 'error', text: err.message }),
  });
  const claim = useMutation({
    mutationFn: claimOrder,
    onSuccess: (_data, orderId) =>
      setMessage({ type: 'success', text: `Order #${orderId} is yours.`, link: true }),
    onError: (err) =>
      setMessage({
        type: 'error',
        text:
          err.code === 'ERR_ALREADY_CLAIMED'
            ? 'Already claimed by another rider. The list has been refreshed.'
            : err.message,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['rider'] }),
  });

  const available = me.data?.is_available;
  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-medium text-ink">Available for deliveries</p>
          <p className="text-sm text-muted">
            {available === false
              ? 'You are off duty and cannot claim orders.'
              : 'You can claim orders.'}
          </p>
        </div>
        {me.data && (
          <Toggle
            checked={available}
            label="Available for deliveries"
            disabled={toggle.isPending}
            onChange={(value) => toggle.mutate(value)}
          />
        )}
      </Card>

      <h1 className="font-heading text-2xl font-bold text-ink">Available orders</h1>
      {message && (
        <Alert type={message.type}>
          {message.text}{' '}
          {message.link && (
            <Link to="/rider/deliveries" className="font-medium underline">
              Go to my deliveries
            </Link>
          )}
        </Alert>
      )}

      {orders.isPending ? (
        <div className="space-y-3" role="status" aria-label="Loading orders">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : orders.isError ? (
        <div className="space-y-3">
          <Alert>{orders.error.message}</Alert>
          <Button variant="secondary" onClick={() => orders.refetch()}>
            Try again
          </Button>
        </div>
      ) : orders.data.length === 0 ? (
        <EmptyState icon={PackageCheck} title="No orders waiting">
          New orders appear here by themselves when the store has packed them.
        </EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Available orders">
          {orders.data.map((o) => (
            <li key={o.order_id}>
              <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-heading font-semibold text-ink">{slotLabel(o.slot)}</p>
                    <p className="flex items-center gap-1 text-ink">
                      <MapPin className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      {area(o)}
                    </p>
                    <p className="text-sm text-muted">
                      Order #{o.order_id} · {o.item_count} item{o.item_count === 1 ? '' : 's'}
                    </p>
                  </div>
                  <p className="text-right">
                    <span className="block text-xs text-muted">Cash to collect</span>
                    <span className="font-heading text-lg font-bold text-ink">
                      {formatRs(o.total_amount)}
                    </span>
                  </p>
                </div>
                <Button
                  className="w-full"
                  aria-label={`Claim order ${o.order_id}`}
                  disabled={available === false || claim.isPending}
                  loading={claim.isPending && claim.variables === o.order_id}
                  onClick={() => claim.mutate(o.order_id)}
                >
                  Claim
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
