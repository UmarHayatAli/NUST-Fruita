// / (landing page). A simple version for now; the animated 3D landing page with text from the
// database is Phase 8 (spec 13.3).
import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <section className="rounded-hero bg-brand-soft px-6 py-16 text-center">
      <h1 className="font-heading text-4xl font-bold text-brand-dark md:text-5xl">
        Fresh fruit, delivered to your hostel door
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-muted">
        Order before noon for same-day evening delivery across NUST H-12 and Islamabad. Cash on
        delivery, no delivery fee.
      </p>
      <Link
        to="/shop"
        className="mt-8 inline-flex min-h-11 items-center rounded-card bg-brand px-6 font-medium text-white hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        Shop now
      </Link>
    </section>
  );
}
