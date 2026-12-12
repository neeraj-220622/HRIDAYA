import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  MapPin,
  Phone,
  PlayCircle,
  User,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { AssignmentStatusBadge } from '../components/fo-status-badge';
import { useNotifications } from '../hooks/useNotifications';
import { parseApiError } from '../services/api';
import {
  fetchAssignmentDetail,
  requestReschedule,
  startAssignmentVisit,
} from '../services/fieldOfficer.service';
import type { AssignmentDetailResponse } from '../types/fieldOfficer';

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

export function OfficerVisitDetailsPage() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const navigate = useNavigate();
  const { showToast } = useNotifications();

  const [detail, setDetail] = useState<AssignmentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmStartOpen, setConfirmStartOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!assignmentId) return;

    setLoading(true);
    fetchAssignmentDetail(assignmentId)
      .then((res) => setDetail(res))
      .catch((err) => setError(parseApiError(err, 'Unable to load visit details.')))
      .finally(() => setLoading(false));
  }, [assignmentId]);

  const handleConfirmStartVisit = async () => {
    setActionError(null);
    if (!assignmentId) return;

    setStarting(true);
    try {
      const started = await startAssignmentVisit(assignmentId);
      showToast({
        toastType: 'INFO',
        title: 'Inspection Visit Started',
        message: 'You can now complete the checklist and upload evidence.',
      });
      navigate(`/visits/${started.visitId}/checklist`, { replace: true });
    } catch (err) {
      setActionError(parseApiError(err, 'Failed to start inspection visit.'));
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitReschedule = async () => {
    setActionError(null);
    if (!assignmentId || rescheduleReason.trim().length < 5) {
      setActionError('Please enter a reschedule reason (at least 5 characters).');
      return;
    }
    try {
      await requestReschedule(assignmentId, {
        requestedDate: requestedDate || undefined,
        reason: rescheduleReason.trim(),
      });
      const updated = await fetchAssignmentDetail(assignmentId);
      setDetail(updated);
      setRescheduleOpen(false);
      showToast({
        toastType: 'SUCCESS',
        title: 'Reschedule Request Recorded',
        message: 'Your reschedule request has been sent for Admin review.',
      });
    } catch (err) {
      setActionError(parseApiError(err, 'Unable to submit reschedule request.'));
    }
  };

  return (
    <OfficerShell
      activeSection="assignments"
      title="Visit Details & Start"
      subtitle="Review scheduled visit details before starting physical inspection."
      backTo="/assignments"
    >
      {loading ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
          Loading visit details...
        </div>
      ) : error || !detail ? (
        <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
          {error || 'Visit details not found.'}
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
                  {detail.institution.institutionType.replace(/_/g, ' ')} • Visit #
                  {detail.assignment.visitNumber}
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#2B1A12]">
                  {detail.institution.name}
                </h2>
              </div>
              <AssignmentStatusBadge status={detail.assignment.status} />
            </div>

            <dl className="mt-5 space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/70 p-4 text-xs">
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <dt className="text-[#8A6A5C]">Scheduled Date &amp; Time Slot</dt>
                  <dd className="font-bold text-[#2B1A12]">
                    {formatScheduledDateTime(
                      detail.assignment.scheduledDate,
                      detail.assignment.scheduledTimeSlot
                    )}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <dt className="text-[#8A6A5C]">Visit Address</dt>
                  <dd className="font-bold text-[#2B1A12]">
                    {detail.institution.addressText}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <dt className="text-[#8A6A5C]">Contact Person</dt>
                  <dd className="font-bold text-[#2B1A12]">
                    {detail.institution.representativeName || 'Institution Representative'}
                    {detail.institution.representativeDesignation
                      ? ` (${detail.institution.representativeDesignation})`
                      : ''}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <dt className="text-[#8A6A5C]">Contact Phone</dt>
                  <dd className="font-bold text-[#2B1A12]">
                    {detail.institution.contactPhone}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <dt className="text-[#8A6A5C]">Visit Purpose &amp; Instructions</dt>
                  <dd className="font-semibold text-[#2B1A12]">
                    {detail.assignment.visitPurpose.replace(/_/g, ' ')}
                    {detail.assignment.instructions
                      ? ` — ${detail.assignment.instructions}`
                      : ''}
                  </dd>
                </div>
              </div>
            </dl>

            {detail.assignment.rescheduleRequest && (
              <div
                className={`mt-4 rounded-2xl border p-4 text-xs ${
                  detail.assignment.rescheduleRequest.status === 'RESOLVED'
                    ? 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#3A2016]'
                    : 'border-[#C26A3F]/50 bg-[#F2D9C9]/65 text-[#3A2016]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#2B1A12]">
                    {detail.assignment.rescheduleRequest.requestedByRole ===
                    'INSTITUTION_REPRESENTATIVE'
                      ? 'Institution Reschedule Request'
                      : 'Reschedule Request'}
                  </p>
                  <span className="rounded-full border border-[#3A2016]/20 bg-[#FCF4EE] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#3A2016]">
                    {detail.assignment.rescheduleRequest.status === 'RESOLVED'
                      ? 'RESOLVED'
                      : 'PENDING'}
                  </span>
                </div>
                <p className="mt-1.5">
                  <strong>Requested Date &amp; Time:</strong>{' '}
                  {detail.assignment.rescheduleRequest.requestedDate
                    ? new Date(
                        detail.assignment.rescheduleRequest.requestedDate
                      ).toLocaleDateString('en-IN')
                    : 'Not specified'}
                  {detail.assignment.rescheduleRequest.requestedTime
                    ? ` · ${detail.assignment.rescheduleRequest.requestedTime}`
                    : ''}
                </p>
                <p className="mt-1">
                  <strong>Reason:</strong> {detail.assignment.rescheduleRequest.reason}
                </p>
                {detail.assignment.rescheduleRequest.resolvedNote && (
                  <p className="mt-1 text-[#8A6A5C]">
                    {detail.assignment.rescheduleRequest.resolvedNote}
                  </p>
                )}
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-4 py-2.5 text-xs text-[#A8382A]"
              >
                {actionError}
              </div>
            )}

            {/* F6 Start Visit Confirmation */}
            {detail.visitId && detail.visitStatus === 'IN_PROGRESS' ? (
              <button
                type="button"
                onClick={() => navigate(`/visits/${detail.visitId}/checklist`)}
                className="mt-5 w-full rounded-full bg-[#B85F38] py-3 text-sm font-semibold text-[#FCF4EE] hover:bg-[#3A2016]"
              >
                Resume Inspection Checklist
              </button>
            ) : detail.assignment.status === 'COMPLETED' && detail.reportId ? (
              <button
                type="button"
                onClick={() => navigate(`/history/${detail.reportId}`)}
                className="mt-5 w-full rounded-full bg-[#3A2016] py-3 text-sm font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                View Submitted Report
              </button>
            ) : (
              <div className="mt-5 space-y-3">
                {!confirmStartOpen ? (
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setConfirmStartOpen(true)}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#3A2016] px-6 py-3 text-sm font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                    >
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Start Visit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduleOpen((prev) => !prev)}
                      className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-5 py-3 text-xs font-semibold text-[#3A2016] hover:bg-[#F6E8DF]"
                    >
                      Request Reschedule
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border-2 border-[#B85F38] bg-[#F6E8DF] p-4">
                    <p className="font-display text-lg text-[#2B1A12]">
                      Confirm Physical Visit Start
                    </p>
                    <p className="mt-1 text-xs text-[#5F4336]">
                      Confirming will record your server-side arrival timestamp, mark this
                      assignment as <strong>IN PROGRESS</strong>, and load the{' '}
                      <strong>{detail.institution.institutionType.replace(/_/g, ' ')}</strong>{' '}
                      inspection checklist.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={starting}
                        onClick={() => void handleConfirmStartVisit()}
                        className="rounded-full bg-[#B85F38] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016] disabled:opacity-60"
                      >
                        {starting ? 'Starting Visit...' : 'Confirm & Begin Inspection'}
                      </button>
                      <button
                        type="button"
                        disabled={starting}
                        onClick={() => setConfirmStartOpen(false)}
                        className="rounded-full border border-[#D9C0B0] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {rescheduleOpen && (
                  <div className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4 text-xs">
                    <p className="font-bold text-[#2B1A12]">Request Reschedule</p>
                    <input
                      type="date"
                      value={requestedDate}
                      onChange={(e) => setRequestedDate(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={rescheduleReason}
                      onChange={(e) => setRescheduleReason(e.target.value)}
                      placeholder="Reason for reschedule request..."
                      className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSubmitReschedule()}
                      className="rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
                    >
                      Submit Reschedule Request
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </OfficerShell>
  );
}
