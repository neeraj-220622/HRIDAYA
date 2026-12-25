import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Gift,
  HeartHandshake,
  Loader2,
  Package,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { useAutoSync } from '../../hooks/useAutoSync';
import {
  ContributionKindBadge,
  ContributionSourceBadge,
  ContributionStatusBadge,
} from './i-ContributionStatusBadge';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { ShareImpactModal } from './i-ShareImpactModal';
import {
  fetchInstitutionContributions,
} from './i-contribution.service';
import {
  formatContributionDate,
  type ContributionCounts,
  type ContributionFilterGroup,
  type DonationKind,
  type InstitutionContribution,
} from './i-contribution.types';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';

const FILTER_TABS: ReadonlyArray<{
  id: ContributionFilterGroup;
  label: string;
  countKey: keyof ContributionCounts;
}> = [
  { id: 'ALL', label: 'All', countKey: 'all' },
  { id: 'PENDING_REVIEW', label: 'Pending Review', countKey: 'pendingReview' },
  { id: 'ACCEPTED', label: 'Accepted', countKey: 'accepted' },
  { id: 'REJECTED', label: 'Rejected', countKey: 'rejected' },
  { id: 'IN_FULFILMENT', label: 'In Fulfilment', countKey: 'inFulfilment' },
  { id: 'COMPLETED', label: 'Completed', countKey: 'completed' },
];

function ContributionsListContent() {
  const { logout } = useAuth();
  const [activeFilter, setActiveFilter] = useState<ContributionFilterGroup>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | DonationKind>('ALL');
  const [contributions, setContributions] = useState<InstitutionContribution[]>([]);
  const [counts, setCounts] = useState<ContributionCounts>({
    all: 0,
    pendingReview: 0,
    accepted: 0,
    rejected: 0,
    inFulfilment: 0,
    completed: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharingContribution, setSharingContribution] = useState<InstitutionContribution | null>(null);

  const loadContributions = useCallback(
    async (
      filterGroup: ContributionFilterGroup,
      donationKind: 'ALL' | DonationKind,
      silent = false
    ) => {
      if (!silent) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const result = await fetchInstitutionContributions({
          statusGroup: filterGroup,
          donationKind: donationKind === 'ALL' ? undefined : donationKind,
        });
        setContributions(result.contributions);
        setCounts(result.counts);
      } catch (err) {
        const parsed = parseInstitutionServiceError(
          err,
          'Unable to load incoming contributions.'
        );
        if (parsed.status === 401) {
          logout();
          return;
        }
        setError(parsed.message);
      } finally {
        setIsLoading(false);
      }
    },
    [logout]
  );

  useEffect(() => {
    void loadContributions(activeFilter, kindFilter);
  }, [activeFilter, kindFilter, loadContributions]);

  useAutoSync(() => loadContributions(activeFilter, kindFilter, true));

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
              CONTRIBUTION REVIEW &amp; COORDINATION
            </p>
            <h1 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Incoming Contributions
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
              Every contribution brings your institution one step closer to meeting its
              needs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              icon={RefreshCw}
              iconPosition="left"
              disabled={isLoading}
              onClick={() => void loadContributions(activeFilter, kindFilter)}
              className="min-h-[42px] px-4 py-2 text-xs"
            >
              Refresh
            </Button>
            <Link
              to={INSTITUTION_ROUTES.OFFERS}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#E9B68F]"
            >
              Restaurant Food Offers
              <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
            </Link>
            <Link
              to={INSTITUTION_ROUTES.REQUESTS}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
            >
              My Requests
              <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter incoming contributions by lifecycle stage"
          className="mt-6 flex flex-wrap gap-2 border-t border-[#EBD4C6] pt-4"
        >
          {FILTER_TABS.map((tab) => {
            const selected = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveFilter(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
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
                  {counts[tab.countKey]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Contribution Kind Filter */}
        <div
          role="group"
          aria-label="Filter incoming contributions by workflow type"
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
            Type:
          </span>
          {(
            [
              { id: 'ALL', label: 'All Types' },
              { id: 'NEED_FULFILMENT', label: 'Need Fulfilments' },
              { id: 'DIRECT_OFFER', label: 'Direct Offers' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setKindFilter(opt.id)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                kindFilter === opt.id
                  ? 'border-[#B85F38] bg-[#E9B68F]/45 text-[#3A2016]'
                  : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Card>

      {isLoading ? (
        <Card className="flex items-center justify-center py-12">
          <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
            <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
            <span>Loading incoming contributions...</span>
          </div>
        </Card>
      ) : error ? (
        <Card className="space-y-4 p-6">
          <div role="alert" className="flex items-start gap-3 text-sm text-[#8E2A1E]">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            icon={RefreshCw}
            iconPosition="left"
            onClick={() => void loadContributions(activeFilter, kindFilter)}
          >
            Retry
          </Button>
        </Card>
      ) : contributions.length === 0 ? (
        <Card className="p-6 sm:p-8">
          <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
            <HeartHandshake className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
            <div className="space-y-1.5">
              <h2 className="font-display text-xl text-[#2B1A12]">
                {activeFilter === 'ALL'
                  ? 'No incoming contributions recorded yet'
                  : 'No contributions match this filter'}
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
                {activeFilter === 'ALL'
                  ? 'When individual donors, apartment communities, or partner restaurants commit items toward your published requirements, their pledges will appear here for review.'
                  : 'Contributions matching this lifecycle stage will appear automatically once submitted or reviewed.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {activeFilter !== 'ALL' && counts.all > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveFilter('ALL')}
                  className="inline-flex cursor-pointer items-center rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                >
                  View All Contributions ({counts.all})
                </button>
              )}
              <Link
                to={INSTITUTION_ROUTES.REQUESTS}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
              >
                Review My Active Needs
                <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <div
          className={`grid gap-4 ${
            contributions.length === 1 ? 'grid-cols-1' : 'lg:grid-cols-2'
          }`}
        >
          {contributions.map((item) => (
            <Card
              key={item.id}
              className="hridaya-card-interactive flex h-full w-full flex-col justify-between p-5 sm:p-6"
            >
              <div className="min-w-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ContributionKindBadge kind={item.donationKind} />
                    <ContributionSourceBadge sourceType={item.sourceType} />
                  </div>
                  <ContributionStatusBadge
                    status={item.status}
                    pickupCoordination={item.pickupCoordination}
                  />
                </div>

                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug text-[#2B1A12] break-words">
                    {item.donorName}
                  </h2>
                  {item.communityName && (
                    <p className="mt-0.5 text-xs font-medium text-[#8A6A5C] break-words">
                      Community Group: {item.communityName}
                    </p>
                  )}
                </div>

                <div className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[#8A6A5C]">
                      <Package className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                      {item.donationKind === 'DIRECT_OFFER' ? 'Offered Item' : 'Requirement'}
                    </span>
                    <span className="min-w-0 text-right font-semibold text-[#2B1A12] break-words">
                      {item.donationKind === 'DIRECT_OFFER' ? item.itemName : item.needTitle}
                    </span>
                  </div>
                  {item.donationKind === 'DIRECT_OFFER' && item.category && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2">
                      <span className="text-[#8A6A5C]">Category</span>
                      <span className="font-semibold text-[#3A2016]">{item.category}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2">
                    <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                      <Gift className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                      Quantity
                    </span>
                    <span className="font-bold text-[#3A2016]">
                      {item.quantity} {item.unit}
                    </span>
                  </div>
                  {item.donationKind === 'DIRECT_OFFER' && item.description && (
                    <p className="line-clamp-2 border-t border-[#EBD4C6]/70 pt-2 text-[#6E5043] break-words">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6] pt-3.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Submitted {formatContributionDate(item.createdAt)}
                </span>

                <div className="flex flex-wrap items-center gap-3">
                  {item.receiptConfirmedAt && ['RECEIPT_CONFIRMED', 'RECEIVED'].includes(String(item.status)) && (item.receivedQuantity ?? 0) > 0 && (
                    <button type="button" onClick={() => setSharingContribution(item)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-3 py-2 font-semibold text-[#3A2016] hover:bg-[#E9B68F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]">
                      <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />Share Impact
                    </button>
                  )}
                  <Link
                    to={`/institution/donations/${item.id}`}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                  >
                    View Details
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {sharingContribution && (
        <ShareImpactModal
          contribution={sharingContribution}
          onClose={() => setSharingContribution(null)}
          onSent={() => loadContributions(activeFilter, kindFilter, true)}
        />
      )}
    </div>
  );
}

export function InstitutionDonationsPage() {
  return (
    <InstitutionDashboardLayout>
      {() => <ContributionsListContent />}
    </InstitutionDashboardLayout>
  );
}
