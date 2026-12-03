// Right side of every header: the user's first name and a Log out button, or Log in / Sign up.
// Admins and riders also get "Change password" here (customers have it on their profile).
// wide: the phone menu, where everything is shown in full and the buttons fill the width.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { Button, buttonClass } from './ui/Button.jsx';

export function UserMenu({ wide = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className={wide ? 'grid gap-3' : 'flex items-center gap-1'}>
        <Link
          to="/login"
          className={buttonClass(wide ? 'secondary' : 'ghost', wide ? 'lg' : 'md', 'px-4')}
        >
          Log in
        </Link>
        <Link to="/register" className={buttonClass('primary', wide ? 'lg' : 'md', 'px-4')}>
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

  const staff = user.role !== 'CUSTOMER';

  if (wide) {
    return (
      <div className="grid gap-3">
        <p className="text-muted">Logged in as {user.full_name}</p>
        {staff && (
          <Link to="/change-password" className={buttonClass('secondary', 'lg')}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Change password
          </Link>
        )}
        <Button variant="secondary" size="lg" onClick={handleLogout} loading={busy}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Log out
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-sm text-muted lg:inline">
        Hi, {user.full_name.split(' ')[0]}
      </span>
      {staff && (
        <Link
          to="/change-password"
          aria-label="Change password"
          className={buttonClass('ghost', 'md', '!px-3')}
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Password</span>
        </Link>
      )}
      <Button
        variant="ghost"
        onClick={handleLogout}
        loading={busy}
        aria-label="Log out"
        className="!px-3"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Log out</span>
      </Button>
    </div>
  );
}
