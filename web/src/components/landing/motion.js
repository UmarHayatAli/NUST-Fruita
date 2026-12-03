// Motion helpers for the landing page. Everything is readable without them: a number is only
// counted up once it is about to be seen, and never for reduced motion.
import { useEffect, useState, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(QUERY);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => window.matchMedia(QUERY).matches
  );
}

// Counts from 0 to `value` once, when `ref` becomes visible.
export function useCountUp(ref, value) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(null); // null: not animating, show the real value
  useEffect(() => {
    if (reduced || !value || !ref.current) return undefined;
    let frame;
    setShown(0); // the section is still below the screen: start from zero there
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now) => {
        const part = Math.min(1, (now - start) / 900);
        const eased = 1 - (1 - part) ** 3; // fast start, soft landing
        setShown(Math.round(value * eased));
        if (part < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      setShown(null);
    };
  }, [ref, value, reduced]);
  return shown ?? value;
}
