import { Types } from 'mongoose';
import { z, ZodError } from 'zod';
import { getIstDateString, parseIstDeadline } from '../../utils/istTime';
import {
  NEED_CATEGORIES,
  NEED_UNITS,
  NEED_URGENCIES,
  REQUEST_AUDIENCES,
  areAllNeedItemsFood,
} from './i-need.model';
import type {
  CloseNeedInput,
  CreateNeedInput,
  ListNeedsFilterInput,
  UpdateNeedInput,
} from './i-need.types';

const FORBIDDEN_NEED_CLIENT_FIELDS = [
  'institutionId',
  'createdByUserId',
  'fulfilledQuantity',
  'reservedQuantity',
  'remainingQuantity',
  'status',
  'approvalStatus',
  'verificationStatus',
  'expiredAt',
  'closedAt',
  'closedByUserId',
  'createdAt',
  'updatedAt',
] as const;

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function getMaxDeadlineDate(): Date {
  const maxDate = new Date();
  maxDate.setUTCFullYear(maxDate.getUTCFullYear() + 2);
  return maxDate;
}

function validateAndParseDeadline(
  rawDate: unknown,
  rawTime?: string,
  ctx?: z.RefinementCtx
): Date {
  if (typeof rawDate !== 'string' || !rawDate.trim()) {
    ctx?.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['requiredByDate'],
      message: 'Required-by date is required',
    });
    return z.NEVER;
  }

  const parsed = parseIstDeadline(rawDate.trim(), rawTime);
  if (!parsed || Number.isNaN(parsed.getTime())) {
    ctx?.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['requiredByDate'],
      message: 'Please provide a valid required-by date and time',
    });
    return z.NEVER;
  }

  const now = new Date();
  // When only date is provided for today's date in IST, parseIstDeadline yields 23:59:59 IST (> now).
  // Reject any deadline already in the past (before now) or past today's IST date.
  const istToday = getIstDateString(now);
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim()) && !rawTime) {
    if (rawDate.trim() < istToday && parsed.getTime() < now.getTime()) {
      ctx?.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requiredByDate'],
        message: 'Required-by date cannot be in the past',
      });
      return z.NEVER;
    }
  } else if (parsed.getTime() <= now.getTime()) {
    ctx?.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['requiredByDate'],
      message: 'Request deadline date and time cannot be in the past',
    });
    return z.NEVER;
  }

  if (parsed.getTime() > getMaxDeadlineDate().getTime()) {
    ctx?.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['requiredByDate'],
      message: 'Required-by date cannot be more than 2 years from today',
    });
    return z.NEVER;
  }

  return parsed;
}

function rejectForbiddenNeedClientFields(rawBody: unknown): void {
  if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
    return;
  }

  const record = rawBody as Record<string, unknown>;
  const forbiddenIssues: z.ZodIssue[] = [];

  for (const field of FORBIDDEN_NEED_CLIENT_FIELDS) {
    if (field in record && record[field] !== undefined) {
      forbiddenIssues.push({
        code: z.ZodIssueCode.custom,
        path: [field],
        message: `${field} is server-controlled and cannot be set by the client`,
      });
    }
  }

  if (forbiddenIssues.length > 0) {
    throw new ZodError(forbiddenIssues);
  }
}

const quantityRequiredSchema = z
  .number({
    required_error: 'Required quantity is required',
    invalid_type_error: 'Required quantity must be a valid number',
  })
  .finite('Required quantity must be finite')
  .positive('Required quantity must be greater than zero')
  .min(1, 'Required quantity must be at least 1')
  .max(100000, 'Required quantity cannot exceed 100,000')
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
    'Required quantity can have at most 2 decimal places'
  );

const titleSchema = z
  .string({ required_error: 'Request title is required' })
  .trim()
  .min(3, 'Request title must be at least 3 characters')
  .max(140, 'Request title cannot exceed 140 characters');

const itemNameSchema = z
  .string({ required_error: 'Item or resource name is required' })
  .trim()
  .min(2, 'Item or resource name must be at least 2 characters')
  .max(120, 'Item or resource name cannot exceed 120 characters');

const descriptionSchema = z
  .string({ required_error: 'Description is required' })
  .trim()
  .min(10, 'Description must be at least 10 characters')
  .max(1500, 'Description cannot exceed 1500 characters');

const additionalDetailsSchema = z
  .string()
  .trim()
  .max(1000, 'Additional details cannot exceed 1000 characters');

const categorySchema = z.enum(NEED_CATEGORIES, {
  errorMap: () => ({
    message:
      'Category must be FOOD, CLOTHING, GROCERIES, MEDICINE, EDUCATION, HYGIENE, ESSENTIALS, or CELEBRATE_WITH_PURPOSE',
  }),
});

const unitSchema = z.enum(NEED_UNITS, {
  errorMap: () => ({
    message:
      'Unit must be kg, litres, packets, meals, sets, pieces, boxes, kits, or units',
  }),
});

const urgencySchema = z.enum(NEED_URGENCIES, {
  errorMap: () => ({
    message: 'Urgency must be HIGH, MEDIUM, or LOW',
  }),
});

const requiredByTimeSchema = z
  .string()
  .trim()
  .regex(TIME_24H_REGEX, 'Expiry time must be in 24-hour HH:mm format (IST)');

const needItemInputSchema = z
  .object({
    itemId: z
      .string()
      .trim()
      .refine((v) => Types.ObjectId.isValid(v), 'Invalid item ID')
      .optional(),
    itemName: itemNameSchema,
    category: categorySchema,
    description: z
      .string()
      .trim()
      .max(600, 'Item description cannot exceed 600 characters')
      .optional(),
    quantityRequired: quantityRequiredSchema,
    unit: unitSchema,
  })
  .strict();

const createNeedSchema = z
  .object({
    title: titleSchema,
    category: categorySchema.optional(),
    itemName: itemNameSchema.optional(),
    description: descriptionSchema,
    additionalDetails: additionalDetailsSchema.optional(),
    quantityRequired: quantityRequiredSchema.optional(),
    unit: unitSchema.optional(),
    items: z
      .array(needItemInputSchema)
      .min(1, 'At least one request item is required')
      .max(25, 'A single request cannot exceed 25 items')
      .optional(),
    requestAudience: z.enum(REQUEST_AUDIENCES).nullable().optional(),
    targetRestaurantId: z
      .string()
      .trim()
      .refine((v) => Types.ObjectId.isValid(v), 'Invalid target restaurant ID')
      .nullable()
      .optional(),
    urgency: urgencySchema,
    requiredByDate: z.string({ required_error: 'Required-by date is required' }).trim(),
    requiredByTime: requiredByTimeSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasItems = Array.isArray(data.items) && data.items.length > 0;
    const hasLegacySingle =
      data.category !== undefined &&
      data.itemName !== undefined &&
      data.quantityRequired !== undefined &&
      data.unit !== undefined;

    if (!hasItems && !hasLegacySingle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items'],
        message:
          'Provide either items[] or category, itemName, quantityRequired, and unit',
      });
    }

    const effectiveItems = hasItems
      ? data.items!
      : data.category
        ? [{ category: data.category }]
        : [];
    const allFood = areAllNeedItemsFood(effectiveItems);
    if (!allFood && (data.requestAudience || data.targetRestaurantId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requestAudience'],
        message:
          'Restaurant targeting is only permitted when all requested items are food-related',
      });
    }
    if (data.requestAudience === 'ANY_ELIGIBLE_RESTAURANT' && data.targetRestaurantId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetRestaurantId'],
        message:
          'Target restaurant ID must not be provided when Any Eligible Restaurant is selected',
      });
    }
    if (data.requestAudience === 'SPECIFIC_RESTAURANT' && !data.targetRestaurantId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetRestaurantId'],
        message: 'Please select an approved restaurant for a targeted request',
      });
    }
    if (!data.requestAudience && data.targetRestaurantId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requestAudience'],
        message: 'Specify requestAudience as SPECIFIC_RESTAURANT when targeting a restaurant',
      });
    }

    validateAndParseDeadline(data.requiredByDate, data.requiredByTime, ctx);
  })
  .transform((data): CreateNeedInput => {
    const parsedDeadline = parseIstDeadline(data.requiredByDate, data.requiredByTime)!;
    return {
      title: data.title,
      category: data.category,
      itemName: data.itemName,
      description: data.description,
      additionalDetails: data.additionalDetails,
      quantityRequired: data.quantityRequired,
      unit: data.unit,
      items: data.items,
      requestAudience: data.requestAudience ?? null,
      targetRestaurantId: data.targetRestaurantId ?? null,
      urgency: data.urgency,
      requiredByDate: parsedDeadline,
      requiredByTime: data.requiredByTime,
    };
  });

const updateNeedSchema = z
  .object({
    title: titleSchema.optional(),
    category: categorySchema.optional(),
    itemName: itemNameSchema.optional(),
    description: descriptionSchema.optional(),
    additionalDetails: additionalDetailsSchema.optional(),
    quantityRequired: quantityRequiredSchema.optional(),
    unit: unitSchema.optional(),
    items: z
      .array(needItemInputSchema)
      .min(1, 'At least one request item is required')
      .max(25, 'A single request cannot exceed 25 items')
      .optional(),
    urgency: urgencySchema.optional(),
    requiredByDate: z.string().trim().optional(),
    requiredByTime: requiredByTimeSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasField = Object.values(data).some((v) => v !== undefined);
    if (!hasField) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one editable field must be provided',
      });
    }
    if (data.requiredByDate !== undefined) {
      validateAndParseDeadline(data.requiredByDate, data.requiredByTime, ctx);
    } else if (data.requiredByTime !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requiredByDate'],
        message: 'Required-by date is required when updating expiry time',
      });
    }
  })
  .transform((data): UpdateNeedInput => ({
    title: data.title,
    category: data.category,
    itemName: data.itemName,
    description: data.description,
    additionalDetails: data.additionalDetails,
    quantityRequired: data.quantityRequired,
    unit: data.unit,
    items: data.items,
    urgency: data.urgency,
    ...(data.requiredByDate !== undefined
      ? {
          requiredByDate: parseIstDeadline(
            data.requiredByDate,
            data.requiredByTime
          )!,
        }
      : {}),
    requiredByTime: data.requiredByTime,
  }));

const closeNeedSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(300, 'Close reason cannot exceed 300 characters')
      .optional(),
  })
  .strict();

const listNeedsQuerySchema = z.object({
  status: z
    .enum([
      'ALL',
      'OPEN_GROUP',
      'ACTIVE',
      'PARTIALLY_FULFILLED',
      'FULFILLED',
      'EXPIRED',
      'CLOSED',
    ])
    .optional(),
  category: categorySchema.optional(),
  urgency: urgencySchema.optional(),
});

export const needIdParamSchema = z
  .string({ required_error: 'Requirement ID is required' })
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), 'Invalid requirement identifier');

export function parseCreateNeedInput(rawBody: unknown): CreateNeedInput {
  rejectForbiddenNeedClientFields(rawBody);
  return createNeedSchema.parse(rawBody);
}

export function parseUpdateNeedInput(rawBody: unknown): UpdateNeedInput {
  rejectForbiddenNeedClientFields(rawBody);
  return updateNeedSchema.parse(rawBody);
}

export function parseCloseNeedInput(rawBody: unknown): CloseNeedInput {
  if (rawBody === undefined || rawBody === null) {
    return {};
  }
  return closeNeedSchema.parse(rawBody);
}

export function parseListNeedsQuery(rawQuery: unknown): ListNeedsFilterInput {
  return listNeedsQuerySchema.parse(rawQuery ?? {});
}
