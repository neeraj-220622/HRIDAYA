import { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { InstitutionShell } from './i-InstitutionShell';
import { formatDocumentSize } from './i-institution.service';
import { getInstitutionRouteForApplication } from './i-institution.routes';
import {
  DOCUMENT_CATEGORY_LABELS,
  type UploadedDocumentRecord,
} from './i-institution.types';
import { useInstitutionApplication } from './i-useInstitutionApplication';

interface PendingLocationState {
  justSubmitted?: boolean;
}

function formatInstitutionType(type: string): string {
  return type === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home';
}

export function InstitutionPendingPage() {
  const location = useLocation();
  const justSubmitted = Boolean(
    (location.state as PendingLocationState | null)?.justSubmitted
  );
  const { application, isLoading, error, reload } = useInstitutionApplication();
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Application Verification Status">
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
      <InstitutionShell subtitle="Application Verification Status">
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

  if (
    !application ||
    (application.verificationStatus !== 'PENDING' &&
      application.verificationStatus !== 'UNDER_REVIEW')
  ) {
    return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
  }

  const isUnderReview = application.verificationStatus === 'UNDER_REVIEW';

  return (
    <InstitutionShell subtitle="Verification Status">
      <div className="mx-auto max-w-4xl space-y-6">
        {justSubmitted && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-[18px] border border-[#E9B68F] bg-[#FCF4EE] p-4 text-sm text-[#3A2016] shadow-[0_2px_10px_rgba(80,40,20,0.06)]"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
            <div>
              <p className="font-semibold">Institution application submitted successfully</p>
              <p className="mt-0.5 text-xs text-[#8A6A5C]">
                Your onboarding details and verification documents are now queued for review.
              </p>
            </div>
          </div>
        )}

        <Card className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#E9B68F]/20"
          />
          <div className="relative space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B68F] bg-[#F2D9C9] px-3.5 py-1 text-xs font-semibold text-[#3A2016]">
                  <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Status: {application.verificationStatus}
                </span>
                <h1 className="font-display text-3xl text-[#2B1A12] sm:text-4xl">
                  {application.name}
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-[#8A6A5C]">
                  {isUnderReview
                    ? 'Your application is currently under review by the HRIDAYA verification team. Physical inspection coordination and verification checks are in progress.'
                    : 'Your onboarding application has been submitted and is awaiting verification review. Physical verification and administrative review are required before public needs can be published.'}
                </p>
              </div>

              <Button
                variant="secondary"
                icon={RefreshCw}
                iconPosition="left"
                onClick={() => void reload()}
              >
                Refresh Status
              </Button>
            </div>

            <div className="grid gap-4 rounded-[20px] border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    Institution &amp; Registration
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                    {formatInstitutionType(application.institutionType)}
                  </p>
                  <p className="text-xs text-[#8A6A5C]">
                    Reg. No.: {application.registrationNumber ?? 'Not recorded'}
                    {application.residentCapacity !== null
                      ? ` · Capacity: ${application.residentCapacity} residents`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    Location
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                    {application.address.street}
                  </p>
                  <p className="text-xs text-[#8A6A5C]">
                    {application.address.district}, {application.address.state} –{' '}
                    {application.address.postalCode}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    Representative
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                    {application.representative.fullName} ({application.representative.designation})
                  </p>
                  <p className="text-xs text-[#8A6A5C]">
                    {application.representative.email} · {application.representative.contactPhone}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                    What Happens Next
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#2B1A12]">
                    Public needs posting and donor matching remain locked until your institution
                    reaches <strong className="text-[#B85F38]">APPROVED</strong> status.
                  </p>
                </div>
              </div>
            </div>

            {application.documents.length > 0 && (
              <div className="space-y-3 border-t border-[#EBD4C6] pt-5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                  Submitted Verification Documents ({application.documents.length})
                </h2>
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {application.documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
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
            )}
          </div>
        </Card>
      </div>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </InstitutionShell>
  );
}
