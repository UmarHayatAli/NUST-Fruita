// Knows who is logged in (spec 12.1). On load it asks GET /api/auth/me; the answer is kept in
// the React Query cache under ['auth', 'me'] (null = guest). Pages use useAuth().
import { createContext, useContext, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as authApi from '../api/auth.js';
import { setSessionEndedHandler } from '../api/client.js';
import { clearResetRequest } from './resetRequest.js';

const ME = ['auth', 'me'];
const AuthContext = createContext(null);

// On logout, cached data that belongs to the user is dropped. The public catalog is the same
// for everyone, so it stays.
const PUBLIC_KEYS = ['auth', 'catalog'];
const isPrivate = (query) => !PUBLIC_KEYS.includes(query.queryKey[0]);

// Where each role lands after logging in (spec 2.2 step 4).
export function homeFor(user) {
  if (user?.role === 'ADMIN') return '/admin';
  if (user?.role === 'RIDER') return '/rider';
  return '/shop';
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useQuery({
    queryKey: ME,
    queryFn: authApi.getMe,
    staleTime: Infinity, // changes only when we log in, log out or change the password
    retry: false,
  });

  // A "session ended" reply from any API call (e.g. the account was blocked) logs out here;
  // the route guards then send the user to the login page. A guest's own "not logged in"
  // answer from /auth/me is not a session ending, so nothing is cleared then (clearing would
  // also cancel the shop's queries that are loading at the same moment).
  useEffect(() => {
    setSessionEndedHandler(() => {
      if (!queryClient.getQueryData(ME)) return;
      queryClient.setQueryData(ME, null);
      queryClient.removeQueries({ predicate: isPrivate });
    });
  }, [queryClient]);

  const value = useMemo(() => {
    const setUser = (next) => queryClient.setQueryData(ME, next);
    return {
      user: user ?? null,
      loading: isLoading,
      login: async (credentials) => {
        const loggedIn = await authApi.login(credentials);
        clearResetRequest(); // logged in: the server has closed any reset request (D81)
        setUser(loggedIn);
        return loggedIn;
      },
      register: async (details) => {
        const created = await authApi.register(details);
        setUser(created);
        return created;
      },
      logout: async () => {
        await authApi.logout();
        setUser(null);
        queryClient.removeQueries({ predicate: isPrivate });
      },
      changePassword: async (passwords) => {
        await authApi.changePassword(passwords);
        await queryClient.invalidateQueries({ queryKey: ME }); // must_change_password is now false
      },
    };
  }, [user, isLoading, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
