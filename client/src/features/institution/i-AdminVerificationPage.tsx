import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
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
  type UploadedDocumentRecord,
} from './i-institution.types';
import {
  assignVerificationOfficer,
  listAdminVerificationApplications,
  listVerificationOfficers,
  recordAdminVerificationDecision,
} from './i-verification.service';
import type {
  AdminStatusFilter,
  ReviewerVerificationApplication,
  VerificationOfficerSummary,
} from './i-verification.types';

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: AdminStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'All Applications' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'APPROVED':
      return 'border-[#3A2016]/25 bg-[#3A2016] text-[#FCF4EE]';
    case 'REJECTED':
      return 'border-[#A8382A]/35 bg-[#F9E3DF] text-[#8E2A1E]';
    case 'UNDER_REVIEW':
      return 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]';
    default:
      return 'border-[#EBD4C6] bg-[#F6E8DF] text-[#6E5043]';
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminVerificationPage() {
  const { logout } = useAuth();
  const [applications, setApplications] = useState<ReviewerVerificationApplication[]>(
    []
  );
  const [officers, setOfficers] = useState<VerificationOfficerSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [selectedOfficerId, setSelectedOfficerId] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [apps, officerList] = await Promise.all([
        listAdminVerificationApplications(statusFilter, searchTerm),
        listVerificationOfficers(),
      ]);
      setApplications(apps);
      setOfficers(officerList);
      setSelectedId((prev) => {
        if (prev && apps.some((a) => a.id === prev)) {
          return prev;
        }
        return apps[0]?.id ?? '';
      });
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load verification queue.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setLoadError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, searchTerm, logout]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedApp = useMemo(
    () => applications.find((item) => item.id === selectedId) ?? null,
    [applications, selectedId]
  );

  useEffect(() => {
    if (!selectedApp) {
      return;
    }
    setSelectedOfficerId(selectedApp.verificationTracking.assignedOfficerId ?? '');
    setInternalNotes(selectedApp.internalReviewerNotes ?? '');
    setRejectionReason(selectedApp.rejectionReason ?? '');
    setActionError(null);
    setActionSuccess(null);
  }, [selectedApp?.id]);

  const replaceApplicationInState = (updated: ReviewerVerificationApplication) => {
    setApplications((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setSelectedId(updated.id);
  };

  const handleAssignOfficer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedApp || !selectedOfficerId) {
      setActionError('Please choose an active field verification officer.');
      return;
    }

    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await assignVerificationOfficer({
        institutionId: selectedApp.id,
        officerId: selectedOfficerId,
      });
      replaceApplicationInState(updated);
      setActionSuccess(
        `Assigned ${updated.verificationTracking.assignedOfficerName ?? 'field officer'} to ${updated.name}. Status moved to UNDER_REVIEW.`
      );
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to assign verification officer.'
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

  const handleDecision = async (
    decision: 'APPROVED' | 'REJECTED' | 'REINSPECT'
  ) => {
    if (!selectedApp) return;

    if (decision === 'REJECTED' && rejectionReason.trim().length < 5) {
      setActionError(
        'Provide a clear rejection reason (at least 5 characters) before rejecting.'
      );
      return;
    }

    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await recordAdminVerificationDecision(selectedApp.id, {
        decision,
        ...(decision === 'REJECTED'
          ? { rejectionReason: rejectionReason.trim() }
          : {}),
        ...(internalNotes.trim()
          ? { internalReviewerNotes: internalNotes.trim() }
          : {}),
      });
      replaceApplicationInState(updated);
      setActionSuccess(
        decision === 'APPROVED'
          ? `${updated.name} is now APPROVED for operational dashboard access.`
          : decision === 'REJECTED'
            ? `${updated.name} application was marked REJECTED.`
            : `${updated.name} returned to UNDER_REVIEW for reinspection.`
      );
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to record administrative decision.'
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
    <InstitutionShell subtitle="Admin Verification Console" wideContainer>
      <div className="space-y-6">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B85F38]">
                ADMIN GOVERNANCE · INSTITUTION VERIFICATION
              </p>
              <h1 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                Verification Review Queue
              </h1>
              <p className="mt-1 text-xs text-[#8A6A5C] sm:text-sm">
                Assign field verification officers, inspect uploaded documents, review site
                inspection reports, and record final approval or rejection decisions.
              </p>
            </div>

            <Button
              type="button"
              variant="secondary"
              icon={RefreshCw}
              iconPosition="left"
              onClick={() => void loadData()}
              className="self-start text-xs"
            >
              Refresh Queue
            </Button>
          </div>

          <div className="mt-5 flex flex-col gap-3 border-t border-[#EBD4C6] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {STATUS_FILTER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatusFilter(option.value)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === option.value
                      ? 'bg-[#3A2016] text-[#FCF4EE]'
                      : 'border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:bg-[#F2D9C9]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, reg no, district..."
                className="h-9 w-full rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/60 pl-9 pr-3 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C] focus:border-[#B85F38] focus:outline-none"
              />
            </div>
          </div>
        </Card>

        {isLoading ? (
          <Card className="flex items-center justify-center py-14 text-sm text-[#8A6A5C]">
            <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
            Loading verification applications...
          </Card>
        ) : loadError ? (
          <Card className="space-y-3 p-6">
            <div role="alert" className="flex items-center gap-2 text-sm text-[#8E2A1E]">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button type="button" onClick={() => void loadData()} className="text-xs">
              Retry
            </Button>
          </Card>
        ) : applications.length === 0 ? (
          <Card className="p-8 text-center">
            <Building2 className="mx-auto h-9 w-9 text-[#B85F38]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-xl text-[#2B1A12]">
              No matching verification applications
            </h2>
            <p className="mt-1 text-xs text-[#8A6A5C]">
              Adjust the status filter or search query to inspect other institution submissions.
            </p>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left List */}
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
                          {app.institutionType === 'ORPHANAGE'
                            ? 'Orphanage'
                            : 'Old-Age Home'}{' '}
                          · {app.address.district}, {app.address.state}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadgeClass(
                          app.verificationStatus
                        )}`}
                      >
                        {app.verificationStatus}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6]/80 pt-2.5 text-[11px] text-[#6E5043]">
                      <span>
                        Officer:{' '}
                        <strong>
                          {app.verificationTracking.assignedOfficerName ?? 'Unassigned'}
                        </strong>
                      </span>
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

            {/* Right Detail & Actions */}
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
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EBD4C6] pb-4">
                    <div>
                      <span
                        className={`inline-flex rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase ${getStatusBadgeClass(
                          selectedApp.verificationStatus
                        )}`}
                      >
                        {selectedApp.verificationStatus}
                      </span>
                      <h2 className="mt-2 font-display text-2xl text-[#2B1A12]">
                        {selectedApp.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#8A6A5C]">
                        Reg. No.: {selectedApp.registrationNumber ?? 'Not recorded'} · Submitted{' '}
                        {formatDate(selectedApp.submittedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5">
                      <p className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-[#8A6A5C]">
                        <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                        Location &amp; Capacity
                      </p>
                      <p className="mt-1 font-medium text-[#2B1A12]">
                        {selectedApp.address.street}
                      </p>
                      <p className="text-[#8A6A5C]">
                        {selectedApp.address.district}, {selectedApp.address.state} –{' '}
                        {selectedApp.address.postalCode}
                      </p>
                      {selectedApp.residentCapacity && (
                        <p className="mt-1 font-semibold text-[#3A2016]">
                          Capacity: {selectedApp.residentCapacity} residents
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5">
                      <p className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-[#8A6A5C]">
                        <UserCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                        Authorized Representative
                      </p>
                      <p className="mt-1 font-semibold text-[#2B1A12]">
                        {selectedApp.representative.fullName}
                      </p>
                      <p className="text-[#8A6A5C]">
                        {selectedApp.representative.designation}
                      </p>
                      <p className="mt-1 break-all text-[#6E5043]">
                        {selectedApp.representative.email} ·{' '}
                        {selectedApp.representative.contactPhone}
                      </p>
                    </div>
                  </div>

                  {/* Submitted Documents */}
                  <div className="space-y-2 border-t border-[#EBD4C6] pt-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#8A6A5C]">
                      Attached Verification Documents ({selectedApp.documents.length})
                    </h3>
                    <ul className="space-y-2">
                      {selectedApp.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 px-3.5 py-2.5 text-xs"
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
                              </p>
                            </div>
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

                {/* Assign Field Officer */}
                <Card className="space-y-4 p-5 sm:p-6">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                    <h3 className="font-display text-xl text-[#2B1A12]">
                      1. Field Verification Officer Assignment
                    </h3>
                  </div>

                  {selectedApp.verificationStatus === 'APPROVED' ||
                  selectedApp.verificationStatus === 'REJECTED' ? (
                    <p className="text-xs text-[#8A6A5C]">
                      Assigned officer:{' '}
                      <strong className="text-[#2B1A12]">
                        {selectedApp.verificationTracking.assignedOfficerName ?? 'None'}
                      </strong>
                      . Assignment is locked while status is {selectedApp.verificationStatus}.
                    </p>
                  ) : (
                    <form
                      onSubmit={(e) => void handleAssignOfficer(e)}
                      className="flex flex-col gap-3 sm:flex-row sm:items-end"
                    >
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor="admin-officer-select"
                          className="block text-xs font-semibold text-[#3A2016]"
                        >
                          Select Active Verification Officer
                        </label>
                        <select
                          id="admin-officer-select"
                          value={selectedOfficerId}
                          onChange={(e) => setSelectedOfficerId(e.target.value)}
                          className="mt-1 h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                        >
                          <option value="">Choose a verification officer...</option>
                          {officers.map((officer) => (
                            <option key={officer.id} value={officer.id}>
                              {officer.name} ({officer.email})
                            </option>
                          ))}
                        </select>
                      </div>

                      <Button
                        type="submit"
                        disabled={actionBusy || officers.length === 0}
                        className="min-h-[40px] shrink-0 px-5 py-2 text-xs"
                      >
                        {actionBusy ? 'Assigning...' : 'Assign Officer'}
                      </Button>
                    </form>
                  )}

                  {officers.length === 0 && (
                    <p className="text-xs text-[#8E2A1E]">
                      No active VERIFICATION_OFFICER accounts found.
                    </p>
                  )}
                </Card>

                {/* Visit & Inspection Report Summary */}
                <Card className="space-y-3 p-5 sm:p-6 text-xs">
                  <div className="flex items-center gap-2.5">
                    <CalendarClock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                    <h3 className="font-display text-xl text-[#2B1A12]">
                      2. Physical Visit &amp; Inspection Report
                    </h3>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-3.5">
                      <p className="font-semibold text-[#8A6A5C]">Visit Status</p>
                      <p className="mt-1 font-bold text-[#2B1A12]">
                        {selectedApp.verificationTracking.visitStatus}
                      </p>
                      {selectedApp.verificationTracking.appointmentDate && (
                        <p className="mt-0.5 text-[#6E5043]">
                          {formatDate(selectedApp.verificationTracking.appointmentDate)}{' '}
                          {selectedApp.verificationTracking.appointmentTime
                            ? `· ${selectedApp.verificationTracking.appointmentTime}`
                            : ''}
                        </p>
                      )}
                      {selectedApp.verificationTracking.visitAcknowledgedAt && (
                        <p className="mt-1 font-medium text-[#3A2016]">
                          Acknowledged by institution on{' '}
                          {formatDate(selectedApp.verificationTracking.visitAcknowledgedAt)}
                        </p>
                      )}
                      {selectedApp.verificationTracking.visitRescheduleRequested && (
                        <p className="mt-1 font-semibold text-[#B85F38]">
                          Reschedule Requested:{' '}
                          {formatDate(
                            selectedApp.verificationTracking.visitReschedulePreferredDate
                          )}{' '}
                          ({selectedApp.verificationTracking.visitReschedulePreferredTime})
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-3.5">
                      <p className="font-semibold text-[#8A6A5C]">Inspection Report</p>
                      <p className="mt-1 font-bold text-[#2B1A12]">
                        {selectedApp.verificationTracking.inspectionReportSubmitted
                          ? `Submitted · ${
                              selectedApp.verificationTracking.inspectionRecommendation ??
                              'REPORTED'
                            }`
                          : 'Awaiting Officer Submission'}
                      </p>
                      {selectedApp.verificationTracking.inspectionReportSubmittedAt && (
                        <p className="mt-0.5 text-[#6E5043]">
                          Filed on{' '}
                          {formatDate(
                            selectedApp.verificationTracking.inspectionReportSubmittedAt
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {selectedApp.verificationTracking.inspectionFindings && (
                    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/50 p-3.5">
                      <p className="font-semibold text-[#3A2016]">Officer Findings</p>
                      <p className="mt-1 leading-relaxed text-[#6E5043]">
                        {selectedApp.verificationTracking.inspectionFindings}
                      </p>
                    </div>
                  )}
                </Card>

                {/* Final Admin Decision */}
                {selectedApp.verificationStatus !== 'APPROVED' && (
                  <Card className="space-y-4 p-5 sm:p-6">
                    <div className="flex items-center gap-2.5">
                      <ClipboardCheck className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                      <h3 className="font-display text-xl text-[#2B1A12]">
                        3. Final Administrative Decision
                      </h3>
                    </div>

                    {!selectedApp.verificationTracking.inspectionReportSubmitted && (
                      <div className="rounded-2xl border border-[#B85F38]/35 bg-[#F2D9C9]/65 px-3.5 py-2.5 text-xs text-[#3A2016]">
                        <strong>Approval Gate:</strong> Final approval unlocks after the assigned
                        field verification officer submits a physical inspection report.
                      </div>
                    )}

                    <div className="space-y-3 text-xs">
                      <div>
                        <label
                          htmlFor="admin-internal-notes"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Internal Reviewer Notes (Admin &amp; Officer only)
                        </label>
                        <textarea
                          id="admin-internal-notes"
                          rows={2}
                          value={internalNotes}
                          onChange={(e) => setInternalNotes(e.target.value)}
                          placeholder="Optional internal audit note..."
                          className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 py-2 text-[#2B1A12]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-rejection-reason"
                          className="block font-semibold text-[#3A2016]"
                        >
                          Rejection Reason (Required if rejecting)
                        </label>
                        <textarea
                          id="admin-rejection-reason"
                          rows={2}
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="Explain missing requirements or verification findings..."
                          className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3 py-2 text-[#2B1A12]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <Button
                        type="button"
                        disabled={
                          actionBusy ||
                          !selectedApp.verificationTracking.inspectionReportSubmitted
                        }
                        icon={BadgeCheck}
                        iconPosition="left"
                        onClick={() => void handleDecision('APPROVED')}
                        className="min-h-[42px] px-5 py-2 text-xs"
                      >
                        Approve Institution
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        disabled={
                          actionBusy ||
                          !selectedApp.verificationTracking.assignedOfficerId
                        }
                        icon={RotateCcw}
                        iconPosition="left"
                        onClick={() => void handleDecision('REINSPECT')}
                        className="min-h-[42px] px-4 py-2 text-xs"
                      >
                        Request Reinspection
                      </Button>

                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleDecision('REJECTED')}
                        className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border border-[#A8382A]/40 bg-[#F9E3DF] px-4 py-2 text-xs font-semibold text-[#8E2A1E] transition-colors hover:bg-[#F4CECA] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Reject Application
                      </button>
                    </div>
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
