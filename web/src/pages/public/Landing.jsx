// / (F54, spec 13.3): the landing page. Six sections, each about one screen: the hero with the
// featured fruits, how it works, the featured fruits, delivery numbers, health tips and a
// last call to shop. The text, the fruits and the number of hostels come from the database.
// Still and complete without animation.
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getFeatured, getPublicSettings } from '../../api/catalog.js';
import { getHostels } from '../../api/me.js';
import { Price } from '../../components/catalog/Price.jsx';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { StockBadge } from '../../components/catalog/StockBadge.jsx';
import { toneFor } from '../../components/catalog/tones.js';
import { Hero } from '../../components/landing/Hero.jsx';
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
      <Delivered hostels={hostels.data?.length} />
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
      <div className={`${WRAP} grid items-center gap-12 py-24 md:grid-cols-2 md:gap-16 md:py-32`}>
        <div className="group overflow-hidden rounded-hero">
          <img
            src="/photos/orchard.webp"
            alt="Ripe oranges on the branch"
            width="960"
            height="541"
            loading="lazy"
            decoding="async"
            className="aspect-[4/3] w-full object-cover object-[70%_50%] transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none md:aspect-[4/5]"
          />
        </div>
        <div>
          <h2 id="how-title" className={SECTION_TITLE}>
            How it works
          </h2>
          <p className="mt-5 max-w-md text-lg text-muted">
            Three steps from the shop to your door. No card and no delivery fee.
          </p>
          <ol className="mt-10 border-t border-ink/10">
            {STEPS.map(({ title, text }, i) => (
              <li key={title} className="flex gap-6 border-b border-ink/10 py-6">
                <span className="w-8 shrink-0 font-display text-4xl leading-none text-brand">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-xl font-semibold text-ink">{title}</h3>
                  <p className="mt-1 text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

// Six large tiles, each on its fruit's own colour. The fruit rises on hover.
function Featured({ fruits }) {
  return (
    <section aria-labelledby="featured-title" className="bg-surface">
      <div className={`${WRAP} py-24 md:py-32`}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="featured-title" className={SECTION_TITLE}>
            Featured fruits
          </h2>
          <Link
            to="/shop"
            className="link-draw inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            See all fruit
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <ul
          aria-labelledby="featured-title"
          className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 md:mt-12 lg:grid-cols-3"
        >
          {fruits.map((p) => (
            <li key={p.product_id}>
              <Link
                to={`/product/${p.product_id}`}
                className="group flex h-full flex-col rounded-tile p-6 transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-lift
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0 max-sm:rounded-card max-sm:p-4 md:p-7"
                style={{ backgroundColor: toneFor(p).field }}
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="font-display text-xl leading-tight text-ink sm:text-3xl">
                    {p.product_name}
                  </h3>
                  <span className="mt-1 hidden h-10 w-10 sm:flex shrink-0 items-center justify-center rounded-full bg-white/60 text-ink transition-transform duration-300 ease-out group-hover:translate-x-0.5">
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <Price price={p.price} unit={p.unit} className="mt-1" onColour />
                <ProductImage
                  src={p.image_url}
                  alt=""
                  className="mx-auto my-4 aspect-square w-4/5 transition-transform duration-500 ease-out group-hover:-translate-y-2 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
                <div className="mt-auto">
                  <StockBadge status={p.stock_status} left={p.stock_left} unit={p.unit} onColour />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// The real numbers, set large on the shop's dark green.
function Delivered({ hostels }) {
  const number = useRef(null);
  const count = useCountUp(number, hostels);
  const figures = [
    {
      label: 'NUST hostels',
      value: (
        <>
          <span aria-hidden="true">{count ?? '…'}</span>
          <span className="sr-only">{hostels}</span>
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
        <h2 id="delivered-title" className="max-w-3xl font-display text-section">
          Delivered to your hostel
        </h2>
        <p className="mt-5 max-w-lg text-lg text-white/80">
          A rider brings your order to your hostel or home in the slot you chose. You pay when it
          arrives.
        </p>
        <dl className="mt-16 grid gap-10 border-t border-white/20 pt-10 sm:grid-cols-3">
          {figures.map(({ label, value, ref }) => (
            <div key={label} className="flex flex-col-reverse gap-2">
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

// One line per featured fruit: its name set large and what it is good for.
function HealthTips({ tips }) {
  return (
    <section aria-labelledby="tips-title">
      <div className={`${WRAP} grid gap-12 py-24 md:py-32 lg:grid-cols-[1fr_1.7fr] lg:gap-16`}>
        <div>
          <h2 id="tips-title" className={SECTION_TITLE}>
            Good for you
          </h2>
          <p className="mt-5 max-w-sm text-lg text-muted">
            What each featured fruit brings to your day.
          </p>
        </div>
        <ul className="border-t border-ink/10">
          {tips.map((p) => (
            <li
              key={p.product_id}
              className="group grid grid-cols-[56px_1fr] items-center gap-x-5 gap-y-1 border-b border-ink/10 py-5 md:grid-cols-[72px_250px_1fr] md:gap-x-8"
            >
              <span
                className="row-span-2 flex h-14 w-14 items-center justify-center rounded-full md:row-span-1 md:h-[72px] md:w-[72px]"
                style={{ backgroundColor: toneFor(p).soft }}
              >
                <ProductImage
                  src={p.image_url}
                  alt=""
                  className="h-4/5 w-4/5 transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none"
                />
              </span>
              <h3 className="font-display text-2xl leading-tight text-ink md:text-[28px]">
                {p.product_name}
              </h3>
              <p className="text-lg text-ink">{p.health_tip}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FinalCall() {
  return (
    <section aria-labelledby="final-title" className="bg-accent">
      <div className={`${WRAP} grid items-center gap-12 py-20 md:grid-cols-2 md:py-28`}>
        <div>
          <h2 id="final-title" className="font-display text-section text-ink">
            Hungry for something fresh?
          </h2>
          <p className="mt-5 max-w-md text-lg text-ink">
            The whole shop is open: by the kilo, dozen or piece.
          </p>
          <Link to="/shop" className={buttonClass('ink', 'lg', 'mt-9')}>
            Shop now
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
        <div className="group overflow-hidden rounded-hero">
          <img
            src="/photos/strawberries.webp"
            alt="A heap of fresh strawberries"
            width="1024"
            height="768"
            loading="lazy"
            decoding="async"
            className="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        </div>
      </div>
    </section>
  );
}
