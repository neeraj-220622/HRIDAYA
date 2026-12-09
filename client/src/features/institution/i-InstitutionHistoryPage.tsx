import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Gift,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import {
  ContributionSourceBadge,
  ContributionStatusBadge,
} from './i-ContributionStatusBadge';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { NeedStatusBadge } from './i-NeedStatusBadge';
import { fetchInstitutionHistory } from './i-contribution.service';
import {
  formatContributionDate,
  type InstitutionHistoryData,
} from './i-contribution.types';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type { NeedStatus } from './i-need.types';

type HistoryTab = 'timeline' | 'needs' | 'contributions';

function HistoryContent() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<HistoryTab>('timeline');
  const [history, setHistory] = useState<InstitutionHistoryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchInstitutionHistory();
      setHistory(data);
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load institutional history.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
              PERSISTED INSTITUTIONAL AUDIT LOG
            </p>
            <h1 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Fulfilment &amp; Request History
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
              Chronological record of verified milestones, fulfilled needs, and
              finalized donor receipts stored in MongoDB.
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            icon={RefreshCw}
            iconPosition="left"
            disabled={isLoading}
            onClick={() => void loadHistory()}
            className="min-h-[42px] px-4 py-2 text-xs"
          >
            Refresh
          </Button>
        </div>

        <div
          role="tablist"
          aria-label="Institution history views"
          className="mt-6 flex flex-wrap gap-2 border-t border-[#EBD4C6] pt-4"
        >
          {[
            {
              id: 'timeline' as const,
              label: 'Activity Timeline',
              count: history?.timeline.length ?? 0,
            },
            {
              id: 'needs' as const,
              label: 'Fulfilled / Closed Needs',
              count: history?.completedNeeds.length ?? 0,
            },
            {
              id: 'contributions' as const,
              label: 'Finalized Contributions',
              count: history?.finalizedContributions.length ?? 0,
            },
          ].map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:bg-[#F2D9C9]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    selected
                      ? 'bg-[#E9B68F] text-[#3A2016]'
                      : 'bg-[#FCF4EE] text-[#8A6A5C]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {isLoading ? (
        <Card className="flex items-center justify-center py-12">
          <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
            <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
            <span>Loading persisted institution history...</span>
          </div>
        </Card>
      ) : error || !history ? (
        <Card className="space-y-4 p-6">
          <div role="alert" className="flex items-start gap-3 text-sm text-[#8E2A1E]">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error ?? 'Unable to load institution history.'}</span>
          </div>
          <Button
            type="button"
            icon={RefreshCw}
            iconPosition="left"
            onClick={() => void loadHistory()}
          >
            Try Again
          </Button>
        </Card>
      ) : activeTab === 'timeline' ? (
        history.timeline.length === 0 ? (
          <Card className="p-6 sm:p-8">
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
              <Clock className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
              <h2 className="font-display text-xl text-[#2B1A12]">
                No institutional events recorded yet
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
                As your institution publishes requirements, reviews incoming donor
                contributions, and confirms physical receipts, verified events will be
                recorded here chronologically.
              </p>
            </div>
          </Card>
        ) : (
          <Card className="p-5 sm:p-7">
            <ul className="space-y-3">
              {history.timeline.map((event) => {
                const detailLink =
                  event.referenceType === 'NEED'
                    ? `/institution/requests/${event.referenceId}`
                    : event.referenceType === 'CONTRIBUTION'
                      ? `/institution/donations/${event.referenceId}`
                      : INSTITUTION_ROUTES.PROFILE;

                return (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38] shadow-xs">
                        {event.referenceType === 'NEED' ? (
                          <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        ) : event.referenceType === 'CONTRIBUTION' ? (
                          <Gift className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <p className="font-semibold text-[#2B1A12]">{event.title}</p>
                        <p className="mt-0.5 text-[#8A6A5C]">{event.description}</p>
                        <p className="mt-1 text-[11px] font-medium text-[#6E5043]">
                          {formatContributionDate(event.occurredAt, true)}
                        </p>
                      </div>
                    </div>

                    <Link
                      to={detailLink}
                      className="inline-flex items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                    >
                      Inspect
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )
      ) : activeTab === 'needs' ? (
        history.completedNeeds.length === 0 ? (
          <Card className="p-6 sm:p-8">
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
              <ClipboardList className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
              <h2 className="font-display text-xl text-[#2B1A12]">
                No fulfilled or closed needs yet
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
                Requirements only move here after remaining quantity reaches zero or you
                explicitly close an open request.
              </p>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {history.completedNeeds.map((need) => (
              <Card key={need.id} className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#8A6A5C]">
                    {need.category}
                  </span>
                  <NeedStatusBadge status={need.status as NeedStatus} />
                </div>
                <h2 className="font-display text-xl text-[#2B1A12]">{need.title}</h2>
                <p className="text-xs text-[#8A6A5C]">
                  Fulfilled {need.fulfilledQuantity} / {need.quantityRequired}{' '}
                  {need.unit}
                </p>
                <div className="border-t border-[#EBD4C6] pt-3">
                  <Link
                    to={`/institution/requests/${need.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
                  >
                    View Requirement
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : history.finalizedContributions.length === 0 ? (
        <Card className="p-6 sm:p-8">
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
            <Gift className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
            <h2 className="font-display text-xl text-[#2B1A12]">
              No finalized contributions yet
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
              Confirmed physical receipts, rejected pledges, and cancelled contributions
              appear here with audit details.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {history.finalizedContributions.map((item) => (
            <Card key={item.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ContributionSourceBadge sourceType={item.sourceType} />
                <ContributionStatusBadge status={item.status} />
              </div>
              <h2 className="font-display text-xl text-[#2B1A12]">
                {item.donorName}
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                {item.needTitle} ·{' '}
                {item.receivedQuantity !== null
                  ? `${item.receivedQuantity} ${item.unit} confirmed received`
                  : `${item.quantity} ${item.unit} pledged`}
              </p>
              <div className="border-t border-[#EBD4C6] pt-3">
                <Link
                  to={`/institution/donations/${item.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
                >
                  Inspect Record
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function InstitutionHistoryPage() {
  return (
    <InstitutionDashboardLayout>
      {() => <HistoryContent />}
    </InstitutionDashboardLayout>
  );
}
