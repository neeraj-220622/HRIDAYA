import { Check } from 'lucide-react';

export type OnboardingStep = 1 | 2 | 3 | 4;

const STEP_ITEMS: ReadonlyArray<{
  step: OnboardingStep;
  shortLabel: string;
  title: string;
  subtitle: string;
}> = [
  {
    step: 1,
    shortLabel: 'Business',
    title: 'Restaurant & Business',
    subtitle: 'Name, category & outlet details',
  },
  {
    step: 2,
    shortLabel: 'Contact',
    title: 'Owner & Contact',
    subtitle: 'Primary & alternate phone details',
  },
  {
    step: 3,
    shortLabel: 'Location',
    title: 'Restaurant Location',
    subtitle: 'Outlet address & PIN code',
  },
  {
    step: 4,
    shortLabel: 'FSSAI & ID',
    title: 'FSSAI & Identity',
    subtitle: 'Licence & verification documents',
  },
];

export function RestaurantOnboardingStepper({
  currentStep,
  isReviewOrDone = false,
}: {
  currentStep: OnboardingStep;
  isReviewOrDone?: boolean;
}) {
  return (
    <>
      {/* Mobile / Tablet compact horizontal progress */}
      <nav aria-label="Onboarding steps" className="lg:hidden">
        <ol className="flex items-center justify-between gap-1.5">
          {STEP_ITEMS.map((item, idx) => {
            const completed = isReviewOrDone || item.step < currentStep;
            const active = !isReviewOrDone && item.step === currentStep;
            return (
              <li key={item.step} className="flex flex-1 items-center last:flex-none">
                <div className="flex flex-col items-center gap-1">
                  <span
                    aria-current={active ? 'step' : undefined}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                      completed || active
                        ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                        : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]'
                    }`}
                  >
                    {completed ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      item.step
                    )}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      active || completed ? 'text-[#2B1A12]' : 'text-[#8A6A5C]'
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                </div>
                {idx < STEP_ITEMS.length - 1 && (
                  <div
                    aria-hidden="true"
                    className={`mx-1.5 mb-5 h-0.5 flex-1 rounded-full ${
                      completed ? 'bg-[#3A2016]' : 'bg-[#EBD4C6]'
                    }`}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Desktop vertical progress rail */}
      <nav aria-label="Onboarding steps" className="hidden lg:block">
        <ol className="space-y-4">
          {STEP_ITEMS.map((item) => {
            const completed = isReviewOrDone || item.step < currentStep;
            const active = !isReviewOrDone && item.step === currentStep;
            return (
              <li key={item.step} className="flex items-start gap-3.5">
                <span
                  aria-current={active ? 'step' : undefined}
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                    completed
                      ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                      : active
                        ? 'border-[#B85F38] bg-[#B85F38] text-[#FCF4EE]'
                        : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]'
                  }`}
                >
                  {completed ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    item.step
                  )}
                </span>
                <div>
                  <p
                    className={`text-sm font-bold ${
                      active || completed ? 'text-[#2B1A12]' : 'text-[#8A6A5C]'
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="text-xs text-[#8A6A5C]">{item.subtitle}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
