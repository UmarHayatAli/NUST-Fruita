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
export const assignRider = (id, rider_id, current_delivery_id) =>
  api(`/admin/orders/${id}/assign`, { method: 'POST', body: { rider_id, current_delivery_id } });
export const rescheduleOrder = (id, slot_id, reason) =>
  api(`/admin/orders/${id}/reschedule`, { method: 'POST', body: { slot_id, reason } });
export const adminCompleteOrder = (id, reason) =>
  api(`/admin/orders/${id}/complete`, { method: 'POST', body: { reason } });

// Riders, slots and alerts (the parts Phase 5 needs)
export const getAdminRiders = () => api('/admin/riders');
export const setRiderStatus = (id, body) =>
  api(`/admin/riders/${id}/status`, { method: 'POST', body });
export const getAdminSlots = (params = {}) => api(`/admin/slots${toQuery(params)}`);
export const getAlerts = () => api('/admin/alerts');

// Management (F04, F44, F46, F48)
const post = (path, body) => api(path, { method: 'POST', body });
const patch = (path, body) => api(path, { method: 'PATCH', body });
export const createRider = (body) => post('/admin/riders', body);
export const getUsers = (params) => api(`/admin/users${toQuery(params)}`);
export const getUser = (id) => api(`/admin/users/${id}`);
export const blockUser = (id, reason) => post(`/admin/users/${id}/block`, { reason });
export const unblockUser = (id) => post(`/admin/users/${id}/unblock`);
export const resetUserPassword = (id) => post(`/admin/users/${id}/reset-password`, {});
// Password reset requests from the login page (D81)
export const getResetRequests = () => api('/admin/reset-requests');
export const approveResetRequest = (id) => post(`/admin/reset-requests/${id}/approve`);
export const rejectResetRequest = (id) => post(`/admin/reset-requests/${id}/reject`);
export const getAdminHostels = () => api('/admin/hostels');
export const createHostel = (body) => post('/admin/hostels', body);
export const updateHostel = (id, body) => patch(`/admin/hostels/${id}`, body);
export const createSlot = (body) => post('/admin/slots', body);
export const updateSlot = (id, body) => patch(`/admin/slots/${id}`, body);
export const deleteSlot = (id) => api(`/admin/slots/${id}`, { method: 'DELETE' });
export const copyWeek = (from_monday, to_monday) =>
  post('/admin/slots/copy-week', { from_monday, to_monday });

// Statistics (F49, F52): path is e.g. 'sales/daily'; range is { from, to }.
export const getStats = (path, range) => api(`/admin/stats/${path}${toQuery(range)}`);

// Dashboard and landing page editor (F43, F53)
const put = (path, body) => api(path, { method: 'PUT', body });
export const getDashboard = () => api('/admin/dashboard');
export const getSettings = () => api('/admin/settings');
export const saveSetting = (key, value) => put(`/admin/settings/${key}`, { value });
export const saveFeatured = (product_ids) => put('/admin/featured', { product_ids });
// Cash with riders (D84)
export const getCash = () => api('/admin/cash');
export const getRiderCash = (id) => api(`/admin/cash/riders/${id}`);
export const receiveRiderCash = (id, expected_amount) =>
  post(`/admin/cash/riders/${id}/receive`, { expected_amount });
