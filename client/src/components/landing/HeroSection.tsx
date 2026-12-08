import { ArrowRight, Compass, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '../common/Button';
import { scrollToSection } from '../layout/Navbar';

export function HeroSection() {
  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-[#EBD4C6] bg-[#F6E8DF]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/75 sm:h-96 sm:w-96"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-20 h-52 w-52 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/80"
      />

      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-24">
        <div className="lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#B85F38] shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
            <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
            Needs-Driven Resource Coordination
          </span>

          <h1 className="mt-6 font-display text-4xl leading-[1.12] tracking-tight text-[#2B1A12] sm:text-5xl lg:text-[3.5rem]">
            Give what is needed.{' '}
            <span className="text-[#B85F38]">Make care meaningful.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#8A6A5C] sm:text-lg">
            HRIDAYA connects genuine needs from verified institutions with
            thoughtful contributions from people, communities and food providers.
          </p>

          <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={() => scrollToSection('how-it-works')}
            >
              Discover How It Works
            </Button>
            <Button
              variant="secondary"
              icon={Compass}
              iconPosition="left"
              onClick={() => scrollToSection('what-we-support')}
            >
              Explore What We Support
            </Button>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#8A6A5C]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              Physically verified institutions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#C26A3F]" aria-hidden="true" />
              Guided by real requirements
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-gradient-to-br from-[#FCF4EE] via-[#F2D9C9] to-[#E9B68F] p-6 shadow-[0_8px_28px_rgba(80,40,20,0.10)] sm:p-8">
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
                <circle cx="64" cy="64" r="14" fill="#C26A3F" opacity="0.28" />
                <circle cx="256" cy="56" r="10" fill="#B85F38" opacity="0.35" />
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
                <p className="mt-0.5 text-[11px] text-[#8A6A5C]">Individuals &amp; groups</p>
              </div>
              <div className="rounded-2xl bg-[#FCF4EE]/90 px-2.5 py-3">
                <p className="text-xs font-bold text-[#3A2016]">Food Partners</p>
                <p className="mt-0.5 text-[11px] text-[#8A6A5C]">Eligible surplus food</p>
              </div>
              <div className="rounded-2xl bg-[#FCF4EE]/90 px-2.5 py-3">
                <p className="text-xs font-bold text-[#3A2016]">Care Homes</p>
                <p className="mt-0.5 text-[11px] text-[#8A6A5C]">Verified needs</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
