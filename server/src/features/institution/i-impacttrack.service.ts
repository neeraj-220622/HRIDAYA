import crypto from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Donation } from '../../models/donation.model';
import { Institution } from '../../models/institution.model';
import { User } from '../../models/user.model';
import { createNotificationSafe, notifyInstitutionRepresentatives } from '../notifications/notification.service';
import { ContributionStockLedgerModel, IUtilisationReport, UtilisationReportModel } from './i-utilisation.model';
import { requireApprovedInstitutionContext } from './i-institution.service';
import {
  DonorConcernModel,
  DonationImpactUpdateModel,
  ImpactAuditModel,
  ImpactEvidenceModel,
  UtilisationCorrectionModel,
  IVerificationAssignment,
  VerificationAssignmentModel,
  VerificationPartnerModel,
} from './i-impacttrack.models';
import { transitionUtilisationReportAccountingStatus } from './i-utilisation.service';
import { deleteImpactEvidenceBinary, validateAndStoreImpactEvidence } from './i-impacttrack-upload';
import type { Request } from 'express';
import type { ImpactEvidenceCategory } from './i-impacttrack.models';

function validId(value: string, label: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) throw new AppError(`Invalid ${label} identifier`, 400, 'INVALID_ID');
  return new Types.ObjectId(value);
}

async function audit(params: {
  entityType: 'REPORT' | 'PARTNER' | 'ASSIGNMENT' | 'CONCERN';
  entityId: Types.ObjectId;
  actorUserId: string | Types.ObjectId;
  actorRole: string;
  action: string;
  reportId?: Types.ObjectId | null;
  fromValue?: string | null;
  toValue?: string | null;
  remarks?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await ImpactAuditModel.create({ ...params, actorUserId: new Types.ObjectId(String(params.actorUserId)), createdAt: new Date() });
}

async function notifyAdmins(params: {
  eventKey: string;
  eventType: 'UTILISATION_REPORT_SUBMITTED' | 'UTILISATION_FINDINGS_SUBMITTED' | 'UTILISATION_CONCERN_SUBMITTED';
  title: string;
  message: string;
  reportId?: Types.ObjectId;
  destinationPath: string;
}) {
  const admins = await User.find({ role: 'ADMIN', isActive: true }).select('_id').lean();
  await Promise.all(admins.map((admin) => createNotificationSafe({
    recipientUserId: String(admin._id),
    eventKey: `${params.eventKey}:${String(admin._id)}`,
    eventType: params.eventType,
    toastType: 'WARNING',
    title: params.title,
    message: params.message,
    relatedRequestId: params.reportId,
    destinationPath: params.destinationPath,
  })));
}

async function reportOrThrow(reportId: string) {
  const report = await UtilisationReportModel.findById(validId(reportId, 'report'));
  if (!report) throw new AppError('Utilisation report not found', 404, 'UTILISATION_REPORT_NOT_FOUND');
  return report;
}

function safeEvidence(evidence: Record<string, unknown>) {
  return {
    id: String(evidence._id),
    category: evidence.category,
    originalFileName: evidence.originalFileName,
    mimeType: evidence.mimeType,
    sizeBytes: evidence.sizeBytes,
    donorVisible: Boolean(evidence.donorVisible),
    createdAt: evidence.createdAt,
  };
}

export async function getInstitutionUtilisationReportDetail(userId: string, reportId: string) {
  const context = await requireApprovedInstitutionContext(userId);
  const report = await reportOrThrow(reportId);
  if (String(report.institutionId) !== context.institutionId) throw new AppError('Report belongs to another institution', 403, 'UTILISATION_ACCESS_DENIED');
  const evidence = await ImpactEvidenceModel.find({ reportId: report._id }).lean();
  const history = await ImpactAuditModel.find({ entityType: 'REPORT', entityId: report._id }).sort({ createdAt: 1 }).lean();
  return {
    report: {
      id: String(report._id), reportDate: report.reportDate, location: report.location,
      description: report.description, quantities: report.quantities, allocations: report.allocations,
      status: report.status, verificationLevel: report.verificationLevel,
      reviewFlags: report.reviewFlags, clarificationRequest: report.clarificationRequest,
      clarificationResponse: report.clarificationResponse,
      evidence: evidence.map((item) => safeEvidence(item as unknown as Record<string, unknown>)),
    },
    history: history.map((event) => ({
      action: event.action, fromValue: event.fromValue, toValue: event.toValue,
      remarks: event.remarks, createdAt: event.createdAt,
    })),
  };
}

export const DEFAULT_DONATION_THANK_YOU = 'Thank you for being a part of our journey. Your contribution has made a meaningful difference to our community. We truly appreciate your kindness and support.';
export function resolveDonationThankYouMessage(message?: string) {
  return message?.trim() || DEFAULT_DONATION_THANK_YOU;
}

function safeDonationImpactUpdate(update: { _id: Types.ObjectId; donationId: Types.ObjectId; institutionId: Types.ObjectId; evidenceId: Types.ObjectId; thankYouMessage: string; createdAt: Date; status: string }) {
  return {
    id: String(update._id),
    donationId: String(update.donationId),
    institutionId: String(update.institutionId),
    thankYouMessage: update.thankYouMessage,
    evidenceId: String(update.evidenceId),
    status: update.status,
    createdAt: update.createdAt,
  };
}

export async function createDonationImpactUpdate(params: { req: Request; donationId: string; idempotencyKey: string; thankYouMessage?: string }) {
  const userId = params.req.user?.id;
  if (!userId) throw new AppError('Authentication required', 401);
  const context = await requireApprovedInstitutionContext(userId);
  const donation = await Donation.findOne({ _id: validId(params.donationId, 'donation'), institutionId: context.institutionObjectId });
  if (!donation) throw new AppError('Contribution not found for this institution', 404, 'DONATION_NOT_FOUND');
  if (!['RECEIPT_CONFIRMED', 'RECEIVED'].includes(donation.status) || !donation.receiptConfirmedAt || !donation.receivedQuantity || donation.receivedQuantity <= 0) {
    throw new AppError('A donation impact update can only be shared for a receipt-confirmed contribution with received goods', 409, 'DONATION_NOT_RECEIVED');
  }
  if (!params.req.file || !['image/jpeg', 'image/png', 'image/jpg'].includes(params.req.file.mimetype.toLowerCase())) {
    throw new AppError('Choose a JPG or PNG photograph to share', 400, 'DONATION_IMPACT_PHOTO_REQUIRED');
  }
  const idempotencyKey = params.idempotencyKey.trim();
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) throw new AppError('A valid Idempotency-Key header is required', 400, 'INVALID_IDEMPOTENCY_KEY');
  const message = resolveDonationThankYouMessage(params.thankYouMessage);
  const fingerprint = crypto.createHash('sha256').update(`${message}\n${crypto.createHash('sha256').update(params.req.file.buffer).digest('hex')}`).digest('hex');
  const existing = await DonationImpactUpdateModel.findOne({ donationId: donation._id, idempotencyKey }).select('+requestFingerprint');
  if (existing) {
    if (existing.requestFingerprint !== fingerprint) throw new AppError('Idempotency key was already used for a different update', 409, 'IDEMPOTENCY_KEY_REUSED');
    return { update: safeDonationImpactUpdate(existing), duplicate: true };
  }

  const stored = await validateAndStoreImpactEvidence({ req: params.req, category: 'DISTRIBUTION_ACTIVITY', institutionId: context.institutionId, donationId: String(donation._id), donorVisible: false });
  let evidenceId: Types.ObjectId | null = null;
  try {
    const evidence = await ImpactEvidenceModel.create(stored);
    evidenceId = evidence._id;
    const update = await DonationImpactUpdateModel.create({ donationId: donation._id, institutionId: context.institutionObjectId, donorId: donation.donorId, submittedBy: new Types.ObjectId(userId), evidenceId: evidence._id, thankYouMessage: message, idempotencyKey, requestFingerprint: fingerprint, status: 'SENT' });
    await createNotificationSafe({
      recipientUserId: donation.donorId,
      eventKey: `donation-impact-shared:${String(update._id)}`,
      eventType: 'DONATION_IMPACT_SHARED',
      toastType: 'SUCCESS',
      title: 'A thank-you message from your institution',
      message: `${donation.institutionName} shared a photo and thank-you message for your contribution.`,
      relatedContributionId: donation._id,
      destinationPath: `/donor?tab=giving&donationId=${String(donation._id)}`,
    });
    return { update: safeDonationImpactUpdate(update), duplicate: false };
  } catch (error) {
    if (evidenceId) await ImpactEvidenceModel.deleteOne({ _id: evidenceId }).catch(() => undefined);
    await deleteImpactEvidenceBinary({ storageKey: stored.storageKey, gridFsFileId: stored.gridFsFileId }).catch(() => undefined);
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      const duplicate = await DonationImpactUpdateModel.findOne({ donationId: donation._id, idempotencyKey }).select('+requestFingerprint');
      if (duplicate?.requestFingerprint === fingerprint) return { update: safeDonationImpactUpdate(duplicate), duplicate: true };
      if (duplicate) throw new AppError('Idempotency key was already used for a different update', 409, 'IDEMPOTENCY_KEY_REUSED');
    }
    throw error;
  }
}

export async function listInstitutionDonationImpactUpdates(userId: string, donationId: string) {
  const context = await requireApprovedInstitutionContext(userId);
  const donation = await Donation.findOne({ _id: validId(donationId, 'donation'), institutionId: context.institutionObjectId }).select('_id').lean();
  if (!donation) throw new AppError('Contribution not found for this institution', 404, 'DONATION_NOT_FOUND');
  const updates = await DonationImpactUpdateModel.find({ donationId: donation._id }).sort({ createdAt: 1 }).lean();
  return updates.map(safeDonationImpactUpdate);
}

export async function listDonorDonationImpactUpdates(userId: string, donationId: string) {
  const donation = await Donation.findOne({ _id: validId(donationId, 'donation'), donorId: validId(userId, 'user') }).select('_id receivedQuantity quantity unit institutionName itemName needTitle').lean();
  if (!donation) throw new AppError('Contribution not found', 404, 'DONATION_NOT_FOUND');
  const updates = await DonationImpactUpdateModel.find({ donationId: donation._id, donorId: validId(userId, 'user'), status: 'SENT' }).sort({ createdAt: 1 }).lean();
  return {
    contribution: { id: String(donation._id), institutionName: donation.institutionName, itemName: donation.itemName ?? donation.needTitle, quantity: donation.receivedQuantity ?? donation.quantity, unit: donation.unit },
    updates: updates.map(safeDonationImpactUpdate),
  };
}

export async function respondToUtilisationClarification(userId: string, reportId: string, response: string) {
  const context = await requireApprovedInstitutionContext(userId);
  const report = await reportOrThrow(reportId);
  if (String(report.institutionId) !== context.institutionId) throw new AppError('Report belongs to another institution', 403, 'UTILISATION_ACCESS_DENIED');
  if (report.status !== 'NEEDS_INFORMATION') throw new AppError('This report has no outstanding clarification request', 409, 'INVALID_UTILISATION_TRANSITION');
  const updated = await UtilisationReportModel.findOneAndUpdate(
    { _id: report._id, institutionId: context.institutionObjectId, status: 'NEEDS_INFORMATION' },
    { $set: { status: 'SUBMITTED', clarificationResponse: response.trim() } },
    { new: true }
  );
  if (!updated) throw new AppError('Report was updated concurrently', 409, 'INVALID_UTILISATION_TRANSITION');
  await audit({ entityType: 'REPORT', entityId: report._id, reportId: report._id, actorUserId: userId, actorRole: 'INSTITUTION_REPRESENTATIVE', action: 'CLARIFICATION_RESPONDED', fromValue: 'NEEDS_INFORMATION', toValue: 'SUBMITTED', remarks: response });
  await notifyAdmins({ eventKey: `utilisation-clarification-response:${report.id}`, eventType: 'UTILISATION_REPORT_SUBMITTED', title: 'Clarification received', message: 'An institution responded to a utilisation clarification request.', reportId: report._id, destinationPath: `/utilisation/${report.id}` });
  return { id: String(updated._id), status: updated.status };
}

export async function uploadInstitutionReportEvidence(params: {
  req: Request; reportId: string; category: ImpactEvidenceCategory; donorVisible: boolean;
}) {
  const userId = params.req.user?.id;
  if (!userId) throw new AppError('Authentication required', 401);
  const context = await requireApprovedInstitutionContext(userId);
  const report = await reportOrThrow(params.reportId);
  if (String(report.institutionId) !== context.institutionId) throw new AppError('Report belongs to another institution', 403, 'UTILISATION_ACCESS_DENIED');
  if (!['SUBMITTED', 'NEEDS_INFORMATION'].includes(report.status)) throw new AppError('Evidence can only be added to an active report', 409, 'INVALID_UTILISATION_TRANSITION');
  const stored = await validateAndStoreImpactEvidence({ req: params.req, category: params.category, institutionId: context.institutionId, reportId: String(report._id), donorVisible: params.donorVisible });
  try {
    const evidence = await ImpactEvidenceModel.create(stored);
    await UtilisationReportModel.updateOne({ _id: report._id, institutionId: context.institutionObjectId }, { $addToSet: { evidenceIds: evidence._id } });
    return safeEvidence(evidence.toObject() as unknown as Record<string, unknown>);
  } catch (error) {
    const { deleteImpactEvidenceBinary } = await import('./i-impacttrack-upload');
    await deleteImpactEvidenceBinary({ storageKey: stored.storageKey, gridFsFileId: stored.gridFsFileId });
    throw error;
  }
}

export async function getAdminUtilisationQueue(filters: {
  status?: string; institutionId?: string; from?: Date; to?: Date;
}) {
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  else query.status = { $in: ['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'ESCALATED'] };
  if (filters.institutionId) query.institutionId = validId(filters.institutionId, 'institution');
  if (filters.from || filters.to) query.createdAt = { ...(filters.from ? { $gte: filters.from } : {}), ...(filters.to ? { $lte: filters.to } : {}) };
  const [reports, statusCounts] = await Promise.all([
    UtilisationReportModel.find(query).sort({ createdAt: -1 }).limit(300).lean(),
    UtilisationReportModel.aggregate([{ $match: { status: { $in: ['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'ESCALATED'] } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  const institutionIds = [...new Set(reports.map((item) => String(item.institutionId)))].map((item) => new Types.ObjectId(item));
  const institutions = await Institution.find({ _id: { $in: institutionIds } }).select('name').lean();
  const names = new Map(institutions.map((item) => [String(item._id), item.name]));
  return {
    counts: Object.fromEntries(statusCounts.map((item) => [item._id, item.count])),
    reports: reports.map((item) => ({
      id: String(item._id), institutionId: String(item.institutionId), institutionName: names.get(String(item.institutionId)) ?? 'Institution',
      reportDate: item.reportDate, createdAt: item.createdAt, status: item.status,
      verificationLevel: item.verificationLevel, quantities: item.quantities,
      riskFlags: item.reviewFlags, location: item.location,
    })),
  };
}

export async function getAdminUtilisationDetail(reportId: string) {
  const report = await reportOrThrow(reportId);
  const [institution, evidence, history, assignments, corrections] = await Promise.all([
    Institution.findById(report.institutionId).select('name institutionType address verificationStatus').lean(),
    ImpactEvidenceModel.find({ reportId: report._id }).lean(),
    ImpactAuditModel.find({ $or: [{ entityType: 'REPORT', entityId: report._id }, { reportId: report._id }] }).sort({ createdAt: 1 }).lean(),
    VerificationAssignmentModel.find({ reportId: report._id }).sort({ createdAt: -1 }).lean(),
    UtilisationCorrectionModel.find({ sourceReportId: report._id }).sort({ createdAt: 1 }).lean(),
  ]);
  const donations = await Donation.find({ _id: { $in: report.allocations.map((line) => line.contributionId) } }).select('_id itemName needTitle unit receivedQuantity donorName').lean();
  const donationMap = new Map(donations.map((item) => [String(item._id), item]));
  const ledger = await ContributionStockLedgerModel.find({ reportId: report._id }).sort({ createdAt: 1 }).lean();
  return {
    report: report.toObject(),
    institution: institution ? { id: String(institution._id), name: institution.name, institutionType: institution.institutionType, verificationStatus: institution.verificationStatus } : null,
    allocations: report.allocations.map((line) => {
      const donation = donationMap.get(String(line.contributionId));
      return { contributionId: String(line.contributionId), itemName: donation?.itemName ?? donation?.needTitle ?? 'Contribution', unit: donation?.unit, receivedQuantity: donation?.receivedQuantity, quantities: { utilized: line.utilized, damaged: line.damaged, transferred: line.transferred, unaccounted: line.unaccounted, inStock: line.inStock }, reservedQuantity: line.reservedQuantity };
    }),
    evidence: evidence.map((item) => safeEvidence(item as unknown as Record<string, unknown>)),
    history: history.map((event) => ({ actorRole: event.actorRole, action: event.action, fromValue: event.fromValue, toValue: event.toValue, remarks: event.remarks, createdAt: event.createdAt })),
    ledger: ledger.map((item) => ({ transactionType: item.transactionType, quantity: item.quantity, explanation: item.explanation, destination: item.destination, createdAt: item.createdAt })),
    assignments: assignments.map((item) => ({ id: String(item._id), status: item.status, activePartnerId: String(item.activePartnerId), backupPartnerId: item.backupPartnerId ? String(item.backupPartnerId) : null, scheduledDate: item.scheduledDate, inspectionMethod: item.inspectionMethod, findings: item.findings, inspectedDetails: item.inspectedDetails, discrepancy: item.discrepancy, recommendation: item.recommendation })),
    corrections: corrections.map((item) => ({ id: String(item._id), explanation: item.explanation, quantities: item.quantities, createdAt: item.createdAt })),
  };
}

export async function reviewUtilisationReport(params: {
  reportId: string; adminId: string; action: 'APPROVE' | 'REJECT' | 'REQUEST_CLARIFICATION' | 'ESCALATE'; remarks?: string; donorVisibleEvidenceIds?: string[];
}) {
  const report = await reportOrThrow(params.reportId);
  const from = report.status;
  if (!['SUBMITTED', 'NEEDS_INFORMATION'].includes(from)) throw new AppError('Report cannot be reviewed from its current status', 409, 'INVALID_UTILISATION_TRANSITION');
  if (params.action === 'APPROVE') {
    const evidenceIds = (params.donorVisibleEvidenceIds ?? []).map((value) => validId(value, 'evidence'));
    if (evidenceIds.some((evidenceId) => !report.evidenceIds.some((id) => id.equals(evidenceId)))) throw new AppError('Evidence is not attached to this report', 400, 'INVALID_EVIDENCE_REFERENCE');
    if (evidenceIds.length) await ImpactEvidenceModel.updateMany({ _id: { $in: evidenceIds }, reportId: report._id }, { $set: { donorVisible: true } });
    await transitionUtilisationReportAccountingStatus(params.reportId, 'APPROVED', params.adminId);
  } else if (params.action === 'REJECT') {
    await transitionUtilisationReportAccountingStatus(params.reportId, 'REJECTED', params.adminId);
  } else {
    const next = params.action === 'ESCALATE' ? 'ESCALATED' : 'NEEDS_INFORMATION';
    const update: Record<string, unknown> = { status: next };
    if (next === 'NEEDS_INFORMATION') update.clarificationRequest = params.remarks;
    if (next === 'ESCALATED') update.$setOnInsert = undefined;
    const set: Record<string, unknown> = { ...update };
    if (next === 'ESCALATED') delete set.$setOnInsert;
    const updateDoc: Record<string, unknown> = { $set: set };
    if (next === 'ESCALATED') updateDoc.$addToSet = { reviewFlags: 'ADMIN_ESCALATED' };
    const changed = await UtilisationReportModel.updateOne({ _id: report._id, status: from }, updateDoc);
    if (changed.modifiedCount !== 1) throw new AppError('Report was updated concurrently', 409, 'INVALID_UTILISATION_TRANSITION');
  }
  await audit({ entityType: 'REPORT', entityId: report._id, reportId: report._id, actorUserId: params.adminId, actorRole: 'ADMIN', action: params.action, fromValue: from, toValue: params.action === 'APPROVE' || params.action === 'REJECT' ? params.action === 'APPROVE' ? 'APPROVED' : 'REJECTED' : params.action === 'ESCALATE' ? 'ESCALATED' : 'NEEDS_INFORMATION', remarks: params.remarks });
  await notifyInstitutionRepresentatives(report.institutionId, (recipientUserId) => ({
    eventKey: `utilisation-review:${report.id}:${params.action}:${recipientUserId}`,
    eventType: params.action === 'REQUEST_CLARIFICATION' ? 'UTILISATION_CLARIFICATION_REQUESTED' : 'UTILISATION_REPORT_REVIEWED',
    toastType: params.action === 'REJECT' ? 'WARNING' : 'INFO',
    title: params.action === 'REQUEST_CLARIFICATION' ? 'Utilisation clarification requested' : `Utilisation report ${params.action.toLowerCase()}`,
    message: params.remarks?.slice(0, 300) || `Report status changed to ${params.action.toLowerCase()}.`,
    relatedContributionId: report.allocations[0]?.contributionId,
    destinationPath: `/institution/impacttrack/reports/${report.id}`,
  }));
  return { id: report.id, action: params.action };
}

export async function createCorrectionRecord(params: { reportId: string; adminId: string; explanation: string; quantities: Record<string, number> }) {
  const source = await reportOrThrow(params.reportId);
  if (source.status !== 'APPROVED') throw new AppError('Only an approved report can be corrected', 409, 'INVALID_CORRECTION_SOURCE');
  const correction = await UtilisationCorrectionModel.create({ sourceReportId: source._id, institutionId: source.institutionId, adminUserId: validId(params.adminId, 'admin'), explanation: params.explanation, quantities: params.quantities });
  await audit({ entityType: 'REPORT', entityId: source._id, reportId: source._id, actorUserId: params.adminId, actorRole: 'ADMIN', action: 'CORRECTION_RECORDED', fromValue: source.status, toValue: source.status, remarks: params.explanation, metadata: { correctionId: String(correction._id), quantities: params.quantities } });
  return { correctionId: String(correction._id), sourceReportId: String(source._id), recordedAt: correction.createdAt };
}

export async function listVerificationPartners() {
  const partners = await VerificationPartnerModel.find().sort({ createdAt: -1 }).lean();
  return partners.map((partner) => ({ id: String(partner._id), organisationName: partner.organisationName, address: partner.address, registrationDetails: partner.registrationDetails, representativeUserId: String(partner.representativeUserId), representativeName: partner.representativeName, representativeContact: partner.representativeContact, serviceAreas: partner.serviceAreas, conflictDeclaration: partner.conflictDeclaration, evidenceIds: partner.evidenceIds.map(String), status: partner.status, reviewRemarks: partner.reviewRemarks, isActive: partner.isActive, createdAt: partner.createdAt }));
}

export async function uploadPartnerApplicationEvidence(req: Request, category: ImpactEvidenceCategory) {
  if (!req.user?.id) throw new AppError('Authentication required', 401);
  if (!['PARTNER_REGISTRATION', 'PARTNER_IDENTITY'].includes(category)) throw new AppError('Invalid partner document category', 400, 'INVALID_EVIDENCE_CATEGORY');
  const stored = await validateAndStoreImpactEvidence({ req, category });
  try {
    const evidence = await ImpactEvidenceModel.create(stored);
    return safeEvidence(evidence.toObject() as unknown as Record<string, unknown>);
  } catch (error) {
    const { deleteImpactEvidenceBinary } = await import('./i-impacttrack-upload');
    await deleteImpactEvidenceBinary({ storageKey: stored.storageKey, gridFsFileId: stored.gridFsFileId });
    throw error;
  }
}

export async function applyAsVerificationPartner(userId: string, input: {
  organisationName: string; address: string; registrationDetails?: string; representativeName: string; representativeContact: string; serviceAreas: string[]; conflictDeclaration: string; evidenceIds: string[];
}, actorRole = 'DONOR') {
  const existing = await VerificationPartnerModel.findOne({ representativeUserId: validId(userId, 'user') });
  if (existing) throw new AppError('A partner application already exists for this account', 409, 'PARTNER_APPLICATION_EXISTS');
  const evidenceIds = input.evidenceIds.map((value) => validId(value, 'evidence'));
  const evidence = await ImpactEvidenceModel.find({ _id: { $in: evidenceIds }, uploaderUserId: validId(userId, 'user'), category: { $in: ['PARTNER_REGISTRATION', 'PARTNER_IDENTITY'] }, partnerId: null });
  if (evidence.length !== evidenceIds.length) throw new AppError('Partner documents must be uploaded by this applicant', 403, 'PARTNER_EVIDENCE_ACCESS_DENIED');
  const partner = await VerificationPartnerModel.create({ ...input, representativeUserId: validId(userId, 'user'), evidenceIds, status: 'PENDING_REVIEW', isActive: true });
  await ImpactEvidenceModel.updateMany({ _id: { $in: evidenceIds } }, { $set: { partnerId: partner._id } });
  await audit({ entityType: 'PARTNER', entityId: partner._id, actorUserId: userId, actorRole, action: 'APPLICATION_SUBMITTED', toValue: 'PENDING_REVIEW' });
  return { id: String(partner._id), status: partner.status, organisationName: partner.organisationName };
}

export async function getMyVerificationPartner(userId: string) {
  const partner = await VerificationPartnerModel.findOne({ representativeUserId: validId(userId, 'user') });
  if (!partner) return null;
  return { id: String(partner._id), organisationName: partner.organisationName, status: partner.status, isActive: partner.isActive, reviewRemarks: partner.reviewRemarks };
}

export async function reviewVerificationPartner(params: { partnerId: string; adminId: string; action: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REACTIVATE'; remarks: string }) {
  const partner = await VerificationPartnerModel.findById(validId(params.partnerId, 'partner'));
  if (!partner) throw new AppError('Verification partner not found', 404, 'PARTNER_NOT_FOUND');
  const nextStatus = params.action === 'APPROVE' ? 'APPROVED' : params.action === 'REJECT' ? 'REJECTED' : params.action === 'SUSPEND' ? 'SUSPENDED' : 'APPROVED';
  const active = params.action !== 'SUSPEND' && params.action !== 'REJECT';
  const from = partner.status;
  partner.status = nextStatus;
  partner.isActive = active;
  partner.reviewRemarks = params.remarks;
  partner.reviewedByUserId = validId(params.adminId, 'admin');
  partner.reviewedAt = new Date();
  await partner.save();
  await audit({ entityType: 'PARTNER', entityId: partner._id, actorUserId: params.adminId, actorRole: 'ADMIN', action: params.action, fromValue: from, toValue: nextStatus, remarks: params.remarks });
  return { id: String(partner._id), status: partner.status, isActive: partner.isActive };
}

async function approvedPartner(partnerId: string) {
  const partner = await VerificationPartnerModel.findOne({ _id: validId(partnerId, 'partner'), status: 'APPROVED', isActive: true });
  if (!partner) throw new AppError('Only approved active partners may receive assignments', 403, 'PARTNER_NOT_APPROVED');
  return partner;
}

async function assertNoPartnerConflict(partnerUserId: Types.ObjectId, institutionId: Types.ObjectId, contributionIds: Types.ObjectId[]) {
  const [institution, donorContribution] = await Promise.all([
    Institution.findOne({ _id: institutionId, representatives: partnerUserId }).select('_id').lean(),
    Donation.findOne({ _id: { $in: contributionIds }, donorId: partnerUserId }).select('_id').lean(),
  ]);
  if (institution || donorContribution) throw new AppError('Selected partner has a conflict of interest for this report', 409, 'PARTNER_CONFLICT_OF_INTEREST');
}

export async function assignVerificationPartner(params: { reportId: string; adminId: string; primaryPartnerId: string; backupPartnerId?: string; scheduledDate?: Date; instructions: string }) {
  const report = await reportOrThrow(params.reportId);
  if (!['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED', 'ESCALATED'].includes(report.status)) throw new AppError('This report is not eligible for independent verification', 409, 'INVALID_ASSIGNMENT_REPORT');
  const primary = await approvedPartner(params.primaryPartnerId);
  const backup = params.backupPartnerId ? await approvedPartner(params.backupPartnerId) : null;
  if (backup && backup.id === primary.id) throw new AppError('Primary and backup partners must differ', 400, 'DUPLICATE_PARTNER_ASSIGNMENT');
  const contributionIds = report.allocations.map((line) => line.contributionId);
  await assertNoPartnerConflict(primary.representativeUserId, report.institutionId, contributionIds);
  if (backup) await assertNoPartnerConflict(backup.representativeUserId, report.institutionId, contributionIds);
  const activeAssignments = await VerificationAssignmentModel.find({ reportId: report._id, status: { $in: ['OFFERED', 'ACCEPTED', 'REASSIGNED'] } });
  for (const previous of activeAssignments) {
    const previousStatus = previous.status;
    previous.status = 'CANCELLED';
    await previous.save();
    await audit({ entityType: 'ASSIGNMENT', entityId: previous._id, reportId: report._id, actorUserId: params.adminId, actorRole: 'ADMIN', action: 'REASSIGNED', fromValue: previousStatus, toValue: 'CANCELLED', remarks: 'Replaced by a new verification assignment.' });
  }
  const assignment = await VerificationAssignmentModel.create({
    reportId: report._id, institutionId: report.institutionId, primaryPartnerId: primary._id,
    backupPartnerId: backup?._id ?? null, activePartnerId: primary._id, createdByAdminId: validId(params.adminId, 'admin'),
    status: 'OFFERED', scheduledDate: params.scheduledDate ?? null, instructions: params.instructions,
    evidenceIds: [],
  });
  await audit({ entityType: 'ASSIGNMENT', entityId: assignment._id, reportId: report._id, actorUserId: params.adminId, actorRole: 'ADMIN', action: 'ASSIGNED', toValue: 'OFFERED', metadata: { partnerId: String(primary._id), backupPartnerId: backup ? String(backup._id) : null } });
  await createNotificationSafe({ recipientUserId: primary.representativeUserId, eventKey: `impact-assignment:${assignment.id}:offered`, eventType: 'UTILISATION_PARTNER_ASSIGNED', toastType: 'INFO', title: 'New verification assignment', message: 'A report has been assigned to your organisation.', relatedRequestId: report._id, destinationPath: '/verification-partner/assignments' });
  return { assignmentId: String(assignment._id), status: assignment.status };
}

async function requireApprovedPartnerForUser(userId: string) {
  const partner = await VerificationPartnerModel.findOne({ representativeUserId: validId(userId, 'user'), status: 'APPROVED', isActive: true });
  if (!partner) throw new AppError('An approved active verification partner application is required', 403, 'PARTNER_NOT_APPROVED');
  return partner;
}

export async function listMyVerificationAssignments(userId: string) {
  const partner = await requireApprovedPartnerForUser(userId);
  const assignments = await VerificationAssignmentModel.find({ activePartnerId: partner._id, status: { $in: ['OFFERED', 'ACCEPTED', 'REASSIGNED', 'FINDINGS_SUBMITTED'] } }).sort({ scheduledDate: 1, createdAt: -1 }).lean();
  return assignments.map((assignment) => ({ id: String(assignment._id), reportId: String(assignment.reportId), status: assignment.status, scheduledDate: assignment.scheduledDate, instructions: assignment.instructions, createdAt: assignment.createdAt }));
}

export async function decideVerificationAssignment(params: { userId: string; actorRole?: string; assignmentId: string; action: 'ACCEPT' | 'DECLINE'; reason?: string }) {
  const partner = await requireApprovedPartnerForUser(params.userId);
  const assignment = await VerificationAssignmentModel.findOne({ _id: validId(params.assignmentId, 'assignment'), activePartnerId: partner._id, status: { $in: ['OFFERED', 'REASSIGNED'] } });
  if (!assignment) throw new AppError('Assignment is unavailable to this approved partner', 403, 'ASSIGNMENT_ACCESS_DENIED');
  const from = assignment.status;
  if (params.action === 'ACCEPT') assignment.status = 'ACCEPTED';
  else { assignment.status = 'DECLINED'; assignment.declinedReason = params.reason ?? null; }
  await assignment.save();
  await audit({ entityType: 'ASSIGNMENT', entityId: assignment._id, reportId: assignment.reportId, actorUserId: params.userId, actorRole: params.actorRole ?? 'DONOR', action: params.action, fromValue: from, toValue: assignment.status, remarks: params.reason });
  if (params.action === 'DECLINE' && assignment.backupPartnerId) {
    const backup = await VerificationPartnerModel.findById(assignment.backupPartnerId);
    if (backup?.status === 'APPROVED' && backup.isActive) {
      assignment.activePartnerId = backup._id;
      assignment.status = 'REASSIGNED';
      await assignment.save();
      await audit({ entityType: 'ASSIGNMENT', entityId: assignment._id, reportId: assignment.reportId, actorUserId: params.userId, actorRole: 'SYSTEM', action: 'BACKUP_OFFERED', fromValue: 'DECLINED', toValue: 'REASSIGNED' });
      await createNotificationSafe({ recipientUserId: backup.representativeUserId, eventKey: `impact-assignment:${assignment.id}:backup`, eventType: 'UTILISATION_PARTNER_ASSIGNED', toastType: 'INFO', title: 'Backup verification assignment', message: 'A primary partner declined; the backup assignment is offered to you.', relatedRequestId: assignment.reportId, destinationPath: '/verification-partner/assignments' });
      return { status: assignment.status };
    }
  }
  if (params.action === 'DECLINE') {
    await notifyAdmins({ eventKey: `impact-assignment-declined:${assignment.id}`, eventType: 'UTILISATION_FINDINGS_SUBMITTED', title: 'Verification partner unavailable', message: 'An assigned partner declined and no active backup accepted automatically.', reportId: assignment.reportId, destinationPath: `/utilisation/${assignment.reportId}` });
  }
  return { status: assignment.status };
}

export async function submitVerificationFindings(params: { userId: string; actorRole?: string; assignmentId: string; input: { inspectionMethod: 'REMOTE' | 'PHYSICAL'; findings: string; inspectedDetails?: string; discrepancy?: string; recommendation: 'SUPPORTS_CLAIM' | 'PARTIAL_SUPPORT' | 'DOES_NOT_SUPPORT' } }) {
  const partner = await requireApprovedPartnerForUser(params.userId);
  const assignment = await VerificationAssignmentModel.findOne({ _id: validId(params.assignmentId, 'assignment'), activePartnerId: partner._id, status: 'ACCEPTED' });
  if (!assignment) throw new AppError('Accepted assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
  assignment.inspectionMethod = params.input.inspectionMethod;
  assignment.findings = params.input.findings;
  assignment.inspectedDetails = params.input.inspectionMethod === 'PHYSICAL' ? params.input.inspectedDetails ?? null : null;
  assignment.discrepancy = params.input.discrepancy ?? null;
  assignment.recommendation = params.input.recommendation;
  assignment.status = 'FINDINGS_SUBMITTED';
  assignment.submittedAt = new Date();
  await assignment.save();
  await audit({ entityType: 'ASSIGNMENT', entityId: assignment._id, reportId: assignment.reportId, actorUserId: params.userId, actorRole: params.actorRole ?? 'DONOR', action: 'FINDINGS_SUBMITTED', fromValue: 'ACCEPTED', toValue: 'FINDINGS_SUBMITTED', metadata: { inspectionMethod: assignment.inspectionMethod, inspectedDetails: assignment.inspectedDetails } });
  await notifyAdmins({ eventKey: `impact-findings:${assignment.id}`, eventType: 'UTILISATION_FINDINGS_SUBMITTED', title: 'Verification findings submitted', message: `A partner submitted ${assignment.inspectionMethod?.toLowerCase()} verification findings.`, reportId: assignment.reportId, destinationPath: `/utilisation/${assignment.reportId}` });
  await notifyInstitutionRepresentatives(assignment.institutionId, (recipientUserId) => ({ eventKey: `impact-findings-inst:${assignment.id}:${recipientUserId}`, eventType: 'UTILISATION_FINDINGS_SUBMITTED', toastType: 'INFO', title: 'Independent findings submitted', message: 'An independent partner submitted findings for an assigned report.', relatedContributionId: undefined, destinationPath: `/institution/impacttrack/reports/${assignment.reportId}` }));
  return { id: String(assignment._id), status: assignment.status, inspectionMethod: assignment.inspectionMethod };
}

export async function reviewVerificationFindings(params: { assignmentId: string; adminId: string; remarks: string }) {
  const assignment = await VerificationAssignmentModel.findOne({ _id: validId(params.assignmentId, 'assignment'), status: 'FINDINGS_SUBMITTED' });
  if (!assignment) throw new AppError('Submitted findings not found', 404, 'FINDINGS_NOT_FOUND');
  const report = await reportOrThrow(String(assignment.reportId));
  assignment.status = 'COMPLETED';
  assignment.reviewedByAdminId = validId(params.adminId, 'admin');
  assignment.reviewedAt = new Date();
  await assignment.save();
  const nextLevel = assignment.inspectionMethod === 'PHYSICAL' ? 'PHYSICALLY_VERIFIED' : 'INDEPENDENTLY_CORROBORATED';
  report.verificationLevel = nextLevel;
  await report.save();
  await audit({ entityType: 'ASSIGNMENT', entityId: assignment._id, reportId: report._id, actorUserId: params.adminId, actorRole: 'ADMIN', action: 'FINDINGS_REVIEWED', fromValue: 'FINDINGS_SUBMITTED', toValue: 'COMPLETED', remarks: params.remarks, metadata: { verificationLevel: nextLevel, inspectionMethod: assignment.inspectionMethod, inspectedDetails: assignment.inspectedDetails } });
  const contributionIds = report.allocations.map((line) => line.contributionId);
  const donorIds = await Donation.find({ _id: { $in: contributionIds } }).distinct('donorId');
  await Promise.all(donorIds.map((donorId) => createNotificationSafe({ recipientUserId: String(donorId), eventKey: `impact-independent:${report.id}:${String(donorId)}`, eventType: 'UTILISATION_REPORT_REVIEWED', toastType: 'SUCCESS', title: 'Independent verification completed', message: `Report reached ${nextLevel.replace(/_/g, ' ').toLowerCase()}.`, relatedRequestId: report._id, destinationPath: `/donor?tab=giving&donationId=${contributionIds[0]}` })));
  return { assignmentId: String(assignment._id), verificationLevel: nextLevel };
}

export async function uploadPartnerFindingEvidence(params: { req: Request; assignmentId: string; category: ImpactEvidenceCategory }) {
  const partner = await requireApprovedPartnerForUser(params.req.user?.id ?? '');
  const assignment = await VerificationAssignmentModel.findOne({ _id: validId(params.assignmentId, 'assignment'), activePartnerId: partner._id, status: 'ACCEPTED' });
  if (!assignment) throw new AppError('Accepted assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
  const stored = await validateAndStoreImpactEvidence({ req: params.req, category: params.category, institutionId: String(assignment.institutionId), reportId: String(assignment.reportId), partnerId: String(partner._id) });
  try {
    const evidence = await ImpactEvidenceModel.create(stored);
    await VerificationAssignmentModel.updateOne({ _id: assignment._id, activePartnerId: partner._id }, { $addToSet: { evidenceIds: evidence._id } });
    await UtilisationReportModel.updateOne({ _id: assignment.reportId }, { $addToSet: { evidenceIds: evidence._id } });
    return safeEvidence(evidence.toObject() as unknown as Record<string, unknown>);
  } catch (error) {
    const { deleteImpactEvidenceBinary } = await import('./i-impacttrack-upload');
    await deleteImpactEvidenceBinary({ storageKey: stored.storageKey, gridFsFileId: stored.gridFsFileId });
    throw error;
  }
}

export async function getDonorUtilisationForDonation(userId: string, donationId: string) {
  const donation = await Donation.findOne({ _id: validId(donationId, 'donation'), donorId: validId(userId, 'user') }).lean();
  if (!donation) throw new AppError('Donation not found', 404, 'DONATION_NOT_FOUND');
  const reports = await UtilisationReportModel.find({ 'allocations.contributionId': donation._id, status: { $in: ['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'ESCALATED'] } }).sort({ createdAt: -1 }).lean();
  const entries = await Promise.all(reports.map(async (report) => {
    const allocation = report.allocations.find((line) => line.contributionId.equals(donation._id));
    if (!allocation) return null;
    return {
      id: String(report._id), reportDate: report.reportDate, location: report.location,
      description: report.description, status: report.status, verificationLevel: report.verificationLevel,
      quantities: { utilized: allocation.utilized, damaged: allocation.damaged, transferred: allocation.transferred, unaccounted: allocation.unaccounted, inStock: allocation.inStock },
      riskFlags: report.reviewFlags, clarificationRequest: report.status === 'NEEDS_INFORMATION' ? 'Additional information was requested.' : null,
      evidence: await awaitEvidenceForDonor(report._id),
    };
  }));
  const filtered = entries.filter(Boolean);
  return {
    contribution: { id: String(donation._id), quantity: donation.quantity, receivedQuantity: donation.receivedQuantity, unit: donation.unit, institutionName: donation.institutionName },
    stock: { available: Math.max(0, Number(((donation.receivedQuantity ?? 0) - (donation.utilisationReservedQuantity ?? 0) - (donation.utilisationConsumedQuantity ?? 0)).toFixed(2))), reserved: donation.utilisationReservedQuantity ?? 0, consumed: donation.utilisationConsumedQuantity ?? 0 },
    reports: filtered,
  };
}

async function awaitEvidenceForDonor(reportId: Types.ObjectId) {
  const files = await ImpactEvidenceModel.find({ reportId, donorVisible: true }).select('-storageKey -gridFsFileId').lean();
  return files.map((file) => safeEvidence(file as unknown as Record<string, unknown>));
}

export async function raiseDonorUtilisationConcern(params: { userId: string; donationId: string; reportId?: string; description: string }) {
  const donation = await Donation.findOne({ _id: validId(params.donationId, 'donation'), donorId: validId(params.userId, 'user') });
  if (!donation) throw new AppError('Donation not found', 404, 'DONATION_NOT_FOUND');
  let report = null;
  if (params.reportId) {
    report = await UtilisationReportModel.findOne({ _id: validId(params.reportId, 'report'), 'allocations.contributionId': donation._id });
    if (!report) throw new AppError('Report is not associated with this contribution', 404, 'UTILISATION_REPORT_NOT_FOUND');
  }
  const concern = await DonorConcernModel.create({ donationId: donation._id, reportId: report?._id ?? null, institutionId: donation.institutionId, donorUserId: validId(params.userId, 'user'), description: params.description, status: 'OPEN' });
  if (report) await UtilisationReportModel.updateOne({ _id: report._id }, { $addToSet: { reviewFlags: 'DONOR_CONCERN' } });
  await audit({ entityType: 'CONCERN', entityId: concern._id, reportId: report?._id ?? null, actorUserId: params.userId, actorRole: 'DONOR', action: 'CONCERN_SUBMITTED', toValue: 'OPEN', remarks: params.description });
  await notifyAdmins({ eventKey: `impact-concern:${concern.id}`, eventType: 'UTILISATION_CONCERN_SUBMITTED', title: 'Donor raised an ImpactTrack concern', message: 'A donor submitted a concern about reported utilisation.', reportId: report?._id, destinationPath: '/utilisation?tab=concerns' });
  return { id: String(concern._id), status: concern.status };
}

export async function listDonorConcerns(userId: string) {
  const items = await DonorConcernModel.find({ donorUserId: validId(userId, 'user') }).sort({ createdAt: -1 }).lean();
  return items.map((item) => ({ id: String(item._id), donationId: String(item.donationId), reportId: item.reportId ? String(item.reportId) : null, description: item.description, status: item.status, resolution: item.resolution, createdAt: item.createdAt }));
}

export async function listAdminDonorConcerns() {
  const concerns = await DonorConcernModel.find().sort({ createdAt: -1 }).limit(300).lean();
  return concerns.map((item) => ({ id: String(item._id), donationId: String(item.donationId), reportId: item.reportId ? String(item.reportId) : null, institutionId: String(item.institutionId), donorUserId: String(item.donorUserId), description: item.description, status: item.status, resolution: item.resolution, createdAt: item.createdAt }));
}

export async function reviewDonorConcern(params: { concernId: string; adminId: string; status: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED'; resolution: string }) {
  const concern = await DonorConcernModel.findById(validId(params.concernId, 'concern'));
  if (!concern) throw new AppError('Concern not found', 404, 'CONCERN_NOT_FOUND');
  const from = concern.status;
  concern.status = params.status;
  concern.resolution = params.resolution;
  concern.reviewedByAdminId = validId(params.adminId, 'admin');
  await concern.save();
  await audit({ entityType: 'CONCERN', entityId: concern._id, reportId: concern.reportId, actorUserId: params.adminId, actorRole: 'ADMIN', action: 'CONCERN_REVIEWED', fromValue: from, toValue: params.status, remarks: params.resolution });
  await createNotificationSafe({ recipientUserId: concern.donorUserId, eventKey: `impact-concern-update:${concern.id}:${params.status}`, eventType: 'UTILISATION_CONCERN_UPDATED', toastType: 'INFO', title: 'ImpactTrack concern updated', message: `Your concern is ${params.status.toLowerCase().replace(/_/g, ' ')}.`, relatedContributionId: concern.donationId, destinationPath: `/donor?tab=giving&donationId=${concern.donationId}` });
  return { id: String(concern._id), status: concern.status };
}

export async function getAuthorizedImpactEvidence(params: { evidenceId: string; userId: string; role: string }) {
  const evidence = await ImpactEvidenceModel.findById(validId(params.evidenceId, 'evidence')).select('+storageKey +gridFsFileId');
  if (!evidence) throw new AppError('Evidence not found', 404, 'EVIDENCE_NOT_FOUND');
  let authorized = params.role === 'ADMIN';
  if (!authorized && String(evidence.uploaderUserId) === params.userId) authorized = true;
  if (!authorized && params.role === 'INSTITUTION_REPRESENTATIVE' && evidence.institutionId) {
    const context = await requireApprovedInstitutionContext(params.userId);
    authorized = String(evidence.institutionId) === context.institutionId;
  }
  if (!authorized && ['DONOR', 'COMMUNITY_REPRESENTATIVE'].includes(params.role) && evidence.donorVisible && evidence.reportId) {
    const report = await UtilisationReportModel.findOne({ _id: evidence.reportId, status: 'APPROVED' }).select('allocations').lean();
    if (report) authorized = Boolean(await Donation.findOne({ _id: { $in: report.allocations.map((line) => line.contributionId) }, donorId: validId(params.userId, 'user') }).select('_id').lean());
  }
  if (!authorized && ['DONOR', 'COMMUNITY_REPRESENTATIVE'].includes(params.role)) {
    authorized = Boolean(await DonationImpactUpdateModel.exists({ evidenceId: evidence._id, donorId: validId(params.userId, 'user'), status: 'SENT' }));
  }
  if (!authorized && evidence.partnerId) {
    const partner = await VerificationPartnerModel.findOne({ _id: evidence.partnerId, representativeUserId: validId(params.userId, 'user'), status: 'APPROVED', isActive: true }).select('_id').lean();
    authorized = Boolean(partner);
  }
  if (!authorized && evidence.reportId && ['DONOR', 'COMMUNITY_REPRESENTATIVE'].includes(params.role)) {
    const assignedPartner = await VerificationAssignmentModel.findOne({ reportId: evidence.reportId, activePartnerId: { $exists: true }, status: { $in: ['OFFERED', 'ACCEPTED', 'REASSIGNED', 'FINDINGS_SUBMITTED', 'COMPLETED'] } }).lean();
    if (assignedPartner) {
      const partner = await VerificationPartnerModel.findOne({ _id: assignedPartner.activePartnerId, representativeUserId: validId(params.userId, 'user'), status: 'APPROVED', isActive: true }).select('_id').lean();
      authorized = Boolean(partner);
    }
  }
  if (!authorized) throw new AppError('You do not have access to this private evidence', 403, 'EVIDENCE_ACCESS_DENIED');
  const { readPrivateBinaryBuffer } = await import('../../services/privateDocumentStorage.service');
  const buffer = await readPrivateBinaryBuffer({ storageKey: evidence.storageKey, gridFsFileId: evidence.gridFsFileId });
  return { buffer, mimeType: evidence.mimeType, originalFileName: evidence.originalFileName };
}
