import { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import {
  IInstitutionAttachedDocument,
  IInstitutionRepresentativeProfile,
  IInstitutionVerificationTracking,
  InspectionRecommendation,
  Institution,
  InstitutionType,
  VerificationStatus,
} from '../../models/institution.model';
import {
  InspectionAssignment,
  InspectionReport,
} from '../../models/inspection.model';
import { User, UserRole } from '../../models/user.model';
import {
  canExecuteModelMethod,
  loadCanonicalVerificationState,
  projectCanonicalVerificationTracking,
} from '../../services/canonicalVerification.service';
import {
  toSafeVerificationTracking,
} from './i-institution.service';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../notifications/notification.service';
import type {
  SafeInstitutionApplicationDto,
  SafeInstitutionDocumentDto,
  SafeVerificationTrackingDto,
} from './i-institution.types';

export interface SafeOfficerSummaryDto {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface ReviewerVerificationApplicationDto
  extends SafeInstitutionApplicationDto {
  internalReviewerNotes: string | null;
}

interface ReviewerRecord {
  _id?: { toString(): string };
  id?: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
}

interface InstitutionEntity {
  _id?: { toString(): string };
  id?: string;
  name: string;
  institutionType: InstitutionType;
  registrationNumber?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity?: number;
  address: {
    street: string;
    city: string;
    district?: string;
    state: string;
    postalCode: string;
    country: string;
  };
  representatives: Array<Types.ObjectId | string>;
  representativeProfile?: Partial<IInstitutionRepresentativeProfile>;
  documents?: IInstitutionAttachedDocument[];
  declarationAccepted?: boolean;
  verificationStatus: VerificationStatus;
  verificationTracking?: Partial<IInstitutionVerificationTracking>;
  rejectionReason?: string;
  submittedAt?: Date | string;
  isActive: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

function resolveId(record: { _id?: { toString(): string }; id?: string }): string {
  if (typeof record.id === 'string' && record.id.trim()) {
    return record.id;
  }
  return record._id ? record._id.toString() : '';
}

function toIso(value: Date | string | undefined): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

function toNullableIso(value: Date | string | undefined | null): string | null {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return null;
}

async function resolveUserNamesByIds(
  userIds: string[]
): Promise<Map<string, ReviewerRecord>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id) => Types.ObjectId.isValid(id)))
  ).map((id) => new Types.ObjectId(id));

  const map = new Map<string, ReviewerRecord>();
  if (uniqueIds.length === 0) {
    return map;
  }

  const users = (await User.find({ _id: { $in: uniqueIds } }).select(
    'name email phone role isActive'
  )) as ReviewerRecord[];

  for (const user of users) {
    const id = resolveId(user);
    if (id) {
      map.set(id, user);
    }
  }
  return map;
}

function mapReviewerApplicationDto(
  institution: InstitutionEntity,
  userMap: Map<string, ReviewerRecord>,
  projectedTracking?: Partial<IInstitutionVerificationTracking>
): ReviewerVerificationApplicationDto {
  const repUserIdRaw =
    institution.representativeProfile?.userId?.toString() ??
    institution.representatives?.[0]?.toString() ??
    '';
  const repUser = repUserIdRaw ? userMap.get(repUserIdRaw) : undefined;
  const effectiveTracking = projectedTracking ?? institution.verificationTracking;
  const officerIdRaw =
    effectiveTracking?.assignedOfficerId?.toString() ?? '';
  const officerUser = officerIdRaw ? userMap.get(officerIdRaw) : undefined;

  const docs: SafeInstitutionDocumentDto[] = Array.isArray(institution.documents)
    ? institution.documents.map((doc) => {
        const docId = doc.documentId.toString();
        return {
          id: docId,
          category: doc.category,
          originalFileName: doc.originalFileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          uploadedAt: toIso(doc.uploadedAt),
          contentPath: `/api/institutions/documents/${docId}/content`,
        };
      })
    : [];

  const tracking: SafeVerificationTrackingDto = toSafeVerificationTracking(
    effectiveTracking,
    officerUser?.name?.trim() || null
  );

  return {
    id: resolveId(institution),
    name: institution.name,
    institutionType: institution.institutionType,
    registrationNumber: institution.registrationNumber ?? null,
    description: institution.description,
    contactEmail: institution.contactEmail,
    contactPhone: institution.contactPhone,
    residentCapacity: institution.residentCapacity ?? null,
    address: {
      street: institution.address.street,
      district: institution.address.district ?? institution.address.city,
      state: institution.address.state,
      postalCode: institution.address.postalCode,
      country: institution.address.country || 'India',
    },
    representative: {
      userId: repUserIdRaw,
      fullName: repUser?.name?.trim() || 'Institution Representative',
      designation:
        institution.representativeProfile?.designation ??
        'Institution Representative',
      email: repUser?.email ?? institution.contactEmail,
      contactPhone:
        institution.representativeProfile?.contactPhone ??
        repUser?.phone ??
        institution.contactPhone,
    },
    documents: docs,
    declarationAccepted: Boolean(institution.declarationAccepted),
    verificationStatus: institution.verificationStatus,
    verificationTracking: tracking,
    rejectionReason:
      institution.verificationStatus === 'REJECTED'
        ? (institution.rejectionReason ?? null)
        : null,
    submittedAt: toNullableIso(institution.submittedAt ?? institution.createdAt),
    isActive: institution.isActive,
    createdAt: toIso(institution.createdAt),
    updatedAt: toIso(institution.updatedAt),
    internalReviewerNotes:
      institution.verificationTracking?.internalReviewerNotes?.trim() || null,
  };
}

async function hydrateReviewerApplications(
  institutions: InstitutionEntity[]
): Promise<ReviewerVerificationApplicationDto[]> {
  const trackingMap = new Map<string, Partial<IInstitutionVerificationTracking>>();
  const userIds: string[] = [];

  for (const inst of institutions) {
    const repId =
      inst.representativeProfile?.userId?.toString() ??
      inst.representatives?.[0]?.toString();
    if (repId) userIds.push(repId);

    const instIdRaw = resolveId(inst);
    let projected = inst.verificationTracking;
    if (Types.ObjectId.isValid(instIdRaw)) {
      const canonical = await loadCanonicalVerificationState(
        new Types.ObjectId(instIdRaw)
      );
      projected = projectCanonicalVerificationTracking({
        verificationStatus: inst.verificationStatus,
        existingTracking: inst.verificationTracking,
        institutionUpdatedAt: inst.updatedAt,
        canonical,
      });
    }
    if (instIdRaw && projected) {
      trackingMap.set(instIdRaw, projected);
    }

    const officerId = projected?.assignedOfficerId?.toString();
    if (officerId) userIds.push(officerId);
  }

  const userMap = await resolveUserNamesByIds(userIds);
  return institutions.map((inst) =>
    mapReviewerApplicationDto(inst, userMap, trackingMap.get(resolveId(inst)))
  );
}

async function loadActiveUserWithRole(
  userId: string,
  expectedRoles: UserRole[]
): Promise<ReviewerRecord> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }

  const user = (await User.findById(userId).select(
    'name email phone role isActive'
  )) as ReviewerRecord | null;

  if (!user || !user.isActive) {
    throw new AppError('Account is inactive or no longer exists', 401);
  }

  if (!expectedRoles.includes(user.role)) {
    throw new AppError('Insufficient permissions to perform this action', 403);
  }

  return user;
}

export async function listVerificationOfficers(
  adminUserId: string
): Promise<SafeOfficerSummaryDto[]> {
  await loadActiveUserWithRole(adminUserId, ['ADMIN']);

  const officers = (await User.find({
    role: 'VERIFICATION_OFFICER',
    isActive: true,
  })
    .sort({ name: 1 })
    .select('name email phone')) as ReviewerRecord[];

  return officers.map((officer) => ({
    id: resolveId(officer),
    name: officer.name,
    email: officer.email,
    phone: officer.phone,
  }));
}

export async function listVerificationApplicationsForAdmin(
  adminUserId: string,
  filters: {
    status: VerificationStatus | 'ALL';
    search?: string;
  }
): Promise<ReviewerVerificationApplicationDto[]> {
  await loadActiveUserWithRole(adminUserId, ['ADMIN']);

  const query: Record<string, unknown> = {
    isActive: true,
    verificationStatus:
      filters.status === 'ALL'
        ? { $ne: 'NOT_SUBMITTED' }
        : filters.status,
  };

  if (filters.search && filters.search.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$or = [
      { name: regex },
      { registrationNumber: regex },
      { 'address.district': regex },
      { 'address.state': regex },
      { contactEmail: regex },
    ];
  }

  const institutions = (await Institution.find(query)
    .select('+verificationTracking.internalReviewerNotes')
    .sort({ updatedAt: -1 })) as InstitutionEntity[];

  return hydrateReviewerApplications(institutions);
}

export async function listAssignedInstitutionsForOfficer(
  officerUserId: string
): Promise<ReviewerVerificationApplicationDto[]> {
  await loadActiveUserWithRole(officerUserId, ['VERIFICATION_OFFICER']);

  const officerObjectId = new Types.ObjectId(officerUserId);
  let canonicalInstIds: Types.ObjectId[] = [];
  if (canExecuteModelMethod(InspectionAssignment, 'find')) {
    const assignments = (await InspectionAssignment.find({
      officerId: officerObjectId,
      status: { $ne: 'CANCELLED' },
    })) as Array<{ institutionId?: Types.ObjectId }>;
    canonicalInstIds = assignments
      .map((a) => a.institutionId)
      .filter((id): id is Types.ObjectId => Boolean(id));
  }

  const filter: Record<string, unknown> =
    canonicalInstIds.length > 0
      ? {
          isActive: true,
          $or: [
            { _id: { $in: canonicalInstIds } },
            { 'verificationTracking.assignedOfficerId': officerObjectId },
          ],
        }
      : {
          isActive: true,
          'verificationTracking.assignedOfficerId': officerObjectId,
        };

  const institutions = (await Institution.find(filter)
    .select('+verificationTracking.internalReviewerNotes')
    .sort({ updatedAt: -1 })) as InstitutionEntity[];

  return hydrateReviewerApplications(institutions);
}

export async function getVerificationApplicationDetail(
  requesterId: string,
  requesterRole: UserRole,
  institutionId: string
): Promise<ReviewerVerificationApplicationDto> {
  await loadActiveUserWithRole(requesterId, ['ADMIN', 'VERIFICATION_OFFICER']);

  if (!Types.ObjectId.isValid(institutionId)) {
    throw new AppError('Invalid institution identifier', 400);
  }

  const institution = (await Institution.findOne({
    _id: new Types.ObjectId(institutionId),
    isActive: true,
  }).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!institution) {
    throw new AppError('Institution application not found', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (requesterRole === 'VERIFICATION_OFFICER') {
    const canonical = await loadCanonicalVerificationState(
      new Types.ObjectId(institutionId)
    );
    const assignedId =
      canonical.assignment && canonical.assignment.status !== 'CANCELLED'
        ? canonical.assignment.officerId?.toString()
        : institution.verificationTracking?.assignedOfficerId?.toString();
    if (!assignedId || assignedId !== requesterId) {
      throw new AppError(
        'You can only view institution applications assigned to you',
        403,
        'OFFICER_NOT_ASSIGNED'
      );
    }
  }

  const [hydrated] = await hydrateReviewerApplications([institution]);
  return hydrated;
}

export async function assignVerificationOfficer(
  adminUserId: string,
  input: {
    institutionId: string;
    officerId: string;
  }
): Promise<ReviewerVerificationApplicationDto> {
  await loadActiveUserWithRole(adminUserId, ['ADMIN']);

  const officer = (await User.findById(input.officerId).select(
    'name email phone role isActive'
  )) as ReviewerRecord | null;

  if (!officer || !officer.isActive || officer.role !== 'VERIFICATION_OFFICER') {
    throw new AppError(
      'Selected user is not an active verification officer',
      400,
      'INVALID_VERIFICATION_OFFICER'
    );
  }

  const institution = (await Institution.findOne({
    _id: new Types.ObjectId(input.institutionId),
    isActive: true,
  }).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!institution) {
    throw new AppError('Institution application not found', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (institution.verificationStatus === 'NOT_SUBMITTED') {
    throw new AppError(
      'Cannot assign a field officer before the application is submitted',
      409,
      'APPLICATION_NOT_SUBMITTED'
    );
  }

  if (institution.verificationStatus === 'APPROVED') {
    throw new AppError(
      'Institution is already approved and verified',
      409,
      'ALREADY_APPROVED'
    );
  }

  if (institution.verificationStatus === 'REJECTED') {
    throw new AppError(
      'Reopen or request reinspection before assigning an officer to a rejected application',
      409,
      'APPLICATION_REJECTED'
    );
  }

  const updated = (await Institution.findOneAndUpdate(
    { _id: new Types.ObjectId(input.institutionId), isActive: true },
    {
      $set: {
        verificationStatus: 'UNDER_REVIEW',
        'verificationTracking.assignedOfficerId': new Types.ObjectId(input.officerId),
        'verificationTracking.assignedByAdminId': new Types.ObjectId(adminUserId),
        'verificationTracking.assignedAt': new Date(),
      },
    },
    { new: true, runValidators: true }
  ).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!updated) {
    throw new AppError('Unable to assign verification officer', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (canExecuteModelMethod(InspectionAssignment, 'create')) {
    const instObjId = new Types.ObjectId(input.institutionId);
    const officerObjId = new Types.ObjectId(input.officerId);
    const adminObjId = new Types.ObjectId(adminUserId);
    const now = new Date();
    const priorCount = canExecuteModelMethod(InspectionAssignment, 'countDocuments')
      ? await InspectionAssignment.countDocuments({ institutionId: instObjId })
      : 0;
    if (canExecuteModelMethod(InspectionAssignment, 'updateMany')) {
      await InspectionAssignment.updateMany(
        {
          institutionId: instObjId,
          status: {
            $in: [
              'ASSIGNED',
              'PENDING',
              'SCHEDULED',
              'IN_PROGRESS',
              'RESCHEDULE_REQUESTED',
              'REINSPECTION_REQUESTED',
            ],
          },
        },
        { $set: { status: 'CANCELLED' } }
      );
    }
    const createdAssignment = await InspectionAssignment.create({
      institutionId: instObjId,
      officerId: officerObjId,
      assignedBy: adminObjId,
      assignedByAdminId: adminObjId,
      visitNumber: priorCount + 1,
      visitPurpose: priorCount > 0 ? 'REINSPECTION' : 'INITIAL_VERIFICATION',
      scheduledDate: updated.verificationTracking?.appointmentDate ?? now,
      scheduledAt: updated.verificationTracking?.appointmentDate ?? now,
      status: 'SCHEDULED',
      auditTrail: [
        {
          action: 'ASSIGNED_BY_ADMIN',
          actorId: adminObjId,
          actorRole: 'ADMIN',
          previousStatus: institution.verificationStatus,
          newStatus: 'SCHEDULED',
          note: `Assigned to ${officer.name}`,
          timestamp: now,
        },
      ],
    });
    const assignmentIdStr = createdAssignment?._id ? createdAssignment._id.toString() : '';
    await Promise.all([
      createNotificationSafe({
        recipientUserId: officerObjId,
        eventKey: `verification-assigned:${instObjId.toString()}:${assignmentIdStr || now.getTime()}`,
        eventType: 'INSPECTION_ASSIGNED',
        toastType: 'INFO',
        title: 'New Inspection Assigned',
        message: `You have been assigned to verify ${updated.name}.`,
        relatedAssignmentId: createdAssignment?._id ?? null,
        relatedInstitutionId: instObjId,
        destinationPath: assignmentIdStr ? `/assignments/${assignmentIdStr}` : '/assignments',
      }),
      notifyInstitutionRepresentatives(instObjId, (uid) => ({
        eventKey: `inst-verification-assigned:${instObjId.toString()}:${assignmentIdStr || now.getTime()}:${uid}`,
        eventType: 'INSPECTION_ASSIGNED',
        toastType: 'INFO',
        title: 'Verification Officer Assigned',
        message: `Field officer ${officer.name} has been assigned to review ${updated.name}.`,
        relatedAssignmentId: createdAssignment?._id ?? null,
        relatedInstitutionId: instObjId,
        destinationPath: '/institution/pending',
      })),
    ]);
  }

  const [hydrated] = await hydrateReviewerApplications([updated]);
  return hydrated;
}

async function loadAssignedInstitutionForOfficer(
  officerUserId: string,
  institutionId: string
): Promise<InstitutionEntity> {
  await loadActiveUserWithRole(officerUserId, ['VERIFICATION_OFFICER']);

  const institution = (await Institution.findOne({
    _id: new Types.ObjectId(institutionId),
    isActive: true,
  }).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!institution) {
    throw new AppError('Institution application not found', 404, 'INSTITUTION_NOT_FOUND');
  }

  const canonical = await loadCanonicalVerificationState(
    new Types.ObjectId(institutionId)
  );
  const assignedId =
    canonical.assignment && canonical.assignment.status !== 'CANCELLED'
      ? canonical.assignment.officerId?.toString()
      : institution.verificationTracking?.assignedOfficerId?.toString();
  if (!assignedId || assignedId !== officerUserId) {
    throw new AppError(
      'Only the assigned field verification officer can perform this action',
      403,
      'OFFICER_NOT_ASSIGNED'
    );
  }

  if (institution.verificationStatus !== 'UNDER_REVIEW') {
    throw new AppError(
      'Verification workflow actions require UNDER_REVIEW institution status',
      409,
      'INVALID_VERIFICATION_STATE'
    );
  }

  return institution;
}

export async function scheduleOrReschedulePhysicalVisit(
  officerUserId: string,
  institutionId: string,
  input: {
    appointmentDate: Date;
    appointmentTime: string;
    authorizedVisitNotes?: string;
  }
): Promise<ReviewerVerificationApplicationDto> {
  const institution = await loadAssignedInstitutionForOfficer(
    officerUserId,
    institutionId
  );

  const currentVisitStatus =
    institution.verificationTracking?.visitStatus ?? 'NOT_SCHEDULED';
  if (currentVisitStatus === 'COMPLETED') {
    throw new AppError(
      'Physical verification visit has already been completed',
      409,
      'VISIT_ALREADY_COMPLETED'
    );
  }

  const nextVisitStatus =
    currentVisitStatus === 'SCHEDULED' ||
    currentVisitStatus === 'RESCHEDULED' ||
    institution.verificationTracking?.visitRescheduleRequested
      ? 'RESCHEDULED'
      : 'SCHEDULED';

  const setUpdate: Record<string, unknown> = {
    'verificationTracking.visitStatus': nextVisitStatus,
    'verificationTracking.appointmentDate': input.appointmentDate,
    'verificationTracking.appointmentTime': input.appointmentTime,
    'verificationTracking.visitRescheduleRequested': false,
  };

  if (input.authorizedVisitNotes !== undefined) {
    setUpdate['verificationTracking.authorizedVisitNotes'] =
      input.authorizedVisitNotes;
  }

  const updated = (await Institution.findOneAndUpdate(
    { _id: new Types.ObjectId(institutionId), isActive: true },
    {
      $set: setUpdate,
      $unset: {
        'verificationTracking.visitAcknowledgedAt': 1,
      },
    },
    { new: true, runValidators: true }
  ).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!updated) {
    throw new AppError('Unable to schedule physical visit', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (canExecuteModelMethod(InspectionAssignment, 'findOneAndUpdate')) {
    await InspectionAssignment.findOneAndUpdate(
      {
        institutionId: new Types.ObjectId(institutionId),
        officerId: new Types.ObjectId(officerUserId),
        status: { $in: ['ASSIGNED', 'PENDING', 'SCHEDULED', 'IN_PROGRESS', 'RESCHEDULE_REQUESTED'] },
      },
      {
        $set: {
          scheduledDate: input.appointmentDate,
          scheduledAt: input.appointmentDate,
          scheduledTimeSlot: input.appointmentTime,
          ...(input.authorizedVisitNotes !== undefined
            ? { instructions: input.authorizedVisitNotes }
            : {}),
          status: 'SCHEDULED',
        },
        $unset: { rescheduleRequest: 1 },
      }
    );
  }

  const [hydrated] = await hydrateReviewerApplications([updated]);
  return hydrated;
}

export async function submitInspectionReport(
  officerUserId: string,
  input: {
    institutionId: string;
    visitCompletedAt?: Date;
    authorizedVisitNotes: string;
    inspectionFindings: string;
    inspectionRecommendation: InspectionRecommendation;
    internalReviewerNotes?: string;
  }
): Promise<ReviewerVerificationApplicationDto> {
  const institution = await loadAssignedInstitutionForOfficer(
    officerUserId,
    input.institutionId
  );

  const currentVisitStatus =
    institution.verificationTracking?.visitStatus ?? 'NOT_SCHEDULED';
  if (currentVisitStatus === 'NOT_SCHEDULED' || currentVisitStatus === 'CANCELLED') {
    throw new AppError(
      'Schedule a physical verification visit before submitting an inspection report',
      409,
      'VISIT_NOT_SCHEDULED'
    );
  }

  const now = new Date();
  const completedAt =
    input.visitCompletedAt ??
    institution.verificationTracking?.visitCompletedAt ??
    now;

  const setUpdate: Record<string, unknown> = {
    'verificationTracking.visitStatus': 'COMPLETED',
    'verificationTracking.visitCompletedAt': completedAt,
    'verificationTracking.visitRescheduleRequested': false,
    'verificationTracking.authorizedVisitNotes': input.authorizedVisitNotes,
    'verificationTracking.inspectionFindings': input.inspectionFindings,
    'verificationTracking.inspectionRecommendation': input.inspectionRecommendation,
    'verificationTracking.inspectionReportSubmitted': true,
    'verificationTracking.inspectionReportSubmittedAt': now,
  };

  if (input.internalReviewerNotes !== undefined) {
    setUpdate['verificationTracking.internalReviewerNotes'] =
      input.internalReviewerNotes;
  }

  const updated = (await Institution.findOneAndUpdate(
    { _id: new Types.ObjectId(input.institutionId), isActive: true },
    { $set: setUpdate },
    { new: true, runValidators: true }
  ).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!updated) {
    throw new AppError('Unable to submit inspection report', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (canExecuteModelMethod(InspectionAssignment, 'findOneAndUpdate')) {
    await InspectionAssignment.findOneAndUpdate(
      {
        institutionId: new Types.ObjectId(input.institutionId),
        officerId: new Types.ObjectId(officerUserId),
        status: { $in: ['ASSIGNED', 'PENDING', 'SCHEDULED', 'IN_PROGRESS', 'RESCHEDULE_REQUESTED'] },
      },
      {
        $set: {
          status: 'COMPLETED',
          completedAt: now,
        },
      }
    );
  }

  const [hydrated] = await hydrateReviewerApplications([updated]);
  return hydrated;
}

export async function decideInstitutionVerification(
  adminUserId: string,
  institutionId: string,
  input: {
    decision: 'APPROVED' | 'REJECTED' | 'REINSPECT';
    rejectionReason?: string;
    internalReviewerNotes?: string;
  }
): Promise<ReviewerVerificationApplicationDto> {
  await loadActiveUserWithRole(adminUserId, ['ADMIN']);

  const institution = (await Institution.findOne({
    _id: new Types.ObjectId(institutionId),
    isActive: true,
  }).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!institution) {
    throw new AppError('Institution application not found', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (institution.verificationStatus === 'NOT_SUBMITTED') {
    throw new AppError(
      'Cannot record a decision before onboarding submission',
      409,
      'APPLICATION_NOT_SUBMITTED'
    );
  }

  if (institution.verificationStatus === 'APPROVED') {
    throw new AppError(
      'Institution is already approved',
      409,
      'ALREADY_APPROVED'
    );
  }

  const now = new Date();
  const setUpdate: Record<string, unknown> = {
    'verificationTracking.decidedByAdminId': new Types.ObjectId(adminUserId),
  };
  const unsetUpdate: Record<string, unknown> = {};

  if (input.internalReviewerNotes !== undefined) {
    setUpdate['verificationTracking.internalReviewerNotes'] =
      input.internalReviewerNotes;
  }

  const canonicalBefore = await loadCanonicalVerificationState(
    new Types.ObjectId(institutionId)
  );
  const projectedBefore = projectCanonicalVerificationTracking({
    verificationStatus: institution.verificationStatus,
    existingTracking: institution.verificationTracking,
    institutionUpdatedAt: institution.updatedAt,
    canonical: canonicalBefore,
  });

  if (input.decision === 'APPROVED') {
    if (!projectedBefore.inspectionReportSubmitted) {
      throw new AppError(
        'Cannot approve institution before the field verification inspection report is submitted',
        409,
        'INSPECTION_REPORT_REQUIRED'
      );
    }
    setUpdate.verificationStatus = 'APPROVED';
    setUpdate['verificationTracking.decidedAt'] = now;
    unsetUpdate.rejectionReason = 1;
  } else if (input.decision === 'REJECTED') {
    setUpdate.verificationStatus = 'REJECTED';
    setUpdate.rejectionReason = input.rejectionReason?.trim() || 'Verification rejected';
    setUpdate['verificationTracking.decidedAt'] = now;
  } else {
    // REINSPECT: reopen UNDER_REVIEW and require a fresh follow-up visit + report
    if (!projectedBefore.assignedOfficerId) {
      throw new AppError(
        'Assign a field verification officer before requesting reinspection',
        409,
        'OFFICER_ASSIGNMENT_REQUIRED'
      );
    }
    setUpdate.verificationStatus = 'UNDER_REVIEW';
    setUpdate['verificationTracking.visitStatus'] = 'NOT_SCHEDULED';
    setUpdate['verificationTracking.inspectionReportSubmitted'] = false;
    setUpdate['verificationTracking.visitRescheduleRequested'] = false;
    unsetUpdate.rejectionReason = 1;
    unsetUpdate['verificationTracking.appointmentDate'] = 1;
    unsetUpdate['verificationTracking.appointmentTime'] = 1;
    unsetUpdate['verificationTracking.visitAcknowledgedAt'] = 1;
    unsetUpdate['verificationTracking.visitCompletedAt'] = 1;
    unsetUpdate['verificationTracking.inspectionReportSubmittedAt'] = 1;
    unsetUpdate['verificationTracking.inspectionRecommendation'] = 1;
    unsetUpdate['verificationTracking.inspectionFindings'] = 1;
    unsetUpdate['verificationTracking.decidedAt'] = 1;
  }

  const updateOps: Record<string, unknown> = { $set: setUpdate };
  if (Object.keys(unsetUpdate).length > 0) {
    updateOps.$unset = unsetUpdate;
  }

  const updated = (await Institution.findOneAndUpdate(
    { _id: new Types.ObjectId(institutionId), isActive: true },
    updateOps,
    { new: true, runValidators: true }
  ).select('+verificationTracking.internalReviewerNotes')) as InstitutionEntity | null;

  if (!updated) {
    throw new AppError(
      'Unable to record administrative verification decision',
      404,
      'INSTITUTION_NOT_FOUND'
    );
  }

  const instObjId = new Types.ObjectId(institutionId);
  if (
    input.decision === 'REINSPECT' &&
    canExecuteModelMethod(InspectionAssignment, 'updateMany')
  ) {
    await InspectionAssignment.updateMany(
      {
        institutionId: instObjId,
        status: { $in: ['ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED'] },
      },
      { $set: { status: 'REINSPECTION_REQUESTED' } }
    );
  }
  if (canExecuteModelMethod(InspectionReport, 'updateMany')) {
    const adminReviewStatus =
      input.decision === 'REINSPECT' ? 'REINSPECTION_REQUESTED' : input.decision;
    await InspectionReport.updateMany(
      { institutionId: instObjId },
      { $set: { adminReviewStatus } }
    );
  }

  if (projectedBefore.assignedOfficerId) {
    const stamp = Date.now();
    if (input.decision === 'REINSPECT') {
      await createNotificationSafe({
        recipientUserId: projectedBefore.assignedOfficerId,
        eventKey: `verification-reinspect:${instObjId.toString()}:${stamp}`,
        eventType: 'REINSPECTION_REQUESTED',
        toastType: 'WARNING',
        title: 'Re-inspection Requested',
        message: `Admin requested a follow-up physical inspection for ${updated.name}.`,
        relatedInstitutionId: instObjId,
        destinationPath: '/assignments',
      });
    } else {
      await createNotificationSafe({
        recipientUserId: projectedBefore.assignedOfficerId,
        eventKey: `verification-decision:${instObjId.toString()}:${input.decision}:${stamp}`,
        eventType: 'INSPECTION_REPORT_REVIEWED',
        toastType: input.decision === 'APPROVED' ? 'SUCCESS' : 'INFO',
        title: 'Admin Decision Recorded',
        message: `Admin marked ${updated.name} as ${input.decision.toLowerCase()}.`,
        relatedInstitutionId: instObjId,
        destinationPath: '/history',
      });
    }
  }

  const [hydrated] = await hydrateReviewerApplications([updated]);
  return hydrated;
}
