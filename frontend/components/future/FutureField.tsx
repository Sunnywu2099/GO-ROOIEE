'use client';

/**
 * FutureField — a lightweight animated particle / light-streak field.
 *
 * Performance budget:
 * - particle count scales with viewport area, hard cap 80
 * - devicePixelRatio capped at 2
 * - one requestAnimationFrame loop, paused when the tab is hidden
 * - a pre-rendered glow sprite (drawImage) instead of per-particle shadowBlur
 * - fully static single paint under prefers-reduced-motion
 */

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/components/playground/Motion';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  tw: number;
  hue: number;
}

const HUES = ['#C9F36B', '#5CE1E6', '#8B7BFF', '#FF7A9C', '#FFD57A'];

function makeSprite(): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = 48;
  sprite.height = 48;
  const ctx = sprite.getContext('2d')!;
  const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.85)');
  g.addColorStop(0.5, 'rgba(255,255,255,.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  return sprite;
}

export default function FutureField({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprite = makeSprite();
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let frame = 0;
    let last = 0;
    let px = 0; // pointer parallax target
    let py = 0;
    let cx = 0; // eased parallax
    let cy = 0;

    const seed = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(80, Math.max(24, Math.floor((width * height) / 26000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.18,
        vy: -0.08 - Math.random() * 0.22,
        r: 6 + Math.random() * 16,
        a: 0.18 + Math.random() * 0.5,
        tw: Math.random() * Math.PI * 2,
        hue: Math.floor(Math.random() * HUES.length),
      }));
    };

    const paint = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.tw += 0.02;
        const twinkle = 0.62 + Math.sin(p.tw) * 0.38;
        const x = p.x + cx * p.r * 0.15;
        const y = p.y + cy * p.r * 0.15;
        ctx.globalAlpha = p.a * twinkle;
        ctx.drawImage(sprite, x - p.r / 2, y - p.r / 2, p.r, p.r);
        ctx.globalAlpha = p.a * twinkle * 0.9;
        ctx.fillStyle = HUES[p.hue];
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.6, p.r * 0.075), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      void time;
    };

    const tick = (now: number) => {
      const dt = last ? Math.min(32, now - last) : 16;
      last = now;
      const scale = dt / 16;
      cx += (px - cx) * 0.05;
      cy += (py - cy) * 0.05;
      for (const p of particles) {
        p.x += p.vx * scale;
        p.y += p.vy * scale;
        if (p.y < -20) {
          p.y = height + 20;
          p.x = Math.random() * width;
        }
        if (p.x < -20) p.x = width + 20;
        if (p.x > width + 20) p.x = -20;
      }
      paint(now);
      frame = requestAnimationFrame(tick);
    };

    const onPointer = (event: PointerEvent) => {
      px = event.clientX / window.innerWidth - 0.5;
      py = event.clientY / window.innerHeight - 0.5;
    };
    const onResize = () => {
      seed();
      if (reduced) paint(0);
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (!reduced && !frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };

    seed();
    if (reduced) {
      paint(0);
    } else {
      frame = requestAnimationFrame(tick);
      window.addEventListener('pointermove', onPointer, { passive: true });
    }
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reduced]);

  return <canvas ref={canvasRef} className={`fx-field ${className}`} aria-hidden />;
}
