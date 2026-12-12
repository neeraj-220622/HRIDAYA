import type { PointerEvent as ReactPointerEvent } from 'react';

const activeAnimations = new WeakMap<HTMLElement, Animation[]>();

function canRunBubbleHover(event: ReactPointerEvent<HTMLElement>): boolean {
  if (event.pointerType !== 'mouse') {
    return false;
  }
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  const hoverFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return hoverFine && !reducedMotion;
}

export function startCardBubbles(container: HTMLElement): void {
  const existing = activeAnimations.get(container);
  if (existing) {
    existing.forEach((anim) => anim.cancel());
    activeAnimations.delete(container);
  }

  const bubbles = container.querySelectorAll<HTMLElement | SVGElement>('[data-bubble]');
  const started: Animation[] = [];

  bubbles.forEach((el, index) => {
    if (typeof el.animate !== 'function') {
      return;
    }

    const dx = Number(el.dataset.bubbleX ?? (index % 2 === 0 ? 9 : -8));
    const dy = Number(el.dataset.bubbleY ?? (index % 2 === 0 ? -10 : 8));
    const midDx = Number((dx * 0.45 + (index % 2 === 0 ? -3 : 3)).toFixed(1));
    const midDy = Number((dy * 0.55).toFixed(1));
    const duration = Number(el.dataset.bubbleDuration ?? (3700 + index * 650));

    el.style.transition = 'none';
    el.style.transform = 'translate3d(0px, 0px, 0px)';

    const anim = el.animate(
      [
        { transform: 'translate3d(0px, 0px, 0px)' },
        { transform: `translate3d(${midDx}px, ${midDy}px, 0px)` },
        { transform: `translate3d(${dx}px, ${dy}px, 0px)` },
      ],
      {
        duration,
        iterations: Infinity,
        direction: 'alternate',
        easing: 'ease-in-out',
      }
    );

    started.push(anim);
  });

  if (started.length > 0) {
    activeAnimations.set(container, started);
  }
}

export function stopCardBubbles(container: HTMLElement): void {
  const running = activeAnimations.get(container);
  const bubbles = container.querySelectorAll<HTMLElement | SVGElement>('[data-bubble]');

  const computedTransforms = Array.from(bubbles).map((el) => {
    const t = window.getComputedStyle(el).transform;
    return t && t !== 'none' ? t : 'translate3d(0px, 0px, 0px)';
  });

  if (running) {
    running.forEach((anim) => anim.cancel());
    activeAnimations.delete(container);
  }

  bubbles.forEach((el, idx) => {
    el.style.transition = 'none';
    el.style.transform = computedTransforms[idx];
    void el.getBoundingClientRect();
    el.style.transition = 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = 'translate3d(0px, 0px, 0px)';
  });
}

export function moveCardBubbles(
  container: HTMLElement,
  clientX: number,
  clientY: number
): void {
  const rect = container.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width - 0.5) * 2));
  const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height - 0.5) * 2));

  const bubbles = container.querySelectorAll<HTMLElement | SVGElement>('[data-bubble]');
  bubbles.forEach((el, index) => {
    const running = activeAnimations.get(container);
    if (running) {
      running.forEach((anim) => anim.cancel());
      activeAnimations.delete(container);
    }

    const ampX = Number(el.dataset.bubbleX ?? (index % 2 === 0 ? 12 : -11));
    const ampY = Number(el.dataset.bubbleY ?? (index % 2 === 0 ? -12 : 11));
    const shiftX = -nx * Math.abs(ampX) * 1.15;
    const shiftY = -ny * Math.abs(ampY) * 1.15;
    const elRect = el.getBoundingClientRect();
    const cx = elRect.left + elRect.width / 2;
    const cy = elRect.top + elRect.height / 2;
    const dist = Math.hypot(cx - clientX, cy - clientY);
    const scale = dist < 240 ? 1 + Math.pow(1 - dist / 240, 2) * 0.14 : 1.02;

    el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(
      1
    )}px, 0px) scale(${scale.toFixed(3)})`;
  });
}

export function createBubbleHoverHandlers() {
  return {
    onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => {
      if (!canRunBubbleHover(event)) {
        return;
      }
      startCardBubbles(event.currentTarget);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      if (!canRunBubbleHover(event)) {
        return;
      }
      moveCardBubbles(event.currentTarget, event.clientX, event.clientY);
    },
    onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'mouse') {
        return;
      }
      stopCardBubbles(event.currentTarget);
    },
  };
}
