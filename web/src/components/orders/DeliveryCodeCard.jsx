// The 4-digit delivery code (F24, F34, spec 12.3 DeliveryCodeCard), shown large while the
// order is OUT_FOR_DELIVERY. The customer tells it to the rider at the door; the rider
// enters it to complete the delivery.
import { KeyRound } from 'lucide-react';

export function DeliveryCodeCard({ code, riderName }) {
  return (
    <section
      aria-labelledby="code-title"
      className="rounded-card border-2 border-accent bg-accent-soft p-5 text-center"
    >
      <h2
        id="code-title"
        className="flex items-center justify-center gap-2 font-heading text-lg font-bold text-ink"
      >
        <KeyRound className="h-5 w-5" aria-hidden="true" /> Your delivery code
      </h2>
      <p
        role="img"
        className="my-3 font-heading text-5xl font-bold tracking-[0.4em] text-ink"
        aria-label={`Code ${code.split('').join(' ')}`}
      >
        {code}
      </p>
      <p className="text-sm text-ink">
        {riderName ? `${riderName} is on the way.` : 'Your rider is on the way.'} Tell this code to
        the rider when your fruit arrives. Pay cash on delivery.
      </p>
    </section>
  );
}
