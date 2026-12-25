import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  RefreshCw,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { DecisionWatermark, StatusBadge } from '../components/common/StatusBadge';
import {
  assignInstitutionOfficer,
  fetchFieldOfficers,
  fetchInstitutionInspectionReport,
  fetchInstitutions,
  fetchPrivateDocumentBlob,
  reassignInspectionAssignment,
  submitInstitutionDecision,
} from '../services/admin.service';
import type {
  EndpointAvailability,
  FieldOfficerProfile,
  InspectionReportSummary,
  InstitutionApplication,
  InstitutionVerificationStatus,
} from '../types/admin';

type FilterScope =
  | 'ALL'
  | 'PENDING'
  | 'INSPECTION_SCHEDULED'
  | 'INSPECTION_COMPLETED'
  | 'CORRECTIONS_REQUIRED'
  | 'REINSPECTION_REQUESTED'
  | 'APPROVED'
  | 'REJECTED';

export function InstitutionsPage() {
  const [institutions, setInstitutions] = useState<InstitutionApplication[]>([]);
  const [officers, setOfficers] = useState<FieldOfficerProfile[]>([]);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState<FilterScope>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<'overview' | 'verification'>('overview');
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const handleSelectInstitution = (id: string) => {
    setSelectedId(id);
    if (window.innerWidth < 1280) {
      requestAnimationFrame(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const [assignOfficerId, setAssignOfficerId] = useState('');
  const [visitDate, setVisitDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isReassignOpen, setIsReassignOpen] = useState(false);

  const [fetchedReports, setFetchedReports] = useState<
    Record<string, InspectionReportSummary | null>
  >({});
  const [reportLoadingId, setReportLoadingId] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [showFullReportModal, setShowFullReportModal] = useState(false);
  const [reportPreviewMode, setReportPreviewMode] = useState<'STRUCTURED' | 'PDF'>('STRUCTURED');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewPdfLoading, setPreviewPdfLoading] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) {
        URL.revokeObjectURL(previewPdfUrl);
      }
    };
  }, [previewPdfUrl]);

  useEffect(() => {
    setReportPreviewMode('STRUCTURED');
    setPreviewPdfError(null);
    setPreviewPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [selectedId]);

  const load = useCallback(async () => {
    setLoading(true);
    setActionFeedback(null);
    const [instRes, officerRes] = await Promise.all([
      fetchInstitutions(),
      fetchFieldOfficers(),
    ]);
    setInstitutions(instRes.data ?? []);
    setOfficers(officerRes.data ?? []);
    setStatus(instRes.status);
    setMessage(instRes.message);
    if (instRes.data && instRes.data.length > 0) {
      setSelectedId((prev) => prev ?? instRes.data![0].id);
    }
    if (officerRes.data && officerRes.data.length > 0) {
      setAssignOfficerId((prev) => prev || officerRes.data![0].id);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return institutions.filter((inst) => {
      if (scope !== 'ALL' && inst.verificationStatus !== scope) {
        return false;
      }
      if (!q) return true;
      return (
        inst.name.toLowerCase().includes(q) ||
        inst.address.city.toLowerCase().includes(q) ||
        (inst.registrationNumber?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [institutions, scope, search]);

  const selected =
    filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null;

  const activeReport: InspectionReportSummary | null = selected
    ? fetchedReports[selected.id] ?? selected.inspectionReport ?? null
    : null;

  const groupedChecklist = useMemo(() => {
    const entries = activeReport?.checklistFindings ?? [];
    const groups = new Map<string, typeof entries>();
    for (const item of entries) {
      const key = item.sectionKey || 'GENERAL';
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [activeReport]);

  const loadInspectionReport = useCallback(
    async (institutionId: string) => {
      setReportLoadingId(institutionId);
      setReportNotice(null);
      const res = await fetchInstitutionInspectionReport(institutionId);
      if (res.status === 'LIVE') {
        setFetchedReports((prev) => ({
          ...prev,
          [institutionId]: res.data ?? null,
        }));
        if (!res.data) {
          setReportNotice('No Field Officer inspection report has been generated yet.');
        }
      } else {
        setReportNotice(
          res.message ||
            'Generated inspection report endpoint (/api/admin/institutions/:id/inspection-report) is unavailable.'
        );
      }
      setReportLoadingId(null);
    },
    []
  );

  useEffect(() => {
    setReportNotice(null);
    setShowFullReportModal(false);
    setIsReassignOpen(false);
    if (selected?.assignedOfficerId) {
      setAssignOfficerId(selected.assignedOfficerId);
    }
    if (selected?.rescheduleRequest?.status === 'PENDING' && selected.rescheduleRequest.requestedDateIso) {
      setVisitDate(selected.rescheduleRequest.requestedDateIso.split('T')[0]);
    } else if (selected?.scheduledVisitIso) {
      setVisitDate(selected.scheduledVisitIso.split('T')[0]);
    }
    if (
      panelTab === 'verification' &&
      selected &&
      !(selected.id in fetchedReports)
    ) {
      void loadInspectionReport(selected.id);
    }
  }, [panelTab, selected, fetchedReports, loadInspectionReport]);

  const handleViewSecureEndpoint = async (endpoint: string) => {
    setActionFeedback(null);
    const res = await fetchPrivateDocumentBlob(endpoint);
    if (res.status === 'LIVE' && res.data) {
      const popup = window.open(res.data.objectUrl, '_blank', 'noopener,noreferrer');
      if (!popup) {
        setActionFeedback('File loaded, but browser popup blocker prevented opening a new tab.');
      }
    } else {
      setActionFeedback(res.message || 'Unable to retrieve private file.');
    }
  };

  const handleViewDocument = async (instId: string, docId: string) => {
    await handleViewSecureEndpoint(`/api/admin/institutions/${instId}/documents/${docId}`);
  };

  const handleToggleReportPreview = async () => {
    if (!selected) return;
    if (reportPreviewMode === 'PDF') {
      setReportPreviewMode('STRUCTURED');
      return;
    }
    setReportPreviewMode('PDF');
    if (previewPdfUrl) return;
    setPreviewPdfLoading(true);
    setPreviewPdfError(null);
    const res = await fetchPrivateDocumentBlob(
      `/api/admin/institutions/${selected.id}/inspection-report/pdf?inline=true`
    );
    if (res.status === 'LIVE' && res.data) {
      setPreviewPdfUrl(res.data.objectUrl);
    } else {
      setPreviewPdfError(
        res.message || 'Unable to load inspection report preview.'
      );
    }
    setPreviewPdfLoading(false);
  };

  const handleCloseReportModal = () => {
    setShowFullReportModal(false);
    setReportPreviewMode('STRUCTURED');
  };

  const handleAssignOfficer = async () => {
    if (!selected || !assignOfficerId) return;
    setIsMutating(true);
    setActionFeedback(null);
    if (
      isReassignOpen &&
      selected.assignmentId &&
      selected.assignmentStatus !== 'COMPLETED' &&
      selected.assignmentStatus !== 'CANCELLED'
    ) {
      const res = await reassignInspectionAssignment(selected.assignmentId, {
        officerId: assignOfficerId,
        scheduledAt: visitDate,
      });
      if (res.status === 'LIVE') {
        setIsReassignOpen(false);
        await load();
        setActionFeedback('Inspection rescheduled / reassigned from backend.');
      } else {
        setActionFeedback(res.message || 'Unable to reassign inspection.');
      }
      setIsMutating(false);
      return;
    }

    const res = await assignInstitutionOfficer(selected.id, {
      officerId: assignOfficerId,
      scheduledVisitAt: visitDate,
    });
    if (res.status === 'LIVE' && res.data) {
      setInstitutions((prev) =>
        prev.map((i) => (i.id === res.data!.id ? res.data! : i))
      );
      setIsReassignOpen(false);
      await load();
      setActionFeedback('Field Officer assigned and physical visit scheduled.');
    } else {
      setActionFeedback(res.message || 'Unable to assign Field Officer.');
    }
    setIsMutating(false);
  };

  const handleDecision = async (
    decision:
      | Extract<
          InstitutionVerificationStatus,
          'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUIRED'
        >
      | 'REINSPECTION_REQUESTED'
  ) => {
    if (!selected) return;
    if (decision === 'APPROVED' && !activeReport) {
      setActionFeedback(
        'Cannot approve institution before its inspection report has been generated.'
      );
      return;
    }
    const trimmed = decisionRemarks.trim();
    if (
      (decision === 'CORRECTIONS_REQUIRED' ||
        decision === 'REINSPECTION_REQUESTED') &&
      !trimmed
    ) {
      setActionFeedback('Enter decision remarks before confirming.');
      return;
    }
    const remarksPayload =
      trimmed ||
      (decision === 'APPROVED'
        ? 'Approved by Admin after verification review.'
        : 'Rejected by Admin after verification review.');

    setIsMutating(true);
    setActionFeedback(null);
    const res = await submitInstitutionDecision(selected.id, {
      decision,
      remarks: remarksPayload,
    });
    if (res.status === 'LIVE' && res.data) {
      const updated = res.data;
      setInstitutions((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i))
      );
      setSelectedId(updated.id);
      if (scope !== 'ALL' && scope !== updated.verificationStatus) {
        setScope('ALL');
      }
      setDecisionRemarks('');
      setActionFeedback(`Decision recorded: ${decision.replace(/_/g, ' ')}.`);
    } else {
      setActionFeedback(res.message || 'Unable to record decision.');
    }
    setIsMutating(false);
  };

  return (
    <div className="space-y-4">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/institutions"
        message={message}
        onRetry={() => void load()}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'PENDING', label: 'Pending' },
              { key: 'INSPECTION_SCHEDULED', label: 'Scheduled' },
              { key: 'INSPECTION_COMPLETED', label: 'Report Ready' },
              { key: 'CORRECTIONS_REQUIRED', label: 'Corrections' },
              { key: 'REINSPECTION_REQUESTED', label: 'Reinspect' },
              { key: 'APPROVED', label: 'Approved' },
              { key: 'REJECTED', label: 'Rejected' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setScope(tab.key)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                scope === tab.key
                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                  : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8A6A5C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search institution or city..."
            className="h-9 w-full rounded-full border border-[#EBD4C6] bg-[#FCF4EE] pr-4 pl-9 text-xs text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div role="status" className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]">
          Loading institution applications...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No institution applications available"
          description="Institution submissions will appear here once /api/admin/institutions is implemented."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          {/* Clean Divided List */}
          <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] xl:col-span-5">
            <ul className="divide-y divide-[#EBD4C6]">
              {filtered.map((inst) => {
                const isSelected = selected?.id === inst.id;
                return (
                  <li key={inst.id} className="relative overflow-hidden">
                    <DecisionWatermark
                      key={`inst-card-wm-${inst.id}-${inst.verificationStatus}`}
                      status={inst.verificationStatus}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => handleSelectInstitution(inst.id)}
                      className={`relative z-10 w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-l-4 border-l-[#B85F38] bg-[#F2D9C9]/45'
                          : 'hover:bg-[#F6E8DF]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#2B1A12]">
                            {inst.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                            {inst.institutionType === 'ORPHANAGE'
                              ? 'Orphanage'
                              : 'Old-Age Home'}{' '}
                            · {inst.address.city}
                            {inst.assignedOfficerName
                              ? ` · Officer: ${inst.assignedOfficerName}`
                              : ''}
                          </p>
                          {inst.rescheduleRequest?.status === 'PENDING' && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#C26A3F]/45 bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold text-[#8E2A1E]">
                              <CalendarClock className="h-3 w-3" />
                              Reschedule Requested ({inst.rescheduleRequest.requestedDate ?? 'Date requested'})
                            </p>
                          )}
                        </div>
                        <StatusBadge status={inst.verificationStatus} />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Streamlined Single Inspector */}
          {selected && (
            <div
              ref={inspectorRef}
              className="relative scroll-mt-24 space-y-5 overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 sm:p-6 xl:sticky xl:top-20 xl:col-span-7"
            >
              <DecisionWatermark
                key={`inst-detail-wm-${selected.id}-${selected.verificationStatus}`}
                status={selected.verificationStatus}
              />
              <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b border-[#EBD4C6] pb-4">
                <div>
                  <h2 className="font-display text-2xl text-[#2B1A12]">
                    {selected.name}
                  </h2>
                  <p className="text-xs text-[#8A6A5C]">
                    Reg: {selected.registrationNumber ?? 'N/A'} · Applied{' '}
                    {selected.submittedAt}
                  </p>
                </div>
                <div className="inline-flex rounded-full border border-[#EBD4C6] bg-[#F6E8DF] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPanelTab('overview')}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                      panelTab === 'overview'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C]'
                    }`}
                  >
                    Details &amp; Docs
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanelTab('verification')}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                      panelTab === 'verification'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C]'
                    }`}
                  >
                    Inspection &amp; Decision
                  </button>
                </div>
              </div>

              {panelTab === 'overview' ? (
                <div className="relative z-10 space-y-5">
                  <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[#8A6A5C]">Representative</dt>
                      <dd className="font-semibold text-[#2B1A12]">
                        {selected.representativeName ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8A6A5C]">Contact</dt>
                      <dd className="font-semibold text-[#2B1A12]">
                        {selected.contactPhone} · {selected.contactEmail}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8A6A5C]">Address</dt>
                      <dd className="font-semibold text-[#2B1A12]">
                        {selected.address.street}, {selected.address.city},{' '}
                        {selected.address.state}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8A6A5C]">Capacity</dt>
                      <dd className="font-semibold text-[#2B1A12]">
                        {selected.residentCapacity ?? '—'}
                      </dd>
                    </div>
                  </dl>

                  <div className="space-y-2 border-t border-[#EBD4C6] pt-4">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3A2016]">
                      <Lock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                      Private Documents ({(selected.documents ?? []).length})
                    </p>
                    {(selected.documents ?? []).length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/40 px-3.5 py-2.5 text-xs text-[#8A6A5C]">
                        No verification documents submitted yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#EBD4C6] rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/40">
                        {(selected.documents ?? []).map((doc) => (
                          <li
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                          >
                            <span className="inline-flex min-w-0 items-center gap-2 font-medium text-[#2B1A12]">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" />
                              <span className="truncate">{doc.originalFileName}</span>
                              {doc.fileAvailable === false && (
                                <span className="rounded-full border border-[#A8382A]/35 bg-[#A8382A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A8382A]">
                                  Missing on server host
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleViewDocument(selected.id, doc.id)}
                              className="cursor-pointer font-semibold text-[#B85F38] hover:underline"
                            >
                              Inspect
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {(selected.verificationHistory ?? []).length > 0 && (
                    <div className="space-y-2 border-t border-[#EBD4C6] pt-4">
                      <p className="text-xs font-bold text-[#3A2016]">
                        Verification History
                      </p>
                      <ul className="space-y-1.5 text-[11px] text-[#5E4133]">
                        {(selected.verificationHistory ?? []).map((entry) => (
                          <li
                            key={entry.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F6E8DF]/45 px-3 py-2"
                          >
                            <span>
                              <strong className="text-[#2B1A12]">{entry.action}</strong>{' '}
                              by {entry.actorName}
                              {entry.remarks ? ` — "${entry.remarks}"` : ''}
                            </span>
                            <span className="text-[#8A6A5C]">{entry.timestamp}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative z-10 space-y-5">
                  {selected.assignedOfficerId && (
                    <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#3A2016]">
                          <UserCheck className="h-4 w-4 text-[#B85F38]" />
                          Assigned Field Officer: {selected.assignedOfficerName ?? 'Assigned Officer'}
                        </span>
                        {selected.assignmentStatus && (
                          <StatusBadge status={selected.assignmentStatus} />
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#8A6A5C]">
                        {selected.assignedAt && (
                          <span>Assigned: <strong className="text-[#2B1A12]">{selected.assignedAt}</strong></span>
                        )}
                        {selected.scheduledVisitAt && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3.5 w-3.5 text-[#B85F38]" />
                            Scheduled Visit: <strong className="text-[#2B1A12]">{selected.scheduledVisitAt}</strong>
                          </span>
                        )}
                      </div>
                      {!isReassignOpen &&
                        selected.assignmentStatus !== 'COMPLETED' &&
                        selected.assignmentStatus !== 'CANCELLED' &&
                        selected.assignmentStatus !== 'REINSPECTION_REQUESTED' &&
                        selected.verificationStatus !== 'APPROVED' &&
                        selected.verificationStatus !== 'REJECTED' && (
                          <div className="mt-3 flex items-center justify-between border-t border-[#EBD4C6]/75 pt-2.5">
                            <span className="font-semibold text-[#3A2016]">
                              Officer already assigned
                            </span>
                            <Button
                              type="button"
                              variant="secondary"
                              className="min-h-[32px] px-3 py-1 text-xs"
                              onClick={() => setIsReassignOpen(true)}
                            >
                              Reassign / Reschedule
                            </Button>
                          </div>
                        )}
                    </div>
                  )}

                  {selected.rescheduleRequest && (
                    <div
                      className={`rounded-xl border p-4 text-xs ${
                        selected.rescheduleRequest.status === 'PENDING'
                          ? 'border-[#C26A3F]/50 bg-[#F2D9C9]/65'
                          : 'border-[#EBD4C6] bg-[#F6E8DF]/55'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 font-bold text-[#3A2016]">
                          <CalendarClock className="h-4 w-4 text-[#B85F38]" />
                          Visit Reschedule Request ({selected.name})
                        </p>
                        <StatusBadge
                          status={selected.rescheduleRequest.status}
                          label={
                            selected.rescheduleRequest.status === 'PENDING'
                              ? 'Pending Reschedule'
                              : 'Resolved'
                          }
                        />
                      </div>
                      <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <dt className="text-[11px] text-[#8A6A5C]">Requested By</dt>
                          <dd className="font-semibold text-[#2B1A12]">
                            {selected.rescheduleRequest.requestedByRole === 'VERIFICATION_OFFICER'
                              ? `Field Officer (${selected.assignedOfficerName ?? 'Officer'})`
                              : 'Institution Representative'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#8A6A5C]">Original Visit Schedule</dt>
                          <dd className="font-semibold text-[#2B1A12]">
                            {selected.scheduledVisitAt ?? 'Not recorded'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#8A6A5C]">Requested New Date &amp; Time</dt>
                          <dd className="font-semibold text-[#2B1A12]">
                            {selected.rescheduleRequest.requestedDate ?? 'Unspecified'}
                            {selected.rescheduleRequest.requestedTime
                              ? ` · ${selected.rescheduleRequest.requestedTime}`
                              : ''}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#8A6A5C]">Assigned Field Officer</dt>
                          <dd className="font-semibold text-[#2B1A12]">
                            {selected.assignedOfficerName ?? 'Unassigned'}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-2 text-[11px] text-[#3A2016]">
                        <strong>Reason:</strong> {selected.rescheduleRequest.reason}
                      </p>
                      {selected.rescheduleRequest.resolvedNote && (
                        <p className="mt-1 text-[11px] text-[#8A6A5C]">
                          {selected.rescheduleRequest.resolvedNote}
                        </p>
                      )}
                      {selected.rescheduleRequest.status === 'PENDING' &&
                        selected.verificationStatus !== 'APPROVED' &&
                        selected.verificationStatus !== 'REJECTED' && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              className="min-h-[32px] px-3 py-1 text-xs"
                              onClick={() => {
                                if (selected.rescheduleRequest?.requestedDateIso) {
                                  setVisitDate(
                                    selected.rescheduleRequest.requestedDateIso.split('T')[0]
                                  );
                                }
                                setIsReassignOpen(true);
                              }}
                            >
                              Update Schedule / Reassign Officer
                            </Button>
                          </div>
                        )}
                    </div>
                  )}

                  {activeReport ? (
                    <div className="space-y-4 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EBD4C6] pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#2B1A12]">
                              <FileCheck2 className="h-4 w-4 text-[#B85F38]" />
                              Generated Field Officer Report
                            </span>
                            {activeReport.reportCode && (
                              <span className="rounded-md border border-[#EBD4C6] bg-[#FCF4EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5E4133]">
                                {activeReport.reportCode}
                              </span>
                            )}
                            {activeReport.visitNumber !== undefined && (
                              <span className="rounded-md bg-[#E9B68F]/40 px-2 py-0.5 text-[10px] font-semibold text-[#3A2016]">
                                Visit #{activeReport.visitNumber}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-[#8A6A5C]">
                            Inspector:{' '}
                            <span className="font-semibold text-[#3A2016]">
                              {activeReport.officerName}
                            </span>
                            {activeReport.startedAt ? ` · Started ${activeReport.startedAt}` : ''}
                            {` · Submitted ${activeReport.submittedAt}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            icon={RefreshCw}
                            iconPosition="left"
                            className="min-h-[34px] px-3 py-1.5 text-xs"
                            disabled={reportLoadingId === selected.id}
                            onClick={() => void loadInspectionReport(selected.id)}
                          >
                            Refresh
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            icon={ExternalLink}
                            iconPosition="left"
                            className="min-h-[34px] px-3 py-1.5 text-xs"
                            onClick={() => {
                              setReportPreviewMode('STRUCTURED');
                              setShowFullReportModal(true);
                            }}
                          >
                            Full Report
                          </Button>
                          {activeReport.reportDocumentId && (
                            <Button
                              type="button"
                              variant="secondary"
                              icon={Download}
                              iconPosition="left"
                              className="min-h-[34px] px-3 py-1.5 text-xs"
                              onClick={() =>
                                void handleViewDocument(
                                  selected.id,
                                  activeReport.reportDocumentId!
                                )
                              }
                            >
                              {activeReport.reportDocumentName || 'Report PDF'}
                            </Button>
                          )}
                        </div>
                      </div>

                      {activeReport.summaryCounts && (
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                            <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                              Verified Checks
                            </p>
                            <p className="mt-1 font-display text-lg text-[#2B1A12]">
                              {activeReport.summaryCounts.verified} / {activeReport.summaryCounts.total}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                            <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                              Not Verified
                            </p>
                            <p className="mt-1 font-display text-lg text-[#A8382A]">
                              {activeReport.summaryCounts.notVerified}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                            <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                              Clarifications
                            </p>
                            <p className="mt-1 font-display text-lg text-[#B85F38]">
                              {activeReport.summaryCounts.needsClarification}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                            <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                              Declared Capacity
                            </p>
                            <p className="mt-1 font-display text-lg text-[#2B1A12]">
                              {activeReport.verifiedCapacity ??
                                activeReport.institutionSnapshot?.residentCapacity ??
                                selected.residentCapacity ??
                                '—'}
                            </p>
                          </div>
                        </div>
                      )}

                      {(activeReport.infrastructureStatus ||
                        activeReport.hygieneStatus ||
                        activeReport.residentCareStatus) && (
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          {activeReport.infrastructureStatus && (
                            <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                              <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                                Infrastructure
                              </p>
                              <div className="mt-1">
                                <StatusBadge status={activeReport.infrastructureStatus} />
                              </div>
                            </div>
                          )}
                          {activeReport.hygieneStatus && (
                            <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                              <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                                Hygiene &amp; Safety
                              </p>
                              <div className="mt-1">
                                <StatusBadge status={activeReport.hygieneStatus} />
                              </div>
                            </div>
                          )}
                          {activeReport.residentCareStatus && (
                            <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                              <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                                Resident Care
                              </p>
                              <div className="mt-1">
                                <StatusBadge status={activeReport.residentCareStatus} />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                        <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                          Inspector Overall Summary
                        </p>
                        <p className="mt-1 leading-relaxed text-[#3A2016]">
                          {activeReport.overallSummary ||
                            activeReport.findings ||
                            'No summary observations recorded.'}
                        </p>
                        {activeReport.officerNotes && (
                          <p className="mt-2 border-t border-[#EBD4C6]/70 pt-2 text-[11px] text-[#5E4133]">
                            <span className="font-semibold">Additional Notes:</span>{' '}
                            {activeReport.officerNotes}
                          </p>
                        )}
                      </div>

                      {activeReport.issuesIdentified &&
                        activeReport.issuesIdentified.length > 0 && (
                          <div className="rounded-lg border border-[#A8382A]/30 bg-[#A8382A]/8 p-3">
                            <p className="text-[10px] font-bold tracking-wide text-[#A8382A] uppercase">
                              Issues Identified ({activeReport.issuesIdentified.length})
                            </p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-[#3A2016]">
                              {activeReport.issuesIdentified.map((issue, idx) => (
                                <li key={`issue-${idx}`}>{issue}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                      {activeReport.evidenceReferences &&
                        activeReport.evidenceReferences.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                              Uploaded Inspection Evidence ({activeReport.evidenceReferences.length})
                            </p>
                            <ul className="divide-y divide-[#EBD4C6] rounded-lg border border-[#EBD4C6] bg-[#FCF4EE]">
                              {activeReport.evidenceReferences.map((ev) => (
                                <li
                                  key={ev.evidenceId}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                >
                                  <div>
                                    <span className="font-semibold text-[#2B1A12]">
                                      {ev.category.replace(/_/g, ' ')}
                                    </span>
                                    {ev.description ? ` — ${ev.description}` : ''}
                                    <p className="text-[11px] text-[#8A6A5C]">
                                      {ev.originalName}
                                      {ev.uploadedAt ? ` · ${ev.uploadedAt}` : ''}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleViewSecureEndpoint(ev.secureEndpoint)}
                                    className="cursor-pointer font-semibold text-[#B85F38] hover:underline"
                                  >
                                    Inspect
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                      {groupedChecklist.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] font-semibold tracking-wide text-[#8A6A5C] uppercase">
                              Checklist Sections ({activeReport.checklistFindings?.length ?? 0} checks)
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowFullReportModal(true)}
                              className="cursor-pointer text-[11px] font-semibold text-[#B85F38] hover:underline"
                            >
                              View All {activeReport.checklistFindings?.length ?? 0} Items →
                            </button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {groupedChecklist.map(([sectionKey, items]) => {
                              const verifiedCount = items.filter(
                                (i) => i.result === 'VERIFIED'
                              ).length;
                              return (
                                <div
                                  key={sectionKey}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2"
                                >
                                  <span className="font-semibold text-[#2B1A12]">
                                    {sectionKey.replace(/_/g, ' ')}
                                  </span>
                                  <StatusBadge
                                    status={
                                      verifiedCount === items.length
                                        ? 'VERIFIED'
                                        : 'NEEDS_CLARIFICATION'
                                    }
                                    label={`${verifiedCount}/${items.length} VERIFIED`}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-xs text-[#8A6A5C]">
                        <span>
                          {reportLoadingId === selected.id
                            ? 'Fetching generated Field Officer inspection report...'
                            : reportNotice ??
                              'No generated Field Officer inspection report submitted yet for this institution.'}
                        </span>
                          <Button
                            type="button"
                            variant="secondary"
                            icon={RefreshCw}
                            iconPosition="left"
                            className="min-h-[34px] px-3 py-1.5 text-xs"
                            disabled={reportLoadingId === selected.id}
                            onClick={() => void loadInspectionReport(selected.id)}
                          >
                            Check Report
                          </Button>
                      </div>
                    </div>
                  )}

                  {(!selected.assignedOfficerId ||
                    selected.assignmentStatus === 'CANCELLED' ||
                    selected.assignmentStatus === 'REINSPECTION_REQUESTED' ||
                    selected.verificationStatus === 'REINSPECTION_REQUESTED' ||
                    isReassignOpen) &&
                    selected.verificationStatus !== 'APPROVED' &&
                    selected.verificationStatus !== 'REJECTED' && (
                    <div className="space-y-2.5 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3A2016]">
                          <UserCheck className="h-3.5 w-3.5 text-[#B85F38]" />
                          {selected.verificationStatus === 'REINSPECTION_REQUESTED'
                            ? 'Reassign Field Officer for Re-inspection'
                            : isReassignOpen
                              ? 'Reassign or Reschedule Field Officer'
                              : 'Assign Field Officer'}
                        </p>
                        {isReassignOpen && (
                          <button
                            type="button"
                            onClick={() => setIsReassignOpen(false)}
                            className="cursor-pointer text-[11px] font-semibold text-[#8A6A5C] hover:underline"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          aria-label="Select Field Officer"
                          value={assignOfficerId}
                          onChange={(e) => setAssignOfficerId(e.target.value)}
                          className="h-9 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 text-xs"
                        >
                          {officers.length === 0 ? (
                            <option value="">No officers</option>
                          ) : (
                            officers.map((off) => (
                              <option key={off.id} value={off.id}>
                                {off.name} ({off.activeAssignmentsCount} active)
                              </option>
                            ))
                          )}
                        </select>
                        <input
                          type="date"
                          aria-label="Visit Date"
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value)}
                          className="h-9 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 text-xs"
                        />
                        <Button
                          variant="secondary"
                          icon={CalendarClock}
                          disabled={isMutating || !assignOfficerId}
                          onClick={() => void handleAssignOfficer()}
                        >
                          {isReassignOpen ? 'Save Schedule' : 'Assign'}
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3 border-t border-[#EBD4C6] pt-4">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3A2016]">
                      <ClipboardCheck className="h-3.5 w-3.5 text-[#B85F38]" />
                      Final Admin Decision
                    </p>
                    <textarea
                      rows={2}
                      value={decisionRemarks}
                      onChange={(e) => setDecisionRemarks(e.target.value)}
                      placeholder="Enter verification remarks..."
                      className="w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 p-3 text-xs text-[#2B1A12]"
                    />
                    {selected.verificationStatus !== 'APPROVED' && !activeReport && (
                      <p
                        role="status"
                        className="rounded-xl border border-[#B85F38]/30 bg-[#F2D9C9]/65 px-3 py-2 text-xs font-medium text-[#8F4322]"
                      >
                        An inspection report must be generated before this institution can be approved.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        icon={CheckCircle2}
                        disabled={
                          isMutating ||
                          selected.verificationStatus === 'APPROVED' ||
                          !activeReport
                        }
                        onClick={() => void handleDecision('APPROVED')}
                      >
                        {selected.verificationStatus === 'APPROVED' ? 'Approved' : 'Approve'}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={isMutating}
                        onClick={() => void handleDecision('CORRECTIONS_REQUIRED')}
                      >
                        Corrections
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={isMutating}
                        onClick={() => void handleDecision('REINSPECTION_REQUESTED')}
                      >
                        Reinspect
                      </Button>
                      <Button
                        variant="danger"
                        icon={XCircle}
                        disabled={isMutating || selected.verificationStatus === 'REJECTED'}
                        onClick={() => void handleDecision('REJECTED')}
                      >
                        {selected.verificationStatus === 'REJECTED' ? 'Rejected' : 'Reject'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {actionFeedback && (
                <p role="status" className="text-xs font-semibold text-[#B85F38]">
                  {actionFeedback}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {showFullReportModal && selected && activeReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="full-report-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A12]/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_18px_50px_rgba(43,26,18,0.28)]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EBD4C6] bg-[#FCF4EE] px-6 py-4">
              <div>
                <p className="text-[11px] font-bold tracking-widest text-[#B85F38] uppercase">
                  HRIDAYA Field Inspection Report
                </p>
                <h3
                  id="full-report-title"
                  className="font-['Abril_Fatface'] text-xl text-[#2B1A12]"
                >
                  {selected.name}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={reportPreviewMode === 'PDF' ? 'primary' : 'secondary'}
                  icon={reportPreviewMode === 'PDF' ? FileText : Eye}
                  iconPosition="left"
                  disabled={previewPdfLoading}
                  className="min-h-[36px] px-3.5 py-1.5 text-xs"
                  onClick={() => void handleToggleReportPreview()}
                >
                  {previewPdfLoading
                    ? 'Loading Preview...'
                    : reportPreviewMode === 'PDF'
                    ? 'Structured View'
                    : 'Preview Report'}
                </Button>
                <button
                  type="button"
                  aria-label="Close full report"
                  onClick={handleCloseReportModal}
                  className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#F6E8DF] p-2 text-[#3A2016] hover:bg-[#E9B68F]/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {reportPreviewMode === 'PDF' ? (
              <div className="space-y-3 p-6">
                {previewPdfLoading ? (
                  <div className="flex h-[65vh] items-center justify-center rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/40 text-xs font-medium text-[#8A6A5C]">
                    Generating live inspection report preview...
                  </div>
                ) : previewPdfError ? (
                  <div className="rounded-xl border border-[#A8382A]/30 bg-[#A8382A]/8 p-6 text-center text-xs text-[#A8382A]">
                    <p className="font-semibold">{previewPdfError}</p>
                    <Button
                      type="button"
                      variant="secondary"
                      className="mt-3"
                      onClick={() => {
                        setPreviewPdfUrl(null);
                        setReportPreviewMode('STRUCTURED');
                        void handleToggleReportPreview();
                      }}
                    >
                      Retry Preview
                    </Button>
                  </div>
                ) : previewPdfUrl ? (
                  <iframe
                    src={previewPdfUrl}
                    title={`Inspection report preview for ${selected.name}`}
                    className="h-[72vh] w-full rounded-xl border border-[#EBD4C6] bg-white"
                  />
                ) : null}
              </div>
            ) : (
            <div className="space-y-5 p-6 text-xs text-[#3A2016]">
              <div className="grid gap-3 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Report Reference
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-[#2B1A12]">
                    {activeReport.reportCode ?? activeReport.id}
                  </p>
                  {activeReport.checklistVersion && (
                    <p className="text-[10px] text-[#8A6A5C]">
                      Checklist v{activeReport.checklistVersion}
                      {activeReport.visitNumber !== undefined
                        ? ` · Visit #${activeReport.visitNumber}`
                        : ''}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Inspecting Officer
                  </p>
                  <p className="mt-0.5 font-bold text-[#2B1A12]">
                    {activeReport.officerName}
                  </p>
                  {(activeReport.officerEmail || activeReport.officerPhone) && (
                    <p className="text-[10px] text-[#8A6A5C]">
                      {[activeReport.officerPhone, activeReport.officerEmail]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Visit / Submission
                  </p>
                  <p className="mt-0.5 font-semibold text-[#2B1A12]">
                    Submitted {activeReport.submittedAt}
                  </p>
                  {(activeReport.startedAt || activeReport.visitDate) && (
                    <p className="text-[10px] text-[#8A6A5C]">
                      Started {activeReport.startedAt ?? activeReport.visitDate}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Inspection Outcome
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {activeReport.overallOutcome && (
                      <StatusBadge status={activeReport.overallOutcome} />
                    )}
                    {activeReport.recommendation && !activeReport.overallOutcome && (
                      <StatusBadge status={activeReport.recommendation} />
                    )}
                    {activeReport.adminReviewStatus && (
                      <StatusBadge status={activeReport.adminReviewStatus} />
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-4">
                  <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                    Institution Snapshot (At Inspection)
                  </p>
                  <p className="mt-1 font-semibold text-[#2B1A12]">
                    {(activeReport.institutionSnapshot?.institutionType ?? selected.institutionType).replace(
                      /_/g,
                      ' '
                    )}{' '}
                    · Reg:{' '}
                    {activeReport.institutionSnapshot?.registrationNumber ??
                      selected.registrationNumber ??
                      'N/A'}
                  </p>
                  <p className="mt-1 text-[#5E4133]">
                    {activeReport.institutionSnapshot?.addressText ??
                      `${selected.address.street}, ${selected.address.city}, ${selected.address.state}`}
                  </p>
                  {(activeReport.institutionSnapshot?.representativeName ||
                    selected.representativeName) && (
                    <p className="mt-1 text-[#5E4133]">
                      Representative:{' '}
                      <span className="font-semibold text-[#2B1A12]">
                        {activeReport.institutionSnapshot?.representativeName ??
                          selected.representativeName}
                      </span>
                      {activeReport.institutionSnapshot?.representativeDesignation
                        ? ` (${activeReport.institutionSnapshot.representativeDesignation})`
                        : ''}
                    </p>
                  )}
                  <p className="mt-1 text-[#5E4133]">
                    Capacity:{' '}
                    <span className="font-semibold text-[#2B1A12]">
                      {activeReport.verifiedCapacity ??
                        activeReport.institutionSnapshot?.residentCapacity ??
                        selected.residentCapacity ??
                        '—'}
                    </span>
                  </p>
                </div>

                {activeReport.summaryCounts && (
                  <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-4">
                    <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                      Verification Summary Counts
                    </p>
                    <dl className="mt-2 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <dt>Verified</dt>
                        <dd className="font-bold text-[var(--hridaya-success-icon)]">
                          {activeReport.summaryCounts.verified} / {activeReport.summaryCounts.total}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt>Not Verified</dt>
                        <dd className="font-bold text-[#A8382A]">
                          {activeReport.summaryCounts.notVerified}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt>Needs Clarification</dt>
                        <dd className="font-bold text-[#B85F38]">
                          {activeReport.summaryCounts.needsClarification}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt>Not Applicable</dt>
                        <dd className="font-semibold text-[#8A6A5C]">
                          {activeReport.summaryCounts.notApplicable}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/40 p-4">
                <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                  Overall Summary &amp; Observations
                </p>
                <p className="mt-1.5 leading-relaxed text-[#2B1A12]">
                  {activeReport.overallSummary ||
                    activeReport.findings ||
                    'No overall summary recorded.'}
                </p>
                {activeReport.officerNotes && (
                  <p className="mt-3 border-t border-[#EBD4C6] pt-2.5 text-[#5E4133]">
                    <span className="font-semibold text-[#3A2016]">Officer Notes:</span>{' '}
                    {activeReport.officerNotes}
                  </p>
                )}
              </div>

              {activeReport.evidenceReferences &&
                activeReport.evidenceReferences.length > 0 && (
                  <div>
                    <p className="mb-2 text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                      Uploaded Inspection Evidence ({activeReport.evidenceReferences.length})
                    </p>
                    <ul className="divide-y divide-[#EBD4C6] rounded-xl border border-[#EBD4C6] bg-[#FCF4EE]">
                      {activeReport.evidenceReferences.map((ev) => (
                        <li
                          key={`modal-ev-${ev.evidenceId}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                        >
                          <div>
                            <p className="font-semibold text-[#2B1A12]">
                              {ev.category.replace(/_/g, ' ')}
                              {ev.description ? ` — ${ev.description}` : ''}
                            </p>
                            <p className="text-[11px] text-[#8A6A5C]">
                              {ev.originalName}
                              {ev.uploadedAt ? ` · ${ev.uploadedAt}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleViewSecureEndpoint(ev.secureEndpoint)}
                            className="cursor-pointer font-semibold text-[#B85F38] hover:underline"
                          >
                            Inspect File
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {groupedChecklist.length > 0 && (
                <div className="space-y-4">
                  <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                    Detailed Section-by-Section Findings ({activeReport.checklistFindings?.length ?? 0})
                  </p>
                  {groupedChecklist.map(([sectionKey, items]) => (
                    <div
                      key={`modal-sec-${sectionKey}`}
                      className="overflow-hidden rounded-xl border border-[#EBD4C6] bg-[#FCF4EE]"
                    >
                      <div className="border-b border-[#EBD4C6] bg-[#F6E8DF]/75 px-4 py-2 font-bold text-[#3A2016]">
                        {sectionKey.replace(/_/g, ' ')} ({items.length})
                      </div>
                      <div className="divide-y divide-[#EBD4C6]">
                        {items.map((item) => (
                          <div
                            key={`modal-item-${item.itemId}`}
                            className="flex flex-col gap-1.5 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between"
                          >
                            <div className="space-y-0.5">
                              <p className="font-semibold text-[#2B1A12]">
                                {item.label}
                              </p>
                              <p className="text-[11px] text-[#5E4133]">
                                {item.registeredValue !== undefined && (
                                  <span>
                                    Registered: <strong>{item.registeredValue}</strong> ·{' '}
                                  </span>
                                )}
                                Observed:{' '}
                                <strong>{item.observedValue ?? '—'}</strong>
                              </p>
                              {item.remarks && (
                                <p className="text-[11px] text-[#8A6A5C]">
                                  Remarks: {item.remarks}
                                </p>
                              )}
                            </div>
                            <StatusBadge status={item.result} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
