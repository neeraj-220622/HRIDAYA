import { useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Eye,
  FileText,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { formatDocumentSize } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import {
  DOCUMENT_CATEGORY_LABELS,
  type UploadedDocumentRecord,
} from './i-institution.types';

export function InstitutionProfilePage() {
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);

  return (
    <InstitutionDashboardLayout>
      {({ dashboard }) => {
        const { institution } = dashboard;
        return (
          <>
            <div className="mx-auto max-w-4xl space-y-6">
              <Card className="p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EBD4C6] pb-5">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38]/30 bg-[#F2D9C9] px-3 py-1 text-xs font-semibold text-[#3A2016]">
                      <BadgeCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                      Verified Institution · {institution.verificationStatus}
                    </span>
                    <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                      {institution.name}
                    </h1>
                    <p className="mt-1 text-xs text-[#8A6A5C]">
                      {institution.description}
                    </p>
                  </div>

                  <Link
                    to={INSTITUTION_ROUTES.PENDING}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    Verification Timeline
                  </Link>
                </div>

                <div className="mt-5 grid gap-4 text-xs sm:grid-cols-2">
                  <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                        Registration &amp; Capacity
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                        {institution.institutionType === 'ORPHANAGE'
                          ? 'Orphanage'
                          : 'Old-Age Home'}
                      </p>
                      <p className="mt-0.5 text-[#8A6A5C]">
                        Reg. No.: {institution.registrationNumber ?? 'Recorded'}
                        {institution.residentCapacity !== null
                          ? ` · ${institution.residentCapacity} residents`
                          : ''}
                      </p>
                      <p className="mt-0.5 text-[#8A6A5C]">
                        {institution.contactEmail} · {institution.contactPhone}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                        Verified Location
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                        {institution.address.street}
                      </p>
                      <p className="mt-0.5 text-[#8A6A5C]">
                        {institution.address.district}, {institution.address.state} –{' '}
                        {institution.address.postalCode}, {institution.address.country}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 sm:col-span-2">
                    <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                        Authorized Representative
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                        {institution.representative.fullName} (
                        {institution.representative.designation})
                      </p>
                      <p className="mt-0.5 text-[#8A6A5C]">
                        {institution.representative.email} ·{' '}
                        {institution.representative.contactPhone}
                      </p>
                    </div>
                  </div>
                </div>

                {institution.documents.length > 0 && (
                  <div className="mt-6 border-t border-[#EBD4C6] pt-5">
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#8A6A5C]">
                      Private Verification Documents ({institution.documents.length})
                    </h2>
                    <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {institution.documents.map((doc) => (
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
                  </div>
                )}
              </Card>
            </div>

            <DocumentPreviewModal
              document={previewDoc}
              onClose={() => setPreviewDoc(null)}
            />
          </>
        );
      }}
    </InstitutionDashboardLayout>
  );
}
