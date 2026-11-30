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
