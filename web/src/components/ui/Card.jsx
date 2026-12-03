// Card (spec 12.3): white surface, rounded corners, one soft edge shadow (DESIGN.md).
export function Card({ className = '', children, ...props }) {
  return (
    <div className={`rounded-card bg-surface p-6 shadow-card ${className}`} {...props}>
      {children}
    </div>
  );
}
