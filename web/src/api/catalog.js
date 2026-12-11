// Calls to /api/catalog (spec 10.4). All public: they work for guests too.
import { api } from './client.js';

// Builds "?a=1&b=2" from an object, skipping empty values.
export function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const getCategories = () => api('/catalog/categories');
export const getProducts = (params) => api(`/catalog/products${toQuery(params)}`);
export const getProduct = (id) => api(`/catalog/products/${id}`);
export const getReviews = (id, page = 1) =>
  api(`/catalog/products/${id}/reviews${toQuery({ page, page_size: 5 })}`);
export const getFeatured = () => api('/catalog/featured');
export const getLatestReviews = () => api('/catalog/reviews/latest');
export const getPublicSettings = () => api('/catalog/settings/public');
