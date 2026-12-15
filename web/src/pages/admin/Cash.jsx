// /admin/cash (D84): how much cash each rider holds, and receiving it. The rider brings all the
// cash at once; the admin counts it and presses Received. The server saves the handover only if
// the amount is still exactly what the admin saw, so a delivery made meanwhile is never missed.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, ChevronDown, ChevronUp, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getCash, getRiderCash, receiveRiderCash } from '../../api/admin.js';
import { formatRs } from '../../components/catalog/format.js';
import { waLink } from '../../components/orders/contact.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

const when = (iso) =>
  new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso)
  );
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Cash() {
  const queryClient = useQueryClient();
  const cash = useQuery({ queryKey: ['admin', 'cash'], queryFn: getCash, refetchInterval: 60_000 });
  const [rider, setRider] = useState(null); // the rider in the dialog
  const [notice, setNotice] = useState(null);
  const receive = useMutation({
    mutationFn: (r) => receiveRiderCash(r.rider_id, r.holding_amount),
    onSuccess: (h, r) => {
      setNotice(
        `Received ${formatRs(h.amount)} from ${r.rider_name} for ${plural(h.orders_count, 'order')}.`
      );
      setRider(null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });
  const ask = (r) => {
    receive.reset();
    setNotice(null);
    setRider(r);
  };

  if (cash.isPending) return <Skeleton className="h-64 w-full" />;
  if (cash.isError) return <Alert>{cash.error.message}</Alert>;
  const { riders, received_today: today, recent } = cash.data;
  const holding = riders.filter((r) => Number(r.holding_amount) > 0);
  const total = holding.reduce((a, r) => a + Number(r.holding_amount), 0);

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-bold text-ink">Cash with riders</h1>
        <p className="mt-1 text-muted">
          Riders collect cash at the door. When a rider brings it, count it and press Received. A
          rider always hands over everything they hold.
        </p>
      </div>
      <Alert type="success">{notice}</Alert>

      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ['Riders are holding', formatRs(total)],
          ['Riders holding cash', holding.length],
          ['Received today', `${formatRs(today.amount)}`],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-heading text-2xl font-bold text-ink">{value}</dd>
          </Card>
        ))}
      </dl>

      <section aria-labelledby="riders-title" className="space-y-3">
        <h2 id="riders-title" className="font-heading text-lg font-bold text-ink">
          Riders
        </h2>
        <ul className="space-y-3">
          {riders.map((r) => (
            <li key={r.rider_id}>
              <RiderCard rider={r} onReceive={() => ask(r)} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="history-title" className="space-y-3">
        <h2 id="history-title" className="font-heading text-lg font-bold text-ink">
          Received in the last 30 days
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">Nothing received yet.</p>
        ) : (
          <Card className="overflow-x-auto !p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  {['When', 'Rider', 'Orders', 'Amount', 'Received by'].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recent.map((h) => (
                  <tr key={h.handover_id}>
                    <td className="whitespace-nowrap px-4 py-3">{when(h.received_at)}</td>
                    <td className="px-4 py-3">{h.rider_name}</td>
                    <td className="px-4 py-3">{h.orders_count}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">
                      {formatRs(h.amount)}
                    </td>
                    <td className="px-4 py-3">{h.received_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(rider)}
        title={`Received ${formatRs(rider?.holding_amount ?? 0)} from ${rider?.rider_name}?`}
        confirmLabel="Yes, received"
        loading={receive.isPending}
        error={receive.error?.message}
        onConfirm={() => receive.mutate(rider)}
        onCancel={() => setRider(null)}
      >
        Count the cash first. It must be exactly {formatRs(rider?.holding_amount ?? 0)}, for{' '}
        {plural(rider?.holding_orders ?? 0, 'order')}. If it is less, do not confirm: sort it out
        with the rider first.
      </ConfirmDialog>
    </div>
  );
}

function RiderCard({ rider: r, onReceive }) {
  const [open, setOpen] = useState(false);
  const detail = useQuery({
    queryKey: ['admin', 'cash', r.rider_id],
    queryFn: () => getRiderCash(r.rider_id),
    enabled: open,
  });
  const holds = Number(r.holding_amount) > 0;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">{r.rider_name}</span>
            {r.account_status === 'BLOCKED' && <StatusBadge status="BLOCKED" />}
            {r.held_overnight && (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                Held since{' '}
                {new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' }).format(
                  new Date(r.holding_since)
                )}
              </span>
            )}
          </div>
          <a
            href={waLink(r.phone)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {r.phone}
          </a>
          <p className="text-sm text-muted">
            Collected {formatRs(r.collected_total)} in total, handed over{' '}
            {formatRs(r.handed_over_total)}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Holding now</p>
          <p className={`font-heading text-3xl font-bold ${holds ? 'text-ink' : 'text-muted'}`}>
            {formatRs(r.holding_amount)}
          </p>
          {holds && <p className="text-sm text-muted">{plural(r.holding_orders, 'order')}</p>}
        </div>
      </div>
      {holds && (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={onReceive}>
            <Banknote className="h-4 w-4" aria-hidden="true" />
            Received
          </Button>
          <Button variant="secondary" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            Which orders
          </Button>
        </div>
      )}
      {open && holds && (
        <div className="mt-4">
          {detail.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : detail.isError ? (
            <Alert>{detail.error.message}</Alert>
          ) : (
            <ul className="divide-y divide-line rounded-card border border-line text-sm">
              {detail.data.held.map((p) => (
                <li key={p.order_id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                  <Link
                    to={`/admin/orders/${p.order_id}`}
                    className="font-medium text-brand hover:underline"
                  >
                    Order #{p.order_id}
                  </Link>
                  <span className="text-muted">collected {when(p.collected_at)}</span>
                  <span className="font-semibold">{formatRs(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
