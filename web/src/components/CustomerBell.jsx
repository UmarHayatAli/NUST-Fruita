// The bell in the shop header for a logged-in customer (D83): the store moved an order to
// another delivery slot, and why. The badge counts the new ones; opening the bell marks them
// as seen. Live updates load it again at once when the admin moves an order.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getNotifications, markNotificationsSeen } from '../api/me.js';
import { slotLabel } from './checkout/slotText.js';
import { placedDate } from './orders/placedDate.js';

const KEY = ['me', 'notifications'];

export function CustomerBell() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: getNotifications, refetchInterval: 60_000 });
  const seen = useMutation({
    mutationFn: markNotificationsSeen,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState(new Set()); // new when the bell was opened: keep the mark
  const wrapper = useRef(null);
  const button = useRef(null);
  const panelId = useId();
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (e) => !wrapper.current?.contains(e.target) && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const list = query.data?.data ?? [];
  const unseen = query.data?.unseen ?? 0;

  const toggle = () => {
    if (!open) {
      setFresh(new Set(list.filter((n) => !n.seen).map((n) => n.change_id)));
      if (unseen > 0) seen.mutate(list[0].change_id);
    }
    setOpen(!open);
  };

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={unseen > 0 ? `Notifications: ${unseen} new` : 'Notifications'}
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unseen > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-berry px-1 text-center text-xs font-semibold text-white"
          >
            {unseen > 99 ? '99+' : unseen}
          </span>
        )}
      </button>
      {open && (
        <div
          id={panelId}
          className="fixed inset-x-4 top-[4.5rem] z-50 max-h-[70vh] animate-page-in overflow-y-auto rounded-card bg-surface pb-2 shadow-card ring-1 ring-line motion-reduce:animate-none md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-[22rem]"
        >
          <p className="px-5 pt-4 text-sm font-semibold uppercase tracking-[0.14em] text-muted">
            Notifications
          </p>
          {list.length === 0 ? (
            <p className="px-5 py-4 text-muted">
              {query.isError
                ? 'Your notifications could not be loaded.'
                : 'Nothing yet. If your delivery time changes, we tell you here.'}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {list.map((n) => (
                <li key={n.change_id}>
                  <Link
                    to={`/orders/${n.order_id}`}
                    onClick={() => setOpen(false)}
                    className="block px-5 py-3 transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    <span className="flex items-center gap-2 font-semibold text-ink">
                      Order #{n.order_id}: new delivery time
                      {fresh.has(n.change_id) && (
                        <span className="rounded-full bg-berry px-2 text-xs font-semibold text-white">
                          New
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-ink">{slotLabel(n.to)}</span>
                    <span className="block text-sm text-muted">It was {slotLabel(n.from)}</span>
                    {n.reason && (
                      <span className="mt-1 block text-sm text-ink">Reason: {n.reason}</span>
                    )}
                    <span className="mt-1 block text-sm text-muted">
                      {placedDate(n.changed_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
