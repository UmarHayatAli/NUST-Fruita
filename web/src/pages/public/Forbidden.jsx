// 403 page (spec 12.2): shown when a logged-in user opens another role's area.
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { homeFor, useAuth } from '../../auth/AuthProvider.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

export default function Forbidden() {
  const { user } = useAuth();
  return (
    <EmptyState
      icon={ShieldAlert}
      title="No access"
      action={
        <Link
          to={homeFor(user)}
          className="rounded-card bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Go to my home page
        </Link>
      }
    >
      This page is not part of your account. If you think this is a mistake, contact the store.
    </EmptyState>
  );
}
