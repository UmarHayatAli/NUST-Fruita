// /login (F02, spec 2.2). One login page for everyone; after login the GuestOnly guard sends
// admins to /admin, riders to /rider and customers back to where they came from.
// "Forgot password?" leads to the reset request (D81); its answer shows here too, before login.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@fruita/shared';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { AuthCard } from '../../components/AuthCard.jsx';
import { applyServerError } from '../../components/formErrors.js';
import { ResetNotice } from '../../components/reset/ResetNotice.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';

// After a wrong password or too many tries, the message points to the way out.
const NEEDS_HELP = ['ERR_BAD_CREDENTIALS', 'ERR_RATE_LIMITED'];

export default function Login() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState(null);
  const [needsHelp, setNeedsHelp] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values) => {
    setFormError(null);
    try {
      await login(values); // on success the page redirects by itself
    } catch (err) {
      setFormError(applyServerError(err, setError, ['email', 'password']));
      setNeedsHelp(NEEDS_HELP.includes(err.code));
    }
  };

  const next = params.get('next');
  const registerLink = next ? `/register?next=${encodeURIComponent(next)}` : '/register';

  return (
    <AuthCard
      title="Log in"
      subtitle="Customers, riders and the admin all log in here."
      footer={
        <>
          New to NUST FRUITA?{' '}
          <Link to={registerLink} className="font-medium text-brand hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <div className="mb-6 empty:hidden">
        <ResetNotice showLogin={false} />
      </div>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Alert>
          {formError && (
            <>
              {formError}
              {needsHelp && (
                <>
                  {' '}
                  <Link to="/forgot-password" className="font-semibold underline">
                    Forgot your password?
                  </Link>
                </>
              )}
            </>
          )}
        </Alert>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@student.nust.edu.pk"
          error={errors.email?.message}
          {...register('email')}
        />
        <div>
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="mt-1 flex justify-end">
            <Link
              to="/forgot-password"
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>
        <Button type="submit" loading={isSubmitting} className="w-full">
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
