import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantStepIndicator } from '../components/r-step-indicator';
import { useRestaurant } from '../data/r-restaurant-context';
import type { FoodCategory, QuantityUnit } from '../types/r-types';

interface DonateFieldErrors {
  foodName?: string;
  quantity?: string;
  preparedAt?: string;
  safeUntil?: string;
}

function getDefaultDateTimeLocal(hoursOffset: number): string {
  const date = new Date(Date.now() + hoursOffset * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function RestaurantDonateFoodPage() {
  const { requestId } = useParams<{ requestId: string }>();
  const navigate = useNavigate();
  const { basePath, getRequestById, draft, setDraft } = useRestaurant();

  const request = requestId ? getRequestById(requestId) : undefined;
  const matchingDraft = draft && draft.requestId === request?.id ? draft : null;

  const [foodName, setFoodName] = useState(
    matchingDraft?.foodName ?? request?.foodTitle ?? ''
  );
  const [foodCategory, setFoodCategory] = useState<FoodCategory>(
    matchingDraft?.foodCategory ?? request?.foodCategory ?? 'COOKED_MEALS'
  );
  const [quantity, setQuantity] = useState(
    matchingDraft ? String(matchingDraft.quantity) : String(Math.min(40, request?.remainingQuantity ?? 20))
  );
  const [unit, setUnit] = useState<QuantityUnit>(
    matchingDraft?.unit ?? request?.unit ?? 'Meals'
  );
  const [preparedAt, setPreparedAt] = useState(
    matchingDraft?.preparedAt ?? getDefaultDateTimeLocal(0)
  );
  const [safeUntil, setSafeUntil] = useState(
    matchingDraft?.safeUntil ?? getDefaultDateTimeLocal(6)
  );
  const [errors, setErrors] = useState<DonateFieldErrors>({});

  if (!request) {
    return (
      <RestaurantShell
        activeSection="explore"
        title="Donate Food"
        backTo={`${basePath}/explore`}
      >
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <p className="font-display text-xl text-[#2B1A12]">
            Food request not found
          </p>
          <Link
            to={`${basePath}/explore`}
            className="mt-4 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE]"
          >
            Back to Food Requests
          </Link>
        </div>
      </RestaurantShell>
    );
  }

  const validate = (): boolean => {
    const nextErrors: DonateFieldErrors = {};
    const trimmedName = foodName.trim();
    const numericQty = Number(quantity);

    if (!trimmedName) {
      nextErrors.foodName = 'Food name is required.';
    }

    if (!quantity.trim() || !Number.isFinite(numericQty) || numericQty <= 0) {
      nextErrors.quantity = 'Enter a valid quantity greater than 0.';
    } else if (numericQty > request.remainingQuantity) {
      nextErrors.quantity = `Quantity cannot exceed remaining need (${request.remainingQuantity} ${(request.unitLabel || request.unit).toLowerCase()}).`;
    }

    if (!preparedAt.trim()) {
      nextErrors.preparedAt = 'Preparation date & time is required.';
    }

    if (!safeUntil.trim()) {
      nextErrors.safeUntil = 'Safe-until deadline is required.';
    } else if (preparedAt && new Date(safeUntil) <= new Date(preparedAt)) {
      nextErrors.safeUntil = 'Safe-until time must be after preparation time.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) {
      return;
    }

    setDraft({
      requestId: request.id,
      targetNeedId: request.targetNeedId || request.id,
      targetNeedItemId: request.targetNeedItemId ?? null,
      targetInstitutionId: request.institutionId,
      foodName: foodName.trim(),
      foodCategory,
      quantity: Number(quantity),
      unit,
      preparedAt,
      safeUntil,
      deliveryMethod: matchingDraft?.deliveryMethod ?? 'INSTITUTION_PICKUP',
    });

    navigate(`${basePath}/donate/${request.id}/review`);
  };

  return (
    <RestaurantShell
      activeSection="explore"
      title="Donate Food"
      backTo={`${basePath}/requests/${request.id}`}
    >
      <div className="mx-auto max-w-xl space-y-5">
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6">
          <RestaurantStepIndicator currentStep={1} />

          <div className="mt-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-3 text-xs">
            <p className="font-bold text-[#2B1A12]">{request.institutionName}</p>
            <p className="mt-0.5 text-[#8A6A5C]">
              Remaining need: {request.remainingQuantity}{' '}
              {(request.unitLabel || request.unit).toLowerCase()} • {request.needByLabel}
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <h2 className="font-display text-lg text-[#2B1A12]">Food Details</h2>

            <Input
              label="Food Name *"
              type="text"
              name="foodName"
              placeholder="Vegetable Rice with Curry"
              value={foodName}
              error={errors.foodName}
              onChange={(e) => {
                setFoodName(e.target.value);
                if (errors.foodName) setErrors((p) => ({ ...p, foodName: undefined }));
              }}
            />

            <div className="w-full">
              <label
                htmlFor="r-food-category"
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Food Category *
              </label>
              <select
                id="r-food-category"
                value={foodCategory}
                onChange={(e) => setFoodCategory(e.target.value as FoodCategory)}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                <option value="COOKED_MEALS">Cooked Meals</option>
                <option value="PACKED_FOOD">Packed Food</option>
                <option value="RAW_INGREDIENTS">Raw Ingredients</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Quantity *"
                type="number"
                name="quantity"
                min={1}
                max={request.remainingQuantity}
                value={quantity}
                error={errors.quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  if (errors.quantity) setErrors((p) => ({ ...p, quantity: undefined }));
                }}
              />

              <div className="w-full">
                <label
                  htmlFor="r-unit-select"
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Unit
                </label>
                <select
                  id="r-unit-select"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                  className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                >
                  <option value="Meals">Meals</option>
                  <option value="Kg">Kg</option>
                  <option value="Packs">Packs</option>
                </select>
              </div>
            </div>

            <Input
              label="Preparation Date & Time *"
              type="datetime-local"
              name="preparedAt"
              value={preparedAt}
              error={errors.preparedAt}
              onChange={(e) => {
                setPreparedAt(e.target.value);
                if (errors.preparedAt) setErrors((p) => ({ ...p, preparedAt: undefined }));
              }}
            />

            <Input
              label="Safe Until (Best before) *"
              type="datetime-local"
              name="safeUntil"
              value={safeUntil}
              error={errors.safeUntil}
              onChange={(e) => {
                setSafeUntil(e.target.value);
                if (errors.safeUntil) setErrors((p) => ({ ...p, safeUntil: undefined }));
              }}
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                icon={ArrowRight}
                className="w-full"
              >
                Next: Review Details
              </Button>
            </div>
          </form>
        </div>
      </div>
    </RestaurantShell>
  );
}
