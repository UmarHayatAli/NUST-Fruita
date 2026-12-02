// An on/off switch (e.g. Featured, Active). It is a real button with role="switch", so it
// works with the keyboard and screen readers, and it shows "On"/"Off" in words, not colour
// alone (spec 13.2). `label` names it for screen readers when the column header is visible.
export function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-11 items-center gap-2 rounded-card px-1 text-sm focus-visible:outline-none
        focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-brand' : 'bg-line'
        }`}
        aria-hidden="true"
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow-card transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </span>
      <span className={checked ? 'text-ink' : 'text-muted'}>{checked ? 'On' : 'Off'}</span>
    </button>
  );
}
