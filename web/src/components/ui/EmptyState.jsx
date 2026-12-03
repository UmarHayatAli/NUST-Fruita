// Shown when a page has nothing to show (spec 12.1): an icon, a sentence and a helpful action.
// `display`: the large shop heading; admin and rider pages keep the quiet one.
export function EmptyState({ icon: Icon, title, children, action, display = false }) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-20 text-center">
      {Icon && (
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft">
          <Icon className="h-9 w-9 text-brand" aria-hidden="true" />
        </span>
      )}
      <h1
        className={
          display ? 'font-display text-page text-ink' : 'font-heading text-2xl font-bold text-ink'
        }
      >
        {title}
      </h1>
      {children && <p className="max-w-md text-muted">{children}</p>}
      {action}
    </div>
  );
}
