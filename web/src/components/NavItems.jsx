// A row (or column) of navigation links; the current page is highlighted.
// An item can list extra paths that also count as "here" (e.g. Shop is lit on /product/6).
// collapse: on phones only the items marked `phone` stay in the row (the shop header moves the
// others into its menu).
import { NavLink, useLocation } from 'react-router-dom';

export function NavItems({ items, vertical = false, collapse = false, className = '' }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Main" className={className}>
      <ul className={vertical ? 'flex flex-col gap-1' : 'flex flex-wrap items-center gap-1'}>
        {items.map(({ to, label, end, also = [], badge, phone }) => (
          <li key={to} className={collapse && !phone ? 'hidden md:block' : undefined}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive: exact }) => {
                const isActive = exact || also.some((path) => pathname.startsWith(path));
                return `flex min-h-11 items-center rounded-full px-3.5 text-sm font-semibold transition-colors duration-150
                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                   isActive ? 'bg-ink text-white' : 'text-muted hover:bg-ink/5 hover:text-ink'
                 }`;
              }}
            >
              {label}
              <Badge count={badge} />
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// The number on the cart link. It pops once each time the number changes.
export function Badge({ count }) {
  if (!(count > 0)) return null;
  return (
    <span
      key={count}
      className="ml-1.5 inline-flex min-w-5 animate-pop justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-ink motion-reduce:animate-none"
    >
      {count}
      <span className="sr-only"> items</span>
    </span>
  );
}

export function Logo({ to = '/' }) {
  return (
    <NavLink
      to={to}
      className="inline-flex min-h-11 items-center gap-2 rounded-full font-display text-[22px] leading-none text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span
        className="flex h-8 w-8 items-center justify-center rounded-full bg-brand font-display text-lg text-white"
        aria-hidden="true"
      >
        F
      </span>
      NUST FRUITA
    </NavLink>
  );
}
