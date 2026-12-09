import { Types } from 'mongoose';
import { z } from 'zod';
import {
  CONTRIBUTION_FILTER_GROUPS,
  CONTRIBUTION_SOURCE_TYPES,
  type ListContributionsFilterInput,
  type RejectContributionInput,
} from './i-contribution.types';

export const contributionIdParamSchema = z
  .string({ required_error: 'Contribution ID is required' })
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), 'Invalid contribution identifier');

const listContributionsQuerySchema = z.object({
  statusGroup: z.enum(CONTRIBUTION_FILTER_GROUPS).optional(),
  source: z.enum(CONTRIBUTION_SOURCE_TYPES).optional(),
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
