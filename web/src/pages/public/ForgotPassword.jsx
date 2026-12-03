// /forgot-password (D81). A customer who forgot the password asks the shop to reset it, with the
// email and the phone number of the account. The shop checks on WhatsApp that it is really them
// (the request code); the temporary password then appears on this device, before login.
import { zodResolver } from '@hookform/resolvers/zod';
import { resetRequestSchema } from '@fruita/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '../../api/auth.js';
import { saveResetRequest, useResetRequest } from '../../auth/resetRequest.js';
import { AuthCard } from '../../components/AuthCard.jsx';
import { applyServerError } from '../../components/formErrors.js';
import { ResetNotice } from '../../components/reset/ResetNotice.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';

export default function ForgotPassword() {
  const { request } = useResetRequest();
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetRequestSchema) });

  const onSubmit = async (values) => {
    setFormError(null);
    try {
      saveResetRequest(await requestPasswordReset(values));
    } catch (err) {
      setFormError(applyServerError(err, setError, ['email', 'phone']));
    }
  };

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle={
        request
          ? 'Your request is with the shop.'
          : 'Ask the shop to reset it. Your temporary password will appear on this device, before you log in.'
      }
      footer={
        <>
          Remembered it?{' '}
          <Link to="/login" className="font-medium text-brand hover:underline">
            Log in
          </Link>
        </>
      }
    >
      {request ? (
        <ResetNotice onAskAgain={() => reset()} />
      ) : (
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
            label="Phone number on your account"
            type="tel"
            autoComplete="tel"
            placeholder="03XXXXXXXXX"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Button type="submit" loading={isSubmitting} className="w-full">
            Ask for a reset
          </Button>
          <p className="text-sm text-muted">Riders: ask the shop admin to reset your password.</p>
        </form>
      )}
    </AuthCard>
  );
}
