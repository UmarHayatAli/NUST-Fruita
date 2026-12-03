// The landing hero (F54, spec 13.3, D76, D78): the shop's featured fruits as real photographs on a
// field in the chosen fruit's own colour, with the fruit's name set very large behind it. The
// round buttons, the arrows or the arrow keys choose another fruit: it turns in like a wheel and
// the name and the colour follow. Nothing moves by itself; with reduced motion the change is
// instant.
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Price } from '../catalog/Price.jsx';
import { FIRST, photoUrl } from '../catalog/ProductImage.jsx';
import { brightest, toneFor } from '../catalog/tones.js';
import { buttonClass } from '../ui/Button.jsx';

const WRAP = 'mx-auto w-full max-w-7xl px-5 md:px-8';
const STEP = 36; // degrees between two fruits on the wheel
export const pad = (n) => String(n).padStart(2, '0');

// Where fruit i stands on the wheel when fruit `index` is in front: 0 in front, -1 just gone
// to the left, 1 waiting on the right. The shorter way round is used.
function placeOf(i, index, count) {
  let place = (i - index + count) % count;
  if (place > count / 2) place -= count;
  return place;
}

// The word set large behind the fruit: the last word of its name ("Sindhri Mango" is "Mango").
// It is decoration (the name is also written in the bar below), so it is drawn by CSS from
// data-word: decorative text has no contrast rule (WCAG 1.4.3), and screen readers skip it.
// Its size follows its length, so short and long names both span the stage (cqw: stage width;
// Gloock letters are about 0.66 of the font size wide).
function bigWord(name) {
  const word = name.trim().split(/\s+/).pop();
  return { word, size: `min(17rem, ${(104 / (0.66 * Math.max(word.length, 4))).toFixed(1)}cqw)` };
}

export function Hero({ title, subtitle, banner, fruits }) {
  const [index, setIndex] = useState(() => brightest(fruits));
  const fruit = fruits[index];
  const choose = (i) => setIndex((i + fruits.length) % fruits.length);
  return (
    <section
      aria-labelledby="hero-title"
      className="relative -mt-16 flex min-h-[100svh] flex-col overflow-hidden bg-brand-soft transition-colors duration-700 ease-out motion-reduce:transition-none md:-mt-[72px]"
      style={fruit ? { backgroundColor: toneFor(fruit).field } : undefined}
    >
      <div
        className={`${WRAP} grid flex-1 items-center gap-x-10 gap-y-4 pb-6 pt-24 md:pt-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]`}
      >
        <div className="relative z-10 max-w-xl">
          {banner && (
            <p className="inline-flex rounded-full bg-white/55 px-3.5 py-1.5 text-sm font-semibold text-ink motion-safe:animate-rise-in">
              {banner}
            </p>
          )}
          <h1
            id="hero-title"
            className="mt-6 break-words font-display text-hero text-ink motion-safe:animate-rise-in motion-safe:[animation-delay:80ms]"
          >
            {title}
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-ink motion-safe:animate-rise-in motion-safe:[animation-delay:160ms]">
            {subtitle}
          </p>
          <div className="mt-9 flex flex-wrap gap-3 motion-safe:animate-rise-in motion-safe:[animation-delay:240ms]">
            <Link to="/shop" className={buttonClass('primary', 'lg', 'w-full sm:w-auto')}>
              Shop now
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <a href="#how" className={buttonClass('outline', 'lg', 'w-full sm:w-auto')}>
              How delivery works
            </a>
          </div>
        </div>
        {fruit && <Stage fruits={fruits} index={index} />}
      </div>
      {fruit && <Picker fruits={fruits} index={index} onChoose={choose} />}
    </section>
  );
}

// The fruit's name very large, the photographs on the wheel, and a soft shadow on the ground.
function Stage({ fruits, index }) {
  const count = fruits.length;
  return (
    <div className="pointer-events-none relative mx-auto aspect-square w-full max-w-[min(86vw,600px,calc(100svh-17rem))] select-none [container-type:inline-size] motion-safe:animate-fruit-in motion-safe:[animation-delay:120ms]">
      {fruits.map((p, i) => {
        const place = placeOf(i, index, count);
        const { word, size } = bigWord(p.product_name);
        return (
          <span
            key={p.product_id}
            aria-hidden="true"
            data-word={word}
            className="absolute inset-x-[-10%] top-[30%] whitespace-nowrap text-center font-display leading-none transition-[transform,opacity] duration-700 ease-out before:content-[attr(data-word)] motion-reduce:transition-none"
            style={{
              color: toneFor(p).deep,
              fontSize: size,
              opacity: place === 0 ? 1 : 0,
              transform: `translateY(${-50 + Math.sign(place) * 14}%)`,
            }}
          />
        );
      })}
      {fruits.map((p, i) => {
        const place = placeOf(i, index, count);
        return (
          <img
            key={p.product_id}
            src={photoUrl(p.image_url)}
            alt={place === 0 ? p.product_name : ''}
            aria-hidden={place === 0 ? undefined : true}
            width="800"
            height="800"
            decoding="async"
            loading={place === 0 ? 'eager' : 'lazy'}
            {...(place === 0 ? FIRST : {})}
            className="pointer-events-none absolute inset-0 h-full w-full origin-[50%_150%] select-none object-contain p-[6%] drop-shadow-[0_24px_30px_rgba(21,32,26,0.18)] transition-[transform,opacity] ease-out [transition-duration:900ms,450ms] motion-reduce:transition-none"
            style={{ transform: `rotate(${place * STEP}deg)`, opacity: place === 0 ? 1 : 0 }}
          />
        );
      })}
    </div>
  );
}

const ROUND =
  'flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-ink ring-1 ring-inset ring-ink/40 transition-[background-color,box-shadow,transform] duration-200 ease-out hover:bg-white/60 hover:ring-ink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand active:scale-95 motion-reduce:active:scale-100';

// The bar along the bottom: count and arrows, one round button per fruit, the chosen fruit.
function Picker({ fruits, index, onChoose }) {
  const buttons = useRef([]);
  const fruit = fruits[index];
  const count = fruits.length;

  // Left and right arrow keys move through the fruits, like a set of tabs.
  function onKeyDown(e) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = (index + move + count) % count;
    onChoose(next);
    buttons.current[next]?.focus();
  }

  return (
    <div
      className={`${WRAP} relative z-10 pb-6 motion-safe:animate-rise-in motion-safe:[animation-delay:320ms] md:pb-8`}
    >
      <div className="flex flex-col gap-5 border-t border-ink/15 pt-5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-8 lg:pt-6">
        <div className="flex items-center justify-between gap-4 lg:justify-start">
          <p
            className="font-display text-2xl tabular-nums leading-none text-ink"
            aria-hidden="true"
          >
            {pad(index + 1)}
            <span className="text-ink/60"> / {pad(count)}</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Previous fruit"
              className={ROUND}
              onClick={() => onChoose(index - 1)}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next fruit"
              className={ROUND}
              onClick={() => onChoose(index + 1)}
            >
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Choose a fruit"
          onKeyDown={onKeyDown}
          className="flex flex-wrap gap-1.5 sm:gap-2"
        >
          {fruits.map((p, i) => (
            <button
              key={p.product_id}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              aria-pressed={i === index}
              aria-label={p.product_name}
              onClick={() => onChoose(i)}
              className="h-12 w-12 rounded-full bg-white/45 p-1.5 ring-2 ring-transparent transition-[background-color,box-shadow,transform] duration-200 ease-out
                hover:-translate-y-0.5 hover:bg-white/80 focus-visible:outline-none focus-visible:ring-brand active:scale-95 aria-pressed:bg-white aria-pressed:ring-ink
                motion-reduce:transform-none md:h-14 md:w-14"
            >
              <img
                src={photoUrl(p.image_url)}
                alt=""
                width="800"
                height="800"
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-5 lg:justify-end">
          <div aria-live="polite" className="min-w-0 lg:text-right">
            <p className="truncate font-display text-2xl leading-tight text-ink md:text-[28px]">
              {fruit.product_name}
            </p>
            <Price price={fruit.price} unit={fruit.unit} className="mt-0.5" onColour />
          </div>
          <Link
            to={`/product/${fruit.product_id}`}
            aria-label={`View ${fruit.product_name}`}
            className={buttonClass('ink', 'md', 'shrink-0')}
          >
            View
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
