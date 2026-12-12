import { Building2, CheckCircle2, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { Card } from '../common/Card';
import {
  InteractiveBubbleField,
  type InteractiveBubbleSpec,
} from '../common/InteractiveBubbleField';
import { LandingDoodleArt } from './LandingDoodleArt';

const INSTITUTION_SECTION_BUBBLES: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className: '-top-20 -right-16 h-56 w-56 rounded-[50%_40%_60%_45%] bg-[#F2D9C9]/65',
    xPct: 92,
    yPct: 14,
    depth: 1.15,
    ampX: 13,
    ampY: 14,
    speed: 0.44,
    phase: 0.9,
  },
  {
    className: 'bottom-12 left-[6%] h-16 w-16 rounded-full bg-[#E9B68F]/32',
    xPct: 8,
    yPct: 82,
    depth: 1.35,
    ampX: 11,
    ampY: 12,
    speed: 0.52,
    phase: 3.1,
  },
];

const INSTITUTION_LIFECYCLE = [
  {
    title: 'Register with HRIDAYA',
    detail: 'Orphanages and old-age homes submit their institutional profile and verification documents privately.',
  },
  {
    title: 'Complete physical verification',
    detail: 'Applications go through admin review and an on-site field officer inspection before approval.',
  },
  {
    title: 'Publish genuine requirements after approval',
    detail: 'Only approved institutions can publish public needs with required quantities and timelines.',
  },
  {
    title: 'Receive contributions',
    detail: 'Coordinate multi-donor pledges and matched surplus-food handovers cleanly.',
  },
  {
    title: 'Confirm received resources',
    detail: 'Verify delivered items and record receipt confirmation for complete accountability.',
  },
];

export function InstitutionsSection() {
  return (
    <section
      id="institutions"
      className="relative overflow-hidden bg-[#FCF4EE] py-16 sm:py-20 lg:py-24 border-b border-[#EBD4C6]"
    >
      <InteractiveBubbleField
        positionMode="absolute"
        showRipples={false}
        specs={INSTITUTION_SECTION_BUBBLES}
      />
      <LandingDoodleArt section="institutions" />
      <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        <div className="lg:col-span-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
            Institutional Support
          </p>
          <h2 className="mt-3 font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
            Built around physically verified care institutions.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#8A6A5C]">
            Trust is central to meaningful giving. HRIDAYA supports verified
            orphanages and old-age homes with a clear process from registration
            to confirmed delivery.
          </p>

          <div className="hridaya-card-interactive mt-6 flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F2D9C9]/70 p-4 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-[#B85F38]"
              aria-hidden="true"
            />
            <p className="text-sm font-medium leading-relaxed text-[#3A2016]">
              Verification Gate: Institutions must complete physical verification
              and receive admin approval before publishing any public needs.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6">
          <Card className="bg-[#F6E8DF]">
            <div className="flex items-center justify-between border-b border-[#EBD4C6] pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-lg text-[#2B1A12]">
                    Institution Journey
                  </h3>
                  <p className="text-xs text-[#8A6A5C]">
                    For orphanages &amp; old-age homes
                  </p>
                </div>
              </div>
              <ClipboardCheck
                className="h-5 w-5 text-[#B85F38]"
                aria-hidden="true"
              />
            </div>

            <ol className="mt-5 space-y-4">
              {INSTITUTION_LIFECYCLE.map((step, index) => (
                <li key={step.title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#3A2016] text-xs font-bold text-[#FCF4EE]">
                    {index + 1}
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#2B1A12]">
                      <span>{step.title}</span>
                      {index === 2 && (
                        <CheckCircle2
                          className="h-4 w-4 text-[#B85F38]"
                          aria-hidden="true"
                        />
                      )}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#8A6A5C]">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </section>
  );
}
