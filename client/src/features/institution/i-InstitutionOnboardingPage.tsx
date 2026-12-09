import { ArrowLeft, Building, ClipboardCheck, HeartHandshake } from 'lucide-react';
import { Link } from 'react-router-dom';
import { InstitutionOnboardingForm } from './i-InstitutionOnboardingForm';

const VERIFICATION_STEPS = [
  {
    icon: Building,
    title: '1. Share Official Care Details',
    description:
      'Register your orphanage or old-age home with government registration number, location, and resident capacity.',
  },
  {
    icon: ClipboardCheck,
    title: '2. Physical Verification Visit',
    description:
      'A HRIDAYA verification officer coordinates an in-person inspection to confirm genuine institutional needs.',
  },
  {
    icon: HeartHandshake,
    title: '3. Publish Needs & Receive Support',
    description:
      'Once approved, share verified needs with individual donors and match with nearby surplus-food partners.',
  },
] as const;

export function InstitutionOnboardingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#F6E8DF] text-[#2B1A12]">
      {/* Subtle organic background shapes consistent with HRIDAYA landing page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 -top-24 h-80 w-80 rounded-[48%_52%_60%_40%] bg-[#E9B68F]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-24 h-96 w-96 rounded-[58%_42%_46%_54%] bg-[#C26A3F]/10"
      />

      <header className="relative z-10 border-b border-[#EBD4C6] bg-[#FCF4EE]/85 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#3A2016] transition-colors hover:text-[#B85F38]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to HRIDAYA</span>
          </Link>

          <div className="text-right">
            <span className="font-display text-lg tracking-wide text-[#3A2016]">
              HRIDAYA
            </span>
            <p className="text-[11px] font-medium text-[#8A6A5C]">
              Institution Onboarding
            </p>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Editorial context column */}
          <aside className="space-y-6 lg:col-span-4 lg:sticky lg:top-8">
            <div className="space-y-3">
              <span className="inline-block rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#B85F38]">
                Care Institution Onboarding
              </span>
              <h1 className="font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
                Connect real care needs with genuine kindness.
              </h1>
              <p className="text-sm leading-relaxed text-[#8A6A5C]">
                Complete this onboarding application so our team can verify your
                orphanage or old-age home and prepare your institution to receive
                transparent community support.
              </p>
            </div>

            <div className="space-y-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
              {VERIFICATION_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[#2B1A12]">
                        {step.title}
                      </h2>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#8A6A5C]">
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Main Onboarding Form */}
          <div className="lg:col-span-8">
            <InstitutionOnboardingForm />
          </div>
        </div>
      </main>
    </div>
  );
}
