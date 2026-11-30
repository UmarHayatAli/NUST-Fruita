// A row (or column) of navigation links; the current page is highlighted.
// An item can list extra paths that also count as "here" (e.g. Shop is lit on /product/6).
import { NavLink, useLocation } from 'react-router-dom';

export function NavItems({ items, vertical = false }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Main">
      <ul className={vertical ? 'flex flex-col gap-1' : 'flex flex-wrap items-center gap-1'}>
        {items.map(({ to, label, end, also = [], badge }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive: exact }) => {
                const isActive = exact || also.some((path) => pathname.startsWith(path));
                return `block rounded-card px-3 py-2 text-sm font-medium transition-colors duration-150
                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                   isActive
                     ? 'bg-brand-soft text-brand-dark'
                     : 'text-muted hover:bg-canvas hover:text-ink'
                 }`;
              }}
            >
              {label}
              {badge > 0 && (
                <span className="ml-1.5 inline-flex min-w-5 justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-ink">
                  {badge}
                  <span className="sr-only"> items</span>
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Logo({ to = '/' }) {
  return (
    <NavLink
      to={to}
      className="font-heading text-xl font-bold text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      NUST FRUITA
    </NavLink>
  );
}
