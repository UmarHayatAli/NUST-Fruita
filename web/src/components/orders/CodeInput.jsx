// Four large single-digit inputs with the numeric keypad (spec 12.2, 12.3 CodeInput).
// Typing moves to the next box, Backspace to the previous one, and pasting fills all four.
import { useRef } from 'react';

const LENGTH = 4;

// value: array of 4 strings, each '' or one digit.
export function CodeInput({ value, onChange, disabled = false }) {
  const boxes = useRef([]);

  function fill(index, text) {
    const digits = text.replace(/\D/g, '').slice(0, LENGTH - index);
    const next = [...value];
    if (digits === '') next[index] = '';
    else [...digits].forEach((digit, i) => (next[index + i] = digit));
    onChange(next);
    if (digits) boxes.current[Math.min(index + digits.length, LENGTH - 1)]?.focus();
  }

  return (
    <div role="group" aria-label="Delivery code" className="flex justify-center gap-3">
      {value.map((digit, i) => (
        <input
          key={i}
          ref={(el) => (boxes.current[i] = el)}
          aria-label={`Digit ${i + 1}`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={i === 0}
          disabled={disabled}
          value={digit}
          onFocus={(e) => e.target.select()}
          onChange={(e) => fill(i, e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            fill(0, e.clipboardData.getData('text'));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && digit === '' && i > 0) boxes.current[i - 1]?.focus();
          }}
          className="h-16 w-14 rounded-card border border-line bg-surface text-center font-heading text-3xl font-bold text-ink
            focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50"
        />
      ))}
    </div>
  );
}
