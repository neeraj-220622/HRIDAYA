import { ArrowRight, ArrowUp } from 'lucide-react';
import { Button } from '../common/Button';
import {
  InteractiveBubbleField,
  type InteractiveBubbleSpec,
} from '../common/InteractiveBubbleField';
import { scrollToSection } from '../layout/Navbar';
import { createBubbleHoverHandlers } from '../../utils/bubbleFloat';
import { LandingDoodleArt } from './LandingDoodleArt';

const CTA_SECTION_BUBBLES: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className: 'top-4 left-6 h-16 w-16 rounded-full bg-[#E9B68F]/32',
    xPct: 8,
    yPct: 18,
    depth: 1.3,
    ampX: 12,
    ampY: 11,
    speed: 0.5,
    phase: 1.3,
  },
  {
    className: 'bottom-4 right-10 h-20 w-20 rounded-[46%_54%_50%_50%] bg-[#C26A3F]/18',
    xPct: 90,
    yPct: 82,
    depth: 1.25,
    ampX: 13,
    ampY: 12,
    speed: 0.46,
    phase: 2.9,
  },
];

export function CtaSection() {
  const bubbleHandlers = createBubbleHoverHandlers();

  return (
    <section id="cta" className="relative overflow-hidden bg-[#F6E8DF] py-16 sm:py-20">
      <InteractiveBubbleField
        positionMode="absolute"
        showRipples={false}
        specs={CTA_SECTION_BUBBLES}
      />
      <LandingDoodleArt section="cta" />
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div
          {...bubbleHandlers}
          className="hridaya-card-interactive hridaya-card-dark relative overflow-hidden rounded-[28px] bg-[#3A2016] px-6 py-12 text-[#FCF4EE] shadow-[0_12px_32px_rgba(58,32,22,0.22)] sm:px-12 sm:py-16"
        >
          <div
            data-bubble
            data-bubble-x="-10"
            data-bubble-y="11"
            data-bubble-duration="3900"
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-[50%_40%_60%_45%] bg-[#B85F38]/30"
          />
          <div
            data-bubble
            data-bubble-x="11"
            data-bubble-y="-9"
            data-bubble-duration="4600"
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-[46%_54%_50%_50%] bg-[#C26A3F]/20"
          />

          <div className="relative mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-[#E9B68F]">
              HRIDAYA · A Little From You
            </p>
            <h2 className="mt-3 font-display text-3xl leading-tight text-[#FCF4EE] sm:text-4xl lg:text-5xl">
              A little from you can mean a lot.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#E9B68F]">
              Discover how verified needs, thoughtful community contributions, and
              coordinated handovers make giving purposeful and dependable.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <Button
                variant="primary"
                icon={ArrowRight}
                onClick={() => scrollToSection('how-it-works')}
                className="bg-[#C26A3F] text-[#FCF4EE] hover:bg-[#B85F38] focus-visible:ring-offset-[#3A2016]"
              >
                Explore How HRIDAYA Works
              </Button>
              <Button
                variant="secondary"
                icon={ArrowUp}
                iconPosition="left"
                onClick={() => scrollToSection('home')}
                className="border-[#E9B68F] bg-transparent text-[#FCF4EE] hover:bg-[#FCF4EE]/10 hover:border-[#FCF4EE] focus-visible:ring-offset-[#3A2016]"
              >
                Back to Top
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
