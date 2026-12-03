// 403 page (spec 12.2): shown when a logged-in user opens another role's area.
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { homeFor, useAuth } from '../../auth/AuthProvider.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

export default function Forbidden() {
  const { user } = useAuth();
  return (
    <EmptyState
      display
      icon={ShieldAlert}
      title="No access"
      action={
        <Link
          to={homeFor(user)}
          className="rounded-full bg-brand px-4 py-2 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Go to my home page
        </Link>
      }
    >
      This page is not part of your account. If you think this is a mistake, contact the store.
    </EmptyState>
  );
}
