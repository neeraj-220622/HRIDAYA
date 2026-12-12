import { useEffect, useRef } from 'react';

export interface InteractiveBubbleSpec {
  className: string;
  xPct: number;
  yPct: number;
  depth: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
}

export const DEFAULT_BUBBLE_SPECS: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className:
      '-top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/70 sm:h-96 sm:w-96',
    xPct: 92,
    yPct: 8,
    depth: 1.1,
    ampX: 14,
    ampY: 16,
    speed: 0.42,
    phase: 0,
  },
  {
    className:
      '-bottom-24 -left-24 h-64 w-64 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/80 sm:h-80 sm:w-80',
    xPct: 8,
    yPct: 92,
    depth: 1.0,
    ampX: 16,
    ampY: 14,
    speed: 0.38,
    phase: 1.4,
  },
  {
    className:
      'top-[12%] left-[6%] h-14 w-14 rounded-full bg-[#E9B68F]/35 sm:h-20 sm:w-20',
    xPct: 8,
    yPct: 14,
    depth: 1.35,
    ampX: 12,
    ampY: 15,
    speed: 0.55,
    phase: 2.1,
  },
  {
    className:
      'top-[24%] right-[10%] h-10 w-10 rounded-full bg-[#C26A3F]/20 sm:h-14 sm:w-14',
    xPct: 89,
    yPct: 26,
    depth: 1.45,
    ampX: 15,
    ampY: 11,
    speed: 0.62,
    phase: 0.7,
  },
  {
    className:
      'top-[48%] left-[14%] h-8 w-8 rounded-full bg-[#B85F38]/18 sm:h-12 sm:w-12',
    xPct: 15,
    yPct: 49,
    depth: 1.5,
    ampX: 11,
    ampY: 14,
    speed: 0.58,
    phase: 3.3,
  },
  {
    className:
      'top-[55%] right-[18%] h-20 w-20 rounded-[48%_52%_44%_56%] bg-[#E9B68F]/30 sm:h-28 sm:w-28',
    xPct: 80,
    yPct: 57,
    depth: 1.15,
    ampX: 13,
    ampY: 16,
    speed: 0.45,
    phase: 4.1,
  },
  {
    className:
      'top-[74%] left-[28%] h-12 w-12 rounded-full bg-[#EBC9B4]/65 sm:h-16 sm:w-16',
    xPct: 29,
    yPct: 76,
    depth: 1.25,
    ampX: 14,
    ampY: 12,
    speed: 0.5,
    phase: 5.0,
  },
  {
    className:
      'bottom-[14%] right-[7%] h-16 w-16 rounded-full bg-[#C26A3F]/18 sm:h-24 sm:w-24',
    xPct: 91,
    yPct: 84,
    depth: 1.2,
    ampX: 12,
    ampY: 15,
    speed: 0.48,
    phase: 2.8,
  },
  {
    className:
      'top-[8%] left-[44%] h-7 w-7 rounded-full bg-[#B85F38]/20 sm:h-9 sm:w-9',
    xPct: 45,
    yPct: 9,
    depth: 1.55,
    ampX: 10,
    ampY: 10,
    speed: 0.68,
    phase: 1.9,
  },
];

interface BubbleState {
  x: number;
  y: number;
  scale: number;
}

export interface InteractiveBubbleFieldProps {
  specs?: ReadonlyArray<InteractiveBubbleSpec>;
  showBubbles?: boolean;
  showRipples?: boolean;
  positionMode?: 'fixed' | 'absolute';
}

export function InteractiveBubbleField({
  specs = DEFAULT_BUBBLE_SPECS,
  showBubbles = true,
  positionMode = 'fixed',
}: InteractiveBubbleFieldProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const bubbleRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !showBubbles) return;

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    if (reducedMotionQuery?.matches) {
      return;
    }

    const states: BubbleState[] = specs.map(() => ({ x: 0, y: 0, scale: 1 }));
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
      const containerRect =
        positionMode === 'absolute'
          ? containerRef.current?.getBoundingClientRect()
          : null;
      const refLeft = containerRect ? containerRect.left : 0;
      const refTop = containerRect ? containerRect.top : 0;
      const refWidth = containerRect ? containerRect.width || 1 : window.innerWidth || 1;
      const refHeight = containerRect ? containerRect.height || 1 : window.innerHeight || 1;
      const pulseAge = now - cursor.pulseAt;
      const hasPulse = cursor.pulseAt > 0 && pulseAge < 900;

      specs.forEach((spec, idx) => {
        const el = bubbleRefs.current[idx];
        if (!el) return;

        const floatX = Math.sin(t * spec.speed + spec.phase) * spec.ampX;
        const floatY = Math.cos(t * spec.speed * 0.85 + spec.phase) * spec.ampY;
        const parallaxX = cursor.active ? -cursor.nx * 18 * spec.depth : 0;
        const parallaxY = cursor.active ? -cursor.ny * 15 * spec.depth : 0;

        let repelX = 0;
        let repelY = 0;
        let scaleBoost = 1 + Math.sin(t * spec.speed * 1.1 + spec.phase) * 0.03;

        const bx = refLeft + (spec.xPct / 100) * refWidth;
        const by = refTop + (spec.yPct / 100) * refHeight;

        if (cursor.active) {
          const dx = bx - cursor.x;
          const dy = by - cursor.y;
          const dist = Math.hypot(dx, dy);
          const radius = 340;
          if (dist < radius && dist > 0.5) {
            const strength = Math.pow(1 - dist / radius, 2);
            repelX = (dx / dist) * strength * 42 * spec.depth;
            repelY = (dy / dist) * strength * 42 * spec.depth;
            scaleBoost += strength * 0.16;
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
            repelX += (pdx / pdist) * waveForce * 26;
            repelY += (pdy / pdist) * waveForce * 26;
            scaleBoost += waveForce * 0.12;
          }
        }

        const state = states[idx];
        const targetX = floatX + parallaxX + repelX;
        const targetY = floatY + parallaxY + repelY;
        state.x += (targetX - state.x) * 0.1;
        state.y += (targetY - state.y) * 0.1;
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
  }, [positionMode, showBubbles, specs]);

  if (!showBubbles) {
    return null;
  }

  const wrapperPosClass = positionMode === 'fixed' ? 'fixed' : 'absolute';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none ${wrapperPosClass} inset-0 z-0 overflow-hidden select-none`}
    >
      {specs.map((bubble, idx) => (
        <div
          key={idx}
          ref={(node) => {
            bubbleRefs.current[idx] = node;
          }}
          className={`absolute will-change-transform ${bubble.className}`}
        />
      ))}
    </div>
  );
}
