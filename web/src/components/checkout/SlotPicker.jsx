// Delivery slot picker (F17, spec 12.3 SlotPicker): open slots grouped by date, each a
// radio button "4:00–6:00 PM · 12 left". Works with react-hook-form's register('slot_id').
import { dayLabel, timeRange } from './slotText.js';

export function SlotPicker({ days, register, selected, error }) {
  if (days.length === 0) {
    return (
      <p className="rounded-input border border-line bg-canvas p-3 text-sm text-muted">
        No delivery slots are open right now. Please check again later.
      </p>
    );
  }
  return (
    <fieldset aria-describedby={error ? 'slot-error' : undefined}>
      <legend className="sr-only">Delivery slot</legend>
      <div className="space-y-4">
        {days.map((day) => (
          <div key={day.date}>
            <p className="mb-2 text-sm font-semibold text-ink">{dayLabel(day.date)}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {day.slots.map((slot) => {
                const checked = String(selected) === String(slot.slot_id);
                return (
                  <label
                    key={slot.slot_id}
                    className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-input border px-3 py-2 text-sm
                      focus-within:ring-2 focus-within:ring-brand ${
                        checked
                          ? 'border-brand bg-brand-soft text-brand-dark'
                          : 'border-line bg-surface text-ink hover:bg-canvas'
                      }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        value={slot.slot_id}
                        className="h-4 w-4 accent-brand"
                        {...register('slot_id')}
                      />
                      {timeRange(slot.start_time, slot.end_time)}
                    </span>
                    <span className={slot.remaining <= 3 ? 'font-medium text-berry' : 'text-muted'}>
                      {slot.remaining} left
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {error && (
        <p id="slot-error" className="mt-2 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
