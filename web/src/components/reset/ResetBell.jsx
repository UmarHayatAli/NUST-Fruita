// The bell in the shop header for a visitor who is not logged in (D81). It appears only while
// this browser has a password reset request, and it holds only that one message. A dot shows
// when there is news (the password was reset, or the shop said no).
import { Bell } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useResetRequest } from '../../auth/resetRequest.js';
import { ResetNotice } from './ResetNotice.jsx';

export function ResetBell() {
  const { request, status } = useResetRequest();
  const [open, setOpen] = useState(false);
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

  if (!request) return null;
  const news = status === 'APPROVED' || status === 'REJECTED';
  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={news ? 'Notifications: news about your password reset' : 'Notifications'}
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {news && (
          <span
            aria-hidden="true"
            className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-berry ring-2 ring-canvas"
          />
        )}
      </button>
      {open && (
        <div
          id={panelId}
          className="fixed inset-x-4 top-[4.5rem] z-50 animate-page-in rounded-card bg-surface shadow-card ring-1 ring-line motion-reduce:animate-none md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-[22rem]"
        >
          <p className="px-5 pt-4 text-sm font-semibold uppercase tracking-[0.14em] text-muted">
            Notifications
          </p>
          <div className="[&>div]:border-0">
            <ResetNotice />
          </div>
        </div>
      )}
    </div>
  );
}
