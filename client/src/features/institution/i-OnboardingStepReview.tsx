import { CheckCircle2, ClipboardCheck, Edit3, Eye, FileText } from 'lucide-react';
import type { AuthUser } from '../../types/auth';
import { formatDocumentSize } from './i-institution.service';
import {
  DOCUMENT_CATEGORY_LABELS,
  type InstitutionOnboardingStep,
  type OnboardingFieldErrors,
  type OnboardingFormState,
  type UploadedDocumentRecord,
} from './i-institution.types';

export interface OnboardingStepReviewProps {
  user: AuthUser | null;
  form: OnboardingFormState;
  errors: OnboardingFieldErrors;
  uploadedDocuments: UploadedDocumentRecord[];
  disabled?: boolean;
  onEditStep: (step: InstitutionOnboardingStep) => void;
  onToggleDeclaration: (accepted: boolean) => void;
  onPreviewDocument: (document: UploadedDocumentRecord) => void;
}

export function OnboardingStepReview({
  user,
  form,
  errors,
  uploadedDocuments,
  disabled = false,
  onEditStep,
  onToggleDeclaration,
  onPreviewDocument,
}: OnboardingStepReviewProps) {
  const institutionLabel =
    form.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
          <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
            Step 4 of 4
          </p>
          <h2 className="font-display text-2xl text-[#2B1A12]">
            Review &amp; Submit Application
          </h2>
          <p className="text-xs text-[#8A6A5C]">
            Verify every detail and uploaded document before submitting for review.
          </p>
        </div>
      </div>

      {/* Review Block 1: Institution Details */}
      <div className="rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#3A2016]">Institution Details</h3>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onEditStep(1)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1 text-xs font-semibold text-[#B85F38] hover:bg-[#F2D9C9]"
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            Edit
          </button>
        </div>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#8A6A5C]">Institution Type</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12]">{institutionLabel}</dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Official Name</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12]">{form.name}</dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Registration Number</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12]">
              {form.registrationNumber.trim().toUpperCase()}
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Resident Capacity</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12]">
              {form.residentCapacity} residents
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Official Email</dt>
            <dd className="mt-0.5 break-all font-medium text-[#2B1A12]">
              {form.contactEmail}
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Official Phone</dt>
            <dd className="mt-0.5 font-medium text-[#2B1A12]">{form.contactPhone}</dd>
          </div>
          {form.description.trim() && (
            <div className="sm:col-span-2">
              <dt className="text-[#8A6A5C]">Care Focus &amp; Overview</dt>
              <dd className="mt-0.5 text-[#2B1A12]">{form.description}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Review Block 2: Representative */}
      <div className="rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#3A2016]">Representative Details</h3>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onEditStep(2)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1 text-xs font-semibold text-[#B85F38] hover:bg-[#F2D9C9]"
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            Edit
          </button>
        </div>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#8A6A5C]">Full Name</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12]">
              {user?.name ?? 'Authenticated Representative'}
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Designation</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12]">
              {form.representativeDesignation}
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Official Email</dt>
            <dd className="mt-0.5 break-all font-medium text-[#2B1A12]">
              {user?.email}
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">Contact Phone</dt>
            <dd className="mt-0.5 font-medium text-[#2B1A12]">
              {form.representativeContactPhone}
            </dd>
          </div>
        </dl>
      </div>

      {/* Review Block 3: Address & Documents */}
      <div className="rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#3A2016]">
            Location &amp; Uploaded Documents
          </h3>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onEditStep(3)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1 text-xs font-semibold text-[#B85F38] hover:bg-[#F2D9C9]"
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            Edit
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#2B1A12]">
          {form.street}, {form.district}, {form.state} – {form.postalCode},{' '}
          {form.country}
        </p>

        <ul className="mt-4 space-y-2">
          {uploadedDocuments.map((doc) => (
            <li
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#2B1A12]">
                    {doc.originalFileName}
                  </p>
                  <p className="text-[11px] text-[#8A6A5C]">
                    {DOCUMENT_CATEGORY_LABELS[doc.category].title} ·{' '}
                    {formatDocumentSize(doc.sizeBytes)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3A2016]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Uploaded
                </span>
                <button
                  type="button"
                  onClick={() => onPreviewDocument(doc)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  Preview
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Mandatory Authorization Declaration */}
      <div className="rounded-[18px] border border-[#E9B68F] bg-[#F2D9C9]/45 p-4">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            name="declarationAccepted"
            checked={form.declarationAccepted}
            disabled={disabled}
            onChange={(e) => onToggleDeclaration(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#B85F38]"
          />
          <span className="text-xs leading-relaxed text-[#3A2016]">
            I confirm that all institution details, address information, and
            uploaded verification documents are accurate and genuine, and that I am
            authorized by the institution to submit this onboarding application for
            physical verification and administrative review.
          </span>
        </label>
        {errors.declarationAccepted && (
          <p role="alert" className="mt-2 pl-7 text-xs font-medium text-[#A8382A]">
            {errors.declarationAccepted}
          </p>
        )}
      </div>
    </div>
  );
}
