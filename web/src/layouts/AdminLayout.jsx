// Layout for the admin (spec 12): a side menu from 1024 px wide, a wrapping top menu on phones.
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { AlertBell } from '../components/admin/AlertBell.jsx';
import { Logo, NavItems } from '../components/NavItems.jsx';
import { UserMenu } from '../components/UserMenu.jsx';
import { FullPageSkeleton } from '../components/ui/Skeleton.jsx';

const ITEMS = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/hostels', label: 'Hostels' },
  { to: '/admin/slots', label: 'Delivery slots' },
  { to: '/admin/riders', label: 'Riders' },
  { to: '/admin/cash', label: 'Cash with riders' },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/reset-requests', label: 'Password resets' },
  { to: '/admin/stats', label: 'Statistics' },
  { to: '/admin/settings', label: 'Landing page' },
];

export default function AdminLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Logo to="/admin" />
            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-dark">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-1">
            <AlertBell />
            <UserMenu />
          </div>
        </div>
        <div className="border-t border-line px-4 py-2 lg:hidden">
          <NavItems items={ITEMS} />
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-56 shrink-0 border-r border-line bg-surface p-3 lg:block">
          <NavItems items={ITEMS} vertical />
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
          <Suspense fallback={<FullPageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
