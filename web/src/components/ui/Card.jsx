// Card (spec 12.3): white surface, rounded 12 px, light shadow (spec 13.1).
export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={`rounded-card border border-line bg-surface p-6 shadow-card ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
