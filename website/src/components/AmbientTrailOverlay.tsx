import React, { useEffect, useRef } from 'react';
import { useMotionPreferences } from '../context/MotionContext';

interface ParticleOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  color: string;
}

const COLORS = ['#4f6ef7', '#7c3aed', '#06b6d4', '#f59e0b'];

/**
 * Lightweight 2D cursor bokeh trail inspired by editorial portfolio motion;
 * disables automatically on coarse touch devices or reduced-motion mode.
 */
export const AmbientTrailOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { effectiveReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (effectiveReducedMotion || typeof window === 'undefined') return undefined;
    if (window.matchMedia && !window.matchMedia('(pointer: fine)').matches) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return undefined;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const orbs: ParticleOrb[] = [];
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      for (let i = 0; i < 2; i++) {
        orbs.push({
          x: e.clientX + (Math.random() - 0.5) * 10,
          y: e.clientY + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -0.35 - Math.random() * 0.55,
          r: 2.5 + Math.random() * 3.5,
          alpha: 0.42,
          color: COLORS[(orbs.length + i) % COLORS.length],
        });
      }
      if (orbs.length > 64) {
        orbs.splice(0, orbs.length - 64);
      }
    };

    const tick = () => {
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = orbs.length - 1; i >= 0; i--) {
          const p = orbs[i];
          p.x += p.vx;
          p.y += p.vy;
          p.r *= 0.96;
          p.alpha *= 0.94;
          if (p.alpha < 0.02 || p.r < 0.4) {
            orbs.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', resize);
    };
  }, [effectiveReducedMotion]);

  if (effectiveReducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 hidden opacity-65 md:block"
    />
  );
};
