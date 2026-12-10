import { FileCheck2, Lock, MapPin } from 'lucide-react';
import { Input } from '../../components/common/Input';
import { DocumentUploadField } from './i-DocumentUploadField';
import type {
  InstitutionDocumentCategory,
  OnboardingFieldErrors,
  OnboardingFormState,
  UploadedDocumentRecord,
} from './i-institution.types';

export interface OnboardingStepLocationDocsProps {
  form: OnboardingFormState;
  errors: OnboardingFieldErrors;
  documentsByCategory: Record<InstitutionDocumentCategory, UploadedDocumentRecord[]>;
  documentErrors: Partial<Record<InstitutionDocumentCategory, string>>;
  disabled?: boolean;
  onUpdateField: <K extends keyof OnboardingFormState>(
    field: K,
    value: OnboardingFormState[K]
  ) => void;
  onUploadDocument: (
    category: InstitutionDocumentCategory,
    file: File,
    replaceDocumentId?: string
  ) => Promise<void>;
  onRemoveDocument: (document: UploadedDocumentRecord) => Promise<void>;
  onPreviewDocument: (document: UploadedDocumentRecord) => void;
}

export function OnboardingStepLocationDocs({
  form,
  errors,
  documentsByCategory,
  documentErrors,
  disabled = false,
  onUpdateField,
  onUploadDocument,
  onRemoveDocument,
  onPreviewDocument,
}: OnboardingStepLocationDocsProps) {
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
            Step 3 of 4
          </p>
          <h2 className="font-display text-2xl text-[#2B1A12]">
            Location &amp; Verification Documents
          </h2>
          <p className="text-xs text-[#8A6A5C]">
            Provide your institutional address and securely upload verification records.
          </p>
        </div>
      </div>

      {/* Part A: Location Fields */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-[#3A2016]">Institution Address</h3>

        <Input
          label="Address Line"
          name="street"
          placeholder="Building, street name, and neighbourhood landmark"
          value={form.street}
          error={errors.street}
          disabled={disabled}
          onChange={(e) => onUpdateField('street', e.target.value)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="District"
            name="district"
            placeholder="e.g., Bengaluru Urban"
            value={form.district}
            error={errors.district}
            disabled={disabled}
            onChange={(e) => onUpdateField('district', e.target.value)}
          />
          <Input
            label="State"
            name="state"
            placeholder="e.g., Karnataka"
            value={form.state}
            error={errors.state}
            disabled={disabled}
            onChange={(e) => onUpdateField('state', e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="PIN Code"
            name="postalCode"
            placeholder="e.g., 560004"
            maxLength={6}
            value={form.postalCode}
            error={errors.postalCode}
            disabled={disabled}
            onChange={(e) => onUpdateField('postalCode', e.target.value)}
          />
          <Input
            label="Country"
            name="country"
            value={form.country}
            error={errors.country}
            disabled={disabled}
            onChange={(e) => onUpdateField('country', e.target.value)}
          />
        </div>
      </div>

      {/* Part B: Separated Private Document Upload Section */}
      <div className="space-y-4 border-t border-[#EBD4C6] pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-[#3A2016]">
                Verification Documents
              </h3>
              <p className="text-xs text-[#8A6A5C]">
                PDF, JPG, or PNG up to 5 MB per file. Documents are stored privately.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
            <Lock className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
            Private Verification Storage
          </span>
        </div>

        <div className="space-y-4">
          <DocumentUploadField
            category="REGISTRATION_CERTIFICATE"
            documents={documentsByCategory.REGISTRATION_CERTIFICATE}
            disabled={disabled}
            error={documentErrors.REGISTRATION_CERTIFICATE}
            onUploadFile={onUploadDocument}
            onRemoveDocument={onRemoveDocument}
            onPreviewDocument={onPreviewDocument}
          />

          <DocumentUploadField
            category="ADDRESS_PROOF"
            documents={documentsByCategory.ADDRESS_PROOF}
            disabled={disabled}
            error={documentErrors.ADDRESS_PROOF}
            onUploadFile={onUploadDocument}
            onRemoveDocument={onRemoveDocument}
            onPreviewDocument={onPreviewDocument}
          />

          <DocumentUploadField
            category="REPRESENTATIVE_AUTHORIZATION"
            documents={documentsByCategory.REPRESENTATIVE_AUTHORIZATION}
            disabled={disabled}
            error={documentErrors.REPRESENTATIVE_AUTHORIZATION}
            onUploadFile={onUploadDocument}
            onRemoveDocument={onRemoveDocument}
            onPreviewDocument={onPreviewDocument}
          />

          <DocumentUploadField
            category="SUPPORTING"
            multiple
            documents={documentsByCategory.SUPPORTING}
            disabled={disabled}
            error={documentErrors.SUPPORTING}
            onUploadFile={onUploadDocument}
            onRemoveDocument={onRemoveDocument}
            onPreviewDocument={onPreviewDocument}
          />
        </div>
      </div>
    </div>
  );
}
