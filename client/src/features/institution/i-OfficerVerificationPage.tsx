import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { InstitutionShell } from './i-InstitutionShell';
import {
  formatDocumentSize,
  parseInstitutionServiceError,
} from './i-institution.service';
import {
  DOCUMENT_CATEGORY_LABELS,
  type InspectionRecommendation,
  type UploadedDocumentRecord,
} from './i-institution.types';
import {
  listAssignedOfficerApplications,
  schedulePhysicalVisit,
  submitInspectionReport,
} from './i-verification.service';
import type { ReviewerVerificationApplication } from './i-verification.types';

function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not scheduled';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function toInputDateValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function OfficerVerificationPage() {
  const { logout } = useAuth();
  const [applications, setApplications] = useState<ReviewerVerificationApplication[]>(
    []
  );
  const [selectedId, setSelectedId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('');
  const [visitNotes, setVisitNotes] = useState('');

  const [inspectionFindings, setInspectionFindings] = useState('');
  const [inspectionRecommendation, setInspectionRecommendation] =
    useState<InspectionRecommendation>('APPROVE');
  const [reportVisitNotes, setReportVisitNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);

  const loadAssigned = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const assigned = await listAssignedOfficerApplications();
      setApplications(assigned);
      setSelectedId((prev) => {
        if (prev && assigned.some((a) => a.id === prev)) {
          return prev;
        }
        return assigned[0]?.id ?? '';
      });
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load assigned verification applications.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setLoadError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    void loadAssigned();
  }, [loadAssigned]);

  const selectedApp = useMemo(
    () => applications.find((item) => item.id === selectedId) ?? null,
    [applications, selectedId]
  );

  useEffect(() => {
    if (!selectedApp) return;
    setAppointmentDate(
      toInputDateValue(selectedApp.verificationTracking.appointmentDate)
    );
    setAppointmentTime(selectedApp.verificationTracking.appointmentTime ?? '');
    setVisitNotes(selectedApp.verificationTracking.authorizedVisitNotes ?? '');
    setReportVisitNotes(selectedApp.verificationTracking.authorizedVisitNotes ?? '');
    setInspectionFindings(
      selectedApp.verificationTracking.inspectionFindings ?? ''
    );
    setInspectionRecommendation(
      selectedApp.verificationTracking.inspectionRecommendation ?? 'APPROVE'
    );
    setInternalNotes(selectedApp.internalReviewerNotes ?? '');
    setActionError(null);
    setActionSuccess(null);
  }, [selectedApp?.id]);

  const replaceApplicationInState = (updated: ReviewerVerificationApplication) => {
    setApplications((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setSelectedId(updated.id);
  };

  const handleScheduleVisit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedApp) return;

    if (!appointmentDate || appointmentTime.trim().length < 2) {
      setActionError('Please enter both an appointment date and time window.');
      return;
    }

    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await schedulePhysicalVisit(selectedApp.id, {
        appointmentDate,
        appointmentTime: appointmentTime.trim(),
        ...(visitNotes.trim()
          ? { authorizedVisitNotes: visitNotes.trim() }
          : {}),
      });
      replaceApplicationInState(updated);
      setActionSuccess(
        `Visit appointment saved (${updated.verificationTracking.visitStatus}). Institution representative can now acknowledge or request a reschedule.`
      );
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to schedule physical visit.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setActionError(parsed.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitInspection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedApp) return;

    if (
      reportVisitNotes.trim().length < 5 ||
      inspectionFindings.trim().length < 10
    ) {
      setActionError(
        'Enter visit summary notes (5+ chars) and inspection findings (10+ chars).'
      );
      return;
    }

    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await submitInspectionReport({
        institutionId: selectedApp.id,
        authorizedVisitNotes: reportVisitNotes.trim(),
        inspectionFindings: inspectionFindings.trim(),
        inspectionRecommendation,
        ...(internalNotes.trim()
          ? { internalReviewerNotes: internalNotes.trim() }
          : {}),
      });
      replaceApplicationInState(updated);
      setActionSuccess(
        `Inspection report submitted for ${updated.name}. Admin can now record final approval or rejection.`
      );
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to submit inspection report.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setActionError(parsed.message);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <InstitutionShell subtitle="Field Officer Inspection Desk" wideContainer>
      <div className="space-y-6">
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B85F38]">
              FIELD VERIFICATION OFFICER · ON-SITE INSPECTIONS
            </p>
            <h1 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Assigned Institutions
            </h1>
            <p className="mt-1 text-xs text-[#8A6A5C] sm:text-sm">
              Coordinate physical verification visits, review submitted records, and submit
              formal inspection reports for institutions assigned to you.
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            icon={RefreshCw}
            iconPosition="left"
            onClick={() => void loadAssigned()}
            className="self-start text-xs"
          >
            Refresh Assignments
          </Button>
        </Card>

        {isLoading ? (
          <Card className="flex items-center justify-center py-14 text-sm text-[#8A6A5C]">
            <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
            Loading assigned inspections...
          </Card>
        ) : loadError ? (
          <Card className="space-y-3 p-6">
            <div role="alert" className="flex items-center gap-2 text-sm text-[#8E2A1E]">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button type="button" onClick={() => void loadAssigned()} className="text-xs">
              Retry
            </Button>
          </Card>
        ) : applications.length === 0 ? (
          <Card className="p-8 text-center">
            <Building2 className="mx-auto h-9 w-9 text-[#B85F38]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-xl text-[#2B1A12]">
              No institutions assigned yet
            </h2>
            <p className="mt-1 text-xs text-[#8A6A5C]">
              Institutions assigned to your verification queue by an administrator will appear
              here.
            </p>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="space-y-3 lg:col-span-5">
              {applications.map((app) => {
                const isSelected = app.id === selectedId;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedId(app.id)}
                    className={`w-full cursor-pointer rounded-[22px] border p-4 text-left transition-all ${
                      isSelected
                        ? 'border-[#B85F38] bg-[#FCF4EE] shadow-[0_10px_24px_rgba(58,32,22,0.12)] ring-2 ring-[#E9B68F]/70'
                        : 'border-[#EBD4C6] bg-[#FCF4EE]/85 hover:border-[#B85F38]/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-display text-lg text-[#2B1A12]">
                          {app.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#8A6A5C]">
                          {app.address.district}, {app.address.state}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#3A2016]">
                        {app.verificationTracking.visitStatus}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6]/80 pt-2.5 text-[11px] text-[#6E5043]">
                      <span>Status: <strong>{app.verificationStatus}</strong></span>
                      <span>
                        Report:{' '}
                        <strong>
                          {app.verificationTracking.inspectionReportSubmitted
                            ? 'Submitted'
                            : 'Pending'}
                        </strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedApp && (
              <div className="space-y-5 lg:col-span-7">
                {actionError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/35 bg-[#F9E3DF] px-4 py-3 text-xs font-medium text-[#8E2A1E]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{actionError}</span>
                  </div>
                )}

                {actionSuccess && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-2xl border border-[#B85F38]/40 bg-[#F2D9C9] px-4 py-3 text-xs font-medium text-[#3A2016]"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                      aria-hidden="true"
                    />
                    <span>{actionSuccess}</span>
                  </div>
                )}

                <Card className="space-y-4 p-5 sm:p-6">
                  <div className="border-b border-[#EBD4C6] pb-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
                      {selectedApp.verificationStatus} · Visit:{' '}
                      {selectedApp.verificationTracking.visitStatus}
                    </p>
                    <h2 className="mt-1 font-display text-2xl text-[#2B1A12]">
                      {selectedApp.name}
                    </h2>
                  </div>

                  <div className="grid gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5">
                      <p className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-[#8A6A5C]">
                        <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                        Site Address
                      </p>
                      <p className="mt-1 font-medium text-[#2B1A12]">
                        {selectedApp.address.street}
                      </p>
                      <p className="text-[#8A6A5C]">
                        {selectedApp.address.district}, {selectedApp.address.state} –{' '}
                        {selectedApp.address.postalCode}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5">
                      <p className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-[#8A6A5C]">
                        <UserCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                        Institution Contact
                      </p>
                      <p className="mt-1 font-semibold text-[#2B1A12]">
                        {selectedApp.representative.fullName}
                      </p>
                      <p className="text-[#8A6A5C]">
                        {selectedApp.representative.designation} ·{' '}
                        {selectedApp.representative.contactPhone}
                      </p>
                    </div>
                  </div>

                  {selectedApp.verificationTracking.visitRescheduleRequested && (
                    <div className="rounded-2xl border border-[#B85F38]/40 bg-[#F2D9C9]/70 px-3.5 py-2.5 text-xs text-[#3A2016]">
                      <strong>Institution Requested Reschedule:</strong> Preferred{' '}
                      {formatDate(
                        selectedApp.verificationTracking.visitReschedulePreferredDate
                      )}{' '}
                      ({selectedApp.verificationTracking.visitReschedulePreferredTime}) —{' '}
                      {selectedApp.verificationTracking.visitRescheduleReason}
                    </div>
                  )}

                  {selectedApp.verificationTracking.visitAcknowledgedAt && (
                    <div className="rounded-2xl border border-[#3A2016]/20 bg-[#F6E8DF] px-3.5 py-2.5 text-xs font-medium text-[#3A2016]">
                      Institution representative confirmed the scheduled appointment on{' '}
                      {formatDate(selectedApp.verificationTracking.visitAcknowledgedAt)}.
                    </div>
                  )}

                  <div className="space-y-2 border-t border-[#EBD4C6] pt-3">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#8A6A5C]">
                      Verification Documents ({selectedApp.documents.length})
                    </h3>
                    <ul className="space-y-2">
                      {selectedApp.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 px-3.5 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText
                              className="h-4 w-4 shrink-0 text-[#B85F38]"
                              aria-hidden="true"
                            />
                            <span className="truncate font-semibold text-[#2B1A12]">
                              {doc.originalFileName} (
                              {DOCUMENT_CATEGORY_LABELS[doc.category].title}) ·{' '}
                              {formatDocumentSize(doc.sizeBytes)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            Preview
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </Card>

                {/* Step A: Schedule / Reschedule Physical Visit */}
                {selectedApp.verificationStatus === 'UNDER_REVIEW' &&
                  selectedApp.verificationTracking.visitStatus !== 'COMPLETED' && (
                    <Card className="space-y-4 p-5 sm:p-6">
                      <div className="flex items-center gap-2.5">
                        <CalendarClock
                          className="h-5 w-5 text-[#B85F38]"
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-xl text-[#2B1A12]">
                          Schedule / Reschedule Physical Visit
                        </h3>
                      </div>

                      <form
                        onSubmit={(e) => void handleScheduleVisit(e)}
                        className="space-y-3 text-xs"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="officer-visit-date"
                              className="block font-semibold text-[#3A2016]"
                            >
                              Appointment Date
                            </label>
                            <input
                              id="officer-visit-date"
                              type="date"
                              required
                              value={appointmentDate}
                              onChange={(e) => setAppointmentDate(e.target.value)}
                              className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 text-[#2B1A12]"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="officer-visit-time"
                              className="block font-semibold text-[#3A2016]"
                            >
                              Appointment Time Window
                            </label>
                            <input
                              id="officer-visit-time"
                              type="text"
                              required
                              placeholder="e.g. 10:30 AM - 12:00 PM"
                              value={appointmentTime}
                              onChange={(e) => setAppointmentTime(e.target.value)}
                              className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 text-[#2B1A12]"
                            />
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="officer-visit-notes"
                            className="block font-semibold text-[#3A2016]"
                          >
                            Instructions for Institution Representative
                          </label>
                          <textarea
                            id="officer-visit-notes"
                            rows={2}
                            value={visitNotes}
                            onChange={(e) => setVisitNotes(e.target.value)}
                            placeholder="Original registration certificate and trustee signatory must be available..."
                            className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 py-2 text-[#2B1A12]"
                          />
                        </div>
                        <Button
                          type="submit"
                          disabled={actionBusy}
                          className="min-h-[40px] px-5 py-2 text-xs"
                        >
                          {actionBusy
                            ? 'Saving Schedule...'
                            : selectedApp.verificationTracking.visitStatus ===
                                  'SCHEDULED' ||
                                selectedApp.verificationTracking.visitStatus ===
                                  'RESCHEDULED'
                              ? 'Update / Reschedule Visit'
                              : 'Confirm Visit Schedule'}
                        </Button>
                      </form>
                    </Card>
                  )}

                {/* Step B: Submit Physical Visit & Inspection Report */}
                {selectedApp.verificationStatus === 'UNDER_REVIEW' && (
                  <Card className="space-y-4 p-5 sm:p-6">
                    <div className="flex items-center gap-2.5">
                      <ClipboardCheck
                        className="h-5 w-5 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-xl text-[#2B1A12]">
                        Submit Inspection Report
                      </h3>
                    </div>

                    {selectedApp.verificationTracking.visitStatus === 'NOT_SCHEDULED' && (
                      <p className="rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3 py-2 text-xs text-[#6E5043]">
                        Schedule the physical verification visit above before submitting the
                        on-site inspection report.
                      </p>
                    )}

                    <form
                      onSubmit={(e) => void handleSubmitInspection(e)}
                      className="space-y-3 text-xs"
                    >
                      <div>
                        <label
                          htmlFor="officer-recommendation"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Recommendation
                        </label>
                        <select
                          id="officer-recommendation"
                          value={inspectionRecommendation}
                          onChange={(e) =>
                            setInspectionRecommendation(
                              e.target.value as InspectionRecommendation
                            )
                          }
                          className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 text-[#2B1A12]"
                        >
                          <option value="APPROVE">Recommend Approval</option>
                          <option value="REINSPECT">Request Reinspection</option>
                          <option value="REJECT">Recommend Rejection</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="officer-report-visit-notes"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Visit Summary Notes
                        </label>
                        <textarea
                          id="officer-report-visit-notes"
                          rows={2}
                          required
                          value={reportVisitNotes}
                          onChange={(e) => setReportVisitNotes(e.target.value)}
                          placeholder="On-site meeting summary and verified records..."
                          className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 py-2 text-[#2B1A12]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="officer-findings"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Physical Inspection Findings
                        </label>
                        <textarea
                          id="officer-findings"
                          rows={3}
                          required
                          value={inspectionFindings}
                          onChange={(e) => setInspectionFindings(e.target.value)}
                          placeholder="Record resident count verification, hygiene, storage facilities, and original certificate inspection..."
                          className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 py-2 text-[#2B1A12]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="officer-internal-notes"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Internal Reviewer Notes (Admin/Officer only)
                        </label>
                        <textarea
                          id="officer-internal-notes"
                          rows={2}
                          value={internalNotes}
                          onChange={(e) => setInternalNotes(e.target.value)}
                          placeholder="Optional confidential audit remarks..."
                          className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 py-2 text-[#2B1A12]"
                        />
                      </div>

                      <Button
                        type="submit"
                        disabled={
                          actionBusy ||
                          selectedApp.verificationTracking.visitStatus === 'NOT_SCHEDULED'
                        }
                        className="min-h-[42px] px-5 py-2 text-xs"
                      >
                        {actionBusy
                          ? 'Submitting Report...'
                          : selectedApp.verificationTracking.inspectionReportSubmitted
                            ? 'Update Inspection Report'
                            : 'Complete Visit & Submit Report'}
                      </Button>
                    </form>
                  </Card>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </InstitutionShell>
  );
}
