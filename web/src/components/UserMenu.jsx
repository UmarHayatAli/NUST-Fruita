// Right side of every header: the user's first name and a Log out button, or Log in / Sign up.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { Button } from './ui/Button.jsx';

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          to="/login"
          className="rounded-card px-3 py-2 font-medium text-ink hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Log in
        </Link>
        <Link
          to="/register"
          className="rounded-card bg-brand px-3 py-2 font-medium text-white hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Sign up
        </Link>
      </div>
    );
  }

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-sm text-muted sm:inline">
        Hi, {user.full_name.split(' ')[0]}
      </span>
      <Button variant="ghost" onClick={handleLogout} loading={busy} aria-label="Log out">
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Log out</span>
      </Button>
    </div>
  );
}
