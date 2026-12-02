// The landing hero (F54, spec 13.3): the text first, then the 3D fruits behind it. A still
// picture is shown instead when the visitor prefers reduced motion, when WebGL is missing or
// fails, or on devices with less than 4 GB of memory.
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefersReducedMotion } from './motion.js';

const HeroScene = lazy(() => import('./HeroScene.jsx'));

function hasWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // give the context back
    return Boolean(gl);
  } catch {
    return false;
  }
}

// If the 3D code fails to load or crashes, the page carries on with the still picture.
class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function useCanvasAllowed() {
  const reduced = usePrefersReducedMotion();
  const [ready, setReady] = useState(false);
  // Only after the text has painted and the page is idle.
  useEffect(() => {
    if (reduced || navigator.deviceMemory < 4 || !hasWebGL()) return undefined;
    const start = () => setReady(true);
    if (!window.requestIdleCallback) {
      const timer = setTimeout(start, 1200);
      return () => clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(start, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }, [reduced]);
  return ready && !reduced;
}

export function Hero({ title, subtitle, banner }) {
  const allowed = useCanvasAllowed();
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const section = useRef(null);
  const progress = useRef(0);
  const showCanvas = allowed && !failed;
  const onReady = useCallback(() => setDrawn(true), []);
  const onFail = useCallback(() => setFailed(true), []);

  // Scrolling over the first 150 % of the screen height moves the camera (GSAP ScrollTrigger).
  useEffect(() => {
    if (!showCanvas) return undefined;
    let trigger;
    let stopped = false;
    import('./gsap.js').then(({ ScrollTrigger }) => {
      if (stopped) return;
      trigger = ScrollTrigger.create({
        trigger: section.current,
        start: 'top top',
        end: () => `+=${window.innerHeight * 1.5}`,
        scrub: true,
        onUpdate: (self) => {
          progress.current = self.progress;
        },
      });
    }, onFail);
    return () => {
      stopped = true;
      trigger?.kill();
    };
  }, [showCanvas, onFail]);

  return (
    <section
      ref={section}
      className="relative flex min-h-[70vh] items-center justify-center overflow-hidden rounded-hero bg-accent-soft px-6 py-36 sm:py-16"
    >
      {!(showCanvas && drawn) && (
        <img
          src="/hero.webp"
          alt=""
          width="1280"
          height="720"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {showCanvas && (
        <SceneBoundary onFail={onFail}>
          <Suspense fallback={null}>
            <HeroScene progress={progress} onReady={onReady} onFail={onFail} />
          </Suspense>
        </SceneBoundary>
      )}
      {/* A soft-edged panel keeps the text readable whatever floats behind it. */}
      <div className="relative max-w-3xl bg-[radial-gradient(closest-side,theme(colors.accent.soft)_65%,transparent)] px-10 py-14 text-center">
        {banner && <p className="mb-3 text-sm font-medium text-brand-dark">{banner}</p>}
        <h1 className="break-words font-heading text-4xl font-bold text-brand-dark md:text-5xl">
          {title}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-ink">{subtitle}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            to="/shop"
            className="inline-flex min-h-11 items-center rounded-card bg-brand px-6 font-medium text-white hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Shop now
          </Link>
          <a
            href="#how"
            className="inline-flex min-h-11 items-center rounded-card border border-line bg-surface px-6 font-medium text-ink hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            How delivery works
          </a>
        </div>
      </div>
    </section>
  );
}
