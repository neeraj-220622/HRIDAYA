import { useCallback, useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  DonutBreakdownChart,
  TrendAreaChart,
} from '../components/common/AnalyticsCharts';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { fetchAdminReports } from '../services/admin.service';
import type { AdminReportsData, EndpointAvailability } from '../types/admin';

export function ReportsPage() {
  const [reports, setReports] = useState<AdminReportsData | null>(null);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminReports();
    setReports(res.data ?? null);
    setStatus(res.status);
    setMessage(res.message);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/reports"
        message={message}
        onRetry={() => void load()}
      />

      <div>
        <h1 className="font-display text-2xl text-[#2B1A12]">
          Reports &amp; Analytics
        </h1>
        <p className="text-xs text-[#8A6A5C]">
          Verification throughput, donation trends, and Field Officer completion metrics
        </p>
      </div>

      {loading ? (
        <div
          role="status"
          className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]"
        >
          Loading analytics...
        </div>
      ) : !reports ? (
        <EmptyState
          icon={BarChart3}
          title="Analytics awaiting backend API"
          description="Verification breakdowns, donation trend graphs, and Field Officer performance reports render once GET /api/admin/reports is implemented."
        />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-5 lg:col-span-7">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Donation Activity Trend
              </h2>
              <p className="mb-3 text-[11px] text-[#8A6A5C]">
                Recorded contributions across recent periods
              </p>
              <TrendAreaChart data={reports.donationTrend} height={190} />
            </div>

            <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-5 lg:col-span-5">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Verification Distribution
              </h2>
              <p className="mb-4 text-[11px] text-[#8A6A5C]">
                Institutions ({reports.institutionStats.total}) &amp; Restaurants (
                {reports.restaurantStats.total})
              </p>
              <DonutBreakdownChart
                centerLabel="Total"
                slices={[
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
                    label: 'Rejected (All)',
                    count:
                      reports.institutionStats.rejected +
                      reports.restaurantStats.rejected,
                    color: '#A8382A',
                  },
                ]}
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
            <div className="border-b border-[#EBD4C6] px-5 py-3.5">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Field Officer Performance
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF] text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                  <tr>
                    <th className="px-5 py-3">Officer</th>
                    <th className="px-5 py-3">Assigned</th>
                    <th className="px-5 py-3">Completed</th>
                    <th className="px-5 py-3">Reinspections</th>
                    <th className="px-5 py-3">Completion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBD4C6]">
                  {reports.officerPerformance.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-6 text-center text-xs text-[#8A6A5C]"
                      >
                        No Field Officers provisioned yet.
                      </td>
                    </tr>
                  ) : (
                    reports.officerPerformance.map((row) => {
                      const rate =
                        row.assignedCount > 0
                          ? Math.round((row.completedCount / row.assignedCount) * 100)
                          : 0;
                      return (
                        <tr key={row.officerId}>
                          <td className="px-5 py-3.5 font-bold text-[#2B1A12]">
                            {row.officerName}
                          </td>
                          <td className="px-5 py-3.5">{row.assignedCount}</td>
                          <td className="px-5 py-3.5">{row.completedCount}</td>
                          <td className="px-5 py-3.5">{row.reinspectionCount}</td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="h-2 w-24 overflow-hidden rounded-full bg-[#F2D9C9]">
                                <div
                                  className="h-full rounded-full bg-[#B85F38]"
                                  style={{ width: `${rate}%` }}
                                />
                              </div>
                              <span className="font-semibold text-[#3A2016]">
                                {rate}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
