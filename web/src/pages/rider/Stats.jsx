// /rider/stats (F52, spec 12.2): the rider's own deliveries, failures and cash collected for
// a date range (both dates optional).
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getRiderStats } from '../../api/rider.js';
import { formatRs } from '../../components/catalog/format.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

export default function Stats() {
  const [range, setRange] = useState({ from: '', to: '' });
  const wrongOrder = range.from && range.to && range.from > range.to;
  const stats = useQuery({
    queryKey: ['rider', 'stats', range],
    queryFn: () => getRiderStats(range),
    enabled: !wrongOrder,
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-2xl font-bold text-ink">My stats</h1>
      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
        <Input
          label="From"
          type="date"
          value={range.from}
          onChange={(e) => setRange({ ...range, from: e.target.value })}
        />
        <Input
          label="To"
          type="date"
          value={range.to}
          onChange={(e) => setRange({ ...range, to: e.target.value })}
        />
      </div>
      {wrongOrder ? (
        <Alert>“To” must be on or after “From”.</Alert>
      ) : stats.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : stats.isError ? (
        <Alert>{stats.error.message}</Alert>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            ['Delivered', stats.data.delivered],
            ['Failed', stats.data.failed],
            ['Cash collected', formatRs(stats.data.cash_collected)],
          ].map(([label, value]) => (
            <Card key={label} className="p-4">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-heading text-2xl font-bold text-ink">{value}</dd>
            </Card>
          ))}
        </dl>
      )}
      <p className="text-sm text-muted">
        {range.from || range.to ? (
          <>
            For the chosen dates.{' '}
            <button
              type="button"
              className="min-h-11 font-medium text-brand hover:underline"
              onClick={() => setRange({ from: '', to: '' })}
            >
              Show my full history
            </button>
          </>
        ) : (
          'Your full history, since you started. Pick dates to see one day or a week.'
        )}
      </p>
    </div>
  );
}
