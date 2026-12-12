import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  HeartHandshake,
  Pencil,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { useAuth } from '../../../context/AuthContext';
import {
  parseAuthServiceError,
  registerTraditionalRestaurant,
  submitGoogleRestaurantOnboarding,
} from '../../../services/auth.service';
import { RestaurantBubbleBackground } from '../components/r-bubble-background';
import { RestaurantDocumentUpload } from '../components/r-document-upload';
import {
  RestaurantOnboardingStepper,
  type OnboardingStep,
} from '../components/r-onboarding-stepper';
import {
  FSSAI_LICENCE_CATEGORIES,
  RESTAURANT_BUSINESS_TYPES,
  type FssaiLicenceCategory,
  type RestaurantBusinessType,
  type RestaurantOnboardingFormData,
} from '../types/r-onboarding-types';

const INDIAN_MOBILE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
const PIN_CODE_REGEX = /^[1-9][0-9]{5}$/;
const FSSAI_NUMBER_REGEX = /^\d{14}$/;
const LANDLINE_REGEX = /^[0-9+\-\s()]{6,15}$/;

type OnboardingStage = OnboardingStep | 'REVIEW' | 'SUBMITTED';
type FormErrors = Partial<Record<keyof RestaurantOnboardingFormData, string>>;

export function RestaurantOnboardingPage() {
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    pendingRestaurantSignup,
    logout,
  } = useAuth();

  const isGoogleFlow =
    isAuthenticated &&
    user?.role === 'RESTAURANT_REPRESENTATIVE' &&
    !user.restaurantApplicationStatus;
  const isTraditionalFlow = Boolean(pendingRestaurantSignup);

  const [stage, setStage] = useState<OnboardingStage>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollBodyRef.current?.scrollTo({ top: 0 });
  }, [stage]);

  const initialOwnerName =
    pendingRestaurantSignup?.name || user?.name || '';
  const initialPhone = pendingRestaurantSignup?.phone || '';

  const [form, setForm] = useState<RestaurantOnboardingFormData>({
    restaurantName: '',
    legalBusinessName: '',
    businessType: 'Restaurant',
    step1OwnerName: initialOwnerName,
    yearEstablished: '',
    numberOfOutlets: '1',
    description: '',

    ownerFullName: initialOwnerName,
    mobileNumber: initialPhone,
    landlineNumber: '',
    alternateContactPerson: '',
    alternateContactNumber: '',

    doorOrBuilding: '',
    streetOrArea: '',
    cityOrTown: '',
    district: '',
    state: '',
    pinCode: '',
    googleMapsLocation: '',

    fssaiNumber: '',
    licenceCategory: 'Basic Registration',
    fssaiCertificate: null,
    ownerIdProof: null,
  });

  const updateField = <K extends keyof RestaurantOnboardingFormData>(
    key: K,
    value: RestaurantOnboardingFormData[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const validateStep = (step: OnboardingStep): boolean => {
    const next: FormErrors = {};
    const currentYear = new Date().getFullYear();

    if (step === 1) {
      if (!form.restaurantName.trim()) {
        next.restaurantName = 'Restaurant name is required.';
      }
      if (!form.step1OwnerName.trim()) {
        next.step1OwnerName = 'Restaurant owner name is required.';
      }
      if (form.yearEstablished.trim()) {
        const yearNum = Number(form.yearEstablished.trim());
        if (
          !Number.isInteger(yearNum) ||
          yearNum < 1900 ||
          yearNum > currentYear
        ) {
          next.yearEstablished = `Enter a valid year between 1900 and ${currentYear}.`;
        }
      }
      const outlets = Number(form.numberOfOutlets.trim());
      if (!form.numberOfOutlets.trim() || !Number.isInteger(outlets) || outlets !== 1) {
        next.numberOfOutlets = 'This prototype currently supports 1 participating outlet.';
      }
    }

    if (step === 2) {
      if (!form.ownerFullName.trim()) {
        next.ownerFullName = "Owner's full name is required.";
      }
      if (!form.mobileNumber.trim()) {
        next.mobileNumber = 'Mobile number is required.';
      } else if (!INDIAN_MOBILE_REGEX.test(form.mobileNumber.trim())) {
        next.mobileNumber = 'Enter a valid 10-digit Indian mobile number.';
      }
      if (
        form.landlineNumber.trim() &&
        !LANDLINE_REGEX.test(form.landlineNumber.trim())
      ) {
        next.landlineNumber = 'Enter a valid landline / telephone number.';
      }
      if (
        form.alternateContactNumber.trim() &&
        !INDIAN_MOBILE_REGEX.test(form.alternateContactNumber.trim())
      ) {
        next.alternateContactNumber = 'Enter a valid 10-digit Indian mobile number.';
      }
    }

    if (step === 3) {
      if (!form.doorOrBuilding.trim()) {
        next.doorOrBuilding = 'Door number / Building name is required.';
      }
      if (!form.streetOrArea.trim()) {
        next.streetOrArea = 'Street / Area is required.';
      }
      if (!form.cityOrTown.trim()) {
        next.cityOrTown = 'Village / Town / City is required.';
      }
      if (!form.district.trim()) {
        next.district = 'District is required.';
      }
      if (!form.state.trim()) {
        next.state = 'State is required.';
      }
      if (!form.pinCode.trim()) {
        next.pinCode = 'PIN code is required.';
      } else if (!PIN_CODE_REGEX.test(form.pinCode.trim())) {
        next.pinCode = 'Enter a valid 6-digit Indian PIN code.';
      }
    }

    if (step === 4) {
      if (!form.fssaiNumber.trim()) {
        next.fssaiNumber = 'FSSAI registration / licence number is required.';
      } else if (!FSSAI_NUMBER_REGEX.test(form.fssaiNumber.trim())) {
        next.fssaiNumber = 'Enter a valid 14-digit FSSAI licence number.';
      }
      if (!form.fssaiCertificate) {
        next.fssaiCertificate = 'Please select an FSSAI certificate file.';
      }
      if (!form.ownerIdProof) {
        next.ownerIdProof = "Please select the owner's identity proof file.";
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleContinue = () => {
    if (typeof stage !== 'number') return;
    if (!validateStep(stage)) return;

    if (stage === 1 && !form.ownerFullName.trim() && form.step1OwnerName.trim()) {
      setForm((prev) => ({
        ...prev,
        ownerFullName: prev.step1OwnerName.trim(),
      }));
    }

    if (stage < 4) {
      setStage((stage + 1) as OnboardingStep);
    } else {
      setStage('REVIEW');
    }
  };

  const handleBack = () => {
    if (stage === 'REVIEW') {
      setStage(4);
      return;
    }
    if (typeof stage === 'number' && stage > 1) {
      setStage((stage - 1) as OnboardingStep);
      return;
    }
    navigate('/register');
  };

  const handleSubmitApplication = async () => {
    if (isSubmitting) return;

    const fssaiFile = form.fssaiCertificate?.file;
    const idProofFile = form.ownerIdProof?.file;
    if (!fssaiFile || !idProofFile) {
      setSubmitError('Please select both required verification documents.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const formData = new FormData();
      formData.append('restaurantName', form.restaurantName.trim());
      if (form.legalBusinessName.trim()) {
        formData.append('legalBusinessName', form.legalBusinessName.trim());
      }
      formData.append('businessType', form.businessType);
      formData.append('ownerName', form.step1OwnerName.trim());
      if (form.yearEstablished.trim()) {
        formData.append('yearEstablished', form.yearEstablished.trim());
      }
      formData.append('numberOfOutlets', form.numberOfOutlets.trim());
      if (form.description.trim()) {
        formData.append('description', form.description.trim());
      }

      formData.append('ownerFullName', form.ownerFullName.trim());
      formData.append('mobileNumber', form.mobileNumber.trim());
      if (form.landlineNumber.trim()) {
        formData.append('landlineNumber', form.landlineNumber.trim());
      }
      if (form.alternateContactPerson.trim()) {
        formData.append('alternateContactPerson', form.alternateContactPerson.trim());
      }
      if (form.alternateContactNumber.trim()) {
        formData.append('alternateContactNumber', form.alternateContactNumber.trim());
      }

      formData.append('doorNumber', form.doorOrBuilding.trim());
      formData.append('street', form.streetOrArea.trim());
      formData.append('city', form.cityOrTown.trim());
      formData.append('district', form.district.trim());
      formData.append('state', form.state.trim());
      formData.append('pinCode', form.pinCode.trim());
      if (form.googleMapsLocation.trim()) {
        formData.append('mapLocation', form.googleMapsLocation.trim());
      }

      formData.append('fssaiNumber', form.fssaiNumber.trim());
      formData.append('fssaiCategory', form.licenceCategory);
      formData.append('fssaiCertificate', fssaiFile);
      formData.append('ownerIdentityProof', idProofFile);

      if (isTraditionalFlow && pendingRestaurantSignup) {
        formData.append('name', pendingRestaurantSignup.name);
        formData.append('email', pendingRestaurantSignup.email);
        if (pendingRestaurantSignup.phone) {
          formData.append('phone', pendingRestaurantSignup.phone);
        }
        formData.append('password', pendingRestaurantSignup.password);
        formData.append('role', 'RESTAURANT_REPRESENTATIVE');

        const submittedEmail = pendingRestaurantSignup.email;
        await registerTraditionalRestaurant(formData);
        logout();
        navigate(
          `/verify-email?email=${encodeURIComponent(submittedEmail)}&sent=1`,
          { replace: true }
        );
      } else if (isGoogleFlow) {
        await submitGoogleRestaurantOnboarding(formData);
        logout();
        navigate('/login', {
          replace: true,
          state: {
            successMessage:
              'Restaurant application submitted successfully. Please log in to track your application.',
          },
        });
      } else {
        setSubmitError('Your signup session has expired. Please start from Sign Up.');
      }
    } catch (error) {
      const parsed = parseAuthServiceError(
        error,
        'Unable to submit your restaurant application. Please review your details and try again.'
      );
      setSubmitError(parsed.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeStepperStep: OnboardingStep =
    typeof stage === 'number' ? stage : 4;

  if (stage !== 'SUBMITTED' && !isTraditionalFlow && !isGoogleFlow) {
    if (isAuthenticated && user?.role === 'RESTAURANT_REPRESENTATIVE') {
      if (user.restaurantApplicationStatus === 'APPROVED') {
        return <Navigate to="/restaurant" replace />;
      }
      if (user.restaurantApplicationStatus) {
        return <Navigate to="/restaurant/status" replace />;
      }
    }

    return (
      <div className="relative min-h-screen overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12] flex flex-col">
        <RestaurantBubbleBackground />
        <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-10">
          <div className="w-full rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 text-center shadow-[0_2px_10px_rgba(80,40,20,0.08)] sm:p-8">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#F2D9C9] text-[#B85F38]">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-display text-2xl text-[#2B1A12]">
              Signup session expired
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#8A6A5C]">
              For your security, account signup details are kept in memory only and
              are cleared on page refresh. Please restart from Sign Up to complete
              your restaurant registration.
            </p>
            <div className="mt-6 flex justify-center">
              <Button
                type="button"
                variant="primary"
                icon={ArrowRight}
                onClick={() => navigate('/register', { replace: true })}
              >
                Return to Sign Up
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const stepHeaders: Record<
    Exclude<OnboardingStage, 'SUBMITTED'>,
    { title: string; subtitle: string }
  > = {
    1: {
      title: 'Step 1 — Restaurant & Business Details',
      subtitle: 'Tell us about your participating restaurant outlet.',
    },
    2: {
      title: 'Step 2 — Owner & Contact Details',
      subtitle:
        'Update owner contact details if the owner differs from the signup user.',
    },
    3: {
      title: 'Step 3 — Restaurant Location',
      subtitle:
        'Used later to match nearby verified orphanages and old-age homes.',
    },
    4: {
      title: 'Step 4 — FSSAI & Identity Verification',
      subtitle: 'Required food-safety and owner identity details.',
    },
    REVIEW: {
      title: 'Review Restaurant Registration',
      subtitle: 'Verify your entered details before submitting.',
    },
  };
  const currentHeader =
    stage === 'SUBMITTED' ? stepHeaders.REVIEW : stepHeaders[stage];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12] flex flex-col">
      <RestaurantBubbleBackground />

      <header className="relative z-20 sticky top-0 border-b border-[#EBD4C6] bg-[#FCF4EE]/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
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
                Restaurant Registration
              </span>
            </span>
          </Link>

          <Link
            to="/register"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Sign Up
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 py-4 sm:px-6 sm:py-6">
        <div className="grid grid-cols-1 gap-5 lg:h-[calc(100dvh-7.5rem)] lg:min-h-[560px] lg:max-h-[720px] lg:grid-cols-12 lg:items-stretch">
          {/* Left progress rail on desktop / compact horizontal stepper on mobile */}
          <aside className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 shadow-[0_2px_10px_rgba(80,40,20,0.08)] backdrop-blur-[2px] sm:p-5 lg:col-span-4 lg:flex lg:h-full lg:flex-col lg:p-6">
            <p className="hidden text-xs font-bold uppercase tracking-widest text-[#B85F38] lg:block">
              Partner Registration
            </p>
            <h1 className="hidden mt-1.5 font-display text-2xl text-[#2B1A12] lg:block">
              Restaurant Details
            </h1>
            <p className="hidden mt-1.5 text-xs leading-relaxed text-[#8A6A5C] lg:block">
              Complete these four steps so care institutions can trust and receive
              surplus food safely.
            </p>

            <div className="lg:mt-6">
              <RestaurantOnboardingStepper
                currentStep={activeStepperStep}
                isReviewOrDone={stage === 'REVIEW' || stage === 'SUBMITTED'}
              />
            </div>
          </aside>

          {/* Right fixed-height form card with internal scrollable body */}
          <section className="flex h-[calc(100dvh-13.5rem)] min-h-[420px] flex-col overflow-hidden rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 shadow-[0_2px_10px_rgba(80,40,20,0.08)] backdrop-blur-[2px] lg:col-span-8 lg:h-full">
            <div className="shrink-0 border-b border-[#EBD4C6] px-5 py-4 sm:px-7 sm:py-5">
              <h2 className="font-display text-xl text-[#2B1A12] sm:text-2xl">
                {currentHeader.title}
              </h2>
              <p className="mt-1 text-xs text-[#8A6A5C]">{currentHeader.subtitle}</p>
            </div>

            <div
              ref={scrollBodyRef}
              className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-4 sm:px-7 sm:py-5"
            >
              {stage === 1 && (
                <div className="space-y-4">

                <Input
                  label="Restaurant Name *"
                  placeholder="Green Leaf Restaurant"
                  value={form.restaurantName}
                  error={errors.restaurantName}
                  onChange={(e) => updateField('restaurantName', e.target.value)}
                />

                <Input
                  label="Legal Business Name (Optional — if different)"
                  placeholder="Green Leaf Hospitality Pvt. Ltd."
                  value={form.legalBusinessName}
                  onChange={(e) => updateField('legalBusinessName', e.target.value)}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="r-business-type"
                      className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                    >
                      Business Type *
                    </label>
                    <select
                      id="r-business-type"
                      value={form.businessType}
                      onChange={(e) =>
                        updateField(
                          'businessType',
                          e.target.value as RestaurantBusinessType
                        )
                      }
                      className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                    >
                      {RESTAURANT_BUSINESS_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Input
                    label="Restaurant Owner Name *"
                    placeholder="Asha Rao"
                    value={form.step1OwnerName}
                    error={errors.step1OwnerName}
                    onChange={(e) => updateField('step1OwnerName', e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Year Established (Optional)"
                    type="number"
                    placeholder="2018"
                    value={form.yearEstablished}
                    error={errors.yearEstablished}
                    onChange={(e) => updateField('yearEstablished', e.target.value)}
                  />

                  <Input
                    label="Number of Outlets * (1 supported)"
                    type="number"
                    min={1}
                    max={1}
                    value={form.numberOfOutlets}
                    error={errors.numberOfOutlets}
                    onChange={(e) => updateField('numberOfOutlets', e.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="r-rest-desc"
                    className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                  >
                    Restaurant Description (Optional)
                  </label>
                  <textarea
                    id="r-rest-desc"
                    rows={3}
                    value={form.description}
                    onChange={(e) => updateField('description', e.target.value)}
                    placeholder="Freshly prepared meals, snacks, and packaged kitchen surplus..."
                    className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                  />
                </div>
              </div>
            )}

            {stage === 2 && (
              <div className="space-y-4">

                <Input
                  label="Owner's Full Name *"
                  placeholder="Asha Rao"
                  value={form.ownerFullName}
                  error={errors.ownerFullName}
                  onChange={(e) => updateField('ownerFullName', e.target.value)}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Mobile Number *"
                    type="tel"
                    placeholder="9876543210"
                    value={form.mobileNumber}
                    error={errors.mobileNumber}
                    onChange={(e) => updateField('mobileNumber', e.target.value)}
                  />

                  <Input
                    label="Restaurant Landline / Telephone (Optional)"
                    type="tel"
                    placeholder="0484-2345678"
                    value={form.landlineNumber}
                    error={errors.landlineNumber}
                    onChange={(e) => updateField('landlineNumber', e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Alternate Contact Person (Optional)"
                    placeholder="Rohan Menon"
                    value={form.alternateContactPerson}
                    onChange={(e) =>
                      updateField('alternateContactPerson', e.target.value)
                    }
                  />

                  <Input
                    label="Alternate Contact Number (Optional)"
                    type="tel"
                    placeholder="9876501234"
                    value={form.alternateContactNumber}
                    error={errors.alternateContactNumber}
                    onChange={(e) =>
                      updateField('alternateContactNumber', e.target.value)
                    }
                  />
                </div>
              </div>
            )}

            {stage === 3 && (
              <div className="space-y-4">

                <Input
                  label="Door Number / Building Name *"
                  placeholder="42, Green Leaf Plaza"
                  value={form.doorOrBuilding}
                  error={errors.doorOrBuilding}
                  onChange={(e) => updateField('doorOrBuilding', e.target.value)}
                />

                <Input
                  label="Street / Area *"
                  placeholder="Marine Drive Road"
                  value={form.streetOrArea}
                  error={errors.streetOrArea}
                  onChange={(e) => updateField('streetOrArea', e.target.value)}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Village / Town / City *"
                    placeholder="Kochi"
                    value={form.cityOrTown}
                    error={errors.cityOrTown}
                    onChange={(e) => updateField('cityOrTown', e.target.value)}
                  />

                  <Input
                    label="District *"
                    placeholder="Ernakulam"
                    value={form.district}
                    error={errors.district}
                    onChange={(e) => updateField('district', e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="State *"
                    placeholder="Kerala"
                    value={form.state}
                    error={errors.state}
                    onChange={(e) => updateField('state', e.target.value)}
                  />

                  <Input
                    label="PIN Code *"
                    placeholder="682031"
                    maxLength={6}
                    value={form.pinCode}
                    error={errors.pinCode}
                    onChange={(e) => updateField('pinCode', e.target.value)}
                  />
                </div>

                <Input
                  label="Google Maps Location (Optional)"
                  placeholder="Paste Google Maps link or landmark note"
                  value={form.googleMapsLocation}
                  onChange={(e) => updateField('googleMapsLocation', e.target.value)}
                />
              </div>
            )}

            {stage === 4 && (
              <div className="space-y-4">

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="FSSAI Registration / Licence Number *"
                    placeholder="14-digit FSSAI number"
                    maxLength={14}
                    value={form.fssaiNumber}
                    error={errors.fssaiNumber}
                    onChange={(e) => updateField('fssaiNumber', e.target.value)}
                  />

                  <div>
                    <label
                      htmlFor="r-licence-category"
                      className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                    >
                      Licence Category *
                    </label>
                    <select
                      id="r-licence-category"
                      value={form.licenceCategory}
                      onChange={(e) =>
                        updateField(
                          'licenceCategory',
                          e.target.value as FssaiLicenceCategory
                        )
                      }
                      className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                    >
                      {FSSAI_LICENCE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <RestaurantDocumentUpload
                  label="FSSAI Certificate Upload *"
                  helperText="PDF, JPG, or PNG up to 5 MB"
                  value={form.fssaiCertificate}
                  error={errors.fssaiCertificate}
                  onChange={(doc) => updateField('fssaiCertificate', doc)}
                />

                <RestaurantDocumentUpload
                  label="Owner's Identity Proof Upload *"
                  helperText="Aadhaar, PAN, or Passport (PDF, JPG, or PNG up to 5 MB)"
                  value={form.ownerIdProof}
                  error={errors.ownerIdProof}
                  onChange={(doc) => updateField('ownerIdProof', doc)}
                />
              </div>
            )}

            {stage === 'REVIEW' && (
              <div className="space-y-5">

                <ReviewSection
                  title="1. Restaurant & Business Details"
                  onEdit={() => setStage(1)}
                  rows={[
                    ['Restaurant Name', form.restaurantName],
                    ['Legal Business Name', form.legalBusinessName || 'Same as above'],
                    ['Business Type', form.businessType],
                    ['Owner Name', form.step1OwnerName],
                    ['Year Established', form.yearEstablished || 'Not specified'],
                    ['Participating Outlets', form.numberOfOutlets],
                    ['Description', form.description || 'Not provided'],
                  ]}
                />

                <ReviewSection
                  title="2. Owner & Contact Details"
                  onEdit={() => setStage(2)}
                  rows={[
                    ["Owner's Full Name", form.ownerFullName],
                    ['Mobile Number', form.mobileNumber],
                    ['Landline / Telephone', form.landlineNumber || 'Not provided'],
                    [
                      'Alternate Contact',
                      form.alternateContactPerson || 'Not provided',
                    ],
                    [
                      'Alternate Number',
                      form.alternateContactNumber || 'Not provided',
                    ],
                  ]}
                />

                <ReviewSection
                  title="3. Restaurant Location"
                  onEdit={() => setStage(3)}
                  rows={[
                    ['Door / Building', form.doorOrBuilding],
                    ['Street / Area', form.streetOrArea],
                    ['City / Town', form.cityOrTown],
                    ['District & State', `${form.district}, ${form.state}`],
                    ['PIN Code', form.pinCode],
                    [
                      'Google Maps Location',
                      form.googleMapsLocation || 'Not provided',
                    ],
                  ]}
                />

                <ReviewSection
                  title="4. FSSAI & Identity Verification"
                  onEdit={() => setStage(4)}
                  rows={[
                    ['FSSAI Licence Number', form.fssaiNumber],
                    ['Licence Category', form.licenceCategory],
                    [
                      'FSSAI Certificate',
                      form.fssaiCertificate?.fileName || 'Missing',
                    ],
                    [
                      'Owner Identity Proof',
                      form.ownerIdProof?.fileName || 'Missing',
                    ],
                  ]}
                />

                <div className="rounded-2xl border border-[#B85F38]/35 bg-[#F6E8DF] p-3.5 text-xs text-[#3A2016]">
                  <strong>Verification Notice:</strong> Upon submission, your
                  application status is set to <strong>SUBMITTED</strong> for
                  admin review. Restaurant Dashboard access unlocks after approval.
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs leading-relaxed text-[#A8382A]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}
              </div>
            )}
            </div>

            <div className="shrink-0 border-t border-[#EBD4C6] px-5 py-4 sm:px-7 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="secondary"
                  icon={ArrowLeft}
                  iconPosition="left"
                  disabled={isSubmitting}
                  onClick={handleBack}
                  className="w-full sm:w-auto"
                >
                  Back
                </Button>

                {stage === 'REVIEW' ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={isSubmitting}
                    onClick={() => void handleSubmitApplication()}
                    className="w-full sm:w-auto"
                  >
                    {isSubmitting
                      ? 'Submitting Application...'
                      : 'Submit Registration'}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    icon={ArrowRight}
                    onClick={handleContinue}
                    className="w-full sm:w-auto"
                  >
                    {stage === 4 ? 'Review Details' : 'Continue'}
                  </Button>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function ReviewSection({
  title,
  rows,
  onEdit,
}: {
  title: string;
  rows: Array<[string, string]>;
  onEdit: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
        <h3 className="text-sm font-bold text-[#2B1A12]">{title}</h3>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/50 bg-[#FCF4EE] px-3 py-1 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" />
          <span>Edit</span>
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="font-medium text-[#8A6A5C]">{label}</dt>
            <dd className="mt-0.5 font-semibold text-[#2B1A12] break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
