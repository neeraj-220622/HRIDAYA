import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  assignInstitutionOfficer,
  fetchFieldOfficers,
  fetchInstitutionInspectionReport,
  fetchInstitutions,
  fetchPrivateDocumentBlob,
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

  const [fetchedReports, setFetchedReports] = useState<
    Record<string, InspectionReportSummary | null>
  >({});
  const [reportLoadingId, setReportLoadingId] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [showFullReportModal, setShowFullReportModal] = useState(false);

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
    ? selected.inspectionReport ?? fetchedReports[selected.id] ?? null
    : null;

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
    if (
      panelTab === 'verification' &&
      selected &&
      !selected.inspectionReport &&
      !(selected.id in fetchedReports)
    ) {
      void loadInspectionReport(selected.id);
    }
  }, [panelTab, selected, fetchedReports, loadInspectionReport]);

  const handleViewDocument = async (instId: string, docId: string) => {
    setActionFeedback(null);
    const res = await fetchPrivateDocumentBlob(
      `/api/admin/institutions/${instId}/documents/${docId}`
    );
    if (res.status === 'LIVE' && res.data) {
      const popup = window.open(res.data.objectUrl, '_blank', 'noopener,noreferrer');
      if (!popup) {
        setActionFeedback('Document loaded, but browser popup blocker prevented opening a new tab.');
      }
    } else {
      setActionFeedback(res.message || 'Unable to retrieve private document.');
    }
  };

  const handleAssignOfficer = async () => {
    if (!selected || !assignOfficerId) return;
    setIsMutating(true);
    setActionFeedback(null);
    const res = await assignInstitutionOfficer(selected.id, {
      officerId: assignOfficerId,
      scheduledVisitAt: visitDate,
    });
    if (res.status === 'LIVE' && res.data) {
      setInstitutions((prev) =>
        prev.map((i) => (i.id === res.data!.id ? res.data! : i))
      );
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
    if (!decisionRemarks.trim()) {
      setActionFeedback('Enter decision remarks before confirming.');
      return;
    }
    setIsMutating(true);
    setActionFeedback(null);
    const res = await submitInstitutionDecision(selected.id, {
      decision,
      remarks: decisionRemarks.trim(),
    });
    if (res.status === 'LIVE' && res.data) {
      setInstitutions((prev) =>
        prev.map((i) => (i.id === res.data!.id ? res.data! : i))
      );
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
                  <li key={inst.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectInstitution(inst.id)}
                      className={`w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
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
              className="scroll-mt-24 space-y-5 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 sm:p-6 xl:sticky xl:top-20 xl:col-span-7"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EBD4C6] pb-4">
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
                <div className="space-y-5">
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
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                          >
                            <span className="inline-flex items-center gap-2 font-medium text-[#2B1A12]">
                              <FileText className="h-3.5 w-3.5 text-[#B85F38]" />
                              {doc.originalFileName}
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

                  {selected.verificationHistory.length > 0 && (
                    <div className="space-y-2 border-t border-[#EBD4C6] pt-4">
                      <p className="text-xs font-bold text-[#3A2016]">
                        Verification History
                      </p>
                      <ul className="space-y-1.5 text-xs text-[#8A6A5C]">
                        {selected.verificationHistory.map((h) => (
                          <li key={h.id} className="flex justify-between gap-2">
                            <span>
                              <strong className="text-[#2B1A12]">{h.action}</strong>{' '}
                              ({h.actorName})
                            </span>
                            <span className="shrink-0">{h.timestamp}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {selected.assignedOfficerName && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#3A2016]">
                        <UserCheck className="h-3.5 w-3.5 text-[#B85F38]" />
                        Assigned Officer: {selected.assignedOfficerName}
                      </span>
                      {selected.scheduledVisitAt && (
                        <span className="inline-flex items-center gap-1 text-[#8A6A5C]">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Visit: {selected.scheduledVisitAt}
                        </span>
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
                          </div>
                          <p className="mt-1 text-[11px] text-[#8A6A5C]">
                            Inspector: <span className="font-semibold text-[#3A2016]">{activeReport.officerName}</span>
                            {activeReport.visitDate ? ` • Visited ${activeReport.visitDate}` : ''}
                            {` • Submitted ${activeReport.submittedAt}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={activeReport.recommendation} />
                          <Button
                            type="button"
                            variant="secondary"
                            icon={ExternalLink}
                            iconPosition="left"
                            className="min-h-[34px] px-3 py-1.5 text-xs"
                            onClick={() => setShowFullReportModal(true)}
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

                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
                            Infrastructure
                          </p>
                          <div className="mt-1">
                            <StatusBadge status={activeReport.infrastructureStatus} />
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
                            Hygiene & Safety
                          </p>
                          <div className="mt-1">
                            <StatusBadge status={activeReport.hygieneStatus} />
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
                            Resident Care
                          </p>
                          <div className="mt-1">
                            <StatusBadge status={activeReport.residentCareStatus} />
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
                            On-Site Documents
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <StatusBadge
                              status={activeReport.documentsVerified ? 'VERIFIED' : 'REJECTED'}
                              label={activeReport.documentsVerified ? 'VERIFIED' : 'UNVERIFIED'}
                            />
                            {activeReport.verifiedCapacity !== undefined && (
                              <span className="text-[11px] font-semibold text-[#3A2016]">
                                ({activeReport.verifiedCapacity} cap.)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
                          Inspector Findings Summary
                        </p>
                        <p className="mt-1 leading-relaxed text-[#3A2016]">
                          {activeReport.findings}
                        </p>
                        {activeReport.officerNotes && (
                          <p className="mt-2 border-t border-[#EBD4C6]/70 pt-2 text-[11px] text-[#5E4133]">
                            <span className="font-semibold">Additional Notes:</span>{' '}
                            {activeReport.officerNotes}
                          </p>
                        )}
                      </div>

                      {activeReport.checklistItems &&
                        activeReport.checklistItems.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
                              Verification Checklist ({activeReport.checklistItems.length})
                            </p>
                            <div className="divide-y divide-[#EBD4C6] rounded-lg border border-[#EBD4C6] bg-[#FCF4EE]">
                              {activeReport.checklistItems.map((item, idx) => (
                                <div
                                  key={`${item.label}-${idx}`}
                                  className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div>
                                    <p className="font-semibold text-[#2B1A12]">
                                      {item.label}
                                    </p>
                                    {item.note && (
                                      <p className="text-[11px] text-[#8A6A5C]">
                                        {item.note}
                                      </p>
                                    )}
                                  </div>
                                  <StatusBadge status={item.status} />
                                </div>
                              ))}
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

                  {(!activeReport ||
                    selected.verificationStatus === 'REINSPECTION_REQUESTED') && (
                    <div className="space-y-2.5 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3A2016]">
                        <UserCheck className="h-3.5 w-3.5 text-[#B85F38]" />
                        {selected.verificationStatus === 'REINSPECTION_REQUESTED'
                          ? 'Reassign Field Officer for Re-inspection'
                          : 'Assign Field Officer'}
                      </p>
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
                          Assign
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
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        icon={CheckCircle2}
                        disabled={isMutating}
                        onClick={() => void handleDecision('APPROVED')}
                      >
                        Approve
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
                        disabled={isMutating}
                        onClick={() => void handleDecision('REJECTED')}
                      >
                        Reject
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
                  variant="secondary"
                  icon={Printer}
                  iconPosition="left"
                  className="min-h-[36px] px-3.5 py-1.5 text-xs"
                  onClick={() => window.print()}
                >
                  Print / Save PDF
                </Button>
                <button
                  type="button"
                  aria-label="Close full report"
                  onClick={() => setShowFullReportModal(false)}
                  className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#F6E8DF] p-2 text-[#3A2016] hover:bg-[#E9B68F]/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 p-6 text-xs text-[#3A2016]">
              <div className="grid gap-3 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Report Reference
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-[#2B1A12]">
                    {activeReport.reportCode ?? activeReport.id}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Inspecting Officer
                  </p>
                  <p className="mt-0.5 font-bold text-[#2B1A12]">
                    {activeReport.officerName}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Visit / Submission
                  </p>
                  <p className="mt-0.5 font-semibold text-[#2B1A12]">
                    {activeReport.visitDate ?? activeReport.submittedAt}
                  </p>
                  {activeReport.visitDate && (
                    <p className="text-[10px] text-[#8A6A5C]">
                      Submitted {activeReport.submittedAt}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Officer Recommendation
                  </p>
                  <div className="mt-1">
                    <StatusBadge status={activeReport.recommendation} />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-4">
                  <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                    Institution Profile
                  </p>
                  <p className="mt-1 font-semibold text-[#2B1A12]">
                    {selected.institutionType.replace(/_/g, ' ')} • Reg:{' '}
                    {selected.registrationNumber ?? 'N/A'}
                  </p>
                  <p className="mt-1 text-[#5E4133]">
                    {selected.address.street}, {selected.address.city},{' '}
                    {selected.address.state}
                  </p>
                  {selected.residentCapacity !== undefined && (
                    <p className="mt-1 text-[#5E4133]">
                      Declared Capacity:{' '}
                      <span className="font-semibold">{selected.residentCapacity}</span>
                      {activeReport.verifiedCapacity !== undefined && (
                        <>
                          {' '}
                          • Verified On-Site:{' '}
                          <span className="font-semibold text-[#3A2016]">
                            {activeReport.verifiedCapacity}
                          </span>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-4">
                  <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                    Evaluation Matrix
                  </p>
                  <dl className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <dt>Infrastructure</dt>
                      <dd>
                        <StatusBadge status={activeReport.infrastructureStatus} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt>Hygiene & Safety</dt>
                      <dd>
                        <StatusBadge status={activeReport.hygieneStatus} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt>Resident Care</dt>
                      <dd>
                        <StatusBadge status={activeReport.residentCareStatus} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt>On-Site Documents</dt>
                      <dd>
                        <StatusBadge
                          status={activeReport.documentsVerified ? 'VERIFIED' : 'REJECTED'}
                          label={activeReport.documentsVerified ? 'VERIFIED' : 'UNVERIFIED'}
                        />
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/40 p-4">
                <p className="text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                  Detailed Inspection Findings
                </p>
                <p className="mt-1.5 leading-relaxed text-[#2B1A12]">
                  {activeReport.findings}
                </p>
                {activeReport.officerNotes && (
                  <p className="mt-3 border-t border-[#EBD4C6] pt-2.5 text-[#5E4133]">
                    <span className="font-semibold text-[#3A2016]">Officer Notes:</span>{' '}
                    {activeReport.officerNotes}
                  </p>
                )}
              </div>

              {activeReport.checklistItems && activeReport.checklistItems.length > 0 && (
                <div>
                  <p className="mb-2 text-[10px] font-bold tracking-wide text-[#8A6A5C] uppercase">
                    On-Site Verification Checklist
                  </p>
                  <div className="divide-y divide-[#EBD4C6] rounded-xl border border-[#EBD4C6] bg-[#FCF4EE]">
                    {activeReport.checklistItems.map((item, idx) => (
                      <div
                        key={`modal-${item.label}-${idx}`}
                        className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="font-semibold text-[#2B1A12]">{item.label}</p>
                          {item.note && (
                            <p className="text-[11px] text-[#5E4133]">{item.note}</p>
                          )}
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
