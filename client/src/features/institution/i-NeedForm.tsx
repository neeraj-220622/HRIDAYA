import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAICompanionContext } from '../../components/chatbot/chatbot.context';
import {
  AlertCircle,
  Calendar,
  Clock,
  Info,
  Layers,
  Loader2,
  Plus,
  Search,
  Store,
  Trash2,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { fetchEligibleRestaurants } from './i-need.service';
import {
  NEED_CATEGORIES,
  NEED_CATEGORY_LABELS,
  NEED_UNITS,
  NEED_URGENCIES,
  NEED_URGENCY_META,
  areAllNeedItemsFood,
  toDateInputValue,
  type CreateNeedItemPayload,
  type CreateNeedPayload,
  type EligibleRestaurantOption,
  type InstitutionNeed,
  type NeedCategory,
  type NeedUnit,
  type NeedUrgency,
  type RequestAudience,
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

interface NeedItemDraft {
  itemId?: string;
  itemName: string;
  category: NeedCategory;
  description: string;
  quantityRequired: string;
  unit: NeedUnit;
  fulfilledQuantity?: number;
}

interface NeedFormValues {
  title: string;
  description: string;
  urgency: NeedUrgency;
  requiredByDate: string;
  requiredByTime: string;
  additionalDetails: string;
}

type NeedFormField =
  | keyof NeedFormValues
  | 'itemName'
  | 'quantityRequired'
  | 'category'
  | 'unit'
  | 'targetRestaurantId';
type NeedFormErrors = Partial<Record<NeedFormField, string>>;

function getTodayIstDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getInitialTimeIst(isoValue?: string): string {
  if (!isoValue) return '23:59';
  const dt = new Date(isoValue);
  if (Number.isNaN(dt.getTime())) return '23:59';
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return hhmm || '23:59';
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

  const todayIso = useMemo(() => getTodayIstDateString(), []);

  const [values, setValues] = useState<NeedFormValues>({
    title: initialNeed?.title ?? '',
    description: initialNeed?.description ?? '',
    urgency: initialNeed?.urgency ?? 'MEDIUM',
    requiredByDate: toDateInputValue(initialNeed?.requiredByDate),
    requiredByTime: getInitialTimeIst(initialNeed?.requiredByDate),
    additionalDetails: initialNeed?.additionalDetails ?? '',
  });

  const [items, setItems] = useState<NeedItemDraft[]>(() => {
    if (initialNeed?.items && initialNeed.items.length > 0) {
      return initialNeed.items.map((it) => ({
        itemId: it.id,
        itemName: it.itemName,
        category: it.category,
        description: it.description ?? '',
        quantityRequired: String(it.quantityRequired),
        unit: it.unit,
        fulfilledQuantity: it.fulfilledQuantity,
      }));
    }
    return [
      {
        itemName: initialNeed?.itemName ?? '',
        category: initialNeed?.category ?? 'GROCERIES',
        description: '',
        quantityRequired:
          initialNeed?.quantityRequired !== undefined
            ? String(initialNeed.quantityRequired)
            : '',
        unit: initialNeed?.unit ?? 'kg',
        fulfilledQuantity: initialNeed?.fulfilledQuantity ?? 0,
      },
    ];
  });

  const [clientErrors, setClientErrors] = useState<NeedFormErrors>({});

  const allItemsFood = useMemo(() => areAllNeedItemsFood(items), [items]);
  const [requestAudience, setRequestAudience] = useState<RequestAudience>(
    initialNeed?.requestAudience ?? 'ANY_ELIGIBLE_RESTAURANT'
  );
  const [targetRestaurantId, setTargetRestaurantId] = useState<string>(
    initialNeed?.targetRestaurantId ?? ''
  );
  const [restaurantSearch, setRestaurantSearch] = useState('');
  const [eligibleRestaurants, setEligibleRestaurants] = useState<
    EligibleRestaurantOption[]
  >([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(false);

  const aiContext = useAICompanionContext();
  const {
    registerForm,
    syncFormValues,
    unregisterForm,
    consumeFormPatch,
    markManualEdit,
    pendingPatch,
  } = aiContext ?? {};

  useEffect(() => {
    if (mode !== 'create') return;
    registerForm?.('institution_create_need', {
      title: values.title,
      description: values.description,
      urgency: values.urgency,
      requiredByDate: values.requiredByDate,
      itemName: items[0]?.itemName ?? '',
      category: items[0]?.category ?? 'GROCERIES',
      quantityRequired: Number(items[0]?.quantityRequired) || '',
      unit: items[0]?.unit ?? 'kg',
      additionalDetails: values.additionalDetails,
    });
    return () => {
      unregisterForm?.('institution_create_need');
    };
  }, [mode, registerForm, unregisterForm]);

  useEffect(() => {
    if (mode !== 'create') return;
    syncFormValues?.('institution_create_need', {
      title: values.title,
      description: values.description,
      urgency: values.urgency,
      requiredByDate: values.requiredByDate,
      itemName: items[0]?.itemName ?? '',
      category: items[0]?.category ?? 'GROCERIES',
      quantityRequired: Number(items[0]?.quantityRequired) || '',
      unit: items[0]?.unit ?? 'kg',
      additionalDetails: values.additionalDetails,
    });
  }, [mode, values, items, syncFormValues]);

  useEffect(() => {
    if (
      mode !== 'create' ||
      !pendingPatch ||
      pendingPatch.formId !== 'institution_create_need'
    ) {
      return;
    }

    const nextValues: Partial<NeedFormValues> = {};
    const nextItemZero: Partial<NeedItemDraft> = {};

    for (const upd of pendingPatch.updates) {
      switch (upd.field) {
        case 'title':
          nextValues.title = String(upd.value ?? '');
          break;
        case 'description':
          nextValues.description = String(upd.value ?? '');
          break;
        case 'urgency':
          if (typeof upd.value === 'string') {
            nextValues.urgency = upd.value as NeedUrgency;
          }
          break;
        case 'requiredByDate':
          nextValues.requiredByDate = String(upd.value ?? '');
          break;
        case 'additionalDetails':
          nextValues.additionalDetails = String(upd.value ?? '');
          break;
        case 'itemName':
          nextItemZero.itemName = String(upd.value ?? '');
          break;
        case 'category':
          if (typeof upd.value === 'string') {
            nextItemZero.category = upd.value as NeedCategory;
          }
          break;
        case 'quantityRequired':
          nextItemZero.quantityRequired = String(upd.value ?? '');
          break;
        case 'unit':
          if (typeof upd.value === 'string') {
            nextItemZero.unit = upd.value as NeedUnit;
          }
          break;
        default:
          break;
      }
    }

    if (Object.keys(nextValues).length > 0) {
      setValues((prev) => ({ ...prev, ...nextValues }));
    }
    if (Object.keys(nextItemZero).length > 0) {
      setItems((prev) =>
        prev.map((row, idx) => (idx === 0 ? { ...row, ...nextItemZero } : row))
      );
    }

    consumeFormPatch?.('institution_create_need', pendingPatch.nonce);
  }, [mode, pendingPatch, consumeFormPatch]);

  useEffect(() => {
    if (!allItemsFood) {
      setRequestAudience('ANY_ELIGIBLE_RESTAURANT');
      setTargetRestaurantId('');
      setRestaurantSearch('');
      setClientErrors((prev) => {
        if (!prev.targetRestaurantId) return prev;
        const next = { ...prev };
        delete next.targetRestaurantId;
        return next;
      });
    }
  }, [allItemsFood]);

  useEffect(() => {
    if (
      mode !== 'create' ||
      !allItemsFood ||
      requestAudience !== 'SPECIFIC_RESTAURANT'
    ) {
      return;
    }
    let cancelled = false;
    setLoadingRestaurants(true);
    void fetchEligibleRestaurants(restaurantSearch)
      .then((list) => {
        if (!cancelled) setEligibleRestaurants(list);
      })
      .catch(() => {
        if (!cancelled) setEligibleRestaurants([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRestaurants(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, allItemsFood, requestAudience, restaurantSearch]);

  const mergedErrors: NeedFormErrors = {
    ...(serverFieldErrors as NeedFormErrors | undefined),
    ...clientErrors,
  };

  const updateField = <K extends keyof NeedFormValues>(
    field: K,
    value: NeedFormValues[K]
  ) => {
    if (mode === 'create' && ['title', 'description', 'urgency', 'requiredByDate', 'additionalDetails'].includes(field)) {
      markManualEdit?.('institution_create_need', field);
    }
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

  const updateItemField = <K extends keyof NeedItemDraft>(
    index: number,
    field: K,
    value: NeedItemDraft[K]
  ) => {
    const registryField = field === 'itemName' || field === 'category' || field === 'quantityRequired' || field === 'unit' ? String(field) : null;
    if (mode === 'create' && index === 0 && registryField) markManualEdit?.('institution_create_need', registryField);
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
    setClientErrors((prev) => {
      if (!prev.itemName && !prev.quantityRequired) return prev;
      const next = { ...prev };
      delete next.itemName;
      delete next.quantityRequired;
      return next;
    });
  };

  const addItemRow = () => {
    if (items.length >= 20 || isSubmitting) return;
    setItems((prev) => [
      ...prev,
      {
        itemName: '',
        category: 'GROCERIES',
        description: '',
        quantityRequired: '',
        unit: 'kg',
        fulfilledQuantity: 0,
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1 || isSubmitting) return;
    if ((items[index]?.fulfilledQuantity ?? 0) > 0) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const validate = (): NeedFormErrors => {
    const errors: NeedFormErrors = {};
    const title = values.title.trim();
    const description = values.description.trim();
    const additionalDetails = values.additionalDetails.trim();

    if (title.length < 3 || title.length > 140) {
      errors.title = 'Request title must be between 3 and 140 characters.';
    }

    if (description.length < 10 || description.length > 1500) {
      errors.description = 'Description must be between 10 and 1500 characters.';
    }

    for (let i = 0; i < items.length; i += 1) {
      const row = items[i];
      const name = row.itemName.trim();
      const qty = Number(row.quantityRequired);
      if (name.length < 2 || name.length > 120) {
        errors.itemName = `Item #${i + 1}: Name must be between 2 and 120 characters.`;
        break;
      }
      if (!row.quantityRequired.trim() || !Number.isFinite(qty) || qty < 1) {
        errors.quantityRequired = `Item #${i + 1}: Enter required quantity >= 1.`;
        break;
      }
      if (qty > 100000) {
        errors.quantityRequired = `Item #${i + 1}: Required quantity cannot exceed 100,000.`;
        break;
      }
      if (Math.abs(qty * 100 - Math.round(qty * 100)) >= 1e-6) {
        errors.quantityRequired = `Item #${i + 1}: Up to 2 decimal places allowed.`;
        break;
      }
      if ((row.fulfilledQuantity ?? 0) > 0 && qty < (row.fulfilledQuantity ?? 0)) {
        errors.quantityRequired = `Item #${i + 1}: Cannot drop below already fulfilled ${row.fulfilledQuantity} ${row.unit}.`;
        break;
      }
    }

    if (!values.requiredByDate) {
      errors.requiredByDate = 'Please select a required-by date.';
    } else if (values.requiredByDate < todayIso) {
      errors.requiredByDate = 'Required-by date cannot be in the past.';
    }

    if (additionalDetails.length > 1000) {
      errors.additionalDetails = 'Additional details cannot exceed 1000 characters.';
    }

    if (
      mode === 'create' &&
      allItemsFood &&
      requestAudience === 'SPECIFIC_RESTAURANT' &&
      !targetRestaurantId
    ) {
      errors.targetRestaurantId =
        'Please select an approved restaurant for a targeted food request.';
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

    const normalizedItems: CreateNeedItemPayload[] = items.map((row) => ({
      ...(row.itemId ? { itemId: row.itemId } : {}),
      itemName: row.itemName.trim(),
      category: row.category,
      ...(row.description.trim() ? { description: row.description.trim() } : {}),
      quantityRequired: Number(row.quantityRequired),
      unit: row.unit,
    }));

    const firstItem = normalizedItems[0];
    const trimmedAdditional = values.additionalDetails.trim();

    if (mode === 'edit' && initialNeed && isPartiallyFulfilledLocked && normalizedItems.length === 1) {
      const updatePayload: UpdateNeedPayload = {
        title: values.title.trim(),
        description: values.description.trim(),
        quantityRequired: firstItem.quantityRequired,
        urgency: values.urgency,
        requiredByDate: values.requiredByDate,
        requiredByTime: values.requiredByTime || '23:59',
        additionalDetails: trimmedAdditional,
      };
      await onSubmit(updatePayload);
      return;
    }

    const payload: CreateNeedPayload = {
      title: values.title.trim(),
      category: firstItem.category,
      itemName: firstItem.itemName,
      description: values.description.trim(),
      quantityRequired: normalizedItems.reduce((sum, it) => sum + it.quantityRequired, 0),
      unit: firstItem.unit,
      items: normalizedItems,
      ...(mode === 'create' && allItemsFood
        ? {
            requestAudience,
            targetRestaurantId:
              requestAudience === 'SPECIFIC_RESTAURANT' ? targetRestaurantId : null,
          }
        : {}),
      urgency: values.urgency,
      requiredByDate: values.requiredByDate,
      requiredByTime: values.requiredByTime || '23:59',
      ...(trimmedAdditional
        ? { additionalDetails: trimmedAdditional }
        : mode === 'edit'
          ? { additionalDetails: '' }
          : {}),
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

        {/* Multi-Item List */}
        <div className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#3A2016]">
                <Layers className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                <span>Requested Items ({items.length})</span>
              </label>
              <p className="text-[11px] text-[#8A6A5C]">
                Add one or more items. Each item tracks independent fulfilment from donors and restaurants.
              </p>
            </div>
            <button
              type="button"
              onClick={addItemRow}
              disabled={isSubmitting || items.length >= 20}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-3.5 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Item
            </button>
          </div>

          <div className="space-y-3">
            {items.map((row, index) => {
              const rowLocked = (row.fulfilledQuantity ?? 0) > 0;
              return (
                <div
                  key={row.itemId ?? `item-row-${index}`}
                  className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#B85F38]">
                      Item #{index + 1}
                    </span>
                    {items.length > 1 && !rowLocked && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(index)}
                        disabled={isSubmitting}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#8E2A1E] hover:underline"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Item Name"
                      placeholder="e.g., Sona Masoori Rice, Notebooks"
                      value={row.itemName}
                      onChange={(e) =>
                        updateItemField(index, 'itemName', e.target.value)
                      }
                      disabled={isSubmitting || rowLocked}
                      required
                    />

                    <div>
                      <label className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
                        Item Category
                      </label>
                      <select
                        value={row.category}
                        onChange={(e) =>
                          updateItemField(
                            index,
                            'category',
                            e.target.value as NeedCategory
                          )
                        }
                        disabled={isSubmitting || rowLocked}
                        className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] disabled:opacity-55"
                      >
                        {NEED_CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {NEED_CATEGORY_LABELS[category]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Required Quantity"
                      type="number"
                      min={rowLocked ? row.fulfilledQuantity : 1}
                      max={100000}
                      step="any"
                      placeholder="e.g., 50"
                      value={row.quantityRequired}
                      onChange={(e) =>
                        updateItemField(index, 'quantityRequired', e.target.value)
                      }
                      disabled={isSubmitting}
                      required
                    />

                    <div>
                      <label className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
                        Unit
                      </label>
                      <select
                        value={row.unit}
                        onChange={(e) =>
                          updateItemField(index, 'unit', e.target.value as NeedUnit)
                        }
                        disabled={isSubmitting || rowLocked}
                        className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] disabled:opacity-55"
                      >
                        {NEED_UNITS.map((unitOption) => (
                          <option key={unitOption} value={unitOption}>
                            {unitOption}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Input
                      label="Item Note (Optional)"
                      placeholder="Specific quality/size note"
                      value={row.description}
                      onChange={(e) =>
                        updateItemField(index, 'description', e.target.value)
                      }
                      disabled={isSubmitting}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {mergedErrors.itemName && (
            <p role="alert" className="text-xs font-medium text-[#A8382A]">
              {mergedErrors.itemName}
            </p>
          )}
          {mergedErrors.quantityRequired && (
            <p role="alert" className="text-xs font-medium text-[#A8382A]">
              {mergedErrors.quantityRequired}
            </p>
          )}
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="need-description"
            className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
          >
            Overall Request Description
          </label>
          <textarea
            id="need-description"
            rows={3}
            value={values.description}
            onChange={(e) => updateField('description', e.target.value)}
            disabled={isSubmitting}
            placeholder="Describe who will use these items, quality/packaging needs, or age group details so donors can fulfil accurately..."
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

        {/* Required-By Date + Deadline Time (IST) */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Required-By Date (IST)"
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

          <Input
            label="Deadline Time (IST)"
            type="time"
            value={values.requiredByTime}
            onChange={(e) => updateField('requiredByTime', e.target.value)}
            rightElement={
              <Clock
                className="pointer-events-none mr-1 h-4 w-4 text-[#8A6A5C]"
                aria-hidden="true"
              />
            }
            disabled={isSubmitting}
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

        {/* Conditional Restaurant Selection (All-Food Requests Only) */}
        {mode === 'create' && allItemsFood && (
          <div className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                Who should be able to fulfil this food request?
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={requestAudience === 'ANY_ELIGIBLE_RESTAURANT'}
                disabled={isSubmitting}
                onClick={() => {
                  setRequestAudience('ANY_ELIGIBLE_RESTAURANT');
                  setTargetRestaurantId('');
                }}
                className={`cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                  requestAudience === 'ANY_ELIGIBLE_RESTAURANT'
                    ? 'border-[#B85F38] bg-[#FCF4EE] ring-1 ring-[#B85F38]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE]/70 hover:bg-[#FCF4EE]'
                }`}
              >
                <p className="text-xs font-bold text-[#2B1A12]">
                  Any Eligible Restaurant
                </p>
                <p className="mt-1 text-[11px] text-[#8A6A5C]">
                  Discoverable by all approved partner restaurants and public donors.
                </p>
              </button>

              <button
                type="button"
                aria-pressed={requestAudience === 'SPECIFIC_RESTAURANT'}
                disabled={isSubmitting}
                onClick={() => setRequestAudience('SPECIFIC_RESTAURANT')}
                className={`cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                  requestAudience === 'SPECIFIC_RESTAURANT'
                    ? 'border-[#B85F38] bg-[#FCF4EE] ring-1 ring-[#B85F38]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE]/70 hover:bg-[#FCF4EE]'
                }`}
              >
                <p className="text-xs font-bold text-[#2B1A12]">
                  Select a Specific Restaurant
                </p>
                <p className="mt-1 text-[11px] text-[#8A6A5C]">
                  Send a direct request visible only to one approved partner restaurant.
                </p>
              </button>
            </div>

            {requestAudience === 'SPECIFIC_RESTAURANT' && (
              <div className="space-y-2.5 pt-1">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A6A5C]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={restaurantSearch}
                    onChange={(e) => setRestaurantSearch(e.target.value)}
                    placeholder="Search approved restaurants by name..."
                    className="h-10 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] pl-9 pr-3 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus:border-[#B85F38] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Select approved restaurant"
                  value={targetRestaurantId}
                  onChange={(e) => {
                    setTargetRestaurantId(e.target.value);
                    setClientErrors((prev) => {
                      const next = { ...prev };
                      delete next.targetRestaurantId;
                      return next;
                    });
                  }}
                  disabled={isSubmitting || loadingRestaurants}
                  className="h-11 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                >
                  <option value="">
                    {loadingRestaurants
                      ? 'Loading approved restaurants...'
                      : eligibleRestaurants.length === 0
                        ? 'No approved restaurants found'
                        : 'Select an approved restaurant'}
                  </option>
                  {eligibleRestaurants.map((rest) => (
                    <option key={rest.id} value={rest.id}>
                      {rest.restaurantName}
                      {rest.city ? ` — ${rest.city}, ${rest.state}` : ''}
                    </option>
                  ))}
                </select>

                {mergedErrors.targetRestaurantId && (
                  <p role="alert" className="text-xs font-medium text-[#A8382A]">
                    {mergedErrors.targetRestaurantId}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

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
              items.some((it) => it.category === 'CELEBRATE_WITH_PURPOSE')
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
