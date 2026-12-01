/**
 * ROOIEE graphic language — abstract geometric objects built with CSS/SVG only.
 * No images, no 3D library, no runtime cost beyond compositor transforms.
 * Brief §08: rounded cubes, spheres, rings, arches, tunnels, modular structures.
 * Colors use backgroundColor + brightness/gradient overlays (no color-mix)
 * so the shapes render identically in every modern browser.
 */

import type { CSSProperties, ReactNode } from 'react';

/* ------------------------------- cube -------------------------------- */

export function GeoCube({
  size = 96,
  color = '#7777F7',
  className = '',
}: {
  size?: number;
  color?: string;
  className?: string;
}) {
  const half = size / 2;
  const faces: { transform: string; brightness: number }[] = [
    { transform: `translateZ(${half}px)`, brightness: 1 },
    { transform: `rotateY(180deg) translateZ(${half}px)`, brightness: 0.72 },
    { transform: `rotateY(90deg) translateZ(${half}px)`, brightness: 1.18 },
    { transform: `rotateY(-90deg) translateZ(${half}px)`, brightness: 0.88 },
    { transform: `rotateX(90deg) translateZ(${half}px)`, brightness: 1.32 },
    { transform: `rotateX(-90deg) translateZ(${half}px)`, brightness: 0.6 },
  ];

  return (
    <div
      className={className}
      style={{ width: size, height: size, perspective: 900 }}
      aria-hidden
    >
      <div
        className="rx-spin3d"
        style={{ position: 'relative', width: '100%', height: '100%', transformStyle: 'preserve-3d' }}
      >
        {faces.map((face, index) => (
          <div
            key={index}
            style={{
              position: 'absolute',
              inset: 0,
              transform: face.transform,
              backgroundColor: color,
              filter: `brightness(${face.brightness})`,
              borderRadius: size * 0.16,
              border: '1px solid rgba(255,255,255,.35)',
              boxShadow: 'inset 0 0 30px rgba(255,255,255,.18)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ sphere -------------------------------- */

export function GeoSphere({
  size = 110,
  color = '#C9F36B',
  className = '',
}: {
  size?: number;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={className}
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: color,
        backgroundImage:
          'radial-gradient(circle at 30% 26%, rgba(255,255,255,.92) 0%, rgba(255,255,255,.3) 20%, rgba(255,255,255,0) 46%, rgba(0,0,0,.08) 72%, rgba(0,0,0,.3) 100%)',
        boxShadow: `inset -12px -16px 28px rgba(0,0,0,.16), 0 24px 46px ${color}66`,
      }}
    />
  );
}

/* ------------------------------- ring --------------------------------- */

export function GeoRing({
  size = 150,
  color = '#FFE16B',
  thickness = 18,
  className = '',
}: {
  size?: number;
  color?: string;
  thickness?: number;
  className?: string;
}) {
  return (
    <div
      className={className}
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: `${thickness}px solid ${color}`,
        transform: 'rotateX(66deg) rotateZ(-18deg)',
        boxShadow: `0 0 0 10px ${color}22, 0 18px 30px rgba(25,28,35,.12)`,
      }}
    />
  );
}

/* ------------------------------- arch --------------------------------- */

export function GeoArch({
  size = 120,
  color = '#F28BBE',
  className = '',
}: {
  size?: number;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={className}
      aria-hidden
      style={{
        width: size,
        height: size * 1.18,
        border: `${size * 0.24}px solid ${color}`,
        borderBottom: 0,
        borderTopLeftRadius: size * 0.9,
        borderTopRightRadius: size * 0.9,
        boxShadow: `inset 0 12px 20px ${color}33`,
      }}
    />
  );
}

/* ------------------------------ tunnel -------------------------------- */

export function GeoTunnel({
  size = 190,
  color = '#83D5F5',
  className = '',
}: {
  size?: number;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={className}
      aria-hidden
      style={{
        position: 'relative',
        width: size,
        height: size,
        transform: 'rotateX(58deg) rotateZ(24deg)',
        transformStyle: 'preserve-3d',
      }}
    >
      {[0, 1, 2, 3, 4].map((index) => (
        <div
          key={index}
          style={{
            position: 'absolute',
            inset: `${index * 9}%`,
            borderRadius: '50%',
            border: `${Math.max(4, 14 - index * 2)}px solid ${color}`,
            opacity: 1 - index * 0.13,
            transform: `translateZ(${index * 16}px)`,
          }}
        />
      ))}
    </div>
  );
}

/* ------------------------------- spark -------------------------------- */

export function GeoSpark({
  size = 34,
  color = '#F4C96B',
  className = '',
}: {
  size?: number;
  color?: string;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden
      style={{ display: 'block' }}
    >
      <path
        d="M50 0 C50 32 56 44 100 50 C56 56 50 68 50 100 C50 68 44 56 0 50 C44 44 50 32 50 0Z"
        fill={color}
      />
    </svg>
  );
}

/* ------------------------------- badge -------------------------------- */

const BADGE_SHAPES: Record<string, string> = {
  hex: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)',
  diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
  blob: 'polygon(50% 0%, 82% 8%, 100% 38%, 92% 74%, 65% 100%, 30% 94%, 4% 70%, 8% 32%)',
  squircle: 'inset(0 round 34%)',
};

export function GeoBadge({
  shape = 'hex',
  color = '#C9F36B',
  size = 92,
  children,
  className = '',
}: {
  shape?: keyof typeof BADGE_SHAPES;
  color?: string;
  size?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid place-items-center ${className}`}
      style={
        {
          width: size,
          height: size,
          clipPath: BADGE_SHAPES[shape],
          backgroundColor: color,
          backgroundImage:
            'linear-gradient(140deg, rgba(255,255,255,.5), rgba(255,255,255,0))',
          color: '#191C23',
        } as CSSProperties
      }
      aria-hidden
    >
      <span className="font-display text-2xl font-bold">{children}</span>
    </div>
  );
}

/* --------------------------- hero composition -------------------------- */

/**
 * A floating modular playground: the visual anchor of the landing hero.
 * Everything is positioned inside a square; scales down with the container.
 */
export function HeroPlayground({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative mx-auto aspect-square w-full max-w-[520px] ${className}`}
      aria-hidden
    >
      {/* soft color field */}
      <div
        className="rx-gradient absolute inset-[8%] rounded-[38%_62%_55%_45%/48%_40%_60%_52%]"
        style={{
          background:
            'linear-gradient(130deg,#E5DDF9 0%,#B8A3F5 28%,#83D5F5 55%,#C9F36B 82%,#F4C96B 100%)',
          backgroundSize: '240% 240%',
          opacity: 0.85,
        }}
      />
      <div className="absolute inset-[8%] rounded-[38%_62%_55%_45%/48%_40%_60%_52%] rx-grain" />

      {/* rotating tunnel */}
      <div className="rx-orbit absolute left-[6%] top-[10%] opacity-80">
        <GeoTunnel size={170} color="#7777F7" />
      </div>

      {/* main mystery cube */}
      <div className="rx-float absolute left-[30%] top-[28%]">
        <GeoCube size={132} color="#FF8A72" />
      </div>

      {/* satellites */}
      <div className="rx-float-alt absolute right-[6%] top-[14%]">
        <GeoSphere size={78} color="#C9F36B" />
      </div>
      <div className="rx-float absolute bottom-[10%] left-[4%]">
        <GeoArch size={96} color="#F28BBE" />
      </div>
      <div className="rx-float-alt absolute bottom-[6%] right-[12%]">
        <GeoRing size={132} color="#FFE16B" thickness={16} />
      </div>
      <div className="rx-float absolute right-[2%] top-[48%]">
        <GeoSphere size={44} color="#83D5F5" />
      </div>
      <GeoSpark size={40} color="#F4C96B" className="rx-float absolute left-[16%] top-[16%]" />
      <GeoSpark size={26} color="#FF8A72" className="rx-float-alt absolute bottom-[26%] right-[32%]" />

      {/* floating UI tokens */}
      <div
        className="rx-float absolute left-[-2%] top-[52%] rounded-2xl border-2 border-rx-ink bg-white px-4 py-2 shadow-[6px_6px_0_#191C23]"
        style={{ transform: 'rotate(-8deg)' }}
      >
        <span className="rx-eyebrow">+120 XP</span>
      </div>
      <div
        className="rx-float-alt absolute right-[-4%] top-[66%] rounded-2xl border-2 border-rx-ink bg-rx-lime px-4 py-2 shadow-[6px_6px_0_#191C23]"
        style={{ transform: 'rotate(7deg)' }}
      >
        <span className="rx-eyebrow">QUEST CLEARED</span>
      </div>
      <div className="rx-float absolute bottom-[-2%] left-[38%] rounded-full border-2 border-rx-ink bg-white px-5 py-2 shadow-[5px_5px_0_#191C23]">
        <span className="rx-eyebrow">A WORLD BEYOND ORDINARY</span>
      </div>
    </div>
  );
}
