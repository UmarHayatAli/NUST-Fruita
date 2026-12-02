// App root: the server-data cache (React Query), who is logged in (AuthProvider), the pages.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { useLiveUpdates } from './live/useLiveUpdates.js';
import { router } from './routes.jsx';

// Spec 12.1: catalog data may be 30 s old; cart and orders override this to 0 in later phases.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
});

function LiveUpdates() {
  useLiveUpdates();
  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LiveUpdates />
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
