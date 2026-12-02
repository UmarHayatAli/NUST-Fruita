// Calls to /api/me/wishlist (F12, spec 10.5), and hooks shared by the product page and the
// wishlist page so both always agree.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider.jsx';
import { api } from './client.js';

const WISHLIST = ['me', 'wishlist'];

export function useWishlist() {
  const { user } = useAuth();
  return useQuery({
    queryKey: WISHLIST,
    queryFn: () => api('/me/wishlist'),
    enabled: user?.role === 'CUSTOMER',
  });
}

// mutate({ id, saved }): saved = true adds, false removes.
export function useSaveWish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, saved }) => api(`/me/wishlist/${id}`, { method: saved ? 'PUT' : 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: WISHLIST }),
  });
}
