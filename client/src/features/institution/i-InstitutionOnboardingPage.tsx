import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionOnboardingForm } from './i-InstitutionOnboardingForm';
import { InstitutionShell } from './i-InstitutionShell';
import { getInstitutionRouteForApplication } from './i-institution.routes';
import type { InstitutionOnboardingStep } from './i-institution.types';
import { useInstitutionApplication } from './i-useInstitutionApplication';

const ONBOARDING_STEPS: ReadonlyArray<{
  step: InstitutionOnboardingStep;
  title: string;
  subtitle: string;
}> = [
  {
    step: 1,
    title: 'Institution Details',
    subtitle: 'Type, registration number & resident capacity',
  },
  {
    step: 2,
    title: 'Representative Details',
    subtitle: 'Designation & official contact phone',
  },
  {
    step: 3,
    title: 'Location & Documents',
    subtitle: 'Address & private verification uploads',
  },
  {
    step: 4,
    title: 'Review & Submit',
    subtitle: 'Confirm details & authorization declaration',
  },
];

export function InstitutionOnboardingPage() {
  const { application, isLoading, error, reload } = useInstitutionApplication();
  const [currentStep, setCurrentStep] = useState<InstitutionOnboardingStep>(1);
  const [highestCompletedStep, setHighestCompletedStep] = useState<number>(0);
  const [justCompletedSubmission, setJustCompletedSubmission] = useState(false);

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Institution Onboarding">
        <div className="mx-auto max-w-2xl py-10">
          <Card className="flex items-center justify-center py-12">
            <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Checking your institution onboarding record...</span>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (error) {
    return (
      <InstitutionShell subtitle="Institution Onboarding">
        <div className="mx-auto max-w-2xl py-8">
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#A8382A]" aria-hidden="true" />
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12]">
                  Unable to verify institution onboarding state
                </h1>
                <p role="alert" className="mt-1 text-sm text-[#8A6A5C]">
                  {error}
                </p>
              </div>
            </div>
            <Button icon={RefreshCw} iconPosition="left" onClick={() => void reload()}>
              Try Again
            </Button>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (
    !justCompletedSubmission &&
    application &&
    application.verificationStatus !== 'NOT_SUBMITTED'
  ) {
    return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
  }

  const canJumpToStep = (targetStep: InstitutionOnboardingStep) =>
    !justCompletedSubmission &&
    (targetStep <= currentStep || targetStep <= highestCompletedStep + 1);

  return (
    <InstitutionShell subtitle="Institution Onboarding" lockDesktopViewport>
      <div className="flex flex-col gap-6 lg:min-h-0 lg:flex-1">
        {/* Compact mobile/tablet stepper */}
        <div className="shrink-0 rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 shadow-[0_2px_10px_rgba(80,40,20,0.06)] lg:hidden">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#3A2016]">
            <span>
              Step {currentStep} of {ONBOARDING_STEPS.length}:{' '}
              {ONBOARDING_STEPS[currentStep - 1].title}
            </span>
            <span className="text-[#B85F38]">
              {Math.round((currentStep / ONBOARDING_STEPS.length) * 100)}%
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-4 gap-2">
            {ONBOARDING_STEPS.map((item) => {
              const isCompleted =
                justCompletedSubmission ||
                item.step < currentStep ||
                item.step <= highestCompletedStep;
              const isActive = !justCompletedSubmission && item.step === currentStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  disabled={!canJumpToStep(item.step)}
                  onClick={() => {
                    if (canJumpToStep(item.step)) {
                      setCurrentStep(item.step);
                    }
                  }}
                  aria-label={`Step ${item.step}: ${item.title}`}
                  className={`h-2 rounded-full transition-colors ${
                    isActive
                      ? 'bg-[#B85F38]'
                      : isCompleted
                        ? 'bg-[#3A2016]'
                        : 'bg-[#EBD4C6]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="grid gap-8 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:items-stretch">
          {/* Left Desktop Intro & 4-Step Progress Indicator (Independently Scrollable) */}
          <aside className="space-y-6 lg:col-span-4 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-2 lg:pb-4">
            <div className="space-y-3">
              <span className="inline-block rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#B85F38]">
                Care Institution Verification
              </span>
              <h1 className="font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
                Onboard your care home with trust.
              </h1>
              <p className="text-sm leading-relaxed text-[#8A6A5C]">
                Complete these four steps so HRIDAYA can verify your orphanage or
                old-age home and prepare your account for transparent community support.
              </p>
            </div>

            <nav
              aria-label="Institution onboarding progress"
              className="hidden rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 shadow-[0_2px_10px_rgba(80,40,20,0.06)] lg:block"
            >
              <ol className="space-y-2.5">
                {ONBOARDING_STEPS.map((item) => {
                  const isActive = !justCompletedSubmission && item.step === currentStep;
                  const isCompleted =
                    justCompletedSubmission ||
                    item.step < currentStep ||
                    (item.step <= highestCompletedStep && item.step !== currentStep);
                  const clickable = canJumpToStep(item.step);

                  return (
                    <li key={item.step}>
                      <button
                        type="button"
                        disabled={!clickable}
                        onClick={() => {
                          if (clickable) {
                            setCurrentStep(item.step);
                          }
                        }}
                        className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors ${
                          isActive
                            ? 'border-[#B85F38] bg-[#F2D9C9]/65'
                            : isCompleted
                              ? 'border-[#EBD4C6] bg-[#F6E8DF]/60 hover:bg-[#F2D9C9]/40'
                              : 'border-transparent bg-transparent opacity-65'
                        } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isActive
                              ? 'bg-[#B85F38] text-[#FCF4EE]'
                              : isCompleted
                                ? 'bg-[#3A2016] text-[#FCF4EE]'
                                : 'border border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]'
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            item.step
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[#2B1A12]">
                            {item.title}
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-[#8A6A5C]">
                            {item.subtitle}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="flex items-start gap-3 rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs leading-relaxed text-[#8A6A5C]">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-[#B85F38]"
                aria-hidden="true"
              />
              <p>
                Uploaded certificates remain private and are accessible only to you
                and authorized verification reviewers. Physical inspection remains
                separate from onboarding submission.
              </p>
            </div>
          </aside>

          {/* Right Active Onboarding Card (Remains Fixed Within Desktop Viewport) */}
          <div className="lg:col-span-8 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1 lg:pb-4">
            <InstitutionOnboardingForm
              currentStep={currentStep}
              onStepChange={setCurrentStep}
              onCompletedStepsChange={setHighestCompletedStep}
              onApplicationSubmitted={() => setJustCompletedSubmission(true)}
            />
          </div>
        </div>
      </div>
    </InstitutionShell>
  );
}
