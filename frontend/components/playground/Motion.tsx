'use client';

/**
 * ROOIEE motion primitives — zero dependencies, CSS transforms only.
 * Every effect degrades to a static state under prefers-reduced-motion.
 *
 * Performance notes:
 * - One shared matchMedia subscription instead of one per component.
 * - One shared IntersectionObserver for every Reveal on the page.
 * - ScrollProgress / CursorGlow write straight to the DOM inside rAF, so
 *   scrolling never triggers a React re-render of the whole homepage.
 */

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';

/* ---------------------- shared reduced-motion query ---------------------- */

type ReducedListener = (value: boolean) => void;
let sharedMq: MediaQueryList | null = null;
const reducedListeners = new Set<ReducedListener>();

function subscribeReducedMotion(listener: ReducedListener): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!sharedMq) {
    sharedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    sharedMq.addEventListener('change', () => {
      const value = sharedMq!.matches;
      reducedListeners.forEach((fn) => fn(value));
    });
  }
  reducedListeners.add(listener);
  listener(sharedMq.matches);
  return () => {
    reducedListeners.delete(listener);
  };
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => subscribeReducedMotion(setReduced), []);
  return reduced;
}

/* ---------------------------- scroll reveal ---------------------------- */

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  variant?: 'up' | 'pop' | 'blur' | 'enter';
  style?: CSSProperties;
}

let revealObserver: IntersectionObserver | null = null;
const revealCallbacks = new Map<Element, () => void>();

function getRevealObserver(): IntersectionObserver {
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const callback = revealCallbacks.get(entry.target);
          if (callback) {
            callback();
            revealCallbacks.delete(entry.target);
            revealObserver?.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' },
    );
  }
  return revealObserver;
}

export function Reveal({
  children,
  className = '',
  delay = 0,
  variant = 'up',
  style,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = getRevealObserver();
    revealCallbacks.set(el, () => setVisible(true));
    observer.observe(el);
    return () => {
      revealCallbacks.delete(el);
      observer.unobserve(el);
    };
  }, []);

  // v3 future language: `blur` reveals from a soft out-of-focus state on scroll.
  // `enter` plays immediately on mount (above-the-fold hero) so first paint
  // never depends on IntersectionObserver timing.
  const isFuture = variant === 'blur' || variant === 'enter';
  const base = isFuture ? 'fx-reveal-blur' : variant === 'pop' ? 'rx-pop' : 'rx-reveal';
  const visibleNow = variant === 'enter' || visible;
  const shownClass = visibleNow ? (isFuture ? 'is-in' : 'is-visible') : '';

  return (
    <div
      ref={ref}
      className={`${base} ${shownClass} ${className}`}
      style={{ animationDelay: visibleNow ? `${delay}ms` : undefined, ...style }}
    >
      {children}
    </div>
  );
}

/* ------------------------------ 3D tilt ------------------------------- */

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  max?: number;
  glare?: boolean;
}

export function TiltCard({ children, className = '', max = 9, glare = true }: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const onMove = (event: ReactMouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (reduced || !el) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(900px) rotateY(${px * max}deg) rotateX(${-py * max}deg) translateY(-6px)`;
    el.style.setProperty('--mx', `${(px + 0.5) * 100}%`);
    el.style.setProperty('--my', `${(py + 0.5) * 100}%`);
  };

  const onLeave = () => {
    if (ref.current) ref.current.style.transform = '';
  };

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`rx-tilt relative ${className}`}
      style={{ transition: 'transform .5s cubic-bezier(.16,1,.3,1)' }}
    >
      {children}
      {glare && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 hover:opacity-100"
          style={{
            background:
              'radial-gradient(220px circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,.35), transparent 70%)',
          }}
        />
      )}
    </div>
  );
}

/* ----------------------------- magnetic ------------------------------- */

interface MagneticProps {
  children: ReactNode;
  className?: string;
  strength?: number;
}

export function Magnetic({ children, className = '', strength = 0.25 }: MagneticProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const onMove = (event: ReactMouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (reduced || !el) return;
    const rect = el.getBoundingClientRect();
    const dx = (event.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (event.clientY - (rect.top + rect.height / 2)) * strength;
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  };

  const onLeave = () => {
    if (ref.current) ref.current.style.transform = 'translate3d(0,0,0)';
  };

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`inline-block ${className}`}
      style={{ transition: 'transform .45s cubic-bezier(.34,1.56,.64,1)' }}
    >
      {children}
    </div>
  );
}

/* ------------------------------ marquee ------------------------------- */

interface MarqueeProps {
  items: ReactNode[];
  reverse?: boolean;
  speed?: number;
  className?: string;
  gap?: string;
}

export function Marquee({
  items,
  reverse = false,
  speed = 34,
  className = '',
  gap = '16px',
}: MarqueeProps) {
  const group = (key: string, hidden: boolean) => (
    <div
      key={key}
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-center"
      style={{ gap, paddingRight: gap }}
    >
      {items.map((item, index) => (
        <span key={`${key}-${index}`} className="shrink-0">
          {item}
        </span>
      ))}
    </div>
  );

  return (
    <div className={`overflow-hidden ${className}`}>
      <div
        className="flex w-max"
        style={{
          animation: `${reverse ? 'rx-marquee-rev' : 'rx-marquee'} ${speed}s linear infinite`,
        }}
      >
        {group('a', false)}
        {group('b', true)}
      </div>
    </div>
  );
}

/* ------------------------------ count up ------------------------------ */

interface CountUpProps {
  to: number;
  suffix?: string;
  duration?: number;
  className?: string;
}

export function CountUp({ to, suffix = '', duration = 1600, className = '' }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [started, setStarted] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    if (reduced) {
      if (ref.current) ref.current.textContent = `${to.toLocaleString()}${suffix}`;
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (ref.current) {
        ref.current.textContent = `${Math.round(to * eased).toLocaleString()}${suffix}`;
      }
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [started, to, suffix, duration, reduced]);

  return (
    <span ref={ref} className={className}>
      0{suffix}
    </span>
  );
}

/* --------------------------- scroll progress -------------------------- */

export function ScrollProgress({ tone = 'spectrum' }: { tone?: 'spectrum' | 'acid' }) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = barRef.current;
      if (!el) return;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      el.style.width = `${height > 0 ? (window.scrollY / height) * 100 : 0}%`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px]" aria-hidden>
      <div
        ref={barRef}
        className="h-full"
        style={{
          width: '0%',
          background:
            tone === 'acid'
              ? 'var(--ed-acid, #c6f135)'
              : 'linear-gradient(90deg,#C9F36B,#7777F7,#FF8A72,#F4C96B,#F28BBE,#83D5F5)',
          transition: 'width .12s linear',
        }}
      />
    </div>
  );
}

/* ---------------------------- cursor glow ----------------------------- */

export function CursorGlow({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    let x = 0;
    let y = 0;
    const flush = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      el.style.setProperty('--cx', `${x}px`);
      el.style.setProperty('--cy', `${y}px`);
    };
    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
      style={{
        background:
          'radial-gradient(380px circle at var(--cx, 50%) var(--cy, 30%), rgba(119,119,247,.14), transparent 72%)',
      }}
    />
  );
}

/* ------------------------------- confetti ----------------------------- */

interface Bit {
  id: number;
  dx: string;
  dy: string;
  rot: string;
  color: string;
  left: string;
  top: string;
}

const CONFETTI_COLORS = [
  '#C9F36B', '#7777F7', '#FF8A72', '#F4C96B',
  '#F28BBE', '#83D5F5', '#FFE16B', '#A8E6C2',
];

export function useConfetti() {
  const [bits, setBits] = useState<Bit[]>([]);
  const reduced = useReducedMotion();

  const burst = (x: number, y: number) => {
    if (reduced) return;
    const stamp = Date.now();
    const next: Bit[] = Array.from({ length: 20 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 20 + Math.random() * 0.4;
      const distance = 70 + Math.random() * 130;
      return {
        id: stamp + index,
        dx: `${Math.cos(angle) * distance}px`,
        dy: `${Math.sin(angle) * distance + 90}px`,
        rot: `${Math.random() * 720 - 360}deg`,
        color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        left: `${x}px`,
        top: `${y}px`,
      };
    });
    setBits((prev) => [...prev, ...next]);
    window.setTimeout(() => {
      const ids = new Set(next.map((bit) => bit.id));
      setBits((prev) => prev.filter((bit) => !ids.has(bit.id)));
    }, 1300);
  };

  const layer = (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" aria-hidden>
      {bits.map((bit) => (
        <span
          key={bit.id}
          className="rx-confetti-bit"
          style={
            {
              left: bit.left,
              top: bit.top,
              background: bit.color,
              '--dx': bit.dx,
              '--dy': bit.dy,
              '--rot': bit.rot,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );

  return { burst, layer };
}

/* ---------------------------- animated bar ---------------------------- */

interface XpBarProps {
  value: number;
  color?: string;
  className?: string;
  label?: string;
  caption?: string;
  /** Render labels for a dark surface (future theme). */
  onDark?: boolean;
}

export function XpBar({
  value,
  color = 'var(--rx-lime)',
  className = '',
  label,
  caption,
  onDark = false,
}: XpBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setActive(true);
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      {(label || caption) && (
        <div className="mb-2 flex items-baseline justify-between gap-3">
          {label && <span className={`rx-eyebrow ${onDark ? 'text-white/60' : 'text-rx-ink/60'}`}>{label}</span>}
          {caption && (
            <span className={`font-display text-sm font-bold ${onDark ? 'text-white' : 'text-rx-ink'}`}>{caption}</span>
          )}
        </div>
      )}
      <div className={`h-3 w-full overflow-hidden rounded-full ${onDark ? 'bg-white/10' : 'bg-rx-ink/10'}`}>
        <div
          className="h-full rounded-full"
          style={{
            width: active ? `${Math.min(100, Math.max(0, value))}%` : '0%',
            background: color,
            transition: 'width 1.5s cubic-bezier(.16,1,.3,1)',
          }}
        />
      </div>
    </div>
  );
}
