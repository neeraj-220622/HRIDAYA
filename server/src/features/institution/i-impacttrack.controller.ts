import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  applyAsVerificationPartner,
  assignVerificationPartner,
  createDonationImpactUpdate,
  createCorrectionRecord,
  decideVerificationAssignment,
  getAdminUtilisationDetail,
  getAdminUtilisationQueue,
  getAuthorizedImpactEvidence,
  getInstitutionUtilisationReportDetail,
  getMyVerificationPartner,
  listAdminDonorConcerns,
  listDonorConcerns,
  listDonorDonationImpactUpdates,
  listInstitutionDonationImpactUpdates,
  listMyVerificationAssignments,
  listVerificationPartners,
  raiseDonorUtilisationConcern,
  respondToUtilisationClarification,
  reviewDonorConcern,
  reviewUtilisationReport,
  reviewVerificationFindings,
  reviewVerificationPartner,
  submitVerificationFindings,
  uploadInstitutionReportEvidence,
  uploadPartnerApplicationEvidence,
  uploadPartnerFindingEvidence,
} from './i-impacttrack.service';
import {
  assignmentDecisionSchema,
  assignmentSchema,
  clarificationResponseSchema,
  concernReviewSchema,
  donorConcernSchema,
  evidenceMetadataSchema,
  donationImpactMessageSchema,
  findingsSchema,
  partnerApplicationSchema,
  partnerReviewSchema,
  reportReviewSchema,
} from './i-impacttrack.validator';
import { asyncHandler as wrap } from '../../utils/asyncHandler';
import { Types } from 'mongoose';
import { z } from 'zod';
import { UtilisationReportModel } from './i-utilisation.model';
import { ImpactAuditModel, ImpactEvidenceModel, VerificationAssignmentModel } from './i-impacttrack.models';

function userId(req: Request) {
  if (!req.user?.id) throw new AppError('Authentication required', 401);
  return req.user.id;
}
function adminId(req: Request) {
  if (!req.user?.id || req.user.role !== 'ADMIN') throw new AppError('Administrator authorization required', 403);
  return req.user.id;
}

export const getInstitutionUtilisationReportHandler = asyncHandler(async (req, res) => {
  const data = await getInstitutionUtilisationReportDetail(userId(req), String(req.params.reportId));
  res.status(200).json({ success: true, data });
});

export const createDonationImpactUpdateHandler = asyncHandler(async (req, res) => {
  const input = donationImpactMessageSchema.parse(req.body);
  const result = await createDonationImpactUpdate({ req, donationId: String(req.params.contributionId), idempotencyKey: req.get('Idempotency-Key') ?? '', thankYouMessage: input.thankYouMessage });
  res.status(result.duplicate ? 200 : 201).json({ success: true, data: result });
});

export const listInstitutionDonationImpactUpdatesHandler = asyncHandler(async (req, res) => {
  const updates = await listInstitutionDonationImpactUpdates(userId(req), String(req.params.contributionId));
  res.status(200).json({ success: true, data: { updates } });
});

export const listDonorDonationImpactUpdatesHandler = asyncHandler(async (req, res) => {
  const data = await listDonorDonationImpactUpdates(userId(req), String(req.params.id));
  res.status(200).json({ success: true, data });
});

export const respondUtilisationClarificationHandler = asyncHandler(async (req, res) => {
  const input = clarificationResponseSchema.parse(req.body);
  const data = await respondToUtilisationClarification(userId(req), String(req.params.reportId), input.response);
  res.status(200).json({ success: true, data });
});

export const uploadInstitutionUtilisationEvidenceHandler = asyncHandler(async (req, res) => {
  const metadata = evidenceMetadataSchema.parse(req.body);
  const evidence = await uploadInstitutionReportEvidence({ req, reportId: String(req.params.reportId), category: metadata.category, donorVisible: metadata.donorVisible });
  res.status(201).json({ success: true, data: { evidence } });
});

export const listAdminUtilisationHandler = asyncHandler(async (req, res) => {
  const query = z.object({ status: z.enum(['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'ESCALATED']).optional(), institutionId: z.string().optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional() }).strict().parse(req.query);
  const data = await getAdminUtilisationQueue(query);
  res.status(200).json({ success: true, data });
});

export const getAdminUtilisationDetailHandler = asyncHandler(async (req, res) => {
  const data = await getAdminUtilisationDetail(String(req.params.reportId));
  res.status(200).json({ success: true, data });
});

export const reviewAdminUtilisationHandler = asyncHandler(async (req, res) => {
  const input = reportReviewSchema.parse(req.body);
  const result = await reviewUtilisationReport({ reportId: String(req.params.reportId), adminId: adminId(req), ...input });
  res.status(200).json({ success: true, data: result });
});

export const createUtilisationCorrectionHandler = asyncHandler(async (req, res) => {
  const input = z.object({ explanation: z.string().trim().min(10).max(1500), quantities: z.object({ utilized: z.number().finite().min(-100000).max(100000).optional(), damaged: z.number().finite().min(-100000).max(100000).optional(), transferred: z.number().finite().min(-100000).max(100000).optional(), unaccounted: z.number().finite().min(-100000).max(100000).optional(), inStock: z.number().finite().min(-100000).max(100000).optional() }).strict() }).strict().parse(req.body);
  const data = await createCorrectionRecord({ reportId: String(req.params.reportId), adminId: adminId(req), ...input, quantities: input.quantities as Record<string, number> });
  res.status(201).json({ success: true, data });
});

export const listImpactPartnersHandler = wrap(async (_req: Request, res: Response) => {
  const partners = await listVerificationPartners();
  res.status(200).json({ success: true, data: { partners } });
});

export const reviewImpactPartnerHandler = wrap(async (req: Request, res: Response) => {
  const input = partnerReviewSchema.parse(req.body);
  const result = await reviewVerificationPartner({ partnerId: String(req.params.partnerId), adminId: adminId(req), ...input });
  res.status(200).json({ success: true, data: result });
});

export const assignImpactPartnerHandler = wrap(async (req: Request, res: Response) => {
  const input = assignmentSchema.parse(req.body);
  const result = await assignVerificationPartner({ reportId: String(req.params.reportId), adminId: adminId(req), ...input });
  res.status(201).json({ success: true, data: result });
});

export const reviewImpactFindingsHandler = wrap(async (req: Request, res: Response) => {
  const input = z.object({ remarks: z.string().trim().min(3).max(1000) }).strict().parse(req.body);
  const result = await reviewVerificationFindings({ assignmentId: String(req.params.assignmentId), adminId: adminId(req), remarks: input.remarks });
  res.status(200).json({ success: true, data: result });
});

export const listAdminConcernsHandler = wrap(async (_req: Request, res: Response) => {
  const concerns = await listAdminDonorConcerns();
  res.status(200).json({ success: true, data: { concerns } });
});

export const reviewAdminConcernHandler = wrap(async (req: Request, res: Response) => {
  const input = concernReviewSchema.parse(req.body);
  const result = await reviewDonorConcern({ concernId: String(req.params.concernId), adminId: adminId(req), ...input });
  res.status(200).json({ success: true, data: result });
});

export const donorUtilisationHandler = wrap(async (req: Request, res: Response) => {
  const { getDonorUtilisationForDonation } = await import('./i-impacttrack.service');
  const data = await getDonorUtilisationForDonation(userId(req), String(req.params.id));
  res.status(200).json({ success: true, data });
});

export const raiseDonorConcernHandler = wrap(async (req: Request, res: Response) => {
  const input = donorConcernSchema.parse(req.body);
  const result = await raiseDonorUtilisationConcern({ userId: userId(req), donationId: String(req.params.id), ...input });
  res.status(201).json({ success: true, data: result });
});

export const listMyConcernsHandler = wrap(async (req: Request, res: Response) => {
  const concerns = await listDonorConcerns(userId(req));
  res.status(200).json({ success: true, data: { concerns } });
});

export const submitPartnerApplicationHandler = wrap(async (req: Request, res: Response) => {
  const input = partnerApplicationSchema.parse(req.body);
  const result = await applyAsVerificationPartner(userId(req), input, req.user?.role ?? 'DONOR');
  res.status(201).json({ success: true, data: result });
});

export const uploadPartnerApplicationEvidenceHandler = wrap(async (req: Request, res: Response) => {
  const input = evidenceMetadataSchema.parse(req.body);
  const evidence = await uploadPartnerApplicationEvidence(req, input.category);
  res.status(201).json({ success: true, data: { evidence } });
});

export const getMyPartnerApplicationHandler = wrap(async (req: Request, res: Response) => {
  const partner = await getMyVerificationPartner(userId(req));
  res.status(200).json({ success: true, data: { partner } });
});

export const listPartnerAssignmentsHandler = wrap(async (req: Request, res: Response) => {
  const assignments = await listMyVerificationAssignments(userId(req));
  res.status(200).json({ success: true, data: { assignments } });
});

export const decidePartnerAssignmentHandler = wrap(async (req: Request, res: Response) => {
  const input = assignmentDecisionSchema.parse(req.body);
  const result = await decideVerificationAssignment({ userId: userId(req), actorRole: req.user?.role ?? 'DONOR', assignmentId: String(req.params.assignmentId), ...input });
  res.status(200).json({ success: true, data: result });
});

export const submitPartnerFindingsHandler = wrap(async (req: Request, res: Response) => {
  const input = findingsSchema.parse(req.body);
  const result = await submitVerificationFindings({ userId: userId(req), actorRole: req.user?.role ?? 'DONOR', assignmentId: String(req.params.assignmentId), input });
  res.status(201).json({ success: true, data: result });
});

export const uploadPartnerFindingEvidenceHandler = wrap(async (req: Request, res: Response) => {
  const input = evidenceMetadataSchema.parse(req.body);
  const evidence = await uploadPartnerFindingEvidence({ req, assignmentId: String(req.params.assignmentId), category: input.category });
  res.status(201).json({ success: true, data: { evidence } });
});

// Buffer response keeps local and GridFS storage behind the same ownership checks.
export const streamImpactEvidenceBufferHandler = wrap(async (req: Request, res: Response) => {
  const file = await getAuthorizedImpactEvidence({ evidenceId: String(req.params.evidenceId), userId: userId(req), role: req.user?.role ?? '' });
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${file.originalFileName.replace(/[\r\n"]/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(file.buffer);
});

export const getPartnerAssignmentDetailHandler = wrap(async (req: Request, res: Response) => {
  const partner = await getMyVerificationPartner(userId(req));
  if (!partner || partner.status !== 'APPROVED' || !partner.isActive) throw new AppError('Approved partner access required', 403, 'PARTNER_NOT_APPROVED');
  const assignment = await VerificationAssignmentModel.findOne({ _id: new Types.ObjectId(String(req.params.assignmentId)), activePartnerId: new Types.ObjectId(partner.id) });
  if (!assignment) throw new AppError('Assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
  const report = await UtilisationReportModel.findById(assignment.reportId).select('reportDate location description quantities allocations status verificationLevel').lean();
  res.status(200).json({ success: true, data: { assignment: { id: String(assignment._id), status: assignment.status, scheduledDate: assignment.scheduledDate, instructions: assignment.instructions }, report } });
});
