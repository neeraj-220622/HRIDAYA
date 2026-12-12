import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '../common/Button';
import {
  InteractiveBubbleField,
  type InteractiveBubbleSpec,
} from '../common/InteractiveBubbleField';
import { AUTH_LEFT_COPY, AuthPanel, type AuthMode } from '../auth/AuthPanel';
import { scrollToSection } from '../layout/Navbar';
import { createBubbleHoverHandlers, stopCardBubbles } from '../../utils/bubbleFloat';
import { LandingDoodleArt } from './LandingDoodleArt';

const HERO_SECTION_BUBBLES: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className:
      '-bottom-16 -left-20 h-52 w-52 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/80',
    xPct: 6,
    yPct: 86,
    depth: 1.15,
    ampX: 12,
    ampY: 14,
    speed: 0.44,
    phase: 0.5,
  },
  {
    className:
      'top-[16%] left-[38%] hidden h-12 w-12 rounded-full bg-[#E9B68F]/35 md:block',
    xPct: 40,
    yPct: 18,
    depth: 1.4,
    ampX: 10,
    ampY: 12,
    speed: 0.58,
    phase: 1.9,
  },
];

const MAX_TILT_DEG = 4;
const MAX_BG_SHIFT_X = 14;
const MAX_BG_SHIFT_Y = 12;

export interface HeroSectionProps {
  isAuthOpen: boolean;
  authMode: AuthMode;
  isFlipping: boolean;
  onModeChange: (nextMode: AuthMode) => void;
  onCloseAuth: () => void;
}

export function HeroSection({
  isAuthOpen,
  authMode,
  isFlipping,
  onModeChange,
  onCloseAuth,
}: HeroSectionProps) {
  const landingCopyRef = useRef<HTMLDivElement>(null);
  const authCopyRef = useRef<HTMLDivElement>(null);
  const frontFaceRef = useRef<HTMLDivElement>(null);
  const backFaceRef = useRef<HTMLDivElement>(null);
  const cardAreaRef = useRef<HTMLDivElement>(null);
  const tiltWrapperRef = useRef<HTMLDivElement>(null);
  const bgBlobRef = useRef<HTMLDivElement>(null);
  const isParallaxEnabledRef = useRef(false);
  const bubbleHandlers = createBubbleHoverHandlers();

  const motionRef = useRef({
    tiltX: 0,
    tiltY: 0,
    targetTiltX: 0,
    targetTiltY: 0,
    bgX: 0,
    bgY: 0,
    targetBgX: 0,
    targetBgY: 0,
    rafId: null as number | null,
  });

  const stopRaf = useCallback(() => {
    if (motionRef.current.rafId !== null) {
      window.cancelAnimationFrame(motionRef.current.rafId);
      motionRef.current.rafId = null;
    }
  }, []);

  const resetTransformsSmoothly = useCallback(() => {
    stopRaf();
    const state = motionRef.current;
    state.tiltX = 0;
    state.tiltY = 0;
    state.targetTiltX = 0;
    state.targetTiltY = 0;
    state.bgX = 0;
    state.bgY = 0;
    state.targetBgX = 0;
    state.targetBgY = 0;

    if (tiltWrapperRef.current) {
      tiltWrapperRef.current.classList.add('is-returning');
      tiltWrapperRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    if (bgBlobRef.current) {
      bgBlobRef.current.classList.add('is-returning');
      bgBlobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }, [stopRaf]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const hoverFineQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updateCapability = () => {
      const enabled =
        hoverFineQuery.matches &&
        desktopQuery.matches &&
        !reducedMotionQuery.matches;
      isParallaxEnabledRef.current = enabled;
      if (!enabled) {
        resetTransformsSmoothly();
      }
    };

    updateCapability();
    hoverFineQuery.addEventListener('change', updateCapability);
    desktopQuery.addEventListener('change', updateCapability);
    reducedMotionQuery.addEventListener('change', updateCapability);

    return () => {
      hoverFineQuery.removeEventListener('change', updateCapability);
      desktopQuery.removeEventListener('change', updateCapability);
      reducedMotionQuery.removeEventListener('change', updateCapability);
      stopRaf();
    };
  }, [resetTransformsSmoothly, stopRaf]);

  useEffect(() => {
    if (isFlipping) {
      resetTransformsSmoothly();
      if (frontFaceRef.current) {
        stopCardBubbles(frontFaceRef.current);
      }
    }
  }, [isFlipping, resetTransformsSmoothly]);

  const startAnimationLoop = useCallback(() => {
    if (motionRef.current.rafId !== null) {
      return;
    }

    const tick = () => {
      const state = motionRef.current;
      state.tiltX += (state.targetTiltX - state.tiltX) * 0.14;
      state.tiltY += (state.targetTiltY - state.tiltY) * 0.14;
      state.bgX += (state.targetBgX - state.bgX) * 0.08;
      state.bgY += (state.targetBgY - state.bgY) * 0.08;

      if (tiltWrapperRef.current) {
        tiltWrapperRef.current.style.transform = `rotateX(${state.tiltX.toFixed(3)}deg) rotateY(${state.tiltY.toFixed(3)}deg)`;
      }
      if (bgBlobRef.current) {
        bgBlobRef.current.style.transform = `translate3d(${state.bgX.toFixed(2)}px, ${state.bgY.toFixed(2)}px, 0px)`;
      }

      const settled =
        Math.abs(state.targetTiltX - state.tiltX) < 0.01 &&
        Math.abs(state.targetTiltY - state.tiltY) < 0.01 &&
        Math.abs(state.targetBgX - state.bgX) < 0.02 &&
        Math.abs(state.targetBgY - state.bgY) < 0.02;

      if (settled) {
        state.rafId = null;
        return;
      }

      state.rafId = window.requestAnimationFrame(tick);
    };

    motionRef.current.rafId = window.requestAnimationFrame(tick);
  }, []);

  const handlePointerEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      event.pointerType !== 'mouse' ||
      !isParallaxEnabledRef.current ||
      isFlipping
    ) {
      return;
    }
    tiltWrapperRef.current?.classList.remove('is-returning');
    bgBlobRef.current?.classList.remove('is-returning');
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      event.pointerType !== 'mouse' ||
      !isParallaxEnabledRef.current ||
      isFlipping ||
      !cardAreaRef.current
    ) {
      return;
    }

    tiltWrapperRef.current?.classList.remove('is-returning');
    bgBlobRef.current?.classList.remove('is-returning');

    const rect = cardAreaRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }

    const rawX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const rawY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    const nx = Math.max(-1, Math.min(1, rawX));
    const ny = Math.max(-1, Math.min(1, rawY));

    const state = motionRef.current;
    state.targetTiltY = nx * MAX_TILT_DEG;
    state.targetTiltX = -ny * MAX_TILT_DEG;
    state.targetBgX = -nx * MAX_BG_SHIFT_X;
    state.targetBgY = -ny * MAX_BG_SHIFT_Y;

    startAnimationLoop();
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') {
      return;
    }
    resetTransformsSmoothly();
  };

  useEffect(() => {
    if (landingCopyRef.current) {
      landingCopyRef.current.inert = isAuthOpen;
    }
    if (authCopyRef.current) {
      authCopyRef.current.inert = !isAuthOpen;
    }
    if (frontFaceRef.current) {
      frontFaceRef.current.inert = isAuthOpen;
    }
    if (backFaceRef.current) {
      backFaceRef.current.inert = !isAuthOpen;
    }
  }, [isAuthOpen]);

  const authCopy = AUTH_LEFT_COPY[authMode];

  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-[#EBD4C6] bg-[#F6E8DF]"
    >
      <div
        ref={bgBlobRef}
        aria-hidden="true"
        className="hero-bg-parallax pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/75 sm:h-96 sm:w-96"
      />
      <InteractiveBubbleField
        positionMode="absolute"
        showRipples={false}
        specs={HERO_SECTION_BUBBLES}
      />
      <LandingDoodleArt section="hero" />

      <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-24">
        {/* Left Column: Dual-Layer Smooth Text Crossfade */}
        <div className="lg:col-span-7">
          <div className="grid items-center">
            {/* Landing Hero Copy Layer */}
            <div
              ref={landingCopyRef}
              aria-hidden={isAuthOpen}
              className={`hero-copy-layer flex flex-col justify-center ${
                !isAuthOpen ? 'is-active' : 'is-inactive pointer-events-none'
              }`}
            >
              <div className="hero-stagger-1">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#B85F38] shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
                  <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                  Needs-Driven Resource Coordination
                </span>
              </div>

              <h1 className="hero-stagger-2 mt-6 font-display text-4xl leading-[1.12] tracking-tight text-[#2B1A12] sm:text-5xl lg:text-[3.5rem]">
                Give what is needed.{' '}
                <span className="text-[#B85F38]">Make care meaningful.</span>
              </h1>

              <p className="hero-stagger-3 mt-5 max-w-xl text-base leading-relaxed text-[#8A6A5C] sm:text-lg">
                HRIDAYA connects genuine needs from verified institutions with
                thoughtful contributions from people, communities and food
                providers.
              </p>

              <div className="hero-stagger-4">
                <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-center">
                  <Button
                    variant="primary"
                    icon={ArrowRight}
                    disabled={isFlipping}
                    onClick={() => scrollToSection('how-it-works')}
                  >
                    Discover How It Works
                  </Button>
                  <Button
                    variant="secondary"
                    icon={Compass}
                    iconPosition="left"
                    disabled={isFlipping}
                    onClick={() => scrollToSection('what-we-support')}
                  >
                    Explore What We Support
                  </Button>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#8A6A5C]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck
                      className="h-4 w-4 text-[#B85F38]"
                      aria-hidden="true"
                    />
                    Physically verified institutions
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles
                      className="h-4 w-4 text-[#C26A3F]"
                      aria-hidden="true"
                    />
                    Guided by real requirements
                  </span>
                </div>
              </div>
            </div>

            {/* Auth Copy Layer */}
            <div
              ref={authCopyRef}
              aria-hidden={!isAuthOpen}
              className={`hero-copy-layer flex flex-col justify-center ${
                isAuthOpen ? 'is-active' : 'is-inactive pointer-events-none'
              }`}
            >
              <div key={authMode}>
                <p
                  className={`${
                    isAuthOpen ? 'hero-morph-1' : ''
                  } hero-stagger-1 text-xs font-bold uppercase tracking-widest text-[#B85F38]`}
                >
                  {authCopy.eyebrow}
                </p>

                <h1
                  className={`${
                    isAuthOpen ? 'hero-morph-2' : ''
                  } hero-stagger-2 mt-4 font-display text-4xl leading-[1.12] tracking-tight text-[#2B1A12] sm:text-5xl lg:text-[3.5rem]`}
                >
                  {authCopy.heading}
                </h1>

                <p
                  className={`${
                    isAuthOpen ? 'hero-morph-3' : ''
                  } hero-stagger-3 mt-5 max-w-xl text-base leading-relaxed text-[#8A6A5C] sm:text-lg`}
                >
                  {authCopy.supporting}
                </p>

                <div
                  className={`${
                    isAuthOpen ? 'hero-morph-4' : ''
                  } hero-stagger-4 mt-6 flex flex-col items-start gap-5`}
                >
                  <p className="text-sm font-semibold text-[#B85F38]">
                    {authCopy.footerLine}
                  </p>

                  <Button
                    variant="secondary"
                    icon={ArrowLeft}
                    iconPosition="left"
                    disabled={isFlipping}
                    onClick={onCloseAuth}
                  >
                    Back to overview
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Two-Sided 3D Hero Card in Exact Original Position */}
        <div
          ref={cardAreaRef}
          onPointerEnter={handlePointerEnter}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="lg:col-span-5"
        >
          <div className="hero-card-perspective w-full">
            <div ref={tiltWrapperRef} className="hero-tilt-wrapper">
              <div className={`hero-flip-card ${isAuthOpen ? 'is-flipped' : ''}`}>
              {/* Front Side: Original House Illustration Card */}
              <div
                ref={frontFaceRef}
                aria-hidden={isAuthOpen}
                className={`hero-flip-face hero-flip-face-front ${
                  isAuthOpen ? 'pointer-events-none' : ''
                }`}
              >
                <div
                  {...bubbleHandlers}
                  className="hridaya-card-shadow-only relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-gradient-to-br from-[#FCF4EE] via-[#F2D9C9] to-[#E9B68F] p-6 shadow-[0_8px_28px_rgba(80,40,20,0.10)] sm:p-8"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#FCF4EE]/90 px-3 py-1 text-xs font-semibold text-[#3A2016]">
                      A Little From You
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#3A2016] text-[#FCF4EE]">
                      <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>

                  <div className="my-6 flex justify-center">
                    <svg
                      viewBox="0 0 320 220"
                      className="h-auto w-full max-w-[300px]"
                      role="img"
                      aria-label="Illustration of warm community support connecting donors, surplus food providers, and care institutions"
                    >
                      <path
                        d="M42 128 C28 84, 62 34, 126 30 C186 26, 250 52, 276 96 C298 134, 278 186, 212 192 C138 198, 56 172, 42 128 Z"
                        fill="#FCF4EE"
                        opacity="0.88"
                      />
                      <path
                        d="M78 158 V102 L160 66 L242 102 V158 Z"
                        fill="#E9B68F"
                        stroke="#3A2016"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M142 158 V122 H178 V158"
                        fill="#FCF4EE"
                        stroke="#3A2016"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <rect
                        x="96"
                        y="112"
                        width="24"
                        height="20"
                        rx="4"
                        fill="#FCF4EE"
                        stroke="#3A2016"
                        strokeWidth="2.5"
                      />
                      <rect
                        x="200"
                        y="112"
                        width="24"
                        height="20"
                        rx="4"
                        fill="#FCF4EE"
                        stroke="#3A2016"
                        strokeWidth="2.5"
                      />
                      <path
                        d="M160 105 C160 105, 141 92, 141 79 C141 72, 147 67, 153 67 C157 67, 160 70, 160 73 C160 70, 163 67, 167 67 C173 67, 179 72, 179 79 C179 92, 160 105, 160 105 Z"
                        fill="#C26A3F"
                        stroke="#3A2016"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                      />
                      <circle
                        data-bubble
                        data-bubble-x="8"
                        data-bubble-y="-9"
                        data-bubble-duration="3500"
                        cx="64"
                        cy="64"
                        r="14"
                        fill="#C26A3F"
                        opacity="0.28"
                        className="pointer-events-none"
                      />
                      <circle
                        data-bubble
                        data-bubble-x="-9"
                        data-bubble-y="8"
                        data-bubble-duration="4300"
                        cx="256"
                        cy="56"
                        r="10"
                        fill="#B85F38"
                        opacity="0.35"
                        className="pointer-events-none"
                      />
                      <path
                        d="M68 176 H252"
                        stroke="#3A2016"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-2xl bg-[#FCF4EE]/90 px-2.5 py-3">
                      <p className="text-xs font-bold text-[#3A2016]">Donors</p>
                      <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                        Individuals &amp; groups
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#FCF4EE]/90 px-2.5 py-3">
                      <p className="text-xs font-bold text-[#3A2016]">
                        Food Partners
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                        Eligible surplus food
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#FCF4EE]/90 px-2.5 py-3">
                      <p className="text-xs font-bold text-[#3A2016]">
                        Care Homes
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                        Verified needs
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Reverse Side: Interactive Authentication Card */}
              <div
                ref={backFaceRef}
                aria-hidden={!isAuthOpen}
                className={`hero-flip-face hero-flip-face-back ${
                  !isAuthOpen ? 'pointer-events-none' : ''
                }`}
              >
                <AuthPanel
                  mode={authMode}
                  onModeChange={onModeChange}
                  onClose={onCloseAuth}
                  isTransitioning={isFlipping}
                  className="flex h-full flex-col justify-center"
                />
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
