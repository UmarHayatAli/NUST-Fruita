// Shown when a page has nothing to show (spec 12.1): an icon, a sentence and a helpful action.
export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      {Icon && <Icon className="h-12 w-12 text-brand" aria-hidden="true" />}
      <h1 className="font-heading text-2xl font-bold text-ink">{title}</h1>
      {children && <p className="max-w-md text-muted">{children}</p>}
      {action}
    </div>
  );
}
