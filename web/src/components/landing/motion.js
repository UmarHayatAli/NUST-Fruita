// Motion helpers for the landing page. Everything is readable without them: content is only
// hidden for an animation once the animation is about to run.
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

// Children of `ref` slide up and fade in, one after another, when scrolled to (GSAP).
export function useRevealChildren(ref) {
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (reduced) return undefined;
    let context;
    let stopped = false;
    import('./gsap.js').then(
      ({ gsap }) => {
        if (stopped || !ref.current) return;
        context = gsap.context(() => {
          gsap.from(ref.current.children, {
            y: 32,
            opacity: 0,
            duration: 0.4,
            stagger: 0.12,
            scrollTrigger: { trigger: ref.current, start: 'top 85%', once: true },
          });
        });
      },
      () => {} // not loaded: the content simply stays visible
    );
    return () => {
      stopped = true;
      context?.revert();
    };
  }, [ref, reduced]);
}

// Counts from 0 to `value` once, when `ref` becomes visible.
export function useCountUp(ref, value) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(null); // null: not animating, show the real value
  useEffect(() => {
    if (reduced || !value || !ref.current) return undefined;
    let frame;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now) => {
        const part = Math.min(1, (now - start) / 900);
        setShown(Math.round(value * part));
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
