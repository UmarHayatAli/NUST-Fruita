// "Block this account?" with a required reason (F46, F48). onConfirm(reason) starts the call.
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx';
import { Textarea } from '../ui/Input.jsx';

export function BlockDialog({ name, open, loading, error, onConfirm, onCancel }) {
  const [reason, setReason] = useState('');
  const [tooShort, setTooShort] = useState(false);
  useEffect(() => {
    // Also on closing, so one person's reason never shows for the next.
    setReason('');
    setTooShort(false);
  }, [open]);

  return (
    <ConfirmDialog
      open={open}
      title={`Block ${name}?`}
      confirmLabel="Block"
      danger
      loading={loading}
      error={error}
      onConfirm={() => {
        if (reason.trim().length < 5) return setTooShort(true);
        setTooShort(false);
        return onConfirm(reason.trim());
      }}
      onCancel={onCancel}
    >
      <p className="mb-3">
        They are logged out at once and cannot log in until you unblock them. Past orders stay.
      </p>
      <Textarea
        label="Reason"
        rows={3}
        maxLength={200}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={tooShort ? 'Give a reason of at least 5 characters' : undefined}
      />
    </ConfirmDialog>
  );
}
