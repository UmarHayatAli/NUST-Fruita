// Loading placeholders (spec 12.1): grey blocks in the shape of the coming content.
export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-input bg-line ${className}`} aria-hidden="true" />;
}

// Shown while the app asks the server who is logged in.
export function FullPageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6" role="status" aria-label="Loading">
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-8 w-1/2" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    </div>
  );
}
