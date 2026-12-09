import { Check } from 'lucide-react';

export interface StepIndicatorProps {
  currentStep: 1 | 2 | 3;
}

const STEPS: ReadonlyArray<{ step: 1 | 2 | 3; label: string }> = [
  { step: 1, label: 'Details' },
  { step: 2, label: 'Review' },
  { step: 3, label: 'Submit' },
];

export function RestaurantStepIndicator({ currentStep }: StepIndicatorProps) {
  return (
    <nav aria-label="Donation progress" className="w-full py-1">
      <ol className="flex items-center justify-between gap-2">
        {STEPS.map((item, idx) => {
          const isCompleted = item.step < currentStep;
          const isCurrent = item.step === currentStep;
          return (
            <li key={item.step} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1.5">
                <span
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                    isCompleted || isCurrent
                      ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                      : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    item.step
                  )}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    isCurrent || isCompleted ? 'text-[#2B1A12]' : 'text-[#8A6A5C]'
                  }`}
                >
                  {item.label}
                </span>
              </div>

              {idx < STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`mx-2 mb-5 h-0.5 flex-1 rounded-full ${
                    item.step < currentStep ? 'bg-[#3A2016]' : 'bg-[#EBD4C6]'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
