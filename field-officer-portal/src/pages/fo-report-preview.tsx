import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Send,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { useNotifications } from '../hooks/useNotifications';
import { parseApiError } from '../services/api';
import {
  fetchVisitWorkspace,
  submitInspectionReport,
} from '../services/fieldOfficer.service';
import type { VisitWorkspace } from '../types/fieldOfficer';

export function OfficerReportPreviewPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const navigate = useNavigate();
  const { showToast } = useNotifications();

  const [workspace, setWorkspace] = useState<VisitWorkspace | null>(null);
  const [overallSummary, setOverallSummary] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visitId) return;

    setLoading(true);
    fetchVisitWorkspace(visitId)
      .then((ws) => {
        setWorkspace(ws);
        setOverallSummary(ws.visit.overallObservations || '');
      })
      .catch((err) => setError(parseApiError(err, 'Unable to load report preview.')))
      .finally(() => setLoading(false));
  }, [visitId]);

  const handleSubmitFinal = async () => {
    setError(null);
    if (!visitId) return;

    setSubmitting(true);
    try {
      const report = await submitInspectionReport(visitId, {
        overallObservations: overallSummary.trim(),
      });
      showToast({
        toastType: 'SUCCESS',
        title: 'Inspection Report Submitted',
        message: `Report ${report.reportCode} has been submitted for Admin review.`,
      });
      navigate(`/history/${report.id}`, { replace: true });
    } catch (err) {
      setError(parseApiError(err, 'Failed to submit inspection report.'));
    } finally {
      setSubmitting(false);
    }
  };

  const isOrphanage = workspace?.institution.institutionType === 'ORPHANAGE';
  const reportHeading = isOrphanage
    ? 'ORPHANAGE PHYSICAL INSPECTION REPORT'
    : 'OLD-AGE HOME PHYSICAL INSPECTION REPORT';

  const items = workspace?.visit.checklistResponses ?? [];
  const yesCount = items.filter((i) => i.result === 'VERIFIED').length;
  const noCount = items.filter((i) => i.result === 'NOT_VERIFIED').length;
  const answeredCount = items.filter((i) => Boolean(i.observedValue?.trim())).length;

  return (
    <OfficerShell
      activeSection="assignments"
      title={reportHeading}
      subtitle="Review generated report from your saved checklist answers before submitting to Admin."
      backTo={`/visits/${visitId}/evidence`}
    >
      {loading ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
          Building report preview from saved visit data...
        </div>
      ) : !workspace ? (
        <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
          {error || 'Visit not found.'}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/35 bg-[#FCF4EE] px-4 py-3 text-xs font-medium text-[#A8382A]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Institution Snapshot */}
          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <h2 className="font-display text-xl text-[#2B1A12]">
              1. Institution &amp; Registration Summary
            </h2>
            <dl className="mt-3 grid grid-cols-1 gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[#8A6A5C]">Institution</dt>
                <dd className="font-bold text-[#2B1A12]">{workspace.institution.name}</dd>
              </div>
              <div>
                <dt className="text-[#8A6A5C]">Template / Visit</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {isOrphanage ? 'Orphanage Report' : 'Old-Age Home Report'} • Visit #
                  {workspace.visit.visitNumber}
                </dd>
              </div>
              <div>
                <dt className="text-[#8A6A5C]">Registration No.</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {workspace.institution.registrationNumber || 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-[#8A6A5C]">Declared Capacity</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {workspace.institution.residentCapacity ?? 'Not specified'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[#8A6A5C]">Registered Address</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {workspace.institution.addressText}
                </dd>
              </div>
            </dl>
          </section>

          {/* Factual Checklist Summary */}
          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl text-[#2B1A12]">
                2. Checklist Findings ({answeredCount} / {items.length} Answered)
              </h2>
              <p className="text-xs font-semibold text-[#3A2016]">
                Yes / Verified: {yesCount} • No: {noCount}
              </p>
            </div>

            <div className="mt-3 space-y-2">
              {items.map((item, idx) => {
                const ansLabel =
                  item.observedValue === 'Yes' || item.result === 'VERIFIED'
                    ? 'YES'
                    : item.observedValue === 'No' || item.result === 'NOT_VERIFIED'
                      ? 'NO'
                      : item.observedValue || 'UNANSWERED';
                return (
                  <div
                    key={item.itemId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#2B1A12]">
                        {idx + 1}. {item.label}
                      </p>
                      {item.remarks && (
                        <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                          Note: {item.remarks}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-0.5 text-[10px] font-bold uppercase ${
                        item.result === 'NOT_VERIFIED'
                          ? 'bg-[#A8382A] text-[#FCF4EE]'
                          : item.result === 'VERIFIED'
                            ? 'bg-[#3A2016] text-[#FCF4EE]'
                            : 'bg-[#EBD4C6] text-[#5F4336]'
                      }`}
                    >
                      {item.observedValue &&
                      item.observedValue !== 'Yes' &&
                      item.observedValue !== 'No'
                        ? `Count: ${item.observedValue}`
                        : ansLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Additional Observations & Final Submission */}
          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <h2 className="font-display text-xl text-[#2B1A12]">
              3. Additional Observations &amp; Submission
            </h2>

            <div className="mt-3 text-xs">
              <label className="block font-semibold text-[#8A6A5C]">
                Additional Observations / Other Important Information (Optional)
              </label>
              <textarea
                rows={3}
                value={overallSummary}
                onChange={(e) => setOverallSummary(e.target.value)}
                placeholder="Optional additional observations..."
                className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-xs text-[#2B1A12]"
              />
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/70 px-4 py-3 text-[11px] text-[#5F4336]">
              <FileCheck2 className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <span>
                Evidence attached: <strong>{workspace.evidence.length}</strong> file(s).
                Field Officers submit factual reports for Admin review; final approval or
                rejection is determined solely by Admin.
              </span>
            </div>

            {!confirmOpen ? (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#3A2016] py-3 text-sm font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Submit Inspection Report to Admin</span>
              </button>
            ) : (
              <div className="mt-5 rounded-2xl border-2 border-[#B85F38] bg-[#F6E8DF] p-4">
                <p className="font-display text-lg text-[#2B1A12]">
                  Confirm Final Report Submission
                </p>
                <p className="mt-1 text-xs text-[#5F4336]">
                  Once submitted, this visit and report are locked for Admin audit and cannot be overwritten.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmitFinal()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#B85F38] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? 'Submitting...' : 'Confirm & Submit'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirmOpen(false)}
                    className="rounded-full border border-[#D9C0B0] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </OfficerShell>
  );
}
