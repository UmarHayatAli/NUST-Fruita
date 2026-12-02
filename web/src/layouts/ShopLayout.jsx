// Layout for guests and customers (spec 12): header with the shop links, then the page.
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { useCart } from '../api/cart.js';
import { useAuth } from '../auth/AuthProvider.jsx';
import { Logo, NavItems } from '../components/NavItems.jsx';
import { UserMenu } from '../components/UserMenu.jsx';
import { FullPageSkeleton } from '../components/ui/Skeleton.jsx';

export default function ShopLayout() {
  const { user } = useAuth();
  const cart = useCart(); // F13: the header shows the item count
  const items = [{ to: '/shop', label: 'Shop', also: ['/product/'] }];
  if (user?.role === 'CUSTOMER') {
    items.push(
      { to: '/cart', label: 'Cart', badge: cart.data?.item_count },
      { to: '/orders', label: 'My orders' },
      { to: '/wishlist', label: 'Wishlist' },
      { to: '/profile', label: 'Profile' }
    );
  }
  // Staff who browse the shop get a link back to their own area.
  if (user?.role === 'ADMIN') items.push({ to: '/admin', label: 'Admin' });
  if (user?.role === 'RIDER') items.push({ to: '/rider', label: 'Rider' });

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Logo />
          {/* On phones the links get their own row under the logo; from 640 px they sit in the middle. */}
          <div className="order-last w-full sm:order-none sm:w-auto">
            <NavItems items={items} />
          </div>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Suspense fallback={<FullPageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
