// Calls to /api/cart (spec 10.6). Every change answers with the whole cart.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider.jsx';
import { api } from './client.js';

export const getCart = () => api('/cart');
export const addToCart = (product_id, quantity) =>
  api('/cart/items', { method: 'POST', body: { product_id, quantity } });
export const updateCartItem = (id, quantity) =>
  api(`/cart/items/${id}`, { method: 'PATCH', body: { quantity } });
export const removeCartItem = (id) => api(`/cart/items/${id}`, { method: 'DELETE' });
export const clearCart = () => api('/cart', { method: 'DELETE' });

export const CART = ['cart'];

// The logged-in customer's cart (null for guests and staff). Shared by the header count, the
// product page and the cart page, so they always agree.
export function useCart() {
  const { user } = useAuth();
  return useQuery({ queryKey: CART, queryFn: getCart, enabled: user?.role === 'CUSTOMER' });
}

// A cart change whose reply (the new cart) replaces the cached cart.
export function useCartMutation(mutationFn, options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    ...options,
    onSuccess: (cart, ...rest) => {
      if (cart) queryClient.setQueryData(CART, cart);
      else queryClient.invalidateQueries({ queryKey: CART });
      options.onSuccess?.(cart, ...rest);
    },
  });
}
