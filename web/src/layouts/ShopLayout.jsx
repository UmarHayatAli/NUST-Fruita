// Layout for guests and customers (spec 12): header, the page, footer.
// The header stays at the top. On the landing page it is see-through over the hero until the
// visitor scrolls. On phones the links move into a full-screen menu; the cart stays in view.
import { useQuery } from '@tanstack/react-query';
import { Menu, X } from 'lucide-react';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { getPublicSettings } from '../api/catalog.js';
import { useCart } from '../api/cart.js';
import { useAuth } from '../auth/AuthProvider.jsx';
import { Badge, Logo, NavItems } from '../components/NavItems.jsx';
import { CustomerBell } from '../components/CustomerBell.jsx';
import { UserMenu } from '../components/UserMenu.jsx';
import { waLink } from '../components/orders/contact.js';
import { ResetBell } from '../components/reset/ResetBell.jsx';
import { FullPageSkeleton } from '../components/ui/Skeleton.jsx';

function useScrolled(offset = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > offset);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [offset]);
  return scrolled;
}

export default function ShopLayout() {
  const { user } = useAuth();
  const cart = useCart(); // F13: the header shows the item count
  const { pathname } = useLocation();
  const landing = pathname === '/';
  const scrolled = useScrolled();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);

  useEffect(() => setMenuOpen(false), [pathname]);
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuButton.current?.focus();
  }, []);

  const items = [{ to: '/shop', label: 'Shop', also: ['/product/'] }];
  if (user?.role === 'CUSTOMER') {
    items.push(
      { to: '/cart', label: 'Cart', badge: cart.data?.item_count, phone: true },
      { to: '/orders', label: 'My orders' },
      { to: '/wishlist', label: 'Wishlist' },
      { to: '/profile', label: 'Profile' }
    );
  }
  // Staff who browse the shop get a link back to their own area.
  if (user?.role === 'ADMIN') items.push({ to: '/admin', label: 'Admin' });
  if (user?.role === 'RIDER') items.push({ to: '/rider', label: 'Rider' });

  const clear = landing && !scrolled && !menuOpen;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-ink px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        Skip to content
      </a>
      <header
        className={`sticky top-0 z-40 transition-[background-color,box-shadow] duration-300 ease-out ${
          clear ? 'bg-transparent' : 'bg-canvas shadow-[0_1px_0_rgba(21,32,26,0.08)]'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-5 md:h-[72px] md:px-8">
          <div className="md:flex-1">
            <Logo />
          </div>
          <NavItems items={items} collapse className="ml-auto md:ml-0" />
          {/* The bell is only for a visitor with a password reset request (D81). */}
          {!user && (
            <div className="empty:hidden md:hidden">
              <ResetBell />
            </div>
          )}
          {user?.role === 'CUSTOMER' && (
            <div className="md:hidden">
              <CustomerBell />
            </div>
          )}
          <div className="hidden md:flex md:flex-1 md:items-center md:justify-end md:gap-1">
            {!user && <ResetBell />}
            {user?.role === 'CUSTOMER' && <CustomerBell />}
            <UserMenu />
          </div>
          <button
            ref={menuButton}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:hidden"
          >
            {menuOpen ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        </div>
        {menuOpen && <PhoneMenu items={items} onClose={closeMenu} />}
      </header>
      <main
        id="main"
        key={pathname}
        className={`flex-1 animate-page-in motion-reduce:animate-none ${
          landing ? '' : 'mx-auto w-full max-w-7xl px-5 py-8 md:px-8 md:py-12'
        }`}
      >
        <Suspense fallback={<FullPageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

// Phones: every link in large type under the header. Escape closes it.
function PhoneMenu({ items, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div
      id="site-menu"
      className="fixed inset-x-0 bottom-0 top-16 z-40 flex animate-menu-in flex-col overflow-y-auto bg-canvas px-5 pb-8 pt-4 motion-reduce:animate-none md:hidden"
    >
      <nav aria-label="Menu">
        <ul className="divide-y divide-ink/10 border-b border-ink/10">
          {items.map(({ to, label, badge }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex min-h-16 items-center font-display text-4xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    isActive ? 'text-brand' : 'text-ink'
                  }`
                }
              >
                {label}
                <Badge count={badge} />
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-8">
        <UserMenu wide />
      </div>
    </div>
  );
}

function SiteFooter() {
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });
  const whatsapp = settings.data?.support_whatsapp;
  const link =
    'link-draw inline-flex min-h-11 items-center text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';
  return (
    <footer className="border-t border-ink/10 bg-canvas">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-[1.6fr_1fr_1fr] md:px-8">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-muted">
            Fresh fruit for hostels and homes across NUST H-12 and Islamabad, paid in cash at your
            door.
          </p>
        </div>
        <nav aria-label="Footer">
          <p className="font-semibold text-ink">Shop</p>
          <ul className="mt-2">
            <li>
              <Link to="/shop" className={link}>
                All fruit
              </Link>
            </li>
            <li>
              <Link to="/#reviews" className={link}>
                Reviews
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <p className="font-semibold text-ink">Help</p>
          <ul className="mt-2">
            {whatsapp && (
              <li>
                <a href={waLink(whatsapp)} target="_blank" rel="noreferrer" className={link}>
                  WhatsApp us
                </a>
              </li>
            )}
            <li>
              <Link to="/credits" className={link}>
                Photo credits
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="flex flex-wrap justify-between gap-2 border-t border-ink/10 py-6 text-sm text-muted">
          <p>NUST FRUITA, NUST H-12, Islamabad</p>
          <p>Fruit photographs from Wikimedia Commons and Flickr, under their licences.</p>
        </div>
      </div>
    </footer>
  );
}
