// This browser's password reset request (D81): the secret token, the code to tell the shop, and
// when it was asked. Kept in localStorage so it survives closing the tab. The token is the only
// way to see the temporary password, and it is only ever sent to our own server.
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { getResetStatus } from '../api/auth.js';

const KEY = 'fruita.passwordReset';
const DAY = 24 * 60 * 60 * 1000;
const listeners = new Set();

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.token ? saved : null;
  } catch {
    return null; // storage blocked or damaged: as if nothing was asked
  }
}

let current = read();
function changed() {
  current = read();
  listeners.forEach((listener) => listener());
}

// reply: the server's answer to POST /auth/reset-requests.
export function saveResetRequest(reply) {
  const request = {
    token: reply.token,
    code: reply.request_code,
    askedAt: Date.now(),
    waitDays: reply.wait_days,
  };
  localStorage.setItem(KEY, JSON.stringify(request));
  changed();
}

export function clearResetRequest() {
  localStorage.removeItem(KEY);
  changed();
}

function subscribe(listener) {
  listeners.add(listener);
  const onStorage = (e) => e.key === KEY && changed(); // asked or cleared in another tab
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

// The saved request and the shop's answer, checked every 15 s while it waits and whenever the
// tab is opened again. status: PENDING, APPROVED, REJECTED, EXPIRED or CLOSED.
export function useResetRequest() {
  const request = useSyncExternalStore(subscribe, () => current);
  const answer = useQuery({
    queryKey: ['reset', request?.token],
    queryFn: () => getResetStatus(request.token),
    enabled: Boolean(request),
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 15_000 : false),
  });
  let status = answer.data?.status;
  // The server answers "waiting" when the email and phone matched no account (so nobody can
  // find out which accounts exist); the browser stops waiting after the same time as the shop.
  if (status === 'PENDING' && Date.now() > request.askedAt + request.waitDays * DAY) {
    status = 'EXPIRED';
  }
  return {
    request,
    status,
    tempPassword: answer.data?.temp_password,
    shownUntil: answer.data?.shown_until,
    loading: Boolean(request) && answer.isPending,
    error: answer.error,
  };
}
