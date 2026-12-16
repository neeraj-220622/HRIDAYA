import { Types } from 'mongoose';
import { z } from 'zod';

const id = z.string().trim().refine(Types.ObjectId.isValid, 'Invalid identifier');

export const clarificationResponseSchema = z.object({
  response: z.string().trim().min(3).max(1200),
}).strict();

export const reportReviewSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'REQUEST_CLARIFICATION', 'ESCALATE']),
  remarks: z.string().trim().max(1500).optional(),
  donorVisibleEvidenceIds: z.array(id).max(20).optional(),
}).strict().superRefine((value, ctx) => {
  if (['REJECT', 'REQUEST_CLARIFICATION', 'ESCALATE'].includes(value.action) && !value.remarks?.trim()) {
    ctx.addIssue({ code: 'custom', path: ['remarks'], message: 'Remarks are required for this action' });
  }
});

export const partnerApplicationSchema = z.object({
  organisationName: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(400),
  registrationDetails: z.string().trim().max(300).optional(),
  representativeName: z.string().trim().min(2).max(120),
  representativeContact: z.string().trim().min(5).max(120),
  serviceAreas: z.array(z.string().trim().min(2).max(100)).min(1).max(30),
  conflictDeclaration: z.string().trim().min(10).max(1200),
  evidenceIds: z.array(id).min(1).max(10),
}).strict();

export const partnerReviewSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'REACTIVATE']),
  remarks: z.string().trim().min(3).max(1000),
}).strict();

export const assignmentSchema = z.object({
  primaryPartnerId: id,
  backupPartnerId: id.optional(),
  scheduledDate: z.coerce.date().optional(),
  instructions: z.string().trim().min(5).max(1200),
}).strict().superRefine((value, ctx) => {
  if (value.backupPartnerId && value.backupPartnerId === value.primaryPartnerId) {
    ctx.addIssue({ code: 'custom', path: ['backupPartnerId'], message: 'Primary and backup partners must differ' });
  }
});

export const assignmentDecisionSchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE']),
  reason: z.string().trim().max(600).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.action === 'DECLINE' && !value.reason?.trim()) {
    ctx.addIssue({ code: 'custom', path: ['reason'], message: 'A decline reason is required' });
  }
});

export const findingsSchema = z.object({
  inspectionMethod: z.enum(['REMOTE', 'PHYSICAL']),
  findings: z.string().trim().min(10).max(3000),
  inspectedDetails: z.string().trim().max(1500).optional(),
  discrepancy: z.string().trim().max(1500).optional(),
  recommendation: z.enum(['SUPPORTS_CLAIM', 'PARTIAL_SUPPORT', 'DOES_NOT_SUPPORT']),
}).strict().superRefine((value, ctx) => {
  if (value.inspectionMethod === 'PHYSICAL' && !value.inspectedDetails?.trim()) {
    ctx.addIssue({ code: 'custom', path: ['inspectedDetails'], message: 'Record exactly what was physically inspected or counted' });
  }
});

export const donorConcernSchema = z.object({
  reportId: id.optional(),
  description: z.string().trim().min(10).max(1500),
}).strict();

export const concernReviewSchema = z.object({
  status: z.enum(['IN_REVIEW', 'RESOLVED', 'DISMISSED']),
  resolution: z.string().trim().min(3).max(1000),
}).strict();

export const evidenceMetadataSchema = z.object({
  category: z.enum(['DISTRIBUTION_ACTIVITY', 'GOODS_OR_STOCK', 'REDACTED_RECORD', 'PARTNER_REGISTRATION', 'PARTNER_IDENTITY', 'INSPECTION_FINDING']),
  donorVisible: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
}).strict();

export const donationImpactMessageSchema = z.object({
  thankYouMessage: z.string().trim().max(1000).optional(),
}).strict();
