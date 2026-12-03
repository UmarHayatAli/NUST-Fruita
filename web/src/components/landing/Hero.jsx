// The landing hero (F54, spec 13.3, D76): the shop's featured fruits as real photographs on a
// field in the chosen fruit's own colour. Choosing another fruit turns it in like a wheel and
// the colour follows. Nothing moves by itself; with reduced motion the change is instant.
import { ArrowRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Price } from '../catalog/Price.jsx';
import { FIRST } from '../catalog/ProductImage.jsx';
import { brightest, toneFor } from '../catalog/tones.js';
import { buttonClass } from '../ui/Button.jsx';

const STEP = 36; // degrees between two fruits on the wheel

// Where fruit i stands on the wheel when fruit `index` is in front: 0 in front, -1 just gone
// to the left, 1 waiting on the right. The shorter way round is used.
function placeOf(i, index, count) {
  let place = (i - index + count) % count;
  if (place > count / 2) place -= count;
  return place;
}

export function Hero({ title, subtitle, banner, fruits }) {
  const [index, setIndex] = useState(() => brightest(fruits));
  const fruit = fruits[index];
  return (
    <section
      aria-labelledby="hero-title"
      className="relative -mt-16 overflow-hidden bg-brand-soft transition-colors duration-700 ease-out motion-reduce:transition-none md:-mt-[72px]"
      style={fruit ? { backgroundColor: toneFor(fruit).field } : undefined}
    >
      <div className="mx-auto grid min-h-[100svh] max-w-7xl items-center gap-x-12 gap-y-10 px-5 pb-12 pt-24 lg:grid-cols-[1.08fr_1fr] md:px-8 md:pb-16 md:pt-28">
        <div className="max-w-xl">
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
        {fruit && <Wheel fruits={fruits} index={index} onChoose={setIndex} />}
      </div>
    </section>
  );
}

function Wheel({ fruits, index, onChoose }) {
  const buttons = useRef([]);
  const fruit = fruits[index];
  const count = fruits.length;

  // Left and right arrows move through the fruits, like a set of tabs.
  function onKeyDown(e) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = (index + move + count) % count;
    onChoose(next);
    buttons.current[next]?.focus();
  }

  return (
    <div className="mx-auto w-full max-w-[min(82vw,560px)] motion-safe:animate-fruit-in motion-safe:[animation-delay:120ms]">
      <div className="pointer-events-none relative aspect-square">
        <div className="absolute inset-[6%] rounded-full bg-white/30" aria-hidden="true" />
        <div
          className="absolute inset-x-[20%] bottom-[5%] h-[8%] rounded-[50%] bg-ink/20 blur-2xl"
          aria-hidden="true"
        />
        {fruits.map((p, i) => {
          const place = placeOf(i, index, count);
          return (
            <img
              key={p.product_id}
              src={p.image_url}
              alt={place === 0 ? p.product_name : ''}
              aria-hidden={place === 0 ? undefined : true}
              width="800"
              height="800"
              decoding="async"
              loading={place === 0 ? 'eager' : 'lazy'}
              {...(place === 0 ? FIRST : {})}
              className="pointer-events-none absolute inset-0 h-full w-full origin-[50%_150%] select-none object-contain p-[5%] transition-[transform,opacity] ease-out [transition-duration:900ms,450ms] motion-reduce:transition-none"
              style={{
                transform: `rotate(${place * STEP}deg)`,
                opacity: place === 0 ? 1 : 0,
              }}
            />
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div aria-live="polite">
          <p className="font-display text-3xl leading-tight text-ink md:text-4xl">
            {fruit.product_name}
          </p>
          <Price price={fruit.price} unit={fruit.unit} className="mt-1 text-lg" onColour />
        </div>
        <Link
          to={`/product/${fruit.product_id}`}
          className="link-draw inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          View {fruit.product_name}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div
        role="group"
        aria-label="Choose a fruit"
        onKeyDown={onKeyDown}
        className="mt-5 flex flex-wrap gap-1.5 sm:gap-2"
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
            className="h-12 w-12 rounded-full bg-white/50 p-1.5 ring-2 ring-transparent transition-[background-color,box-shadow,transform] duration-200 ease-out
              hover:-translate-y-0.5 hover:bg-white/80 focus-visible:outline-none focus-visible:ring-brand active:scale-95 aria-pressed:bg-white aria-pressed:ring-ink
              motion-reduce:transform-none md:h-14 md:w-14"
          >
            <img
              src={p.image_url}
              alt=""
              width="800"
              height="800"
              loading="lazy"
              className="h-full w-full object-contain"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
