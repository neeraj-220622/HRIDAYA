import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  HeartHandshake,
  LogOut,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { useAuth } from '../../context/AuthContext';
import {
  clearDonorOnboarding,
  fetchDonorOnboarding,
  getDonorApiErrorMessage,
  getDonorOnboardingState,
  saveDonorOnboardingApi,
  skipDonorOnboardingApi,
} from './d-donor.service';

const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
const ACCEPTED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface OnboardingErrors {
  name?: string;
  dob?: string;
  phone?: string;
  aadhaar?: string;
  document?: string;
  address?: string;
}

function formatAadhaarInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isAtLeast18(dobString: string): boolean {
  const parsed = new Date(`${dobString}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = new Date();
  if (parsed > today) return false;
  const cutoff = new Date(
    today.getFullYear() - 18,
    today.getMonth(),
    today.getDate()
  );
  return parsed <= cutoff;
}

export function DonorOnboardingPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const uploadInputId = useId();
  const addressInputId = useId();

  const existingState = getDonorOnboardingState(user?.id);

  const [name, setName] = useState(
    existingState.profile?.name ?? user?.name ?? ''
  );
  const [dob, setDob] = useState(existingState.profile?.dob ?? '');
  const [phone, setPhone] = useState(existingState.profile?.phone ?? '');
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    sizeLabel: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(
    existingState.profile
      ? {
          name: existingState.profile.documentFileName,
          sizeLabel: existingState.profile.documentFileSizeLabel,
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        }
      : null
  );
  const [address, setAddress] = useState(existingState.profile?.address ?? '');
  const [errors, setErrors] = useState<OnboardingErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDonorOnboarding(user?.id)
      .then((state) => {
        if (!active || !state.profile) return;
        setName(state.profile.name);
        setDob(state.profile.dob);
        setPhone(state.profile.phone);
        setAddress(state.profile.address);
        setSelectedFile((prev) =>
          prev ?? {
            name: state.profile!.documentFileName,
            sizeLabel: state.profile!.documentFileSizeLabel,
            mimeType: 'application/pdf',
            sizeBytes: 1024,
          }
        );
      })
      .catch(() => {
        // Ignore preload error; user can still fill and submit
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const maxDobDate = (() => {
    const today = new Date();
    const cutoff = new Date(
      today.getFullYear() - 18,
      today.getMonth(),
      today.getDate()
    );
    return cutoff.toISOString().split('T')[0];
  })();

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ACCEPTED_EXTENSIONS.has(ext)) {
      setErrors((prev) => ({
        ...prev,
        document: 'Upload a PDF, JPG, JPEG, or PNG document.',
      }));
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setErrors((prev) => ({
        ...prev,
        document: 'File size must be 5 MB or smaller.',
      }));
      return;
    }

    setSelectedFile({
      name: file.name,
      sizeLabel: formatFileSize(file.size),
      mimeType: file.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'),
      sizeBytes: file.size,
    });
    setErrors((prev) => ({ ...prev, document: undefined }));
  };

  const validate = (): boolean => {
    const next: OnboardingErrors = {};
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const rawAadhaar = aadhaarInput.replace(/\D/g, '');
    const trimmedAddress = address.trim();

    if (!trimmedName || trimmedName.length < 2) {
      next.name = 'Full name is required (at least 2 characters).';
    }
    if (!dob) {
      next.dob = 'Date of birth is required.';
    } else if (!isAtLeast18(dob)) {
      next.dob = 'Donor must be at least 18 years old.';
    }
    if (!trimmedPhone) {
      next.phone = 'Phone number is required.';
    } else if (!INDIAN_PHONE_REGEX.test(trimmedPhone)) {
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!/^\d{12}$/.test(rawAadhaar)) {
      next.aadhaar = 'Enter a valid 12-digit Aadhaar number.';
    }
    if (!selectedFile) {
      next.document = 'Please upload an Aadhaar / identity verification document.';
    }
    if (!trimmedAddress || trimmedAddress.length < 10) {
      next.address = 'Please enter your complete address (at least 10 characters).';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    if (!validate() || !selectedFile) {
      return;
    }

    const rawAadhaar = aadhaarInput.replace(/\D/g, '');
    setIsSubmitting(true);

    try {
      await saveDonorOnboardingApi(user?.id, {
        name: name.trim(),
        dob,
        phone: phone.trim(),
        aadhaarNumber: rawAadhaar,
        documentFileName: selectedFile.name,
        documentMimeType: selectedFile.mimeType,
        documentSizeBytes: selectedFile.sizeBytes,
        address: address.trim(),
      });
      navigate('/donor', { replace: true });
    } catch (error: unknown) {
      setSubmitError(
        getDonorApiErrorMessage(error, 'Unable to save donor onboarding details.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      await skipDonorOnboardingApi(user?.id);
      navigate('/donor', { replace: true });
    } catch (error: unknown) {
      setSubmitError(
        getDonorApiErrorMessage(error, 'Unable to skip onboarding right now.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearDonorOnboarding(user?.id);
    logout();
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/75 sm:h-96 sm:w-96"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/80 sm:h-80 sm:w-80"
      />

      <header className="relative z-10 bg-transparent">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-xl tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                A Little From You
              </span>
            </span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE]/90 px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="auth-copy-transition space-y-5 lg:col-span-5 lg:pt-6">
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              Donor Onboarding
            </p>
            <h1 className="font-display text-3xl leading-[1.15] text-[#2B1A12] sm:text-4xl lg:text-5xl">
              Verify your donor profile.
            </h1>
            <p className="text-sm leading-relaxed text-[#8A6A5C] sm:text-base">
              Completing your identity and contact details builds trust with
              verified orphanages and old-age homes when coordinating item
              drop-offs, pickups, and special occasion visits.
            </p>

            <div className="space-y-3 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE]/90 p-5 text-xs text-[#3A2016] shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  <strong>Privacy first:</strong> Your Aadhaar number is masked
                  after entry and verification documents remain private in
                  session memory until secure backend onboarding storage is
                  enabled.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  Once completed, you can pledge toward needs, join donor
                  communities, and schedule institution visits seamlessly.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="auth-card-transition space-y-5 rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_10px_30px_rgba(80,40,20,0.10)] sm:p-8"
            >
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">
                  Complete Donor Details
                </h2>
                <p className="mt-1 text-xs text-[#8A6A5C]">
                  Please confirm your personal information, Aadhaar, ID upload,
                  and residential address.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name *"
                  type="text"
                  name="onboardingName"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  error={errors.name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) {
                      setErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                />

                <Input
                  label="Date of Birth *"
                  type="date"
                  name="onboardingDob"
                  max={maxDobDate}
                  value={dob}
                  error={errors.dob}
                  onChange={(e) => {
                    setDob(e.target.value);
                    if (errors.dob) {
                      setErrors((prev) => ({ ...prev, dob: undefined }));
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Phone Number *"
                  type="tel"
                  name="onboardingPhone"
                  autoComplete="tel"
                  placeholder="9876543210"
                  value={phone}
                  error={errors.phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) {
                      setErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                />

                <Input
                  label="Aadhaar Number (12 digits) *"
                  type="text"
                  inputMode="numeric"
                  name="onboardingAadhaar"
                  placeholder="1234 5678 9012"
                  value={aadhaarInput}
                  error={errors.aadhaar}
                  onChange={(e) => {
                    setAadhaarInput(formatAadhaarInput(e.target.value));
                    if (errors.aadhaar) {
                      setErrors((prev) => ({ ...prev, aadhaar: undefined }));
                    }
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor={uploadInputId}
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Upload ID Document (Aadhaar / Govt ID — PDF, JPG, PNG, max 5 MB) *
                </label>

                {selectedFile ? (
                  <div className="mt-1.5 flex items-center justify-between gap-3 rounded-[16px] border border-[#B85F38]/40 bg-[#F6E8DF] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E9B68F] text-[#3A2016]">
                        <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#2B1A12]">
                          {selectedFile.name}
                        </p>
                        <p className="text-[11px] text-[#8A6A5C]">
                          {selectedFile.sizeLabel} · Ready
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <label
                        htmlFor={uploadInputId}
                        className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1 text-[11px] font-semibold text-[#3A2016] hover:border-[#B85F38]"
                      >
                        Replace
                      </label>
                      <button
                        type="button"
                        onClick={() => setSelectedFile(null)}
                        aria-label="Remove uploaded document"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#8A6A5C] hover:bg-[#FCF4EE] hover:text-[#A8382A]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label
                    htmlFor={uploadInputId}
                    className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[16px] border-2 border-dashed bg-[#F6E8DF]/55 px-4 py-6 text-center transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]/45 ${
                      errors.document ? 'border-[#A8382A]' : 'border-[#EBD4C6]'
                    }`}
                  >
                    <UploadCloud
                      className="h-7 w-7 text-[#B85F38]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-bold text-[#3A2016]">
                        Click to choose your Aadhaar / ID document
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                        Supports PDF, JPG, JPEG, PNG up to 5 MB
                      </p>
                    </div>
                  </label>
                )}

                <input
                  id={uploadInputId}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="sr-only"
                />

                {errors.document && (
                  <p
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-[#A8382A]"
                  >
                    {errors.document}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={addressInputId}
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Residential Address *
                </label>
                <textarea
                  id={addressInputId}
                  rows={3}
                  placeholder="House/Flat No., Street, Area, City, State & PIN Code"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (errors.address) {
                      setErrors((prev) => ({ ...prev, address: undefined }));
                    }
                  }}
                  className={`mt-1.5 w-full rounded-[14px] border bg-[#FCF4EE] p-3.5 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                    errors.address
                      ? 'border-[#A8382A] focus-visible:ring-[#A8382A]'
                      : 'border-[#EBD4C6] focus-visible:border-[#B85F38]'
                  }`}
                />
                {errors.address && (
                  <p
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-[#A8382A]"
                  >
                    {errors.address}
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs leading-relaxed text-[#A8382A]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  icon={ArrowRight}
                  disabled={isSubmitting}
                  className="w-full"
                >
                  {isSubmitting
                    ? 'Saving Profile...'
                    : 'Save & Continue to Donor Dashboard'}
                </Button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSkip()}
                  className="w-full cursor-pointer py-1.5 text-center text-xs font-semibold text-[#8A6A5C] transition-colors hover:text-[#B85F38] disabled:opacity-50"
                >
                  Skip for now &rarr;
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[#EBD4C6] bg-[#FCF4EE]/80 py-5 text-center text-xs text-[#8A6A5C]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p>
            &copy; {new Date().getFullYear()} HRIDAYA — A Little From You. All
            rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
