// Slot labels in the style of F17: "Tue 2 Dec" and "4:00–6:00 PM".
// Dates arrive as "2026-12-02" and times as "16:00" (Pakistan time, like the server).

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// "2026-12-02" -> "Tue 2 Dec". Built from the parts, so the browser's time zone cannot
// move it to another day.
export function dayLabel(date) {
  const [y, m, d] = date.split('-').map(Number);
  return DAY.format(new Date(y, m - 1, d)).replace(',', '');
}

const twelve = (time) => {
  const [h, min] = time.split(':').map(Number);
  return { text: `${h % 12 || 12}:${String(min).padStart(2, '0')}`, half: h < 12 ? 'AM' : 'PM' };
};

// "16:00", "18:00" -> "4:00–6:00 PM"; "11:00", "13:00" -> "11:00 AM–1:00 PM"
export function timeRange(start, end) {
  const a = twelve(start);
  const b = twelve(end);
  return a.half === b.half
    ? `${a.text}–${b.text} ${b.half}`
    : `${a.text} ${a.half}–${b.text} ${b.half}`;
}

export const slotLabel = (slot) =>
  `${dayLabel(slot.date)}, ${timeRange(slot.start_time, slot.end_time)}`;
