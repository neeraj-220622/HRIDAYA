import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAICompanionContext } from '../../../components/chatbot/chatbot.context';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { RestaurantShell } from '../components/r-shell';
import { useRestaurant } from '../data/r-restaurant-context';
import { getRestaurantApiErrorMessage } from '../data/r-service';
import type {
  FoodCategory,
  FoodOfferDeliveryMethod,
  FoodStorageType,
  QuantityUnit,
  RestaurantFoodOffer,
} from '../types/r-types';

const CATEGORY_OPTIONS: ReadonlyArray<{ value: FoodCategory; label: string }> = [
  { value: 'COOKED_MEALS', label: 'Cooked Meals' },
  { value: 'PACKED_FOOD', label: 'Packed Food & Snacks' },
  { value: 'RAW_INGREDIENTS', label: 'Raw Ingredients & Rations' },
];

const UNIT_OPTIONS: ReadonlyArray<QuantityUnit> = ['Meals', 'Kg', 'Packs'];

const STORAGE_OPTIONS: ReadonlyArray<{
  value: FoodStorageType;
  label: string;
  requiresTemp: boolean;
}> = [
  { value: 'HOT_HELD', label: 'Hot Held (Insulated / Bain-Marie)', requiresTemp: true },
  { value: 'REFRIGERATED', label: 'Refrigerated Chiller', requiresTemp: true },
  { value: 'FROZEN', label: 'Frozen Storage', requiresTemp: true },
  { value: 'AMBIENT_SEALED', label: 'Ambient Sealed Packaging', requiresTemp: false },
  { value: 'ROOM_TEMPERATURE', label: 'Room Temperature (Freshly Prepared)', requiresTemp: false },
];

function formatDateTimeLocal(hoursOffset: number): string {
  const d = new Date(Date.now() + hoursOffset * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function createIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function RestaurantCreateOfferPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialNeedId = searchParams.get('needId') ?? '';

  const {
    basePath,
    restaurant,
    matchingNeeds,
    createFoodOffer,
  } = useRestaurant();

  const categorySelectId = useId();
  const unitSelectId = useId();
  const storageSelectId = useId();
  const needSelectId = useId();
  const descId = useId();
  const photoInputId = useId();

  const submitKeyRef = useRef<string>(createIdempotencyKey());
  const defaultAddress = restaurant
    ? [
        restaurant.doorNumber,
        restaurant.street,
        restaurant.city,
        restaurant.district,
        `${restaurant.state} ${restaurant.pinCode}`,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  const [itemName, setItemName] = useState('');
  const [foodCategory, setFoodCategory] = useState<FoodCategory>('COOKED_MEALS');
  const [quantity, setQuantity] = useState('25');
  const [unit, setUnit] = useState<QuantityUnit>('Meals');
  const [description, setDescription] = useState('');
  const [preparedAt, setPreparedAt] = useState(() => formatDateTimeLocal(-0.5));
  const [availableUntil, setAvailableUntil] = useState(() => formatDateTimeLocal(4));
  const [storageType, setStorageType] = useState<FoodStorageType>('HOT_HELD');
  const [storageTemperature, setStorageTemperature] = useState('65');
  const [pickupAddress, setPickupAddress] = useState(defaultAddress);
  const [pickupWindowLabel, setPickupWindowLabel] = useState('Same-day kitchen counter pickup');
  const [preferredDeliveryMethod, setPreferredDeliveryMethod] =
    useState<FoodOfferDeliveryMethod>('INSTITUTION_PICKUP');
  const [targetNeedId, setTargetNeedId] = useState(initialNeedId);
  const [sealedPackaging, setSealedPackaging] = useState(true);
  const [markedUnsafe, setMarkedUnsafe] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [createdOffer, setCreatedOffer] = useState<RestaurantFoodOffer | null>(null);
  const [wasDeduplicated, setWasDeduplicated] = useState(false);

  const aiContext = useAICompanionContext();
  const {
    registerForm,
    syncFormValues,
    unregisterForm,
    markManualEdit,
    consumeFormPatch,
    notifySubmissionConfirmed,
    pendingPatch,
  } = aiContext ?? {};

  const handledPatchNonceRef = useRef<number | null>(null);
  const offerFormRef = useRef<HTMLFormElement | null>(null);
  const [patchVerifyTick, setPatchVerifyTick] = useState(0);
  const pendingVerificationRef = useRef<{
    nonce: number;
    expected: Record<string, string | boolean>;
    rejectedFields: string[];
  } | null>(null);

  useEffect(() => {
    registerForm?.('restaurant_food_offer', {
      foodCategory,
      itemName,
      quantity: Number(quantity) || '',
      unit,
      description,
      preparedAt,
      availableUntil,
      storageType,
      storageTemperature: Number(storageTemperature) || '',
      pickupAddress,
      pickupWindowLabel,
      preferredDeliveryMethod,
      sealedPackaging,
    });
    return () => {
      unregisterForm?.('restaurant_food_offer');
    };
  }, [registerForm, unregisterForm]);

  useEffect(() => {
    syncFormValues?.('restaurant_food_offer', {
      foodCategory,
      itemName,
      quantity: Number(quantity) || '',
      unit,
      description,
      preparedAt,
      availableUntil,
      storageType,
      storageTemperature: Number(storageTemperature) || '',
      pickupAddress,
      pickupWindowLabel,
      preferredDeliveryMethod,
      sealedPackaging,
    });
  }, [
    foodCategory,
    itemName,
    quantity,
    unit,
    description,
    preparedAt,
    availableUntil,
    storageType,
    storageTemperature,
    pickupAddress,
    pickupWindowLabel,
    preferredDeliveryMethod,
    sealedPackaging,
    syncFormValues,
  ]);

  useEffect(() => {
    if (
      !pendingPatch ||
      pendingPatch.formId !== 'restaurant_food_offer' ||
      handledPatchNonceRef.current === pendingPatch.nonce
    ) {
      return;
    }

    const expected: Record<string, string | boolean> = {};
    const rejectedFields: string[] = [];

    for (const upd of pendingPatch.updates) {
      switch (upd.field) {
        case 'foodCategory': {
          const val = String(upd.value ?? '');
          if (CATEGORY_OPTIONS.some((opt) => opt.value === val)) {
            setFoodCategory(val as FoodCategory);
            expected.foodCategory = val;
          } else {
            rejectedFields.push('foodCategory');
          }
          break;
        }
        case 'itemName': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 2 && val.length <= 140) {
            setItemName(val);
            expected.itemName = val;
          } else {
            rejectedFields.push('itemName');
          }
          break;
        }
        case 'quantity': {
          const parsed = Number(upd.value);
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100000) {
            const valStr = String(parsed);
            setQuantity(valStr);
            expected.quantity = valStr;
          } else {
            rejectedFields.push('quantity');
          }
          break;
        }
        case 'unit': {
          const val = String(upd.value ?? '');
          if (UNIT_OPTIONS.includes(val as QuantityUnit)) {
            setUnit(val as QuantityUnit);
            expected.unit = val;
          } else {
            rejectedFields.push('unit');
          }
          break;
        }
        case 'description': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 10 && val.length <= 600) {
            setDescription(val);
            expected.description = val;
          } else {
            rejectedFields.push('description');
          }
          break;
        }
        case 'preparedAt': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 8) {
            setPreparedAt(val);
            expected.preparedAt = val;
          } else {
            rejectedFields.push('preparedAt');
          }
          break;
        }
        case 'availableUntil': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 8) {
            setAvailableUntil(val);
            expected.availableUntil = val;
          } else {
            rejectedFields.push('availableUntil');
          }
          break;
        }
        case 'storageType': {
          const val = String(upd.value ?? '');
          if (STORAGE_OPTIONS.some((opt) => opt.value === val)) {
            setStorageType(val as FoodStorageType);
            expected.storageType = val;
          } else {
            rejectedFields.push('storageType');
          }
          break;
        }
        case 'storageTemperature': {
          const val = String(upd.value ?? '').trim();
          setStorageTemperature(val);
          expected.storageTemperature = val;
          break;
        }
        case 'pickupAddress': {
          const val = String(upd.value ?? '').trim();
          if (val.length >= 5 && val.length <= 300) {
            setPickupAddress(val);
            expected.pickupAddress = val;
          } else {
            rejectedFields.push('pickupAddress');
          }
          break;
        }
        case 'pickupWindowLabel': {
          const val = String(upd.value ?? '').trim();
          if (val.length <= 160) {
            setPickupWindowLabel(val);
            expected.pickupWindowLabel = val;
          } else {
            rejectedFields.push('pickupWindowLabel');
          }
          break;
        }
        case 'preferredDeliveryMethod': {
          const val = String(upd.value ?? '');
          if (val === 'INSTITUTION_PICKUP' || val === 'RESTAURANT_DELIVER') {
            setPreferredDeliveryMethod(val as FoodOfferDeliveryMethod);
            expected.preferredDeliveryMethod = val;
          } else {
            rejectedFields.push('preferredDeliveryMethod');
          }
          break;
        }
        case 'sealedPackaging':
          if (typeof upd.value === 'boolean') {
            setSealedPackaging(upd.value);
            expected.sealedPackaging = upd.value;
          } else {
            rejectedFields.push('sealedPackaging');
          }
          break;
        default:
          rejectedFields.push(upd.field);
          break;
      }
    }

    handledPatchNonceRef.current = pendingPatch.nonce;

    if (Object.keys(expected).length === 0) {
      consumeFormPatch?.('restaurant_food_offer', pendingPatch.nonce, {
        appliedFields: [],
        rejectedFields,
        error: 'None of the proposed field updates passed food offer validation.',
      });
      return;
    }

    pendingVerificationRef.current = {
      nonce: pendingPatch.nonce,
      expected,
      rejectedFields,
    };
    setPatchVerifyTick((t) => t + 1);
  }, [pendingPatch, consumeFormPatch]);

  useEffect(() => {
    const pending = pendingVerificationRef.current;
    if (!pending) return;

    const liveStateMap: Record<string, string | boolean> = {
      foodCategory,
      itemName,
      quantity,
      unit,
      description,
      preparedAt,
      availableUntil,
      storageType,
      storageTemperature,
      pickupAddress,
      pickupWindowLabel,
      preferredDeliveryMethod,
      sealedPackaging,
    };

    const expectedEntries = Object.entries(pending.expected);
    const allMatched = expectedEntries.every(
      ([field, expectedVal]) => liveStateMap[field] === expectedVal
    );
    if (!allMatched) return;

    const appliedFields = expectedEntries.map(([field]) => field);
    const verifiedValues: Record<string, unknown> = {};
    for (const field of appliedFields) {
      verifiedValues[field] = liveStateMap[field];
    }

    if (import.meta.env.DEV) {
      const formEl = offerFormRef.current;
      console.info('[Chatbot Diag][RestaurantOfferForm]', {
        event: 'STATE_AND_DOM_VERIFIED',
        nonce: pending.nonce,
        formMounted: Boolean(formEl),
        appliedFields,
        rejectedFields: pending.rejectedFields,
        verifiedStateValues: verifiedValues,
        domSnapshot: formEl
          ? {
              itemName:
                (formEl.querySelector('[name="itemName"]') as HTMLInputElement | null)
                  ?.value ?? null,
              foodCategory:
                (
                  formEl.querySelector(
                    '[name="foodCategory"]'
                  ) as HTMLSelectElement | null
                )?.value ?? null,
              quantity:
                (formEl.querySelector('[name="quantity"]') as HTMLInputElement | null)
                  ?.value ?? null,
            }
          : null,
      });
    }

    pendingVerificationRef.current = null;
    consumeFormPatch?.('restaurant_food_offer', pending.nonce, {
      appliedFields,
      rejectedFields: pending.rejectedFields,
      verifiedValues,
    });
  }, [
    patchVerifyTick,
    foodCategory,
    itemName,
    quantity,
    unit,
    description,
    preparedAt,
    availableUntil,
    storageType,
    storageTemperature,
    pickupAddress,
    pickupWindowLabel,
    preferredDeliveryMethod,
    sealedPackaging,
    consumeFormPatch,
  ]);

  useEffect(() => {
    if (!pickupAddress && defaultAddress) {
      setPickupAddress(defaultAddress);
    }
  }, [defaultAddress, pickupAddress]);

  const storageMeta = STORAGE_OPTIONS.find((opt) => opt.value === storageType);
  const requiresTemp = Boolean(storageMeta?.requiresTemp);

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setPhotoFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const mimeOk = ['image/jpeg', 'image/jpg', 'image/png'].includes(
      file.type.toLowerCase()
    );
    const extOk =
      lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
    if (!mimeOk || !extOk) {
      setErrorBanner('Food photo must be a valid JPG or PNG file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorBanner('Food photo must not exceed 5 MB.');
      return;
    }
    setErrorBanner(null);
    setPhotoFile(file);
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
    saveAsDraft: boolean
  ) => {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorBanner(null);

    const numericQty = Number(quantity);
    if (!itemName.trim() || itemName.trim().length < 2) {
      setErrorBanner('Enter a food item name of at least 2 characters.');
      return;
    }
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setErrorBanner('Quantity must be greater than zero.');
      return;
    }
    if (!description.trim() || description.trim().length < 10) {
      setErrorBanner('Provide a food description of at least 10 characters.');
      return;
    }
    if (!availableUntil) {
      setErrorBanner('Available-until deadline is required.');
      return;
    }
    if (!saveAsDraft && new Date(availableUntil).getTime() <= Date.now()) {
      setErrorBanner('Available-until time must be in the future.');
      return;
    }
    if (!saveAsDraft && requiresTemp && !storageTemperature.trim()) {
      setErrorBanner(
        `Please record storage temperature (°C) for ${storageType.replace(/_/g, ' ').toLowerCase()}.`
      );
      return;
    }
    if (!pickupAddress.trim() || pickupAddress.trim().length < 5) {
      setErrorBanner('Enter a valid pickup address (at least 5 characters).');
      return;
    }

    const parsedTemp =
      requiresTemp && storageTemperature.trim() !== ''
        ? Number(storageTemperature)
        : undefined;
    if (
      requiresTemp &&
      storageTemperature.trim() !== '' &&
      Number.isNaN(parsedTemp)
    ) {
      setErrorBanner('Recorded storage temperature must be a valid number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedNeed = matchingNeeds.find(
        (n) => (n.targetNeedItemId || n.id) === targetNeedId || n.id === targetNeedId
      );
      const { offer, deduplicated } = await createFoodOffer({
        itemName: itemName.trim(),
        foodCategory,
        quantity: numericQty,
        unit,
        description: description.trim(),
        preparedAt: preparedAt ? new Date(preparedAt).toISOString() : undefined,
        availableUntil: new Date(availableUntil).toISOString(),
        storageType,
        storageTemperatureCelsius: parsedTemp,
        sealedPackaging,
        markedUnsafe,
        pickupAddress: pickupAddress.trim(),
        pickupWindowLabel: pickupWindowLabel.trim() || undefined,
        preferredDeliveryMethod,
        targetNeedId: selectedNeed ? selectedNeed.targetNeedId || selectedNeed.id : undefined,
        ...(selectedNeed?.targetNeedItemId
          ? { targetNeedItemId: selectedNeed.targetNeedItemId }
          : {}),
        targetInstitutionId: selectedNeed ? selectedNeed.institutionId : undefined,
        saveAsDraft,
        photoFile,
        idempotencyKey: submitKeyRef.current,
      });

      submitKeyRef.current = createIdempotencyKey();
      setCreatedOffer(offer);
      setWasDeduplicated(deduplicated);
      notifySubmissionConfirmed?.(
        'restaurant_food_offer',
        saveAsDraft
          ? `Your draft food offer "${offer.itemName}" has been saved.`
          : `Your surplus food offer "${offer.itemName}" has been published!`
      );
    } catch (error) {
      setErrorBanner(
        getRestaurantApiErrorMessage(error, 'Failed to submit surplus food offer.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdOffer) {
    return (
      <RestaurantShell
        activeSection="donations"
        title="Surplus Food Offer"
        backTo={`${basePath}/donations`}
      >
        <div className="mx-auto max-w-2xl rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_8px_28px_rgba(58,32,22,0.08)] sm:p-8">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
              {createdOffer.offerStatus === 'DRAFT' ? 'Draft Saved' : 'Published & Verified'}
            </p>
            <h2 className="mt-1 font-display text-2xl text-[#2B1A12]">
              {createdOffer.itemName}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#8A6A5C]">
              {createdOffer.quantity} {createdOffer.unit.toLowerCase()} saved to database with
              eligibility status{' '}
              <strong className="text-[#2B1A12]">{createdOffer.eligibilityStatus}</strong>
              {wasDeduplicated ? ' (idempotent duplicate safely avoided).' : '.'}
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#3A2016]">
              <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              Rule-Based Eligibility Evaluation
            </p>
            <ul className="mt-3 space-y-2 text-xs">
              {createdOffer.eligibilityRuleChecks.map((rule) => (
                <li
                  key={rule.ruleCode}
                  className="flex items-start justify-between gap-3 rounded-xl bg-[#FCF4EE] px-3 py-2"
                >
                  <span className="font-medium text-[#2B1A12]">{rule.label}</span>
                  <span
                    className={`shrink-0 font-bold ${
                      rule.passed ? 'text-[#2D6A4F]' : 'text-[#A8382A]'
                    }`}
                  >
                    {rule.passed ? 'PASS' : 'FAIL'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate(`${basePath}/offers/${createdOffer.id}`)}
              className="flex-1"
            >
              View Offer &amp; Matches
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => navigate(`${basePath}/donations`)}
              className="flex-1"
            >
              Go to My Offers &amp; Donations
            </Button>
          </div>
        </div>
      </RestaurantShell>
    );
  }

  return (
    <RestaurantShell
      activeSection="home"
      title="Create Surplus Food Offer"
      subtitle="Publish eligible surplus food for verified orphanages and old-age homes."
      backTo={basePath}
    >
      <div className="mx-auto max-w-2xl rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_8px_28px_rgba(58,32,22,0.08)] sm:p-8">
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[#E9B68F]/70 bg-[#F6E8DF] p-4 text-xs text-[#3A2016]">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <div>
            <p className="font-bold">Explainable Food Eligibility Screening</p>
            <p className="mt-0.5 leading-relaxed text-[#6E5043]">
              Every offer runs through deterministic safety &amp; operational feasibility checks
              before matching. Missing preparation timestamps or storage conditions keep the offer
              in Draft / Ineligible until completed.
            </p>
          </div>
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/35 bg-[#FDECEA] px-4 py-3 text-xs font-medium text-[#A8382A]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorBanner}</span>
          </div>
        )}

        <form
          ref={offerFormRef}
          onSubmit={(e) => void handleSubmit(e, false)}
          noValidate
          className="space-y-4"
        >
          <Input
            label="Food Item Name *"
            type="text"
            name="itemName"
            placeholder="e.g., Fresh Vegetable Biryani & Raita"
            value={itemName}
            disabled={isSubmitting}
            onChange={(e) => {
              setItemName(e.target.value);
              markManualEdit?.('restaurant_food_offer', 'itemName');
            }}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor={categorySelectId}
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Food Category *
              </label>
              <select
                id={categorySelectId}
                name="foodCategory"
                value={foodCategory}
                disabled={isSubmitting}
                onChange={(e) => {
                  setFoodCategory(e.target.value as FoodCategory);
                  markManualEdit?.('restaurant_food_offer', 'foodCategory');
                }}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Quantity *"
              type="number"
              name="quantity"
              min="1"
              step="1"
              value={quantity}
              disabled={isSubmitting}
              onChange={(e) => setQuantity(e.target.value)}
            />

            <div>
              <label
                htmlFor={unitSelectId}
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Unit *
              </label>
              <select
                id={unitSelectId}
                name="unit"
                value={unit}
                disabled={isSubmitting}
                onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={storageSelectId}
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Storage Condition *
              </label>
              <select
                id={storageSelectId}
                name="storageType"
                value={storageType}
                disabled={isSubmitting}
                onChange={(e) => setStorageType(e.target.value as FoodStorageType)}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {STORAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {requiresTemp && (
              <Input
                label="Recorded Storage Temperature (°C) *"
                type="number"
                name="storageTemperatureCelsius"
                step="0.5"
                placeholder="e.g., 65 or 4"
                value={storageTemperature}
                disabled={isSubmitting}
                onChange={(e) => setStorageTemperature(e.target.value)}
              />
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={
                foodCategory === 'COOKED_MEALS'
                  ? 'Prepared At (Date & Time) *'
                  : 'Prepared / Packed At (Optional)'
              }
              type="datetime-local"
              name="preparedAt"
              value={preparedAt}
              disabled={isSubmitting}
              onChange={(e) => setPreparedAt(e.target.value)}
            />
            <Input
              label="Available Until (Pickup Cutoff) *"
              type="datetime-local"
              name="availableUntil"
              value={availableUntil}
              disabled={isSubmitting}
              onChange={(e) => setAvailableUntil(e.target.value)}
            />
          </div>

          <Input
            label="Pickup Address *"
            type="text"
            name="pickupAddress"
            placeholder="Street address & kitchen loading point"
            value={pickupAddress}
            disabled={isSubmitting}
            onChange={(e) => setPickupAddress(e.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Pickup Notes / Window (Optional)"
              type="text"
              name="pickupWindowLabel"
              placeholder="e.g., Rear kitchen gate before 8 PM"
              value={pickupWindowLabel}
              disabled={isSubmitting}
              onChange={(e) => setPickupWindowLabel(e.target.value)}
            />

            <div>
              <label
                htmlFor={needSelectId}
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Target Institutional Need (Optional)
              </label>
              <select
                id={needSelectId}
                name="targetNeedId"
                value={targetNeedId}
                disabled={isSubmitting}
                onChange={(e) => setTargetNeedId(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                <option value="">Open to All Verified Institutions</option>
                {matchingNeeds.map((need) => (
                  <option
                    key={need.itemId || need.id}
                    value={need.targetNeedItemId || need.id}
                  >
                    {need.institutionName} — {need.title}
                    {need.itemName ? ` (${need.itemName})` : ''} ({need.unallocatedRemaining}{' '}
                    {need.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
              Handover Preference *
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPreferredDeliveryMethod('INSTITUTION_PICKUP')}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition-colors ${
                  preferredDeliveryMethod === 'INSTITUTION_PICKUP'
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F6E8DF]'
                }`}
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                <span>Institution Pickup</span>
              </button>
              <button
                type="button"
                onClick={() => setPreferredDeliveryMethod('RESTAURANT_DELIVER')}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition-colors ${
                  preferredDeliveryMethod === 'RESTAURANT_DELIVER'
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F6E8DF]'
                }`}
              >
                <Truck className="h-4 w-4" aria-hidden="true" />
                <span>Restaurant Drop-Off</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor={descId}
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Ingredients &amp; Packaging Description *
            </label>
            <textarea
              id={descId}
              name="description"
              rows={3}
              disabled={isSubmitting}
              placeholder="Mention allergen notes, container packaging, storage notes, and portion estimate..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            />
          </div>

          <div>
            <label
              htmlFor={photoInputId}
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Optional Food / Packaging Photo (JPG or PNG, max 5 MB)
            </label>
            <div className="mt-1.5 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[#D9BFA9] bg-[#F6E8DF]/65 px-4 py-3">
              <label
                htmlFor={photoInputId}
                className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3A2016]"
              >
                <Camera className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <span>{photoFile ? photoFile.name : 'Attach photo'}</span>
              </label>
              <input
                id={photoInputId}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="sr-only"
                onChange={handlePhotoChange}
              />
              {photoFile && (
                <button
                  type="button"
                  onClick={() => setPhotoFile(null)}
                  className="rounded-full p-1 text-[#8A6A5C] hover:bg-[#FCF4EE] hover:text-[#3A2016]"
                  aria-label="Remove attached photo"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs text-[#2B1A12]">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={sealedPackaging}
                onChange={(e) => setSealedPackaging(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#B85F38]"
              />
              <span>
                I confirm the food is freshly stored in sealed, clean, food-grade containers
                and handled hygienically.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 text-[#8A6A5C]">
              <input
                type="checkbox"
                checked={markedUnsafe}
                onChange={(e) => setMarkedUnsafe(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#A8382A]"
              />
              <span>
                Flag this batch as unsafe / quality-hold (automatically excluded from matching)
              </span>
            </label>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={(e) =>
                void handleSubmit(e as unknown as FormEvent<HTMLFormElement>, true)
              }
              className="sm:w-44"
            >
              Save Draft
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="flex-1"
            >
              {isSubmitting ? 'Publishing Offer...' : 'Publish Food Offer'}
            </Button>
          </div>
        </form>
      </div>
    </RestaurantShell>
  );
}
