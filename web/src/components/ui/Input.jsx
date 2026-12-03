// Form fields (spec 12.3, 13.2): every field has a visible label, an optional hint, and its
// error shown underneath. Works with react-hook-form: <Input label="Email" {...register('email')} />
import { forwardRef, useId } from 'react';

const fieldClass = (error) =>
  `mt-1.5 block min-h-12 w-full rounded-input border bg-surface px-4 text-base text-ink placeholder:text-muted/70
   transition-[border-color,box-shadow] duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30
   ${error ? 'border-danger' : 'border-ink/15 hover:border-ink/30'}`;

function Field({ id, label, hint, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const describedBy = (id, hint, error) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export const Input = forwardRef(function Input({ label, hint, error, ...props }, ref) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        ref={ref}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
        className={fieldClass(error)}
        {...props}
      />
    </Field>
  );
});

export const Select = forwardRef(function Select({ label, hint, error, children, ...props }, ref) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        ref={ref}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
        className={fieldClass(error)}
        {...props}
      >
        {children}
      </select>
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, hint, error, ...props }, ref) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <textarea
        id={id}
        ref={ref}
        rows={4}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
        className={`${fieldClass(error)} py-2`}
        {...props}
      />
    </Field>
  );
});
