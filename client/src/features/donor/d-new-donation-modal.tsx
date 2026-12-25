import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useAICompanionContext } from '../../components/chatbot/chatbot.context';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Gift,
  HandHeart,
  MapPin,
  PackageCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import type {
  DeliveryMethod,
  DirectOfferCategory,
  DirectOfferUnit,
  DonationContributionType,
  DonorCommunityPreview,
  DonorNeedPreview,
  SubmitDonationDraft,
  VerifiedInstitutionPreview,
} from './d-donor.types';
import { UrgencyBadge } from './d-status-badge';

type DonationModalStep = 'choice' | 'need' | 'direct';

const DIRECT_CATEGORY_OPTIONS: ReadonlyArray<{
  value: DirectOfferCategory;
  label: string;
}> = [
  { value: 'FOOD', label: 'Food Items' },
  { value: 'CLOTHING', label: 'Clothing & Blankets' },
  { value: 'EDUCATION', label: 'Books & Educational Materials' },
  { value: 'HYGIENE', label: 'Hygiene Essentials' },
  { value: 'GROCERIES', label: 'Groceries & Grains' },
  { value: 'MEDICINE', label: 'Medicines & First Aid' },
  { value: 'ESSENTIALS', label: 'Daily Essentials' },
  { value: 'OTHER', label: 'Other Useful Resources' },
];

const DIRECT_UNIT_OPTIONS: ReadonlyArray<DirectOfferUnit> = [
  'pieces',
  'kg',
  'litres',
  'packets',
  'meals',
  'sets',
  'boxes',
  'kits',
  'units',
];

function createKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export interface NewDonationModalProps {
  isOpen: boolean;
  needs: DonorNeedPreview[];
  institutions: VerifiedInstitutionPreview[];
  donorName: string;
  activeCommunities: DonorCommunityPreview[];
  onClose: () => void;
  onSubmitDonation: (draft: SubmitDonationDraft) => Promise<boolean>;
}

export function NewDonationModal({
  isOpen,
  needs,
  institutions,
  donorName,
  activeCommunities,
  onClose,
  onSubmitDonation,
}: NewDonationModalProps) {
  const needSelectId = useId();
  const communitySelectId = useId();
  const directInstitutionId = useId();
  const directCategoryId = useId();
  const directUnitId = useId();
  const directDescId = useId();
  const directPhotoId = useId();

  const openNeeds = useMemo(
    () => needs.filter((n) => n.remainingQuantity > 0),
    [needs]
  );
  const verifiedInstitutions = useMemo(
    () => institutions.filter((inst) => inst.verified),
    [institutions]
  );
  const hasActiveCommunities = activeCommunities.length > 0;

  const [step, setStep] = useState<DonationModalStep>('choice');

  // Shared contribution attribution & idempotency key per open attempt
  const [contributionType, setContributionType] =
    useState<DonationContributionType>('INDIVIDUAL');
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>(
    activeCommunities[0]?.id ?? ''
  );
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitKeyRef = useRef<string>(createKey());

  // Option A: Fulfil an existing Need
  const [selectedNeedId, setSelectedNeedId] = useState<string>(
    openNeeds[0]?.id ?? ''
  );
  const [selectedNeedItemId, setSelectedNeedItemId] = useState<string>('');
  const [needQuantityInput, setNeedQuantityInput] = useState<string>('5');
  const [needMethod, setNeedMethod] = useState<DeliveryMethod | null>(null);
  const [needQuantityError, setNeedQuantityError] = useState<string | undefined>();

  // Option B: Direct Donation Offer
  const [selectedInstitutionId, setSelectedInstitutionId] = useState<string>(
    verifiedInstitutions[0]?.id ?? ''
  );
  const [directItemName, setDirectItemName] = useState<string>('');
  const [directCategory, setDirectCategory] = useState<DirectOfferCategory>('CLOTHING');
  const [directQuantityInput, setDirectQuantityInput] = useState<string>('10');
  const [directUnit, setDirectUnit] = useState<DirectOfferUnit>('pieces');
  const [directDescription, setDirectDescription] = useState<string>('');
  const [directMethod, setDirectMethod] = useState<DeliveryMethod>('DELIVER_BY_DONOR');
  const [directPhotoFile, setDirectPhotoFile] = useState<File | null>(null);
  const [directQuantityError, setDirectQuantityError] = useState<string | undefined>();
  const aiContext = useAICompanionContext();
  const {
    registerForm,
    syncFormValues,
    unregisterForm,
    consumeFormPatch,
    notifySubmissionConfirmed,
    pendingPatch,
  } = aiContext ?? {};

  const handledPatchNonceRef = useRef<number | null>(null);
  const wasOpenRef = useRef(false);
  const directFormRef = useRef<HTMLFormElement | null>(null);
  const [patchVerifyTick, setPatchVerifyTick] = useState(0);
  const pendingVerificationRef = useRef<{
    nonce: number;
    expected: Record<string, string>;
    rejectedFields: string[];
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      unregisterForm?.('donor_direct_offer');
      return;
    }
    registerForm?.('donor_direct_offer', {
      directCategory,
      directItemName,
      directQuantity: Number(directQuantityInput) || '',
      directUnit,
      directMethod,
      directDescription,
      note,
    });
    return () => {
      unregisterForm?.('donor_direct_offer');
    };
  }, [isOpen, registerForm, unregisterForm]);

  useEffect(() => {
    if (!isOpen) return;
    syncFormValues?.('donor_direct_offer', {
      directCategory,
      directItemName,
      directQuantity: Number(directQuantityInput) || '',
      directUnit,
      directMethod,
      directDescription,
      note,
    });
  }, [
    isOpen,
    directCategory,
    directItemName,
    directQuantityInput,
    directUnit,
    directMethod,
    directDescription,
    note,
    syncFormValues,
  ]);

  // Phase 1: Receive & validate patch, switch to direct step, apply ONLY mentioned fields
  useEffect(() => {
    if (
      !pendingPatch ||
      pendingPatch.formId !== 'donor_direct_offer' ||
      handledPatchNonceRef.current === pendingPatch.nonce
    ) {
      return;
    }

    if (!isOpen) {
      if (import.meta.env.DEV) {
        console.info('[Chatbot Diag][DonationModal]', {
          event: 'PATCH_WAITING_FOR_MODAL_OPEN',
          nonce: pendingPatch.nonce,
          isOpen,
          fields: pendingPatch.updates.map((u) => u.field),
        });
      }
      return;
    }

    if (import.meta.env.DEV) {
      console.info('[Chatbot Diag][DonationModal]', {
        event: 'PATCH_RECEIVED',
        nonce: pendingPatch.nonce,
        isOpen,
        stepBefore: step,
        verifiedInstitutionsCount: verifiedInstitutions.length,
        updates: pendingPatch.updates,
      });
    }

    const expected: Record<string, string> = {};
    const rejectedFields: string[] = [];

    for (const upd of pendingPatch.updates) {
      switch (upd.field) {
        case 'directCategory': {
          const val = String(upd.value ?? '');
          if (DIRECT_CATEGORY_OPTIONS.some((opt) => opt.value === val)) {
            setDirectCategory(val as DirectOfferCategory);
            expected.directCategory = val;
          } else {
            rejectedFields.push('directCategory');
          }
          break;
        }
        case 'directItemName': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 2 && val.length <= 120) {
            setDirectItemName(val);
            expected.directItemName = val;
          } else {
            rejectedFields.push('directItemName');
          }
          break;
        }
        case 'directQuantity': {
          const parsed = Number(upd.value);
          if (
            Number.isInteger(parsed) &&
            parsed >= 1 &&
            parsed <= 100000
          ) {
            const valStr = String(parsed);
            setDirectQuantityInput(valStr);
            setDirectQuantityError(undefined);
            expected.directQuantity = valStr;
          } else {
            rejectedFields.push('directQuantity');
          }
          break;
        }
        case 'directUnit': {
          const val = String(upd.value ?? '');
          if (DIRECT_UNIT_OPTIONS.includes(val as DirectOfferUnit)) {
            setDirectUnit(val as DirectOfferUnit);
            expected.directUnit = val;
          } else {
            rejectedFields.push('directUnit');
          }
          break;
        }
        case 'directMethod': {
          const val = String(upd.value ?? '');
          if (
            val === 'DELIVER_BY_DONOR' ||
            val === 'PICKUP_BY_INSTITUTION'
          ) {
            setDirectMethod(val as DeliveryMethod);
            expected.directMethod = val;
          } else {
            rejectedFields.push('directMethod');
          }
          break;
        }
        case 'directDescription': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 10 && val.length <= 1000) {
            setDirectDescription(val);
            expected.directDescription = val;
          } else {
            rejectedFields.push('directDescription');
          }
          break;
        }
        case 'note': {
          const val = String(upd.value ?? '').trim();
          if (val.length <= 300) {
            setNote(val);
            expected.note = val;
          } else {
            rejectedFields.push('note');
          }
          break;
        }
        default:
          rejectedFields.push(upd.field);
          break;
      }
    }

    handledPatchNonceRef.current = pendingPatch.nonce;

    if (Object.keys(expected).length === 0) {
      consumeFormPatch?.('donor_direct_offer', pendingPatch.nonce, {
        appliedFields: [],
        rejectedFields,
        error: 'None of the proposed field updates passed donation form validation.',
      });
      return;
    }

    setStep('direct');
    pendingVerificationRef.current = {
      nonce: pendingPatch.nonce,
      expected,
      rejectedFields,
    };
    setPatchVerifyTick((t) => t + 1);
  }, [isOpen, pendingPatch, consumeFormPatch]);

  // Phase 2: Verify real controlled React state actually updated before acknowledging
  useEffect(() => {
    const pending = pendingVerificationRef.current;
    if (!isOpen || !pending || step !== 'direct') {
      return;
    }

    const liveStateMap: Record<string, string> = {
      directCategory,
      directItemName,
      directQuantity: directQuantityInput,
      directUnit,
      directMethod,
      directDescription,
      note,
    };

    const expectedEntries = Object.entries(pending.expected);
    const allMatched = expectedEntries.every(
      ([field, expectedVal]) => liveStateMap[field] === expectedVal
    );
    if (!allMatched) {
      return;
    }

    const appliedFields = expectedEntries.map(([field]) => field);
    const verifiedValues: Record<string, unknown> = {};
    for (const field of appliedFields) {
      verifiedValues[field] = liveStateMap[field];
    }

    const domSnapshot = directFormRef.current
      ? {
          mounted: true,
          itemInputValue:
            (
              directFormRef.current.querySelector(
                'input[type="text"]'
              ) as HTMLInputElement | null
            )?.value ?? null,
          quantityInputValue:
            (
              directFormRef.current.querySelector(
                'input[type="number"]'
              ) as HTMLInputElement | null
            )?.value ?? null,
          descriptionValue:
            directFormRef.current.querySelector('textarea')?.value ?? null,
        }
      : { mounted: false };

    if (import.meta.env.DEV) {
      console.info('[Chatbot Diag][DonationModal]', {
        event: 'STATE_AND_DOM_VERIFIED',
        nonce: pending.nonce,
        formMounted: Boolean(directFormRef.current),
        appliedFields,
        rejectedFields: pending.rejectedFields,
        verifiedStateValues: verifiedValues,
        domSnapshot,
      });
    }

    pendingVerificationRef.current = null;
    consumeFormPatch?.('donor_direct_offer', pending.nonce, {
      appliedFields,
      rejectedFields: pending.rejectedFields,
      verifiedValues,
    });
  }, [
    patchVerifyTick,
    isOpen,
    step,
    directCategory,
    directItemName,
    directQuantityInput,
    directUnit,
    directMethod,
    directDescription,
    note,
    consumeFormPatch,
  ]);

  const selectedNeed =
    openNeeds.find((n) => n.id === selectedNeedId) ?? openNeeds[0] ?? null;
  const selectedNeedItems = Array.isArray(selectedNeed?.items)
    ? selectedNeed.items
    : [];
  const selectedNeedItem =
    selectedNeedItems.find((it) => it.id === selectedNeedItemId) ??
    selectedNeedItems.find((it) => it.availableQuantity > 0) ??
    selectedNeedItems[0] ??
    null;
  const activeNeedMaxQty = selectedNeedItem
    ? selectedNeedItem.availableQuantity
    : selectedNeed?.remainingQuantity ?? 0;
  const activeNeedUnit = selectedNeedItem
    ? selectedNeedItem.unit
    : selectedNeed?.unit ?? 'units';
  const selectedDirectInstitution =
    verifiedInstitutions.find((i) => i.id === selectedInstitutionId) ??
    verifiedInstitutions[0] ??
    null;

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (
      justOpened &&
      pendingPatch?.formId !== 'donor_direct_offer' &&
      !pendingVerificationRef.current
    ) {
      setStep('choice');
    }
    submitKeyRef.current = createKey();
    setNeedMethod(null);
    setNeedQuantityError(undefined);
    setDirectQuantityError(undefined);
    setFormError(null);
  }, [isOpen, pendingPatch]);

  useEffect(() => {
    if (!isOpen) return;
    const firstOpen = openNeeds[0];
    if (firstOpen && !openNeeds.some((n) => n.id === selectedNeedId)) {
      setSelectedNeedId(firstOpen.id);
    }
    const firstInst = verifiedInstitutions[0];
    if (firstInst && !verifiedInstitutions.some((i) => i.id === selectedInstitutionId)) {
      setSelectedInstitutionId(firstInst.id);
    }
  }, [
    isOpen,
    openNeeds,
    selectedNeedId,
    verifiedInstitutions,
    selectedInstitutionId,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const presetQuantities = selectedNeed
    ? Array.from(
        new Set(
          [5, 10, 20, activeNeedMaxQty].filter(
            (q) => q >= 1 && q <= activeNeedMaxQty
          )
        )
      ).slice(0, 4)
    : [];

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setDirectPhotoFile(null);
      return;
    }
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type.toLowerCase())) {
      setFormError('Optional photo must be a JPG or PNG image.');
      event.target.value = '';
      setDirectPhotoFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Optional photo size cannot exceed 5 MB.');
      event.target.value = '';
      setDirectPhotoFile(null);
      return;
    }
    setFormError(null);
    setDirectPhotoFile(file);
  };

  const handleNeedSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!selectedNeed) {
      setFormError('No open institutional needs are currently available.');
      return;
    }

    const parsedQuantity = Number(needQuantityInput);
    if (!needQuantityInput.trim() || Number.isNaN(parsedQuantity)) {
      setNeedQuantityError('Please enter a valid quantity.');
      return;
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setNeedQuantityError('Quantity must be a whole number of at least 1.');
      return;
    }
    if (parsedQuantity > activeNeedMaxQty) {
      setNeedQuantityError(
        `Cannot exceed remaining need of ${activeNeedMaxQty} ${activeNeedUnit}.`
      );
      return;
    }
    if (contributionType === 'COMMUNITY' && !selectedCommunityId) {
      setFormError(
        'An ACTIVE community membership is required to donate as a community.'
      );
      return;
    }
    if (!needMethod) {
      setFormError(
        'Please select a delivery method (I Will Deliver Myself or Institution Will Pick Up).'
      );
      return;
    }

    setNeedQuantityError(undefined);
    setIsSubmitting(true);
    try {
      const ok = await onSubmitDonation({
        donationKind: 'NEED_FULFILMENT',
        needId: selectedNeed.id,
        ...(selectedNeedItem
          ? { needItemId: selectedNeedItem.id, unit: selectedNeedItem.unit }
          : {}),
        quantity: parsedQuantity,
        preferredDeliveryMethod: needMethod,
        contributionType,
        communityId:
          contributionType === 'COMMUNITY' ? selectedCommunityId : undefined,
        note: note.trim() || undefined,
        idempotencyKey: submitKeyRef.current,
      });
      if (ok) {
        submitKeyRef.current = createKey();
        setNote('');
        onClose();
      } else {
        setFormError(
          'Donation could not be confirmed by the server. Please verify and retry.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDirectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!selectedDirectInstitution) {
      setFormError('Please select a verified, approved institution.');
      return;
    }
    if (directItemName.trim().length < 2) {
      setFormError('Please enter an item name of at least 2 characters.');
      return;
    }
    const parsedQuantity = Number(directQuantityInput);
    if (
      !directQuantityInput.trim() ||
      Number.isNaN(parsedQuantity) ||
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity < 1
    ) {
      setDirectQuantityError('Quantity must be a whole number of at least 1.');
      return;
    }
    setDirectQuantityError(undefined);

    if (directDescription.trim().length < 10) {
      setFormError('Please describe the donated items (at least 10 characters).');
      return;
    }
    if (contributionType === 'COMMUNITY' && !selectedCommunityId) {
      setFormError(
        'An ACTIVE community membership is required to donate as a community.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await onSubmitDonation({
        donationKind: 'DIRECT_OFFER',
        institutionId: selectedDirectInstitution.id,
        itemName: directItemName.trim(),
        category: directCategory,
        quantity: parsedQuantity,
        unit: directUnit,
        description: directDescription.trim(),
        preferredDeliveryMethod: directMethod,
        contributionType,
        communityId:
          contributionType === 'COMMUNITY' ? selectedCommunityId : undefined,
        note: note.trim() || undefined,
        photoFile: directPhotoFile,
        idempotencyKey: submitKeyRef.current,
      });
      if (ok) {
        submitKeyRef.current = createKey();
        setDirectItemName('');
        setDirectDescription('');
        setDirectPhotoFile(null);
        setNote('');
        notifySubmissionConfirmed?.(
          'donor_direct_offer',
          'Your donation offer has been submitted and recorded!'
        );
        onClose();
      } else {
        setFormError(
          'Direct donation offer could not be recorded. Please verify details and retry.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderAttributionControls = () => (
    <>
      <div>
        <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
          Contribute as
        </span>
        <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-1">
          <button
            type="button"
            onClick={() => {
              setContributionType('INDIVIDUAL');
              setFormError(null);
            }}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
              contributionType === 'INDIVIDUAL'
                ? 'bg-[#3A2016] text-[#FCF4EE]'
                : 'text-[#8A6A5C] hover:text-[#3A2016]'
            }`}
          >
            <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
            Individual
          </button>
          <button
            type="button"
            disabled={!hasActiveCommunities}
            onClick={() => {
              setContributionType('COMMUNITY');
              setFormError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              contributionType === 'COMMUNITY'
                ? 'bg-[#3A2016] text-[#FCF4EE]'
                : 'cursor-pointer text-[#8A6A5C] hover:text-[#3A2016]'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Community
          </button>
        </div>
      </div>

      {contributionType === 'COMMUNITY' && hasActiveCommunities && (
        <div>
          <label
            htmlFor={communitySelectId}
            className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
          >
            Select active community
          </label>
          <select
            id={communitySelectId}
            value={selectedCommunityId}
            onChange={(e) => setSelectedCommunityId(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12]"
          >
            {activeCommunities.map((comm) => (
              <option key={comm.id} value={comm.id}>
                {comm.name} ({comm.currentUserRole ?? 'MEMBER'})
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-donation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A12]/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="auth-card-transition max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_20px_50px_rgba(43,26,18,0.28)] sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              {step === 'choice'
                ? 'Choose How to Give'
                : step === 'need'
                  ? 'Option A · Need Fulfilment'
                  : 'Option B · Direct Donation Offer'}
            </p>
            <h2
              id="new-donation-modal-title"
              className="mt-1 font-display text-2xl text-[#2B1A12]"
            >
              {step === 'choice'
                ? 'How would you like to contribute?'
                : step === 'need'
                  ? 'Fulfil an Existing Need'
                  : 'Make a Direct Donation'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new donation modal"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {step !== 'choice' && (
          <button
            type="button"
            onClick={() => {
              setStep('choice');
              setFormError(null);
            }}
            className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Giving Options
          </button>
        )}

        {step === 'choice' && (
          <div className="mt-6 space-y-4">
            <button
              type="button"
              onClick={() => {
                submitKeyRef.current = createKey();
                setStep('need');
              }}
              className="hridaya-card-interactive flex w-full cursor-pointer items-start justify-between gap-4 rounded-[22px] border border-[#EBD4C6] bg-[#F6E8DF]/80 p-5 text-left transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]/70"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                  <PackageCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-xl text-[#2B1A12]">
                    Fulfil an Existing Need
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E5043]">
                    Commit quantities directly toward an active requirement published by
                    verified orphanages or old-age homes.
                  </p>
                  <p className="mt-2 text-[11px] font-bold text-[#B85F38]">
                    {openNeeds.length > 0
                      ? `${openNeeds.length} active institutional ${
                          openNeeds.length === 1 ? 'need' : 'needs'
                        } awaiting support`
                      : 'No active needs currently published — Option B stays open'}
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                submitKeyRef.current = createKey();
                setStep('direct');
              }}
              className="hridaya-card-interactive flex w-full cursor-pointer items-start justify-between gap-4 rounded-[22px] border border-[#B85F38]/40 bg-[#FCF4EE] p-5 text-left transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]/60"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#3A2016] text-[#FCF4EE]">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-xl text-[#2B1A12]">
                    Make a Direct Donation
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E5043]">
                    Offer useful physical resources such as food items, clothing, books, or
                    hygiene kits directly to an approved institution even without a listed
                    need.
                  </p>
                  <p className="mt-2 text-[11px] font-bold text-[#3A2016]">
                    {verifiedInstitutions.length > 0
                      ? `${verifiedInstitutions.length} verified ${
                          verifiedInstitutions.length === 1
                            ? 'institution'
                            : 'institutions'
                        } ready to receive offers`
                      : 'Verified institutions will appear once approved'}
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-[#3A2016]" aria-hidden="true" />
            </button>
          </div>
        )}

        {step === 'need' &&
          (openNeeds.length === 0 ? (
            <div className="mt-5 space-y-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5 text-sm text-[#6E5043]">
              <p className="font-semibold text-[#2B1A12]">
                No open institutional needs are currently listed.
              </p>
              <p className="text-xs leading-relaxed">
                All currently published institutional requirements are fulfilled or awaiting
                confirmation. You can still send useful items directly through a Direct
                Donation Offer.
              </p>
              <Button
                type="button"
                variant="primary"
                icon={ArrowRight}
                onClick={() => {
                  submitKeyRef.current = createKey();
                  setStep('direct');
                }}
              >
                Make a Direct Donation Instead
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleNeedSubmit(e)}
              noValidate
              className="mt-5 space-y-4"
            >
              <div>
                <label
                  htmlFor={needSelectId}
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Select verified need
                </label>
                <select
                  id={needSelectId}
                  value={selectedNeed?.id ?? ''}
                  onChange={(e) => {
                    const nextNeed = openNeeds.find((n) => n.id === e.target.value);
                    setSelectedNeedId(e.target.value);
                    if (nextNeed) {
                      const nextFirstItem =
                        nextNeed.items?.find((it) => it.availableQuantity > 0) ??
                        nextNeed.items?.[0];
                      setSelectedNeedItemId(nextFirstItem?.id ?? '');
                      setNeedQuantityInput(
                        String(
                          Math.min(
                            5,
                            nextFirstItem
                              ? nextFirstItem.availableQuantity
                              : nextNeed.remainingQuantity
                          )
                        )
                      );
                    }
                    setNeedQuantityError(undefined);
                  }}
                  className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3.5 text-sm font-medium text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                >
                  {openNeeds.map((need) => (
                    <option key={need.id} value={need.id}>
                      {need.title} — {need.institutionName} ({need.remainingQuantity}{' '}
                      {need.unit} left)
                    </option>
                  ))}
                </select>
              </div>

              {selectedNeed && (
                <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#3A2016]">
                      <Building2
                        className="h-3.5 w-3.5 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      {selectedNeed.institutionName}
                    </span>
                    <UrgencyBadge urgency={selectedNeed.urgency} />
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1 text-[#8A6A5C]">
                    <MapPin className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                    {selectedNeed.area}, {selectedNeed.city} · Remaining:{' '}
                    <strong className="text-[#B85F38]">
                      {activeNeedMaxQty} {activeNeedUnit}
                    </strong>
                  </p>
                  {selectedNeedItems.length > 0 && (
                    <div className="mt-3">
                      <label className="mb-1 block text-[11px] font-bold text-[#3A2016]">
                        Select Requested Item ({selectedNeedItems.length})
                      </label>
                      <select
                        value={selectedNeedItem?.id ?? ''}
                        onChange={(e) => {
                          const chosen = selectedNeedItems.find(
                            (it) => it.id === e.target.value
                          );
                          setSelectedNeedItemId(e.target.value);
                          if (chosen) {
                            setNeedQuantityInput(
                              String(Math.min(5, Math.max(1, chosen.availableQuantity)))
                            );
                          }
                          setNeedQuantityError(undefined);
                        }}
                        className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs font-semibold text-[#2B1A12]"
                      >
                        {selectedNeedItems.map((it) => (
                          <option
                            key={it.id}
                            value={it.id}
                            disabled={it.availableQuantity <= 0}
                          >
                            {it.itemName} ({it.category}) — {it.availableQuantity}{' '}
                            {it.unit} remaining
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {renderAttributionControls()}

              {presetQuantities.length > 0 && selectedNeed && (
                <div className="flex flex-wrap gap-2">
                  {presetQuantities.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setNeedQuantityInput(String(preset));
                        setNeedQuantityError(undefined);
                      }}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        Number(needQuantityInput) === preset
                          ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                          : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:border-[#B85F38]'
                      }`}
                    >
                      +{preset} {activeNeedUnit}
                    </button>
                  ))}
                </div>
              )}

              <Input
                label={`Quantity (${activeNeedUnit})`}
                type="number"
                min={1}
                max={activeNeedMaxQty || 1}
                step={1}
                value={needQuantityInput}
                error={needQuantityError}
                onChange={(e) => {
                  setNeedQuantityInput(e.target.value);
                  if (needQuantityError) setNeedQuantityError(undefined);
                }}
              />

              <div>
                <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
                  Delivery method *
                </span>
                <div className="mt-1.5 grid grid-cols-1 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-1 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNeedMethod('DELIVER_BY_DONOR');
                      setFormError(null);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                      needMethod === 'DELIVER_BY_DONOR'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C] hover:text-[#3A2016]'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    I Will Deliver Myself
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNeedMethod('PICKUP_BY_INSTITUTION');
                      setFormError(null);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                      needMethod === 'PICKUP_BY_INSTITUTION'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C] hover:text-[#3A2016]'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Institution Will Pick Up
                  </button>
                </div>
                {!needMethod && (
                  <p className="mt-1 text-[11px] text-[#8A6A5C]">
                    Select one option before submitting your contribution.
                  </p>
                )}
              </div>

              <Input
                label="Delivery note (optional)"
                type="text"
                placeholder="Packaging or preferred drop-off window"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              <p className="text-[11px] text-[#8A6A5C]">
                Recorded donor: <strong className="text-[#3A2016]">{donorName}</strong>
              </p>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Donation →'}
                </Button>
              </div>
            </form>
          ))}

        {step === 'direct' &&
          (verifiedInstitutions.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5 text-sm text-[#6E5043]">
              No verified, approved institutions are available to receive direct offers right
              now. Please check back soon.
            </div>
          ) : (
            <form
              ref={directFormRef}
              onSubmit={(e) => void handleDirectSubmit(e)}
              noValidate
              className="mt-5 space-y-4"
            >
              <div>
                <label
                  htmlFor={directInstitutionId}
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Choose verified institution *
                </label>
                <select
                  id={directInstitutionId}
                  value={selectedDirectInstitution?.id ?? ''}
                  onChange={(e) => setSelectedInstitutionId(e.target.value)}
                  className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3.5 text-sm font-medium text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                >
                  {verifiedInstitutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} — {inst.area}, {inst.city} ({inst.residentLabel})
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Item name *"
                type="text"
                placeholder="e.g., Gently used winter sweaters & woollen shawls"
                value={directItemName}
                onChange={(e) => setDirectItemName(e.target.value)}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor={directCategoryId}
                    className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                  >
                    Category *
                  </label>
                  <select
                    id={directCategoryId}
                    value={directCategory}
                    onChange={(e) =>
                      setDirectCategory(e.target.value as DirectOfferCategory)
                    }
                    className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3 text-sm text-[#2B1A12]"
                  >
                    {DIRECT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  label="Quantity *"
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={directQuantityInput}
                  error={directQuantityError}
                  onChange={(e) => {
                    setDirectQuantityInput(e.target.value);
                    if (directQuantityError) setDirectQuantityError(undefined);
                  }}
                />

                <div>
                  <label
                    htmlFor={directUnitId}
                    className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                  >
                    Unit *
                  </label>
                  <select
                    id={directUnitId}
                    value={directUnit}
                    onChange={(e) => setDirectUnit(e.target.value as DirectOfferUnit)}
                    className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3 text-sm text-[#2B1A12]"
                  >
                    {DIRECT_UNIT_OPTIONS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor={directDescId}
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Item description *
                </label>
                <textarea
                  id={directDescId}
                  rows={3}
                  maxLength={1000}
                  placeholder="Condition, age group suitability, packaging details..."
                  value={directDescription}
                  onChange={(e) => setDirectDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3.5 py-2.5 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/80 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
                  Preferred pickup / delivery method *
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-1">
                  <button
                    type="button"
                    onClick={() => setDirectMethod('DELIVER_BY_DONOR')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                      directMethod === 'DELIVER_BY_DONOR'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C] hover:text-[#3A2016]'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                    I Will Deliver Myself
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectMethod('PICKUP_BY_INSTITUTION')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                      directMethod === 'PICKUP_BY_INSTITUTION'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C] hover:text-[#3A2016]'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Institution Will Pick Up
                  </button>
                </div>
              </div>

              {renderAttributionControls()}

              <div>
                <label
                  htmlFor={directPhotoId}
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Optional item photo (JPG or PNG, max 5 MB)
                </label>
                <label
                  htmlFor={directPhotoId}
                  className="mt-1.5 flex cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-dashed border-[#B85F38]/50 bg-[#F6E8DF]/60 px-3.5 py-2.5 text-xs text-[#3A2016] hover:bg-[#F2D9C9]/60"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Camera className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    {directPhotoFile ? directPhotoFile.name : 'Choose a photo of the items (optional)'}
                  </span>
                  <span className="shrink-0 font-semibold text-[#B85F38]">
                    Browse
                  </span>
                </label>
                <input
                  id={directPhotoId}
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
                  Delivery method *
                </span>
                <div className="mt-1.5 grid grid-cols-1 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-1 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNeedMethod('DELIVER_BY_DONOR');
                      setFormError(null);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                      needMethod === 'DELIVER_BY_DONOR'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C] hover:text-[#3A2016]'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    I Will Deliver Myself
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNeedMethod('PICKUP_BY_INSTITUTION');
                      setFormError(null);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                      needMethod === 'PICKUP_BY_INSTITUTION'
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'text-[#8A6A5C] hover:text-[#3A2016]'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Institution Will Pick Up
                  </button>
                </div>
                {!needMethod && (
                  <p className="mt-1 text-[11px] text-[#8A6A5C]">
                    Select one option before submitting your contribution.
                  </p>
                )}
              </div>

              <Input
                label="Delivery note (optional)"
                type="text"
                placeholder="Landmark or preferred contact timing"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              {/* Review Summary */}
              {selectedDirectInstitution && (
                <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 text-xs text-[#3A2016]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#B85F38]">
                    Review Direct Offer
                  </p>
                  <p className="mt-1 font-semibold">
                    {directQuantityInput || '0'} {directUnit} ·{' '}
                    {directItemName.trim() || 'Item name pending'}
                  </p>
                  <p className="mt-0.5 text-[#6E5043]">
                    To {selectedDirectInstitution.name} ·{' '}
                    {directMethod === 'DELIVER_BY_DONOR'
                      ? 'Donor delivery'
                      : 'Institution pickup'}{' '}
                    · Donor: {donorName}
                  </p>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting ? 'Submitting Offer...' : 'Submit Direct Offer →'}
                </Button>
              </div>
            </form>
          ))}
      </div>
    </div>
  );
}
