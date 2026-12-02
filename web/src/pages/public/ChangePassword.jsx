// /change-password (F03, F04). Any logged-in user can change their password here. After an
// admin reset (must_change_password) every other page sends the user here first.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { changePasswordSchema } from '@fruita/shared';
import { homeFor, useAuth } from '../../auth/AuthProvider.jsx';
import { AuthCard } from '../../components/AuthCard.jsx';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';

// The shared rules plus a "confirm" box that only the form needs.
const formSchema = changePasswordSchema
  .and(z.object({ confirm_password: z.string() }))
  .refine((data) => data.confirm_password === data.new_password, {
    path: ['confirm_password'],
    message: 'The two new passwords do not match',
  });

export default function ChangePassword() {
  const { user, changePassword } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState(null);
  const forced = user?.must_change_password;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(formSchema) });

  const onSubmit = async ({ current_password, new_password }) => {
    setFormError(null);
    try {
      await changePassword({ current_password, new_password });
      navigate(homeFor(user), { replace: true });
    } catch (err) {
      setFormError(applyServerError(err, setError, ['current_password', 'new_password']));
    }
  };

  return (
    <AuthCard
      title={forced ? 'Choose a new password' : 'Change password'}
      subtitle={
        forced
          ? 'Your password was reset by the store. Please choose your own before continuing.'
          : 'Enter your current password, then the new one twice.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Alert>{formError}</Alert>
        <Input
          label={forced ? 'Temporary password' : 'Current password'}
          type="password"
          autoComplete="current-password"
          error={errors.current_password?.message}
          {...register('current_password')}
        />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a digit."
          error={errors.new_password?.message}
          {...register('new_password')}
        />
        <Input
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm_password?.message}
          {...register('confirm_password')}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          Save new password
        </Button>
      </form>
    </AuthCard>
  );
}
