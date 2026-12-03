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

// Forgotten password (D81): ask the shop, then check the answer with the token.
export const requestPasswordReset = (body) => api('/auth/reset-requests', { method: 'POST', body });
export const getResetStatus = (token) =>
  api('/auth/reset-requests/status', { method: 'POST', body: { token } });
