// A row (or column) of navigation links; the current page is highlighted.
import { NavLink } from 'react-router-dom';

export function NavItems({ items, vertical = false }) {
  return (
    <nav aria-label="Main">
      <ul className={vertical ? 'flex flex-col gap-1' : 'flex flex-wrap items-center gap-1'}>
        {items.map(({ to, label, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `block rounded-card px-3 py-2 text-sm font-medium transition-colors duration-150
                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                   isActive
                     ? 'bg-brand-soft text-brand-dark'
                     : 'text-muted hover:bg-canvas hover:text-ink'
                 }`
              }
            >
              {label}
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
