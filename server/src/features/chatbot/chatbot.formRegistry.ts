import { UserRole } from '../../models/user.model';

export type FormFieldType = 'string' | 'number' | 'enum' | 'boolean' | 'date';

export interface FormFieldDefinition {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  autofillAllowed: boolean;
  options?: readonly string[];
  min?: number;
  maxLength?: number;
  requiredWhen?: {
    field: string;
    inValues: readonly string[];
  };
  description?: string;
}

export interface FormDefinition {
  formId: string;
  title: string;
  route: string;
  allowedRoles: readonly UserRole[];
  fields: readonly FormFieldDefinition[];
}

export const FORM_REGISTRY: readonly FormDefinition[] = [
  {
    formId: 'donor_direct_offer',
    title: 'Donor Direct Donation Form',
    route: '/donor?action=donate',
    allowedRoles: ['DONOR', 'COMMUNITY_REPRESENTATIVE'],
    fields: [
      {
        id: 'directCategory',
        label: 'Donation category',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: [
          'FOOD',
          'CLOTHING',
          'EDUCATION',
          'HYGIENE',
          'GROCERIES',
          'MEDICINE',
          'ESSENTIALS',
          'OTHER',
        ],
      },
      {
        id: 'directItemName',
        label: 'Item name',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 160,
      },
      {
        id: 'directQuantity',
        label: 'Quantity',
        type: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
      },
      {
        id: 'directUnit',
        label: 'Unit',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: [
          'pieces',
          'kg',
          'litres',
          'packets',
          'meals',
          'sets',
          'boxes',
          'kits',
          'units',
        ],
      },
      {
        id: 'directMethod',
        label: 'Delivery method',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: ['DELIVER_BY_DONOR', 'PICKUP_BY_INSTITUTION'],
      },
      {
        id: 'directDescription',
        label: 'Pickup location / item description',
        type: 'string',
        required: false,
        autofillAllowed: true,
        maxLength: 500,
      },
      {
        id: 'note',
        label: 'Additional note',
        type: 'string',
        required: false,
        autofillAllowed: true,
        maxLength: 400,
      },
    ],
  },
  {
    formId: 'restaurant_food_offer',
    title: 'Restaurant Surplus Food Offer Form',
    route: '/restaurant/offers/new',
    allowedRoles: ['RESTAURANT_REPRESENTATIVE'],
    fields: [
      {
        id: 'foodCategory',
        label: 'Food category',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: ['COOKED_MEALS', 'PACKED_FOOD', 'RAW_INGREDIENTS'],
      },
      {
        id: 'itemName',
        label: 'Food item name',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 160,
      },
      {
        id: 'quantity',
        label: 'Quantity',
        type: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
      },
      {
        id: 'unit',
        label: 'Unit',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: ['Meals', 'Kg', 'Packs'],
      },
      {
        id: 'description',
        label: 'Description',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 500,
      },
      {
        id: 'storageType',
        label: 'Storage condition',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: [
          'HOT_HELD',
          'REFRIGERATED',
          'FROZEN',
          'AMBIENT_SEALED',
          'ROOM_TEMPERATURE',
        ],
      },
      {
        id: 'storageTemperature',
        label: 'Storage temperature (°C)',
        type: 'number',
        required: false,
        autofillAllowed: true,
        requiredWhen: {
          field: 'storageType',
          inValues: ['HOT_HELD', 'REFRIGERATED', 'FROZEN'],
        },
      },
      {
        id: 'pickupAddress',
        label: 'Pickup address',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 300,
      },
      {
        id: 'pickupWindowLabel',
        label: 'Pickup window',
        type: 'string',
        required: false,
        autofillAllowed: true,
        maxLength: 120,
      },
      {
        id: 'preferredDeliveryMethod',
        label: 'Delivery method',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: ['INSTITUTION_PICKUP', 'RESTAURANT_DELIVER'],
      },
      {
        id: 'sealedPackaging',
        label: 'Sealed packaging confirmed',
        type: 'boolean',
        required: true,
        autofillAllowed: true,
      },
    ],
  },
  {
    formId: 'institution_create_need',
    title: 'Institution Create Need Form',
    route: '/institution/requests/new',
    allowedRoles: ['INSTITUTION_REPRESENTATIVE'],
    fields: [
      {
        id: 'title',
        label: 'Request title',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 160,
      },
      {
        id: 'description',
        label: 'Request description',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 600,
      },
      {
        id: 'urgency',
        label: 'Urgency',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: ['LOW', 'MEDIUM', 'HIGH'],
      },
      {
        id: 'requiredByDate',
        label: 'Required by date (YYYY-MM-DD)',
        type: 'date',
        required: true,
        autofillAllowed: true,
      },
      {
        id: 'itemName',
        label: 'Item name',
        type: 'string',
        required: true,
        autofillAllowed: true,
        maxLength: 160,
      },
      {
        id: 'category',
        label: 'Category',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: [
          'FOOD',
          'CLOTHING',
          'GROCERIES',
          'MEDICINE',
          'EDUCATION',
          'HYGIENE',
          'ESSENTIALS',
          'CELEBRATE_WITH_PURPOSE',
        ],
      },
      {
        id: 'quantityRequired',
        label: 'Quantity required',
        type: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
      },
      {
        id: 'unit',
        label: 'Unit',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: [
          'kg',
          'litres',
          'packets',
          'meals',
          'sets',
          'pieces',
          'boxes',
          'kits',
          'units',
        ],
      },
      {
        id: 'additionalDetails',
        label: 'Additional details',
        type: 'string',
        required: false,
        autofillAllowed: true,
        maxLength: 500,
      },
    ],
  },
] as const;

export function getFormsForRole(role: UserRole): FormDefinition[] {
  return FORM_REGISTRY.filter((f) => f.allowedRoles.includes(role));
}

export function getFormDefinitionForRole(
  formId: string | null | undefined,
  role: UserRole
): FormDefinition | null {
  if (!formId) return null;
  return (
    FORM_REGISTRY.find(
      (f) => f.formId === formId && f.allowedRoles.includes(role)
    ) ?? null
  );
}

export interface ValidatedFieldUpdate {
  field: string;
  value: string | number | boolean | null;
}

export function validateProposedFieldUpdates(params: {
  formDef: FormDefinition;
  updates: ReadonlyArray<{ field: string; value: string | number | boolean | null }>;
  manuallyEditedFields?: readonly string[];
  allowOverwriteManual?: boolean;
}): {
  accepted: ValidatedFieldUpdate[];
  rejected: Array<{ field: string; reason: string }>;
} {
  const accepted: ValidatedFieldUpdate[] = [];
  const rejected: Array<{ field: string; reason: string }> = [];
  const manualSet = new Set(params.manuallyEditedFields ?? []);

  for (const update of params.updates) {
    const fieldDef = params.formDef.fields.find((f) => f.id === update.field);
    if (!fieldDef) {
      rejected.push({ field: update.field, reason: 'Unknown form field.' });
      continue;
    }
    if (!fieldDef.autofillAllowed) {
      rejected.push({
        field: update.field,
        reason: 'Field cannot be autofilled by assistant.',
      });
      continue;
    }
    if (manualSet.has(update.field) && !params.allowOverwriteManual) {
      rejected.push({
        field: update.field,
        reason: 'Preserving user manual edit unless explicitly changed.',
      });
      continue;
    }

    // Allow clearing optional fields with null / empty string
    if (update.value === null || update.value === '') {
      if (fieldDef.required) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} is required and cannot be cleared.`,
        });
      } else {
        accepted.push({ field: update.field, value: '' });
      }
      continue;
    }

    if (fieldDef.type === 'number') {
      const num =
        typeof update.value === 'number'
          ? update.value
          : Number(String(update.value).trim());
      if (!Number.isFinite(num)) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be a valid number.`,
        });
        continue;
      }
      if (typeof fieldDef.min === 'number' && num < fieldDef.min) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be at least ${fieldDef.min}.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: num });
      continue;
    }

    if (fieldDef.type === 'boolean') {
      if (typeof update.value === 'boolean') {
        accepted.push({ field: update.field, value: update.value });
      } else if (update.value === 'true' || update.value === 'false') {
        accepted.push({
          field: update.field,
          value: update.value === 'true',
        });
      } else {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be true or false.`,
        });
      }
      continue;
    }

    if (fieldDef.type === 'enum') {
      const strVal = String(update.value).trim();
      const matchedOption = fieldDef.options?.find(
        (opt) => opt.toLowerCase() === strVal.toLowerCase()
      );
      if (!matchedOption) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be one of: ${(fieldDef.options ?? []).join(', ')}.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: matchedOption });
      continue;
    }

    if (fieldDef.type === 'date') {
      const strVal = String(update.value).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(strVal)) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be in YYYY-MM-DD format.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: strVal });
      continue;
    }

    const strVal = String(update.value).trim();
    if (fieldDef.maxLength && strVal.length > fieldDef.maxLength) {
      accepted.push({
        field: update.field,
        value: strVal.slice(0, fieldDef.maxLength),
      });
    } else {
      accepted.push({ field: update.field, value: strVal });
    }
  }

  return { accepted, rejected };
}

export function computeMissingRequiredFields(
  formDef: FormDefinition,
  values: Record<string, unknown>
): string[] {
  const missing: string[] = [];

  for (const field of formDef.fields) {
    let isRequired = field.required;
    if (!isRequired && field.requiredWhen) {
      const depVal = String(values[field.requiredWhen.field] ?? '');
      if (field.requiredWhen.inValues.includes(depVal)) {
        isRequired = true;
      }
    }
    if (!isRequired) continue;

    const val = values[field.id];
    if (field.type === 'number') {
      const num = typeof val === 'number' ? val : Number(String(val ?? '').trim());
      if (!Number.isFinite(num) || (typeof field.min === 'number' && num < field.min)) {
        missing.push(field.id);
      }
    } else if (field.type === 'boolean') {
      if (typeof val !== 'boolean') {
        missing.push(field.id);
      }
    } else if (val === undefined || val === null || String(val).trim() === '') {
      missing.push(field.id);
    }
  }

  return missing;
}
