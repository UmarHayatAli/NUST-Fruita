// The featured fruits as chapters (F54, spec 13.3, D78). On wide screens one photograph stays in
// place while the chapters scroll past; its fruit and colour follow the chapter in the middle of
// the screen. Phones show each chapter with its own photograph. The page scrolls normally,
// nothing moves by itself, and with reduced motion the change is instant.
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Price } from '../catalog/Price.jsx';
import { photoUrl, ProductImage } from '../catalog/ProductImage.jsx';
import { Rating } from '../catalog/Rating.jsx';
import { StockBadge } from '../catalog/StockBadge.jsx';
import { toneFor } from '../catalog/tones.js';
import { buttonClass } from '../ui/Button.jsx';
import { pad } from './Hero.jsx';

// "From Swat"; an origin such as "Imported" is shown as it is.
const origin = (place) => (!place ? 'Featured' : /import/i.test(place) ? place : `From ${place}`);

export function FruitChapters({ fruits, labelledBy }) {
  const [active, setActive] = useState(0);
  const chapters = useRef([]);

  // The chapter that crosses the middle line of the screen is the active one.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number(entry.target.dataset.index));
        }
      },
      { rootMargin: '-50% 0px -50% 0px' }
    );
    chapters.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [fruits]);

  const fruit = fruits[active] ?? fruits[0];
  return (
    <div className="mt-6 lg:mt-12 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16 xl:gap-24">
      <div className="hidden lg:block" aria-hidden="true">
        <div
          className="sticky top-[calc(72px+2rem)] h-[calc(100svh-72px-4rem)] max-h-[760px] overflow-hidden rounded-hero transition-colors duration-700 ease-out motion-reduce:transition-none"
          style={{ backgroundColor: toneFor(fruit).field }}
        >
          {/* Decoration drawn by CSS, like the hero's large word. */}
          <span
            data-number={pad(active + 1)}
            className="absolute left-8 top-6 font-display text-[9rem] leading-none tabular-nums transition-colors duration-700 ease-out before:content-[attr(data-number)] motion-reduce:transition-none"
            style={{ color: toneFor(fruit).deep }}
          />
          {fruits.map((p, i) => (
            <img
              key={p.product_id}
              src={photoUrl(p.image_url)}
              alt=""
              width="800"
              height="800"
              loading="lazy"
              decoding="async"
              className="absolute inset-[13%] h-[74%] w-[74%] object-contain drop-shadow-[0_24px_30px_rgba(21,32,26,0.16)] transition-[transform,opacity] duration-700 ease-out motion-reduce:transition-none"
              style={{
                opacity: i === active ? 1 : 0,
                transform:
                  i === active ? 'none' : `translateY(${i < active ? -8 : 8}%) scale(0.92)`,
              }}
            />
          ))}
        </div>
      </div>

      <ul aria-labelledby={labelledBy}>
        {fruits.map((p, i) => (
          <li
            key={p.product_id}
            ref={(el) => {
              chapters.current[i] = el;
            }}
            data-index={i}
            className="border-t border-ink/10 py-12 first:border-t-0 first:pt-4 lg:flex lg:min-h-[min(64svh,560px)] lg:flex-col lg:justify-center lg:border-t-0 lg:py-14 lg:first:pt-14"
          >
            <div
              className="mb-8 flex aspect-[4/3] items-center justify-center rounded-tile lg:hidden"
              style={{ backgroundColor: toneFor(p).field }}
            >
              <ProductImage src={p.image_url} alt="" className="h-4/5 w-4/5" />
            </div>
            <p className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.14em] text-muted">
              <span className="tabular-nums text-ink">{pad(i + 1)}</span>
              <span className="h-px w-8 bg-ink/25" aria-hidden="true" />
              {origin(p.origin)}
            </p>
            <h3 className="mt-5 break-words font-display text-[clamp(2.75rem,1.9rem+2.8vw,5rem)] leading-[0.95] text-ink">
              {p.product_name}
            </h3>
            {p.description && (
              <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">{p.description}</p>
            )}
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Price price={p.price} unit={p.unit} className="text-xl" />
              <StockBadge status={p.stock_status} left={p.stock_left} unit={p.unit} />
              {p.review_count > 0 && <Rating avg={p.avg_rating} count={p.review_count} />}
            </div>
            <Link
              to={`/product/${p.product_id}`}
              className={buttonClass('primary', 'lg', 'mt-9 self-start')}
            >
              Shop {p.product_name}
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
