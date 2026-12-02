// /admin/stats (F49, F52, spec 12.2): date range, and tabs Sales (daily / weekly / monthly),
// Top fruits, Hostels and Riders (with drill-down). The tab and range live in the URL.
import { useQuery } from '@tanstack/react-query';
import { ChartColumn } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getStats } from '../../api/admin.js';
import { BarFigure, ChartCard, LineFigure } from '../../components/admin/charts.jsx';
import { formatQty, formatRs } from '../../components/catalog/format.js';
import { dayLabel } from '../../components/checkout/slotText.js';
import { addDays, isDate, today } from '../../components/dates.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const TABS = { sales: 'Sales', fruits: 'Top fruits', hostels: 'Hostels', riders: 'Riders' };
const PERIODS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const orders = (n) => `${n} order${n === 1 ? '' : 's'}`;
const monthLabel = (month) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`)
  );

function Choice({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {Object.entries(options).map(([key, text]) => (
        <Button
          key={key}
          variant={key === value ? 'primary' : 'secondary'}
          aria-pressed={key === value}
          onClick={() => onChange(key)}
        >
          {text}
        </Button>
      ))}
    </div>
  );
}

// head: column titles; rows: arrays of cells. Numbers are right-aligned from column 2 on.
function Table({ head, rows, label }) {
  return (
    <div className="relative overflow-x-auto rounded-card border border-line bg-surface shadow-card">
      <table aria-label={label} className="w-full min-w-[420px] text-left text-sm tabular-nums">
        <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`px-3 py-3 ${i > 0 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td key={i} className={`px-3 py-2 text-ink ${i > 0 ? 'text-right' : ''}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Loads one statistic and shows the loading, error and empty states.
function Loaded({ path, range, isEmpty = (data) => data.length === 0, children }) {
  const query = useQuery({
    queryKey: ['admin', 'stats', path, range],
    queryFn: () => getStats(path, range),
  });
  if (query.isPending) return <Skeleton className="h-64 w-full" />;
  if (query.isError) return <Alert>{query.error.message}</Alert>;
  if (isEmpty(query.data)) {
    return (
      <EmptyState icon={ChartColumn} title="Nothing delivered in this range">
        Choose other dates to see numbers.
      </EmptyState>
    );
  }
  return children(query.data);
}

export default function Stats() {
  const [params, setParams] = useSearchParams();
  const tab = Object.hasOwn(TABS, params.get('tab')) ? params.get('tab') : 'sales';
  const to = isDate(params.get('to')) ? params.get('to') : today();
  const from = isDate(params.get('from')) ? params.get('from') : addDays(to, -29);
  const range = { from, to };
  const set = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-3xl font-bold text-ink">Statistics</h1>
      <div className="flex flex-wrap items-end gap-3">
        <Input
          label="From"
          type="date"
          value={from}
          onChange={(e) => set({ from: e.target.value })}
        />
        <Input label="To" type="date" value={to} onChange={(e) => set({ to: e.target.value })} />
        <Button variant="ghost" onClick={() => set({ from: '', to: '' })}>
          Last 30 days
        </Button>
      </div>
      <Choice label="Statistics" options={TABS} value={tab} onChange={(t) => set({ tab: t })} />
      {from > to ? (
        <Alert>“To” must be on or after “From”.</Alert>
      ) : (
        <>
          {tab === 'sales' && <Sales range={range} />}
          {tab === 'fruits' && <Fruits range={range} />}
          {tab === 'hostels' && <Hostels range={range} />}
          {tab === 'riders' && <Riders range={range} />}
          <p className="text-sm text-muted">
            {tab === 'riders'
              ? 'Deliveries are counted by the day they were assigned.'
              : 'Only delivered orders, counted on the day they were delivered.'}
          </p>
        </>
      )}
    </div>
  );
}

function Sales({ range }) {
  const [period, setPeriod] = useState('daily');
  const label = {
    daily: (r) => dayLabel(r.day),
    weekly: (r) => `Week of ${dayLabel(r.first_day)}`,
    monthly: (r) => monthLabel(r.month),
  }[period];
  return (
    <div className="space-y-5">
      <Choice label="Period" options={PERIODS} value={period} onChange={setPeriod} />
      <Loaded
        path={`sales/${period}`}
        range={range}
        isEmpty={(data) => data.every((r) => r.orders_count === 0)}
      >
        {(data) => {
          const count = data.reduce((n, r) => n + r.orders_count, 0);
          const revenue = data.reduce((n, r) => n + Number(r.revenue), 0);
          return (
            <div className="space-y-5">
              <dl className="grid gap-3 sm:grid-cols-2">
                {[
                  ['Revenue', formatRs(revenue)],
                  ['Orders delivered', count],
                ].map(([name, value]) => (
                  <Card key={name} className="p-4">
                    <dt className="text-sm text-muted">{name}</dt>
                    <dd className="text-2xl font-semibold text-ink">{value}</dd>
                  </Card>
                ))}
              </dl>
              <div className="grid gap-5 xl:grid-cols-2">
                <ChartCard title="Revenue (Rs)">
                  <LineFigure
                    format={formatRs}
                    data={data.map((r) => ({ label: label(r), value: Number(r.revenue) }))}
                  />
                </ChartCard>
                <ChartCard title="Orders delivered">
                  <LineFigure
                    whole
                    format={orders}
                    data={data.map((r) => ({ label: label(r), value: r.orders_count }))}
                  />
                </ChartCard>
              </div>
              <Table
                label="Sales"
                head={[
                  { daily: 'Day', weekly: 'Week', monthly: 'Month' }[period],
                  'Orders',
                  'Revenue',
                ]}
                rows={[...data]
                  .reverse()
                  .map((r) => [label(r), r.orders_count, formatRs(r.revenue)])}
              />
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}

function Fruits({ range }) {
  return (
    <Loaded path="top-products" range={range}>
      {(data) => (
        <div className="space-y-5">
          <ChartCard title="Top 10 fruits by revenue">
            <BarFigure
              format={formatRs}
              data={data.map((r) => ({ label: r.product_name, value: Number(r.revenue) }))}
            />
          </ChartCard>
          <Table
            label="Top fruits"
            head={['Fruit', 'Quantity sold', 'Revenue']}
            rows={data.map((r) => [
              r.product_name,
              formatQty(r.total_qty, r.unit),
              formatRs(r.revenue),
            ])}
          />
        </div>
      )}
    </Loaded>
  );
}

function Hostels({ range }) {
  return (
    <Loaded path="orders-per-hostel" range={range}>
      {(data) => (
        <div className="space-y-5">
          <ChartCard title="Orders per hostel">
            <BarFigure
              format={orders}
              data={data.map((r) => ({ label: r.hostel_name, value: r.orders_count }))}
            />
          </ChartCard>
          <Table
            label="Hostels"
            head={['Hostel', 'Orders', 'Revenue']}
            rows={data.map((r) => [r.hostel_name, r.orders_count, formatRs(r.revenue)])}
          />
        </div>
      )}
    </Loaded>
  );
}

function Riders({ range }) {
  const [open, setOpen] = useState(null);
  return (
    <Loaded path="riders" range={range}>
      {(data) => (
        <div className="relative overflow-x-auto rounded-card border border-line bg-surface shadow-card">
          <table
            aria-label="Riders"
            className="w-full min-w-[640px] text-left text-sm tabular-nums"
          >
            <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
              <tr>
                {['Rider', 'Delivered', 'Failed', 'Cash collected', 'Average minutes'].map(
                  (h, i) => (
                    <th key={h} scope="col" className={`px-3 py-3 ${i > 0 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((r) => (
                <Fragment key={r.rider_id}>
                  <tr>
                    <td className="px-3 py-1">
                      <button
                        type="button"
                        aria-expanded={open === r.rider_id}
                        onClick={() => setOpen(open === r.rider_id ? null : r.rider_id)}
                        className="min-h-11 font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        {r.rider_name}
                      </button>
                    </td>
                    {[r.delivered, r.failed, formatRs(r.cash_collected), r.avg_minutes ?? '—'].map(
                      (cell, i) => (
                        <td key={i} className="px-3 py-1 text-right text-ink">
                          {cell}
                        </td>
                      )
                    )}
                  </tr>
                  {open === r.rider_id && (
                    <tr>
                      <td colSpan={5} className="bg-canvas px-3 py-3">
                        <RiderOrders rider={r} range={range} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Loaded>
  );
}

function RiderOrders({ rider, range }) {
  if (rider.delivered === 0) return <p className="text-muted">No delivered orders.</p>;
  return (
    <Loaded path={`riders/${rider.rider_id}/orders`} range={range}>
      {(data) => (
        <ul aria-label={`Orders of ${rider.rider_name}`} className="space-y-1">
          {data.map((o) => (
            <li key={o.order_id} className="flex flex-wrap gap-x-4">
              <Link
                to={`/admin/orders/${o.order_id}`}
                className="font-medium text-brand hover:underline"
              >
                Order #{o.order_id}
              </Link>
              <span className="text-muted">
                {new Intl.DateTimeFormat('en-PK', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(o.delivered_at))}
              </span>
              <span className="text-ink">{formatRs(o.total_amount)}</span>
              <span className="text-muted">{o.minutes_to_deliver} min</span>
            </li>
          ))}
        </ul>
      )}
    </Loaded>
  );
}
