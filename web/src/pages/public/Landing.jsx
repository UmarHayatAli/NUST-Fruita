// / (F54, spec 13.3): the animated landing page. Six sections; the text, the featured fruits
// and the number of hostels come from the database. Still and complete without animation.
import { useQuery } from '@tanstack/react-query';
import { Banknote, KeyRound, MapPin, ShoppingBasket } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { getFeatured, getPublicSettings } from '../../api/catalog.js';
import { getHostels } from '../../api/me.js';
import { ProductCard } from '../../components/catalog/ProductCard.jsx';
import { Hero } from '../../components/landing/Hero.jsx';
import { useCountUp, useRevealChildren } from '../../components/landing/motion.js';
import { waLink } from '../../components/orders/contact.js';
import { Card } from '../../components/ui/Card.jsx';

// Shown only if the database does not answer.
const FALLBACK = {
  hero_title: 'Fresh fruit, delivered to your hostel door',
  hero_subtitle: 'Order before noon for same-day evening delivery across NUST H-12 and Islamabad',
  banner_text: 'Cash on delivery · No delivery fee',
};

const STEPS = [
  {
    Icon: ShoppingBasket,
    title: 'Choose your fruit',
    text: 'Pick what you like, by the kilo, dozen or piece.',
  },
  {
    Icon: MapPin,
    title: 'Pick a place and a time',
    text: 'Your hostel or home, and a delivery slot that suits you.',
  },
  {
    Icon: KeyRound,
    title: 'Tell the rider your code',
    text: 'Give your 4-digit code and pay cash at your door.',
  },
];

export default function Landing() {
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });
  const featured = useQuery({ queryKey: ['catalog', 'featured'], queryFn: getFeatured });
  const hostels = useQuery({ queryKey: ['catalog', 'hostels'], queryFn: getHostels });
  if (settings.isPending) {
    return (
      <div
        className="min-h-[70vh] rounded-hero bg-accent-soft"
        role="status"
        aria-label="Loading"
      />
    );
  }
  const text = { ...FALLBACK, ...settings.data };
  const fruits = featured.data ?? [];
  const tips = fruits.filter((p) => p.health_tip);

  return (
    <div className="space-y-16">
      <Hero title={text.hero_title} subtitle={text.hero_subtitle} banner={text.banner_text} />
      <HowItWorks />
      {fruits.length > 0 && <Featured fruits={fruits} />}
      <Delivered hostels={hostels.data?.length} />
      {tips.length > 0 && <HealthTips tips={tips} />}
      <FinalCall whatsapp={text.support_whatsapp} />
    </div>
  );
}

const Heading = ({ id, children }) => (
  <h2 id={id} className="mb-6 text-center font-heading text-3xl font-bold text-ink">
    {children}
  </h2>
);

function HowItWorks() {
  const list = useRef(null);
  useRevealChildren(list);
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-6">
      <Heading id="how-title">How it works</Heading>
      <ol ref={list} className="grid gap-4 md:grid-cols-3">
        {STEPS.map(({ Icon, title, text }, i) => (
          <li key={title} className="flex">
            <Card className="flex-1 space-y-2 text-center">
              <Icon className="mx-auto h-10 w-10 text-brand" aria-hidden="true" />
              <h3 className="font-heading text-lg font-semibold text-ink">
                {i + 1}. {title}
              </h3>
              <p className="text-muted">{text}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Horizontal scroll-snap carousel; the cards tilt a little on hover (CSS only).
function Featured({ fruits }) {
  return (
    <section aria-labelledby="featured-title">
      <Heading id="featured-title">Featured fruits</Heading>
      <ul
        tabIndex={0}
        aria-labelledby="featured-title"
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-2 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {fruits.map((p) => (
          <li
            key={p.product_id}
            className="flex w-56 shrink-0 snap-center flex-col gap-2 transition-transform duration-200 motion-safe:hover:-rotate-1 motion-safe:hover:scale-[1.02]"
          >
            <ProductCard product={p} />
            {p.health_tip && <p className="px-1 text-sm text-muted">{p.health_tip}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Delivered({ hostels }) {
  const number = useRef(null);
  const count = useCountUp(number, hostels);
  return (
    <section
      aria-labelledby="delivered-title"
      className="rounded-hero bg-brand-soft px-6 py-12 text-center"
    >
      <Heading id="delivered-title">Delivered to your hostel</Heading>
      <div className="grid gap-6 sm:grid-cols-3">
        <div>
          <MapPin className="mx-auto mb-2 h-8 w-8 text-brand" aria-hidden="true" />
          <p ref={number} className="text-4xl font-bold text-brand-dark">
            <span aria-hidden="true">{count ?? '…'}</span>
            <span className="sr-only">{hostels}</span>
          </p>
          <p className="text-ink">NUST hostels</p>
        </div>
        <div>
          <ShoppingBasket className="mx-auto mb-2 h-8 w-8 text-brand" aria-hidden="true" />
          <p className="text-4xl font-bold text-brand-dark">Rs 0</p>
          <p className="text-ink">No delivery fee</p>
        </div>
        <div>
          <Banknote className="mx-auto mb-2 h-8 w-8 text-brand" aria-hidden="true" />
          <p className="text-4xl font-bold text-brand-dark">Cash</p>
          <p className="text-ink">Cash on delivery</p>
        </div>
      </div>
    </section>
  );
}

// A slow marquee. It stops on hover, on keyboard focus and for reduced motion, where the strip
// can be scrolled by hand instead.
function HealthTips({ tips }) {
  const row = (copy) => (
    <ul
      key={copy}
      aria-hidden={copy === 1 || undefined}
      className={`flex shrink-0 gap-4 pr-4 ${copy === 1 ? 'motion-reduce:hidden' : ''}`}
    >
      {tips.map((p) => (
        <li
          key={p.product_id}
          className="whitespace-nowrap rounded-full bg-accent-soft px-4 py-2 text-ink"
        >
          <span className="font-semibold">{p.product_name}:</span> {p.health_tip}
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="tips-title">
      <Heading id="tips-title">Good for you</Heading>
      <div
        tabIndex={0}
        role="group"
        aria-labelledby="tips-title"
        className="group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand motion-reduce:overflow-x-auto"
      >
        <div className="flex w-max animate-marquee group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] group-focus:[animation-play-state:paused] motion-reduce:animate-none">
          {row(0)}
          {row(1)}
        </div>
      </div>
    </section>
  );
}

function FinalCall({ whatsapp }) {
  return (
    <footer className="space-y-5 border-t border-line py-10 text-center">
      <p className="font-heading text-2xl font-bold text-ink">Hungry for something fresh?</p>
      <Link
        to="/shop"
        className="inline-flex min-h-11 items-center rounded-card bg-brand px-6 font-medium text-white hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        Shop now
      </Link>
      <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-6 text-brand">
        <Link to="/shop" className="inline-flex min-h-11 items-center hover:underline">
          All fruit
        </Link>
        <a href="#how" className="inline-flex min-h-11 items-center hover:underline">
          How it works
        </a>
        {whatsapp && (
          <a
            href={waLink(whatsapp)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center hover:underline"
          >
            WhatsApp us
          </a>
        )}
      </nav>
      <p className="text-sm text-muted">NUST FRUITA, NUST H-12, Islamabad</p>
    </footer>
  );
}
