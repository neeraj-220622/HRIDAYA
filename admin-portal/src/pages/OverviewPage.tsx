import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  HandHeart,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  DonutBreakdownChart,
  TrendAreaChart,
} from '../components/common/AnalyticsCharts';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { StatCard } from '../components/common/StatCard';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  fetchAdminOverview,
  fetchAdminReports,
} from '../services/admin.service';
import type {
  AdminOverviewData,
  AdminReportsData,
  EndpointAvailability,
} from '../types/admin';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good Morning';
  if (hr < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function OverviewPage() {
  const { user } = useAdminAuth();
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [reports, setReports] = useState<AdminReportsData | null>(null);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [sourceNote, setSourceNote] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [ovRes, repRes] = await Promise.all([
      fetchAdminOverview(),
      fetchAdminReports(),
    ]);
    setOverview(ovRes.data ?? null);
    setReports(repRes.data ?? null);
    setStatus(ovRes.status);
    setMessage(ovRes.message);
    setSourceNote(ovRes.sourceNote);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const firstName = user?.name?.split(' ')[0] || 'Admin';
  const pendingTotal =
    overview &&
    overview.pendingInstitutionVerifications !== null &&
    overview.pendingRestaurantVerifications !== null
      ? overview.pendingInstitutionVerifications +
        overview.pendingRestaurantVerifications
      : null;

  const donutSlices = reports
    ? [
        {
          label: 'Approved Institutions',
          count: reports.institutionStats.approved,
          color: '#3A2016',
        },
        {
          label: 'Pending Institutions',
          count: reports.institutionStats.pending,
          color: '#B85F38',
        },
        {
          label: 'Approved Restaurants',
          count: reports.restaurantStats.approved,
          color: '#E9B68F',
        },
        {
          label: 'Rejected / Flagged',
          count:
            reports.institutionStats.rejected + reports.restaurantStats.rejected,
          color: '#A8382A',
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/overview"
        message={message}
        sourceNote={sourceNote}
        onRetry={() => void load()}
      />

      {/* Streamlined Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-xs text-[#8A6A5C]">
            Verification queue, platform operations, and impact analytics
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/institutions"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
          >
            <span>Review Institutions</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            to="/restaurants"
            className="inline-flex items-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38]"
          >
            Verify Restaurants
          </Link>
        </div>
      </div>

      {loading ? (
        <div
          role="status"
          className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]"
        >
          Loading overview...
        </div>
      ) : (
        <>
          {/* 4 Essential KPIs Only */}
          <section
            aria-label="Key platform metrics"
            className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
          >
            <StatCard
              label="Verified Institutions"
              value={overview?.verifiedInstitutions ?? null}
              hint={
                overview?.publishedNeeds !== null &&
                overview?.publishedNeeds !== undefined
                  ? `${overview.publishedNeeds} open needs live`
                  : undefined
              }
              icon={Building2}
              tone="accent"
            />
            <StatCard
              label="Pending Reviews"
              value={pendingTotal}
              hint={
                overview?.pendingInspections !== null &&
                overview?.pendingInspections !== undefined
                  ? `${overview.pendingInspections} officer visits pending`
                  : 'Institutions & restaurants'
              }
              icon={ShieldAlert}
            />
            <StatCard
              label="Active Field Officers"
              value={overview?.activeFieldOfficers ?? null}
              hint={
                overview?.registeredUsers !== null &&
                overview?.registeredUsers !== undefined
                  ? `${overview.registeredUsers} total users`
                  : undefined
              }
              icon={UserCheck}
            />
            <StatCard
              label="Total Donations"
              value={overview?.totalDonations ?? null}
              hint={
                overview?.activeFoodOffers !== null &&
                overview?.activeFoodOffers !== undefined
                  ? `${overview.activeFoodOffers} active food offers`
                  : undefined
              }
              icon={HandHeart}
            />
          </section>

          {/* Analytical Graphs Row */}
          <section
            aria-label="Analytical overview charts"
            className="grid grid-cols-1 gap-5 lg:grid-cols-12"
          >
            <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg text-[#2B1A12]">
                    Donation Activity Trend
                  </h2>
                  <p className="text-[11px] text-[#8A6A5C]">
                    Weekly fulfilled &amp; active contributions
                  </p>
                </div>
                <Link
                  to="/reports"
                  className="text-xs font-semibold text-[#B85F38] hover:underline"
                >
                  Full Analytics →
                </Link>
              </div>
              {reports && reports.donationTrend.length > 0 ? (
                <TrendAreaChart data={reports.donationTrend} />
              ) : (
                <EmptyState
                  icon={HandHeart}
                  title="Trend data awaiting backend"
                  description="Weekly donation trend graph renders automatically once GET /api/admin/reports returns recorded data."
                />
              )}
            </div>

            <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-5 lg:col-span-5">
              <div className="mb-4">
                <h2 className="font-display text-lg text-[#2B1A12]">
                  Verification Breakdown
                </h2>
                <p className="text-[11px] text-[#8A6A5C]">
                  Institutions &amp; restaurants pipeline share
                </p>
              </div>
              {reports ? (
                <DonutBreakdownChart slices={donutSlices} centerLabel="Entities" />
              ) : (
                <EmptyState
                  icon={Building2}
                  title="Breakdown awaiting backend"
                  description="Verification distribution renders once GET /api/admin/reports is implemented."
                />
              )}
            </div>
          </section>

          {/* Clean Single-Surface Recent Activity */}
          <section className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
            <div className="flex items-center justify-between border-b border-[#EBD4C6] px-5 py-3.5">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Recent Activity
              </h2>
              <span className="text-[11px] font-medium text-[#8A6A5C]">
                Latest verification &amp; operational events
              </span>
            </div>

            {!overview?.recentActivities || overview.recentActivities.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#8A6A5C]">
                No administrative activity recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#EBD4C6]">
                {overview.recentActivities.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col justify-between gap-1 px-5 py-3.5 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <span className="font-bold text-[#2B1A12]">
                        {item.title}
                      </span>
                      <span className="mx-2 text-[#EBD4C6]">·</span>
                      <span className="text-[#8A6A5C]">{item.detail}</span>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-[#B85F38]">
                      {item.timestamp}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
