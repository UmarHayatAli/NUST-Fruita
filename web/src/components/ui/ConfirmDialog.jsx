// "Are you sure?" dialog (spec 12.3 ConfirmDialog). Esc or Cancel closes it; focus starts on
// Cancel so Enter never confirms a dangerous action by accident.
import { useEffect, useRef } from 'react';
import { Alert } from './Alert.jsx';
import { Button } from './Button.jsx';

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  error,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40" onClick={onCancel} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="relative max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-card bg-surface p-6 shadow-modal"
      >
        <h2 id="confirm-title" className="font-heading text-lg font-bold text-ink">
          {title}
        </h2>
        <div className="text-sm text-muted">{children}</div>
        <Alert>{error}</Alert>
        <div className="flex justify-end gap-3">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
