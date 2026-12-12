import crypto from 'crypto';
import fs from 'node:fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { InstitutionDocumentModel } from '../features/institution/i-institution-document.model';
import { resolvePrivateStorageDirectory } from '../features/institution/i-institution-storage';
import {
  CHECKLIST_VERSION,
  ChecklistItemDefinition,
  getChecklistForInstitutionType,
} from '../data/checklists';
import { AppError } from '../middleware/error.middleware';
import {
  StoredEvidenceFile,
  deleteStoredEvidenceFile,
  resolvePrivateEvidencePath,
} from '../middleware/evidenceUpload.middleware';
import type { StoredPrivateDocument } from '../middleware/upload.middleware';
import { FieldOfficerMeta } from '../features/admin/a-inspection.models';
import { FieldOfficerProfile } from '../models/fieldOfficerProfile.model';
import {
  ChecklistResult,
  EvidenceCategory,
  IChecklistResponseItem,
  InspectionAssignment,
  InspectionEvidence,
  InspectionReport,
  InspectionVisit,
} from '../models/inspection.model';
import { Institution, InstitutionType } from '../models/institution.model';
import { User } from '../models/user.model';
import { toSafeUser } from './auth.service';
import { issueAndSendVerificationEmail } from './emailVerification.service';
import {
  canExecuteModelMethod,
  syncInstitutionVerificationTrackingFromCanonical,
} from './canonicalVerification.service';
import { notifyInstitutionRepresentatives } from '../features/notifications/notification.service';
import type { FieldOfficerRegisterInput } from '../validators/fieldOfficerAuth.validator';
import {
  checkPrivateBinaryExists,
  openPrivateBinaryForDelivery,
  type ResolvedPrivateBinary,
} from './privateDocumentStorage.service';

interface RawInstitutionDoc {
  _id: Types.ObjectId;
  name: string;
  institutionType: InstitutionType;
  registrationNumber?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity?: number;
  address?: {
    street?: string;
    city?: string;
    district?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  location?: {
    area?: string;
  };
  representatives?: Types.ObjectId[];
  representativeProfile?: {
    userId?: Types.ObjectId;
    designation?: string;
    contactPhone?: string;
  };
  documents?: Array<{
    documentId?: Types.ObjectId | string;
    category?: string;
    originalFileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    storageKey?: string;
    uploadedAt?: Date;
  }>;
  verificationStatus: string;
}

function formatAddressText(inst: RawInstitutionDoc): string {
  const addr = inst.address ?? {};
  return [
    addr.street,
    addr.city,
    addr.district && addr.district !== addr.city ? addr.district : undefined,
    addr.state,
    addr.postalCode,
    addr.country,
  ]
    .filter(Boolean)
    .join(', ');
}

async function loadInstitutionSnapshotData(institutionId: Types.ObjectId) {
  const inst = (await Institution.findById(institutionId).lean()) as RawInstitutionDoc | null;
  if (!inst) {
    throw new AppError('Linked institution record not found', 404);
  }

  let representativeName: string | undefined;
  const repUserId = inst.representativeProfile?.userId ?? inst.representatives?.[0];
  if (repUserId) {
    const repUser = await User.findById(repUserId).select('name email phone').lean();
    if (repUser) {
      representativeName = repUser.name;
    }
  }

  const docMetaMap = new Map<string, { storageKey?: string; gridFsFileId?: string }>();
  const docIdsForLookup = (inst.documents ?? [])
    .map((d) => d.documentId?.toString())
    .filter((id): id is string => Boolean(id && Types.ObjectId.isValid(id)));

  if (
    docIdsForLookup.length > 0 &&
    canExecuteModelMethod(InstitutionDocumentModel, 'find')
  ) {
    try {
      const records = await InstitutionDocumentModel.find({
        _id: { $in: docIdsForLookup.map((id) => new Types.ObjectId(id)) },
      })
        .select('+storageKey +gridFsFileId')
        .lean();
      for (const rec of records) {
        docMetaMap.set(rec._id.toString(), {
          storageKey: rec.storageKey,
          gridFsFileId: (rec as { gridFsFileId?: string }).gridFsFileId,
        });
      }
    } catch {
      // Fallback safely to embedded storageKey when mocked without find()
    }
  }

  const submittedDocuments = await Promise.all(
    (inst.documents ?? []).map(async (doc, idx) => {
      const docId = (doc.documentId ?? `doc-${idx + 1}`).toString();
      const recMeta = docMetaMap.get(docId);
      const storageKey = doc.storageKey ?? recMeta?.storageKey;
      const gridFsFileId = recMeta?.gridFsFileId;
      let fileAvailable = false;
      if (storageKey || gridFsFileId) {
        try {
          fileAvailable = await checkPrivateBinaryExists({
            gridFsFileId,
            storageKey,
            extraLocalRoots: [resolvePrivateStorageDirectory()],
          });
        } catch {
          fileAvailable = false;
        }
      }
      return {
        documentId: docId,
        category: doc.category ?? 'DOCUMENT',
        originalFileName: doc.originalFileName ?? `document-${idx + 1}`,
        mimeType: doc.mimeType ?? 'application/octet-stream',
        sizeBytes: doc.sizeBytes ?? 0,
        uploadedAt: doc.uploadedAt,
        fileAvailable,
      };
    })
  );

  return {
    raw: inst,
    dto: {
      id: inst._id.toString(),
      name: inst.name,
      institutionType: inst.institutionType,
      registrationNumber: inst.registrationNumber,
      description: inst.description,
      residentCapacity: inst.residentCapacity,
      contactEmail: inst.contactEmail,
      contactPhone: inst.contactPhone,
      address: inst.address ?? {},
      addressText: formatAddressText(inst),
      location: inst.location ?? {},
      representativeName,
      representativeDesignation: inst.representativeProfile?.designation,
      representativePhone: inst.representativeProfile?.contactPhone ?? inst.contactPhone,
      submittedDocuments,
      verificationStatus: inst.verificationStatus,
    },
  };
}

function getRegisteredValueForItem(
  def: ChecklistItemDefinition,
  inst: ReturnType<typeof Object> & {
    name: string;
    registrationNumber?: string;
    addressText: string;
    representativeName?: string;
    representativeDesignation?: string;
    residentCapacity?: number;
    institutionType: string;
  }
): string | undefined {
  switch (def.registeredFieldKey) {
    case 'name':
      return inst.name;
    case 'registrationNumber':
      return inst.registrationNumber || 'Not provided';
    case 'addressText':
      return inst.addressText;
    case 'representative':
      return inst.representativeName
        ? `${inst.representativeName}${inst.representativeDesignation ? ` (${inst.representativeDesignation})` : ''}`
        : 'Not specified';
    case 'residentCapacity':
      return inst.residentCapacity !== undefined ? String(inst.residentCapacity) : 'Not specified';
    default:
      return undefined;
  }
}

function buildInitialChecklistResponses(
  defs: ChecklistItemDefinition[],
  instDto: Parameters<typeof getRegisteredValueForItem>[1]
): IChecklistResponseItem[] {
  return defs.map((def) => ({
    itemId: def.itemId,
    sectionKey: def.sectionKey,
    scope: def.scope,
    label: def.label,
    registeredValue: getRegisteredValueForItem(def, instDto),
    observedValue: '',
    result: 'NOT_APPLICABLE' as ChecklistResult,
    remarks: '',
    evidenceIds: [],
  }));
}

async function assertOfficerOwnsAssignment(assignmentId: string, officerId: string) {
  if (!Types.ObjectId.isValid(assignmentId)) {
    throw new AppError('Invalid assignment identifier', 400);
  }
  const assignment = await InspectionAssignment.findById(assignmentId);
  if (!assignment) {
    throw new AppError('Inspection assignment not found', 404);
  }
  if (assignment.officerId.toString() !== officerId) {
    throw new AppError('You do not have access to this inspection assignment', 403);
  }
  return assignment;
}

async function assertOfficerOwnsVisit(visitId: string, officerId: string) {
  if (!Types.ObjectId.isValid(visitId)) {
    throw new AppError('Invalid visit identifier', 400);
  }
  const visit = await InspectionVisit.findById(visitId);
  if (!visit) {
    throw new AppError('Inspection visit not found', 404);
  }
  if (visit.officerId.toString() !== officerId) {
    throw new AppError('You do not have access to this inspection visit', 403);
  }
  return visit;
}

export async function getOfficerDashboard(officerId: string) {
  const officer = await User.findById(officerId).select('name email phone role').lean();
  if (!officer) {
    throw new AppError('Officer profile not found', 404);
  }

  const assignments = await InspectionAssignment.find({ officerId })
    .sort({ scheduledDate: 1 })
    .lean();

  const reports = await InspectionReport.find({ officerId })
    .sort({ submittedAt: -1 })
    .limit(5)
    .lean();

  const totalCompletedReports = await InspectionReport.countDocuments({ officerId });

  const institutionIds = [...new Set(assignments.map((a) => a.institutionId.toString()))];
  const institutions = await Institution.find({ _id: { $in: institutionIds } })
    .select('name institutionType address verificationStatus')
    .lean();
  const instMap = new Map(institutions.map((i) => [i._id.toString(), i]));

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const enrichedAssignments = assignments.map((a) => {
    const inst = instMap.get(a.institutionId.toString());
    const scheduledDate = a.scheduledDate ?? a.scheduledAt;
    const req = a.rescheduleRequest
      ? {
          requestedByRole:
            a.rescheduleRequest.requestedByRole ??
            ('VERIFICATION_OFFICER' as const),
          requestedDate: a.rescheduleRequest.requestedDate,
          requestedTime: a.rescheduleRequest.requestedTime,
          reason: a.rescheduleRequest.reason,
          requestedAt: a.rescheduleRequest.requestedAt,
          status:
            a.rescheduleRequest.status ??
            (a.status === 'RESCHEDULE_REQUESTED' ? 'PENDING' : 'RESOLVED'),
          resolvedAt: a.rescheduleRequest.resolvedAt,
          resolvedNote: a.rescheduleRequest.resolvedNote,
        }
      : undefined;
    return {
      id: a._id.toString(),
      institutionId: a.institutionId.toString(),
      institutionName: inst?.name ?? 'Unknown Institution',
      institutionType: inst?.institutionType ?? 'ORPHANAGE',
      addressText: inst?.address
        ? [inst.address.city, inst.address.state].filter(Boolean).join(', ')
        : '',
      visitNumber: a.visitNumber ?? 1,
      visitPurpose: a.visitPurpose ?? 'INITIAL_VERIFICATION',
      scheduledDate,
      scheduledTimeSlot: a.scheduledTimeSlot,
      status: a.status,
      rescheduleRequest: req,
    };
  });

  const todaysSchedule = enrichedAssignments.filter((a) => {
    if (!a.scheduledDate) return false;
    const d = new Date(a.scheduledDate);
    if (Number.isNaN(d.getTime())) return false;
    return d >= todayStart && d <= todayEnd && a.status !== 'COMPLETED' && a.status !== 'CANCELLED';
  });

  const pendingRescheduleRequests = enrichedAssignments.filter(
    (a) =>
      a.status !== 'COMPLETED' &&
      a.status !== 'CANCELLED' &&
      (a.status === 'RESCHEDULE_REQUESTED' ||
        a.rescheduleRequest?.status === 'PENDING')
  );

  return {
    officer: {
      id: officer._id.toString(),
      name: officer.name,
      email: officer.email,
      phone: officer.phone,
      role: officer.role,
    },
    stats: {
      assigned: assignments.filter((a) => a.status !== 'CANCELLED').length,
      scheduled: assignments.filter((a) =>
        ['SCHEDULED', 'PENDING', 'ASSIGNED'].includes(a.status)
      ).length,
      inProgress: assignments.filter((a) => a.status === 'IN_PROGRESS').length,
      completedReports: totalCompletedReports,
    },
    todaysSchedule,
    pendingRescheduleRequests,
    recentAssignments: enrichedAssignments.slice(0, 5),
    recentReports: reports.map((r) => ({
      id: r._id.toString(),
      reportCode: r.reportCode,
      institutionName: r.institutionSnapshot.name,
      overallOutcome: r.overallOutcome,
      submittedAt: r.submittedAt,
    })),
  };
}

export async function listOfficerAssignments(
  officerId: string,
  filters: { search?: string; status?: string }
) {
  const query: Record<string, unknown> = { officerId };
  if (filters.status === 'COMPLETED' || filters.status === 'CANCELLED') {
    return [];
  }
  if (filters.status && filters.status !== 'ALL') {
    if (filters.status === 'PENDING') {
      query.status = {
        $in: ['PENDING', 'ASSIGNED', 'RESCHEDULE_REQUESTED', 'REINSPECTION_REQUESTED'],
      };
    } else {
      query.status = filters.status;
    }
  } else {
    query.status = { $nin: ['COMPLETED', 'CANCELLED'] };
  }

  const assignments = await InspectionAssignment.find(query)
    .sort({ scheduledDate: 1, scheduledAt: 1, createdAt: -1 })
    .lean();

  const institutionIds = [...new Set(assignments.map((a) => a.institutionId.toString()))];
  const institutions = await Institution.find({ _id: { $in: institutionIds } })
    .select('name institutionType address verificationStatus registrationNumber')
    .lean();
  const instMap = new Map(institutions.map((i) => [i._id.toString(), i]));

  const visitMap = new Map<string, string>();
  const visits = await InspectionVisit.find({
    assignmentId: { $in: assignments.map((a) => a._id) },
  })
    .select('_id assignmentId status')
    .lean();
  for (const v of visits) {
    visitMap.set(v.assignmentId.toString(), v._id.toString());
  }

  const searchLower = filters.search?.trim().toLowerCase() ?? '';

  return assignments
    .map((a) => {
      const inst = instMap.get(a.institutionId.toString()) as RawInstitutionDoc | undefined;
      return {
        id: a._id.toString(),
        institutionId: a.institutionId.toString(),
        institutionName: inst?.name ?? 'Unknown Institution',
        institutionType: inst?.institutionType ?? 'ORPHANAGE',
        registrationNumber: inst?.registrationNumber,
        addressText: inst ? formatAddressText(inst) : '',
        verificationStatus: inst?.verificationStatus ?? 'PENDING',
        visitNumber: a.visitNumber ?? 1,
        visitPurpose: a.visitPurpose ?? 'INITIAL_VERIFICATION',
        scheduledDate: a.scheduledDate ?? a.scheduledAt,
        scheduledTimeSlot: a.scheduledTimeSlot,
        status: a.status,
        rescheduleRequest: a.rescheduleRequest
          ? {
              requestedByRole:
                a.rescheduleRequest.requestedByRole ?? 'VERIFICATION_OFFICER',
              requestedDate: a.rescheduleRequest.requestedDate,
              requestedTime: a.rescheduleRequest.requestedTime,
              reason: a.rescheduleRequest.reason,
              requestedAt: a.rescheduleRequest.requestedAt,
              status:
                a.rescheduleRequest.status ??
                (a.status === 'RESCHEDULE_REQUESTED' ? 'PENDING' : 'RESOLVED'),
              resolvedAt: a.rescheduleRequest.resolvedAt,
              resolvedNote: a.rescheduleRequest.resolvedNote,
            }
          : undefined,
        activeVisitId: visitMap.get(a._id.toString()) ?? null,
      };
    })
    .filter((item) =>
      searchLower
        ? item.institutionName.toLowerCase().includes(searchLower) ||
          item.addressText.toLowerCase().includes(searchLower)
        : true
    );
}

export async function getAssignmentDetailsForOfficer(
  assignmentId: string,
  officerId: string
) {
  const assignment = await assertOfficerOwnsAssignment(assignmentId, officerId);
  const { dto: institution } = await loadInstitutionSnapshotData(assignment.institutionId);
  const existingVisit = await InspectionVisit.findOne({ assignmentId: assignment._id }).lean();
  const existingReport = await InspectionReport.findOne({ assignmentId: assignment._id }).lean();

  return {
    assignment: {
      id: assignment._id.toString(),
      institutionId: assignment.institutionId.toString(),
      visitNumber: assignment.visitNumber ?? 1,
      visitPurpose: assignment.visitPurpose ?? 'INITIAL_VERIFICATION',
      scheduledDate: assignment.scheduledDate ?? assignment.scheduledAt,
      scheduledTimeSlot: assignment.scheduledTimeSlot,
      instructions: assignment.instructions ?? '',
      status: assignment.status,
      startedAt: assignment.startedAt,
      completedAt: assignment.completedAt,
      rescheduleRequest: assignment.rescheduleRequest,
    },
    institution,
    visitId: existingVisit?._id.toString() ?? null,
    visitStatus: existingVisit?.status ?? null,
    reportId: existingReport?._id.toString() ?? null,
  };
}

function resolveInstitutionDocumentFilePath(storageKey: string): string | null {
  const sanitizedKey = storageKey.replace(/^[\\/]+/, '');
  if (!sanitizedKey || sanitizedKey.includes('..')) {
    throw new AppError('Invalid document storage reference', 400);
  }

  const baseRoots = [
    resolvePrivateStorageDirectory(),
    env.PRIVATE_STORAGE_DIR,
    env.UPLOAD_DIR,
    path.resolve(process.cwd(), 'storage/private/institutions'),
    path.resolve(process.cwd(), 'storage/private'),
    path.resolve(process.cwd(), 'uploads/private'),
    path.resolve(__dirname, '../../storage/private/institutions'),
    path.resolve(__dirname, '../../../storage/private/institutions'),
  ].filter((root): root is string => Boolean(root));

  for (const root of baseRoots) {
    const resolvedRoot = path.resolve(root);
    const candidate = path.resolve(resolvedRoot, sanitizedKey);
    if (
      candidate !== resolvedRoot &&
      candidate.startsWith(`${resolvedRoot}${path.sep}`) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      return candidate;
    }
  }
  return null;
}

export async function getInstitutionDocumentForOfficer(
  assignmentId: string,
  documentId: string,
  officerId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  originalName: string;
}> {
  const assignment = await assertOfficerOwnsAssignment(assignmentId, officerId);
  const inst = (await Institution.findById(assignment.institutionId)
    .select('+documents')
    .lean()) as RawInstitutionDoc | null;

  if (!inst) {
    throw new AppError('Linked institution record not found', 404);
  }

  const embeddedMatch = (inst.documents ?? []).find(
    (d) => d.documentId?.toString() === documentId
  );

  let docRecord = Types.ObjectId.isValid(documentId)
    ? await InstitutionDocumentModel.findOne({
        _id: new Types.ObjectId(documentId),
        institutionId: assignment.institutionId,
      })
        .select('+storageKey +gridFsFileId')
        .lean()
    : null;

  if (
    !docRecord &&
    embeddedMatch?.documentId &&
    Types.ObjectId.isValid(String(embeddedMatch.documentId))
  ) {
    docRecord = await InstitutionDocumentModel.findById(
      String(embeddedMatch.documentId)
    )
      .select('+storageKey +gridFsFileId')
      .lean();
  }

  const storageKey = docRecord?.storageKey ?? embeddedMatch?.storageKey;
  const gridFsFileId = (docRecord as { gridFsFileId?: string } | null)?.gridFsFileId;
  const originalName =
    docRecord?.originalFileName ??
    embeddedMatch?.originalFileName ??
    'institution-document';

  if (!storageKey && !gridFsFileId) {
    throw new AppError('Document file reference is missing', 404, 'DOCUMENT_FILE_MISSING');
  }

  const binary = await openPrivateBinaryForDelivery({
    gridFsFileId,
    storageKey,
    originalFileName: originalName,
    extraLocalRoots: [resolvePrivateStorageDirectory()],
  });

  return {
    binary,
    mimeType:
      docRecord?.mimeType ??
      embeddedMatch?.mimeType ??
      'application/octet-stream',
    originalName,
  };
}

export async function startAssignedVisit(assignmentId: string, officerId: string) {
  const assignment = await assertOfficerOwnsAssignment(assignmentId, officerId);

  if (assignment.status === 'COMPLETED' || assignment.status === 'CANCELLED') {
    throw new AppError(`Cannot start an assignment with status ${assignment.status}`, 400);
  }

  const existingVisit = await InspectionVisit.findOne({ assignmentId: assignment._id });
  if (existingVisit) {
    if (assignment.status !== 'IN_PROGRESS') {
      const previousStatus = assignment.status;
      const now = existingVisit.startedAt ?? new Date();
      assignment.status = 'IN_PROGRESS';
      assignment.startedAt = assignment.startedAt ?? now;
      assignment.auditTrail.push({
        action: 'VISIT_STARTED',
        actorId: new Types.ObjectId(officerId),
        actorRole: 'VERIFICATION_OFFICER',
        previousStatus,
        newStatus: 'IN_PROGRESS',
        timestamp: now,
      });
      await assignment.save({ validateModifiedOnly: true });
      await syncInstitutionVerificationTrackingFromCanonical(assignment.institutionId);
    }
    return {
      assignmentStatus: assignment.status,
      visitId: existingVisit._id.toString(),
      institutionType: existingVisit.institutionType,
      startedAt: existingVisit.startedAt,
    };
  }

  const { dto: instDto } = await loadInstitutionSnapshotData(assignment.institutionId);
  const defs = getChecklistForInstitutionType(instDto.institutionType);
  const initialResponses = buildInitialChecklistResponses(defs, instDto);

  const now = new Date();
  const previousStatus = assignment.status;
  assignment.status = 'IN_PROGRESS';
  assignment.startedAt = assignment.startedAt ?? now;
  assignment.auditTrail.push({
    action: 'VISIT_STARTED',
    actorId: new Types.ObjectId(officerId),
    actorRole: 'VERIFICATION_OFFICER',
    previousStatus,
    newStatus: 'IN_PROGRESS',
    timestamp: now,
  });
  await assignment.save({ validateModifiedOnly: true });

  let visit;
  try {
    visit = await InspectionVisit.create({
      assignmentId: assignment._id,
      institutionId: assignment.institutionId,
      officerId: assignment.officerId,
      visitNumber: assignment.visitNumber ?? 1,
      institutionType: instDto.institutionType,
      checklistVersion: CHECKLIST_VERSION,
      checklistResponses: initialResponses,
      overallObservations: '',
      status: 'IN_PROGRESS',
      startedAt: now,
    });
  } catch (error) {
    if (isMongoDuplicateKeyError(error)) {
      const concurrentVisit = await InspectionVisit.findOne({ assignmentId: assignment._id });
      if (concurrentVisit) {
        return {
          assignmentStatus: assignment.status,
          visitId: concurrentVisit._id.toString(),
          institutionType: concurrentVisit.institutionType,
          startedAt: concurrentVisit.startedAt,
        };
      }
    }
    assignment.status = previousStatus;
    await assignment.save({ validateModifiedOnly: true }).catch(() => undefined);
    throw error;
  }

  await syncInstitutionVerificationTrackingFromCanonical(assignment.institutionId);

  await notifyInstitutionRepresentatives(assignment.institutionId, (uid) => ({
    eventKey: `visit-started:${visit._id.toString()}:${uid}`,
    eventType: 'VISIT_STARTED',
    toastType: 'INFO',
    title: 'Verification Visit Started',
    message: `Field verification officer has started the physical inspection for ${instDto.name}.`,
    relatedAssignmentId: assignment._id,
    relatedInstitutionId: assignment.institutionId,
    destinationPath: '/institution/pending',
  }));

  return {
    assignmentStatus: assignment.status,
    visitId: visit._id.toString(),
    institutionType: visit.institutionType,
    startedAt: visit.startedAt,
  };
}

export async function requestAssignmentReschedule(
  assignmentId: string,
  officerId: string,
  input: { requestedDate?: string; reason: string }
) {
  const assignment = await assertOfficerOwnsAssignment(assignmentId, officerId);
  if (assignment.status === 'COMPLETED' || assignment.status === 'CANCELLED') {
    throw new AppError('Cannot request reschedule for a completed or cancelled assignment', 400);
  }

  const now = new Date();
  const previousStatus = assignment.status;
  assignment.status = 'RESCHEDULE_REQUESTED';
  assignment.rescheduleRequest = {
    requestedDate: input.requestedDate,
    requestedByRole: 'VERIFICATION_OFFICER',
    reason: input.reason,
    requestedAt: now,
    status: 'PENDING',
  };
  assignment.auditTrail.push({
    action: 'RESCHEDULE_REQUESTED',
    actorId: new Types.ObjectId(officerId),
    actorRole: 'VERIFICATION_OFFICER',
    previousStatus,
    newStatus: 'RESCHEDULE_REQUESTED',
    note: input.reason,
    timestamp: now,
  });
  await assignment.save({ validateModifiedOnly: true });
  await syncInstitutionVerificationTrackingFromCanonical(assignment.institutionId);

  return {
    id: assignment._id.toString(),
    status: assignment.status,
    rescheduleRequest: assignment.rescheduleRequest,
  };
}

export async function getVisitWorkspace(visitId: string, officerId: string) {
  const visit = await assertOfficerOwnsVisit(visitId, officerId);
  const { dto: institution } = await loadInstitutionSnapshotData(visit.institutionId);
  const checklistDefinitions = getChecklistForInstitutionType(visit.institutionType);
  const evidence = await InspectionEvidence.find({ visitId: visit._id })
    .sort({ uploadedAt: -1 })
    .lean();
  const report = await InspectionReport.findOne({ visitId: visit._id }).lean();

  return {
    visit: {
      id: visit._id.toString(),
      assignmentId: visit.assignmentId.toString(),
      institutionId: visit.institutionId.toString(),
      visitNumber: visit.visitNumber,
      institutionType: visit.institutionType,
      checklistVersion: visit.checklistVersion,
      checklistResponses: visit.checklistResponses,
      overallObservations: visit.overallObservations,
      issuesIdentified: visit.issuesIdentified,
      clarificationRequirements: visit.clarificationRequirements,
      status: visit.status,
      startedAt: visit.startedAt,
      submittedAt: visit.submittedAt,
    },
    checklistDefinitions,
    institution,
    evidence: evidence.map((e) => ({
      id: e._id.toString(),
      category: e.category,
      description: e.description,
      originalName: e.originalName,
      mimeType: e.mimeType,
      sizeBytes: e.sizeBytes,
      uploadedAt: e.uploadedAt,
    })),
    reportId: report?._id.toString() ?? null,
  };
}

export async function saveVisitChecklist(
  visitId: string,
  officerId: string,
  payload: {
    checklistResponses: Array<{
      itemId: string;
      observedValue?: string;
      result: ChecklistResult;
      remarks?: string;
      evidenceIds?: string[];
    }>;
    overallObservations?: string;
    issuesIdentified?: string[];
    clarificationRequirements?: string[];
  }
) {
  const visit = await assertOfficerOwnsVisit(visitId, officerId);
  if (visit.status === 'SUBMITTED') {
    throw new AppError('Submitted inspection visits are locked and cannot be edited', 400);
  }

  const { dto: instDto } = await loadInstitutionSnapshotData(visit.institutionId);
  const defs = getChecklistForInstitutionType(visit.institutionType);
  const inputMap = new Map(payload.checklistResponses.map((r) => [r.itemId, r]));

  visit.checklistResponses = defs.map((def) => {
    const incoming = inputMap.get(def.itemId);
    const existing = visit.checklistResponses.find((r) => r.itemId === def.itemId);
    return {
      itemId: def.itemId,
      sectionKey: def.sectionKey,
      scope: def.scope,
      label: def.label,
      registeredValue: getRegisteredValueForItem(def, instDto),
      observedValue: incoming?.observedValue ?? existing?.observedValue ?? '',
      result: incoming?.result ?? existing?.result ?? 'NOT_APPLICABLE',
      remarks: incoming?.remarks ?? existing?.remarks ?? '',
      evidenceIds: incoming?.evidenceIds ?? existing?.evidenceIds ?? [],
    };
  });

  if (payload.overallObservations !== undefined) {
    visit.overallObservations = payload.overallObservations;
  }
  if (payload.issuesIdentified !== undefined) {
    visit.issuesIdentified = payload.issuesIdentified;
  }
  if (payload.clarificationRequirements !== undefined) {
    visit.clarificationRequirements = payload.clarificationRequirements;
  }

  await visit.save();
  return visit.checklistResponses;
}

export async function addVisitEvidence(
  visitId: string,
  officerId: string,
  file: StoredEvidenceFile,
  meta: { category: EvidenceCategory; description: string }
) {
  const visit = await assertOfficerOwnsVisit(visitId, officerId);
  if (visit.status === 'SUBMITTED') {
    await deleteStoredEvidenceFile(file.storageKey);
    throw new AppError('Cannot upload evidence to a submitted inspection visit', 400);
  }

  const evidence = await InspectionEvidence.create({
    visitId: visit._id,
    assignmentId: visit.assignmentId,
    institutionId: visit.institutionId,
    officerId: visit.officerId,
    category: meta.category,
    description: meta.description,
    originalName: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    storageKey: file.storageKey,
    uploadedAt: new Date(),
  });

  return {
    id: evidence._id.toString(),
    category: evidence.category,
    description: evidence.description,
    originalName: evidence.originalName,
    mimeType: evidence.mimeType,
    sizeBytes: evidence.sizeBytes,
    uploadedAt: evidence.uploadedAt,
  };
}

export async function removeVisitEvidence(
  visitId: string,
  evidenceId: string,
  officerId: string
) {
  const visit = await assertOfficerOwnsVisit(visitId, officerId);
  if (visit.status === 'SUBMITTED') {
    throw new AppError('Cannot remove evidence from a submitted inspection visit', 400);
  }
  if (!Types.ObjectId.isValid(evidenceId)) {
    throw new AppError('Invalid evidence identifier', 400);
  }

  const evidence = await InspectionEvidence.findOne({
    _id: evidenceId,
    visitId: visit._id,
    officerId: visit.officerId,
  }).select('+storageKey');

  if (!evidence) {
    throw new AppError('Evidence item not found', 404);
  }

  await deleteStoredEvidenceFile(evidence.storageKey);
  await InspectionEvidence.deleteOne({ _id: evidence._id });
}

export async function getEvidenceFileForOfficer(
  visitId: string,
  evidenceId: string,
  officerId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  originalName: string;
}> {
  await assertOfficerOwnsVisit(visitId, officerId);
  if (!Types.ObjectId.isValid(evidenceId)) {
    throw new AppError('Invalid evidence identifier', 400);
  }

  const evidence = await InspectionEvidence.findOne({
    _id: evidenceId,
    visitId,
  }).select('+storageKey');

  if (!evidence) {
    throw new AppError('Evidence item not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    storageKey: evidence.storageKey,
    originalFileName: evidence.originalName,
    extraLocalRoots: [path.resolve(env.UPLOAD_DIR, 'inspection-evidence')],
  });

  return {
    binary,
    mimeType: evidence.mimeType,
    originalName: evidence.originalName,
  };
}

export async function submitInspectionVisitReport(
  visitId: string,
  officerId: string,
  payload: {
    overallObservations: string;
    issuesIdentified?: string[];
    clarificationRequirements?: string[];
  }
) {
  const visit = await assertOfficerOwnsVisit(visitId, officerId);
  if (visit.status === 'SUBMITTED') {
    throw new AppError('This inspection visit report has already been submitted', 409);
  }

  const defs = getChecklistForInstitutionType(visit.institutionType);
  const responseMap = new Map(visit.checklistResponses.map((r) => [r.itemId, r]));

  for (const def of defs) {
    const resp = responseMap.get(def.itemId);
    const hasObservation = Boolean(resp?.observedValue?.trim());
    const hasExplicitNa =
      resp?.result === 'NOT_APPLICABLE' &&
      (resp?.observedValue === 'Not Applicable' || Boolean(resp?.remarks?.trim()));
    if (def.required && (!resp || (!hasObservation && !hasExplicitNa))) {
      throw new AppError(
        `Required checklist observation missing for: ${def.label}`,
        400
      );
    }
  }

  const assignment = await assertOfficerOwnsAssignment(
    visit.assignmentId.toString(),
    officerId
  );
  const { dto: instDto } = await loadInstitutionSnapshotData(visit.institutionId);
  const officer = await User.findById(officerId).select('name email phone').lean();
  if (!officer) {
    throw new AppError('Authenticated officer record not found', 404);
  }

  const evidence = await InspectionEvidence.find({ visitId: visit._id }).lean();

  const commonFindings = visit.checklistResponses.filter((r) => r.scope === 'COMMON');
  const categoryFindings = visit.checklistResponses.filter(
    (r) => r.scope === 'INSTITUTION_SPECIFIC'
  );

  let verified = 0;
  let notVerified = 0;
  let needsClarification = 0;
  let notApplicable = 0;
  for (const item of visit.checklistResponses) {
    if (item.result === 'VERIFIED') verified++;
    else if (item.result === 'NOT_VERIFIED') notVerified++;
    else if (item.result === 'NEEDS_CLARIFICATION') needsClarification++;
    else notApplicable++;
  }

  const issues = payload.issuesIdentified ?? visit.issuesIdentified ?? [];
  const clarifications =
    payload.clarificationRequirements ?? visit.clarificationRequirements ?? [];

  const hasIssues =
    notVerified > 0 ||
    needsClarification > 0 ||
    issues.length > 0 ||
    clarifications.length > 0;

  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  const reportCode = `HRD-INSP-${datePart}-${randomPart}`;

  const report = await InspectionReport.create({
    reportCode,
    visitId: visit._id,
    assignmentId: assignment._id,
    institutionId: visit.institutionId,
    officerId: visit.officerId,
    visitNumber: visit.visitNumber,
    institutionSnapshot: {
      name: instDto.name,
      institutionType: instDto.institutionType,
      registrationNumber: instDto.registrationNumber,
      description: instDto.description,
      residentCapacity: instDto.residentCapacity,
      contactEmail: instDto.contactEmail,
      contactPhone: instDto.contactPhone,
      addressText: instDto.addressText,
      representativeName: instDto.representativeName,
      representativeDesignation: instDto.representativeDesignation,
      submittedDocuments: instDto.submittedDocuments.map((d) => ({
        documentId: d.documentId,
        category: d.category,
        originalFileName: d.originalFileName,
      })),
    },
    officerSnapshot: {
      name: officer.name,
      email: officer.email,
      phone: officer.phone,
    },
    checklistVersion: visit.checklistVersion,
    commonFindings,
    categoryFindings,
    summaryCounts: {
      verified,
      notVerified,
      needsClarification,
      notApplicable,
      total: visit.checklistResponses.length,
    },
    issuesIdentified: issues,
    clarificationRequirements: clarifications,
    overallSummary:
      payload.overallObservations?.trim() ||
      'No additional observations recorded.',
    evidenceReferences: evidence.map((e) => ({
      evidenceId: e._id.toString(),
      category: e.category,
      description: e.description,
      originalName: e.originalName,
      uploadedAt: e.uploadedAt,
    })),
    overallOutcome: hasIssues ? 'ISSUES_FOUND' : 'COMPLIANT',
    adminReviewStatus: 'PENDING_ADMIN_REVIEW',
    startedAt: visit.startedAt,
    submittedAt: now,
  });

  visit.overallObservations = payload.overallObservations;
  visit.issuesIdentified = issues;
  visit.clarificationRequirements = clarifications;
  visit.status = 'SUBMITTED';
  visit.submittedAt = now;
  await visit.save();

  const prevAssignmentStatus = assignment.status;
  assignment.status = 'COMPLETED';
  assignment.completedAt = now;
  assignment.auditTrail.push({
    action: 'REPORT_SUBMITTED',
    actorId: new Types.ObjectId(officerId),
    actorRole: 'VERIFICATION_OFFICER',
    previousStatus: prevAssignmentStatus,
    newStatus: 'COMPLETED',
    note: `Submitted report ${reportCode}`,
    timestamp: now,
  });
  await assignment.save({ validateModifiedOnly: true });
  await syncInstitutionVerificationTrackingFromCanonical(assignment.institutionId);

  await notifyInstitutionRepresentatives(assignment.institutionId, (uid) => ({
    eventKey: `inspection-report-submitted:${report._id.toString()}:${uid}`,
    eventType: 'INSPECTION_REPORT_SUBMITTED',
    toastType: 'SUCCESS',
    title: 'Inspection Report Submitted',
    message: `Field verification report (${report.reportCode}) for ${instDto.name} has been submitted for Admin review.`,
    relatedAssignmentId: assignment._id,
    relatedInstitutionId: assignment.institutionId,
    destinationPath: '/institution/pending',
  }));

  return {
    id: report._id.toString(),
    reportCode: report.reportCode,
    overallOutcome: report.overallOutcome,
    submittedAt: report.submittedAt,
  };
}

export async function listOfficerInspectionHistory(
  officerId: string,
  outcomeFilter?: string
) {
  const query: Record<string, unknown> = { officerId };
  if (outcomeFilter === 'COMPLIANT' || outcomeFilter === 'ISSUES_FOUND') {
    query.overallOutcome = outcomeFilter;
  }

  const reports = await InspectionReport.find(query)
    .sort({ submittedAt: -1 })
    .lean();

  return reports.map((r) => ({
    id: r._id.toString(),
    reportCode: r.reportCode,
    visitId: r.visitId.toString(),
    assignmentId: r.assignmentId.toString(),
    institutionId: r.institutionId.toString(),
    institutionName: r.institutionSnapshot.name,
    institutionType: r.institutionSnapshot.institutionType,
    visitNumber: r.visitNumber,
    overallOutcome: r.overallOutcome,
    adminReviewStatus: r.adminReviewStatus,
    summaryCounts: r.summaryCounts,
    startedAt: r.startedAt,
    submittedAt: r.submittedAt,
  }));
}

export async function getReportDetailsForOfficer(
  reportId: string,
  officerId: string
) {
  if (!Types.ObjectId.isValid(reportId)) {
    throw new AppError('Invalid report identifier', 400);
  }
  const report = await InspectionReport.findById(reportId).lean();
  if (!report) {
    throw new AppError('Inspection report not found', 404);
  }
  if (report.officerId.toString() !== officerId) {
    throw new AppError('You do not have access to this inspection report', 403);
  }
  return {
    id: report._id.toString(),
    ...report,
  };
}

const BCRYPT_SALT_ROUNDS = 10;

function isMongoDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  );
}

export async function registerFieldOfficerProfile(
  input: FieldOfficerRegisterInput,
  docs: {
    qualificationCertificate: StoredPrivateDocument;
    experienceCertificate?: StoredPrivateDocument;
  }
) {
  const existingUser = await User.findOne({ email: input.email });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  let createdUserId: Types.ObjectId | null = null;
  try {
    const createdUser = await User.create({
      name: input.fullName,
      email: input.email,
      phone: input.phone,
      passwordHash,
      authProvider: 'LOCAL',
      role: 'VERIFICATION_OFFICER',
      isActive: true,
      emailVerified: false,
    });
    createdUserId = createdUser._id;

    const isExperienced = input.experienceType === 'EXPERIENCED';
    const createdProfile = await FieldOfficerProfile.create({
      userId: createdUser._id,
      fullName: input.fullName,
      dateOfBirth: new Date(input.dateOfBirth),
      phone: input.phone,
      address: {
        houseAndStreet: input.houseAndStreet,
        city: input.city,
        district: input.district,
        state: input.state,
        pinCode: input.pinCode,
      },
      qualification: {
        highestQualification: input.highestQualification,
        institutionName: input.institutionName,
        passingYear: input.passingYear,
      },
      experience: {
        experienceType: input.experienceType,
        totalYears: isExperienced ? input.totalYears : 0,
        previousOrganisation: isExperienced ? input.previousOrganisation : undefined,
        relevantExperienceSummary: isExperienced
          ? input.relevantExperienceSummary
          : undefined,
      },
      qualificationCertificateDocumentId: docs.qualificationCertificate.documentId,
      experienceCertificateDocumentId: docs.experienceCertificate?.documentId,
      qualificationCertificateDocument: docs.qualificationCertificate,
      experienceCertificateDocument: docs.experienceCertificate,
    });


    await issueAndSendVerificationEmail({
      userId: createdUser._id.toString(),
      email: createdUser.email,
      name: createdUser.name,
      role: createdUser.role,
    });

    return {
      user: toSafeUser(createdUser),
      profile: {
        id: createdProfile._id.toString(),
        fullName: createdProfile.fullName,
        dateOfBirth: createdProfile.dateOfBirth.toISOString(),
        phone: createdProfile.phone,
        address: createdProfile.address,
        qualification: createdProfile.qualification,
        experience: createdProfile.experience,
        qualificationCertificateDocumentId:
          createdProfile.qualificationCertificateDocumentId,
        experienceCertificateDocumentId:
          createdProfile.experienceCertificateDocumentId ?? null,
        createdAt: createdProfile.createdAt.toISOString(),
      },
    };
  } catch (error) {
    if (createdUserId) {
      await User.deleteOne({ _id: createdUserId }).catch(() => undefined);
    }
    if (isMongoDuplicateKeyError(error)) {
      throw new AppError('An account with this email already exists', 409);
    }
    throw error;
  }
}

export async function getFieldOfficerProfile(officerId: string) {
  if (!Types.ObjectId.isValid(officerId)) {
    throw new AppError('Invalid officer identifier', 401);
  }

  const officerObjId = new Types.ObjectId(officerId);
  const user = await User.findById(officerObjId)
    .select('name email phone role isActive createdAt')
    .lean();

  if (!user) {
    throw new AppError('Field Officer account not found', 404);
  }

  const [profile, meta, assignments, reports] = await Promise.all([
    canExecuteModelMethod(FieldOfficerProfile, 'findOne')
      ? FieldOfficerProfile.findOne({ userId: officerObjId })
          .select(
            '+qualificationCertificateDocument.storageKey +experienceCertificateDocument.storageKey'
          )
          .lean()
      : null,
    canExecuteModelMethod(FieldOfficerMeta, 'findOne')
      ? FieldOfficerMeta.findOne({ userId: officerObjId }).lean()
      : null,
    canExecuteModelMethod(InspectionAssignment, 'find')
      ? InspectionAssignment.find({ officerId: officerObjId })
          .select('status')
          .lean()
      : [],
    canExecuteModelMethod(InspectionReport, 'find')
      ? InspectionReport.find({ officerId: officerObjId })
          .select('overallOutcome')
          .lean()
      : [],
  ]);

  const checkDocAvailable = async (storageKey?: string) => {
    if (!storageKey) return false;
    try {
      return await checkPrivateBinaryExists({
        storageKey,
        extraLocalRoots: [env.UPLOAD_DIR],
      });
    } catch {
      return false;
    }
  };

  const [qualAvailable, expAvailable] = await Promise.all([
    checkDocAvailable(profile?.qualificationCertificateDocument?.storageKey),
    checkDocAvailable(profile?.experienceCertificateDocument?.storageKey),
  ]);

  const assignedRegion =
    meta?.assignedRegion ??
    (profile?.address
      ? [profile.address.city, profile.address.district, profile.address.state]
          .filter(Boolean)
          .join(', ')
      : null);

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: Boolean(user.isActive),
      createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
    },
    assignedRegion,
    profile: profile
      ? {
          id: profile._id.toString(),
          fullName: profile.fullName,
          dateOfBirth: profile.dateOfBirth
            ? new Date(profile.dateOfBirth).toISOString()
            : null,
          phone: profile.phone,
          address: profile.address,
          qualification: profile.qualification,
          experience: profile.experience,
          qualificationCertificate: profile.qualificationCertificateDocument
            ? {
                documentId: profile.qualificationCertificateDocument.documentId,
                originalName: profile.qualificationCertificateDocument.originalName,
                mimeType: profile.qualificationCertificateDocument.mimeType,
                sizeBytes: profile.qualificationCertificateDocument.sizeBytes,
                fileAvailable: qualAvailable,
              }
            : null,
          experienceCertificate: profile.experienceCertificateDocument
            ? {
                documentId: profile.experienceCertificateDocument.documentId,
                originalName: profile.experienceCertificateDocument.originalName,
                mimeType: profile.experienceCertificateDocument.mimeType,
                sizeBytes: profile.experienceCertificateDocument.sizeBytes,
                fileAvailable: expAvailable,
              }
            : null,
          createdAt: profile.createdAt
            ? new Date(profile.createdAt).toISOString()
            : null,
        }
      : null,
    stats: {
      assigned: assignments.filter((a) => a.status !== 'CANCELLED').length,
      scheduled: assignments.filter((a) =>
        ['SCHEDULED', 'PENDING', 'ASSIGNED'].includes(a.status)
      ).length,
      inProgress: assignments.filter((a) => a.status === 'IN_PROGRESS').length,
      completedReports: reports.length,
      compliantReports: reports.filter((r) => r.overallOutcome === 'COMPLIANT').length,
      issuesFoundReports: reports.filter((r) => r.overallOutcome === 'ISSUES_FOUND')
        .length,
    },
  };
}

export async function updateFieldOfficerProfile(
  officerId: string,
  input: {
    name?: string;
    phone?: string;
    address?: {
      houseAndStreet?: string;
      city?: string;
      district?: string;
      state?: string;
      pinCode?: string;
    };
  }
) {
  if (!Types.ObjectId.isValid(officerId)) {
    throw new AppError('Invalid officer identifier', 401);
  }

  const officerObjId = new Types.ObjectId(officerId);
  const userSet: Record<string, unknown> = {};
  if (input.name !== undefined) userSet.name = input.name.trim();
  if (input.phone !== undefined) userSet.phone = input.phone.trim();

  if (Object.keys(userSet).length > 0) {
    const updatedUser = await User.findByIdAndUpdate(
      officerObjId,
      { $set: userSet },
      { new: true, runValidators: true }
    );
    if (!updatedUser) {
      throw new AppError('Field Officer account not found', 404);
    }
  }

  if (canExecuteModelMethod(FieldOfficerProfile, 'findOneAndUpdate')) {
    const profileSet: Record<string, unknown> = {};
    if (input.name !== undefined) profileSet.fullName = input.name.trim();
    if (input.phone !== undefined) profileSet.phone = input.phone.trim();
    if (input.address) {
      if (input.address.houseAndStreet !== undefined) {
        profileSet['address.houseAndStreet'] = input.address.houseAndStreet.trim();
      }
      if (input.address.city !== undefined) {
        profileSet['address.city'] = input.address.city.trim();
      }
      if (input.address.district !== undefined) {
        profileSet['address.district'] = input.address.district.trim();
      }
      if (input.address.state !== undefined) {
        profileSet['address.state'] = input.address.state.trim();
      }
      if (input.address.pinCode !== undefined) {
        profileSet['address.pinCode'] = input.address.pinCode.trim();
      }
    }

    if (Object.keys(profileSet).length > 0) {
      await FieldOfficerProfile.findOneAndUpdate(
        { userId: officerObjId },
        { $set: profileSet },
        { runValidators: true }
      );
    }
  }

  return getFieldOfficerProfile(officerId);
}

export async function getFieldOfficerOwnDocument(
  officerId: string,
  documentId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  originalName: string;
}> {
  if (!Types.ObjectId.isValid(officerId)) {
    throw new AppError('Invalid officer identifier', 401);
  }

  const profile = await FieldOfficerProfile.findOne({
    userId: new Types.ObjectId(officerId),
  })
    .select(
      '+qualificationCertificateDocument.storageKey +experienceCertificateDocument.storageKey'
    )
    .lean();

  if (!profile) {
    throw new AppError('Field Officer profile record not found', 404);
  }

  const candidates = [
    profile.qualificationCertificateDocument,
    profile.experienceCertificateDocument,
  ].filter(Boolean);

  const matched = candidates.find((d) => d?.documentId === documentId);
  if (!matched || !matched.storageKey) {
    throw new AppError('Verification certificate document not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    storageKey: matched.storageKey,
    originalFileName: matched.originalName,
    extraLocalRoots: [env.UPLOAD_DIR],
  });

  return {
    binary,
    mimeType: matched.mimeType,
    originalName: matched.originalName,
  };
}
