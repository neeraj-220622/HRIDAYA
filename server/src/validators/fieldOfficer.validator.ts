import { z } from 'zod';
import {
  CHECKLIST_RESULTS,
  EVIDENCE_CATEGORIES,
} from '../models/inspection.model';

export const checklistResponseInputSchema = z.object({
  itemId: z.string().trim().min(1),
  observedValue: z.string().trim().max(500).optional(),
  result: z.enum(CHECKLIST_RESULTS),
  remarks: z.string().trim().max(1000).optional(),
  evidenceIds: z.array(z.string().trim()).optional(),
});

export const saveChecklistSchema = z.object({
  checklistResponses: z.array(checklistResponseInputSchema),
  overallObservations: z.string().trim().max(2000).optional(),
  issuesIdentified: z.array(z.string().trim().min(1).max(400)).optional(),
  clarificationRequirements: z.array(z.string().trim().min(1).max(400)).optional(),
});

export const uploadEvidenceBodySchema = z.object({
  category: z.enum(EVIDENCE_CATEGORIES),
  description: z
    .string({ required_error: 'Evidence description is required' })
    .trim()
    .min(3, 'Please enter a brief evidence description')
    .max(500, 'Description cannot exceed 500 characters'),
});

export const submitReportSchema = z.object({
  overallObservations: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .default(''),
  issuesIdentified: z.array(z.string().trim().min(1).max(400)).optional(),
  clarificationRequirements: z.array(z.string().trim().min(1).max(400)).optional(),
});

export const rescheduleRequestSchema = z.object({
  requestedDate: z.string().trim().max(100).optional(),
  reason: z
    .string({ required_error: 'Reason is required' })
    .trim()
    .min(5, 'Please provide a reason for rescheduling')
    .max(500),
});

export const updateOfficerProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters')
      .optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\d{10}$/, 'Phone number must be a valid 10-digit mobile number')
      .optional(),
    address: z
      .object({
        houseAndStreet: z.string().trim().min(3).max(200).optional(),
        city: z.string().trim().min(2).max(100).optional(),
        district: z.string().trim().min(2).max(100).optional(),
        state: z.string().trim().min(2).max(100).optional(),
        pinCode: z
          .string()
          .trim()
          .regex(/^\d{6}$/, 'PIN code must be a valid 6-digit code')
          .optional(),
      })
      .optional(),
  })
  .refine(
    (val) =>
      val.name !== undefined ||
      val.phone !== undefined ||
      (val.address !== undefined && Object.keys(val.address).length > 0),
    { message: 'At least one profile field must be provided for update' }
  );
