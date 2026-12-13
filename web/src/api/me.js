// Calls to /api/me (spec 10.5): the logged-in customer's profile and saved addresses.
import { api } from './client.js';

export const updateProfile = (body) =>
  api('/me/profile', { method: 'PATCH', body }).then((r) => r.user);

export const getAddresses = () => api('/me/addresses');
export const createAddress = (body) => api('/me/addresses', { method: 'POST', body });
export const updateAddress = (id, body) => api(`/me/addresses/${id}`, { method: 'PATCH', body });
export const setDefaultAddress = (id) => api(`/me/addresses/${id}/default`, { method: 'POST' });
export const deleteAddress = (id) => api(`/me/addresses/${id}`, { method: 'DELETE' });

// The bell in the shop header (D83).
export const getNotifications = () => api('/me/notifications');
export const markNotificationsSeen = (up_to) =>
  api('/me/notifications/seen', { method: 'POST', body: { up_to } });

// Active hostels for the address form (public).
export const getHostels = () => api('/catalog/hostels');
