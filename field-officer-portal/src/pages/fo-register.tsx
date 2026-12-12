import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  FileUp,
  GraduationCap,
  HeartHandshake,
  Lock,
  MapPin,
  User,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { parseApiError } from '../services/api';
import { registerFieldOfficerAccount } from '../services/fieldOfficer.service';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);
const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;

export function OfficerRegisterPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  // Section A — Personal Details
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Section B — Address
  const [houseAndStreet, setHouseAndStreet] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');

  // Section C — Account Security
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Section D — Educational Qualification
  const [highestQualification, setHighestQualification] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [passingYear, setPassingYear] = useState('');
  const [qualificationCertificate, setQualificationCertificate] = useState<File | null>(
    null
  );

  // Section E — Work Experience
  const [experienceType, setExperienceType] = useState<'FRESHER' | 'EXPERIENCED'>(
    'FRESHER'
  );
  const [totalYears, setTotalYears] = useState('0');
  const [previousOrganisation, setPreviousOrganisation] = useState('');
  const [relevantExperienceSummary, setRelevantExperienceSummary] = useState('');
  const [experienceCertificate, setExperienceCertificate] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!successMessage) return;
    const targetEmail = email.trim().toLowerCase();
    const timer = window.setTimeout(() => {
      navigate(
        `/verify-email?email=${encodeURIComponent(targetEmail)}&sent=1`,
        { replace: true }
      );
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [successMessage, email, navigate]);

  if (isAuthenticated && user?.role === 'VERIFICATION_OFFICER') {
    return <Navigate to="/" replace />;
  }

  const validateFile = (file: File | null, label: string): string | null => {
    if (!file) return null;
    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      return `${label}: Only PDF, JPG, and PNG files are permitted.`;
    }
    if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return `${label}: File size must not exceed 5 MB.`;
    }
    return null;
  };

  const validateForm = (): string | null => {
    if (fullName.trim().length < 2) return 'Please enter your full name.';
    if (!dateOfBirth) return 'Please enter your date of birth.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (!INDIAN_PHONE_REGEX.test(phone.trim())) {
      return 'Please enter a valid 10-digit Indian mobile number.';
    }

    if (
      houseAndStreet.trim().length < 2 ||
      city.trim().length < 2 ||
      district.trim().length < 2 ||
      stateName.trim().length < 2
    ) {
      return 'Please complete all address fields.';
    }
    if (!/^\d{6}$/.test(pinCode.trim())) {
      return 'Please enter a valid 6-digit PIN code.';
    }

    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      return 'Password must contain at least one uppercase letter, one lowercase letter, and one number.';
    }
    if (password !== confirmPassword) {
      return 'Password and Confirm Password do not match.';
    }

    if (highestQualification.trim().length < 2 || institutionName.trim().length < 2) {
      return 'Please enter your highest qualification and educational institution.';
    }
    const yearNum = Number(passingYear);
    const currentYear = new Date().getFullYear();
    if (!Number.isInteger(yearNum) || yearNum < 1950 || yearNum > currentYear) {
      return `Passing year must be between 1950 and ${currentYear}.`;
    }
    if (!qualificationCertificate) {
      return 'Please upload your qualification certificate.';
    }
    const qualFileErr = validateFile(
      qualificationCertificate,
      'Qualification certificate'
    );
    if (qualFileErr) return qualFileErr;

    if (experienceType === 'EXPERIENCED') {
      const yearsNum = Number(totalYears);
      if (Number.isNaN(yearsNum) || yearsNum <= 0) {
        return 'Please enter valid total years of experience (greater than 0).';
      }
      if (previousOrganisation.trim().length < 2) {
        return 'Please enter your previous organisation.';
      }
      if (relevantExperienceSummary.trim().length < 10) {
        return 'Please describe your relevant experience (at least 10 characters).';
      }
    }

    const expFileErr = validateFile(experienceCertificate, 'Experience certificate');
    if (expFileErr) return expFileErr;

    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const formData = new FormData();
    formData.append('fullName', fullName.trim());
    formData.append('dateOfBirth', dateOfBirth);
    formData.append('email', email.trim().toLowerCase());
    formData.append('phone', phone.trim());

    formData.append('houseAndStreet', houseAndStreet.trim());
    formData.append('city', city.trim());
    formData.append('district', district.trim());
    formData.append('state', stateName.trim());
    formData.append('pinCode', pinCode.trim());

    formData.append('password', password);
    formData.append('confirmPassword', confirmPassword);

    formData.append('highestQualification', highestQualification.trim());
    formData.append('institutionName', institutionName.trim());
    formData.append('passingYear', String(Number(passingYear)));
    if (qualificationCertificate) {
      formData.append('qualificationCertificate', qualificationCertificate);
    }

    formData.append('experienceType', experienceType);
    formData.append(
      'totalYears',
      experienceType === 'EXPERIENCED' ? String(Number(totalYears)) : '0'
    );
    if (experienceType === 'EXPERIENCED') {
      formData.append('previousOrganisation', previousOrganisation.trim());
      formData.append('relevantExperienceSummary', relevantExperienceSummary.trim());
    }
    if (experienceCertificate) {
      formData.append('experienceCertificate', experienceCertificate);
    }

    setSubmitting(true);
    try {
      const res = await registerFieldOfficerAccount(formData);
      setSuccessMessage(
        res.message ||
          'Your Field Officer account has been created successfully. Please log in using your registered email and password.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(parseApiError(err, 'Registration failed. Please review your details and retry.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/65 focus:border-[#B85F38] focus:outline-none focus:ring-2 focus:ring-[#B85F38]';

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F6E8DF] px-4 py-8 text-[#2B1A12] sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <span className="absolute -left-24 top-12 h-72 w-72 rounded-full bg-[#E9B68F]/35" />
        <span className="absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-[#E9B68F]/30" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-3xl rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_10px_32px_rgba(58,32,22,0.10)] backdrop-blur-sm sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-xl tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B85F38]">
                Field Officer Portal
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:border-[#B85F38]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </Link>
        </div>

        <h1 className="mt-6 font-display text-3xl text-[#2B1A12]">
          Field Officer Registration
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
          Create your HRIDAYA Verification Officer account by providing your personal,
          educational, and experience details.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-4 py-3 text-xs font-medium text-[#A8382A] sm:text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {successMessage ? (
          <div
            role="status"
            className="mt-6 rounded-2xl border border-[#B85F38]/40 bg-[#F6E8DF] p-6 text-center"
          >
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#B85F38]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-2xl text-[#2B1A12]">
              Registration Complete
            </h2>
            <p className="mt-2 text-sm text-[#5F4336]">{successMessage}</p>
            <p className="mt-2 text-xs text-[#8A6A5C]">
              Redirecting you to the Sign In page...
            </p>
            <Link
              to="/login"
              className="mt-4 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              Go to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-6">
            {/* Section A — Personal Details */}
            <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/45 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B85F38]">
                <User className="h-4 w-4" aria-hidden="true" />
                <span>Section A — Personal Details</span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="fo-reg-name" className="block text-xs font-semibold text-[#5F4336]">
                    Full Name *
                  </label>
                  <input
                    id="fo-reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Sharma"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-dob" className="block text-xs font-semibold text-[#5F4336]">
                    Date of Birth *
                  </label>
                  <input
                    id="fo-reg-dob"
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-email" className="block text-xs font-semibold text-[#5F4336]">
                    Email Address *
                  </label>
                  <input
                    id="fo-reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="officer@example.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-phone" className="block text-xs font-semibold text-[#5F4336]">
                    Mobile Number *
                  </label>
                  <input
                    id="fo-reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            {/* Section B — Address */}
            <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/45 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B85F38]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Section B — Address</span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="fo-reg-street" className="block text-xs font-semibold text-[#5F4336]">
                    House Number and Street *
                  </label>
                  <input
                    id="fo-reg-street"
                    type="text"
                    required
                    value={houseAndStreet}
                    onChange={(e) => setHouseAndStreet(e.target.value)}
                    placeholder="House no., building, street name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-city" className="block text-xs font-semibold text-[#5F4336]">
                    City *
                  </label>
                  <input
                    id="fo-reg-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City / Town"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-district" className="block text-xs font-semibold text-[#5F4336]">
                    District *
                  </label>
                  <input
                    id="fo-reg-district"
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="District"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-state" className="block text-xs font-semibold text-[#5F4336]">
                    State *
                  </label>
                  <input
                    id="fo-reg-state"
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="State"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-pin" className="block text-xs font-semibold text-[#5F4336]">
                    PIN Code *
                  </label>
                  <input
                    id="fo-reg-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="530001"
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            {/* Section C — Account Security */}
            <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/45 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B85F38]">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Section C — Account Security</span>
              </div>
              <p className="mt-1 text-[11px] text-[#8A6A5C]">
                Minimum 8 characters with at least one uppercase letter, one lowercase letter, and one number.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="fo-reg-password" className="block text-xs font-semibold text-[#5F4336]">
                    Password *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="fo-reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] pl-3.5 pr-11 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/65 focus:border-[#B85F38] focus:outline-none focus:ring-2 focus:ring-[#B85F38]"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8A6A5C] hover:text-[#3A2016]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="fo-reg-confirm-password" className="block text-xs font-semibold text-[#5F4336]">
                    Confirm Password *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="fo-reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] pl-3.5 pr-11 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/65 focus:border-[#B85F38] focus:outline-none focus:ring-2 focus:ring-[#B85F38]"
                    />
                    <button
                      type="button"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8A6A5C] hover:text-[#3A2016]"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Section D — Educational Qualification */}
            <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/45 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B85F38]">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                <span>Section D — Educational Qualification</span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="fo-reg-qual" className="block text-xs font-semibold text-[#5F4336]">
                    Highest Qualification *
                  </label>
                  <input
                    id="fo-reg-qual"
                    type="text"
                    required
                    value={highestQualification}
                    onChange={(e) => setHighestQualification(e.target.value)}
                    placeholder="e.g. MSW / B.Sc / B.Tech"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-inst" className="block text-xs font-semibold text-[#5F4336]">
                    Educational Institution / University *
                  </label>
                  <input
                    id="fo-reg-inst"
                    type="text"
                    required
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    placeholder="University or College Name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-year" className="block text-xs font-semibold text-[#5F4336]">
                    Passing Year *
                  </label>
                  <input
                    id="fo-reg-year"
                    type="number"
                    min={1950}
                    max={new Date().getFullYear()}
                    required
                    value={passingYear}
                    onChange={(e) => setPassingYear(e.target.value)}
                    placeholder="e.g. 2022"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="fo-reg-qual-file" className="block text-xs font-semibold text-[#5F4336]">
                    Qualification Certificate (PDF, JPG, PNG, max 5 MB) *
                  </label>
                  <label
                    htmlFor="fo-reg-qual-file"
                    className="mt-1.5 flex h-11 cursor-pointer items-center gap-2 rounded-[14px] border border-dashed border-[#B85F38]/60 bg-[#FCF4EE] px-3.5 text-xs text-[#5F4336] hover:border-[#B85F38]"
                  >
                    <FileUp className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <span className="truncate">
                      {qualificationCertificate
                        ? qualificationCertificate.name
                        : 'Choose qualification certificate'}
                    </span>
                  </label>
                  <input
                    id="fo-reg-qual-file"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="sr-only"
                    onChange={(e) =>
                      setQualificationCertificate(e.target.files?.[0] ?? null)
                    }
                  />
                </div>
              </div>
            </section>

            {/* Section E — Work Experience */}
            <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/45 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B85F38]">
                <Briefcase className="h-4 w-4" aria-hidden="true" />
                <span>Section E — Work Experience</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-3">
                {(['FRESHER', 'EXPERIENCED'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setExperienceType(type);
                      if (type === 'FRESHER') {
                        setTotalYears('0');
                      } else if (totalYears === '0') {
                        setTotalYears('1');
                      }
                    }}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                      experienceType === type
                        ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                        : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:border-[#B85F38]'
                    }`}
                  >
                    {type === 'FRESHER' ? 'Fresher (No Prior Experience)' : 'Experienced'}
                  </button>
                ))}
              </div>

              {experienceType === 'EXPERIENCED' ? (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="fo-reg-years" className="block text-xs font-semibold text-[#5F4336]">
                      Total Years of Experience *
                    </label>
                    <input
                      id="fo-reg-years"
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="60"
                      required
                      value={totalYears}
                      onChange={(e) => setTotalYears(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="fo-reg-org" className="block text-xs font-semibold text-[#5F4336]">
                      Previous Organisation *
                    </label>
                    <input
                      id="fo-reg-org"
                      type="text"
                      required
                      value={previousOrganisation}
                      onChange={(e) => setPreviousOrganisation(e.target.value)}
                      placeholder="Organisation / NGO / Department"
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="fo-reg-exp-summary" className="block text-xs font-semibold text-[#5F4336]">
                      Short Description of Relevant Experience *
                    </label>
                    <textarea
                      id="fo-reg-exp-summary"
                      rows={3}
                      required
                      value={relevantExperienceSummary}
                      onChange={(e) => setRelevantExperienceSummary(e.target.value)}
                      placeholder="Describe social work, field inspection, or compliance experience..."
                      className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/65 focus:border-[#B85F38] focus:outline-none focus:ring-2 focus:ring-[#B85F38]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="fo-reg-exp-file" className="block text-xs font-semibold text-[#5F4336]">
                      Experience Certificate / Proof of Work (Optional, PDF/JPG/PNG, max 5 MB)
                    </label>
                    <label
                      htmlFor="fo-reg-exp-file"
                      className="mt-1.5 flex h-11 cursor-pointer items-center gap-2 rounded-[14px] border border-dashed border-[#B85F38]/60 bg-[#FCF4EE] px-3.5 text-xs text-[#5F4336] hover:border-[#B85F38]"
                    >
                      <FileUp className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                      <span className="truncate">
                        {experienceCertificate
                          ? experienceCertificate.name
                          : 'Choose experience certificate or proof of work'}
                      </span>
                    </label>
                    <input
                      id="fo-reg-exp-file"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="sr-only"
                      onChange={(e) =>
                        setExperienceCertificate(e.target.files?.[0] ?? null)
                      }
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#8A6A5C]">
                  Freshers can register without an experience certificate.
                </p>
              )}
            </section>

            <button
              type="submit"
              disabled={submitting}
              className="h-12 w-full rounded-full bg-[#3A2016] text-sm font-semibold text-[#FCF4EE] shadow-sm transition-colors hover:bg-[#B85F38] disabled:opacity-60"
            >
              {submitting ? 'Creating Account...' : 'Create Field Officer Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
