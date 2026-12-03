// / (F54, spec 13.3, D76, D78): the landing page. Six sections: the hero with the featured fruits,
// how it works, the featured fruits as chapters, the hostels we deliver to, health tips and a last
// call to shop. The text, the fruits and the hostels come from the database. Still and complete
// without animation.
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, KeyRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getFeatured, getPublicSettings } from '../../api/catalog.js';
import { getHostels } from '../../api/me.js';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { toneFor } from '../../components/catalog/tones.js';
import { FruitChapters } from '../../components/landing/FruitChapters.jsx';
import { Hero, pad } from '../../components/landing/Hero.jsx';
import { useCountUp } from '../../components/landing/motion.js';
import { buttonClass } from '../../components/ui/Button.jsx';

// Shown only if the database does not answer.
const FALLBACK = {
  hero_title: 'Fresh fruit, delivered to your hostel door',
  hero_subtitle: 'Order before noon for same-day evening delivery across NUST H-12 and Islamabad',
  banner_text: 'Cash on delivery · No delivery fee',
};

const STEPS = [
  {
    title: 'Choose your fruit',
    text: 'Pick what you like, by the kilo, dozen or piece.',
  },
  {
    title: 'Pick a place and a time',
    text: 'Your hostel or home, and a delivery slot that suits you.',
  },
  {
    title: 'Tell the rider your code',
    text: 'Give your 4-digit code at the door and pay in cash.',
  },
];

const WRAP = 'mx-auto max-w-7xl px-5 md:px-8';
const SECTION_TITLE = 'font-display text-section text-ink';

export default function Landing() {
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });
  const featured = useQuery({ queryKey: ['catalog', 'featured'], queryFn: getFeatured });
  const hostels = useQuery({ queryKey: ['catalog', 'hostels'], queryFn: getHostels });
  const ready = !settings.isPending && !featured.isPending;
  useScrollToHash(ready);

  if (!ready) {
    return (
      <div
        className="-mt-16 min-h-[100svh] bg-brand-soft md:-mt-[72px]"
        role="status"
        aria-label="Loading"
      />
    );
  }
  const text = { ...FALLBACK, ...settings.data };
  const fruits = featured.data ?? [];
  const tips = fruits.filter((p) => p.health_tip);

  return (
    <>
      <Hero
        title={text.hero_title}
        subtitle={text.hero_subtitle}
        banner={text.banner_text}
        fruits={fruits}
      />
      <HowItWorks />
      {fruits.length > 0 && <Featured fruits={fruits} />}
      <Delivered hostels={hostels.data} />
      {tips.length > 0 && <HealthTips tips={tips} />}
      <FinalCall />
    </>
  );
}

// A link to /#how from another page lands here before the sections exist; scroll once they do.
function useScrollToHash(ready) {
  const { hash } = useLocation();
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);
}

function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-16 md:scroll-mt-[72px]">
      <div className={`${WRAP} grid items-center gap-16 py-24 md:py-32 lg:grid-cols-2 lg:gap-20`}>
        <div className="relative pb-10 lg:pb-0">
          <div className="group overflow-hidden rounded-hero">
            <img
              src="/photos/orchard.webp"
              alt="Ripe oranges on the branch"
              width="960"
              height="541"
              loading="lazy"
              decoding="async"
              className="aspect-[4/5] w-full object-cover object-[70%_50%] transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none sm:aspect-[4/3] lg:aspect-[4/5]"
            />
          </div>
          <CodeCard />
        </div>
        <div>
          <h2 id="how-title" className={SECTION_TITLE}>
            How it works
          </h2>
          <p className="mt-5 max-w-md text-lg text-muted">
            Three steps from the shop to your door, and nothing to pay until the fruit is in your
            hands.
          </p>
          <ol className="mt-12">
            {STEPS.map(({ title, text }, i) => (
              <li
                key={title}
                className="group grid grid-cols-[4.5rem_1fr] items-baseline gap-x-4 border-t border-ink/10 py-7 last:border-b md:grid-cols-[6rem_1fr]"
              >
                <span className="font-display text-5xl leading-none text-brand/70 tabular-nums transition-colors duration-300 ease-out group-hover:text-brand md:text-6xl">
                  {pad(i + 1)}
                </span>
                <div>
                  <h3 className="text-xl font-semibold text-ink md:text-2xl">{title}</h3>
                  <p className="mt-1.5 text-lg text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

// The card the customer sees while the rider is on the way (DeliveryCodeCard), as an example.
function CodeCard() {
  return (
    <div
      aria-hidden="true"
      className="absolute bottom-0 right-4 w-[min(78%,300px)] rounded-card border-2 border-accent bg-accent-soft p-4 text-center shadow-lift sm:right-8 sm:p-5 lg:-bottom-8 lg:-right-10"
    >
      <p className="flex items-center justify-center gap-2 font-semibold text-ink">
        <KeyRound className="h-5 w-5" /> Your delivery code
      </p>
      <p className="my-2 font-display text-4xl tracking-[0.3em] text-ink sm:text-5xl">4827</p>
      <p className="text-sm text-ink">Tell this code to the rider. Pay cash.</p>
    </div>
  );
}

// The featured fruits, one chapter each, with where they come from.
function Featured({ fruits }) {
  return (
    <section aria-labelledby="featured-title" className="bg-surface">
      <div className={`${WRAP} py-24 md:py-32`}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="featured-title" className={SECTION_TITLE}>
              Featured fruits
            </h2>
            <p className="mt-5 max-w-md text-lg text-muted">
              Chosen by the shop, with where each one comes from.
            </p>
          </div>
          <Link
            to="/shop"
            className="link-draw inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            See all fruit
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <FruitChapters fruits={fruits} labelledBy="featured-title" />
      </div>
    </section>
  );
}

// The hostels by name, set large on the shop's dark green, then the real numbers.
function Delivered({ hostels = [] }) {
  const number = useRef(null);
  const count = useCountUp(number, hostels.length || undefined);
  const figures = [
    {
      label: 'NUST hostels',
      value: (
        <>
          <span aria-hidden="true">{count ?? '…'}</span>
          <span className="sr-only">{hostels.length}</span>
        </>
      ),
      ref: number,
    },
    { label: 'Delivery fee', value: 'Rs 0' },
    { label: 'Paid at your door', value: 'Cash' },
  ];
  return (
    <section aria-labelledby="delivered-title" className="bg-brand-dark text-white">
      <div className={`${WRAP} py-24 md:py-32`}>
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end lg:gap-16">
          <h2 id="delivered-title" className="max-w-3xl font-display text-section">
            Delivered to your hostel
          </h2>
          <p className="max-w-sm text-lg text-white/80">
            A rider brings your order to your room, or to your home in Islamabad, in the slot you
            chose.
          </p>
        </div>
        {hostels.length > 0 && (
          <ul
            aria-label="Hostels we deliver to"
            className="mt-14 flex flex-wrap gap-x-[0.45em] font-display text-[clamp(2.25rem,1.1rem+3.6vw,4.75rem)] leading-[1.1]"
          >
            {hostels.map((h, i) => (
              <li
                key={h.hostel_id}
                className="text-white transition-colors duration-300 ease-out even:text-white/45 hover:text-accent"
              >
                {h.hostel_name}
                {i < hostels.length - 1 && (
                  <span className="text-accent" aria-hidden="true">
                    {' '}
                    ·
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <dl className="mt-16 grid gap-10 border-t border-white/20 pt-10 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-white/20">
          {figures.map(({ label, value, ref }) => (
            <div key={label} className="flex flex-col-reverse gap-3 sm:px-8 sm:first:pl-0">
              <dt className="text-lg text-white/80">{label}</dt>
              <dd ref={ref} className="font-display text-7xl leading-none tabular-nums md:text-8xl">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

// One card per featured fruit: what it is good for, set large, on the fruit's soft colour.
function HealthTips({ tips }) {
  return (
    <section aria-labelledby="tips-title">
      <div className={`${WRAP} py-24 md:py-32`}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="tips-title" className={SECTION_TITLE}>
            Good for you
          </h2>
          <p className="max-w-sm text-lg text-muted">
            What each featured fruit brings to your day.
          </p>
        </div>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {tips.map((p) => (
            <li
              key={p.product_id}
              className="group relative flex min-h-[15rem] flex-col overflow-hidden rounded-tile p-7 md:min-h-[17rem]"
              style={{ backgroundColor: toneFor(p).soft }}
            >
              <h3 className="text-base font-semibold text-ink">{p.product_name}</h3>
              <p className="relative z-10 mt-auto max-w-[62%] font-display text-[clamp(1.75rem,1.4rem+1vw,2.375rem)] leading-[1.05] text-ink">
                {p.health_tip}
              </p>
              <ProductImage
                src={p.image_url}
                alt=""
                className="absolute -bottom-4 -right-4 h-40 w-40 transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:-rotate-6 group-hover:scale-105 motion-reduce:transition-none md:h-44 md:w-44"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// The last call: large words on mango yellow, the photograph running to the right edge.
function FinalCall() {
  return (
    <section aria-labelledby="final-title" className="relative overflow-hidden bg-accent">
      <div className={`${WRAP} md:grid md:min-h-[min(80svh,720px)] md:grid-cols-2 md:items-center`}>
        <div className="py-20 md:py-28 md:pr-12">
          <h2
            id="final-title"
            className="font-display text-[clamp(3rem,1.8rem+4vw,6rem)] leading-[0.95] text-ink"
          >
            Hungry for something fresh?
          </h2>
          <p className="mt-6 max-w-md text-lg text-ink">
            The whole shop is open: by the kilo, dozen or piece.
          </p>
          <Link to="/shop" className={buttonClass('ink', 'lg', 'mt-9')}>
            Shop now
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="group overflow-hidden max-md:mx-5 max-md:mb-16 max-md:rounded-hero md:absolute md:inset-y-0 md:right-0 md:w-1/2">
        <img
          src="/photos/strawberries.webp"
          alt="A heap of fresh strawberries"
          width="1024"
          height="768"
          loading="lazy"
          decoding="async"
          className="aspect-[4/3] h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none md:aspect-auto"
        />
      </div>
    </section>
  );
}
