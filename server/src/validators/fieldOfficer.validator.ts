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
