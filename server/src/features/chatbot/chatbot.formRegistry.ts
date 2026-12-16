import { UserRole } from '../../models/user.model';

export type FormFieldType =
  | 'string'
  | 'number'
  | 'enum'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'time'
  | 'file';

export type FormControlType =
  | 'text'
  | 'number'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'segmented'
  | 'toggle'
  | 'checkbox'
  | 'date'
  | 'datetime'
  | 'time'
  | 'multi_item'
  | 'file';

export interface FormOptionMeta {
  label: string;
  aliases?: readonly string[];
}

export interface DynamicOptionMeta {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface FormMetaPayload {
  dynamicOptions?: Record<string, DynamicOptionMeta[]>;
  flags?: Record<string, boolean | number | string>;
}

export interface FormFieldDefinition {
  id: string;
  label: string;
  type: FormFieldType;
  controlType: FormControlType;
  required: boolean;
  autofillAllowed: boolean;
  requiresConfirmation?: boolean;
  options?: readonly string[];
  optionLabels?: Readonly<Record<string, FormOptionMeta>>;
  dynamicOptionsKey?: string;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  requiredWhen?: {
    field: string;
    inValues: readonly string[];
  };
  activeWhen?: {
    field: string;
    inValues: readonly string[];
  };
  description?: string;
  semantic?: 'description';
}

export interface FormDefinition {
  formId: string;
  title: string;
  route: string;
  allowedRoles: readonly UserRole[];
  supportsMultiItem?: boolean;
  fields: readonly FormFieldDefinition[];
}

export const FORM_REGISTRY: readonly FormDefinition[] = [
  {
    formId: 'donor_direct_offer',
    title: 'Donor Contribution & Direct Offer Form',
    route: '/donor?action=donate',
    allowedRoles: ['DONOR', 'COMMUNITY_REPRESENTATIVE'],
    fields: [
      {
        id: 'step',
        label: 'Giving mode',
        type: 'enum',
        controlType: 'segmented',
        required: false,
        autofillAllowed: true,
        options: ['choice', 'need', 'direct'],
        optionLabels: {
          choice: { label: 'Choose Giving Option', aliases: ['choice', 'options', 'back'] },
          need: { label: 'Fulfil an Existing Need', aliases: ['need', 'existing need', 'fulfil need'] },
          direct: { label: 'Direct Donation Offer', aliases: ['direct', 'direct offer', 'direct donation'] },
        },
      },
      {
        id: 'selectedNeedId',
        label: 'Verified institutional need',
        type: 'string',
        controlType: 'select',
        required: false,
        autofillAllowed: true,
        dynamicOptionsKey: 'openNeeds',
        requiredWhen: { field: 'step', inValues: ['need'] },
        activeWhen: { field: 'step', inValues: ['need'] },
        maxLength: 120,
      },
      {
        id: 'selectedNeedItemId',
        label: 'Requested item',
        type: 'string',
        controlType: 'select',
        required: false,
        autofillAllowed: true,
        dynamicOptionsKey: 'openNeedItems',
        activeWhen: { field: 'step', inValues: ['need'] },
        maxLength: 120,
      },
      {
        id: 'needQuantity',
        label: 'Need fulfilment quantity',
        type: 'number',
        controlType: 'number',
        required: false,
        autofillAllowed: true,
        requiredWhen: { field: 'step', inValues: ['need'] },
        activeWhen: { field: 'step', inValues: ['need'] },
        min: 1,
        max: 100000,
      },
      {
        id: 'selectedInstitutionId',
        label: 'Verified institution',
        type: 'string',
        controlType: 'select',
        required: false,
        autofillAllowed: true,
        dynamicOptionsKey: 'institutions',
        requiredWhen: { field: 'step', inValues: ['direct'] },
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
        maxLength: 120,
      },
      {
        id: 'directCategory',
        label: 'Donation category',
        type: 'enum',
        controlType: 'select',
        required: true,
        autofillAllowed: true,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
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
        optionLabels: {
          FOOD: { label: 'Food Items', aliases: ['food items', 'food'] },
          CLOTHING: { label: 'Clothing & Blankets', aliases: ['clothing', 'clothes', 'blankets', 'sweaters'] },
          EDUCATION: { label: 'Books & Educational Materials', aliases: ['books', 'education', 'notebooks'] },
          HYGIENE: { label: 'Hygiene Essentials', aliases: ['hygiene', 'soap', 'sanitary'] },
          GROCERIES: { label: 'Groceries & Grains', aliases: ['groceries', 'grains', 'rice', 'pulses'] },
          MEDICINE: { label: 'Medicines & First Aid', aliases: ['medicine', 'medicines', 'first aid'] },
          ESSENTIALS: { label: 'Daily Essentials', aliases: ['essentials', 'daily essentials'] },
          OTHER: { label: 'Other Useful Resources', aliases: ['other'] },
        },
      },
      {
        id: 'directItemName',
        label: 'Item name',
        type: 'string',
        controlType: 'text',
        required: true,
        autofillAllowed: true,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
        minLength: 2,
        maxLength: 120,
      },
      {
        id: 'directQuantity',
        label: 'Quantity',
        type: 'number',
        controlType: 'number',
        required: true,
        autofillAllowed: true,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
        min: 1,
        max: 100000,
      },
      {
        id: 'directUnit',
        label: 'Unit',
        type: 'enum',
        controlType: 'select',
        required: true,
        autofillAllowed: true,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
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
        optionLabels: {
          pieces: { label: 'pieces', aliases: ['piece', 'pcs'] },
          kg: { label: 'kg', aliases: ['kgs', 'kilogram', 'kilograms', 'kilo', 'కేజీలు', 'కేజీ', 'కిలో'] },
          litres: { label: 'litres', aliases: ['litre', 'liter', 'liters', 'l'] },
          packets: { label: 'packets', aliases: ['packet', 'pack', 'packs'] },
          meals: { label: 'meals', aliases: ['meal'] },
          sets: { label: 'sets', aliases: ['set'] },
          boxes: { label: 'boxes', aliases: ['box'] },
          kits: { label: 'kits', aliases: ['kit'] },
          units: { label: 'units', aliases: ['unit'] },
        },
      },
      {
        id: 'directDescription',
        label: 'Item description',
        semantic: 'description',
        type: 'string',
        controlType: 'textarea',
        required: true,
        autofillAllowed: true,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
        minLength: 10,
        maxLength: 1000,
      },
      {
        id: 'directMethod',
        label: 'Delivery method',
        type: 'enum',
        controlType: 'segmented',
        required: true,
        autofillAllowed: true,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
        options: ['DELIVER_BY_DONOR', 'PICKUP_BY_INSTITUTION'],
        optionLabels: {
          DELIVER_BY_DONOR: { label: 'I Will Deliver', aliases: ['i will deliver', 'donor delivery', 'deliver myself'] },
          PICKUP_BY_INSTITUTION: { label: 'Institution Pickup', aliases: ['institution pickup', 'pickup by institution', 'pickup'] },
        },
      },
      {
        id: 'contributionType',
        label: 'Contribute as',
        type: 'enum',
        controlType: 'segmented',
        required: false,
        autofillAllowed: true,
        options: ['INDIVIDUAL', 'COMMUNITY'],
        optionLabels: {
          INDIVIDUAL: { label: 'Individual', aliases: ['individual', 'myself', 'personal', 'personally', 'ఇండివిజువల్', 'వ్యక్తిగత', 'వ్యక్తిగతంగా', 'व्यक्तिगत'] },
          COMMUNITY: { label: 'Community', aliases: ['community', 'apartment community', 'group', 'community group', 'కమ్యూనిటీ', 'समुदाय', 'कम्युनिटी'] },
        },
      },
      {
        id: 'selectedCommunityId',
        label: 'Active community',
        type: 'string',
        controlType: 'select',
        required: false,
        autofillAllowed: true,
        dynamicOptionsKey: 'communities',
        requiredWhen: {
          field: 'contributionType',
          inValues: ['COMMUNITY'],
        },
        maxLength: 120,
      },
      {
        id: 'directPhotoFile',
        label: 'Optional item photo',
        type: 'file',
        controlType: 'file',
        required: false,
        autofillAllowed: false,
        activeWhen: { field: 'step', inValues: ['choice', 'direct'] },
        description: 'User-controlled JPG/PNG photo picker (max 5 MB). Must be chosen directly by the user.',
      },
      {
        id: 'note',
        label: 'Delivery note',
        type: 'string',
        controlType: 'text',
        required: false,
        autofillAllowed: true,
        maxLength: 300,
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
        controlType: 'select',
        required: true,
        autofillAllowed: true,
        options: ['COOKED_MEALS', 'PACKED_FOOD', 'RAW_INGREDIENTS'],
        optionLabels: {
          COOKED_MEALS: { label: 'Cooked Meals', aliases: ['cooked meals', 'cooked', 'meals'] },
          PACKED_FOOD: { label: 'Packed Food & Snacks', aliases: ['packed food', 'packed', 'snacks'] },
          RAW_INGREDIENTS: { label: 'Raw Ingredients & Rations', aliases: ['raw ingredients', 'raw', 'ingredients', 'rations'] },
        },
      },
      {
        id: 'itemName',
        label: 'Food item name',
        type: 'string',
        controlType: 'text',
        required: true,
        autofillAllowed: true,
        minLength: 2,
        maxLength: 140,
      },
      {
        id: 'quantity',
        label: 'Quantity',
        type: 'number',
        controlType: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
        max: 100000,
      },
      {
        id: 'unit',
        label: 'Unit',
        type: 'enum',
        controlType: 'select',
        required: true,
        autofillAllowed: true,
        options: ['Meals', 'Kg', 'Packs'],
        optionLabels: {
          Meals: { label: 'Meals', aliases: ['meal', 'meals'] },
          Kg: { label: 'Kg', aliases: ['kg', 'kgs', 'kilogram', 'kilograms', 'kilo', 'కేజీలు', 'కిలో'] },
          Packs: { label: 'Packs', aliases: ['pack', 'packs', 'packet', 'packets'] },
        },
      },
      {
        id: 'storageType',
        label: 'Storage condition',
        type: 'enum',
        controlType: 'select',
        required: true,
        autofillAllowed: true,
        options: [
          'HOT_HELD',
          'REFRIGERATED',
          'FROZEN',
          'AMBIENT_SEALED',
          'ROOM_TEMPERATURE',
        ],
        optionLabels: {
          HOT_HELD: { label: 'Hot Held', aliases: ['hot held', 'hot'] },
          REFRIGERATED: { label: 'Refrigerated Chiller', aliases: ['refrigerated', 'chilled', 'fridge'] },
          FROZEN: { label: 'Frozen Storage', aliases: ['frozen'] },
          AMBIENT_SEALED: { label: 'Ambient Sealed Packaging', aliases: ['ambient sealed', 'ambient'] },
          ROOM_TEMPERATURE: { label: 'Room Temperature', aliases: ['room temperature'] },
        },
      },
      {
        id: 'storageTemperature',
        label: 'Storage temperature (°C)',
        type: 'number',
        controlType: 'number',
        required: false,
        autofillAllowed: true,
        requiredWhen: {
          field: 'storageType',
          inValues: ['HOT_HELD', 'REFRIGERATED', 'FROZEN'],
        },
        min: -60,
        max: 150,
      },
      {
        id: 'preparedAt',
        label: 'Prepared at',
        type: 'datetime',
        controlType: 'datetime',
        required: false,
        autofillAllowed: true,
      },
      {
        id: 'availableUntil',
        label: 'Available until',
        type: 'datetime',
        controlType: 'datetime',
        required: false,
        autofillAllowed: true,
      },
      {
        id: 'pickupAddress',
        label: 'Pickup address',
        type: 'string',
        controlType: 'text',
        required: true,
        autofillAllowed: true,
        minLength: 5,
        maxLength: 300,
      },
      {
        id: 'pickupWindowLabel',
        label: 'Pickup window',
        type: 'string',
        controlType: 'text',
        required: false,
        autofillAllowed: true,
        maxLength: 160,
      },
      {
        id: 'targetNeedId',
        label: 'Target institutional need',
        type: 'string',
        controlType: 'select',
        required: false,
        autofillAllowed: true,
        dynamicOptionsKey: 'targetNeeds',
        maxLength: 120,
      },
      {
        id: 'preferredDeliveryMethod',
        label: 'Delivery method',
        type: 'enum',
        controlType: 'segmented',
        required: true,
        autofillAllowed: true,
        options: ['INSTITUTION_PICKUP', 'RESTAURANT_DELIVER'],
        optionLabels: {
          INSTITUTION_PICKUP: { label: 'Institution Pickup', aliases: ['institution pickup', 'they collect', 'pickup'] },
          RESTAURANT_DELIVER: { label: 'Restaurant Drop-Off', aliases: ['restaurant drop-off', 'restaurant deliver', 'i will deliver', 'deliver'] },
        },
      },
      {
        id: 'description',
        label: 'Description',
        semantic: 'description',
        type: 'string',
        controlType: 'textarea',
        required: true,
        autofillAllowed: true,
        minLength: 10,
        maxLength: 600,
      },
      {
        id: 'photoFile',
        label: 'Optional food photo',
        type: 'file',
        controlType: 'file',
        required: false,
        autofillAllowed: false,
        description: 'User-controlled JPG/PNG photo picker (max 5 MB). Must be chosen directly by the user.',
      },
      {
        id: 'sealedPackaging',
        label: 'Sealed packaging confirmed',
        type: 'boolean',
        controlType: 'checkbox',
        required: true,
        autofillAllowed: true,
      },
      {
        id: 'markedUnsafe',
        label: 'Flag batch as unsafe',
        type: 'boolean',
        controlType: 'checkbox',
        required: false,
        requiresConfirmation: true,
        autofillAllowed: true,
      },
    ],
  },
  {
    formId: 'institution_create_need',
    title: 'Institution Create Need Form',
    route: '/institution/requests/new',
    allowedRoles: ['INSTITUTION_REPRESENTATIVE'],
    supportsMultiItem: true,
    fields: [
      {
        id: 'title',
        label: 'Request title',
        type: 'string',
        controlType: 'text',
        required: true,
        autofillAllowed: true,
        minLength: 3,
        maxLength: 140,
      },
      {
        id: 'itemName',
        label: 'Item name',
        type: 'string',
        controlType: 'text',
        required: true,
        autofillAllowed: true,
        minLength: 2,
        maxLength: 120,
      },
      {
        id: 'category',
        label: 'Category',
        type: 'enum',
        controlType: 'select',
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
        optionLabels: {
          FOOD: { label: 'Food', aliases: ['food'] },
          CLOTHING: { label: 'Clothing', aliases: ['clothing', 'clothes'] },
          GROCERIES: { label: 'Groceries', aliases: ['groceries', 'rice', 'grains'] },
          MEDICINE: { label: 'Medicine', aliases: ['medicine', 'medicines'] },
          EDUCATION: { label: 'Education', aliases: ['education', 'books'] },
          HYGIENE: { label: 'Hygiene', aliases: ['hygiene'] },
          ESSENTIALS: { label: 'Essentials', aliases: ['essentials'] },
          CELEBRATE_WITH_PURPOSE: { label: 'Celebrate with Purpose', aliases: ['celebrate with purpose', 'occasion', 'celebrate'] },
        },
      },
      {
        id: 'quantityRequired',
        label: 'Quantity required',
        type: 'number',
        controlType: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
        max: 100000,
      },
      {
        id: 'unit',
        label: 'Unit',
        type: 'enum',
        controlType: 'select',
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
        optionLabels: {
          kg: { label: 'kg', aliases: ['kgs', 'kilogram', 'kilograms', 'kilo', 'కేజీలు', 'కిలో'] },
          litres: { label: 'litres', aliases: ['litre', 'liter', 'liters', 'l'] },
          packets: { label: 'packets', aliases: ['packet', 'packs'] },
          meals: { label: 'meals', aliases: ['meal'] },
          sets: { label: 'sets', aliases: ['set'] },
          pieces: { label: 'pieces', aliases: ['piece'] },
          boxes: { label: 'boxes', aliases: ['box'] },
          kits: { label: 'kits', aliases: ['kit'] },
          units: { label: 'units', aliases: ['unit'] },
        },
      },
      {
        id: 'itemDescription',
        label: 'Item note',
        type: 'string',
        controlType: 'text',
        required: false,
        autofillAllowed: true,
        maxLength: 300,
      },
      {
        id: 'description',
        label: 'Request description',
        semantic: 'description',
        type: 'string',
        controlType: 'textarea',
        required: true,
        autofillAllowed: true,
        minLength: 10,
        maxLength: 1500,
      },
      {
        id: 'requiredByDate',
        label: 'Required by date (YYYY-MM-DD)',
        type: 'date',
        controlType: 'date',
        required: true,
        autofillAllowed: true,
      },
      {
        id: 'requiredByTime',
        label: 'Deadline time (HH:MM)',
        type: 'time',
        controlType: 'time',
        required: false,
        autofillAllowed: true,
      },
      {
        id: 'urgency',
        label: 'Urgency',
        type: 'enum',
        controlType: 'segmented',
        required: true,
        autofillAllowed: true,
        options: ['LOW', 'MEDIUM', 'HIGH'],
        optionLabels: {
          LOW: { label: 'Low', aliases: ['low', 'normal later'] },
          MEDIUM: { label: 'Medium', aliases: ['medium', 'normal'] },
          HIGH: { label: 'High', aliases: ['high', 'urgent', 'critical'] },
        },
      },
      {
        id: 'requestAudience',
        label: 'Target restaurant audience',
        type: 'enum',
        controlType: 'segmented',
        required: false,
        autofillAllowed: true,
        options: ['ANY_ELIGIBLE_RESTAURANT', 'SPECIFIC_RESTAURANT'],
        optionLabels: {
          ANY_ELIGIBLE_RESTAURANT: { label: 'Any Eligible Restaurant', aliases: ['any restaurant', 'any eligible restaurant', 'all restaurants'] },
          SPECIFIC_RESTAURANT: { label: 'Specific Restaurant', aliases: ['specific restaurant', 'select a specific restaurant', 'one restaurant'] },
        },
      },
      {
        id: 'targetRestaurantId',
        label: 'Approved partner restaurant',
        type: 'string',
        controlType: 'select',
        required: false,
        autofillAllowed: true,
        dynamicOptionsKey: 'eligibleRestaurants',
        requiredWhen: {
          field: 'requestAudience',
          inValues: ['SPECIFIC_RESTAURANT'],
        },
        maxLength: 120,
      },
      {
        id: 'additionalDetails',
        label: 'Additional details',
        type: 'string',
        controlType: 'textarea',
        required: false,
        autofillAllowed: true,
        maxLength: 1000,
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

export function getDescriptionField(form: FormDefinition): FormFieldDefinition | null {
  return form.fields.find((field) => field.semantic === 'description') ?? null;
}

export function isFieldActive(
  fieldDef: FormFieldDefinition,
  values: Record<string, unknown>
): boolean {
  if (!fieldDef.activeWhen) return true;
  const current = String(values[fieldDef.activeWhen.field] ?? '').trim();
  if (!current) {
    // Default unmounted or choice mode treats direct offer fields as active for progressive filling
    return fieldDef.activeWhen.inValues.includes('choice');
  }
  return fieldDef.activeWhen.inValues.includes(current);
}

export function resolveFieldOptionValue(
  fieldDef: FormFieldDefinition,
  rawValue: unknown,
  formMeta?: FormMetaPayload
): { resolved?: string; disabledReason?: string } {
  const strVal = String(rawValue ?? '').trim();
  if (!strVal) return {};

  if (fieldDef.dynamicOptionsKey && formMeta?.dynamicOptions?.[fieldDef.dynamicOptionsKey]) {
    const dynList = formMeta.dynamicOptions[fieldDef.dynamicOptionsKey];
    const lower = strVal.toLowerCase();
    const match =
      dynList.find((item) => item.value.toLowerCase() === lower) ??
      dynList.find((item) => item.label.toLowerCase() === lower) ??
      dynList.find((item) => item.label.toLowerCase().includes(lower));
    if (match) {
      if (match.disabled) {
        return {
          disabledReason: `${fieldDef.label} option "${match.label}" is currently unavailable.`,
        };
      }
      return { resolved: match.value };
    }
    return {};
  }

  if (fieldDef.options) {
    const lower = strVal.toLowerCase();
    const direct = fieldDef.options.find((opt) => opt.toLowerCase() === lower);
    if (direct) return { resolved: direct };

    const normalized = lower.replace(/[_-]+/g, ' ').trim();
    const byNorm = fieldDef.options.find(
      (opt) => opt.toLowerCase().replace(/[_-]+/g, ' ').trim() === normalized
    );
    if (byNorm) return { resolved: byNorm };

    if (fieldDef.optionLabels) {
      for (const opt of fieldDef.options) {
        const meta = fieldDef.optionLabels[opt];
        if (!meta) continue;
        if (meta.label.toLowerCase() === lower || meta.label.toLowerCase() === normalized) {
          return { resolved: opt };
        }
        if (meta.aliases?.some((alias) => alias.toLowerCase() === lower || alias.toLowerCase() === normalized)) {
          return { resolved: opt };
        }
      }
    }
  }

  return {};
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
  formMeta?: FormMetaPayload;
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
        reason: fieldDef.type === 'file'
          ? `${fieldDef.label} must be selected directly using the file picker button for safety.`
          : 'Field cannot be autofilled by assistant.',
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

    // Specific live constraint: Community attribution requires at least one active community
    if (
      params.formDef.formId === 'donor_direct_offer' &&
      fieldDef.id === 'contributionType' &&
      String(update.value ?? '').toUpperCase() === 'COMMUNITY' &&
      params.formMeta?.flags?.hasActiveCommunities === false
    ) {
      rejected.push({
        field: fieldDef.id,
        reason:
          'Community contribution is visible in the form, but currently disabled because your account has no active community membership yet.',
      });
      continue;
    }

    // Specific live constraint: Targeted restaurant audience requires food-only items
    if (
      params.formDef.formId === 'institution_create_need' &&
      (fieldDef.id === 'requestAudience' || fieldDef.id === 'targetRestaurantId') &&
      params.formMeta?.flags?.allItemsFood === false
    ) {
      rejected.push({
        field: fieldDef.id,
        reason:
          'Partner restaurant targeting is only available when all requested items are Food or Groceries.',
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
      if (typeof fieldDef.max === 'number' && num > fieldDef.max) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} cannot exceed ${fieldDef.max}.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: num });
      continue;
    }

    if (fieldDef.type === 'boolean') {
      if (typeof update.value === 'boolean') {
        accepted.push({ field: update.field, value: update.value });
      } else if (
        typeof update.value === 'string' &&
        /^(true|false|yes|no)$/i.test(update.value.trim())
      ) {
        accepted.push({
          field: update.field,
          value: /^(true|yes)$/i.test(update.value.trim()),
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
      const { resolved, disabledReason } = resolveFieldOptionValue(
        fieldDef,
        update.value,
        params.formMeta
      );
      if (disabledReason) {
        rejected.push({ field: update.field, reason: disabledReason });
        continue;
      }
      if (!resolved) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be one of: ${(fieldDef.options ?? []).join(', ')}.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: resolved });
      continue;
    }

    if (fieldDef.type === 'date') {
      const strVal = String(update.value).trim();
      const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(strVal)
        ? new Date(`${strVal}T00:00:00.000Z`)
        : null;
      if (
        !dateValue ||
        Number.isNaN(dateValue.getTime()) ||
        dateValue.toISOString().slice(0, 10) !== strVal
      ) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be in YYYY-MM-DD format.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: strVal });
      continue;
    }

    if (fieldDef.type === 'datetime') {
      const strVal = String(update.value).trim();
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(strVal) || Number.isNaN(new Date(strVal).getTime())) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be in YYYY-MM-DDTHH:MM format.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: strVal.slice(0, 16) });
      continue;
    }

    if (fieldDef.type === 'time') {
      const strVal = String(update.value).trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(strVal)) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} must be in HH:MM (24-hour) format.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: strVal });
      continue;
    }

    // String field, optionally matching dynamic select options
    if (
      fieldDef.dynamicOptionsKey &&
      params.formMeta?.dynamicOptions?.[fieldDef.dynamicOptionsKey]
    ) {
      const dynList = params.formMeta.dynamicOptions[fieldDef.dynamicOptionsKey];
      const strVal = String(update.value).trim();
      if (strVal === '' && !fieldDef.required) {
        accepted.push({ field: update.field, value: '' });
        continue;
      }
      const { resolved, disabledReason } = resolveFieldOptionValue(
        fieldDef,
        strVal,
        params.formMeta
      );
      if (disabledReason) {
        rejected.push({ field: update.field, reason: disabledReason });
        continue;
      }
      if (!resolved) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} could not match any available option (${dynList.slice(0, 5).map((o) => o.label).join(', ')}).`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: resolved });
      continue;
    }

    const strVal = String(update.value).trim();
    if (fieldDef.minLength && strVal.length < fieldDef.minLength) {
      rejected.push({
        field: update.field,
        reason: `${fieldDef.label} must be at least ${fieldDef.minLength} characters.`,
      });
      continue;
    }
    if (fieldDef.maxLength && strVal.length > fieldDef.maxLength) {
      rejected.push({
        field: update.field,
        reason: `${fieldDef.label} cannot exceed ${fieldDef.maxLength} characters.`,
      });
      continue;
    }
    accepted.push({ field: update.field, value: strVal });
  }

  return { accepted, rejected };
}

export function computeMissingRequiredFields(
  formDef: FormDefinition,
  values: Record<string, unknown>,
  formMeta?: FormMetaPayload
): string[] {
  const missing: string[] = [];

  for (const field of formDef.fields) {
    if (!isFieldActive(field, values)) continue;

    let isRequired = field.required;
    if (!isRequired && field.requiredWhen) {
      const depVal = String(values[field.requiredWhen.field] ?? '');
      if (field.requiredWhen.inValues.includes(depVal)) {
        // Selected institution only enforced when step === 'direct' and dynamic options are present (or value is explicitly missing when step==='direct')
        isRequired = true;
      }
    }
    if (
      isRequired &&
      field.id === 'selectedInstitutionId' &&
      !formMeta?.dynamicOptions?.institutions &&
      !values.step
    ) {
      isRequired = false;
    }
    if (!isRequired) continue;

    const val = values[field.id];
    if (field.type === 'number') {
      if (val === undefined || val === null || String(val).trim() === '') {
        missing.push(field.id);
        continue;
      }
      const num =
        typeof val === 'number' ? val : Number(String(val ?? '').trim());
      if (
        !Number.isFinite(num) ||
        (typeof field.min === 'number' && num < field.min)
      ) {
        missing.push(field.id);
      }
    } else if (field.type === 'boolean') {
      if (typeof val !== 'boolean') {
        missing.push(field.id);
      }
    } else if (
      val === undefined ||
      val === null ||
      String(val).trim() === '' ||
      (field.type === 'string' &&
        field.minLength !== undefined &&
        String(val).trim().length < field.minLength)
    ) {
      missing.push(field.id);
    }
  }

  return missing;
}

export function formatFieldDisplayValue(
  fieldDef: FormFieldDefinition,
  value: unknown,
  formMeta?: FormMetaPayload
): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const str = String(value);
  if (
    fieldDef.dynamicOptionsKey &&
    formMeta?.dynamicOptions?.[fieldDef.dynamicOptionsKey]
  ) {
    const match = formMeta.dynamicOptions[fieldDef.dynamicOptionsKey].find(
      (opt) => opt.value === str
    );
    if (match) return match.label;
  }
  if (fieldDef.optionLabels?.[str]) {
    return fieldDef.optionLabels[str].label;
  }
  return str;
}
