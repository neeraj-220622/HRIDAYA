import { UserRole } from '../../models/user.model';
import {
  DEFAULT_CHATBOT_TIMEZONE,
  formatDateOnlyParts,
  formatIsoLocalParts,
  getZonedParts,
  parseIsoLocalInTimeZone,
  resolveSafeTimeZone,
} from './dateTimeParser';

export type FormFieldType =
  | 'string'
  | 'number'
  | 'enum'
  | 'boolean'
  | 'date'
  | 'datetime';

export type SupportedLang = 'en' | 'hi' | 'te';

export interface FormFieldDefinition {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  autofillAllowed: boolean;
  options?: readonly string[];
  min?: number;
  max?: number;
  integerOnly?: boolean;
  maxDecimals?: number;
  minLength?: number;
  maxLength?: number;
  minDateToday?: boolean;
  futureDatetime?: boolean;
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

function getTodayDateStringInZone(now = new Date(), timeZone?: string): string {
  const parts = getZonedParts(now, resolveSafeTimeZone(timeZone));
  return formatDateOnlyParts(parts.year, parts.month, parts.day);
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
        minLength: 2,
        maxLength: 120,
      },
      {
        id: 'directQuantity',
        label: 'Quantity',
        type: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
        max: 100000,
        integerOnly: true,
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
        id: 'directDescription',
        label: 'Pickup address & availability details (min 10 chars)',
        type: 'string',
        required: true,
        autofillAllowed: true,
        minLength: 10,
        maxLength: 1000,
      },
      {
        id: 'directMethod',
        label: 'Delivery method',
        type: 'enum',
        required: false,
        autofillAllowed: true,
        options: ['DELIVER_BY_DONOR', 'PICKUP_BY_INSTITUTION'],
      },
      {
        id: 'note',
        label: 'Additional note',
        type: 'string',
        required: false,
        autofillAllowed: true,
        maxLength: 300,
      },
    ],
  },
  {
    formId: 'donor_celebrate_occasion',
    title: 'Celebrate with Purpose Plan',
    route: '/donor?action=occasion',
    allowedRoles: ['DONOR'],
    fields: [
      {
        id: 'occasionCategory',
        label: 'Occasion type',
        type: 'enum',
        required: true,
        autofillAllowed: true,
        options: [
          'BIRTHDAY',
          'ANNIVERSARY',
          'FESTIVAL',
          'SPECIAL_EVENT',
          'REMEMBRANCE',
          'OTHER',
        ],
      },
      {
        id: 'title',
        label: 'Celebration title',
        type: 'string',
        required: true,
        autofillAllowed: true,
        minLength: 3,
        maxLength: 140,
      },
      {
        id: 'occasionDate',
        label: 'Celebration date (YYYY-MM-DD)',
        type: 'date',
        required: true,
        autofillAllowed: true,
        minDateToday: true,
      },
      {
        id: 'description',
        label: 'Celebration plan description (min 10 chars)',
        type: 'string',
        required: true,
        autofillAllowed: true,
        minLength: 10,
        maxLength: 1000,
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
        minLength: 2,
        maxLength: 140,
      },
      {
        id: 'quantity',
        label: 'Quantity',
        type: 'number',
        required: true,
        autofillAllowed: true,
        min: 1,
        max: 100000,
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
        label: 'Food description (min 10 chars)',
        type: 'string',
        required: true,
        autofillAllowed: true,
        minLength: 10,
        maxLength: 600,
      },
      {
        id: 'preparedAt',
        label: 'Prepared at (YYYY-MM-DDTHH:mm)',
        type: 'datetime',
        required: false,
        autofillAllowed: true,
      },
      {
        id: 'availableUntil',
        label: 'Available until / expiry (YYYY-MM-DDTHH:mm)',
        type: 'datetime',
        required: true,
        autofillAllowed: true,
        futureDatetime: true,
      },
      {
        id: 'storageType',
        label: 'Storage condition',
        type: 'enum',
        required: false,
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
        min: -60,
        max: 150,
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
        minLength: 5,
        maxLength: 300,
      },
      {
        id: 'pickupWindowLabel',
        label: 'Pickup window',
        type: 'string',
        required: false,
        autofillAllowed: true,
        maxLength: 160,
      },
      {
        id: 'preferredDeliveryMethod',
        label: 'Delivery method',
        type: 'enum',
        required: false,
        autofillAllowed: true,
        options: ['INSTITUTION_PICKUP', 'RESTAURANT_DELIVER'],
      },
      {
        id: 'sealedPackaging',
        label: 'Sealed packaging confirmed',
        type: 'boolean',
        required: false,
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
        minLength: 3,
        maxLength: 140,
      },
      {
        id: 'description',
        label: 'Request description (min 10 chars)',
        type: 'string',
        required: true,
        autofillAllowed: true,
        minLength: 10,
        maxLength: 1500,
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
        minDateToday: true,
      },
      {
        id: 'itemName',
        label: 'Item name',
        type: 'string',
        required: true,
        autofillAllowed: true,
        minLength: 2,
        maxLength: 120,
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
        max: 100000,
        maxDecimals: 2,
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

export function resolveSupportedFormForContext(
  role: UserRole,
  currentRoute?: string | null,
  activeFormId?: string | null
): FormDefinition | null {
  if (activeFormId) {
    const byId = getFormDefinitionForRole(activeFormId, role);
    if (byId) return byId;
  }
  if (!currentRoute) return null;
  const routeNormalized = currentRoute.trim();
  const exact = FORM_REGISTRY.find(
    (f) => f.allowedRoles.includes(role) && f.route === routeNormalized
  );
  if (exact) return exact;
  const basePath = routeNormalized.split('?')[0];
  return (
    FORM_REGISTRY.find(
      (f) => f.allowedRoles.includes(role) && f.route.split('?')[0] === basePath && f.route === basePath
    ) ?? null
  );
}

export interface ValidatedFieldUpdate {
  field: string;
  value: string | number | boolean | null;
}

const LOCALIZED_FIELD_DISPLAY: Record<string, Record<SupportedLang, string>> = {
  itemName: { en: 'Food item name', hi: 'खाद्य सामग्री का नाम', te: 'ఆహార పదార్థం పేరు' },
  directItemName: { en: 'Item name', hi: 'सामग्री का नाम', te: 'వస్తువు పేరు' },
  quantity: { en: 'Quantity', hi: 'मात्रा', te: 'పరిమాణం' },
  directQuantity: { en: 'Quantity', hi: 'मात्रा', te: 'పరిమాణం' },
  quantityRequired: { en: 'Quantity required', hi: 'आवश्यक मात्रा', te: 'కావలసిన పరిమాణం' },
  unit: { en: 'Unit', hi: 'इकाई', te: 'యూనిట్' },
  directUnit: { en: 'Unit', hi: 'इकाई', te: 'యూనిట్' },
  foodCategory: { en: 'Food category', hi: 'भोजन श्रेणी', te: 'ఆహార వర్గం' },
  directCategory: { en: 'Donation category', hi: 'दान श्रेणी', te: 'దాన వర్గం' },
  preparedAt: { en: 'Preparation time', hi: 'तैयारी का समय', te: 'తయారు చేసిన సమయం' },
  availableUntil: {
    en: 'Available until / expiry',
    hi: 'उपलब्धता समाप्ति समय',
    te: 'అందుబాటులో ఉండే గడువు సమయం',
  },
  pickupAddress: { en: 'Pickup address', hi: 'पिकअप पता', te: 'పికప్ చిరునామా' },
  description: { en: 'Food description', hi: 'भोजन विवरण', te: 'ఆహార వివరణ' },
  directDescription: {
    en: 'Pickup address & availability details',
    hi: 'पिकअप पता और उपलब्धता विवरण',
    te: 'పికప్ చిరునామా మరియు వివరాల సమాచారం',
  },
  requiredByDate: { en: 'Required-by date', hi: 'आवश्यक तिथि', te: 'కావలసిన తేదీ' },
  occasionDate: { en: 'Occasion date', hi: 'अवसर तिथि', te: 'వేడుక తేదీ' },
};

function getLocalizedFieldLabel(
  fieldDef: FormFieldDefinition,
  language: SupportedLang
): string {
  return LOCALIZED_FIELD_DISPLAY[fieldDef.id]?.[language] ?? fieldDef.label;
}

export function validateProposedFieldUpdates(params: {
  formDef: FormDefinition;
  updates: ReadonlyArray<{ field: string; value: string | number | boolean | null }>;
  manuallyEditedFields?: readonly string[];
  allowOverwriteManual?: boolean;
  now?: Date;
  timeZone?: string;
  language?: SupportedLang;
}): {
  accepted: ValidatedFieldUpdate[];
  rejected: Array<{ field: string; reason: string }>;
} {
  const accepted: ValidatedFieldUpdate[] = [];
  const rejected: Array<{ field: string; reason: string }> = [];
  const manualSet = new Set(params.manuallyEditedFields ?? []);
  const now = params.now ?? new Date();
  const tz = resolveSafeTimeZone(params.timeZone ?? DEFAULT_CHATBOT_TIMEZONE);
  const lang: SupportedLang = params.language ?? 'en';

  for (const update of params.updates) {
    const fieldDef = params.formDef.fields.find((f) => f.id === update.field);
    if (!fieldDef) {
      rejected.push({
        field: update.field,
        reason:
          lang === 'te'
            ? 'తెలియని ఫారమ్ ఫీల్డ్.'
            : lang === 'hi'
              ? 'अज्ञात फ़ॉर्म फ़ील्ड।'
              : 'Unknown form field.',
      });
      continue;
    }
    const label = getLocalizedFieldLabel(fieldDef, lang);
    if (!fieldDef.autofillAllowed) {
      rejected.push({
        field: update.field,
        reason:
          lang === 'te'
            ? 'ఈ ఫీల్డ్‌ను అసిస్టెంట్ ద్వారా స్వయంచాలకంగా నింపలేము.'
            : lang === 'hi'
              ? 'इस फ़ील्ड को सहायक द्वारा स्वतः नहीं भरा जा सकता।'
              : 'Field cannot be autofilled by assistant.',
      });
      continue;
    }
    if (manualSet.has(update.field) && !params.allowOverwriteManual) {
      rejected.push({
        field: update.field,
        reason:
          lang === 'te'
            ? 'మీరు స్వయంగా సవరించిన విలువను అలాగే ఉంచుతున్నాము.'
            : lang === 'hi'
              ? 'उपयोगकर्ता द्वारा बदले गए मान को सुरक्षित रखा जा रहा है।'
              : 'Preserving user manual edit unless explicitly changed.',
      });
      continue;
    }

    if (update.value === null || update.value === '') {
      if (fieldDef.required) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} తప్పనిసరి, ఖాళీగా ఉంచలేరు.`
              : lang === 'hi'
                ? `${label} आवश्यक है और इसे खाली नहीं छोड़ा जा सकता।`
                : `${label} is required and cannot be cleared.`,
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
          reason:
            lang === 'te'
              ? `${label} సరైన సంఖ్య అయి ఉండాలి.`
              : lang === 'hi'
                ? `${label} एक मान्य संख्या होनी चाहिए।`
                : `${label} must be a valid number.`,
        });
        continue;
      }
      if (typeof fieldDef.min === 'number' && num < fieldDef.min) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} కనీసం ${fieldDef.min} ఉండాలి.`
              : lang === 'hi'
                ? `${label} कम से कम ${fieldDef.min} होना चाहिए।`
                : `${label} must be at least ${fieldDef.min}.`,
        });
        continue;
      }
      if (typeof fieldDef.max === 'number' && num > fieldDef.max) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} ${fieldDef.max} కంటే ఎక్కువ ఉండకూడదు.`
              : lang === 'hi'
                ? `${label} ${fieldDef.max} से अधिक नहीं हो सकता।`
                : `${label} cannot exceed ${fieldDef.max}.`,
        });
        continue;
      }
      if (fieldDef.integerOnly && !Number.isInteger(num)) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} పూర్ణ సంఖ్య అయి ఉండాలి.`
              : lang === 'hi'
                ? `${label} एक पूर्ण संख्या होनी चाहिए।`
                : `${label} must be a whole number.`,
        });
        continue;
      }
      if (
        typeof fieldDef.maxDecimals === 'number' &&
        Math.abs(
          num * 10 ** fieldDef.maxDecimals -
            Math.round(num * 10 ** fieldDef.maxDecimals)
        ) >= 1e-6
      ) {
        rejected.push({
          field: update.field,
          reason: `${fieldDef.label} supports up to ${fieldDef.maxDecimals} decimal places.`,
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
        String(update.value).trim().toLowerCase() === 'true' ||
        String(update.value).trim().toLowerCase() === 'false'
      ) {
        accepted.push({
          field: update.field,
          value: String(update.value).trim().toLowerCase() === 'true',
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
          reason:
            lang === 'te'
              ? `${label} ఈ విలువలలో ఒకటై ఉండాలి: ${(fieldDef.options ?? []).join(', ')}.`
              : lang === 'hi'
                ? `${label} इनमें से एक होना चाहिए: ${(fieldDef.options ?? []).join(', ')}।`
                : `${label} must be one of: ${(fieldDef.options ?? []).join(', ')}.`,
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
          reason:
            lang === 'te'
              ? `${label} YYYY-MM-DD ఫార్మాట్‌లో ఉండాలి.`
              : lang === 'hi'
                ? `${label} YYYY-MM-DD प्रारूप में होना चाहिए।`
                : `${label} must be in YYYY-MM-DD format.`,
        });
        continue;
      }
      const parsed = new Date(`${strVal}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} చెల్లుబాటు అయ్యే తేదీ కాదు.`
              : lang === 'hi'
                ? `${label} एक मान्य कैलेंडर तारीख नहीं है।`
                : `${label} is not a valid calendar date.`,
        });
        continue;
      }
      if (fieldDef.minDateToday && strVal < getTodayDateStringInZone(now, tz)) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} గతంలోని తేదీగా ఉండకూడదు.`
              : lang === 'hi'
                ? `${label} बीती हुई तारीख नहीं हो सकती।`
                : `${label} cannot be in the past.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: strVal });
      continue;
    }

    if (fieldDef.type === 'datetime') {
      const strVal = String(update.value).trim();
      const normalized = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(strVal)
        ? strVal.replace(' ', 'T').slice(0, 16)
        : strVal;
      const parsed = parseIsoLocalInTimeZone(normalized, tz);
      if (!parsed) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} చెల్లుబాటు అయ్యే తేదీ మరియు సమయం అయి ఉండాలి.`
              : lang === 'hi'
                ? `${label} एक मान्य तारीख और समय होना चाहिए।`
                : `${label} must be a valid date and time.`,
        });
        continue;
      }
      if (fieldDef.futureDatetime && parsed.epochMs <= now.getTime()) {
        rejected.push({
          field: update.field,
          reason:
            lang === 'te'
              ? `${label} భవిష్యత్తులోని తేదీ మరియు సమయం అయి ఉండాలి.`
              : lang === 'hi'
                ? `${label} भविष्य की तारीख और समय होना चाहिए।`
                : `${label} must be in the future.`,
        });
        continue;
      }
      accepted.push({ field: update.field, value: formatIsoLocalParts(parsed.parts) });
      continue;
    }

    const strVal = String(update.value).trim();
    if (typeof fieldDef.minLength === 'number' && strVal.length < fieldDef.minLength) {
      rejected.push({
        field: update.field,
        reason:
          lang === 'te'
            ? `${label} కనీసం ${fieldDef.minLength} అక్షరాలు ఉండాలి.`
            : lang === 'hi'
              ? `${label} कम से कम ${fieldDef.minLength} अक्षरों का होना चाहिए।`
              : `${label} must be at least ${fieldDef.minLength} characters.`,
      });
      continue;
    }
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

export function isFieldValidAndPresent(
  field: FormFieldDefinition,
  values: Record<string, unknown>,
  now = new Date(),
  timeZone?: string
): boolean {
  const tz = resolveSafeTimeZone(timeZone ?? DEFAULT_CHATBOT_TIMEZONE);
  const val = values[field.id];
  if (field.type === 'number') {
    const num = typeof val === 'number' ? val : Number(String(val ?? '').trim());
    if (!Number.isFinite(num)) return false;
    if (typeof field.min === 'number' && num < field.min) return false;
    if (typeof field.max === 'number' && num > field.max) return false;
    if (field.integerOnly && !Number.isInteger(num)) return false;
    return true;
  }
  if (field.type === 'boolean') {
    return typeof val === 'boolean';
  }
  if (val === undefined || val === null) return false;
  const str = String(val).trim();
  if (!str) return false;
  if (typeof field.minLength === 'number' && str.length < field.minLength) {
    return false;
  }
  if (field.type === 'enum' && field.options) {
    if (!field.options.some((opt) => opt.toLowerCase() === str.toLowerCase())) {
      return false;
    }
  }
  if (field.type === 'date' && field.minDateToday) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || str < getTodayDateStringInZone(now, tz)) {
      return false;
    }
  }
  if (field.type === 'datetime' && field.futureDatetime) {
    const parsed = parseIsoLocalInTimeZone(str.replace(' ', 'T').slice(0, 16), tz);
    if (!parsed || parsed.epochMs <= now.getTime()) {
      return false;
    }
  }
  return true;
}

export function computeMissingRequiredFields(
  formDef: FormDefinition,
  values: Record<string, unknown>,
  now = new Date(),
  timeZone?: string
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

    if (!isFieldValidAndPresent(field, values, now, timeZone)) {
      missing.push(field.id);
    }
  }

  return missing;
}

export interface DraftSummaryItem {
  field: string;
  label: string;
  value: string;
}

export function buildDraftSummaryItems(
  formDef: FormDefinition,
  values: Record<string, unknown>
): DraftSummaryItem[] {
  const items: DraftSummaryItem[] = [];
  for (const field of formDef.fields) {
    const val = values[field.id];
    if (val === undefined || val === null || String(val).trim() === '') {
      continue;
    }
    items.push({
      field: field.id,
      label: field.label,
      value:
        typeof val === 'boolean'
          ? val
            ? 'Yes'
            : 'No'
          : String(val),
    });
  }
  return items;
}
