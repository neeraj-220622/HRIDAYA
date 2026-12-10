import { Check, CircleDot } from 'lucide-react';
import type { DonationTimelineStep } from '../types/r-types';

export function RestaurantProgressTimeline({
  steps,
}: {
  steps: DonationTimelineStep[];
}) {
  return (
    <ol className="space-y-0" aria-label="Donation tracking timeline">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const isCompleted = step.state === 'completed';
        const isCurrent = step.state === 'current';

        return (
          <li key={step.stepNumber} className="relative flex gap-3.5 pb-5 last:pb-0">
            {!isLast && (
              <span
                aria-hidden="true"
                className={`absolute left-[13px] top-7 bottom-0 w-0.5 ${
                  isCompleted ? 'bg-[#3A2016]' : 'bg-[#EBD4C6]'
                }`}
              />
            )}

            <span
              className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                isCompleted
                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                  : isCurrent
                    ? 'border-[#B85F38] bg-[#F2D9C9] text-[#B85F38]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]'
              }`}
            >
              {isCompleted ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : isCurrent ? (
                <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-[#EBD4C6]" />
              )}
            </span>

            <div className="min-w-0 flex-1 pt-0.5">
              <p
                className={`text-sm font-semibold ${
                  isCompleted || isCurrent ? 'text-[#2B1A12]' : 'text-[#8A6A5C]'
                }`}
              >
                {step.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#8A6A5C]">
                {step.subtitle}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
