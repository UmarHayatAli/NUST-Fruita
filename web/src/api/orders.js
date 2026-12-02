// Calls to /api/orders (spec 10.7).
import { api } from './client.js';

export const getSlots = () => api('/orders/slots');

// The Idempotency-Key is made once per checkout, so a double click or a retry after a lost
// reply returns the same order instead of creating a second one.
export const placeOrder = (body, idempotencyKey) =>
  api('/orders', { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } });

// A UUID v4 for the Idempotency-Key. crypto.randomUUID only exists on https (and localhost),
// so there is a fallback built from crypto.getRandomValues, which works everywhere.
export function newIdempotencyKey() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const getOrders = (page = 1) => api(`/orders?page=${page}&page_size=10`);
export const getOrder = (id) => api(`/orders/${id}`);
export const cancelOrder = (id) => api(`/orders/${id}/cancel`, { method: 'POST' });

export const reviewItem = (orderItemId, body) =>
  api(`/orders/items/${orderItemId}/review`, { method: 'POST', body });
