import { useEffect, useState, type MouseEvent } from 'react';
import { AlertTriangle, Download, FileCheck2, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { parseApiError } from '../services/api';
import {
  downloadReportPdfBlob,
  fetchInspectionHistory,
} from '../services/fieldOfficer.service';
import type { InspectionHistoryItem } from '../types/fieldOfficer';

type OutcomeFilter = 'ALL' | 'COMPLIANT' | 'ISSUES_FOUND';

export function OfficerHistoryPage() {
  const [filter, setFilter] = useState<OutcomeFilter>('ALL');
  const [reports, setReports] = useState<InspectionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownloadPdf = async (
    e: MouseEvent,
    rep: InspectionHistoryItem
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDownloadingId(rep.id);
    try {
      const blob = await downloadReportPdfBlob(rep.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `HRIDAYA-Inspection-Report-${rep.reportCode}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(parseApiError(err, 'Failed to download PDF report.'));
    } finally {
      setDownloadingId(null);
    }
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchInspectionHistory(filter === 'ALL' ? undefined : filter)
      .then((res) => setReports(res))
      .catch((err) => setError(parseApiError(err, 'Unable to load inspection history.')))
      .finally(() => setLoading(false));
  }, [filter]);

  return (
    <OfficerShell
      activeSection="history"
      title="Inspection History"
      subtitle="Auditable log of all inspection reports submitted across visits."
      backTo="/"
    >
      <div className="space-y-5">
        <section className="flex flex-wrap gap-2 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 shadow-[0_4px_18px_rgba(58,32,22,0.05)]">
          {(
            [
              { id: 'ALL', label: 'All Reports' },
              { id: 'COMPLIANT', label: 'Compliant' },
              { id: 'ISSUES_FOUND', label: 'Issues Found' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                  : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </section>

        {loading ? (
          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
            Loading inspection history...
          </div>
        ) : error ? (
          <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
            <AlertTriangle className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
            {error}
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center">
            <History className="mx-auto h-8 w-8 text-[#B85F38]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-xl text-[#2B1A12]">
              No submitted reports
            </h2>
            <p className="mt-1 text-xs text-[#8A6A5C]">
              Submitted inspection reports will appear here with their report IDs and
              audit history.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {reports.map((rep) => (
              <Link
                key={rep.id}
                to={`/history/${rep.id}`}
                className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] transition-colors hover:border-[#B85F38]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
                      <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {rep.reportCode} • Visit #{rep.visitNumber}
                      </span>
                    </p>
                    <h2 className="mt-1 font-display text-xl text-[#2B1A12]">
                      {rep.institutionName}
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      rep.overallOutcome === 'COMPLIANT'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'bg-[#A8382A] text-[#FCF4EE]'
                    }`}
                  >
                    {rep.overallOutcome.replace(/_/g, ' ')}
                  </span>
                </div>

                <p className="mt-2 text-xs text-[#8A6A5C]">
                  {rep.institutionType.replace(/_/g, ' ')} • Submitted{' '}
                  {new Date(rep.submittedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#3A2016]">
                    Admin Status: {rep.adminReviewStatus.replace(/_/g, ' ')}
                  </p>
                  <button
                    type="button"
                    disabled={downloadingId === rep.id}
                    onClick={(e) => void handleDownloadPdf(e, rep)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-[11px] font-semibold text-[#3A2016] hover:border-[#B85F38] hover:bg-[#3A2016] hover:text-[#FCF4EE] disabled:opacity-60"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>{downloadingId === rep.id ? 'Downloading...' : 'Download PDF'}</span>
                  </button>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </OfficerShell>
  );
}
