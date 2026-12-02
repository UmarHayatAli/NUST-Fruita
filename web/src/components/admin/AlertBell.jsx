// The bell in the admin header (F43): how many things need attention. Refreshes every 60 s
// and opens the dashboard, where they are listed.
import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAlerts } from '../../api/admin.js';

export function AlertBell() {
  const alerts = useQuery({
    queryKey: ['admin', 'alerts'],
    queryFn: getAlerts,
    refetchInterval: 60_000,
  });
  const count = alerts.data?.count ?? 0;
  return (
    <Link
      to="/admin"
      aria-label={`Notifications: ${count}`}
      className="relative flex h-11 w-11 items-center justify-center rounded-card text-ink hover:bg-brand-soft
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-berry px-1 text-center text-xs font-semibold text-white"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
