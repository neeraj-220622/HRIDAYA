import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Eye,
  FileText,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { AssignmentStatusBadge } from '../components/fo-status-badge';
import { parseApiError } from '../services/api';
import {
  fetchAssignmentDetail,
  fetchInstitutionDocumentBlob,
} from '../services/fieldOfficer.service';
import type { AssignmentDetailResponse } from '../types/fieldOfficer';

type TabKey = 'ABOUT' | 'DOCUMENTS' | 'APPLICATION';

export function OfficerInstitutionDetailsPage() {
  const { assignmentId } = useParams<{ assignmentId: string }>();

  const [detail, setDetail] = useState<AssignmentDetailResponse | null>(null);
  const [tab, setTab] = useState<TabKey>('ABOUT');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<{
    url: string;
    name: string;
    mime: string;
  } | null>(null);

  useEffect(() => {
    if (!assignmentId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAssignmentDetail(assignmentId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(parseApiError(err, 'Unable to load institution details.'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [assignmentId]);

  useEffect(() => {
    return () => {
      if (previewUrl?.url) {
        URL.revokeObjectURL(previewUrl.url);
      }
    };
  }, [previewUrl]);

  const handlePreviewDocument = async (
    documentId: string,
    fileName: string,
    mimeType: string
  ) => {
    setDocError(null);
    if (!assignmentId) return;

    try {
      const blob = await fetchInstitutionDocumentBlob(assignmentId, documentId);
      if (previewUrl?.url) {
        URL.revokeObjectURL(previewUrl.url);
      }
      const url = URL.createObjectURL(blob);
      setPreviewUrl({ url, name: fileName, mime: mimeType });
    } catch (err) {
      setDocError(
        parseApiError(
          err,
          'Document file is unavailable for inline preview on this server.'
        )
      );
    }
  };

  return (
    <OfficerShell
      activeSection="assignments"
      title="Institution Details"
      subtitle="Registered institution record submitted to HRIDAYA."
      backTo="/assignments"
    >
      {loading ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
          Loading institution record...
        </div>
      ) : error || !detail ? (
        <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
          {error || 'Institution details not found.'}
        </div>
      ) : (
        <div className="space-y-5">
          <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
                  {detail.institution.institutionType.replace(/_/g, ' ')} • Verification:{' '}
                  {detail.institution.verificationStatus}
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  {detail.institution.name}
                </h2>
                <p className="mt-1 text-xs text-[#8A6A5C]">
                  Registration No.:{' '}
                  <strong className="text-[#3A2016]">
                    {detail.institution.registrationNumber || 'Not recorded'}
                  </strong>
                </p>
              </div>
              <AssignmentStatusBadge status={detail.assignment.status} />
            </div>

            <div className="mt-5 flex gap-2 border-b border-[#EBD4C6] pb-3">
              {(
                [
                  { id: 'ABOUT', label: 'About' },
                  {
                    id: 'DOCUMENTS',
                    label: `Documents (${detail.institution.submittedDocuments.length})`,
                  },
                  { id: 'APPLICATION', label: 'Application & Visit' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    tab === item.id
                      ? 'bg-[#3A2016] text-[#FCF4EE]'
                      : 'bg-[#F6E8DF] text-[#3A2016] hover:bg-[#E9B68F]/45'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'ABOUT' && (
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs">
                  <p className="font-bold uppercase tracking-wider text-[#8A6A5C]">
                    Registered Profile
                  </p>
                  <p className="leading-relaxed text-[#2B1A12]">
                    {detail.institution.description}
                  </p>
                  <div className="flex items-center gap-2 text-[#3A2016]">
                    <Building2 className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                    <span>
                      Declared Capacity:{' '}
                      <strong>
                        {detail.institution.residentCapacity ?? 'Not specified'}
                      </strong>{' '}
                      residents
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-[#3A2016]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <span>{detail.institution.addressText}</span>
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs">
                  <p className="font-bold uppercase tracking-wider text-[#8A6A5C]">
                    Representative &amp; Contact
                  </p>
                  <div className="flex items-center gap-2 text-[#2B1A12]">
                    <UserCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                    <span>
                      <strong>
                        {detail.institution.representativeName || 'Representative on file'}
                      </strong>
                      {detail.institution.representativeDesignation
                        ? ` (${detail.institution.representativeDesignation})`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[#2B1A12]">
                    <Mail className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                    <span>{detail.institution.contactEmail}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#2B1A12]">
                    <Phone className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                    <span>{detail.institution.contactPhone}</span>
                  </div>
                </div>
              </div>
            )}

            {tab === 'DOCUMENTS' && (
              <div className="mt-5 space-y-3">
                <p className="text-xs text-[#8A6A5C]">
                  Documents are displayed with their original submitted categories and
                  filenames. Inspect physical originals during the visit.
                </p>

                {docError && (
                  <p className="rounded-xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-3.5 py-2 text-xs text-[#A8382A]">
                    {docError}
                  </p>
                )}

                {detail.institution.submittedDocuments.length === 0 ? (
                  <p className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs text-[#8A6A5C]">
                    No submitted document references listed on this institution record.
                  </p>
                ) : (
                  detail.institution.submittedDocuments.map((doc) => (
                    <div
                      key={doc.documentId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38]">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#2B1A12]">
                            {doc.originalFileName}
                          </p>
                          <p className="text-[11px] text-[#8A6A5C]">
                            Category: {doc.category} • {(doc.sizeBytes / 1024).toFixed(0)} KB
                            {doc.fileAvailable === false && (
                              <span className="ml-2 rounded-full border border-[#A8382A]/35 bg-[#A8382A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A8382A]">
                                Binary unavailable on server
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handlePreviewDocument(
                            doc.documentId,
                            doc.originalFileName,
                            doc.mimeType
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] hover:bg-[#E9B68F]/45"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{doc.fileAvailable === false ? 'Check File' : 'Preview'}</span>
                      </button>
                    </div>
                  ))
                )}

                {previewUrl && (
                  <div className="rounded-2xl border border-[#B85F38]/40 bg-[#FCF4EE] p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-bold text-[#2B1A12]">{previewUrl.name}</p>
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(null)}
                        className="text-xs font-semibold text-[#B85F38] hover:underline"
                      >
                        Close Preview
                      </button>
                    </div>
                    {previewUrl.mime.startsWith('image/') ? (
                      <img
                        src={previewUrl.url}
                        alt={previewUrl.name}
                        className="max-h-96 rounded-xl object-contain"
                      />
                    ) : (
                      <iframe
                        src={previewUrl.url}
                        title={previewUrl.name}
                        className="h-96 w-full rounded-xl border border-[#EBD4C6]"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'APPLICATION' && (
              <div className="mt-5 space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#3A2016]">
                  <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    Registered Verification Status: {detail.institution.verificationStatus}
                  </span>
                </div>
                <p className="text-[#8A6A5C]">
                  Assignment Purpose: {detail.assignment.visitPurpose.replace(/_/g, ' ')} (Visit #
                  {detail.assignment.visitNumber})
                </p>
                <p className="text-[#8A6A5C]">
                  Note: Field Officers record physical observations and submit reports to
                  Admin. Final approval or rejection is performed only by Admin.
                </p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              {detail.visitId && detail.visitStatus === 'IN_PROGRESS' ? (
                <Link
                  to={`/visits/${detail.visitId}/checklist`}
                  className="rounded-full bg-[#B85F38] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016]"
                >
                  Continue Inspection Checklist
                </Link>
              ) : detail.reportId ? (
                <Link
                  to={`/history/${detail.reportId}`}
                  className="rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                >
                  View Submitted Report
                </Link>
              ) : (
                <Link
                  to={`/assignments/${detail.assignment.id}/visit`}
                  className="rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                >
                  Open Visit Details &amp; Start
                </Link>
              )}
            </div>
          </section>
        </div>
      )}
    </OfficerShell>
  );
}
