import { useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { parseApiError } from '../services/api';
import {
  downloadReportPdfBlob,
  fetchReportDetail,
} from '../services/fieldOfficer.service';
import type { InspectionReportDetail } from '../types/fieldOfficer';

export function OfficerReportDetailsPage() {
  const { reportId } = useParams<{ reportId: string }>();

  const [report, setReport] = useState<InspectionReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!reportId) return;

    setLoading(true);
    fetchReportDetail(reportId)
      .then((res) => setReport(res))
      .catch((err) => setError(parseApiError(err, 'Unable to load inspection report.')))
      .finally(() => setLoading(false));
  }, [reportId]);

  const handleDownloadPdf = async () => {
    if (!reportId || !report) return;
    setDownloading(true);
    try {
      const blob = await downloadReportPdfBlob(reportId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `HRIDAYA-Inspection-Report-${report.reportCode}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(parseApiError(err, 'Failed to download PDF report.'));
    } finally {
      setDownloading(false);
    }
  };

  const isOrphanage = report?.institutionSnapshot.institutionType === 'ORPHANAGE';
  const allFindings = report
    ? [...report.commonFindings, ...report.categoryFindings]
    : [];

  return (
    <OfficerShell
      activeSection="history"
      title={
        report
          ? isOrphanage
            ? 'Orphanage Physical Inspection Report'
            : 'Old-Age Home Physical Inspection Report'
          : 'Inspection Report'
      }
      subtitle={
        report
          ? `${report.reportCode} • ${report.institutionSnapshot.name} • Visit #${report.visitNumber}`
          : 'Submitted inspection report details'
      }
      backTo="/history"
      headerRight={
        report && (
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloading ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        )
      }
    >
      {loading ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
          Loading submitted report...
        </div>
      ) : error || !report ? (
        <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
          {error || 'Report not found.'}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-5">
          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl text-[#2B1A12]">
                {report.institutionSnapshot.name}
              </h2>
              <span className="rounded-full bg-[#3A2016] px-3 py-1 text-xs font-bold text-[#FCF4EE]">
                {report.overallOutcome.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="mt-2 text-xs text-[#5F4336]">{report.overallSummary}</p>
            <p className="mt-2 text-[11px] text-[#8A6A5C]">
              Submitted: {new Date(report.submittedAt).toLocaleString('en-IN')} •
              Yes/Verified: {report.summaryCounts.verified} • No:{' '}
              {report.summaryCounts.notVerified} • Admin Status:{' '}
              {report.adminReviewStatus.replace(/_/g, ' ')}
            </p>
          </section>

          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <h2 className="font-display text-xl text-[#2B1A12]">
              Checklist Answers ({allFindings.length})
            </h2>
            <div className="mt-3 space-y-2">
              {allFindings.map((item, idx) => (
                <div
                  key={item.itemId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 px-3.5 py-2.5 text-xs"
                >
                  <p className="font-semibold text-[#2B1A12]">
                    {idx + 1}. {item.label}
                  </p>
                  <span
                    className={`rounded-full px-3 py-0.5 text-[10px] font-bold uppercase ${
                      item.result === 'NOT_VERIFIED'
                        ? 'bg-[#A8382A] text-[#FCF4EE]'
                        : 'bg-[#3A2016] text-[#FCF4EE]'
                    }`}
                  >
                    {item.observedValue || item.result}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </OfficerShell>
  );
}
