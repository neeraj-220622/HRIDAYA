import { Types } from 'mongoose';
import { z } from 'zod';
import {
  CONTRIBUTION_FILTER_GROUPS,
  CONTRIBUTION_SOURCE_TYPES,
  DONATION_KINDS,
  type ConfirmReceiptInput,
  type ListContributionsFilterInput,
  type RecordDeliveryInput,
  type RejectContributionInput,
} from './i-contribution.types';

export const contributionIdParamSchema = z
  .string({ required_error: 'Contribution ID is required' })
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), 'Invalid contribution identifier');

const listContributionsQuerySchema = z.object({
  statusGroup: z.enum(CONTRIBUTION_FILTER_GROUPS).optional(),
  source: z.enum(CONTRIBUTION_SOURCE_TYPES).optional(),
  donationKind: z.enum(DONATION_KINDS).optional(),
});

const rejectContributionSchema = z
  .object({
    rejectionReason: z
      .string({
        required_error: 'A rejection reason is required when rejecting a contribution',
      })
      .trim()
      .min(5, 'Rejection reason must be at least 5 characters')
      .max(400, 'Rejection reason cannot exceed 400 characters'),
  })
  .strict();

const recordDeliverySchema = z
  .object({
    method: z
      .string()
      .trim()
      .min(2, 'Delivery method must be at least 2 characters')
      .max(60, 'Delivery method cannot exceed 60 characters')
      .optional(),
    notes: z
      .string()
      .trim()
      .max(300, 'Delivery notes cannot exceed 300 characters')
      .optional(),
  })
  .strict();

const confirmReceiptSchema = z
  .object({
    receivedQuantity: z
      .number({
        required_error: 'Actual received quantity is required',
        invalid_type_error: 'Received quantity must be a valid number',
      })
      .finite('Received quantity must be finite')
      .positive('Received quantity must be greater than zero')
      .max(100000, 'Received quantity cannot exceed 100,000')
      .refine(
        (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
        'Received quantity can have at most 2 decimal places'
      ),
    receiptNotes: z
      .string()
      .trim()
      .max(400, 'Receipt notes cannot exceed 400 characters')
      .optional(),
  })
  .strict();

export function parseListContributionsQuery(
  rawQuery: unknown
): ListContributionsFilterInput {
  return listContributionsQuerySchema.parse(rawQuery ?? {});
}

export function parseRejectContributionInput(
  rawBody: unknown
): RejectContributionInput {
  return rejectContributionSchema.parse(rawBody ?? {});
}

export function parseRecordDeliveryInput(rawBody: unknown): RecordDeliveryInput {
  if (rawBody === undefined || rawBody === null) {
    return {};
  }
  return recordDeliverySchema.parse(rawBody);
}

export function parseConfirmReceiptInput(rawBody: unknown): ConfirmReceiptInput {
  return confirmReceiptSchema.parse(rawBody ?? {});
}
