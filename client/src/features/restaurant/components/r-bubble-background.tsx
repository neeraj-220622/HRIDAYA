import { useEffect, useRef } from 'react';
import { startCardBubbles, stopCardBubbles } from '../../../utils/bubbleFloat';

const MAX_PARALLAX_SHIFT_X = 14;
const MAX_PARALLAX_SHIFT_Y = 12;

/**
 * Decorative HRIDAYA organic bubble background reusing `bubbleFloat.ts`
 * and the warm palette/parallax feel of HeroSection & AuthCard.
 */
export function RestaurantBubbleBackground() {
  const containerRef = useRef<HTMLDivElement>(null);
  const parallaxLayerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const syncBubbleAnimation = () => {
      if (reducedMotionQuery?.matches) {
        stopCardBubbles(container);
      } else {
        startCardBubbles(container);
      }
    };

    syncBubbleAnimation();
    reducedMotionQuery?.addEventListener('change', syncBubbleAnimation);

    return () => {
      reducedMotionQuery?.removeEventListener('change', syncBubbleAnimation);
      stopCardBubbles(container);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const hoverFineQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let enabled =
      hoverFineQuery.matches && desktopQuery.matches && !reducedMotionQuery.matches;

    const motion = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      rafId: null as number | null,
    };

    const stopRaf = () => {
      if (motion.rafId !== null) {
        window.cancelAnimationFrame(motion.rafId);
        motion.rafId = null;
      }
    };

    const tick = () => {
      motion.x += (motion.targetX - motion.x) * 0.08;
      motion.y += (motion.targetY - motion.y) * 0.08;

      if (parallaxLayerRef.current) {
        parallaxLayerRef.current.style.transform = `translate3d(${motion.x.toFixed(
          2
        )}px, ${motion.y.toFixed(2)}px, 0px)`;
      }

      const settled =
        Math.abs(motion.targetX - motion.x) < 0.02 &&
        Math.abs(motion.targetY - motion.y) < 0.02;

      if (settled) {
        motion.rafId = null;
        return;
      }

      motion.rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!enabled || event.pointerType !== 'mouse') {
        return;
      }
      const width = window.innerWidth || 1;
      const height = window.innerHeight || 1;
      const nx = Math.max(-1, Math.min(1, (event.clientX / width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (event.clientY / height - 0.5) * 2));

      motion.targetX = -nx * MAX_PARALLAX_SHIFT_X;
      motion.targetY = -ny * MAX_PARALLAX_SHIFT_Y;

      if (motion.rafId === null) {
        motion.rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleCapabilityChange = () => {
      enabled =
        hoverFineQuery.matches && desktopQuery.matches && !reducedMotionQuery.matches;
      if (!enabled) {
        motion.targetX = 0;
        motion.targetY = 0;
        motion.x = 0;
        motion.y = 0;
        stopRaf();
        if (parallaxLayerRef.current) {
          parallaxLayerRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    hoverFineQuery.addEventListener('change', handleCapabilityChange);
    desktopQuery.addEventListener('change', handleCapabilityChange);
    reducedMotionQuery.addEventListener('change', handleCapabilityChange);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      hoverFineQuery.removeEventListener('change', handleCapabilityChange);
      desktopQuery.removeEventListener('change', handleCapabilityChange);
      reducedMotionQuery.removeEventListener('change', handleCapabilityChange);
      stopRaf();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div ref={parallaxLayerRef} className="absolute inset-0">
        {/* Primary top-right warm peach bubble (mirrors AuthCard / HeroSection) */}
        <div
          data-bubble="1"
          data-bubble-x="-14"
          data-bubble-y="16"
          data-bubble-duration="5400"
          className="absolute -top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/75 blur-[1px] sm:h-96 sm:w-96"
        />

        {/* Primary bottom-left soft peach bubble */}
        <div
          data-bubble="2"
          data-bubble-x="14"
          data-bubble-y="-12"
          data-bubble-duration="6200"
          className="absolute -bottom-24 -left-24 h-64 w-64 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/85 blur-[1px] sm:h-80 sm:w-80"
        />

        {/* Secondary floating accent bubbles (tablet & desktop for mobile performance) */}
        <div
          data-bubble="3"
          data-bubble-x="12"
          data-bubble-y="14"
          data-bubble-duration="4800"
          className="hidden sm:block absolute top-1/4 left-10 h-24 w-24 rounded-[58%_42%_48%_52%] bg-[#E9B68F]/40 blur-[2px]"
        />

        <div
          data-bubble="4"
          data-bubble-x="-10"
          data-bubble-y="-14"
          data-bubble-duration="5800"
          className="hidden lg:block absolute bottom-1/4 right-14 h-32 w-32 rounded-[44%_56%_52%_48%] bg-[#B85F38]/12 blur-[2px]"
        />

        <div
          data-bubble="5"
          data-bubble-x="9"
          data-bubble-y="-11"
          data-bubble-duration="4400"
          className="hidden lg:block absolute top-2/3 left-1/4 h-16 w-16 rounded-[52%_48%_44%_56%] bg-[#E9B68F]/35 blur-[1px]"
        />
      </div>
    </div>
  );
}
