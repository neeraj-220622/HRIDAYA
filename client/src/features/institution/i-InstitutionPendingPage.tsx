import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { InstitutionShell } from './i-InstitutionShell';
import { VerificationTracker } from './i-VerificationTracker';
import {
  acknowledgeMyInstitutionVisit,
  formatDocumentSize,
  parseInstitutionServiceError,
  requestMyInstitutionVisitReschedule,
  reuploadInstitutionDocument,
} from './i-institution.service';
import {
  getInstitutionRouteForApplication,
} from './i-institution.routes';
import {
  DOCUMENT_CATEGORY_LABELS,
  type UploadedDocumentRecord,
} from './i-institution.types';
import { useInstitutionApplication } from './i-useInstitutionApplication';

function formatInstitutionType(type: string): string {
  return type === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home';
}

function formatVisitDateLabel(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Pending schedule';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'Pending schedule';
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function InstitutionPendingPage() {
  const { logout } = useAuth();
  const { application, isLoading, error, reload, setApplication } =
    useInstitutionApplication();
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);

  const [visitActionLoading, setVisitActionLoading] = useState(false);
  const [visitActionError, setVisitActionError] = useState<string | null>(null);
  const [visitActionSuccess, setVisitActionSuccess] = useState<string | null>(null);
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [reuploadingDocId, setReuploadingDocId] = useState<string | null>(null);
  const [docActionMessage, setDocActionMessage] = useState<string | null>(null);
  const [docActionError, setDocActionError] = useState<string | null>(null);

  const handleReuploadDocument = async (
    documentId: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setReuploadingDocId(documentId);
    setDocActionError(null);
    setDocActionMessage(null);
    try {
      const updatedDoc = await reuploadInstitutionDocument(documentId, file);
      if (application) {
        setApplication({
          ...application,
          documents: application.documents.map((d) =>
            d.id === documentId ? updatedDoc : d
          ),
        });
      }
      setDocActionMessage(
        `Replaced ${updatedDoc.originalFileName} on server storage.`
      );
      await reload();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to re-upload verification document.'
      );
      setDocActionError(parsed.message);
    } finally {
      setReuploadingDocId(null);
    }
  };

  const handleAcknowledgeVisit = async () => {
    setVisitActionLoading(true);
    setVisitActionError(null);
    setVisitActionSuccess(null);

    try {
      const updated = await acknowledgeMyInstitutionVisit();
      setApplication(updated);
      setShowRescheduleForm(false);
      setVisitActionSuccess(
        'Physical verification visit slot confirmed. Please keep original documents ready.'
      );
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to confirm visit right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setVisitActionError(parsed.message);
    } finally {
      setVisitActionLoading(false);
    }
  };

  const handleRequestReschedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setVisitActionError(null);
    setVisitActionSuccess(null);

    if (!preferredDate || !preferredTime.trim() || rescheduleReason.trim().length < 5) {
      setVisitActionError(
        'Provide preferred date, preferred time window, and a brief reason (at least 5 characters).'
      );
      return;
    }

    setVisitActionLoading(true);
    try {
      const updated = await requestMyInstitutionVisitReschedule({
        preferredDate,
        preferredTime: preferredTime.trim(),
        reason: rescheduleReason.trim(),
      });
      setApplication(updated);
      setShowRescheduleForm(false);
      setVisitActionSuccess(
        'Reschedule request sent to your assigned field officer.'
      );
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to submit visit reschedule request.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setVisitActionError(parsed.message);
    } finally {
      setVisitActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Application Verification Status" wideContainer>
        <div className="mx-auto max-w-3xl py-10">
          <Card className="flex items-center justify-center py-12">
            <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Checking your application status...</span>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (error) {
    return (
      <InstitutionShell subtitle="Application Verification Status" wideContainer>
        <div className="mx-auto max-w-2xl py-8">
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#A8382A]" aria-hidden="true" />
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12]">
                  Could not load application status
                </h1>
                <p role="alert" className="mt-1 text-sm text-[#8A6A5C]">
                  {error}
                </p>
              </div>
            </div>
            <Button icon={RefreshCw} iconPosition="left" onClick={() => void reload()}>
              Refresh Status
            </Button>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (!application || application.verificationStatus === 'NOT_SUBMITTED') {
    return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
  }

  return (
    <InstitutionShell subtitle="Verification Status" wideContainer>
      <div className="grid min-h-0 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Half: One Unified Institution Information Card (Details + Scrollable Documents) */}
          <div className="min-w-0 min-h-0 lg:col-span-5">
            <Card className="relative flex min-h-0 flex-col overflow-hidden p-5 sm:p-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#E9B68F]/20"
              />
              <div className="relative flex min-h-0 flex-col space-y-4">
                <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B68F] bg-[#F2D9C9] px-3 py-1 text-xs font-semibold text-[#3A2016]">
                      <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                      Status: {application.verificationStatus}
                    </span>
                    <h1 className="font-display text-2xl leading-tight text-[#2B1A12] sm:text-3xl">
                      {application.name}
                    </h1>
                  </div>

                  <Button
                    variant="secondary"
                    icon={RefreshCw}
                    iconPosition="left"
                    onClick={() => void reload()}
                    className="min-h-[38px] px-4 py-2 text-xs"
                  >
                    Refresh
                  </Button>
                </div>

                <div className="shrink-0 space-y-3 rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs">
                  <div className="flex items-start gap-3">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                        Institution &amp; Registration
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#2B1A12]">
                        {formatInstitutionType(application.institutionType)}
                      </p>
                      <p className="text-[#8A6A5C]">
                        Reg. No.: {application.registrationNumber ?? 'Not recorded'}
                        {application.residentCapacity !== null
                          ? ` · Capacity: ${application.residentCapacity} residents`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-[#EBD4C6]/70 pt-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                        Location
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-[#2B1A12]">
                        {application.address.street}
                      </p>
                      <p className="text-[#8A6A5C]">
                        {application.address.district}, {application.address.state} –{' '}
                        {application.address.postalCode}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-[#EBD4C6]/70 pt-2.5">
                    <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                        Representative
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-[#2B1A12]">
                        {application.representative.fullName} ({application.representative.designation})
                      </p>
                      <p className="break-all text-[#8A6A5C]">
                        {application.representative.email} · {application.representative.contactPhone}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-[#EBD4C6]/70 pt-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <p className="leading-relaxed text-[#2B1A12]">
                      Public needs posting remains locked until status reaches{' '}
                      <strong className="text-[#B85F38]">APPROVED</strong>.
                    </p>
                  </div>
                </div>

                {/* Unified Submitted Documents Section (Fixed single-row inner scroll container) */}
                <div className="flex min-h-0 flex-col border-t border-[#EBD4C6] pt-4">
                  <div className="flex shrink-0 items-center justify-between gap-2 pb-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#8A6A5C]">
                      SUBMITTED DOCUMENTS ({application.documents.length})
                    </h2>
                    <span className="text-[11px] font-medium text-[#8A6A5C]">
                      Scroll to view
                    </span>
                  </div>

                  {docActionError && (
                    <p role="alert" className="mb-2 text-xs font-medium text-[#A8382A]">
                      {docActionError}
                    </p>
                  )}
                  {docActionMessage && (
                    <p role="status" className="mb-2 text-xs font-medium text-[#3A2016]">
                      {docActionMessage}
                    </p>
                  )}

                  {application.documents.length === 0 ? (
                    <p className="py-2 text-xs text-[#8A6A5C]">
                      No verification documents attached yet.
                    </p>
                  ) : (
                    <ul className="i-docs-scrollbar max-h-[140px] min-h-0 space-y-2 overflow-y-auto pr-1.5">
                      {application.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileText
                              className="h-4 w-4 shrink-0 text-[#B85F38]"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#2B1A12]">
                                {doc.originalFileName}
                              </p>
                              <p className="truncate text-[11px] text-[#8A6A5C]">
                                {DOCUMENT_CATEGORY_LABELS[doc.category].title} ·{' '}
                                {formatDocumentSize(doc.sizeBytes)}
                                {doc.fileAvailable === false && (
                                  <span className="ml-1.5 font-semibold text-[#A8382A]">
                                    · Missing on server host
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {doc.fileAvailable === false && (
                              <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016] hover:bg-[#E9B68F]">
                                <Upload className="h-3 w-3" aria-hidden="true" />
                                {reuploadingDocId === doc.id ? 'Uploading...' : 'Re-upload'}
                                <input
                                  type="file"
                                  accept=".pdf,.jpg,.jpeg,.png"
                                  disabled={reuploadingDocId === doc.id}
                                  onChange={(e) => void handleReuploadDocument(doc.id, e)}
                                  className="sr-only"
                                />
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                            >
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              Preview
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Right Half: Horizontal 3D Three-Card Verification Carousel & Horizontal Checkpoint Line */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            <VerificationTracker application={application} />

            {application.verificationStatus === 'UNDER_REVIEW' &&
              (application.verificationTracking.visitStatus === 'SCHEDULED' ||
                application.verificationTracking.visitStatus === 'RESCHEDULED') && (
                <Card className="space-y-4 border-[#B85F38]/35 bg-[#FCF4EE] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#B85F38]">
                        <CalendarClock className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
                          Visit Coordination
                        </p>
                        <h2 className="font-display text-xl text-[#2B1A12]">
                          Physical Verification Appointment
                        </h2>
                        <p className="mt-0.5 text-xs text-[#8A6A5C]">
                          {formatVisitDateLabel(application.verificationTracking.appointmentDate)}{' '}
                          {application.verificationTracking.appointmentTime
                            ? `· ${application.verificationTracking.appointmentTime}`
                            : ''}
                          {application.verificationTracking.assignedOfficerName
                            ? ` · Officer: ${application.verificationTracking.assignedOfficerName}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
                      {application.verificationTracking.visitAcknowledgedAt
                        ? 'Confirmed by You'
                        : application.verificationTracking.visitRescheduleRequested
                          ? 'Reschedule Requested'
                          : application.verificationTracking.visitStatus === 'RESCHEDULED'
                            ? 'Rescheduled Slot'
                            : 'Awaiting Confirmation'}
                    </span>
                  </div>

                  {application.verificationTracking.authorizedVisitNotes && (
                    <p className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3.5 py-2.5 text-xs text-[#6E5043]">
                      <strong className="text-[#3A2016]">Officer Note:</strong>{' '}
                      {application.verificationTracking.authorizedVisitNotes}
                    </p>
                  )}

                  {application.verificationTracking.visitRescheduleRequested && (
                    <div className="rounded-2xl border border-[#B85F38]/35 bg-[#F2D9C9]/70 px-3.5 py-2.5 text-xs text-[#3A2016]">
                      <strong>Your Reschedule Request:</strong>{' '}
                      {formatVisitDateLabel(
                        application.verificationTracking.visitReschedulePreferredDate
                      )}{' '}
                      ({application.verificationTracking.visitReschedulePreferredTime}) —{' '}
                      {application.verificationTracking.visitRescheduleReason}
                    </div>
                  )}

                  {visitActionError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#A8382A]/35 bg-[#F9E3DF] px-3 py-2 text-xs text-[#8E2A1E]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{visitActionError}</span>
                    </div>
                  )}

                  {visitActionSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-xl border border-[#B85F38]/40 bg-[#F2D9C9] px-3 py-2 text-xs font-medium text-[#3A2016]"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                      <span>{visitActionSuccess}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5">
                    {!application.verificationTracking.visitAcknowledgedAt && (
                      <Button
                        type="button"
                        disabled={visitActionLoading}
                        icon={CheckCircle2}
                        iconPosition="left"
                        onClick={() => void handleAcknowledgeVisit()}
                        className="min-h-[40px] px-4 py-2 text-xs"
                      >
                        {visitActionLoading ? 'Saving...' : 'Confirm & Acknowledge Visit'}
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="secondary"
                      disabled={visitActionLoading}
                      icon={Calendar}
                      iconPosition="left"
                      onClick={() => {
                        setShowRescheduleForm((prev) => !prev);
                        setVisitActionError(null);
                      }}
                      className="min-h-[40px] px-4 py-2 text-xs"
                    >
                      {showRescheduleForm ? 'Cancel Reschedule' : 'Request Reschedule'}
                    </Button>
                  </div>

                  {showRescheduleForm && (
                    <form
                      onSubmit={(e) => void handleRequestReschedule(e)}
                      className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="visit-reschedule-date"
                            className="block font-semibold text-[#3A2016]"
                          >
                            Preferred Date
                          </label>
                          <input
                            id="visit-reschedule-date"
                            type="date"
                            required
                            value={preferredDate}
                            onChange={(e) => setPreferredDate(e.target.value)}
                            className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-[#2B1A12]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="visit-reschedule-time"
                            className="block font-semibold text-[#3A2016]"
                          >
                            Preferred Time Window
                          </label>
                          <input
                            id="visit-reschedule-time"
                            type="text"
                            required
                            placeholder="e.g. 2:00 PM - 4:00 PM"
                            value={preferredTime}
                            onChange={(e) => setPreferredTime(e.target.value)}
                            className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-[#2B1A12]"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="visit-reschedule-reason"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Reason for Reschedule
                        </label>
                        <textarea
                          id="visit-reschedule-reason"
                          rows={2}
                          required
                          placeholder="Share availability constraint or facility schedule detail..."
                          value={rescheduleReason}
                          onChange={(e) => setRescheduleReason(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-[#2B1A12]"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={visitActionLoading}
                        className="min-h-[38px] px-4 py-2 text-xs"
                      >
                        {visitActionLoading ? 'Submitting...' : 'Submit Reschedule Request'}
                      </Button>
                    </form>
                  )}
                </Card>
              )}
          </div>
        </div>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </InstitutionShell>
  );
}
