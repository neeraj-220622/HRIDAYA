import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  HandHeart,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  fetchAdminComplaints,
  fetchAdminDonations,
  fetchAdminFoodOffers,
  fetchAdminNeeds,
} from '../services/admin.service';
import type {
  AdminApiResult,
  AdminComplaintRow,
  AdminDonationRow,
  AdminFoodOfferRow,
  AdminNeedRow,
} from '../types/admin';

type OpsTab = 'donations' | 'needs' | 'offers' | 'disputes';

interface DonationsPageProps {
  defaultTab?: 'donations' | 'needs';
}

const INITIAL_TAB_STATUS = 'ALL';
type DonationLifecycleFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

function classifyDonationLifecycle(status: string): Exclude<DonationLifecycleFilter, 'ALL'> {
  const normalized = status.toUpperCase();
  if (['RECEIPT_CONFIRMED', 'RECEIVED', 'COMPLETED'].includes(normalized)) return 'COMPLETED';
  if (['CANCELLED', 'REJECTED'].includes(normalized)) return 'CANCELLED';
  if (['CONTRIBUTION_SUBMITTED', 'SUBMITTED', 'PENDING', 'OFFER_SUBMITTED'].includes(normalized)) return 'PENDING';
  return 'IN_PROGRESS';
}

export function DonationsPage({ defaultTab = 'donations' }: DonationsPageProps) {
  const [tab, setTab] = useState<OpsTab>(defaultTab);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(INITIAL_TAB_STATUS);
  const [donationLifecycleFilter, setDonationLifecycleFilter] = useState<DonationLifecycleFilter>('ALL');

  const [donationsState, setDonationsState] = useState<
    AdminApiResult<AdminDonationRow[]>
  >({
    status: 'ERROR',
    endpoint: '/api/admin/donations',
    message: 'Loading donations...',
  });
  const [needsState, setNeedsState] = useState<AdminApiResult<AdminNeedRow[]>>({
    status: 'ERROR',
    endpoint: '/api/admin/needs',
    message: 'Loading needs...',
  });
  const [offersState, setOffersState] = useState<
    AdminApiResult<AdminFoodOfferRow[]>
  >({
    status: 'ERROR',
    endpoint: '/api/admin/food-offers',
    message: 'Loading food offers...',
  });
  const [complaintsState, setComplaintsState] = useState<
    AdminApiResult<AdminComplaintRow[]>
  >({
    status: 'ERROR',
    endpoint: '/api/admin/complaints',
    message: 'Loading disputes...',
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    setStatusFilter(INITIAL_TAB_STATUS);
  }, [tab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [d, n, o, c] = await Promise.all([
      fetchAdminDonations(),
      fetchAdminNeeds(),
      fetchAdminFoodOffers(),
      fetchAdminComplaints(),
    ]);
    setDonationsState(d);
    setNeedsState(n);
    setOffersState(o);
    setComplaintsState(c);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const donations = useMemo(() => donationsState.data ?? [], [donationsState.data]);
  const needs = useMemo(() => needsState.data ?? [], [needsState.data]);
  const offers = useMemo(() => offersState.data ?? [], [offersState.data]);
  const complaints = useMemo(
    () => complaintsState.data ?? [],
    [complaintsState.data]
  );

  const activeBannerState =
    tab === 'donations'
      ? donationsState
      : tab === 'needs'
      ? needsState
      : tab === 'offers'
      ? offersState
      : complaintsState;

  const availableStatuses = useMemo(() => {
    const source =
      tab === 'donations'
        ? donations.map((r) => r.status)
        : tab === 'needs'
        ? needs.map((r) => r.status)
        : tab === 'offers'
        ? offers.map((r) => r.status)
        : complaints.map((r) => r.status);
    return Array.from(new Set(source));
  }, [tab, donations, needs, offers, complaints]);

  const query = search.trim().toLowerCase();

  const filteredDonations = useMemo(() => {
    return donations.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (donationLifecycleFilter !== 'ALL' && classifyDonationLifecycle(row.status) !== donationLifecycleFilter) return false;
      if (!query) return true;
      return (
        row.donorName.toLowerCase().includes(query) ||
        row.needTitle.toLowerCase().includes(query) ||
        row.institutionName.toLowerCase().includes(query) ||
        row.category.toLowerCase().includes(query) ||
        (row.communityName?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [donations, donationLifecycleFilter, query, statusFilter]);

  const filteredNeeds = useMemo(() => {
    return needs.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!query) return true;
      return (
        row.title.toLowerCase().includes(query) ||
        row.institutionName.toLowerCase().includes(query) ||
        row.city.toLowerCase().includes(query) ||
        row.category.toLowerCase().includes(query)
      );
    });
  }, [needs, query, statusFilter]);

  const filteredOffers = useMemo(() => {
    return offers.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!query) return true;
      return (
        row.restaurantName.toLowerCase().includes(query) ||
        row.title.toLowerCase().includes(query) ||
        row.city.toLowerCase().includes(query)
      );
    });
  }, [offers, query, statusFilter]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!query) return true;
      return (
        row.category.toLowerCase().includes(query) ||
        row.raisedByName.toLowerCase().includes(query) ||
        row.targetName.toLowerCase().includes(query) ||
        row.summary.toLowerCase().includes(query)
      );
    });
  }, [complaints, query, statusFilter]);

  const openNeedsCount = needs.filter((n) => n.status === 'OPEN').length;
  const communityDonationsCount = donations.filter(
    (d) => d.contributionType === 'COMMUNITY'
  ).length;
  const activeOffersCount = offers.filter(
    (o) => o.status === 'ACTIVE' || o.status === 'ALLOCATED'
  ).length;
  const openDisputesCount = complaints.filter((c) => c.status !== 'RESOLVED').length;

  return (
    <div className="space-y-5">
      {/* Page Title Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-[#B85F38] uppercase">
            Platform Operations
          </p>
          <h1 className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
            Contributions, Needs & Surplus Flow
          </h1>
          <p className="mt-1 text-xs text-[#8A6A5C]">
            Real-time oversight across donor commitments, institutional requests, surplus food matching, and raised disputes.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          icon={RefreshCw}
          disabled={loading}
          onClick={() => void loadAll()}
          className="self-start sm:self-auto"
        >
          {loading ? 'Refreshing...' : 'Refresh Data'}
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total Donations"
          value={donations.length}
          hint={`${communityDonationsCount} community-driven`}
          icon={HandHeart}
          tone="accent"
        />
        <StatCard
          label="Institutional Needs"
          value={needs.length}
          hint={`${openNeedsCount} currently open`}
          icon={Package}
        />
        <StatCard
          label="Food Offers"
          value={offers.length}
          hint={`${activeOffersCount} active / allocated`}
          icon={UtensilsCrossed}
        />
        <StatCard
          label="Open Disputes"
          value={openDisputesCount}
          hint={`${complaints.length} total logged`}
          icon={AlertTriangle}
        />
      </div>

      <EndpointBanner
        status={activeBannerState.status}
        endpoint={activeBannerState.endpoint}
        message={activeBannerState.message}
        sourceNote={activeBannerState.sourceNote}
        onRetry={() => void loadAll()}
      />

      {/* Unified Tabs + Search & Status Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Operations sections"
          className="flex flex-wrap gap-1.5"
        >
          {(
            [
              {
                key: 'donations',
                label: 'Donations',
                count: donations.length,
                icon: HandHeart,
              },
              {
                key: 'needs',
                label: 'Needs',
                count: needs.length,
                icon: Package,
              },
              {
                key: 'offers',
                label: 'Food Offers',
                count: offers.length,
                icon: UtensilsCrossed,
              },
              {
                key: 'disputes',
                label: 'Disputes',
                count: complaints.length,
                icon: AlertTriangle,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.key)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'bg-[#F6E8DF]/75 text-[#8A6A5C] hover:bg-[#F2D9C9] hover:text-[#3A2016]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    active
                      ? 'bg-[#FCF4EE]/20 text-[#FCF4EE]'
                      : 'bg-[#FCF4EE] text-[#3A2016]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {availableStatuses.length > 0 && (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 text-xs font-semibold text-[#3A2016] focus-visible:border-[#B85F38] focus-visible:outline-none"
            >
              <option value="ALL">All Statuses</option>
              {availableStatuses.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          )}

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8A6A5C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item, partner, or city..."
              className="h-9 w-full rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/50 pr-4 pl-9 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C] focus-visible:border-[#B85F38] focus-visible:outline-none"
            />
          </div>
        </div>
      </div>

      {tab === 'donations' && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter donations by lifecycle stage">
          {([
            ['ALL', 'All stages'],
            ['PENDING', 'Pending'],
            ['IN_PROGRESS', 'Pickup & delivery'],
            ['COMPLETED', 'Completed'],
            ['CANCELLED', 'Cancelled / rejected'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setDonationLifecycleFilter(key)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${donationLifecycleFilter === key ? 'border-[#B85F38] bg-[#B85F38] text-white' : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Main Operations Data View */}
      {loading ? (
        <div
          role="status"
          className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center text-sm text-[#8A6A5C]"
        >
          Loading live operations records...
        </div>
      ) : (
        <>
          {/* DONATIONS TAB */}
          {tab === 'donations' &&
            (filteredDonations.length === 0 ? (
              <EmptyState
                icon={HandHeart}
                title="No matching donation records"
                description={
                  donations.length === 0
                    ? 'Submitted donor pledges and community contributions will appear here once recorded.'
                    : 'Try adjusting your search query or status filter.'
                }
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] md:block">
                  <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                    <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF]/75 text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                      <tr>
                        <th className="px-4 py-3">Donor &amp; Attribution</th>
                        <th className="px-4 py-3">Need &amp; Institution</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Quantity</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBD4C6]">
                      {filteredDonations.map((row) => (
                        <tr
                          key={row.id}
                          className="transition-colors hover:bg-[#F6E8DF]/35"
                        >
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#2B1A12]">
                              {row.donorName}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                              {row.contributionType === 'COMMUNITY'
                                ? `Community: ${row.communityName || 'Verified Group'}`
                                : 'Individual Contribution'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#2B1A12]">
                              {row.needTitle}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                              {row.institutionName}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#5E4133]">
                            {row.category}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#2B1A12]">
                            {row.quantity} {row.unit}
                          </td>
                          <td className="px-4 py-3 text-[#8A6A5C]">
                            {row.createdAt}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <StatusBadge status={row.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {filteredDonations.map((row) => (
                    <article
                      key={row.id}
                      className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#2B1A12]">
                            {row.needTitle}
                          </p>
                          <p className="text-[11px] text-[#8A6A5C]">
                            {row.institutionName}
                          </p>
                        </div>
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2 text-[11px] text-[#5E4133]">
                        <span>
                          By <strong>{row.donorName}</strong>
                          {row.communityName ? ` · ${row.communityName}` : ''}
                        </span>
                        <span className="font-bold text-[#2B1A12]">
                          {row.quantity} {row.unit}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#8A6A5C]">
                        {row.category} · {row.createdAt}
                      </p>
                    </article>
                  ))}
                </div>
              </>
            ))}

          {/* NEEDS TAB */}
          {tab === 'needs' &&
            (filteredNeeds.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No matching institutional needs"
                description={
                  needs.length === 0
                    ? 'Needs published by verified orphanages and old-age homes will appear here.'
                    : 'Try adjusting your search query or status filter.'
                }
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] md:block">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF]/75 text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                      <tr>
                        <th className="px-4 py-3">Need &amp; Category</th>
                        <th className="px-4 py-3">Institution &amp; City</th>
                        <th className="px-4 py-3">Urgency</th>
                        <th className="px-4 py-3">Fulfilment Progress</th>
                        <th className="px-4 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBD4C6]">
                      {filteredNeeds.map((row) => {
                        const fulfilled = Math.max(
                          0,
                          row.requiredQuantity - row.remainingQuantity
                        );
                        const pct =
                          row.requiredQuantity > 0
                            ? Math.min(
                                100,
                                Math.round((fulfilled / row.requiredQuantity) * 100)
                              )
                            : 0;
                        return (
                          <tr
                            key={row.id}
                            className="transition-colors hover:bg-[#F6E8DF]/35"
                          >
                            <td className="px-4 py-3">
                              <p className="font-bold text-[#2B1A12]">
                                {row.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                                {row.category}
                                {row.occasionType ? ` · ${row.occasionType}` : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#2B1A12]">
                                {row.institutionName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                                {row.city || row.area || 'Location recorded'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={row.urgency} />
                            </td>
                            <td className="px-4 py-3">
                              <div className="w-44 space-y-1">
                                <div className="flex justify-between text-[11px]">
                                  <span className="font-semibold text-[#2B1A12]">
                                    {row.remainingQuantity} / {row.requiredQuantity}{' '}
                                    {row.unit} left
                                  </span>
                                  <span className="text-[#8A6A5C]">{pct}%</span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-[#F2D9C9]">
                                  <div
                                    className="h-full rounded-full bg-[#B85F38]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <StatusBadge status={row.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {filteredNeeds.map((row) => (
                    <article
                      key={row.id}
                      className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#2B1A12]">{row.title}</p>
                          <p className="text-[11px] text-[#8A6A5C]">
                            {row.institutionName}
                            {row.city ? ` · ${row.city}` : ''}
                          </p>
                        </div>
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2 text-[11px]">
                        <StatusBadge status={row.urgency} />
                        <span className="font-semibold text-[#2B1A12]">
                          {row.remainingQuantity} / {row.requiredQuantity} {row.unit}{' '}
                          left
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ))}

          {/* FOOD OFFERS TAB */}
          {tab === 'offers' &&
            (filteredOffers.length === 0 ? (
              <EmptyState
                icon={UtensilsCrossed}
                title="No matching surplus food offers"
                description={
                  offers.length === 0
                    ? 'Restaurant surplus food listings will appear here once /api/admin/food-offers is connected.'
                    : 'Try adjusting your search query or status filter.'
                }
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] md:block">
                  <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                    <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF]/75 text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                      <tr>
                        <th className="px-4 py-3">Food Listing</th>
                        <th className="px-4 py-3">Restaurant &amp; City</th>
                        <th className="px-4 py-3 text-right">Servings</th>
                        <th className="px-4 py-3">Pickup Window</th>
                        <th className="px-4 py-3">Safety</th>
                        <th className="px-4 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBD4C6]">
                      {filteredOffers.map((row) => (
                        <tr
                          key={row.id}
                          className="transition-colors hover:bg-[#F6E8DF]/35"
                        >
                          <td className="px-4 py-3 font-bold text-[#2B1A12]">
                            {row.title}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#2B1A12]">
                              {row.restaurantName}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                              {row.city}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#2B1A12]">
                            {row.servings} meals
                          </td>
                          <td className="px-4 py-3 text-[#5E4133]">
                            {row.collectionWindow}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                row.safetyVerified
                                  ? 'bg-[#E9B68F]/50 text-[#3A2016]'
                                  : 'bg-[#A8382A]/12 text-[#A8382A]'
                              }`}
                            >
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              {row.safetyVerified ? 'Verified' : 'Unverified'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <StatusBadge status={row.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {filteredOffers.map((row) => (
                    <article
                      key={row.id}
                      className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#2B1A12]">{row.title}</p>
                          <p className="text-[11px] text-[#8A6A5C]">
                            {row.restaurantName} · {row.city}
                          </p>
                        </div>
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2 text-[11px] text-[#5E4133]">
                        <span>Window: {row.collectionWindow}</span>
                        <span className="font-bold text-[#2B1A12]">
                          {row.servings} meals
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ))}

          {/* DISPUTES TAB */}
          {tab === 'disputes' &&
            (filteredComplaints.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="No complaints or disputes recorded"
                description={
                  complaints.length === 0
                    ? 'Operational escalations and pickup/receipt disputes appear here once reported via /api/admin/complaints.'
                    : 'Try adjusting your search query or status filter.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredComplaints.map((row) => (
                  <article
                    key={row.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#2B1A12]">
                            {row.category}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                            Raised by {row.raisedByName} against {row.targetName}
                          </p>
                        </div>
                        <StatusBadge status={row.status} />
                      </div>
                      <p className="leading-relaxed text-[#5E4133]">
                        {row.summary}
                      </p>
                    </div>
                    <p className="border-t border-[#EBD4C6]/70 pt-2 text-[10px] text-[#8A6A5C]">
                      Logged {row.createdAt}
                    </p>
                  </article>
                ))}
              </div>
            ))}
        </>
      )}
    </div>
  );
}
