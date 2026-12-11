// / (F54, spec 13.3, D76, D78): the landing page. Five sections: the hero with the featured fruits,
// the featured fruits as chapters, what customers say (real reviews), health tips and a last call
// to shop. The text, the fruits and the reviews come from the database. Still and complete without
// animation.
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Quote, Star } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getFeatured, getLatestReviews, getPublicSettings } from '../../api/catalog.js';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { Stars } from '../../components/catalog/Rating.jsx';
import { toneFor } from '../../components/catalog/tones.js';
import { FruitChapters } from '../../components/landing/FruitChapters.jsx';
import { Hero } from '../../components/landing/Hero.jsx';
import { buttonClass } from '../../components/ui/Button.jsx';

// Shown only if the database does not answer.
const FALLBACK = {
  hero_title: 'Fresh fruit, delivered to your hostel door',
  hero_subtitle: 'Order before noon for same-day evening delivery across NUST H-12 and Islamabad',
  banner_text: 'Cash on delivery · No delivery fee',
};

const WRAP = 'mx-auto max-w-7xl px-5 md:px-8';
const SECTION_TITLE = 'font-display text-section text-ink';

export default function Landing() {
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });
  const featured = useQuery({ queryKey: ['catalog', 'featured'], queryFn: getFeatured });
  const reviews = useQuery({
    queryKey: ['catalog', 'reviews', 'latest'],
    queryFn: getLatestReviews,
  });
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
      {fruits.length > 0 && <Featured fruits={fruits} />}
      {reviews.data?.reviews.length > 0 && <Reviews {...reviews.data} />}
      {tips.length > 0 && <HealthTips tips={tips} />}
      <FinalCall />
    </>
  );
}

// A link to /#reviews from another page lands here before the sections exist; scroll once they do.
function useScrollToHash(ready) {
  const { hash } = useLocation();
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);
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

// What customers say: the shop-wide average on the orchard photograph, and the newest good
// reviews, each with the fruit it is about. Real rows from the reviews table.
function Reviews({ average, total, reviews }) {
  return (
    <section
      id="reviews"
      aria-labelledby="reviews-title"
      className="scroll-mt-16 bg-brand-dark text-white md:scroll-mt-[72px]"
    >
      <div
        className={`${WRAP} grid items-center gap-14 py-24 md:py-32 lg:grid-cols-[5fr_7fr] lg:gap-16`}
      >
        <div className="relative pb-10 lg:pb-0">
          <div className="group overflow-hidden rounded-hero">
            <img
              src="/photos/orchard.webp"
              alt="Ripe oranges on the branch"
              width="960"
              height="541"
              loading="lazy"
              decoding="async"
              className="aspect-[4/3] w-full object-cover object-[70%_50%] transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none lg:aspect-[4/5]"
            />
          </div>
          <div className="absolute bottom-0 left-4 rounded-card bg-accent-soft px-6 py-5 text-ink shadow-lift sm:left-8 lg:-bottom-8 lg:-right-8 lg:left-auto">
            <p className="flex items-baseline gap-2">
              <span className="font-display text-6xl leading-none tabular-nums">
                {average?.toFixed(1)}
              </span>
              <span className="text-lg text-ink/70">/ 5</span>
            </p>
            <p
              role="img"
              aria-label={`Average ${average?.toFixed(1)} out of 5`}
              className="mt-2 flex gap-0.5"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  aria-hidden="true"
                  className={`h-5 w-5 ${n <= Math.round(average) ? 'fill-accent text-accent' : 'text-ink/20'}`}
                />
              ))}
            </p>
            <p className="mt-2 text-sm text-ink/80">
              from {total} review{total === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <div>
          <h2 id="reviews-title" className="font-display text-section">
            What customers say
          </h2>
          <p className="mt-5 max-w-md text-lg text-white/80">
            Reviews from customers, written after their fruit was delivered.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {reviews.map((r) => (
              <li
                key={r.review_id}
                className="flex flex-col rounded-card bg-white/[0.06] p-6 ring-1 ring-inset ring-white/10 transition-colors duration-300 hover:bg-white/10"
              >
                <div className="flex items-center justify-between">
                  <Stars rating={r.rating} />
                  <Quote className="h-6 w-6 text-accent/60" aria-hidden="true" />
                </div>
                <blockquote className="mt-4 flex-1 text-lg leading-relaxed text-white">
                  {r.comment}
                </blockquote>
                <Link
                  to={`/product/${r.product_id}`}
                  className="group mt-6 flex items-center gap-3 rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ProductImage
                    src={r.image_url}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-full bg-white/90 p-1"
                  />
                  <span className="text-sm">
                    <span className="block font-semibold text-white">{r.reviewer_first_name}</span>
                    <span className="text-white/70 group-hover:text-accent group-hover:underline">
                      {r.product_name}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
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
