import {
  AlertCircle,
  Building,
  ClipboardCheck,
  HeartHandshake,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionOnboardingForm } from './i-InstitutionOnboardingForm';
import { InstitutionShell } from './i-InstitutionShell';
import {
  INSTITUTION_ROUTES,
  getInstitutionRouteForApplication,
} from './i-institution.routes';
import { useInstitutionApplication } from './i-useInstitutionApplication';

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
  const navigate = useNavigate();
  const { application, isLoading, error, reload } = useInstitutionApplication();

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

  if (application && application.verificationStatus !== 'NOT_SUBMITTED') {
    return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
  }

  return (
    <InstitutionShell subtitle="Institution Onboarding">
      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <aside className="space-y-6 lg:sticky lg:top-8 lg:col-span-4">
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

        <div className="lg:col-span-8">
          <InstitutionOnboardingForm
            skipStatusCheck
            onSubmitted={() => {
              navigate(INSTITUTION_ROUTES.PENDING, {
                replace: true,
                state: { justSubmitted: true },
              });
            }}
          />
        </div>
      </div>
    </InstitutionShell>
  );
}
