import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Calendar, Info, Layers, Loader2 } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import {
  NEED_CATEGORIES,
  NEED_CATEGORY_LABELS,
  NEED_UNITS,
  NEED_URGENCIES,
  NEED_URGENCY_META,
  toDateInputValue,
  type CreateNeedPayload,
  type InstitutionNeed,
  type NeedCategory,
  type NeedUnit,
  type NeedUrgency,
  type UpdateNeedPayload,
} from './i-need.types';

export interface NeedFormProps {
  mode: 'create' | 'edit';
  initialNeed?: InstitutionNeed;
  isSubmitting: boolean;
  serverError?: string | null;
  serverFieldErrors?: Record<string, string>;
  onSubmit: (payload: CreateNeedPayload | UpdateNeedPayload) => Promise<void>;
  onCancel?: () => void;
}

interface NeedFormValues {
  title: string;
  category: NeedCategory;
  itemName: string;
  description: string;
  quantityRequired: string;
  unit: NeedUnit;
  urgency: NeedUrgency;
  requiredByDate: string;
  additionalDetails: string;
}

type NeedFormField = keyof NeedFormValues;
type NeedFormErrors = Partial<Record<NeedFormField, string>>;

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function NeedForm({
  mode,
  initialNeed,
  isSubmitting,
  serverError,
  serverFieldErrors,
  onSubmit,
  onCancel,
}: NeedFormProps) {
  const isPartiallyFulfilledLocked =
    mode === 'edit' && Boolean(initialNeed && initialNeed.fulfilledQuantity > 0);

  const minQuantity =
    mode === 'edit' && initialNeed ? Math.max(1, initialNeed.fulfilledQuantity) : 1;

  const todayIso = useMemo(() => getTodayDateString(), []);

  const [values, setValues] = useState<NeedFormValues>({
    title: initialNeed?.title ?? '',
    category: initialNeed?.category ?? 'GROCERIES',
    itemName: initialNeed?.itemName ?? '',
    description: initialNeed?.description ?? '',
    quantityRequired:
      initialNeed?.quantityRequired !== undefined
        ? String(initialNeed.quantityRequired)
        : '',
    unit: initialNeed?.unit ?? 'kg',
    urgency: initialNeed?.urgency ?? 'MEDIUM',
    requiredByDate: toDateInputValue(initialNeed?.requiredByDate),
    additionalDetails: initialNeed?.additionalDetails ?? '',
  });

  const [clientErrors, setClientErrors] = useState<NeedFormErrors>({});

  const mergedErrors: NeedFormErrors = {
    ...(serverFieldErrors as NeedFormErrors | undefined),
    ...clientErrors,
  };

  const updateField = <K extends NeedFormField>(field: K, value: NeedFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setClientErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validate = (): NeedFormErrors => {
    const errors: NeedFormErrors = {};
    const title = values.title.trim();
    const itemName = values.itemName.trim();
    const description = values.description.trim();
    const additionalDetails = values.additionalDetails.trim();
    const qty = Number(values.quantityRequired);

    if (title.length < 3 || title.length > 140) {
      errors.title = 'Request title must be between 3 and 140 characters.';
    }

    if (itemName.length < 2 || itemName.length > 120) {
      errors.itemName = 'Item or resource name must be between 2 and 120 characters.';
    }

    if (description.length < 10 || description.length > 1500) {
      errors.description = 'Description must be between 10 and 1500 characters.';
    }

    if (!values.quantityRequired.trim() || !Number.isFinite(qty) || qty <= 0) {
      errors.quantityRequired = 'Enter a positive required quantity greater than 0.';
    } else if (qty < 1) {
      errors.quantityRequired = 'Required quantity must be at least 1.';
    } else if (qty > 100000) {
      errors.quantityRequired = 'Required quantity cannot exceed 100,000.';
    } else if (Math.abs(qty * 100 - Math.round(qty * 100)) >= 1e-6) {
      errors.quantityRequired = 'Quantity can include up to 2 decimal places.';
    } else if (
      mode === 'edit' &&
      initialNeed &&
      qty < initialNeed.fulfilledQuantity
    ) {
      errors.quantityRequired = `Required quantity cannot be less than already fulfilled quantity (${initialNeed.fulfilledQuantity} ${initialNeed.unit}).`;
    }

    if (!values.requiredByDate) {
      errors.requiredByDate = 'Please select a required-by date.';
    } else if (values.requiredByDate < todayIso) {
      errors.requiredByDate = 'Required-by date cannot be in the past.';
    }

    if (additionalDetails.length > 1000) {
      errors.additionalDetails = 'Additional details cannot exceed 1000 characters.';
    }

    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return;
    }

    const numericQty = Number(values.quantityRequired);
    const trimmedAdditional = values.additionalDetails.trim();

    if (mode === 'edit' && initialNeed && isPartiallyFulfilledLocked) {
      const updatePayload: UpdateNeedPayload = {
        title: values.title.trim(),
        description: values.description.trim(),
        quantityRequired: numericQty,
        urgency: values.urgency,
        requiredByDate: values.requiredByDate,
        additionalDetails: trimmedAdditional,
      };
      await onSubmit(updatePayload);
      return;
    }

    const payload: CreateNeedPayload = {
      title: values.title.trim(),
      category: values.category,
      itemName: values.itemName.trim(),
      description: values.description.trim(),
      quantityRequired: numericQty,
      unit: values.unit,
      urgency: values.urgency,
      requiredByDate: values.requiredByDate,
      ...(trimmedAdditional ? { additionalDetails: trimmedAdditional } : mode === 'edit' ? { additionalDetails: '' } : {}),
    };

    await onSubmit(payload);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[#A8382A]/30 bg-[#F9E3DF] px-4 py-3 text-xs font-medium text-[#8E2A1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      {isPartiallyFulfilledLocked && initialNeed && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#B85F38]/30 bg-[#F2D9C9]/65 px-4 py-3 text-xs text-[#3A2016]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <span>
            Donors have already fulfilled{' '}
            <strong>
              {initialNeed.fulfilledQuantity} {initialNeed.unit}
            </strong>
            . Category, item name, and unit are locked; required quantity cannot drop
            below {initialNeed.fulfilledQuantity}.
          </span>
        </div>
      )}

      <div className="space-y-5">
        <Input
          label="Request Title"
          placeholder="e.g., Monthly Rice & Pulses Supply for 65 Children"
          value={values.title}
          onChange={(e) => updateField('title', e.target.value)}
          error={mergedErrors.title}
          disabled={isSubmitting}
          required
        />

        {/* Category Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#8A6A5C]">
              <Layers className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              <span>Category</span>
            </label>
            {isPartiallyFulfilledLocked && (
              <span className="text-[11px] font-medium text-[#8A6A5C]">Locked</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {NEED_CATEGORIES.map((category) => {
              const selected = values.category === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={selected}
                  disabled={isSubmitting || isPartiallyFulfilledLocked}
                  onClick={() => updateField('category', category)}
                  className={`cursor-pointer rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? 'border-[#B85F38] bg-[#3A2016] text-[#FCF4EE] shadow-xs'
                      : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F2D9C9]/70'
                  }`}
                >
                  {NEED_CATEGORY_LABELS[category]}
                </button>
              );
            })}
          </div>
          {mergedErrors.category && (
            <p role="alert" className="text-xs font-medium text-[#A8382A]">
              {mergedErrors.category}
            </p>
          )}
        </div>

        <Input
          label="Item / Resource Name"
          placeholder="e.g., Sona Masoori Rice, Woollen Blankets, School Notebooks"
          value={values.itemName}
          onChange={(e) => updateField('itemName', e.target.value)}
          error={mergedErrors.itemName}
          disabled={isSubmitting || isPartiallyFulfilledLocked}
          required
        />

        {/* Description */}
        <div>
          <label
            htmlFor="need-description"
            className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
          >
            Description
          </label>
          <textarea
            id="need-description"
            rows={4}
            value={values.description}
            onChange={(e) => updateField('description', e.target.value)}
            disabled={isSubmitting}
            placeholder="Describe who will use this resource, quality/packaging needs, or age group details so donors can fulfil accurately..."
            aria-invalid={Boolean(mergedErrors.description)}
            className={`mt-1.5 w-full rounded-[14px] border bg-[#FCF4EE] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55 ${
              mergedErrors.description
                ? 'border-[#A8382A] focus-visible:ring-[#A8382A]'
                : 'border-[#EBD4C6] focus-visible:border-[#B85F38]'
            }`}
          />
          {mergedErrors.description && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[#A8382A]">
              {mergedErrors.description}
            </p>
          )}
        </div>

        {/* Quantity + Unit + Required-By Date */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Required Quantity"
            type="number"
            min={minQuantity}
            max={100000}
            step="any"
            placeholder="e.g., 50"
            value={values.quantityRequired}
            onChange={(e) => updateField('quantityRequired', e.target.value)}
            error={mergedErrors.quantityRequired}
            disabled={isSubmitting}
            required
          />

          <div>
            <label
              htmlFor="need-unit"
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Unit
            </label>
            <select
              id="need-unit"
              value={values.unit}
              onChange={(e) => updateField('unit', e.target.value as NeedUnit)}
              disabled={isSubmitting || isPartiallyFulfilledLocked}
              className={`mt-1.5 h-12 w-full rounded-[14px] border bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55 ${
                mergedErrors.unit
                  ? 'border-[#A8382A] focus-visible:ring-[#A8382A]'
                  : 'border-[#EBD4C6] focus-visible:border-[#B85F38]'
              }`}
            >
              {NEED_UNITS.map((unitOption) => (
                <option key={unitOption} value={unitOption}>
                  {unitOption}
                </option>
              ))}
            </select>
            {mergedErrors.unit && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#A8382A]">
                {mergedErrors.unit}
              </p>
            )}
          </div>

          <Input
            label="Required-By Date"
            type="date"
            min={todayIso}
            value={values.requiredByDate}
            onChange={(e) => updateField('requiredByDate', e.target.value)}
            error={mergedErrors.requiredByDate}
            rightElement={
              <Calendar
                className="pointer-events-none mr-1 h-4 w-4 text-[#8A6A5C]"
                aria-hidden="true"
              />
            }
            disabled={isSubmitting}
            required
          />
        </div>

        {/* Urgency Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
            Urgency Level
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            {NEED_URGENCIES.map((level) => {
              const selected = values.urgency === level;
              const meta = NEED_URGENCY_META[level];
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={selected}
                  disabled={isSubmitting}
                  onClick={() => updateField('urgency', level)}
                  className={`cursor-pointer rounded-2xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? 'border-[#B85F38] bg-[#F2D9C9]/70 ring-1 ring-[#B85F38]'
                      : 'border-[#EBD4C6] bg-[#FCF4EE] hover:bg-[#F6E8DF]'
                  }`}
                >
                  <p className="text-xs font-bold text-[#2B1A12]">{meta.label}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8A6A5C]">
                    {meta.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Additional Details */}
        <div>
          <label
            htmlFor="need-additional-details"
            className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
          >
            Additional Details (Optional)
          </label>
          <textarea
            id="need-additional-details"
            rows={3}
            value={values.additionalDetails}
            onChange={(e) => updateField('additionalDetails', e.target.value)}
            disabled={isSubmitting}
            placeholder={
              values.category === 'CELEBRATE_WITH_PURPOSE'
                ? 'Optional: Share celebration occasion, preferred time slot, or dietary guidelines...'
                : 'Optional: Share delivery hours, storage notes, brand/size preferences, or gate contact...'
            }
            aria-invalid={Boolean(mergedErrors.additionalDetails)}
            className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 transition-colors focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55"
          />
          {mergedErrors.additionalDetails && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[#A8382A]">
              {mergedErrors.additionalDetails}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#EBD4C6] pt-5">
        {onCancel && (
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {mode === 'create' ? 'Publishing Requirement...' : 'Saving Changes...'}
            </span>
          ) : mode === 'create' ? (
            'Publish Requirement'
          ) : (
            'Save Changes'
          )}
        </Button>
      </div>
    </form>
  );
}
