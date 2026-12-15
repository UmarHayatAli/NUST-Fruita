// /rider/cash (D84): the cash the rider holds now, what was handed over to the shop, and when.
import { useQuery } from '@tanstack/react-query';
import { getMyCash } from '../../api/rider.js';
import { formatRs } from '../../components/catalog/format.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const when = (iso) =>
  new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso)
  );
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Cash() {
  const cash = useQuery({
    queryKey: ['rider', 'cash'],
    queryFn: getMyCash,
    refetchInterval: 60_000,
  });
  if (cash.isPending) return <Skeleton className="h-48 w-full" />;
  if (cash.isError) return <Alert>{cash.error.message}</Alert>;
  const c = cash.data;
  const holds = Number(c.holding_amount) > 0;

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-2xl font-bold text-ink">My cash</h1>

      <Card className="p-5">
        <p className="text-sm text-muted">You are holding</p>
        <p className="font-heading text-4xl font-bold text-ink">{formatRs(c.holding_amount)}</p>
        <p className="mt-1 text-sm text-muted">
          {holds
            ? `From ${plural(c.holding_orders, 'order')}. Hand all of it to the shop; the admin marks it as received.`
            : 'You have handed everything over.'}
        </p>
        {holds && (
          <ul className="mt-4 divide-y divide-line rounded-card border border-line text-sm">
            {c.held.map((p) => (
              <li key={p.order_id} className="px-4 py-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">Order #{p.order_id}</span>
                  <span className="font-semibold">{formatRs(p.amount)}</span>
                </div>
                <p className="text-muted">Collected {when(p.collected_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ['Handed over today', formatRs(c.handed_over_today)],
          ['Handed over in total', formatRs(c.handed_over_total)],
          ['Collected in total', `${formatRs(c.collected_total)}`],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-heading text-xl font-bold text-ink">{value}</dd>
          </Card>
        ))}
      </dl>

      <section aria-labelledby="handovers-title" className="space-y-3">
        <h2 id="handovers-title" className="font-heading text-lg font-bold text-ink">
          Handed over
        </h2>
        {c.handovers.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet.</p>
        ) : (
          <Card className="!p-0">
            <ul className="divide-y divide-line text-sm">
              {c.handovers.map((h) => (
                <li
                  key={h.handover_id}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3"
                >
                  <span>{when(h.received_at)}</span>
                  <span className="font-semibold">{formatRs(h.amount)}</span>
                  <span className="w-full text-muted">
                    {plural(h.orders_count, 'order')}, received by {h.received_by_name}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
