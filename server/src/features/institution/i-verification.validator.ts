import { Types } from 'mongoose';
import { z } from 'zod';
import {
  INSPECTION_RECOMMENDATIONS,
  VERIFICATION_STATUSES,
} from '../../models/institution.model';

export const verificationInstitutionIdParamSchema = z
  .string({ required_error: 'Institution ID is required' })
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), 'Invalid institution identifier');

export const listVerificationApplicationsQuerySchema = z.object({
  status: z
    .enum([...VERIFICATION_STATUSES, 'ALL'])
    .optional()
    .default('ALL'),
  search: z.string().trim().max(120).optional(),
});

export const assignVerificationOfficerSchema = z
  .object({
    institutionId: verificationInstitutionIdParamSchema,
    officerId: z
      .string({ required_error: 'Verification officer ID is required' })
      .trim()
      .refine((value) => Types.ObjectId.isValid(value), 'Invalid verification officer identifier'),
  })
  .strict();

export const scheduleVerificationVisitSchema = z
  .object({
    appointmentDate: z
      .string({ required_error: 'Appointment date is required' })
      .trim()
      .refine(
        (value) => !Number.isNaN(new Date(value).getTime()),
        'Please provide a valid appointment date'
      )
      .transform((value) => new Date(value)),
    appointmentTime: z
      .string({ required_error: 'Appointment time window is required' })
      .trim()
      .min(2, 'Appointment time window must be at least 2 characters')
      .max(60, 'Appointment time window cannot exceed 60 characters'),
    authorizedVisitNotes: z
      .string()
      .trim()
      .max(1000, 'Visit notes cannot exceed 1000 characters')
      .optional(),
  })
  .strict();

export const submitInspectionReportSchema = z
  .object({
    institutionId: verificationInstitutionIdParamSchema,
    visitCompletedAt: z
      .string()
      .trim()
      .refine(
        (value) => !Number.isNaN(new Date(value).getTime()),
        'Invalid visit completion date'
      )
      .transform((value) => new Date(value))
      .optional(),
    authorizedVisitNotes: z
      .string({ required_error: 'Authorized visit summary notes are required' })
      .trim()
      .min(5, 'Visit summary notes must be at least 5 characters')
      .max(1500, 'Visit summary notes cannot exceed 1500 characters'),
    inspectionFindings: z
      .string({ required_error: 'Inspection findings are required' })
      .trim()
      .min(10, 'Inspection findings must be at least 10 characters')
      .max(3000, 'Inspection findings cannot exceed 3000 characters'),
    inspectionRecommendation: z.enum(INSPECTION_RECOMMENDATIONS, {
      errorMap: () => ({
        message: 'Recommendation must be APPROVE, REJECT, or REINSPECT',
      }),
    }),
    internalReviewerNotes: z
      .string()
      .trim()
      .max(2000, 'Internal reviewer notes cannot exceed 2000 characters')
      .optional(),
  })
  .strict();

export const adminVerificationDecisionSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED', 'REINSPECT'], {
      errorMap: () => ({
        message: 'Decision must be APPROVED, REJECTED, or REINSPECT',
      }),
    }),
    rejectionReason: z
      .string()
      .trim()
      .max(1500, 'Rejection reason cannot exceed 1500 characters')
      .optional(),
    internalReviewerNotes: z
      .string()
      .trim()
      .max(2000, 'Internal reviewer notes cannot exceed 2000 characters')
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.decision === 'REJECTED' &&
      (!data.rejectionReason || data.rejectionReason.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'A clear rejection reason (at least 5 characters) is required when rejecting an institution',
      });
    }
  });
