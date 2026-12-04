'use client';

/**
 * ROOIEE Logo C — PRISM DROP / 棱晶盲盒
 * A rotating faceted prism with a pulsing core star and orbiting satellites.
 * Pure SVG + CSS animation. `useId` keeps gradient ids unique when the mark
 * appears more than once (header + hero) so defs never collide.
 */

import { useId } from 'react';

interface RooieeMarkProps {
  size?: number;
  /** Draw the orbit ring + satellites. On by default for the hero, off in the header. */
  orbit?: boolean;
  className?: string;
  title?: string;
  /** `color` = neon prism on dark; `ink` = single-colour editorial mark on paper. */
  variant?: 'color' | 'ink';
}

const FACETS = [
  { points: '50,9 85,31 50,50', key: 'a' },
  { points: '85,31 85,69 50,50', key: 'b' },
  { points: '85,69 50,91 50,50', key: 'c' },
  { points: '50,91 15,69 50,50', key: 'd' },
  { points: '15,69 15,31 50,50', key: 'e' },
  { points: '15,31 50,9 50,50', key: 'f' },
];

const FACET_FILLS: Record<string, [string, string]> = {
  a: ['#C9F36B', '#7BE0C4'],
  b: ['#5CE1E6', '#6E8CFF'],
  c: ['#8B7BFF', '#C86BFF'],
  d: ['#FF7A9C', '#FFB37A'],
  e: ['#FFD57A', '#C9F36B'],
  f: ['#7BE0C4', '#5CE1E6'],
};

export default function RooieeMark({
  size = 40,
  orbit = false,
  className = '',
  title = 'ROOIEE',
  variant = 'color',
}: RooieeMarkProps) {
  const raw = useId();
  const uid = raw.replace(/[^a-zA-Z0-9]/g, '');
  const ink = variant === 'ink';
  // Editorial single-colour palette: ink facets + one acid face + paper highlights.
  const inkFaces: Record<string, string> = {
    a: '#171614', b: '#4a4640', c: '#c6f135',
    d: '#171614', e: '#4a4640', f: '#8a857c',
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label={title}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        {FACETS.map((facet) => {
          const [from, to] = FACET_FILLS[facet.key];
          return (
            <linearGradient
              key={facet.key}
              id={`${uid}-${facet.key}`}
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor={from} />
              <stop offset="100%" stopColor={to} />
            </linearGradient>
          );
        })}
        <radialGradient id={`${uid}-core`}>
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="35%" stopColor="#C9F36B" />
          <stop offset="100%" stopColor="#5CE1E6" stopOpacity="0" />
        </radialGradient>
        <filter id={`${uid}-glow`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ambient halo — only on the neon variant */}
      {!ink && (
        <circle
          cx="50"
          cy="50"
          r="34"
          fill={`url(#${uid}-core)`}
          opacity=".35"
          className="fx-mark-breathe"
          style={{ transformOrigin: '50px 50px' }}
        />
      )}

      {orbit && !ink && (
        <g className="fx-mark-orbit" style={{ transformOrigin: '50px 50px' }}>
          <ellipse
            cx="50"
            cy="50"
            rx="46"
            ry="19"
            fill="none"
            stroke="#5CE1E6"
            strokeWidth="1.4"
            strokeOpacity=".55"
            strokeDasharray="4 7"
            transform="rotate(-24 50 50)"
          />
          <circle cx="88" cy="33" r="3.4" fill="#C9F36B" filter={`url(#${uid}-glow)`} />
          <circle cx="12" cy="67" r="2.4" fill="#FF7A9C" filter={`url(#${uid}-glow)`} />
        </g>
      )}

      {/* rotating crystal */}
      <g
        className="fx-mark-spin"
        style={{ transformOrigin: '50px 50px' }}
        filter={ink ? undefined : `url(#${uid}-glow)`}
      >
        <polygon
          points="50,9 85,31 85,69 50,91 15,69 15,31"
          fill={ink ? '#faf8f3' : '#0A0C1C'}
          fillOpacity={ink ? 1 : '.55'}
        />
        {FACETS.map((facet) => (
          <polygon
            key={facet.key}
            points={facet.points}
            fill={ink ? inkFaces[facet.key] : `url(#${uid}-${facet.key})`}
            fillOpacity={ink ? 1 : '.92'}
            stroke={ink ? '#faf8f3' : '#FFFFFF'}
            strokeOpacity={ink ? 0.9 : '.28'}
            strokeWidth={ink ? 1.4 : '.8'}
            strokeLinejoin="miter"
          />
        ))}
        {!ink && (
          <polygon
            points="50,9 85,31 50,50 15,31"
            fill="#FFFFFF"
            fillOpacity=".12"
          />
        )}
      </g>

      {/* pulsing core starlight — neon only; ink variant stays flat */}
      {!ink && (
        <g className="fx-mark-pulse" style={{ transformOrigin: '50px 50px' }}>
          <path
            d="M50 34 C50 45 52 47 66 50 C52 53 50 55 50 66 C50 55 48 53 34 50 C48 47 50 45 50 34Z"
            fill="#FFFFFF"
            filter={`url(#${uid}-glow)`}
          />
          <circle cx="50" cy="50" r="2.6" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
}
