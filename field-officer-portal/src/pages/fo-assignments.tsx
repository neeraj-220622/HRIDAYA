import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  MapPin,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { AssignmentStatusBadge } from '../components/fo-status-badge';
import { parseApiError } from '../services/api';
import { fetchAssignments } from '../services/fieldOfficer.service';
import type { AssignmentSummary } from '../types/fieldOfficer';

type FilterOption = 'ALL' | 'PENDING' | 'SCHEDULED' | 'IN_PROGRESS';

function formatScheduledDateTime(
  scheduledDate?: string | null,
  scheduledTimeSlot?: string | null
): string {
  if (!scheduledDate) {
    return 'Not scheduled';
  }
  const parsed = new Date(scheduledDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'Not scheduled';
  }
  const formattedDate = parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const slot = scheduledTimeSlot?.trim();
  return slot ? `${formattedDate} • ${slot}` : formattedDate;
}

export function OfficerAssignmentsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterOption>('ALL');
  const [assignments, setAssignments] = useState<AssignmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAssignments({
        search: search.trim() || undefined,
        status: statusFilter,
      });
      setAssignments(
        res.filter((a) => a.status !== 'COMPLETED' && a.status !== 'CANCELLED')
      );
    } catch (err) {
      setError(parseApiError(err, 'Unable to load assigned institutions.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter]);

  return (
    <OfficerShell
      activeSection="assignments"
      title="Assigned Institutions"
      subtitle="Inspections assigned to your Field Officer account."
      backTo="/"
    >
      <div className="space-y-5">
        <section className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 shadow-[0_4px_18px_rgba(58,32,22,0.05)] sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void load();
                }}
                placeholder="Search by institution name or address..."
                className="h-11 w-full rounded-full border border-[#EBD4C6] bg-[#FCF4EE] pl-10 pr-4 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus:border-[#B85F38] focus:outline-none sm:text-sm"
              />
            </div>

            <button
              type="button"
              onClick={() => void load()}
              className="rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              Search
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'PENDING', label: 'Pending' },
                { id: 'SCHEDULED', label: 'Scheduled' },
                { id: 'IN_PROGRESS', label: 'In Progress' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {loading ? (
          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
            Loading assignments...
          </div>
        ) : error ? (
          <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
            <AlertTriangle className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
            {error}
          </div>
        ) : assignments.length === 0 ? (
          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center">
            <Building2 className="mx-auto h-8 w-8 text-[#B85F38]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-xl text-[#2B1A12]">
              No matching assignments
            </h2>
            <p className="mt-1 text-xs text-[#8A6A5C]">
              No inspection assignments match the selected filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {assignments.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)]"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#B85F38]">
                        {item.institutionType.replace(/_/g, ' ')} • Visit #{item.visitNumber}
                      </span>
                      <h2 className="mt-0.5 font-display text-xl text-[#2B1A12]">
                        {item.institutionName}
                      </h2>
                    </div>
                    <AssignmentStatusBadge status={item.status} />
                  </div>

                  <p className="mt-2 flex items-start gap-1.5 text-xs text-[#8A6A5C]">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <span>{item.addressText}</span>
                  </p>

                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#3A2016]">
                    <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    <span>
                      {formatScheduledDateTime(item.scheduledDate, item.scheduledTimeSlot)}
                    </span>
                  </p>

                  {item.rescheduleRequest && (
                    <div
                      className={`mt-2.5 rounded-xl border px-3 py-2 text-[11px] ${
                        item.rescheduleRequest.status === 'RESOLVED'
                          ? 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#5F4336]'
                          : 'border-[#C26A3F]/45 bg-[#F2D9C9]/65 text-[#3A2016]'
                      }`}
                    >
                      <p className="font-bold">
                        {item.rescheduleRequest.status === 'RESOLVED'
                          ? 'Reschedule Resolved'
                          : 'Reschedule Requested'}{' '}
                        (
                        {item.rescheduleRequest.requestedByRole ===
                        'INSTITUTION_REPRESENTATIVE'
                          ? 'Institution'
                          : 'Field Officer'}
                        )
                      </p>
                      <p className="mt-0.5">
                        Requested:{' '}
                        {item.rescheduleRequest.requestedDate
                          ? new Date(
                              item.rescheduleRequest.requestedDate
                            ).toLocaleDateString('en-IN')
                          : 'Unspecified'}
                        {item.rescheduleRequest.requestedTime
                          ? ` · ${item.rescheduleRequest.requestedTime}`
                          : ''}{' '}
                        — {item.rescheduleRequest.reason}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EBD4C6] pt-3">
                  <Link
                    to={`/assignments/${item.id}`}
                    className="flex-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-center text-xs font-semibold text-[#3A2016] hover:bg-[#E9B68F]/50"
                  >
                    Institution Details
                  </Link>
                  {item.activeVisitId && item.status === 'IN_PROGRESS' ? (
                    <Link
                      to={`/visits/${item.activeVisitId}/checklist`}
                      className="flex-1 rounded-full bg-[#B85F38] px-4 py-2 text-center text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016]"
                    >
                      Resume Inspection
                    </Link>
                  ) : (
                    <Link
                      to={`/assignments/${item.id}/visit`}
                      className="flex-1 rounded-full bg-[#3A2016] px-4 py-2 text-center text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                    >
                      Visit Details
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </OfficerShell>
  );
}
