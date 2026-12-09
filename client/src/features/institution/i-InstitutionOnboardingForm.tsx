import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Input } from '../../components/common/Input';
import { useAuth } from '../../context/AuthContext';
import {
  fetchMyInstitutionApplication,
  parseInstitutionServiceError,
  submitInstitutionOnboarding,
} from './i-institution.service';
import {
  INSTITUTION_TYPE_OPTIONS,
  type InstitutionApplication,
  type InstitutionType,
} from './i-institution.types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_PHONE_PATTERN = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
const INDIAN_PIN_PATTERN = /^[1-9]\d{5}$/;
const REG_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\s/-]{2,59}$/;

interface OnboardingFormState {
  name: string;
  institutionType: InstitutionType;
  registrationNumber: string;
  contactEmail: string;
  contactPhone: string;
  description: string;
  residentCapacity: string;
  street: string;
  district: string;
  state: string;
  postalCode: string;
  representativeDesignation: string;
  representativeContactPhone: string;
}

type FieldErrors = Partial<Record<keyof OnboardingFormState, string>>;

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
  representativeDesignation: '',
  representativeContactPhone: '',
};

const BACKEND_FIELD_MAP: Record<string, keyof OnboardingFormState> = {
  name: 'name',
  institutionType: 'institutionType',
  registrationNumber: 'registrationNumber',
  contactEmail: 'contactEmail',
  contactPhone: 'contactPhone',
  description: 'description',
  residentCapacity: 'residentCapacity',
  'address.street': 'street',
  'address.district': 'district',
  'address.state': 'state',
  'address.postalCode': 'postalCode',
  representativeDesignation: 'representativeDesignation',
  representativeContactPhone: 'representativeContactPhone',
};

function formatInstitutionType(type: InstitutionType): string {
  return type === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home';
}

export interface InstitutionOnboardingFormProps {
  onSubmitted?: (application: InstitutionApplication) => void;
  skipStatusCheck?: boolean;
}

export function InstitutionOnboardingForm({
  onSubmitted,
  skipStatusCheck = false,
}: InstitutionOnboardingFormProps = {}) {
  const { user, isAuthenticated, logout } = useAuth();
  const typeGroupId = useId();
  const descriptionId = useId();

  const [form, setForm] = useState<OnboardingFormState>(INITIAL_FORM_STATE);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingExisting, setIsCheckingExisting] = useState(false);
  const [submittedApplication, setSubmittedApplication] =
    useState<InstitutionApplication | null>(null);

  const isEligibleRole =
    isAuthenticated && user?.role === 'INSTITUTION_REPRESENTATIVE';

  useEffect(() => {
    if (!isEligibleRole || skipStatusCheck) {
      return;
    }

    let cancelled = false;
    setIsCheckingExisting(true);

    void fetchMyInstitutionApplication()
      .then((existing) => {
        if (!cancelled && existing) {
          setSubmittedApplication(existing);
        }
      })
      .catch(() => {
        // Endpoint may not be mounted in app.ts yet during standalone Day 1 work.
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingExisting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isEligibleRole, skipStatusCheck]);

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

  const validateForm = (): boolean => {
    const nextErrors: FieldErrors = {};

    if (form.name.trim().length < 2) {
      nextErrors.name = 'Enter the registered institution name (at least 2 characters).';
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

    if (form.representativeDesignation.trim().length < 2) {
      nextErrors.representativeDesignation =
        'Enter your designation (e.g., Trustee, Superintendent).';
    }

    if (!INDIAN_PHONE_PATTERN.test(form.representativeContactPhone.trim())) {
      nextErrors.representativeContactPhone =
        'Enter a valid 10-digit Indian contact phone number.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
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

    if (!validateForm()) {
      return;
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
        },
        representativeDesignation: form.representativeDesignation.trim(),
        representativeContactPhone: form.representativeContactPhone.trim(),
      });

      if (onSubmitted) {
        onSubmitted(created);
        return;
      }

      setSubmittedApplication(created);
    } catch (error: unknown) {
      const parsed = parseInstitutionServiceError(error);

      if (parsed.status === 401) {
        logout();
      }

      if (parsed.fieldErrors) {
        const mappedErrors: FieldErrors = {};
        for (const [key, msg] of Object.entries(parsed.fieldErrors)) {
          const uiField = BACKEND_FIELD_MAP[key];
          if (uiField) {
            mappedErrors[uiField] = msg;
          }
        }
        if (Object.keys(mappedErrors).length > 0) {
          setErrors((prev) => ({ ...prev, ...mappedErrors }));
        }
      }

      setSubmitError(parsed.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCheckingExisting) {
    return (
      <Card className="flex items-center justify-center py-14">
        <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
          <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
          <span>Checking your institution onboarding status...</span>
        </div>
      </Card>
    );
  }

  if (submittedApplication) {
    return (
      <Card className="relative overflow-hidden border-[#EBD4C6] bg-[#FCF4EE]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#E9B68F]/25"
        />
        <div className="relative space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[42%_58%_54%_46%] bg-[#F2D9C9] text-[#B85F38]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B85F38]">
                  Application Received
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  {submittedApplication.name}
                </h2>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B68F] bg-[#F2D9C9] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016]">
              <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Verification: {submittedApplication.verificationStatus}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-[#8A6A5C]">
            Your onboarding profile has been registered with HRIDAYA. Public institutional
            needs and surplus-food matching will unlock once physical verification is
            completed and approved by our verification team.
          </p>

          <div className="grid gap-4 rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Institution Type
              </p>
              <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                {formatInstitutionType(submittedApplication.institutionType)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Registration Number
              </p>
              <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                {submittedApplication.registrationNumber ?? 'Submitted for review'}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Location
              </p>
              <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                {submittedApplication.address.street}, {submittedApplication.address.district},{' '}
                {submittedApplication.address.state} – {submittedApplication.address.postalCode}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Authenticated Representative
              </p>
              <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                {submittedApplication.representative.fullName} (
                {submittedApplication.representative.designation})
              </p>
              <p className="text-xs text-[#8A6A5C]">
                {submittedApplication.representative.email}
              </p>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="border-[#EBD4C6] bg-[#FCF4EE]">
      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {!isEligibleRole && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-[16px] border border-[#E9B68F] bg-[#F2D9C9]/65 p-4 text-sm text-[#3A2016]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
            <div>
              <p className="font-semibold">Institution Representative sign-in required</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#8A6A5C]">
                Please sign in with an active Institution Representative account before
                submitting your care home application.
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

        {/* Section 1: Institution Information */}
        <section aria-labelledby="institution-details-heading" className="space-y-5">
          <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="institution-details-heading"
                className="font-display text-xl text-[#2B1A12]"
              >
                Institution Details
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Official registration and contact details of your care home.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <span
              id={typeGroupId}
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Institution Type
            </span>
            <div
              role="radiogroup"
              aria-labelledby={typeGroupId}
              className="grid gap-3 sm:grid-cols-2"
            >
              {INSTITUTION_TYPE_OPTIONS.map((option) => {
                const isSelected = form.institutionType === option.value;
                return (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-[16px] border p-4 transition-colors ${
                      isSelected
                        ? 'border-[#B85F38] bg-[#F2D9C9]/55 shadow-[0_2px_10px_rgba(184,95,56,0.12)]'
                        : 'border-[#EBD4C6] bg-[#FCF4EE] hover:border-[#E9B68F]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="institutionType"
                        value={option.value}
                        checked={isSelected}
                        disabled={isSubmitting}
                        onChange={() => updateField('institutionType', option.value)}
                        className="h-4 w-4 accent-[#B85F38]"
                      />
                      <span className="text-sm font-semibold text-[#2B1A12]">
                        {option.label}
                      </span>
                    </div>
                    <p className="mt-1.5 pl-6 text-xs leading-relaxed text-[#8A6A5C]">
                      {option.summary}
                    </p>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Institution Name"
              name="name"
              placeholder="e.g., Asha Kiran Children Home"
              value={form.name}
              error={errors.name}
              disabled={isSubmitting}
              onChange={(e) => updateField('name', e.target.value)}
            />
            <Input
              label="Government Registration Number"
              name="registrationNumber"
              placeholder="e.g., REG/KA/2021/0042"
              value={form.registrationNumber}
              error={errors.registrationNumber}
              disabled={isSubmitting}
              onChange={(e) => updateField('registrationNumber', e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Institution Email"
              name="contactEmail"
              type="email"
              placeholder="office@institution.org"
              value={form.contactEmail}
              error={errors.contactEmail}
              disabled={isSubmitting}
              onChange={(e) => updateField('contactEmail', e.target.value)}
            />
            <Input
              label="Institution Phone"
              name="contactPhone"
              type="tel"
              placeholder="9876543210"
              value={form.contactPhone}
              error={errors.contactPhone}
              disabled={isSubmitting}
              onChange={(e) => updateField('contactPhone', e.target.value)}
            />
            <Input
              label="Residents / Capacity"
              name="residentCapacity"
              type="number"
              min={1}
              max={10000}
              placeholder="e.g., 60"
              value={form.residentCapacity}
              error={errors.residentCapacity}
              disabled={isSubmitting}
              onChange={(e) => updateField('residentCapacity', e.target.value)}
            />
          </div>

          <div className="w-full">
            <label
              htmlFor={descriptionId}
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Care Focus &amp; Overview (Optional)
            </label>
            <textarea
              id={descriptionId}
              name="description"
              rows={3}
              disabled={isSubmitting}
              placeholder="Briefly describe daily care routines, resident age group, or dietary needs..."
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 transition-colors focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55"
            />
          </div>
        </section>

        {/* Section 2: Address */}
        <section aria-labelledby="institution-address-heading" className="space-y-4">
          <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
              <MapPin className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="institution-address-heading"
                className="font-display text-xl text-[#2B1A12]"
              >
                Location &amp; Address
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Used to coordinate field verification visits and nearby food/item support.
              </p>
            </div>
          </div>

          <Input
            label="Full Street Address"
            name="street"
            placeholder="Building, street name, and neighbourhood landmark"
            value={form.street}
            error={errors.street}
            disabled={isSubmitting}
            onChange={(e) => updateField('street', e.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="District"
              name="district"
              placeholder="e.g., Bengaluru Urban"
              value={form.district}
              error={errors.district}
              disabled={isSubmitting}
              onChange={(e) => updateField('district', e.target.value)}
            />
            <Input
              label="State"
              name="state"
              placeholder="e.g., Karnataka"
              value={form.state}
              error={errors.state}
              disabled={isSubmitting}
              onChange={(e) => updateField('state', e.target.value)}
            />
            <Input
              label="Postal Code"
              name="postalCode"
              placeholder="e.g., 560004"
              maxLength={6}
              value={form.postalCode}
              error={errors.postalCode}
              disabled={isSubmitting}
              onChange={(e) => updateField('postalCode', e.target.value)}
            />
          </div>
        </section>

        {/* Section 3: Representative Information */}
        <section aria-labelledby="representative-details-heading" className="space-y-4">
          <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="representative-details-heading"
                className="font-display text-xl text-[#2B1A12]"
              >
                Authorized Representative
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Your identity is linked directly to your signed-in HRIDAYA account.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Representative Full Name (From Account)"
              name="representativeName"
              value={user?.name ?? ''}
              readOnly
              disabled
              placeholder="Authenticated account name"
            />
            <Input
              label="Representative Email (From Account)"
              name="representativeEmail"
              type="email"
              value={user?.email ?? ''}
              readOnly
              disabled
              placeholder="Authenticated account email"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Designation"
              name="representativeDesignation"
              placeholder="e.g., Managing Trustee, Superintendent"
              value={form.representativeDesignation}
              error={errors.representativeDesignation}
              disabled={isSubmitting}
              onChange={(e) =>
                updateField('representativeDesignation', e.target.value)
              }
            />
            <Input
              label="Representative Contact Phone"
              name="representativeContactPhone"
              type="tel"
              placeholder="9845012345"
              value={form.representativeContactPhone}
              error={errors.representativeContactPhone}
              disabled={isSubmitting}
              onChange={(e) =>
                updateField('representativeContactPhone', e.target.value)
              }
            />
          </div>
        </section>

        <div className="flex flex-col gap-4 border-t border-[#EBD4C6] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-[#8A6A5C]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
            <span>
              All new applications enter <strong className="text-[#3A2016]">PENDING</strong>{' '}
              review until physical verification is approved.
            </span>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting || !isEligibleRole}
            className="w-full sm:w-auto sm:min-w-[230px]"
          >
            {isSubmitting ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Submitting Application...
              </span>
            ) : (
              'Submit for Verification'
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
