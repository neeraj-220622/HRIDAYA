import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ClipboardList,
  Loader2,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { useAuth } from '../../context/AuthContext';
import { useAutoSync } from '../../hooks/useAutoSync';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import {
  NeedCategoryPill,
  NeedProgressBar,
  NeedStatusBadge,
  NeedUrgencyBadge,
} from './i-NeedStatusBadge';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import { fetchInstitutionNeedById, fetchInstitutionNeeds } from './i-need.service';
import {
  formatNeedDate,
  type InstitutionNeed,
  type NeedListCounts,
  type NeedTabFilter,
} from './i-need.types';

const FILTER_TABS: ReadonlyArray<{
  id: NeedTabFilter;
  label: string;
  countKey: keyof NeedListCounts;
}> = [
  { id: 'OPEN_GROUP', label: 'Active', countKey: 'active' },
  { id: 'FULFILLED', label: 'Fulfilled', countKey: 'fulfilled' },
  { id: 'EXPIRED', label: 'Expired', countKey: 'expired' },
  { id: 'CLOSED', label: 'Closed', countKey: 'closed' },
  { id: 'ALL', label: 'All Requests', countKey: 'all' },
];

function NeedsListContent() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<NeedTabFilter>('OPEN_GROUP');
  const [needs, setNeeds] = useState<InstitutionNeed[]>([]);
  const [counts, setCounts] = useState<NeedListCounts>({
    all: 0,
    active: 0,
    fulfilled: 0,
    closed: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNeeds = useCallback(
    async (tab: NeedTabFilter, silent = false) => {
      if (!silent) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const result = await fetchInstitutionNeeds({ status: tab });
        setNeeds(result.needs);
        setCounts(result.counts);
      } catch (err) {
        const parsed = parseInstitutionServiceError(
          err,
          'Unable to load institutional requirements.'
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
    void loadNeeds(activeTab);
  }, [activeTab, loadNeeds]);

  useAutoSync(() => loadNeeds(activeTab, true));

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <Card className="p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#B85F38]">
              Requirements Management
            </p>
            <h1 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              My Institutional Requests
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
              Track active needs, donor fulfilment progress, and closed resource
              requests in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              icon={RefreshCw}
              iconPosition="left"
              disabled={isLoading}
              onClick={() => void loadNeeds(activeTab)}
              className="min-h-[42px] px-4 py-2 text-xs"
            >
              Refresh
            </Button>
            <Link
              to={INSTITUTION_ROUTES.REQUEST_NEW}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] shadow-[0_2px_10px_rgba(80,40,20,0.14)] transition-colors hover:bg-[#B85F38]"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create New Request
            </Link>
          </div>
        </div>

        {/* Status Tabs */}
        <div
          role="tablist"
          aria-label="Filter requirements by status"
          className="mt-6 flex flex-wrap gap-2 border-t border-[#EBD4C6] pt-4"
        >
          {FILTER_TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                  selected
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:bg-[#F2D9C9]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    selected
                      ? 'bg-[#FCF4EE]/20 text-[#FCF4EE]'
                      : 'bg-[#FCF4EE] text-[#8A6A5C]'
                  }`}
                >
                  {counts[tab.countKey] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Content */}
      {isLoading ? (
        <Card className="flex items-center justify-center py-12">
          <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
            <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
            <span>Loading institutional requirements...</span>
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
            onClick={() => void loadNeeds(activeTab)}
          >
            Retry
          </Button>
        </Card>
      ) : needs.length === 0 ? (
        <Card className="p-6 sm:p-8">
          <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/55 p-6">
            <ClipboardList className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-display text-xl text-[#2B1A12]">
                {activeTab === 'OPEN_GROUP'
                  ? 'No active requirements right now'
                  : activeTab === 'FULFILLED'
                    ? 'No fulfilled requirements yet'
                    : activeTab === 'EXPIRED'
                      ? 'No expired requirements'
                      : activeTab === 'CLOSED'
                        ? 'No closed requirements'
                        : 'No requirements published yet'}
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
                {activeTab === 'OPEN_GROUP' || activeTab === 'ALL'
                  ? 'Create a resource request for groceries, food, clothing, medicines, or daily essentials so verified donors can contribute.'
                  : 'Requirements matching this filter will appear here automatically as statuses update.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                to={INSTITUTION_ROUTES.REQUEST_NEW}
                className="inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Create Requirement
              </Link>
              {activeTab !== 'ALL' && counts.all > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('ALL')}
                  className="inline-flex cursor-pointer items-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                >
                  View All ({counts.all})
                </button>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {needs.map((need) => (
            <Card key={need.id} className="flex flex-col justify-between p-5 sm:p-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <NeedCategoryPill category={need.category} />
                    <NeedUrgencyBadge urgency={need.urgency} />
                  </div>
                  <div className="flex items-center gap-2">
                    <CardRefreshButton
                      compact
                      onRefresh={async () => {
                        const detail = await fetchInstitutionNeedById(need.id);
                        setNeeds((prev) =>
                          prev.map((item) =>
                            item.id === need.id ? detail.need : item
                          )
                        );
                      }}
                      title="Refresh request progress"
                    />
                    <NeedStatusBadge status={need.status} />
                  </div>
                </div>

                <div>
                  <Link
                    to={`/institution/requests/${need.id}`}
                    className="font-display text-xl text-[#2B1A12] transition-colors hover:text-[#B85F38]"
                  >
                    {need.title}
                  </Link>
                  <p className="mt-1 text-xs font-semibold text-[#8A6A5C]">
                    {need.items && need.items.length > 1
                      ? `${need.items.length} requested items: ${need.items
                          .map((it) => it.itemName)
                          .join(', ')}`
                      : `Item: ${need.itemName}`}
                  </p>
                </div>

                <NeedProgressBar need={need} />

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3 text-center text-xs">
                  <div>
                    <p className="text-[11px] font-medium text-[#8A6A5C]">Required</p>
                    <p className="mt-0.5 font-bold text-[#2B1A12]">
                      {need.quantityRequired} {need.unit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#8A6A5C]">Fulfilled</p>
                    <p className="mt-0.5 font-bold text-[#3A7D56]">
                      {need.fulfilledQuantity} {need.unit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#8A6A5C]">Remaining</p>
                    <p className="mt-0.5 font-bold text-[#B85F38]">
                      {need.remainingQuantity} {need.unit}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6] pt-3.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Required by {formatNeedDate(need.requiredByDate)}
                </span>

                <Link
                  to={`/institution/requests/${need.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                >
                  Inspect &amp; Manage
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

export function InstitutionNeedsPage() {
  return (
    <InstitutionDashboardLayout>
      {() => <NeedsListContent />}
    </InstitutionDashboardLayout>
  );
}
