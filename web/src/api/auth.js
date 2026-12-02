// Calls to /api/auth (spec 10.3).
import { api } from './client.js';

// The logged-in user, or null for a guest.
export async function getMe() {
  try {
    return await api('/auth/me');
  } catch (err) {
    if (err.status === 401) return null;
    throw err;
  }
}

export const login = (body) => api('/auth/login', { method: 'POST', body }).then((r) => r.user);
export const register = (body) =>
  api('/auth/register', { method: 'POST', body }).then((r) => r.user);
export const logout = () => api('/auth/logout', { method: 'POST' });
export const changePassword = (body) => api('/auth/change-password', { method: 'POST', body });
