// /login (F02, spec 2.2). One login page for everyone; after login the GuestOnly guard sends
// admins to /admin, riders to /rider and customers back to where they came from.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@fruita/shared';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { AuthCard } from '../../components/AuthCard.jsx';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';

export default function Login() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState(null);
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
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Alert>{formError}</Alert>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@student.nust.edu.pk"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
