// Calls to /api/admin (spec 10.9). Admin only; the server checks the role on every call.
import { toQuery } from './catalog.js';
import { api } from './client.js';

// Products
export const getAdminProducts = (params) => api(`/admin/products${toQuery(params)}`);
export const getAdminProduct = (id) => api(`/admin/products/${id}`);
export const createProduct = (body) => api('/admin/products', { method: 'POST', body });
export const updateProduct = (id, body) => api(`/admin/products/${id}`, { method: 'PATCH', body });
export const updateStock = (id, body) =>
  api(`/admin/products/${id}/stock`, { method: 'PATCH', body });
export const setProductActive = (id, isActive) =>
  api(`/admin/products/${id}/active`, { method: 'PATCH', body: { is_active: isActive } });
export function uploadProductImage(id, file) {
  const form = new FormData();
  form.append('image', file);
  return api(`/admin/products/${id}/image`, { method: 'POST', body: form });
}

// Categories
export const getAdminCategories = () => api('/admin/categories');
export const createCategory = (body) => api('/admin/categories', { method: 'POST', body });
export const updateCategory = (id, body) =>
  api(`/admin/categories/${id}`, { method: 'PATCH', body });
export const deleteCategory = (id) => api(`/admin/categories/${id}`, { method: 'DELETE' });

// Orders (F47)
export const getAdminOrders = (params) => api(`/admin/orders${toQuery(params)}`);
export const getAdminOrder = (id) => api(`/admin/orders/${id}`);
export const setOrderStatus = (id, status) =>
  api(`/admin/orders/${id}/status`, { method: 'POST', body: { status } });
export const adminCancelOrder = (id) => api(`/admin/orders/${id}/cancel`, { method: 'POST' });
export const assignRider = (id, rider_id) =>
  api(`/admin/orders/${id}/assign`, { method: 'POST', body: { rider_id } });
export const rescheduleOrder = (id, slot_id) =>
  api(`/admin/orders/${id}/reschedule`, { method: 'POST', body: { slot_id } });
export const adminCompleteOrder = (id, reason) =>
  api(`/admin/orders/${id}/complete`, { method: 'POST', body: { reason } });

// Riders, slots and alerts (the parts Phase 5 needs)
export const getAdminRiders = () => api('/admin/riders');
export const setRiderStatus = (id, body) =>
  api(`/admin/riders/${id}/status`, { method: 'POST', body });
export const getAdminSlots = (params = {}) => api(`/admin/slots${toQuery(params)}`);
export const getAlerts = () => api('/admin/alerts');
