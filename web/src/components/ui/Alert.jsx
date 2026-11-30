// A message box for a whole form or page, e.g. "Email or password is incorrect."
// Uses words and an icon, never colour alone (spec 13.2).
import { AlertCircle, CheckCircle2 } from 'lucide-react';

const STYLES = {
  error: { box: 'border-danger/30 bg-danger/5 text-danger', Icon: AlertCircle },
  success: { box: 'border-success/30 bg-success/5 text-success', Icon: CheckCircle2 },
};

export function Alert({ type = 'error', children }) {
  if (!children) return null;
  const { box, Icon } = STYLES[type];
  return (
    <div role="alert" className={`flex items-start gap-2 rounded-input border p-3 text-sm ${box}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
