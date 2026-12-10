import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { OnboardingStepInstitution } from './i-OnboardingStepInstitution';
import { OnboardingStepLocationDocs } from './i-OnboardingStepLocationDocs';
import { OnboardingStepRepresentative } from './i-OnboardingStepRepresentative';
import { OnboardingStepReview } from './i-OnboardingStepReview';
import {
  deleteInstitutionDocument,
  parseInstitutionServiceError,
  submitInstitutionOnboarding,
  uploadInstitutionDocument,
} from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import {
  REQUIRED_DOCUMENT_CATEGORIES,
  type InstitutionApplication,
  type InstitutionDocumentCategory,
  type InstitutionOnboardingStep,
  type OnboardingFieldErrors,
  type OnboardingFormState,
  type UploadedDocumentRecord,
} from './i-institution.types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_PHONE_PATTERN = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
const INDIAN_PIN_PATTERN = /^[1-9]\d{5}$/;
const REG_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\s/-]{2,59}$/;

const INITIAL_FORM_STATE: OnboardingFormState = {
  name: '',
  institutionType: 'ORPHANAGE',
  registrationNumber: '',
  contactEmail: '',
  contactPhone: '',
  description: '',
  residentCapacity: '',
  street: '',
  district: '',
  state: '',
  postalCode: '',
  country: 'India',
  representativeDesignation: '',
  representativeContactPhone: '',
  declarationAccepted: false,
};

const BACKEND_FIELD_TO_UI: Record<
  string,
  { field: keyof OnboardingFormState; step: InstitutionOnboardingStep }
> = {
  name: { field: 'name', step: 1 },
  institutionType: { field: 'institutionType', step: 1 },
  registrationNumber: { field: 'registrationNumber', step: 1 },
  contactEmail: { field: 'contactEmail', step: 1 },
  contactPhone: { field: 'contactPhone', step: 1 },
  description: { field: 'description', step: 1 },
  residentCapacity: { field: 'residentCapacity', step: 1 },
  representativeDesignation: { field: 'representativeDesignation', step: 2 },
  representativeContactPhone: { field: 'representativeContactPhone', step: 2 },
  'address.street': { field: 'street', step: 3 },
  'address.district': { field: 'district', step: 3 },
  'address.state': { field: 'state', step: 3 },
  'address.postalCode': { field: 'postalCode', step: 3 },
  'address.country': { field: 'country', step: 3 },
  declarationAccepted: { field: 'declarationAccepted', step: 4 },
};

export interface InstitutionOnboardingFormProps {
  currentStep: InstitutionOnboardingStep;
  onStepChange: (step: InstitutionOnboardingStep) => void;
  onCompletedStepsChange?: (highestCompleted: number) => void;
  onApplicationSubmitted?: (application: InstitutionApplication) => void;
}

export function InstitutionOnboardingForm({
  currentStep,
  onStepChange,
  onCompletedStepsChange,
  onApplicationSubmitted,
}: InstitutionOnboardingFormProps) {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState<OnboardingFormState>(INITIAL_FORM_STATE);
  const [errors, setErrors] = useState<OnboardingFieldErrors>({});
  const [documentsByCategory, setDocumentsByCategory] = useState<
    Record<InstitutionDocumentCategory, UploadedDocumentRecord[]>
  >({
    REGISTRATION_CERTIFICATE: [],
    ADDRESS_PROOF: [],
    REPRESENTATIVE_AUTHORIZATION: [],
    SUPPORTING: [],
  });
  const [documentErrors, setDocumentErrors] = useState<
    Partial<Record<InstitutionDocumentCategory, string>>
  >({});
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApplication, setSubmittedApplication] =
    useState<InstitutionApplication | null>(null);

  const isEligibleRole =
    isAuthenticated && user?.role === 'INSTITUTION_REPRESENTATIVE';

  const allUploadedDocuments = useMemo(
    () => [
      ...documentsByCategory.REGISTRATION_CERTIFICATE,
      ...documentsByCategory.ADDRESS_PROOF,
      ...documentsByCategory.REPRESENTATIVE_AUTHORIZATION,
      ...documentsByCategory.SUPPORTING,
    ],
    [documentsByCategory]
  );

  const hasAllRequiredDocuments = useMemo(
    () =>
      REQUIRED_DOCUMENT_CATEGORIES.every(
        (category) => documentsByCategory[category].length > 0
      ),
    [documentsByCategory]
  );

  const updateField = <K extends keyof OnboardingFormState>(
    field: K,
    value: OnboardingFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (submitError) {
      setSubmitError(null);
    }
  };

  const validateStep = (step: InstitutionOnboardingStep): boolean => {
    const nextErrors: OnboardingFieldErrors = {};
    const nextDocErrors: Partial<Record<InstitutionDocumentCategory, string>> = {};

    if (step === 1) {
      if (form.name.trim().length < 2) {
        nextErrors.name = 'Enter the official institution name (at least 2 characters).';
      }
      if (!REG_NUMBER_PATTERN.test(form.registrationNumber.trim())) {
        nextErrors.registrationNumber =
          'Enter a valid government registration number (3–60 alphanumeric, /, or - characters).';
      }
      if (!EMAIL_PATTERN.test(form.contactEmail.trim())) {
        nextErrors.contactEmail = 'Enter a valid official institution email address.';
      }
      if (!INDIAN_PHONE_PATTERN.test(form.contactPhone.trim())) {
        nextErrors.contactPhone = 'Enter a valid 10-digit Indian phone number.';
      }
      const parsedCapacity = Number(form.residentCapacity.trim());
      if (
        !form.residentCapacity.trim() ||
        !Number.isInteger(parsedCapacity) ||
        parsedCapacity < 1 ||
        parsedCapacity > 10000
      ) {
        nextErrors.residentCapacity =
          'Enter a valid resident capacity (whole number between 1 and 10,000).';
      }
    }

    if (step === 2) {
      if (form.representativeDesignation.trim().length < 2) {
        nextErrors.representativeDesignation =
          'Enter your designation (e.g., Trustee, Superintendent).';
      }
      if (!INDIAN_PHONE_PATTERN.test(form.representativeContactPhone.trim())) {
        nextErrors.representativeContactPhone =
          'Enter a valid 10-digit Indian contact phone number.';
      }
    }

    if (step === 3) {
      if (form.street.trim().length < 5) {
        nextErrors.street = 'Enter the complete street address (at least 5 characters).';
      }
      if (form.district.trim().length < 2) {
        nextErrors.district = 'District is required.';
      }
      if (form.state.trim().length < 2) {
        nextErrors.state = 'State is required.';
      }
      if (!INDIAN_PIN_PATTERN.test(form.postalCode.trim())) {
        nextErrors.postalCode = 'Enter a valid 6-digit Indian PIN code.';
      }
      if (form.country.trim().length < 2) {
        nextErrors.country = 'Country is required.';
      }
      for (const category of REQUIRED_DOCUMENT_CATEGORIES) {
        if (documentsByCategory[category].length === 0) {
          nextDocErrors[category] =
            'This required verification document must be uploaded to proceed.';
        }
      }
    }

    if (step === 4) {
      if (!form.declarationAccepted) {
        nextErrors.declarationAccepted =
          'Confirm the authorization declaration before submitting.';
      }
    }

    setErrors((prev) => ({ ...prev, ...nextErrors }));
    if (step === 3) {
      setDocumentErrors(nextDocErrors);
    }

    return (
      Object.keys(nextErrors).length === 0 &&
      Object.keys(nextDocErrors).length === 0
    );
  };

  const isFormReadyForSubmit = useMemo(() => {
    const parsedCapacity = Number(form.residentCapacity.trim());
    return (
      isEligibleRole &&
      form.name.trim().length >= 2 &&
      REG_NUMBER_PATTERN.test(form.registrationNumber.trim()) &&
      EMAIL_PATTERN.test(form.contactEmail.trim()) &&
      INDIAN_PHONE_PATTERN.test(form.contactPhone.trim()) &&
      Number.isInteger(parsedCapacity) &&
      parsedCapacity >= 1 &&
      parsedCapacity <= 10000 &&
      form.representativeDesignation.trim().length >= 2 &&
      INDIAN_PHONE_PATTERN.test(form.representativeContactPhone.trim()) &&
      form.street.trim().length >= 5 &&
      form.district.trim().length >= 2 &&
      form.state.trim().length >= 2 &&
      INDIAN_PIN_PATTERN.test(form.postalCode.trim()) &&
      form.country.trim().length >= 2 &&
      hasAllRequiredDocuments &&
      form.declarationAccepted
    );
  }, [form, hasAllRequiredDocuments, isEligibleRole]);

  useEffect(() => {
    if (!onCompletedStepsChange) {
      return;
    }
    const parsedCapacity = Number(form.residentCapacity.trim());
    const step1Valid =
      form.name.trim().length >= 2 &&
      REG_NUMBER_PATTERN.test(form.registrationNumber.trim()) &&
      EMAIL_PATTERN.test(form.contactEmail.trim()) &&
      INDIAN_PHONE_PATTERN.test(form.contactPhone.trim()) &&
      Number.isInteger(parsedCapacity) &&
      parsedCapacity >= 1;
    const step2Valid =
      step1Valid &&
      form.representativeDesignation.trim().length >= 2 &&
      INDIAN_PHONE_PATTERN.test(form.representativeContactPhone.trim());
    const step3Valid =
      step2Valid &&
      form.street.trim().length >= 5 &&
      form.district.trim().length >= 2 &&
      form.state.trim().length >= 2 &&
      INDIAN_PIN_PATTERN.test(form.postalCode.trim()) &&
      hasAllRequiredDocuments;

    if (submittedApplication) {
      onCompletedStepsChange(4);
    } else if (step3Valid) {
      onCompletedStepsChange(3);
    } else if (step2Valid) {
      onCompletedStepsChange(2);
    } else if (step1Valid) {
      onCompletedStepsChange(1);
    } else {
      onCompletedStepsChange(0);
    }
  }, [form, hasAllRequiredDocuments, onCompletedStepsChange, submittedApplication]);

  const handleUploadDocument = async (
    category: InstitutionDocumentCategory,
    file: File,
    replaceDocumentId?: string
  ) => {
    setSubmitError(null);
    setDocumentErrors((prev) => {
      const next = { ...prev };
      delete next[category];
      return next;
    });

    try {
      const uploaded = await uploadInstitutionDocument(category, file);

      if (replaceDocumentId) {
        void deleteInstitutionDocument(replaceDocumentId).catch(() => {
          // Non-fatal if an orphaned unattached draft could not be deleted.
        });
      }

      setDocumentsByCategory((prev) => ({
        ...prev,
        [category]:
          category === 'SUPPORTING'
            ? [...prev[category], uploaded]
            : [uploaded],
      }));
    } catch (error: unknown) {
      const parsed = parseInstitutionServiceError(
        error,
        'Unable to upload document.'
      );
      if (parsed.status === 401) {
        logout();
      }
      throw new Error(parsed.message);
    }
  };

  const handleRemoveDocument = async (doc: UploadedDocumentRecord) => {
    setSubmitError(null);
    try {
      await deleteInstitutionDocument(doc.id);
      setDocumentsByCategory((prev) => ({
        ...prev,
        [doc.category]: prev[doc.category].filter((item) => item.id !== doc.id),
      }));
    } catch (error: unknown) {
      const parsed = parseInstitutionServiceError(
        error,
        'Unable to remove uploaded document.'
      );
      if (parsed.status === 401) {
        logout();
      }
      throw new Error(parsed.message);
    }
  };

  const handleNextStep = () => {
    setSubmitError(null);
    if (!validateStep(currentStep)) {
      return;
    }
    if (currentStep < 4) {
      onStepChange((currentStep + 1) as InstitutionOnboardingStep);
    }
  };

  const handlePreviousStep = () => {
    setSubmitError(null);
    if (currentStep > 1) {
      onStepChange((currentStep - 1) as InstitutionOnboardingStep);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    if (!isEligibleRole) {
      setSubmitError(
        'Please sign in with an Institution Representative account to submit onboarding.'
      );
      return;
    }

    for (const step of [1, 2, 3, 4] as const) {
      if (!validateStep(step)) {
        onStepChange(step);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const created = await submitInstitutionOnboarding({
        name: form.name.trim(),
        institutionType: form.institutionType,
        registrationNumber: form.registrationNumber.trim().toUpperCase(),
        contactEmail: form.contactEmail.trim().toLowerCase(),
        contactPhone: form.contactPhone.trim(),
        description: form.description.trim() || undefined,
        residentCapacity: Number(form.residentCapacity.trim()),
        address: {
          street: form.street.trim(),
          district: form.district.trim(),
          state: form.state.trim(),
          postalCode: form.postalCode.trim(),
          country: form.country.trim() || 'India',
        },
        representativeDesignation: form.representativeDesignation.trim(),
        representativeContactPhone: form.representativeContactPhone.trim(),
        documentIds: allUploadedDocuments.map((doc) => doc.id),
        declarationAccepted: true,
      });

      setSubmittedApplication(created);
      onApplicationSubmitted?.(created);
    } catch (error: unknown) {
      const parsed = parseInstitutionServiceError(error);

      if (parsed.status === 401) {
        logout();
      }

      if (parsed.fieldErrors) {
        const mappedErrors: OnboardingFieldErrors = {};
        let earliestInvalidStep: InstitutionOnboardingStep | null = null;
        for (const [key, msg] of Object.entries(parsed.fieldErrors)) {
          const entry = BACKEND_FIELD_TO_UI[key];
          if (entry) {
            mappedErrors[entry.field] = msg;
            if (!earliestInvalidStep || entry.step < earliestInvalidStep) {
              earliestInvalidStep = entry.step;
            }
          }
        }
        if (Object.keys(mappedErrors).length > 0) {
          setErrors((prev) => ({ ...prev, ...mappedErrors }));
          if (earliestInvalidStep) {
            onStepChange(earliestInvalidStep);
          }
        }
      }

      setSubmitError(parsed.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedApplication) {
    return (
      <Card className="relative overflow-hidden border-[#EBD4C6] bg-[#FCF4EE]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#E9B68F]/25"
        />
        <div className="relative space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[42%_58%_54%_46%] bg-[#F2D9C9] text-[#B85F38]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#B85F38]">
                  Onboarding Submitted
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  {submittedApplication.name}
                </h2>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B68F] bg-[#F2D9C9] px-4 py-1.5 text-xs font-bold text-[#3A2016]">
              <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Status: {submittedApplication.verificationStatus}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-[#8A6A5C]">
            Your institution onboarding application and{' '}
            <strong className="text-[#3A2016]">
              {submittedApplication.documents.length} verification documents
            </strong>{' '}
            have been received. Physical verification and administrative review are
            still required before your institution can publish public needs or match
            with food partners.
          </p>

          <div className="grid gap-4 rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/70 p-5 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Registration Number
              </p>
              <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                {submittedApplication.registrationNumber ?? 'Recorded'}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Authorized Representative
              </p>
              <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                {submittedApplication.representative.fullName} (
                {submittedApplication.representative.designation})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EBD4C6] pt-5">
            <div className="flex items-center gap-2 text-xs text-[#8A6A5C]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <span>Track live verification progress from your dashboard.</span>
            </div>

            <Button
              type="button"
              icon={ArrowRight}
              onClick={() =>
                navigate(INSTITUTION_ROUTES.PENDING, {
                  replace: true,
                  state: { justSubmitted: true },
                })
              }
            >
              Go to Pending Application Dashboard
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <>
      <Card className="border-[#EBD4C6] bg-[#FCF4EE]">
        <form onSubmit={handleSubmit} noValidate className="space-y-8">
          {!isEligibleRole && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border border-[#E9B68F] bg-[#F2D9C9]/65 p-4 text-sm text-[#3A2016]"
            >
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#B85F38]"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Institution Representative sign-in required
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#8A6A5C]">
                  Please sign in with an active Institution Representative account
                  before submitting onboarding details and verification documents.
                </p>
              </div>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border border-[#A8382A]/35 bg-[#A8382A]/10 p-4 text-sm text-[#A8382A]"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{submitError}</p>
            </div>
          )}

          {currentStep === 1 && (
            <OnboardingStepInstitution
              form={form}
              errors={errors}
              disabled={isSubmitting}
              onUpdateField={updateField}
            />
          )}

          {currentStep === 2 && (
            <OnboardingStepRepresentative
              user={user}
              form={form}
              errors={errors}
              disabled={isSubmitting}
              onUpdateField={updateField}
            />
          )}

          {currentStep === 3 && (
            <OnboardingStepLocationDocs
              form={form}
              errors={errors}
              documentsByCategory={documentsByCategory}
              documentErrors={documentErrors}
              disabled={isSubmitting}
              onUpdateField={updateField}
              onUploadDocument={handleUploadDocument}
              onRemoveDocument={handleRemoveDocument}
              onPreviewDocument={setPreviewDoc}
            />
          )}

          {currentStep === 4 && (
            <OnboardingStepReview
              user={user}
              form={form}
              errors={errors}
              uploadedDocuments={allUploadedDocuments}
              disabled={isSubmitting}
              onEditStep={onStepChange}
              onToggleDeclaration={(checked) =>
                updateField('declarationAccepted', checked)
              }
              onPreviewDocument={setPreviewDoc}
            />
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-[#EBD4C6] pt-6 sm:flex-row sm:items-center sm:justify-between">
            {currentStep > 1 ? (
              <Button
                type="button"
                variant="secondary"
                icon={ArrowLeft}
                iconPosition="left"
                disabled={isSubmitting}
                onClick={handlePreviousStep}
                className="w-full sm:w-auto"
              >
                Back
              </Button>
            ) : (
              <p className="text-xs text-[#8A6A5C]">
                All required details and documents remain saved while you move between steps.
              </p>
            )}

            {currentStep < 4 ? (
              <Button
                type="button"
                variant="primary"
                icon={ArrowRight}
                disabled={isSubmitting}
                onClick={handleNextStep}
                className="w-full sm:w-auto sm:min-w-[180px]"
              >
                Continue
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || !isFormReadyForSubmit}
                className="w-full sm:w-auto sm:min-w-[220px]"
              >
                {isSubmitting ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Submitting Application...
                  </span>
                ) : (
                  'Submit Application'
                )}
              </Button>
            )}
          </div>
        </form>
      </Card>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </>
  );
}
