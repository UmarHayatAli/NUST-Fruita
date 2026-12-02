// A temporary password, shown once with a Copy button (F04, spec 12.2). It is not stored
// anywhere readable: after this box is closed nobody can see it again.
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui/Button.jsx';

export function TempPassword({ name, password, onClose }) {
  const [copied, setCopied] = useState(null); // null, 'yes' or 'no'
  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied('yes');
    } catch {
      setCopied('no'); // not allowed by the browser (e.g. plain http): copy it by hand
    }
  }
  return (
    <div
      role="status"
      className="space-y-3 rounded-card border-2 border-accent bg-accent-soft p-4 text-ink"
    >
      <p className="font-medium">Temporary password for {name}</p>
      <p className="select-all font-mono text-2xl font-bold tracking-wider">{password}</p>
      <p className="text-sm">
        Send it to them now: it is shown only once. They must choose their own password at the next
        login.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={copy}>
          {copied === 'yes' ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {copied === 'yes' ? 'Copied' : 'Copy'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
      </div>
      {copied === 'no' && <p className="text-sm">Could not copy. Please copy it by hand.</p>}
    </div>
  );
}
