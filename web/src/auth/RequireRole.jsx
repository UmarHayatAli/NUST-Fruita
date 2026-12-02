// Page guards (spec 12.1). Hiding links is only cosmetic; the server checks every request too.
//   <RequireRole roles={['CUSTOMER']}>  guest -> /login?next=<page>, wrong role -> 403 page
//   <RequireLogin>                       any logged-in user
//   <GuestOnly>                          login/register: logged-in users go to their home
// While must_change_password is set, every protected page redirects to /change-password (F04).
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { homeFor, useAuth } from './AuthProvider.jsx';
import { FullPageSkeleton } from '../components/ui/Skeleton.jsx';
import Forbidden from '../pages/public/Forbidden.jsx';

function LoginRedirect() {
  const location = useLocation();
  const next = encodeURIComponent(location.pathname + location.search);
  return <Navigate to={`/login?next=${next}`} replace />;
}

export function RequireLogin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSkeleton />;
  if (!user) return <LoginRedirect />;
  return children;
}

export function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSkeleton />;
  if (!user) return <LoginRedirect />;
  if (user.must_change_password) return <Navigate to="/change-password" replace />;
  if (!roles.includes(user.role)) return <Forbidden />;
  return children;
}

// Only a path inside this site, never "//other-site.com" (open-redirect protection).
const isSafeNext = (next) =>
  typeof next === 'string' && next.startsWith('/') && !next.startsWith('//');

// After login or register this guard sends the user on (spec 2.2 step 4): admins to /admin,
// riders to /rider, customers back to the page they came from (default /shop).
export function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  if (loading) return <FullPageSkeleton />;
  if (!user) return children;
  if (user.must_change_password) return <Navigate to="/change-password" replace />;
  const next = params.get('next');
  const target = user.role === 'CUSTOMER' && isSafeNext(next) ? next : homeFor(user);
  return <Navigate to={target} replace />;
}
