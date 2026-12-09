import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Clock,
  Edit3,
  Eye,
  Lock,
  MapPin,
  PackageCheck,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionDashboardChrome } from './i-InstitutionDashboardLayout';
import { InstitutionDashboardHomeContent } from './i-InstitutionDashboardPage';
import type { InstitutionNavSectionId } from './i-InstitutionNav';
import { InstitutionShell } from './i-InstitutionShell';
import {
  NeedCategoryPill,
  NeedProgressBar,
  NeedStatusBadge,
  NeedUrgencyBadge,
} from './i-NeedStatusBadge';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type {
  InstitutionApplication,
  InstitutionDashboardData,
} from './i-institution.types';
import type { InstitutionNeed } from './i-need.types';
import { useInstitutionApplication } from './i-useInstitutionApplication';

const BLOCKED_PREVIEW_MESSAGE =
  'This feature becomes available after your institution is approved.';

function buildDemoDashboardData(
  application: InstitutionApplication
): InstitutionDashboardData {
  return {
    institution: application,
    stats: {
      activeRequests: 3,
      incomingContributions: 2,
      fulfilledRequests: 5,
    },
    recentRequests: [
      {
        id: 'demo-need-1',
        title: 'Demo · Monthly Rice & Pulses Supply',
        category: 'GROCERIES',
        quantityRequired: 100,
        remainingQuantity: 40,
        unit: 'kg',
        urgency: 'HIGH',
        status: 'PARTIALLY_FULFILLED',
        createdAt: '2026-12-08T10:00:00.000Z',
      },
      {
        id: 'demo-need-2',
        title: 'Demo · Winter Blankets for Residents',
        category: 'CLOTHING',
        quantityRequired: 40,
        remainingQuantity: 40,
        unit: 'pieces',
        urgency: 'MEDIUM',
        status: 'ACTIVE',
        createdAt: '2026-12-07T09:30:00.000Z',
      },
    ],
    recentContributions: [
      {
        id: 'demo-contrib-1',
        needTitle: 'Demo · Monthly Rice & Pulses Supply',
        donorName: 'Demo · Shanti Residency Group',
        contributionType: 'Demo · Community Group',
        quantity: 60,
        unit: 'kg',
        status: 'DEMO · PENDING REVIEW',
        createdAt: '2026-12-08T14:15:00.000Z',
      },
      {
        id: 'demo-contrib-2',
        needTitle: 'Demo · School Notebook Sets',
        donorName: 'Demo · Aarav Sharma',
        contributionType: 'Demo · Individual Donor',
        quantity: 30,
        unit: 'sets',
        status: 'DEMO · SCHEDULED PICKUP',
        createdAt: '2026-12-06T11:20:00.000Z',
      },
    ],
  };
}

function buildDemoNeedsList(institutionId: string): InstitutionNeed[] {
  return [
    {
      id: 'demo-need-1',
      institutionId,
      title: 'Demo · Monthly Rice & Pulses Supply',
      category: 'GROCERIES',
      itemName: 'Sona Masoori Rice (Demo Sample)',
      description:
        'Sample requirement demonstrating collaborative multi-donor fulfilment progress.',
      additionalDetails: 'Demo example · No real submission stored.',
      quantityRequired: 100,
      fulfilledQuantity: 60,
      remainingQuantity: 40,
      unit: 'kg',
      urgency: 'HIGH',
      status: 'PARTIALLY_FULFILLED',
      requiredByDate: '2026-12-20T00:00:00.000Z',
      closedAt: null,
      closeReason: null,
      createdAt: '2026-12-08T10:00:00.000Z',
      updatedAt: '2026-12-08T14:15:00.000Z',
    },
    {
      id: 'demo-need-2',
      institutionId,
      title: 'Demo · Winter Blankets for Residents',
      category: 'CLOTHING',
      itemName: 'Woollen Blankets (Demo Sample)',
      description:
        'Sample active requirement illustrating priority, unit quantities, and action controls.',
      additionalDetails: 'Demo example · Actions locked until institution approval.',
      quantityRequired: 40,
      fulfilledQuantity: 0,
      remainingQuantity: 40,
      unit: 'pieces',
      urgency: 'MEDIUM',
      status: 'ACTIVE',
      requiredByDate: '2026-12-25T00:00:00.000Z',
      closedAt: null,
      closeReason: null,
      createdAt: '2026-12-07T09:30:00.000Z',
      updatedAt: '2026-12-07T09:30:00.000Z',
    },
    {
      id: 'demo-need-3',
      institutionId,
      title: 'Demo · First Aid & Hygiene Kits',
      category: 'MEDICINE',
      itemName: 'Basic Health Kits (Demo Sample)',
      description:
        'Sample fulfilled entry demonstrating completed requirement history.',
      additionalDetails: '',
      quantityRequired: 15,
      fulfilledQuantity: 15,
      remainingQuantity: 0,
      unit: 'kits',
      urgency: 'LOW',
      status: 'FULFILLED',
      requiredByDate: '2026-12-05T00:00:00.000Z',
      closedAt: null,
      closeReason: null,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-05T17:00:00.000Z',
    },
  ];
}

export function InstitutionDashboardPreviewPage() {
  const { application, isLoading, error, reload } = useInstitutionApplication();
  const [activeSection, setActiveSection] = useState<InstitutionNavSectionId>('home');
  const [blockedActionNotice, setBlockedActionNotice] = useState<{
    action: string;
    message: string;
  } | null>(null);

  const demoDashboard = useMemo(
    () => (application ? buildDemoDashboardData(application) : null),
    [application]
  );

  const demoNeeds = useMemo(
    () => (application ? buildDemoNeedsList(application.id) : []),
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

  if (!demoDashboard) {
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
            dashboard={demoDashboard}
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
                    Demo Requests Preview
                  </span>
                  <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                    Institutional Requirements (Demo)
                  </h1>
                  <p className="mt-1 text-xs text-[#8A6A5C]">
                    Sample view showing how you will publish, edit, and close resource
                    needs once approved.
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

            <div className="grid gap-4 lg:grid-cols-2">
              {demoNeeds.map((need) => (
                <Card key={need.id} className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <NeedCategoryPill category={need.category} />
                      <NeedUrgencyBadge urgency={need.urgency} />
                      <span className="rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                        DEMO
                      </span>
                    </div>
                    <NeedStatusBadge status={need.status} />
                  </div>

                  <div>
                    <h2 className="font-display text-xl text-[#2B1A12]">
                      {need.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#8A6A5C]">{need.description}</p>
                  </div>

                  <NeedProgressBar need={need} />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6] pt-3 text-xs">
                    <span className="font-semibold text-[#8A6A5C]">
                      Demo Sample Entry
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => triggerBlockedAction('Edit Requirement')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerBlockedAction('Close Requirement')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1 font-semibold text-[#8E2A1E] hover:bg-[#F9E3DF]"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        Close
                      </button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'donations' && (
          <div className="space-y-6">
            <Card className="p-5 sm:p-7">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                <Eye className="h-3 w-3" aria-hidden="true" />
                Demo Donations Preview
              </span>
              <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                Incoming Donor Contributions (Demo)
              </h1>
              <p className="mt-1 text-xs text-[#8A6A5C]">
                Sample layout illustrating how your team will review donor pledges and
                confirm deliveries. No real donations are stored here.
              </p>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              {demoDashboard.recentContributions.map((item) => (
                <Card key={item.id} className="space-y-4 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                          DEMO SAMPLE
                        </span>
                        <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 text-[10px] font-semibold text-[#8A6A5C]">
                          {item.contributionType}
                        </span>
                      </div>
                      <h2 className="mt-2 font-display text-xl text-[#2B1A12]">
                        {item.donorName}
                      </h2>
                      <p className="mt-1 text-xs text-[#8A6A5C]">
                        For: <strong className="text-[#3A2016]">{item.needTitle}</strong> ·{' '}
                        {item.quantity} {item.unit}
                      </p>
                    </div>
                    <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016]">
                      {item.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-[#EBD4C6] pt-3.5 text-xs">
                    <button
                      type="button"
                      onClick={() => triggerBlockedAction('Accept Contribution')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-3.5 py-2 font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerBlockedAction('Reject Contribution')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-2 font-semibold text-[#8E2A1E] hover:bg-[#F9E3DF]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerBlockedAction('Confirm Delivery')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#B85F38]/40 bg-[#F6E8DF] px-3.5 py-2 font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                    >
                      <PackageCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                      Confirm Delivery
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'history' && (
          <Card className="space-y-5 p-5 sm:p-7">
            <div className="border-b border-[#EBD4C6] pb-4">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Demo History Preview
              </span>
              <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                Fulfilment History (Demo)
              </h1>
              <p className="mt-1 text-xs text-[#8A6A5C]">
                Illustrative archive of past fulfilled requests once your institution
                starts receiving community support.
              </p>
            </div>

            <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#2B1A12]">
                  Demo · First Aid &amp; Hygiene Kits (15 / 15 kits fulfilled)
                </p>
                <span className="rounded-full border border-[#3A2016]/30 bg-[#3A2016] px-2.5 py-0.5 font-semibold text-[#FCF4EE]">
                  DEMO · FULFILLED
                </span>
              </div>
              <p className="mt-1 text-[#8A6A5C]">
                Sample completed entry for visual demonstration only.
              </p>
            </div>
          </Card>
        )}

        {activeSection === 'profile' && (
          <Card className="mx-auto max-w-4xl space-y-5 p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EBD4C6] pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  Verification {application.verificationStatus}
                </span>
                <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  {application.name}
                </h1>
                <p className="mt-1 text-xs text-[#8A6A5C]">{application.description}</p>
              </div>

              <Button
                type="button"
                variant="secondary"
                icon={Edit3}
                iconPosition="left"
                onClick={() => triggerBlockedAction('Modify Institution Profile')}
                className="min-h-[40px] px-4 py-2 text-xs"
              >
                Update Profile
              </Button>
            </div>

            <div className="grid gap-4 text-xs sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    Institution Details
                  </p>
                  <p className="mt-1 font-semibold text-[#2B1A12]">
                    Reg. No.: {application.registrationNumber ?? 'Not provided'}
                  </p>
                  <p className="text-[#8A6A5C]">{application.contactEmail}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    Location
                  </p>
                  <p className="mt-1 font-medium text-[#2B1A12]">
                    {application.address.street}
                  </p>
                  <p className="text-[#8A6A5C]">
                    {application.address.district}, {application.address.state}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 sm:col-span-2">
                <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    Authorized Representative
                  </p>
                  <p className="mt-1 font-semibold text-[#2B1A12]">
                    {application.representative.fullName} (
                    {application.representative.designation})
                  </p>
                  <p className="text-[#8A6A5C]">
                    {application.representative.email} ·{' '}
                    {application.representative.contactPhone}
                  </p>
                </div>
              </div>
            </div>
          </Card>
        )}
      </div>
    </InstitutionDashboardChrome>
  );
}
