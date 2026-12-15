// Calls to /api/rider (spec 10.8). Riders never receive the delivery code (BR16).
import { toQuery } from './catalog.js';
import { api } from './client.js';

export const getAvailable = () => api('/rider/available');
export const claimOrder = (orderId) => api(`/rider/orders/${orderId}/claim`, { method: 'POST' });
export const getDeliveries = (status) => api(`/rider/deliveries${toQuery({ status })}`);
export const pickUp = (id) => api(`/rider/deliveries/${id}/pickup`, { method: 'POST' });
export const completeDelivery = (id, code) =>
  api(`/rider/deliveries/${id}/complete`, { method: 'POST', body: { code } });
export const failDelivery = (id, reason) =>
  api(`/rider/deliveries/${id}/fail`, { method: 'POST', body: { reason } });
export const getRiderMe = () => api('/rider/me');
export const setAvailability = (is_available) =>
  api('/rider/me', { method: 'PATCH', body: { is_available } });
export const getRiderStats = (params) => api(`/rider/me/stats${toQuery(params)}`);
export const getMyCash = () => api('/rider/me/cash');
