import { useEffect, useRef } from 'react';

interface BubbleSpec {
  className: string;
  xPct: number;
  yPct: number;
  depth: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
}

const OFFICER_BUBBLES: ReadonlyArray<BubbleSpec> = [
  {
    className:
      '-left-24 top-16 h-72 w-72 rounded-[48%_52%_58%_42%] bg-[#E9B68F]/32 sm:h-80 sm:w-80',
    xPct: 8,
    yPct: 22,
    depth: 1.05,
    ampX: 15,
    ampY: 14,
    speed: 0.42,
    phase: 0,
  },
  {
    className:
      '-bottom-24 -right-20 h-80 w-80 rounded-[50%_40%_60%_45%] bg-[#E9B68F]/30 sm:h-96 sm:w-96',
    xPct: 90,
    yPct: 88,
    depth: 1.1,
    ampX: 14,
    ampY: 16,
    speed: 0.38,
    phase: 1.8,
  },
  {
    className:
      'top-[14%] right-[12%] h-14 w-14 rounded-full bg-[#C26A3F]/18 sm:h-20 sm:w-20',
    xPct: 88,
    yPct: 16,
    depth: 1.4,
    ampX: 12,
    ampY: 13,
    speed: 0.56,
    phase: 2.9,
  },
  {
    className:
      'top-[56%] left-[12%] h-12 w-12 rounded-full bg-[#B85F38]/16 sm:h-16 sm:w-16',
    xPct: 13,
    yPct: 58,
    depth: 1.45,
    ampX: 11,
    ampY: 14,
    speed: 0.6,
    phase: 4.1,
  },
  {
    className:
      'bottom-[26%] right-[24%] h-16 w-16 rounded-[46%_54%_50%_50%] bg-[#EBC9B4]/55 sm:h-24 sm:w-24',
    xPct: 76,
    yPct: 72,
    depth: 1.25,
    ampX: 13,
    ampY: 12,
    speed: 0.48,
    phase: 0.8,
  },
];

export function OfficerBackgroundBubbles() {
  const bubbleRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const states = OFFICER_BUBBLES.map(() => ({ x: 0, y: 0, scale: 1 }));
    const cursor = {
      x: -9999,
      y: -9999,
      nx: 0,
      ny: 0,
      active: false,
      pulseX: -9999,
      pulseY: -9999,
      pulseAt: 0,
    };

    const handlePointerMove = (event: PointerEvent) => {
      const width = window.innerWidth || 1;
      const height = window.innerHeight || 1;
      cursor.x = event.clientX;
      cursor.y = event.clientY;
      cursor.nx = Math.max(-1, Math.min(1, (event.clientX / width - 0.5) * 2));
      cursor.ny = Math.max(-1, Math.min(1, (event.clientY / height - 0.5) * 2));
      cursor.active = true;
    };

    const handlePointerDown = (event: PointerEvent) => {
      cursor.x = event.clientX;
      cursor.y = event.clientY;
      cursor.pulseX = event.clientX;
      cursor.pulseY = event.clientY;
      cursor.pulseAt = performance.now();
    };

    const handlePointerLeave = () => {
      cursor.active = false;
      cursor.nx = 0;
      cursor.ny = 0;
    };

    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      const t = (now - startTime) / 1000;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const pulseAge = now - cursor.pulseAt;
      const hasPulse = cursor.pulseAt > 0 && pulseAge < 900;

      OFFICER_BUBBLES.forEach((spec, idx) => {
        const el = bubbleRefs.current[idx];
        if (!el) return;

        const floatX = Math.sin(t * spec.speed + spec.phase) * spec.ampX;
        const floatY = Math.cos(t * spec.speed * 0.85 + spec.phase) * spec.ampY;
        const parallaxX = cursor.active ? -cursor.nx * 16 * spec.depth : 0;
        const parallaxY = cursor.active ? -cursor.ny * 14 * spec.depth : 0;

        let repelX = 0;
        let repelY = 0;
        let scaleBoost = 1 + Math.sin(t * spec.speed * 1.1 + spec.phase) * 0.03;

        const bx = (spec.xPct / 100) * w;
        const by = (spec.yPct / 100) * h;

        if (cursor.active) {
          const dx = bx - cursor.x;
          const dy = by - cursor.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 340 && dist > 0.5) {
            const strength = Math.pow(1 - dist / 340, 2);
            repelX = (dx / dist) * strength * 40 * spec.depth;
            repelY = (dy / dist) * strength * 40 * spec.depth;
            scaleBoost += strength * 0.15;
          }
        }

        if (hasPulse) {
          const pdx = bx - cursor.pulseX;
          const pdy = by - cursor.pulseY;
          const pdist = Math.hypot(pdx, pdy) || 1;
          const waveRadius = (pulseAge / 900) * 520;
          const band = Math.max(0, 1 - Math.abs(pdist - waveRadius) / 140);
          if (band > 0) {
            const waveForce = band * (1 - pulseAge / 900);
            repelX += (pdx / pdist) * waveForce * 24;
            repelY += (pdy / pdist) * waveForce * 24;
            scaleBoost += waveForce * 0.11;
          }
        }

        const state = states[idx];
        state.x += (floatX + parallaxX + repelX - state.x) * 0.1;
        state.y += (floatY + parallaxY + repelY - state.y) * 0.1;
        state.scale += (scaleBoost - state.scale) * 0.12;

        el.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(
          2
        )}px, 0px) scale(${state.scale.toFixed(3)})`;
      });

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {OFFICER_BUBBLES.map((b, i) => (
        <div
          key={i}
          ref={(node) => {
            bubbleRefs.current[i] = node;
          }}
          className={`absolute will-change-transform ${b.className}`}
        />
      ))}
    </div>
  );
}
