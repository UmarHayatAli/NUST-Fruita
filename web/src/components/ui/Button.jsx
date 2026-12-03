// Button (spec 12.3): primary, secondary, ghost, danger; shows a spinner while loading.
// Pills at least 44 px tall (tap target, spec 13.2) with a visible focus ring. They darken on
// hover and press in a little when clicked (DESIGN.md, section 5).
import { Loader2 } from 'lucide-react';
import { forwardRef } from 'react';

const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  secondary: 'bg-surface text-ink ring-1 ring-inset ring-ink/20 hover:bg-canvas hover:ring-ink/40',
  ghost: 'bg-transparent text-ink hover:bg-ink/5',
  danger: 'bg-danger text-white hover:bg-danger/90',
  // On a coloured or dark panel.
  outline: 'bg-transparent text-ink ring-1 ring-inset ring-ink/35 hover:bg-ink/5 hover:ring-ink/60',
  ink: 'bg-ink text-white hover:bg-black',
  light: 'bg-accent text-ink hover:brightness-105',
};

const SIZES = {
  md: 'min-h-11 px-5 text-[15px]',
  lg: 'min-h-12 px-7 text-base',
};

// The same look for links that act as buttons (<Link className={buttonClass()}>).
export function buttonClass(variant = 'primary', size = 'md', extra = '') {
  return `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold
    transition-[background-color,color,box-shadow,transform] duration-150 ease-out
    active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand
    focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100
    motion-reduce:active:scale-100
    ${SIZES[size]} ${VARIANTS[variant]} ${extra}`;
}

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled,
    className = '',
    children,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});
