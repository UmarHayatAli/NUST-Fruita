// Live updates: while someone is logged in, every open page keeps one small connection to
// GET /api/events. The server sends only a topic ("orders changed"); the data on the screen
// that belongs to it is then loaded again through the normal API, without a page reload.
// The connection rests while the tab is hidden (browsers allow few per site); coming back
// loads everything fresh. If it breaks, it is opened again, and pages still poll slowly.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';

const KEYS = {
  orders: [['orders'], ['me', 'notifications'], ['admin'], ['rider']],
  catalog: [['catalog'], ['cart'], ['orders', 'slots'], ['me', 'wishlist'], ['admin']],
  me: [['cart'], ['me'], ['rider'], ['auth', 'me']],
};
const DEBOUNCE_MS = 150; // several changes at once make one reload
const RETRY_MS = 5_000;

export function useLiveUpdates() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user && !user.must_change_password ? user.user_id : null;

  useEffect(() => {
    if (!userId) return undefined;
    let source;
    let retry;
    let flush;
    let missed = false; // was the connection down, so that changes may have been missed?
    const pending = new Set();

    const onTopic = (topic) => {
      pending.add(topic);
      flush ??= setTimeout(() => {
        flush = undefined;
        const keys = [...pending].flatMap((t) => KEYS[t]);
        pending.clear();
        for (const queryKey of keys) queryClient.invalidateQueries({ queryKey });
      }, DEBOUNCE_MS);
    };
    const close = () => {
      clearTimeout(retry);
      source?.close();
      source = undefined;
      missed = true;
    };
    const open = () => {
      clearTimeout(retry);
      if (source || document.hidden) return;
      source = new EventSource('/api/events');
      source.onopen = () => {
        if (missed) Object.keys(KEYS).forEach(onTopic);
        missed = false;
      };
      source.onerror = () => {
        // Also covers the server's refusals, after which the browser would not try again.
        // "me" notices when the reason is an ended session.
        close();
        onTopic('me');
        retry = setTimeout(open, RETRY_MS);
      };
      Object.keys(KEYS).forEach((topic) => source.addEventListener(topic, () => onTopic(topic)));
    };
    const onVisibility = () => (document.hidden ? close() : open());

    open();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      close();
      clearTimeout(flush);
    };
  }, [userId, queryClient]);
}
