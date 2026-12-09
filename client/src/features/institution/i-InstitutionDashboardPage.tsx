import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Gift,
  HeartHandshake,
  PlusCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import type { InstitutionNavSectionId } from './i-InstitutionNav';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type { InstitutionDashboardData } from './i-institution.types';

function formatInstitutionType(type: string, isPreviewMode: boolean): string {
  if (isPreviewMode) {
    return type === 'ORPHANAGE'
      ? 'Orphanage · Verification Pending'
      : 'Old-Age Home · Verification Pending';
  }
  return type === 'ORPHANAGE' ? 'Verified Orphanage' : 'Verified Old-Age Home';
}

export interface InstitutionDashboardHomeContentProps {
  dashboard: InstitutionDashboardData;
  isPreviewMode?: boolean;
  onPreviewBlockedAction?: (actionLabel: string) => void;
  onPreviewNavigateSection?: (section: InstitutionNavSectionId) => void;
}

export function InstitutionDashboardHomeContent({
  dashboard,
  isPreviewMode = false,
  onPreviewBlockedAction,
  onPreviewNavigateSection,
}: InstitutionDashboardHomeContentProps) {
  const { institution, stats, recentRequests, recentContributions } = dashboard;

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <Card className="relative overflow-hidden p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#E9B68F]/25"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38]/30 bg-[#F2D9C9] px-3 py-1 text-xs font-semibold text-[#3A2016]">
                {isPreviewMode ? (
                  <Eye className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                ) : (
                  <BadgeCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                )}
                {formatInstitutionType(institution.institutionType, isPreviewMode)}
              </span>
              <span className="text-xs font-medium text-[#8A6A5C]">
                {institution.address.district}, {institution.address.state}
              </span>
            </div>
            <h1 className="font-display text-2xl leading-tight text-[#2B1A12] sm:text-3xl lg:text-4xl">
              Welcome, {institution.name}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#8A6A5C]">
              Coordinate verified institutional requirements, follow incoming
              community contributions, and track fulfilled requests cleanly in one
              workspace.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2.5">
            {isPreviewMode ? (
              <>
                <button
                  type="button"
                  onClick={() => onPreviewBlockedAction?.('Create New Request')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] shadow-[0_2px_10px_rgba(80,40,20,0.14)] transition-colors hover:bg-[#B85F38]"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Create New Request
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewNavigateSection?.('donations')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-[#B85F38] bg-[#FCF4EE] px-4 py-2.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                >
                  <Gift className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                  View Incoming Donations
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewNavigateSection?.('history')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                >
                  <Clock className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                  View Request History
                </button>
              </>
            ) : (
              <>
                <Link
                  to={INSTITUTION_ROUTES.REQUEST_NEW}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] shadow-[0_2px_10px_rgba(80,40,20,0.14)] transition-colors hover:bg-[#B85F38]"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Create New Request
                </Link>
                <Link
                  to={INSTITUTION_ROUTES.DONATIONS}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-[1.5px] border-[#B85F38] bg-[#FCF4EE] px-4 py-2.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                >
                  <Gift className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                  View Incoming Donations
                </Link>
                <Link
                  to={INSTITUTION_ROUTES.HISTORY}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                >
                  <Clock className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                  View Request History
                </Link>
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Statistics */}
      <section aria-label="Institution operational summary" className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                {isPreviewMode ? 'Active Requests (Demo)' : 'Active Requests'}
              </p>
              <p className="mt-2 font-display text-3xl text-[#2B1A12]">
                {stats.activeRequests}
              </p>
              {isPreviewMode && (
                <p className="mt-1 text-[11px] font-medium text-[#B85F38]">
                  Demo sample metric
                </p>
              )}
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#B85F38]">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                {isPreviewMode ? 'Incoming Contributions (Demo)' : 'Incoming Contributions'}
              </p>
              <p className="mt-2 font-display text-3xl text-[#2B1A12]">
                {stats.incomingContributions}
              </p>
              {isPreviewMode && (
                <p className="mt-1 text-[11px] font-medium text-[#B85F38]">
                  Demo sample metric
                </p>
              )}
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#B85F38]">
              <Gift className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                {isPreviewMode ? 'Fulfilled Requests (Demo)' : 'Fulfilled Requests'}
              </p>
              <p className="mt-2 font-display text-3xl text-[#2B1A12]">
                {stats.fulfilledRequests}
              </p>
              {isPreviewMode && (
                <p className="mt-1 text-[11px] font-medium text-[#B85F38]">
                  Demo sample metric
                </p>
              )}
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </Card>
      </section>

      {/* Main Content */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-3.5">
            <div>
              <h2 className="font-display text-xl text-[#2B1A12]">
                Active Institutional Needs
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                {isPreviewMode
                  ? 'Sample demo requirements illustrating how active needs appear.'
                  : 'Current requests published for donors and community groups.'}
              </p>
            </div>
            {isPreviewMode ? (
              <button
                type="button"
                onClick={() => onPreviewNavigateSection?.('requests')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
              >
                Preview all
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.REQUESTS}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
              >
                Manage
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentRequests.length === 0 ? (
            <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-5">
              <ClipboardList className="h-6 w-6 text-[#B85F38]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#2B1A12]">
                  No active institutional needs yet
                </p>
                <p className="text-xs leading-relaxed text-[#8A6A5C]">
                  Once your institution creates need requests for food, clothing, or
                  essentials, they will appear here with live remaining quantities.
                </p>
              </div>
              <Link
                to={INSTITUTION_ROUTES.REQUEST_NEW}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Prepare First Request
              </Link>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentRequests.map((reqItem) => (
                <li
                  key={reqItem.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs"
                >
                  <div>
                    {isPreviewMode ? (
                      <button
                        type="button"
                        onClick={() => onPreviewNavigateSection?.('requests')}
                        className="cursor-pointer text-left text-sm font-semibold text-[#2B1A12] hover:text-[#B85F38]"
                      >
                        {reqItem.title}
                      </button>
                    ) : (
                      <Link
                        to={`/institution/requests/${reqItem.id}`}
                        className="text-sm font-semibold text-[#2B1A12] hover:text-[#B85F38]"
                      >
                        {reqItem.title}
                      </Link>
                    )}
                    <p className="mt-0.5 text-[#8A6A5C]">
                      {reqItem.category} · Remaining {reqItem.remainingQuantity}/
                      {reqItem.quantityRequired} {reqItem.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isPreviewMode && (
                      <span className="rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                        Demo
                      </span>
                    )}
                    <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 font-semibold text-[#3A2016]">
                      {reqItem.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-3.5">
            <div>
              <h2 className="font-display text-xl text-[#2B1A12]">
                Recent Contributions
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                {isPreviewMode
                  ? 'Sample demo donor pledges (not real transactions).'
                  : 'Donor commitments and recent pickups.'}
              </p>
            </div>
            {isPreviewMode ? (
              <button
                type="button"
                onClick={() => onPreviewNavigateSection?.('donations')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
              >
                Preview all
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.DONATIONS}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentContributions.length === 0 ? (
            <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-5">
              <HeartHandshake className="h-6 w-6 text-[#B85F38]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#2B1A12]">
                  No incoming contributions yet
                </p>
                <p className="text-xs leading-relaxed text-[#8A6A5C]">
                  Contributions from individual donors and community groups toward your
                  needs will be tracked here.
                </p>
              </div>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentContributions.map((donation) => (
                <li
                  key={donation.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5 text-xs"
                >
                  <div className="min-w-0">
                    {isPreviewMode ? (
                      <button
                        type="button"
                        onClick={() => onPreviewNavigateSection?.('donations')}
                        className="block cursor-pointer truncate font-semibold text-[#2B1A12] hover:text-[#B85F38]"
                      >
                        {donation.needTitle}
                      </button>
                    ) : (
                      <Link
                        to={`/institution/donations/${donation.id}`}
                        className="block truncate font-semibold text-[#2B1A12] hover:text-[#B85F38]"
                      >
                        {donation.needTitle}
                      </Link>
                    )}
                    <p className="mt-0.5 truncate text-[#8A6A5C]">
                      {donation.donorName} · {donation.quantity} {donation.unit}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isPreviewMode && (
                      <span className="rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold uppercase text-[#B85F38]">
                        Demo
                      </span>
                    )}
                    <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 font-semibold text-[#3A2016]">
                      {donation.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export function InstitutionDashboardPage() {
  return (
    <InstitutionDashboardLayout>
      {({ dashboard }) => <InstitutionDashboardHomeContent dashboard={dashboard} />}
    </InstitutionDashboardLayout>
  );
}
