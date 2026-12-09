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
import { NEED_CATEGORY_LABELS, type NeedCategory } from './i-need.types';

function getTimeBasedGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

function formatCategoryLabel(category: string): string {
  return (
    NEED_CATEGORY_LABELS[category as NeedCategory] ??
    category
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

function getUrgencyBadgeClass(urgency: string): string {
  switch (urgency.toUpperCase()) {
    case 'HIGH':
      return 'border-[#A8382A]/35 bg-[#F9E3DF] text-[#8E2A1E]';
    case 'LOW':
      return 'border-[#D9BFA9] bg-[#F6E8DF] text-[#6E5043]';
    default:
      return 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]';
  }
}

function formatPriorityLabel(urgency: string): string {
  const upper = urgency.toUpperCase();
  if (upper === 'HIGH') return 'High Priority';
  if (upper === 'LOW') return 'Low Priority';
  return 'Medium Priority';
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
  const greeting = getTimeBasedGreeting();

  return (
    <div className="space-y-8">
      {/* HERO / WELCOME CARD + 3 COMPACT STATISTICS */}
      <section
        aria-label="Institution overview"
        className="relative overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_6px_28px_rgba(58,32,22,0.07)] sm:p-8 lg:p-10"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-[#E9B68F]/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-24 -bottom-16 h-36 w-36 rounded-full bg-[#F2D9C9]/45"
        />

        <div className="relative space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B85F38]">
              YOUR INSTITUTION · A LITTLE FROM YOU
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38]/30 bg-[#F2D9C9] px-3 py-1 text-xs font-semibold text-[#3A2016]">
              {isPreviewMode ? (
                <Eye className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              ) : (
                <BadgeCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              )}
              <span>
                {isPreviewMode
                  ? 'Preview Mode · Verification Pending'
                  : `Verified ${institution.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home'}`}
              </span>
            </span>
          </div>

          <div className="max-w-3xl space-y-2.5">
            <h1 className="font-display text-3xl leading-[1.15] text-[#2B1A12] sm:text-4xl lg:text-[2.75rem]">
              {greeting}, {institution.name}!
            </h1>
            <p className="text-sm leading-relaxed text-[#8A6A5C] sm:text-base">
              Manage your institution&apos;s needs, welcome contributions and make every
              act of kindness count.
            </p>
          </div>

          {/* Three Compact Statistics inside Hero */}
          <div className="grid gap-3 border-t border-[#EBD4C6]/90 pt-5 sm:grid-cols-3 sm:gap-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-[#8A6A5C]">
                    Active Requests
                  </p>
                  {isPreviewMode && (
                    <span className="rounded-full bg-[#B85F38]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B85F38]">
                      DEMO
                    </span>
                  )}
                </div>
                <p className="mt-1 font-display text-2xl text-[#2B1A12]">
                  {stats.activeRequests}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38] shadow-xs">
                <ClipboardList className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-[#8A6A5C]">
                    Incoming Contributions
                  </p>
                  {isPreviewMode && (
                    <span className="rounded-full bg-[#B85F38]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B85F38]">
                      DEMO
                    </span>
                  )}
                </div>
                <p className="mt-1 font-display text-2xl text-[#2B1A12]">
                  {stats.incomingContributions}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38] shadow-xs">
                <Gift className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-[#8A6A5C]">
                    Fulfilled Requests
                  </p>
                  {isPreviewMode && (
                    <span className="rounded-full bg-[#B85F38]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B85F38]">
                      DEMO
                    </span>
                  )}
                </div>
                <p className="mt-1 font-display text-2xl text-[#2B1A12]">
                  {stats.fulfilledRequests}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#3A2016] shadow-xs">
                <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* FOUR HORIZONTAL QUICK ACTION CARDS */}
      <section aria-label="Quick actions" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isPreviewMode ? (
          <button
            type="button"
            onClick={() => onPreviewBlockedAction?.('Create a Request')}
            className="group flex cursor-pointer items-start gap-3.5 rounded-[22px] border border-[#E9B68F] bg-[#F2D9C9]/55 p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38] hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B85F38] text-[#FCF4EE] transition-transform duration-200 group-hover:scale-105">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Create a Request
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6E5043]">
                Publish food, clothing, or daily essential needs
              </p>
            </div>
          </button>
        ) : (
          <Link
            to={INSTITUTION_ROUTES.REQUEST_NEW}
            className="group flex items-start gap-3.5 rounded-[22px] border border-[#E9B68F] bg-[#F2D9C9]/55 p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38] hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B85F38] text-[#FCF4EE] transition-transform duration-200 group-hover:scale-105">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Create a Request
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6E5043]">
                Publish food, clothing, or daily essential needs
              </p>
            </div>
          </Link>
        )}

        {isPreviewMode ? (
          <button
            type="button"
            onClick={() => onPreviewNavigateSection?.('requests')}
            className="group flex cursor-pointer items-start gap-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38]/55 hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016] transition-transform duration-200 group-hover:scale-105">
              <ClipboardList className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">My Requests</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                Monitor quantities, priorities, and request status
              </p>
            </div>
          </button>
        ) : (
          <Link
            to={INSTITUTION_ROUTES.REQUESTS}
            className="group flex items-start gap-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38]/55 hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016] transition-transform duration-200 group-hover:scale-105">
              <ClipboardList className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">My Requests</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                Monitor quantities, priorities, and request status
              </p>
            </div>
          </Link>
        )}

        {isPreviewMode ? (
          <button
            type="button"
            onClick={() => onPreviewNavigateSection?.('donations')}
            className="group flex cursor-pointer items-start gap-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38]/55 hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016] transition-transform duration-200 group-hover:scale-105">
              <Gift className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Incoming Contributions
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                Review pledges and coordinate upcoming drop-offs
              </p>
            </div>
          </button>
        ) : (
          <Link
            to={INSTITUTION_ROUTES.DONATIONS}
            className="group flex items-start gap-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38]/55 hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016] transition-transform duration-200 group-hover:scale-105">
              <Gift className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Incoming Contributions
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                Review pledges and coordinate upcoming drop-offs
              </p>
            </div>
          </Link>
        )}

        {isPreviewMode ? (
          <button
            type="button"
            onClick={() => onPreviewNavigateSection?.('history')}
            className="group flex cursor-pointer items-start gap-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38]/55 hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016] transition-transform duration-200 group-hover:scale-105">
              <Clock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Fulfilment History
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                View fulfilled requests and completed receipts
              </p>
            </div>
          </button>
        ) : (
          <Link
            to={INSTITUTION_ROUTES.HISTORY}
            className="group flex items-start gap-3.5 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B85F38]/55 hover:shadow-[0_10px_24px_rgba(58,32,22,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#3A2016] transition-transform duration-200 group-hover:scale-105">
              <Clock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Fulfilment History
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                View fulfilled requests and completed receipts
              </p>
            </div>
          </Link>
        )}
      </section>

      {/* SPACIOUS TWO-COLUMN MAIN CONTENT */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Your Active Needs */}
        <Card className="p-5 sm:p-7 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBD4C6] pb-4">
            <div>
              <h2 className="font-display text-2xl text-[#2B1A12]">
                Your Active Needs
              </h2>
              <p className="mt-0.5 text-xs text-[#8A6A5C]">
                {isPreviewMode
                  ? 'Sample requirements showing how live fulfilment progress appears.'
                  : 'Open resource requests awaiting donor fulfilment.'}
              </p>
            </div>
            {isPreviewMode ? (
              <button
                type="button"
                onClick={() => onPreviewNavigateSection?.('requests')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
              >
                Explore Requests
                <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.REQUESTS}
                className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
              >
                Manage All
                <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentRequests.length === 0 ? (
            <div className="mt-5 flex flex-col items-start gap-3.5 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
              <ClipboardList className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#2B1A12]">
                  No active institutional needs yet
                </p>
                <p className="max-w-lg text-xs leading-relaxed text-[#8A6A5C]">
                  Publish your first request for groceries, prepared meals, clothing,
                  or essentials so verified donors can start contributing.
                </p>
              </div>
              <Link
                to={INSTITUTION_ROUTES.REQUEST_NEW}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Create First Request
              </Link>
            </div>
          ) : (
            <ul className="mt-5 space-y-4">
              {recentRequests.map((reqItem) => {
                const fulfilledQty = Math.max(
                  0,
                  Number((reqItem.quantityRequired - reqItem.remainingQuantity).toFixed(2))
                );
                const progressPercent =
                  reqItem.quantityRequired > 0
                    ? Math.min(
                        100,
                        Math.max(
                          0,
                          Math.round((fulfilledQty / reqItem.quantityRequired) * 100)
                        )
                      )
                    : 0;

                return (
                  <li
                    key={reqItem.id}
                    className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 transition-colors hover:border-[#B85F38]/45 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                          {formatCategoryLabel(reqItem.category)}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getUrgencyBadgeClass(reqItem.urgency)}`}
                        >
                          {formatPriorityLabel(reqItem.urgency)}
                        </span>
                        {isPreviewMode && (
                          <span className="rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#B85F38]">
                            DEMO
                          </span>
                        )}
                      </div>

                      {isPreviewMode ? (
                        <button
                          type="button"
                          onClick={() => onPreviewNavigateSection?.('requests')}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
                        >
                          View details
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <Link
                          to={`/institution/requests/${reqItem.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
                        >
                          View details
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>

                    <h3 className="mt-2.5 font-display text-lg text-[#2B1A12]">
                      {reqItem.title}
                    </h3>

                    <div className="mt-3 space-y-2">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBD4C6]">
                        <div
                          style={{ width: `${progressPercent}%` }}
                          className={`h-full rounded-full transition-all duration-300 ${
                            progressPercent >= 100 ? 'bg-[#3A2016]' : 'bg-[#B85F38]'
                          }`}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A6A5C]">
                        <span>
                          Required:{' '}
                          <strong className="text-[#2B1A12]">
                            {reqItem.quantityRequired} {reqItem.unit}
                          </strong>{' '}
                          · Fulfilled:{' '}
                          <strong className="text-[#3A2016]">
                            {fulfilledQty} {reqItem.unit}
                          </strong>
                        </span>
                        <span>
                          Remaining:{' '}
                          <strong className="text-[#B85F38]">
                            {reqItem.remainingQuantity} {reqItem.unit}
                          </strong>{' '}
                          ({progressPercent}%)
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* RIGHT COLUMN: Incoming Contributions */}
        <Card className="p-5 sm:p-7 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBD4C6] pb-4">
            <div>
              <h2 className="font-display text-2xl text-[#2B1A12]">
                Incoming Contributions
              </h2>
              <p className="mt-0.5 text-xs text-[#8A6A5C]">
                {isPreviewMode
                  ? 'Sample demo pledges (not live transactions).'
                  : 'Recent commitments from donors and partner groups.'}
              </p>
            </div>
            {isPreviewMode ? (
              <button
                type="button"
                onClick={() => onPreviewNavigateSection?.('donations')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.DONATIONS}
                className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentContributions.length === 0 ? (
            <div className="mt-5 flex flex-col items-start gap-3.5 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
              <HeartHandshake className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#2B1A12]">
                  No incoming contributions yet
                </p>
                <p className="text-xs leading-relaxed text-[#8A6A5C]">
                  Once individual donors or community groups pledge toward your
                  requirements, their commitments will appear here for review.
                </p>
              </div>
            </div>
          ) : (
            <ul className="mt-5 space-y-4">
              {recentContributions.map((donation) => (
                <li
                  key={donation.id}
                  className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 transition-colors hover:border-[#B85F38]/45"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6A5C]">
                      {donation.contributionType ?? 'Donor Contribution'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isPreviewMode && (
                        <span className="rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#B85F38]">
                          DEMO
                        </span>
                      )}
                      <span className="rounded-full border border-[#B85F38]/35 bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                        {donation.status}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-2.5 text-sm font-bold text-[#2B1A12]">
                    {donation.donorName}
                  </h3>
                  <p className="mt-1 text-xs text-[#8A6A5C]">
                    For: <strong className="text-[#3A2016]">{donation.needTitle}</strong>
                  </p>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EBD4C6]/80 pt-3 text-xs">
                    <span className="font-semibold text-[#2B1A12]">
                      {donation.quantity} {donation.unit}
                    </span>
                    {isPreviewMode ? (
                      <button
                        type="button"
                        onClick={() => onPreviewNavigateSection?.('donations')}
                        className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                      >
                        Review
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <Link
                        to={`/institution/donations/${donation.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                      >
                        Review
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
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
