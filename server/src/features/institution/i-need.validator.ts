import { Types } from 'mongoose';
import { z, ZodError } from 'zod';
import {
  NEED_CATEGORIES,
  NEED_UNITS,
  NEED_URGENCIES,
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
  'remainingQuantity',
  'status',
  'approvalStatus',
  'verificationStatus',
  'closedAt',
  'closedByUserId',
  'createdAt',
  'updatedAt',
] as const;

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getUtcTodayStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function getMaxRequiredByDate(): Date {
  const today = getUtcTodayStart();
  return new Date(Date.UTC(today.getUTCFullYear() + 2, today.getUTCMonth(), today.getUTCDate()));
}

function parseRequiredByDate(raw: unknown, ctx: z.RefinementCtx): Date {
  if (typeof raw !== 'string' || !raw.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Required-by date is required',
    });
    return z.NEVER;
  }

  const trimmed = raw.trim();
  const parsed = ISO_DATE_ONLY_REGEX.test(trimmed)
    ? new Date(`${trimmed}T00:00:00.000Z`)
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Please provide a valid required-by date',
    });
    return z.NEVER;
  }

  const normalizedDay = new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );

  if (normalizedDay.getTime() < getUtcTodayStart().getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Required-by date cannot be in the past',
    });
    return z.NEVER;
  }

  if (normalizedDay.getTime() > getMaxRequiredByDate().getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Required-by date cannot be more than 2 years from today',
    });
    return z.NEVER;
  }

  return normalizedDay;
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

const requiredByDateSchema = z.unknown().transform(parseRequiredByDate);

const createNeedSchema = z
  .object({
    title: titleSchema,
    category: categorySchema,
    itemName: itemNameSchema,
    description: descriptionSchema,
    additionalDetails: additionalDetailsSchema.optional(),
    quantityRequired: quantityRequiredSchema,
    unit: unitSchema,
    urgency: urgencySchema,
    requiredByDate: requiredByDateSchema,
  })
  .strict();

const updateNeedSchema = z
  .object({
    title: titleSchema.optional(),
    category: categorySchema.optional(),
    itemName: itemNameSchema.optional(),
    description: descriptionSchema.optional(),
    additionalDetails: additionalDetailsSchema.optional(),
    quantityRequired: quantityRequiredSchema.optional(),
    unit: unitSchema.optional(),
    urgency: urgencySchema.optional(),
    requiredByDate: requiredByDateSchema.optional(),
  })
  .strict()
  .refine(
    (payload) => Object.values(payload).some((value) => value !== undefined),
    'At least one editable field must be provided'
  );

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
