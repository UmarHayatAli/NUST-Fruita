// /register (F01). Uses the same zod schema as the server, so the form shows exactly the
// rules the API enforces. There is no role field: signup always creates a customer (BR18).
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@fruita/shared';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { AuthCard } from '../../components/AuthCard.jsx';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';

const FIELDS = ['full_name', 'email', 'phone', 'password', 'user_type', 'nust_reg_no'];

export default function Register() {
  const { register: createAccount } = useAuth();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(registerSchema), defaultValues: { user_type: 'STUDENT' } });

  const onSubmit = async (values) => {
    setFormError(null);
    try {
      await createAccount(values); // logged in straight away; the page redirects by itself
    } catch (err) {
      setFormError(applyServerError(err, setError, FIELDS));
    }
  };

  const next = params.get('next');
  const loginLink = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  const isStudent = watch('user_type') === 'STUDENT';

  return (
    <AuthCard
      title="Create your account"
      subtitle="Fresh fruit to your hostel room or home, cash on delivery."
      footer={
        <>
          Already have an account?{' '}
          <Link to={loginLink} className="font-medium text-brand hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Alert>{formError}</Alert>
        <Input
          label="Full name"
          autoComplete="name"
          placeholder="Ali Raza"
          error={errors.full_name?.message}
          {...register('full_name')}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@student.nust.edu.pk"
          hint="Any email works, not only NUST."
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Phone"
          type="tel"
          autoComplete="tel"
          placeholder="03001234567"
          hint="03XXXXXXXXX or +923XXXXXXXXX"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a digit."
          error={errors.password?.message}
          {...register('password')}
        />
        <Select label="I am a" error={errors.user_type?.message} {...register('user_type')}>
          <option value="STUDENT">NUST student</option>
          <option value="STAFF">NUST staff</option>
          <option value="EXTERNAL">Other</option>
        </Select>
        {isStudent && (
          <Input
            label="NUST registration number (optional)"
            placeholder="2023-NUST-SEECS-0101"
            error={errors.nust_reg_no?.message}
            {...register('nust_reg_no')}
          />
        )}
        <Button type="submit" loading={isSubmitting} className="w-full">
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
