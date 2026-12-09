import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Clock,
  Eye,
  FileText,
  LayoutDashboard,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { InstitutionShell } from './i-InstitutionShell';
import { VerificationTracker } from './i-VerificationTracker';
import { formatDocumentSize } from './i-institution.service';
import {
  INSTITUTION_ROUTES,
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

export function InstitutionPendingPage() {
  const { application, isLoading, error, reload } = useInstitutionApplication();
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);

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

                  {application.documents.length === 0 ? (
                    <p className="py-2 text-xs text-[#8A6A5C]">
                      No verification documents attached yet.
                    </p>
                  ) : (
                    <ul className="i-docs-scrollbar h-[76px] min-h-0 space-y-2 overflow-y-auto pr-1.5">
                      {application.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3.5 py-2.5 text-xs"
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
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Right Half: Horizontal 3D Three-Card Verification Carousel & Horizontal Checkpoint Line */}
          <div className="min-w-0 lg:col-span-7">
            <VerificationTracker application={application} />
          </div>
        </div>

      <Card className="relative mt-6 overflow-hidden border-[#E9B68F] bg-[#FCF4EE] p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -bottom-12 h-40 w-40 rounded-full bg-[#E9B68F]/25"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#B85F38]">
              <LayoutDashboard className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="font-display text-xl text-[#2B1A12] sm:text-2xl">
                Explore your future dashboard
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
                Preview how you will manage institutional needs, incoming donations and
                fulfilment after your institution is verified.
              </p>
            </div>
          </div>

          <Link
            to={INSTITUTION_ROUTES.DASHBOARD_PREVIEW}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#3A2016] px-6 py-3 text-sm font-semibold text-[#FCF4EE] shadow-[0_2px_10px_rgba(80,40,20,0.14)] transition-colors duration-150 hover:bg-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF4EE]"
          >
            <span>Preview Dashboard</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </Card>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </InstitutionShell>
  );
}
