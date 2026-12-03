// The log in, sign up and change-password pages: the form on the left, a photograph of a fruit
// market on the right (from 1024 px; phones get the form alone).
export function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="grid items-stretch gap-10 lg:min-h-[calc(100svh-72px-6rem)] lg:grid-cols-2 lg:gap-16">
      <div className="mx-auto flex w-full max-w-md flex-col justify-center py-4">
        <h1 className="font-display text-page text-ink">{title}</h1>
        {subtitle && <p className="mt-3 text-lg text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
        {footer && <p className="mt-6 text-muted">{footer}</p>}
      </div>
      <div className="group relative hidden overflow-hidden rounded-hero lg:block">
        <img
          src="/photos/market.webp"
          alt="Fruit stacked high at a market stall"
          width="1024"
          height="768"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      </div>
    </div>
  );
}
