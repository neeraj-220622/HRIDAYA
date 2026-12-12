import { ArrowRight, Cake, Gift, Heart } from 'lucide-react';
import { Button } from '../common/Button';
import {
  InteractiveBubbleField,
  type InteractiveBubbleSpec,
} from '../common/InteractiveBubbleField';
import { scrollToSection } from '../layout/Navbar';
import { createBubbleHoverHandlers } from '../../utils/bubbleFloat';
import { LandingDoodleArt } from './LandingDoodleArt';

const CELEBRATE_SECTION_BUBBLES: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className: 'top-10 right-[8%] h-20 w-20 rounded-[48%_52%_44%_56%] bg-[#E9B68F]/30',
    xPct: 90,
    yPct: 18,
    depth: 1.3,
    ampX: 12,
    ampY: 13,
    speed: 0.48,
    phase: 0.7,
  },
  {
    className: 'bottom-8 left-[6%] h-14 w-14 rounded-full bg-[#B85F38]/16',
    xPct: 8,
    yPct: 82,
    depth: 1.4,
    ampX: 11,
    ampY: 11,
    speed: 0.56,
    phase: 2.3,
  },
];

export function CelebrateSection() {
  const bubbleHandlers = createBubbleHoverHandlers();

  return (
    <section
      id="celebrate-with-purpose"
      className="relative overflow-hidden bg-[#F6E8DF] py-16 sm:py-20 lg:py-24 border-b border-[#EBD4C6]"
    >
      <InteractiveBubbleField
        positionMode="absolute"
        showRipples={false}
        specs={CELEBRATE_SECTION_BUBBLES}
      />
      <LandingDoodleArt section="celebrate" />
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div
          {...bubbleHandlers}
          className="hridaya-card-interactive relative overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-7 shadow-[0_2px_10px_rgba(80,40,20,0.08)] sm:p-10 lg:p-12"
        >
          <div
            data-bubble
            data-bubble-x="-10"
            data-bubble-y="9"
            data-bubble-duration="4200"
            aria-hidden="true"
            className="pointer-events-none absolute -top-14 -right-14 h-48 w-48 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/70"
          />

          <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#F2D9C9] px-3.5 py-1 text-xs font-semibold text-[#B85F38]">
                <Cake className="h-3.5 w-3.5" aria-hidden="true" />
                Celebrate with Purpose
              </span>

              <h2 className="mt-4 font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
                Make your special moments meaningful.
              </h2>

              <p className="mt-4 text-base leading-relaxed text-[#8A6A5C]">
                Turn birthdays, anniversaries, and family milestones into moments
                of shared warmth with children and elderly residents at care
                institutions—guided by what institutions genuinely need rather
                than guesswork.
              </p>

              <div className="mt-7">
                <Button
                  variant="secondary"
                  icon={ArrowRight}
                  onClick={() => scrollToSection('what-we-support')}
                >
                  Explore Supported Categories
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              <div className="hridaya-card-interactive flex items-start gap-3.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#2B1A12]">
                    Occasion-Driven Giving
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                    Mark birthdays and special occasions by contributing essentials
                    or meals needed by verified care homes.
                  </p>
                </div>
              </div>

              <div className="hridaya-card-interactive flex items-start gap-3.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                  <Heart className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#2B1A12]">
                    Respectful &amp; Coordinated
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                    Celebrations align with institution schedules and resident
                    well-being so every visit or contribution brings genuine joy.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
