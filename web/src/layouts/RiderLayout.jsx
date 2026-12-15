// Layout for riders (spec 12): phone-first, big tap targets, only the rider's pages.
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Logo, NavItems } from '../components/NavItems.jsx';
import { UserMenu } from '../components/UserMenu.jsx';
import { FullPageSkeleton } from '../components/ui/Skeleton.jsx';

const ITEMS = [
  { to: '/rider', label: 'Available', end: true },
  { to: '/rider/deliveries', label: 'My deliveries' },
  { to: '/rider/cash', label: 'My cash' },
  { to: '/rider/stats', label: 'My stats' },
];

export default function RiderLayout() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Logo to="/rider" />
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-ink">
              Rider
            </span>
          </div>
          <UserMenu />
          <div className="w-full">
            <NavItems items={ITEMS} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Suspense fallback={<FullPageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
