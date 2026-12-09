import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardList,
  Clock,
  Eye,
  HeartHandshake,
  Lock,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionDashboardChrome } from './i-InstitutionDashboardLayout';
import { InstitutionDashboardHomeContent } from './i-InstitutionDashboardPage';
import type { InstitutionNavSectionId } from './i-InstitutionNav';
import { InstitutionProfileContent } from './i-InstitutionProfilePage';
import { InstitutionShell } from './i-InstitutionShell';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type {
  InstitutionApplication,
  InstitutionDashboardData,
} from './i-institution.types';
import { useInstitutionApplication } from './i-useInstitutionApplication';

const BLOCKED_PREVIEW_MESSAGE =
  'This operational action becomes available after your institution is verified and approved.';

function buildRealAccountPreviewData(
  application: InstitutionApplication
): InstitutionDashboardData {
  return {
    institution: application,
    stats: {
      activeRequests: 0,
      incomingContributions: 0,
      fulfilledRequests: 0,
    },
    recentRequests: [],
    recentContributions: [],
  };
}

export function InstitutionDashboardPreviewPage() {
  const { application, isLoading, error, reload } = useInstitutionApplication();
  const [activeSection, setActiveSection] = useState<InstitutionNavSectionId>('home');
  const [blockedActionNotice, setBlockedActionNotice] = useState<{
    action: string;
    message: string;
  } | null>(null);

  const previewDashboard = useMemo(
    () => (application ? buildRealAccountPreviewData(application) : null),
    [application]
  );

  const triggerBlockedAction = (action: string) => {
    setBlockedActionNotice({
      action,
      message: BLOCKED_PREVIEW_MESSAGE,
    });
  };

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Institution Dashboard Preview">
        <div className="mx-auto max-w-2xl py-12">
          <Card className="flex items-center justify-center py-12 text-sm text-[#8A6A5C]">
            Loading preview workspace...
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (error) {
    return (
      <InstitutionShell subtitle="Institution Dashboard Preview">
        <div className="mx-auto max-w-2xl py-8">
          <Card className="space-y-4">
            <div role="alert" className="flex items-start gap-3 text-sm text-[#8E2A1E]">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button icon={RefreshCw} iconPosition="left" onClick={() => void reload()}>
              Try Again
            </Button>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (!application || application.verificationStatus === 'NOT_SUBMITTED') {
    return <Navigate to={INSTITUTION_ROUTES.ONBOARDING} replace />;
  }

  if (application.verificationStatus === 'REJECTED') {
    return <Navigate to={INSTITUTION_ROUTES.REJECTED} replace />;
  }

  if (!previewDashboard) {
    return null;
  }

  return (
    <InstitutionDashboardChrome
      institution={application}
      isPreviewMode
      activeSection={activeSection}
      onSelectSection={(section) => {
        setActiveSection(section);
        setBlockedActionNotice(null);
      }}
      onPreviewCreateAction={() => triggerBlockedAction('Create a Request')}
    >
      <div className="space-y-6">
        {blockedActionNotice && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B85F38]/40 bg-[#F2D9C9] px-4 py-3 text-xs font-medium text-[#3A2016] shadow-xs"
          >
            <div className="flex items-start gap-2.5 sm:items-center">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38] sm:mt-0" aria-hidden="true" />
              <span>
                <strong>{blockedActionNotice.action}:</strong>{' '}
                {blockedActionNotice.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBlockedActionNotice(null)}
              className="cursor-pointer font-semibold text-[#B85F38] underline hover:text-[#3A2016]"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeSection === 'home' && (
          <InstitutionDashboardHomeContent
            dashboard={previewDashboard}
            isPreviewMode
            onPreviewBlockedAction={triggerBlockedAction}
            onPreviewNavigateSection={(section) => {
              setActiveSection(section);
              setBlockedActionNotice(null);
            }}
          />
        )}

        {activeSection === 'requests' && (
          <div className="space-y-6">
            <Card className="p-5 sm:p-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Verification Required
                  </span>
                  <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                    Institutional Requirements
                  </h1>
                  <p className="mt-1 text-xs text-[#8A6A5C]">
                    Requirements created for {application.name} will be managed here once your
                    verification reaches APPROVED status.
                  </p>
                </div>

                <Button
                  type="button"
                  icon={PlusCircle}
                  iconPosition="left"
                  onClick={() => triggerBlockedAction('Create a Request')}
                >
                  Create a Request
                </Button>
              </div>
            </Card>

            <Card className="p-6 sm:p-8">
              <div className="flex flex-col items-start gap-3.5 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
                <ClipboardList className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#2B1A12]">
                    No published requirements yet
                  </h2>
                  <p className="max-w-xl text-xs leading-relaxed text-[#8A6A5C]">
                    Your account ({application.name}) is currently in{' '}
                    <strong>{application.verificationStatus}</strong> status. No live requirements
                    exist before verification approval.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {activeSection === 'donations' && (
          <div className="space-y-6">
            <Card className="p-5 sm:p-7">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                <Eye className="h-3 w-3" aria-hidden="true" />
                Verification Required
              </span>
              <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                Incoming Contributions
              </h1>
              <p className="mt-1 text-xs text-[#8A6A5C]">
                Donor and community pledges for {application.name} will appear here once your
                institution is verified and active requirements are published.
              </p>
            </Card>

            <Card className="p-6 sm:p-8">
              <div className="flex flex-col items-start gap-3.5 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
                <HeartHandshake className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#2B1A12]">
                    No incoming contributions recorded
                  </h2>
                  <p className="max-w-xl text-xs leading-relaxed text-[#8A6A5C]">
                    Contribution review, pickup coordination, delivery tracking, and receipt
                    confirmation unlock after final verification approval.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {activeSection === 'history' && (
          <Card className="space-y-5 p-5 sm:p-7">
            <div className="border-b border-[#EBD4C6] pb-4">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Verification Required
              </span>
              <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                Fulfilment History
              </h1>
              <p className="mt-1 text-xs text-[#8A6A5C]">
                Completed requests and confirmed contribution receipts for {application.name} will
                be archived here automatically.
              </p>
            </div>

            <div className="flex flex-col items-start gap-3.5 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6 text-xs">
              <Clock className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#2B1A12]">
                  No completed fulfilment records yet
                </p>
                <p className="max-w-xl leading-relaxed text-[#8A6A5C]">
                  Current verification status: <strong>{application.verificationStatus}</strong>.
                  Historical logs appear here once verified operations begin.
                </p>
              </div>
            </div>
          </Card>
        )}

        {activeSection === 'profile' && (
          <InstitutionProfileContent
            dashboard={previewDashboard}
            isPreviewMode
            onPreviewBlockedAction={triggerBlockedAction}
          />
        )}
      </div>
    </InstitutionDashboardChrome>
  );
}
