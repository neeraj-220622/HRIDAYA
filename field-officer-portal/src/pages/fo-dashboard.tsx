import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Clock,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { AssignmentStatusBadge } from '../components/fo-status-badge';
import { parseApiError } from '../services/api';
import { fetchOfficerDashboard } from '../services/fieldOfficer.service';
import type { DashboardData } from '../types/fieldOfficer';

export function OfficerDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOfficerDashboard();
      setData(res);
    } catch (err) {
      setError(parseApiError(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const pendingTasks = data
    ? data.recentAssignments.filter(
        (a) =>
          a.status === 'PENDING' ||
          a.status === 'SCHEDULED' ||
          a.status === 'IN_PROGRESS' ||
          a.status === 'RESCHEDULE_REQUESTED'
      )
    : [];
  const rescheduleRequests = data?.pendingRescheduleRequests ?? [];

  return (
    <OfficerShell activeSection="dashboard">
      {loading ? (
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
          Loading your inspection workspace...
        </div>
      ) : error ? (
        <div className="rounded-[26px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-8 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-[#A8382A]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-[#A8382A]">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : (
        data && (
          <div className="space-y-6">
            {/* Welcome & Action Hero */}
            <section className="relative overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_24px_rgba(58,32,22,0.06)] sm:p-8">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#E9B68F]/25"
              />
              <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
                    Field Verification · HRIDAYA
                  </p>
                  <h1 className="mt-2 font-display text-3xl text-[#2B1A12] sm:text-4xl">
                    Welcome, {data.officer.name}
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-[#8A6A5C]">
                    Review today&apos;s scheduled physical inspections, verify institution
                    facilities against submitted records, and submit structured reports
                    for Admin review.
                  </p>
                </div>

                <Link
                  to="/assignments"
                  className="inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                >
                  <span>My Assignments</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </section>

            {/* Pending Visit Reschedule Requests */}
            {rescheduleRequests.length > 0 && (
              <section className="rounded-[26px] border border-[#C26A3F]/45 bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                    <h2 className="font-display text-2xl text-[#2B1A12]">
                      Visit Reschedule Requests ({rescheduleRequests.length})
                    </h2>
                  </div>
                  <Link
                    to="/assignments"
                    className="text-xs font-semibold text-[#B85F38] hover:underline"
                  >
                    Open Assignments
                  </Link>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {rescheduleRequests.map((item) => {
                    const req = item.rescheduleRequest;
                    return (
                      <Link
                        key={item.id}
                        to={`/assignments/${item.id}/visit`}
                        className="block rounded-2xl border border-[#C26A3F]/40 bg-[#F2D9C9]/45 p-4 transition-colors hover:border-[#B85F38]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#2B1A12]">
                            {item.institutionName}
                          </p>
                          <AssignmentStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1 text-xs text-[#5F4336]">
                          <strong>Current Visit:</strong>{' '}
                          {item.scheduledDate
                            ? new Date(item.scheduledDate).toLocaleDateString('en-IN')
                            : 'Scheduled'}{' '}
                          {item.scheduledTimeSlot ? `(${item.scheduledTimeSlot})` : ''}
                        </p>
                        {req && (
                          <>
                            <p className="mt-1 text-xs text-[#3A2016]">
                              <strong>Requested:</strong>{' '}
                              {req.requestedDate
                                ? new Date(req.requestedDate).toLocaleDateString('en-IN')
                                : 'Unspecified'}
                              {req.requestedTime ? ` · ${req.requestedTime}` : ''} ·{' '}
                              <span className="font-semibold">
                                {req.requestedByRole === 'INSTITUTION_REPRESENTATIVE'
                                  ? 'By Institution'
                                  : 'By Field Officer'}
                              </span>
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs text-[#8A6A5C]">
                              Reason: {req.reason}
                            </p>
                          </>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Work-Focused Two-Column Layout */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Today's Inspection Schedule */}
              <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                    <h2 className="font-display text-2xl text-[#2B1A12]">
                      Today&apos;s Schedule
                    </h2>
                  </div>
                  <Link
                    to="/assignments"
                    className="text-xs font-semibold text-[#B85F38] hover:underline"
                  >
                    View All
                  </Link>
                </div>

                <div className="mt-4 space-y-3">
                  {data.todaysSchedule.length === 0 ? (
                    <p className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs text-[#8A6A5C]">
                      No inspection visits scheduled for today.
                    </p>
                  ) : (
                    data.todaysSchedule.map((item) => (
                      <Link
                        key={item.id}
                        to={
                          item.activeVisitId && item.status === 'IN_PROGRESS'
                            ? `/visits/${item.activeVisitId}/checklist`
                            : `/assignments/${item.id}/visit`
                        }
                        className="block rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 transition-colors hover:border-[#B85F38]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#2B1A12]">
                            {item.institutionName}
                          </p>
                          <AssignmentStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1 text-xs text-[#8A6A5C]">
                          {item.institutionType.replace(/_/g, ' ')} •{' '}
                          {item.scheduledTimeSlot}
                        </p>
                      </Link>
                    ))
                  )}
                </div>
              </section>

              {/* Pending Inspection Tasks */}
              <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                    <h2 className="font-display text-2xl text-[#2B1A12]">
                      Pending Inspection Tasks
                    </h2>
                  </div>
                  <Link
                    to="/assignments"
                    className="text-xs font-semibold text-[#B85F38] hover:underline"
                  >
                    Open Queue
                  </Link>
                </div>

                <div className="mt-4 space-y-3">
                  {pendingTasks.length === 0 ? (
                    <p className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs text-[#8A6A5C]">
                      All assigned inspections are currently completed.
                    </p>
                  ) : (
                    pendingTasks.map((item) => (
                      <Link
                        key={item.id}
                        to={`/assignments/${item.id}`}
                        className="block rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 transition-colors hover:border-[#B85F38]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#2B1A12]">
                            {item.institutionName}
                          </p>
                          <AssignmentStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#8A6A5C]">
                          <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                          <span>
                            {item.addressText || 'View address'} • Visit #{item.visitNumber}
                          </span>
                        </p>
                      </Link>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Recent Assigned Institutions & Reports */}
            {data.recentReports.length > 0 && (
              <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl text-[#2B1A12]">
                    Recently Submitted Reports
                  </h2>
                  <Link
                    to="/history"
                    className="text-xs font-semibold text-[#B85F38] hover:underline"
                  >
                    Inspection History
                  </Link>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {data.recentReports.map((rep) => (
                    <Link
                      key={rep.id}
                      to={`/history/${rep.id}`}
                      className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-3.5 hover:border-[#B85F38]"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-[#3A2016]">
                        <ClipboardCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                        <span>{rep.reportCode}</span>
                      </div>
                      <p className="mt-1 truncate text-xs font-semibold text-[#2B1A12]">
                        {rep.institutionName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                        {rep.overallOutcome.replace(/_/g, ' ')}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )
      )}
    </OfficerShell>
  );
}
