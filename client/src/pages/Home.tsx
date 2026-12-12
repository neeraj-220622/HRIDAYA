import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { CategoriesSection } from '../components/landing/CategoriesSection';
import { InstitutionsSection } from '../components/landing/InstitutionsSection';
import { CelebrateSection } from '../components/landing/CelebrateSection';
import { CtaSection } from '../components/landing/CtaSection';
import type { AuthMode } from '../components/auth/AuthPanel';

type HeroTransitionPhase =
  | 'landing'
  | 'entering-auth'
  | 'auth'
  | 'exiting-auth';

const TRANSITION_DURATION_MS = 800;

interface HomeLocationState {
  openAuth?: AuthMode;
}

export function Home() {
  const location = useLocation();
  const initialMode = (location.state as HomeLocationState | null)?.openAuth;

  const [phase, setPhase] = useState<HeroTransitionPhase>(
    initialMode ? 'auth' : 'landing'
  );
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode ?? 'register');
  const transitionTimerRef = useRef<number | null>(null);
  const lowerContentRef = useRef<HTMLDivElement>(null);

  const isAuthOpen = phase === 'entering-auth' || phase === 'auth';
  const isTransitioning = phase === 'entering-auth' || phase === 'exiting-auth';

  useEffect(() => {
    if (lowerContentRef.current) {
      lowerContentRef.current.inert = isAuthOpen;
    }
  }, [isAuthOpen]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const schedulePhaseSettlement = useCallback(
    (targetPhase: 'auth' | 'landing') => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        setPhase(targetPhase);
        transitionTimerRef.current = null;
      }, TRANSITION_DURATION_MS);
    },
    []
  );

  const handleOpenAuth = useCallback(() => {
    if (phase !== 'landing') {
      return;
    }
    setAuthMode('register');
    setPhase('entering-auth');
    schedulePhaseSettlement('auth');
  }, [phase, schedulePhaseSettlement]);

  const handleCloseAuth = useCallback(() => {
    if (phase !== 'auth') {
      return;
    }
    setPhase('exiting-auth');
    schedulePhaseSettlement('landing');
  }, [phase, schedulePhaseSettlement]);

  const handleModeChange = useCallback(
    (nextMode: AuthMode) => {
      if (isTransitioning || nextMode === authMode) {
        return;
      }
      setAuthMode(nextMode);
    },
    [authMode, isTransitioning]
  );

  const lowerContentClass =
    phase === 'entering-auth'
      ? 'landing-lower-content is-fading-out pointer-events-none'
      : phase === 'auth'
        ? 'landing-lower-content is-settled-hidden pointer-events-none'
        : 'landing-lower-content';

  return (
    <div className="relative min-h-screen bg-[#F6E8DF] text-[#2B1A12] flex flex-col">
      <Navbar
        onExploreClick={handleOpenAuth}
        isExploreDisabled={isTransitioning}
        isHidden={isAuthOpen}
      />
      <main className="flex-1">
        <HeroSection
          isAuthOpen={isAuthOpen}
          authMode={authMode}
          isFlipping={isTransitioning}
          onModeChange={handleModeChange}
          onCloseAuth={handleCloseAuth}
        />
        <div
          ref={lowerContentRef}
          aria-hidden={isAuthOpen}
          className={lowerContentClass}
        >
          <HowItWorksSection />
          <CategoriesSection />
          <InstitutionsSection />
          <CelebrateSection />
          <CtaSection />
          <Footer />
        </div>
      </main>
    </div>
  );
}
