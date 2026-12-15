// /admin (F43, spec 12.2): key numbers, the notification panel (new orders, failed deliveries,
// low stock, password resets) with links, and the revenue of the last 30 days. Refreshes every
// 60 s.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getAlerts, getDashboard, getStats } from '../../api/admin.js';
import { ChartCard, LineFigure } from '../../components/admin/charts.jsx';
import { formatQty, formatRs } from '../../components/catalog/format.js';
import { dayLabel } from '../../components/checkout/slotText.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const MINUTE = 60_000;

export default function Dashboard() {
  const numbers = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: getDashboard,
    refetchInterval: MINUTE,
  });
  const alerts = useQuery({
    queryKey: ['admin', 'alerts'],
    queryFn: getAlerts,
    refetchInterval: MINUTE,
  });
  const sales = useQuery({
    queryKey: ['admin', 'stats', 'sales/daily', {}],
    queryFn: () => getStats('sales/daily', {}),
  });

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-3xl font-bold text-ink">Dashboard</h1>

      {numbers.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : numbers.isError ? (
        <Alert>{numbers.error.message}</Alert>
      ) : (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ['Orders today', numbers.data.orders_today],
            ['Revenue today', formatRs(numbers.data.revenue_today)],
            ['Revenue this month', formatRs(numbers.data.revenue_month)],
            ['Waiting to confirm', numbers.data.placed_waiting],
            ['Riders on duty', numbers.data.active_riders],
          ].map(([label, value]) => (
            <Card key={label} className="min-w-0 p-4">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-2xl font-semibold text-ink">{value}</dd>
            </Card>
          ))}
        </dl>
      )}

      <section aria-label="Notifications">
        {alerts.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : alerts.isError ? (
          <Alert>{alerts.error.message}</Alert>
        ) : (
          <Notifications alerts={alerts.data} />
        )}
      </section>

      <ChartCard title="Revenue, last 30 days (Rs)">
        {sales.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : sales.isError ? (
          <Alert>{sales.error.message}</Alert>
        ) : (
          <LineFigure
            format={formatRs}
            data={sales.data.map((d) => ({ label: dayLabel(d.day), value: Number(d.revenue) }))}
          />
        )}
        <Link to="/admin/stats" className="text-sm font-medium text-brand hover:underline">
          All statistics and tables
        </Link>
      </ChartCard>
    </div>
  );
}

function Panel({ title, count, children, to, linkText }) {
  return (
    <Card className="min-w-0 space-y-2 p-4">
      <h2 className="font-heading text-lg font-bold text-ink">
        {title} ({count})
      </h2>
      {count === 0 ? (
        <p className="text-sm text-muted">Nothing right now.</p>
      ) : (
        <ul className="space-y-1 text-sm text-ink">{children}</ul>
      )}
      <Link to={to} className="inline-block text-sm font-medium text-brand hover:underline">
        {linkText}
      </Link>
    </Card>
  );
}

const askedAt = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short' });
const heldSince = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' });

const orderLink = (id) => (
  <Link to={`/admin/orders/${id}`} className="font-medium text-brand hover:underline">
    Order #{id}
  </Link>
);

function Notifications({ alerts }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <Panel
        title="New orders"
        count={alerts.new_orders_count}
        to="/admin/orders?status=PLACED"
        linkText="All new orders"
      >
        {alerts.new_orders.map((o) => (
          <li key={o.order_id}>
            {orderLink(o.order_id)} {o.customer_name}, {formatRs(o.total_amount)}
          </li>
        ))}
      </Panel>
      <Panel
        title="Failed deliveries"
        count={alerts.failed_deliveries.length}
        to="/admin/orders?status=PACKED"
        linkText="Packed orders"
      >
        {alerts.failed_deliveries.map((f) => (
          <li key={f.failed_delivery_id}>
            {orderLink(f.order_id)} {f.rider_name}: “{f.failure_reason}”
          </li>
        ))}
      </Panel>
      <Panel
        title="Low stock"
        count={alerts.low_stock.length}
        to="/admin/products?stock=low"
        linkText="Restock"
      >
        {alerts.low_stock.map((p) => (
          <li key={p.product_id}>
            <Link
              to={`/admin/products/${p.product_id}`}
              className="font-medium text-brand hover:underline"
            >
              {p.product_name}
            </Link>{' '}
            {Number(p.stock_qty) <= 0 ? 'out of stock' : `${formatQty(p.stock_qty, p.unit)} left`}
          </li>
        ))}
      </Panel>
      <Panel
        title="Password resets"
        count={alerts.reset_requests.length}
        to="/admin/reset-requests"
        linkText="Answer them"
      >
        {alerts.reset_requests.map((r) => (
          <li key={r.request_id}>
            {r.full_name}
            {r.role === 'RIDER' && ' (rider)'}, asked {askedAt.format(new Date(r.requested_at))}
          </li>
        ))}
      </Panel>
      <Panel
        title="Cash not handed over"
        count={alerts.cash_held.length}
        to="/admin/cash"
        linkText="Cash with riders"
      >
        {alerts.cash_held.map((r) => (
          <li key={r.rider_id}>
            {r.rider_name} holds {formatRs(r.holding_amount)}, since{' '}
            {heldSince.format(new Date(r.holding_since))}
          </li>
        ))}
      </Panel>
    </div>
  );
}
