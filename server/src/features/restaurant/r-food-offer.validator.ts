import { Types } from 'mongoose';
import { z } from 'zod';
import {
  FOOD_DELIVERY_METHODS,
  FOOD_OFFER_CATEGORIES,
  FOOD_OFFER_UNITS,
  FOOD_STORAGE_TYPES,
} from './r-food-offer.model';

function parseBooleanInput(val: unknown): unknown {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    if (trimmed === 'true') return true;
    if (trimmed === 'false') return false;
  }
  return val;
}

function parseOptionalNumberInput(val: unknown): unknown {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  return Number.isNaN(num) ? val : num;
}

function parseOptionalDateInput(val: unknown): unknown {
  if (val === undefined || val === null || val === '') return undefined;
  if (val instanceof Date) return val;
  if (typeof val === 'string') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? val : d;
  }
  return val;
}

const objectIdStringSchema = z
  .string()
  .trim()
  .refine((v) => Types.ObjectId.isValid(v), 'Invalid ObjectId format.');

export const createFoodOfferSchema = z
  .object({
    itemName: z
      .string({ required_error: 'Item name is required.' })
      .trim()
      .min(2, 'Item name must be at least 2 characters.')
      .max(140, 'Item name must not exceed 140 characters.'),
    foodCategory: z.enum(FOOD_OFFER_CATEGORIES, {
      errorMap: () => ({
        message: 'foodCategory must be COOKED_MEALS, PACKED_FOOD, or RAW_INGREDIENTS.',
      }),
    }),
    quantity: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v),
      z
        .number({ required_error: 'Quantity is required.' })
        .positive('Quantity must be greater than zero.')
        .max(100000, 'Quantity exceeds maximum limit.')
    ),
    unit: z.enum(FOOD_OFFER_UNITS).default('Meals'),
    description: z
      .string({ required_error: 'Food description is required.' })
      .trim()
      .min(10, 'Description must be at least 10 characters.')
      .max(600, 'Description must not exceed 600 characters.'),
    preparedAt: z.preprocess(parseOptionalDateInput, z.date().optional()),
    availableUntil: z.preprocess(
      parseOptionalDateInput,
      z.date({ required_error: 'Valid availableUntil date and time is required.' })
    ),
    storageType: z.enum(FOOD_STORAGE_TYPES, {
      errorMap: () => ({
        message:
          'storageType must be HOT_HELD, REFRIGERATED, FROZEN, ROOM_TEMPERATURE, or AMBIENT_SEALED.',
      }),
    }),
    storageTemperatureCelsius: z.preprocess(
      parseOptionalNumberInput,
      z.number().min(-60).max(150).optional()
    ),
    sealedPackaging: z.preprocess(parseBooleanInput, z.boolean().optional()),
    markedUnsafe: z.preprocess(parseBooleanInput, z.boolean().optional()).default(false),
    pickupAddress: z.string().trim().min(5).max(300).optional(),
    pickupWindowLabel: z.string().trim().max(160).optional(),
    preferredDeliveryMethod: z
      .enum(FOOD_DELIVERY_METHODS)
      .optional()
      .default('INSTITUTION_PICKUP'),
    targetNeedId: objectIdStringSchema.optional(),
    targetNeedItemId: objectIdStringSchema.optional(),
    targetInstitutionId: objectIdStringSchema.optional(),
    saveAsDraft: z.preprocess(parseBooleanInput, z.boolean().optional()).default(false),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .strict();

export type CreateFoodOfferInput = z.infer<typeof createFoodOfferSchema>;

export const updateFoodOfferSchema = z
  .object({
    itemName: z.string().trim().min(2).max(140).optional(),
    foodCategory: z.enum(FOOD_OFFER_CATEGORIES).optional(),
    quantity: z.preprocess(
      (v) => (v === undefined ? undefined : Number(v)),
      z.number().positive().max(100000).optional()
    ),
    unit: z.enum(FOOD_OFFER_UNITS).optional(),
    description: z.string().trim().min(10).max(600).optional(),
    preparedAt: z.preprocess(parseOptionalDateInput, z.date().nullable().optional()),
    availableUntil: z.preprocess(parseOptionalDateInput, z.date().optional()),
    storageType: z.enum(FOOD_STORAGE_TYPES).optional(),
    storageTemperatureCelsius: z.preprocess(
      parseOptionalNumberInput,
      z.number().min(-60).max(150).nullable().optional()
    ),
    sealedPackaging: z.preprocess(parseBooleanInput, z.boolean().optional()),
    markedUnsafe: z.preprocess(parseBooleanInput, z.boolean().optional()),
    pickupAddress: z.string().trim().min(5).max(300).optional(),
    pickupWindowLabel: z.string().trim().max(160).optional(),
    preferredDeliveryMethod: z.enum(FOOD_DELIVERY_METHODS).optional(),
    targetNeedId: objectIdStringSchema.nullable().optional(),
    targetNeedItemId: objectIdStringSchema.nullable().optional(),
    targetInstitutionId: objectIdStringSchema.nullable().optional(),
    publish: z.preprocess(parseBooleanInput, z.boolean().optional()),
  })
  .strict();

export type UpdateFoodOfferInput = z.infer<typeof updateFoodOfferSchema>;

export const submitOfferToNeedSchema = z
  .object({
    targetNeedId: objectIdStringSchema.optional(),
    targetNeedItemId: objectIdStringSchema.optional(),
    targetInstitutionId: objectIdStringSchema.optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.targetNeedId || data.targetInstitutionId),
    'Either targetNeedId or targetInstitutionId is required.'
  );

export const cancelFoodOfferSchema = z
  .object({
    reason: z.string().trim().min(3).max(300).optional(),
  })
  .strict();

export const foodOfferDeliverySchema = z
  .object({
    method: z.enum(FOOD_DELIVERY_METHODS),
    scheduledDate: z.string().trim().min(4, 'Scheduled date is required.').max(60),
    scheduledTimeSlot: z
      .string()
      .trim()
      .min(3, 'Scheduled time slot is required.')
      .max(80),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export const acceptFoodOfferSchema = z
  .object({
    acceptedQuantity: z
      .number()
      .positive('Accepted quantity must be greater than zero.')
      .max(100000)
      .optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export const rejectFoodOfferSchema = z
  .object({
    rejectionReason: z
      .string({ required_error: 'Rejection reason is required.' })
      .trim()
      .min(5, 'Rejection reason must be at least 5 characters.')
      .max(400, 'Rejection reason must not exceed 400 characters.'),
  })
  .strict();

export const confirmFoodOfferReceiptSchema = z
  .object({
    receivedQuantity: z
      .number({ required_error: 'Received quantity is required.' })
      .positive('Received quantity must be greater than zero.')
      .max(100000),
    receiptNotes: z.string().trim().max(400).optional(),
  })
  .strict();
