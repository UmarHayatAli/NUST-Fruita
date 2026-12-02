// / (landing page). A simple version with its text from the database (F53); the animated 3D
// landing page is Phase 8 (spec 13.3). The text below shows until the database answers.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getPublicSettings } from '../../api/catalog.js';

const FALLBACK = {
  hero_title: 'Fresh fruit, delivered to your hostel door',
  hero_subtitle: 'Order before noon for same-day evening delivery across NUST H-12 and Islamabad',
  banner_text: 'Cash on delivery · No delivery fee',
};

export default function Landing() {
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });
  if (settings.isPending) {
    return (
      <div className="min-h-80 rounded-hero bg-brand-soft" role="status" aria-label="Loading" />
    );
  }
  const text = { ...FALLBACK, ...settings.data };
  return (
    <section className="rounded-hero bg-brand-soft px-6 py-16 text-center">
      {text.banner_text && (
        <p className="mb-4 text-sm font-medium text-brand-dark">{text.banner_text}</p>
      )}
      <h1 className="break-words font-heading text-4xl font-bold text-brand-dark md:text-5xl">
        {text.hero_title}
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-muted">{text.hero_subtitle}</p>
      <Link
        to="/shop"
        className="mt-8 inline-flex min-h-11 items-center rounded-card bg-brand px-6 font-medium text-white hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        Shop now
      </Link>
    </section>
  );
}
