import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { Donation } from '../../models/donation.model';
import { FieldOfficerProfile } from '../../models/fieldOfficerProfile.model';
import { Institution } from '../../models/institution.model';
import {
  IRestaurant,
  Restaurant,
  RestaurantApplicationStatus,
} from '../../models/restaurant.model';
import { User, UserRole } from '../../models/user.model';
import { generateInspectionReportPdf } from '../../services/inspectionPdf.service';
import {
  type GridFsBinaryIndex,
  type ResolvedPrivateBinary,
  isBinaryPresentInIndex,
  listGridFsStoredBinaryIndex,
  openPrivateBinaryForDelivery,
} from '../../services/privateDocumentStorage.service';
import { syncInstitutionVerificationTrackingFromCanonical } from '../../services/canonicalVerification.service';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../notifications/notification.service';
import { InstitutionDocumentModel } from '../institution/i-institution-document.model';
import { NeedModel } from '../institution/i-need.model';
import { FoodOffer } from '../restaurant/r-food-offer.model';
import {
  AdminAuditLog,
  FieldOfficerMeta,
  IAdminAuditLog,
  IInspectionAssignment,
  IInspectionReport,
  InspectionAssignment,
  InspectionEvidence,
  InspectionReport,
} from './a-inspection.models';
import { PlatformComplaint } from './a-operations.models';

const BCRYPT_ROUNDS = 10;

function toAdminRestaurantStatus(status: string): string {
  if (status === 'PENDING_REVIEW') return 'PENDING';
  if (status === 'CORRECTION_REQUIRED') return 'CORRECTIONS_REQUIRED';
  return status;
}

function toCanonicalRestaurantStatus(
  decision: 'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUIRED'
): RestaurantApplicationStatus {
  if (decision === 'CORRECTIONS_REQUIRED') return 'CORRECTION_REQUIRED';
  return decision;
}

function mapNeedStatusToAdmin(
  status: string
): 'OPEN' | 'FULFILLED' | 'EXPIRED' {
  if (status === 'ACTIVE' || status === 'PARTIALLY_FULFILLED') return 'OPEN';
  if (status === 'FULFILLED') return 'FULFILLED';
  return 'EXPIRED';
}

function mapDonationStatusToAdmin(
  status: string
): 'SUBMITTED' | 'ACCEPTED' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED' {
  if (
    status === 'RECEIPT_CONFIRMED' ||
    status === 'DELIVERED' ||
    status === 'RECEIVED'
  ) {
    return 'RECEIVED';
  }
  if (status === 'PICKUP_ARRANGED' || status === 'IN_TRANSIT') {
    return 'IN_TRANSIT';
  }
  if (status === 'REJECTED' || status === 'CANCELLED') {
    return 'CANCELLED';
  }
  if (status === 'ACCEPTED') {
    return 'ACCEPTED';
  }
  return 'SUBMITTED';
}

function mapFoodOfferStatusToAdmin(
  status: string
): 'ACTIVE' | 'ALLOCATED' | 'EXPIRED' | 'REJECTED' {
  if (status === 'PUBLISHED' || status === 'AVAILABLE') return 'ACTIVE';
  if (status === 'EXPIRED') return 'EXPIRED';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'REJECTED';
  return 'ALLOCATED';
}

interface ActorIdentity {
  id: string;
  role: UserRole;
}

interface InstitutionLean {
  _id: Types.ObjectId;
  name: string;
  institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME';
  registrationNumber?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity?: number;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  location?: { area?: string };
  representatives?: Types.ObjectId[];
  representativeProfile?: { userId?: Types.ObjectId; designation?: string };
  documents?: Array<{
    documentId?: string;
    category?: string;
    originalFileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    storageKey?: string;
  }>;
  verificationTracking?: {
    visitRescheduleRequested?: boolean;
    visitRescheduleRequestedAt?: Date;
    visitReschedulePreferredDate?: Date;
    visitReschedulePreferredTime?: string;
    visitRescheduleReason?: string;
  };
  verificationStatus: string;
  isActive: boolean;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

function formatDateLabel(date?: Date | string | null): string {
  if (!date) return 'N/A';
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return String(date);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeLabel(date?: Date | string | null): string {
  if (!date) return 'N/A';
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return String(date);
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateObjectId(id: string, label = 'identifier'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return new Types.ObjectId(id);
}

async function getAdminActorName(actorId: string): Promise<string> {
  const actor = await User.findById(actorId).select('name').lean();
  return actor?.name ?? 'Platform Admin';
}

function resolvePrivateStorageCandidatePaths(storageKey: string): string[] {
  const sanitizedKey = storageKey.replace(/^[\\/]+/, '');
  if (!sanitizedKey || sanitizedKey.includes('..')) {
    throw new AppError('Invalid private storage reference', 400);
  }

  const baseRoots = [
    path.join(env.UPLOAD_DIR, 'inspection-evidence'),
    env.UPLOAD_DIR,
    env.PRIVATE_STORAGE_DIR,
    process.env.INSTITUTION_PRIVATE_STORAGE_DIR?.trim(),
    path.resolve(process.cwd(), 'storage/private/institutions'),
    path.resolve(process.cwd(), 'storage/private'),
    path.resolve(process.cwd(), 'uploads/private'),
    path.resolve(process.cwd(), 'uploads'),
    path.resolve(__dirname, '../../../storage/private/institutions'),
    path.resolve(__dirname, '../../../storage/private'),
    path.resolve(__dirname, '../../../uploads/private'),
    path.resolve(__dirname, '../../../uploads'),
  ].filter((root): root is string => Boolean(root));

  const candidates: string[] = [];
  for (const root of baseRoots) {
    const resolvedRoot = path.resolve(root);
    const resolvedFile = path.resolve(resolvedRoot, sanitizedKey);
    if (
      resolvedFile === resolvedRoot ||
      resolvedFile.startsWith(`${resolvedRoot}${path.sep}`)
    ) {
      candidates.push(resolvedFile);
    }
  }
  return candidates;
}

function findLocalPrivateFile(storageKey: string): string | null {
  const candidates = resolvePrivateStorageCandidatePaths(storageKey);
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // Continue checking remaining storage roots
    }
  }
  return null;
}

function mapInspectionReportDto(
  report: IInspectionReport & { _id: Types.ObjectId },
  officerNameMap: Map<string, string>
) {
  const officerIdStr = report.officerId?.toString();
  const officerName =
    report.officerSnapshot?.name ||
    report.officerName ||
    (officerIdStr ? officerNameMap.get(officerIdStr) : undefined) ||
    'Field Officer';

  const combinedFindings = [
    ...(Array.isArray(report.commonFindings) ? report.commonFindings : []),
    ...(Array.isArray(report.categoryFindings) ? report.categoryFindings : []),
  ].map((item, idx) => ({
    itemId: item.itemId ? String(item.itemId) : `item-${idx}`,
    sectionKey: item.sectionKey || 'GENERAL',
    scope: item.scope || 'COMMON',
    label: item.label,
    registeredValue: item.registeredValue,
    observedValue: item.observedValue,
    result: item.result,
    remarks: item.remarks,
    evidenceIds: Array.isArray(item.evidenceIds)
      ? item.evidenceIds.map((e) => String(e))
      : [],
  }));

  const summaryCounts =
    report.summaryCounts ??
    (combinedFindings.length > 0
      ? {
          verified: combinedFindings.filter((f) => f.result === 'VERIFIED').length,
          notVerified: combinedFindings.filter((f) => f.result === 'NOT_VERIFIED')
            .length,
          needsClarification: combinedFindings.filter(
            (f) => f.result === 'NEEDS_CLARIFICATION'
          ).length,
          notApplicable: combinedFindings.filter(
            (f) => f.result === 'NOT_APPLICABLE'
          ).length,
          total: combinedFindings.length,
        }
      : undefined);

  const evidenceReferences = Array.isArray(report.evidenceReferences)
    ? report.evidenceReferences.map((ev) => {
        const evidenceId = String(ev.evidenceId);
        return {
          evidenceId,
          category: ev.category ?? 'EVIDENCE',
          description: ev.description,
          originalName: ev.originalName ?? 'evidence',
          uploadedAt: ev.uploadedAt
            ? formatDateTimeLabel(ev.uploadedAt)
            : undefined,
          secureEndpoint: `/api/admin/inspections/evidence/${evidenceId}`,
        };
      })
    : [];

  return {
    id: report._id.toString(),
    reportCode: report.reportCode,
    visitNumber: report.visitNumber,
    checklistVersion: report.checklistVersion,
    officerName,
    officerEmail: report.officerSnapshot?.email,
    officerPhone: report.officerSnapshot?.phone,
    startedAt: report.startedAt ? formatDateTimeLabel(report.startedAt) : undefined,
    visitDate: report.visitDate
      ? formatDateTimeLabel(report.visitDate)
      : report.startedAt
        ? formatDateTimeLabel(report.startedAt)
        : undefined,
    submittedAt: formatDateTimeLabel(report.submittedAt ?? report.createdAt),
    overallOutcome: report.overallOutcome,
    adminReviewStatus: report.adminReviewStatus,
    overallSummary:
      report.overallSummary ||
      report.overallObservations ||
      report.findings ||
      '',
    summaryCounts,
    issuesIdentified: Array.isArray(report.issuesIdentified)
      ? report.issuesIdentified
      : [],
    clarificationRequirements: Array.isArray(report.clarificationRequirements)
      ? report.clarificationRequirements
      : [],
    institutionSnapshot: report.institutionSnapshot,
    checklistFindings: combinedFindings,
    evidenceReferences,
    verifiedCapacity:
      report.verifiedCapacity ?? report.institutionSnapshot?.residentCapacity,
    infrastructureStatus: report.infrastructureStatus,
    hygieneStatus: report.hygieneStatus,
    residentCareStatus: report.residentCareStatus,
    documentsVerified: report.documentsVerified,
    findings:
      report.findings ||
      report.overallSummary ||
      report.overallObservations ||
      undefined,
    officerNotes: report.officerNotes,
    checklistItems: Array.isArray(report.checklistItems)
      ? report.checklistItems
      : undefined,
    reportDocumentId: report.reportDocumentId,
    reportDocumentName: report.reportDocumentName,
    recommendation: report.recommendation,
  };
}

function computeInstitutionUiStatus(
  rawStatus: string,
  latestAssignment:
    | (IInspectionAssignment & { _id: Types.ObjectId })
    | undefined,
  latestReport: (IInspectionReport & { _id: Types.ObjectId }) | undefined,
  latestAudit: (IAdminAuditLog & { _id: Types.ObjectId }) | undefined
): string {
  if (rawStatus === 'APPROVED' || rawStatus === 'REJECTED') {
    return rawStatus;
  }

  if (
    latestAudit?.newStatus &&
    ['CORRECTIONS_REQUIRED', 'REINSPECTION_REQUESTED'].includes(
      latestAudit.newStatus
    )
  ) {
    const auditTime = latestAudit.createdAt?.getTime() ?? 0;
    const reportTime = latestReport?.createdAt?.getTime() ?? 0;
    const assignTime = latestAssignment?.updatedAt?.getTime() ?? 0;
    if (auditTime >= reportTime && auditTime >= assignTime) {
      return latestAudit.newStatus;
    }
  }

  if (latestReport) {
    if (
      !latestAssignment ||
      latestReport.createdAt.getTime() >= latestAssignment.createdAt.getTime() ||
      latestAssignment.status === 'COMPLETED'
    ) {
      return 'INSPECTION_COMPLETED';
    }
  }

  if (
    latestAssignment &&
    ['ASSIGNED', 'PENDING', 'SCHEDULED', 'IN_PROGRESS', 'RESCHEDULE_REQUESTED'].includes(
      latestAssignment.status
    )
  ) {
    return 'INSPECTION_SCHEDULED';
  }

  return rawStatus;
}

function buildAdminRescheduleSummary(
  latestAssignment?: IInspectionAssignment & { _id: Types.ObjectId },
  inst?: InstitutionLean
) {
  if (latestAssignment?.rescheduleRequest?.reason) {
    const req = latestAssignment.rescheduleRequest;
    const reqStatus =
      req.status ??
      (latestAssignment.status === 'RESCHEDULE_REQUESTED' ? 'PENDING' : 'RESOLVED');
    return {
      requestedByRole: req.requestedByRole ?? 'INSTITUTION_REPRESENTATIVE',
      requestedDate: req.requestedDate
        ? formatDateLabel(req.requestedDate)
        : undefined,
      requestedDateIso: req.requestedDate,
      requestedTime:
        req.requestedTime ??
        inst?.verificationTracking?.visitReschedulePreferredTime,
      reason: req.reason,
      requestedAt: formatDateTimeLabel(req.requestedAt),
      status: reqStatus,
      resolvedAt: req.resolvedAt ? formatDateTimeLabel(req.resolvedAt) : undefined,
      resolvedNote: req.resolvedNote,
    };
  }

  const vt = inst?.verificationTracking;
  if (vt?.visitRescheduleRequested && vt.visitRescheduleReason) {
    return {
      requestedByRole: 'INSTITUTION_REPRESENTATIVE' as const,
      requestedDate: vt.visitReschedulePreferredDate
        ? formatDateLabel(vt.visitReschedulePreferredDate)
        : undefined,
      requestedDateIso: vt.visitReschedulePreferredDate
        ? new Date(vt.visitReschedulePreferredDate).toISOString()
        : undefined,
      requestedTime: vt.visitReschedulePreferredTime,
      reason: vt.visitRescheduleReason,
      requestedAt: formatDateTimeLabel(vt.visitRescheduleRequestedAt),
      status: 'PENDING' as const,
    };
  }

  return undefined;
}

function buildInstitutionDto(
  inst: InstitutionLean,
  context: {
    userMap: Map<string, { name: string }>;
    docRecordsByInst: Map<
      string,
      Array<{
        _id: Types.ObjectId;
        category: string;
        originalFileName: string;
        mimeType: string;
        sizeBytes: number;
        storageKey?: string;
        gridFsFileId?: string;
      }>
    >;
    assignmentByInst: Map<string, IInspectionAssignment & { _id: Types.ObjectId }>;
    reportByInst: Map<string, IInspectionReport & { _id: Types.ObjectId }>;
    auditsByInst: Map<string, Array<IAdminAuditLog & { _id: Types.ObjectId }>>;
    storageIndex: GridFsBinaryIndex;
  }
) {
  const instId = inst._id.toString();
  const officerNameMap = new Map<string, string>();
  context.userMap.forEach((u, k) => officerNameMap.set(k, u.name));

  const latestAssignment = context.assignmentByInst.get(instId);
  const latestReport = context.reportByInst.get(instId);
  const audits = context.auditsByInst.get(instId) ?? [];
  const latestAudit = audits[0];

  const docMetaById = new Map<
    string,
    { storageKey?: string; gridFsFileId?: string }
  >();
  for (const rec of context.docRecordsByInst.get(instId) ?? []) {
    docMetaById.set(rec._id.toString(), {
      storageKey: rec.storageKey,
      gridFsFileId: rec.gridFsFileId,
    });
  }

  const docMap = new Map<
    string,
    {
      id: string;
      category: string;
      originalFileName: string;
      mimeType: string;
      sizeBytes: number;
      secureEndpoint: string;
      fileAvailable: boolean;
    }
  >();

  for (const doc of inst.documents ?? []) {
    const id = doc.documentId ? String(doc.documentId) : '';
    if (!id) continue;
    const meta = docMetaById.get(id);
    const storageKey = doc.storageKey ?? meta?.storageKey;
    const gridFsFileId = meta?.gridFsFileId;
    docMap.set(id, {
      id,
      category: doc.category ?? 'DOCUMENT',
      originalFileName: doc.originalFileName ?? 'document',
      mimeType: doc.mimeType ?? 'application/octet-stream',
      sizeBytes: doc.sizeBytes ?? 0,
      secureEndpoint: `/api/admin/institutions/${instId}/documents/${id}`,
      fileAvailable: isBinaryPresentInIndex(context.storageIndex, {
        storageKey,
        gridFsFileId,
      }),
    });
  }

  for (const rec of context.docRecordsByInst.get(instId) ?? []) {
    const id = rec._id.toString();
    if (!docMap.has(id)) {
      docMap.set(id, {
        id,
        category: rec.category,
        originalFileName: rec.originalFileName,
        mimeType: rec.mimeType,
        sizeBytes: rec.sizeBytes,
        secureEndpoint: `/api/admin/institutions/${instId}/documents/${id}`,
        fileAvailable: isBinaryPresentInIndex(context.storageIndex, {
          storageKey: rec.storageKey,
          gridFsFileId: rec.gridFsFileId,
        }),
      });
    }
  }

  const repId =
    inst.representativeProfile?.userId?.toString() ??
    inst.representatives?.[0]?.toString();
  const representativeName = repId
    ? context.userMap.get(repId)?.name
    : undefined;

  const assignedOfficerId = latestAssignment?.officerId?.toString();
  const assignedOfficerName = assignedOfficerId
    ? context.userMap.get(assignedOfficerId)?.name
    : undefined;

  const history = [
    ...audits.map((a) => ({
      id: a._id.toString(),
      action: a.action,
      actorName: a.actorName,
      actorRole: a.actorRole,
      remarks: a.remarks,
      timestamp: formatDateTimeLabel(a.createdAt),
    })),
    {
      id: `${instId}-submitted`,
      action: 'Application Submitted',
      actorName: representativeName ?? inst.name,
      actorRole: 'INSTITUTION_REPRESENTATIVE',
      timestamp: formatDateTimeLabel(inst.submittedAt ?? inst.createdAt),
    },
  ];

  return {
    id: instId,
    name: inst.name,
    institutionType: inst.institutionType,
    registrationNumber: inst.registrationNumber,
    description: inst.description,
    contactEmail: inst.contactEmail,
    contactPhone: inst.contactPhone,
    residentCapacity: inst.residentCapacity,
    address: {
      street: inst.address?.street ?? '',
      city: inst.address?.city ?? '',
      state: inst.address?.state ?? '',
      postalCode: inst.address?.postalCode ?? '',
      country: inst.address?.country ?? 'India',
    },
    area: inst.location?.area,
    representativeName,
    verificationStatus: computeInstitutionUiStatus(
      inst.verificationStatus,
      latestAssignment,
      latestReport,
      latestAudit
    ),
    isActive: Boolean(inst.isActive),
    submittedAt: formatDateLabel(inst.submittedAt ?? inst.createdAt),
    documents: Array.from(docMap.values()),
    assignmentId: latestAssignment?._id.toString(),
    assignmentStatus: latestAssignment?.status,
    assignedAt: latestAssignment?.createdAt
      ? formatDateLabel(latestAssignment.createdAt)
      : undefined,
    assignedOfficerId,
    assignedOfficerName,
    scheduledVisitAt: (latestAssignment?.scheduledDate ?? latestAssignment?.scheduledAt)
      ? formatDateLabel(latestAssignment?.scheduledDate ?? latestAssignment?.scheduledAt)
      : undefined,
    scheduledVisitIso:
      (latestAssignment?.scheduledDate ?? latestAssignment?.scheduledAt)
        ? new Date(
            latestAssignment?.scheduledDate ?? latestAssignment?.scheduledAt ?? ''
          ).toISOString()
        : undefined,
    rescheduleRequest: buildAdminRescheduleSummary(latestAssignment, inst),
    inspectionReport: latestReport
      ? mapInspectionReportDto(latestReport, officerNameMap)
      : undefined,
    verificationHistory: history,
  };
}

function buildRestaurantDto(
  rest: IRestaurant & { _id: Types.ObjectId },
  audits: Array<IAdminAuditLog & { _id: Types.ObjectId }>,
  storageIndex?: GridFsBinaryIndex
) {
  const restId = rest._id.toString();
  const docs: Array<{
    id: string;
    category: string;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
    secureEndpoint: string;
    fileAvailable?: boolean;
  }> = [];

  if (rest.privateDocuments?.fssaiCertificate) {
    const f = rest.privateDocuments.fssaiCertificate;
    docs.push({
      id: f.documentId,
      category: 'FSSAI_CERTIFICATE',
      originalFileName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      secureEndpoint: `/api/admin/restaurants/${restId}/documents/${f.documentId}`,
      fileAvailable: storageIndex
        ? isBinaryPresentInIndex(storageIndex, {
            storageKey: f.storageKey,
            gridFsFileId: f.gridFsFileId,
          })
        : Boolean(findLocalPrivateFile(f.storageKey)),
    });
  } else if (rest.fssaiCertificateDocumentId) {
    docs.push({
      id: rest.fssaiCertificateDocumentId,
      category: 'FSSAI_CERTIFICATE',
      originalFileName: 'FSSAI Certificate',
      mimeType: 'application/pdf',
      sizeBytes: 0,
      secureEndpoint: `/api/admin/restaurants/${restId}/documents/${rest.fssaiCertificateDocumentId}`,
      fileAvailable: false,
    });
  }

  if (rest.privateDocuments?.ownerIdentityProof) {
    const o = rest.privateDocuments.ownerIdentityProof;
    docs.push({
      id: o.documentId,
      category: 'OWNER_IDENTITY_PROOF',
      originalFileName: o.originalName,
      mimeType: o.mimeType,
      sizeBytes: o.sizeBytes,
      secureEndpoint: `/api/admin/restaurants/${restId}/documents/${o.documentId}`,
      fileAvailable: storageIndex
        ? isBinaryPresentInIndex(storageIndex, {
            storageKey: o.storageKey,
            gridFsFileId: o.gridFsFileId,
          })
        : Boolean(findLocalPrivateFile(o.storageKey)),
    });
  } else if (rest.ownerIdentityDocumentId) {
    docs.push({
      id: rest.ownerIdentityDocumentId,
      category: 'OWNER_IDENTITY_PROOF',
      originalFileName: 'Owner Identity Proof',
      mimeType: 'image/png',
      sizeBytes: 0,
      secureEndpoint: `/api/admin/restaurants/${restId}/documents/${rest.ownerIdentityDocumentId}`,
      fileAvailable: false,
    });
  }

  const verificationHistory = [
    ...audits.map((a) => ({
      id: a._id.toString(),
      action: a.action,
      actorName: a.actorName,
      actorRole: a.actorRole,
      remarks: a.remarks,
      timestamp: formatDateTimeLabel(a.createdAt),
    })),
    {
      id: `${restId}-submitted`,
      action: 'Submitted Application & Private KYC',
      actorName: rest.ownerFullName || rest.ownerName,
      actorRole: 'RESTAURANT_REPRESENTATIVE',
      timestamp: formatDateTimeLabel(rest.submittedAt ?? rest.createdAt),
    },
  ];

  return {
    id: restId,
    restaurantName: rest.restaurantName,
    businessType: rest.businessType,
    ownerName: rest.ownerName || rest.ownerFullName || '',
    ownerFullName: rest.ownerFullName || rest.ownerName || '',
    yearEstablished: rest.yearEstablished,
    numberOfOutlets: rest.numberOfOutlets,
    description: rest.description ?? '',
    mobileNumber: rest.mobileNumber,
    city: rest.city,
    district: rest.district,
    state: rest.state,
    pinCode: rest.pinCode ?? '',
    fssaiNumber: rest.fssaiNumber,
    fssaiCategory: rest.fssaiCategory ?? 'Basic',
    fssaiCertificateDocumentId: rest.fssaiCertificateDocumentId,
    ownerIdentityDocumentId: rest.ownerIdentityDocumentId,
    privateDocuments: docs,
    applicationStatus: toAdminRestaurantStatus(rest.applicationStatus),
    submittedAt: formatDateLabel(rest.submittedAt ?? rest.createdAt),
    verificationHistory,
  };
}

export async function getAdminOverview() {
  const [
    registeredUsers,
    verifiedInstitutions,
    pendingInstitutionVerifications,
    pendingRestaurantVerifications,
    activeFieldOfficers,
    pendingInspections,
    publishedNeeds,
    totalDonations,
    activeFoodOffers,
    recentAudits,
    recentInstitutions,
    recentRestaurants,
  ] = await Promise.all([
    User.countDocuments(),
    Institution.countDocuments({ verificationStatus: 'APPROVED' }),
    Institution.countDocuments({
      verificationStatus: { $in: ['PENDING', 'UNDER_REVIEW'] },
    }),
    Restaurant.countDocuments({
      applicationStatus: {
        $in: ['SUBMITTED', 'PENDING_REVIEW', 'PENDING', 'UNDER_REVIEW'],
      },
    }),
    User.countDocuments({ role: 'VERIFICATION_OFFICER', isActive: true }),
    InspectionAssignment.countDocuments({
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
    }),
    NeedModel.countDocuments({ status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] } }),
    Donation.countDocuments(),
    FoodOffer.countDocuments({
      offerStatus: { $in: ['PUBLISHED', 'ACCEPTED', 'PICKUP_SCHEDULED', 'IN_TRANSIT'] },
    }),
    AdminAuditLog.find().sort({ createdAt: -1 }).limit(6).lean(),
    Institution.find()
      .sort({ createdAt: -1 })
      .limit(3)
      .select('name verificationStatus createdAt')
      .lean(),
    Restaurant.find()
      .sort({ createdAt: -1 })
      .limit(3)
      .select('restaurantName applicationStatus createdAt')
      .lean(),
  ]);

  const recentActivities = [
    ...recentAudits.map((a) => ({
      id: a._id.toString(),
      title: a.action,
      detail: a.remarks ? `${a.actorName} · ${a.remarks}` : `${a.actorName} · ${a.targetType}`,
      timestamp: formatDateTimeLabel(a.createdAt),
    })),
    ...recentInstitutions.map((i) => ({
      id: `inst-${i._id.toString()}`,
      title: `Institution ${i.name} (${i.verificationStatus})`,
      detail: 'Submitted via Institution Portal',
      timestamp: formatDateTimeLabel(i.createdAt),
    })),
    ...recentRestaurants.map((r) => ({
      id: `rest-${r._id.toString()}`,
      title: `Restaurant ${r.restaurantName} (${toAdminRestaurantStatus(r.applicationStatus)})`,
      detail: 'Submitted via Restaurant Portal',
      timestamp: formatDateTimeLabel(r.createdAt),
    })),
  ].slice(0, 8);

  return {
    registeredUsers,
    verifiedInstitutions,
    pendingInstitutionVerifications,
    pendingRestaurantVerifications,
    activeFieldOfficers,
    pendingInspections,
    publishedNeeds,
    totalDonations,
    activeFoodOffers,
    recentActivities,
  };
}

async function hydrateInstitutionContext(instIds: Types.ObjectId[]) {
  const [users, docRecords, assignments, reports, audits, storageIndex] = await Promise.all([
    User.find().select('name').lean(),
    InstitutionDocumentModel.find({ institutionId: { $in: instIds } })
      .select('+storageKey +gridFsFileId')
      .lean(),
    InspectionAssignment.find({ institutionId: { $in: instIds } })
      .sort({ visitNumber: -1, createdAt: -1 })
      .lean(),
    InspectionReport.find({ institutionId: { $in: instIds } })
      .sort({ submittedAt: -1, createdAt: -1 })
      .lean(),
    AdminAuditLog.find({
      targetType: { $in: ['INSTITUTION', 'INSPECTION'] },
      targetId: { $in: instIds },
    })
      .sort({ createdAt: -1 })
      .lean(),
    listGridFsStoredBinaryIndex(),
  ]);

  const userMap = new Map<string, { name: string }>();
  for (const u of users) {
    userMap.set(u._id.toString(), { name: u.name });
  }

  const docRecordsByInst = new Map<
    string,
    Array<{
      _id: Types.ObjectId;
      category: string;
      originalFileName: string;
      mimeType: string;
      sizeBytes: number;
      storageKey?: string;
      gridFsFileId?: string;
    }>
  >();
  for (const rec of docRecords) {
    const key = rec.institutionId?.toString();
    if (!key) continue;
    const list = docRecordsByInst.get(key) ?? [];
    list.push(rec);
    docRecordsByInst.set(key, list);
  }

  const assignmentByInst = new Map<
    string,
    IInspectionAssignment & { _id: Types.ObjectId }
  >();
  for (const a of assignments) {
    const key = a.institutionId.toString();
    if (!assignmentByInst.has(key)) {
      assignmentByInst.set(key, a);
    }
  }

  const reportByInst = new Map<
    string,
    IInspectionReport & { _id: Types.ObjectId }
  >();
  for (const r of reports) {
    const key = r.institutionId.toString();
    if (!reportByInst.has(key)) {
      reportByInst.set(key, r);
    }
  }

  const auditsByInst = new Map<
    string,
    Array<IAdminAuditLog & { _id: Types.ObjectId }>
  >();
  for (const log of audits) {
    const key = log.targetId.toString();
    const list = auditsByInst.get(key) ?? [];
    list.push(log);
    auditsByInst.set(key, list);
  }

  return {
    userMap,
    docRecordsByInst,
    assignmentByInst,
    reportByInst,
    auditsByInst,
    storageIndex,
  };
}

export async function listAdminInstitutions() {
  const institutions = (await Institution.find()
    .sort({ createdAt: -1 })
    .lean()) as unknown as InstitutionLean[];
  const ids = institutions.map((i) => i._id);
  const context = await hydrateInstitutionContext(ids);
  return institutions.map((inst) => buildInstitutionDto(inst, context));
}

export async function getAdminInstitutionInspectionReport(institutionId: string) {
  const instObjectId = validateObjectId(institutionId, 'institution ID');
  const instExists = await Institution.exists({ _id: instObjectId });
  if (!instExists) {
    throw new AppError('Institution application not found', 404);
  }

  const report = await InspectionReport.findOne({ institutionId: instObjectId })
    .sort({ submittedAt: -1, createdAt: -1 })
    .lean();
  if (!report) {
    return null;
  }

  const officer = await User.findById(report.officerId).select('name').lean();
  const officerNameMap = new Map<string, string>();
  if (officer) {
    officerNameMap.set(officer._id.toString(), officer.name);
  }
  return mapInspectionReportDto(report, officerNameMap);
}

export async function getAdminInstitutionInspectionReportPdf(
  institutionId: string
): Promise<{ pdfBuffer: Buffer; reportCode: string }> {
  const instObjectId = validateObjectId(institutionId, 'institution ID');
  const instExists = await Institution.exists({ _id: instObjectId });
  if (!instExists) {
    throw new AppError('Institution application not found', 404);
  }

  const report = await InspectionReport.findOne({ institutionId: instObjectId })
    .sort({ submittedAt: -1, createdAt: -1 })
    .lean();
  if (!report) {
    throw new AppError('No submitted inspection report found for this institution', 404);
  }

  const pdfBuffer = await generateInspectionReportPdf(report);
  return {
    pdfBuffer,
    reportCode: report.reportCode || report._id.toString(),
  };
}

export async function assignFieldOfficerToInstitution(
  institutionId: string,
  input: {
    officerId: string;
    scheduledVisitAt: string;
    visitPurpose?: 'INITIAL_VERIFICATION' | 'REINSPECTION' | 'CLARIFICATION';
    scheduledTimeSlot?: string;
    instructions?: string;
  },
  actor: ActorIdentity
) {
  const instObjectId = validateObjectId(institutionId, 'institution ID');
  const officerObjectId = validateObjectId(input.officerId, 'officer ID');

  const [inst, officer, actorName, priorCount] = await Promise.all([
    Institution.findById(instObjectId),
    User.findOne({
      _id: officerObjectId,
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    }).select('name'),
    getAdminActorName(actor.id),
    InspectionAssignment.countDocuments({ institutionId: instObjectId }),
  ]);

  if (!inst) {
    throw new AppError('Institution application not found', 404);
  }
  if (!officer) {
    throw new AppError(
      'Selected active VERIFICATION_OFFICER account was not found',
      404
    );
  }
  if (inst.verificationStatus === 'APPROVED') {
    throw new AppError(
      'Approved institutions do not require physical inspection assignment',
      400
    );
  }

  const previousStatus = inst.verificationStatus;
  if (inst.verificationStatus !== 'UNDER_REVIEW') {
    inst.verificationStatus = 'UNDER_REVIEW';
    await inst.save();
  }

  await InspectionAssignment.updateMany(
    {
      institutionId: instObjectId,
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

  await InspectionAssignment.updateMany(
    {
      institutionId: instObjectId,
      'rescheduleRequest.reason': { $exists: true },
      'rescheduleRequest.status': { $ne: 'RESOLVED' },
    },
    {
      $set: {
        'rescheduleRequest.status': 'RESOLVED',
        'rescheduleRequest.resolvedAt': new Date(),
        'rescheduleRequest.resolvedNote': `Updated via new assignment to ${officer.name}`,
      },
    }
  );

  const scheduledDate = new Date(input.scheduledVisitAt);
  const visitNumber = priorCount + 1;
  const visitPurpose =
    input.visitPurpose ?? (priorCount > 0 ? 'REINSPECTION' : 'INITIAL_VERIFICATION');

  const createdAssignment = await InspectionAssignment.create({
    institutionId: instObjectId,
    officerId: officerObjectId,
    assignedBy: new Types.ObjectId(actor.id),
    assignedByAdminId: new Types.ObjectId(actor.id),
    visitNumber,
    visitPurpose,
    scheduledDate,
    scheduledAt: scheduledDate,
    ...(input.scheduledTimeSlot ? { scheduledTimeSlot: input.scheduledTimeSlot } : {}),
    ...(input.instructions ? { instructions: input.instructions } : {}),
    status: 'SCHEDULED',
    auditTrail: [
      {
        action: 'ASSIGNED_BY_ADMIN',
        actorId: new Types.ObjectId(actor.id),
        actorRole: actor.role,
        previousStatus,
        newStatus: 'SCHEDULED',
        note: `Assigned to ${officer.name} for ${formatDateLabel(input.scheduledVisitAt)}`,
        timestamp: new Date(),
      },
    ],
  });

  await AdminAuditLog.create({
    targetType: 'INSTITUTION',
    targetId: instObjectId,
    action: `Assigned Field Officer ${officer.name}`,
    previousStatus,
    newStatus: 'INSPECTION_SCHEDULED',
    actorId: new Types.ObjectId(actor.id),
    actorName,
    actorRole: actor.role,
    remarks: `Scheduled visit: ${formatDateLabel(input.scheduledVisitAt)}`,
  });

  await syncInstitutionVerificationTrackingFromCanonical(instObjectId, {
    resetRescheduleFlags: true,
  });

  const assignmentIdStr = createdAssignment._id.toString();
  const scheduledDateLabel = formatDateLabel(input.scheduledVisitAt);
  const purposeLabel = visitPurpose.replace(/_/g, ' ').toLowerCase();

  await Promise.all([
    createNotificationSafe({
      recipientUserId: officerObjectId,
      eventKey: `inspection-assigned:${assignmentIdStr}:${officerObjectId.toString()}`,
      eventType: 'INSPECTION_ASSIGNED',
      toastType: 'INFO',
      title: 'New Inspection Assigned',
      message: `You have been assigned to inspect ${inst.name} (${purposeLabel}) on ${scheduledDateLabel}.`,
      relatedAssignmentId: createdAssignment._id,
      relatedInstitutionId: instObjectId,
      destinationPath: `/assignments/${assignmentIdStr}`,
    }),
    notifyInstitutionRepresentatives(instObjectId, (uid) => ({
      eventKey: `inst-inspection-assigned:${assignmentIdStr}:${uid}`,
      eventType: 'INSPECTION_ASSIGNED',
      toastType: 'INFO',
      title: 'Verification Visit Scheduled',
      message: `Field officer ${officer.name} has been assigned for physical inspection on ${scheduledDateLabel}.`,
      relatedAssignmentId: createdAssignment._id,
      relatedInstitutionId: instObjectId,
      destinationPath: '/institution/pending',
    })),
  ]);

  const hydrated = (await Institution.findById(
    instObjectId
  ).lean()) as unknown as InstitutionLean;
  const context = await hydrateInstitutionContext([instObjectId]);
  return buildInstitutionDto(hydrated, context);
}

export async function decideInstitutionApplication(
  institutionId: string,
  input: {
    decision:
      | 'APPROVED'
      | 'REJECTED'
      | 'CORRECTIONS_REQUIRED'
      | 'REINSPECTION_REQUESTED';
    remarks: string;
  },
  actor: ActorIdentity
) {
  const instObjectId = validateObjectId(institutionId, 'institution ID');
  const [inst, actorName] = await Promise.all([
    Institution.findById(instObjectId),
    getAdminActorName(actor.id),
  ]);

  if (!inst) {
    throw new AppError('Institution application not found', 404);
  }

  const previousStatus = inst.verificationStatus;
  if (input.decision === 'APPROVED') {
    const existingReport = await InspectionReport.findOne({
      institutionId: instObjectId,
      submittedAt: { $ne: null },
    })
      .select('_id')
      .lean();
    if (!existingReport) {
      throw new AppError(
        'Cannot approve institution before its inspection report has been generated.',
        400,
        'INSPECTION_REPORT_REQUIRED'
      );
    }
    inst.verificationStatus = 'APPROVED';
  } else if (input.decision === 'REJECTED') {
    inst.verificationStatus = 'REJECTED';
  } else {
    inst.verificationStatus = 'UNDER_REVIEW';
  }
  await inst.save();

  if (input.decision === 'REINSPECTION_REQUESTED') {
    await InspectionAssignment.updateMany(
      {
        institutionId: instObjectId,
        status: { $in: ['ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED'] },
      },
      { $set: { status: 'REINSPECTION_REQUESTED' } }
    );
  }

  await InspectionReport.updateMany(
    { institutionId: instObjectId },
    { $set: { adminReviewStatus: input.decision } }
  );

  const actionLabelMap: Record<typeof input.decision, string> = {
    APPROVED: 'Approved Institution Application',
    REJECTED: 'Rejected Institution Application',
    CORRECTIONS_REQUIRED: 'Requested Application Corrections',
    REINSPECTION_REQUESTED: 'Requested Physical Re-inspection',
  };

  await AdminAuditLog.create({
    targetType: 'INSTITUTION',
    targetId: instObjectId,
    action: actionLabelMap[input.decision],
    previousStatus,
    newStatus: input.decision,
    actorId: new Types.ObjectId(actor.id),
    actorName,
    actorRole: actor.role,
    remarks: input.remarks,
  });

  await syncInstitutionVerificationTrackingFromCanonical(instObjectId, {
    decidedByAdminId: new Types.ObjectId(actor.id),
    decidedAt:
      input.decision === 'APPROVED' || input.decision === 'REJECTED'
        ? new Date()
        : undefined,
    resetRescheduleFlags: input.decision === 'REINSPECTION_REQUESTED',
  });

  const [latestAssignment, latestReport] = await Promise.all([
    InspectionAssignment.findOne({ institutionId: instObjectId })
      .sort({ visitNumber: -1, createdAt: -1 })
      .select('_id officerId')
      .lean()
      .catch(() => null),
    InspectionReport.findOne({ institutionId: instObjectId })
      .sort({ submittedAt: -1, createdAt: -1 })
      .select('_id officerId')
      .lean()
      .catch(() => null),
  ]);

  const targetOfficerId =
    latestAssignment?.officerId ??
    latestReport?.officerId ??
    inst.verificationTracking?.assignedOfficerId;

  if (targetOfficerId) {
    const decisionStamp = Date.now();
    if (input.decision === 'REINSPECTION_REQUESTED') {
      await createNotificationSafe({
        recipientUserId: targetOfficerId,
        eventKey: `reinspection-requested:${instObjectId.toString()}:${decisionStamp}`,
        eventType: 'REINSPECTION_REQUESTED',
        toastType: 'WARNING',
        title: 'Re-inspection Requested',
        message: `Admin requested physical re-inspection for ${inst.name}. ${input.remarks}`,
        relatedAssignmentId: latestAssignment?._id ?? null,
        relatedInstitutionId: instObjectId,
        destinationPath: latestAssignment?._id
          ? `/assignments/${latestAssignment._id.toString()}`
          : '/assignments',
      });
    } else {
      await createNotificationSafe({
        recipientUserId: targetOfficerId,
        eventKey: `admin-review:${instObjectId.toString()}:${input.decision}:${decisionStamp}`,
        eventType: 'INSPECTION_REPORT_REVIEWED',
        toastType: input.decision === 'APPROVED' ? 'SUCCESS' : 'INFO',
        title: 'Admin Review Completed',
        message: `Admin marked ${inst.name} as ${input.decision.replace(/_/g, ' ').toLowerCase()} following inspection review.`,
        relatedAssignmentId: latestAssignment?._id ?? null,
        relatedInstitutionId: instObjectId,
        destinationPath: latestReport?._id
          ? `/history/${latestReport._id.toString()}`
          : '/history',
      });
    }
  }

  const hydrated = (await Institution.findById(
    instObjectId
  ).lean()) as unknown as InstitutionLean;
  const context = await hydrateInstitutionContext([instObjectId]);
  return buildInstitutionDto(hydrated, context);
}

export async function getInstitutionPrivateDocumentFile(
  institutionId: string,
  docId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  fileName: string;
}> {
  const instObjectId = validateObjectId(institutionId, 'institution ID');
  const inst = (await Institution.findById(instObjectId).lean()) as
    | (InstitutionLean & { _id: Types.ObjectId })
    | null;
  if (!inst) {
    throw new AppError('Institution application not found', 404);
  }

  let docRecord = Types.ObjectId.isValid(docId)
    ? await InstitutionDocumentModel.findOne({
        _id: new Types.ObjectId(docId),
        institutionId: instObjectId,
      })
        .select('+storageKey +gridFsFileId')
        .lean()
    : null;

  if (!docRecord) {
    const embeddedMatch = (inst.documents ?? []).find(
      (d) => d.documentId && String(d.documentId) === docId
    );
    if (embeddedMatch?.documentId && Types.ObjectId.isValid(String(embeddedMatch.documentId))) {
      docRecord = await InstitutionDocumentModel.findById(
        String(embeddedMatch.documentId)
      )
        .select('+storageKey +gridFsFileId')
        .lean();
    }
  }

  if (!docRecord) {
    throw new AppError('Private institution document not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    gridFsFileId: (docRecord as { gridFsFileId?: string }).gridFsFileId,
    storageKey: docRecord.storageKey,
    originalFileName: docRecord.originalFileName,
  });

  return {
    binary,
    mimeType: docRecord.mimeType,
    fileName: docRecord.originalFileName,
  };
}

export async function getInspectionEvidenceFile(
  evidenceId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  fileName: string;
}> {
  const evObjectId = validateObjectId(evidenceId, 'evidence ID');
  const evidence = await InspectionEvidence.findById(evObjectId)
    .select('+storageKey')
    .lean();
  if (!evidence) {
    throw new AppError('Inspection evidence record not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    storageKey: evidence.storageKey,
    originalFileName: evidence.originalName,
  });

  return {
    binary,
    mimeType: evidence.mimeType,
    fileName: evidence.originalName,
  };
}

export async function listAdminRestaurants() {
  const [restaurants, storageIndex] = await Promise.all([
    Restaurant.find()
      .select('+privateDocuments')
      .sort({ submittedAt: -1, createdAt: -1 })
      .lean(),
    listGridFsStoredBinaryIndex(),
  ]);
  const ids = restaurants.map((r) => r._id);
  const audits = await AdminAuditLog.find({
    targetType: 'RESTAURANT',
    targetId: { $in: ids },
  })
    .sort({ createdAt: -1 })
    .lean();

  const auditMap = new Map<string, Array<IAdminAuditLog & { _id: Types.ObjectId }>>();
  for (const log of audits) {
    const key = log.targetId.toString();
    const list = auditMap.get(key) ?? [];
    list.push(log);
    auditMap.set(key, list);
  }

  return restaurants.map((r) =>
    buildRestaurantDto(r, auditMap.get(r._id.toString()) ?? [], storageIndex)
  );
}

export async function decideRestaurantApplication(
  restaurantId: string,
  input: {
    decision: 'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUIRED';
    remarks: string;
  },
  actor: ActorIdentity
) {
  const restObjectId = validateObjectId(restaurantId, 'restaurant ID');
  const [rest, actorName, storageIndex] = await Promise.all([
    Restaurant.findById(restObjectId).select('+privateDocuments'),
    getAdminActorName(actor.id),
    listGridFsStoredBinaryIndex(),
  ]);

  if (!rest) {
    throw new AppError('Restaurant application not found', 404);
  }

  const previousStatus = rest.applicationStatus;
  rest.applicationStatus = toCanonicalRestaurantStatus(input.decision);
  rest.reviewedBy = new Types.ObjectId(actor.id);
  rest.reviewedAt = new Date();
  if (input.decision === 'REJECTED') {
    rest.rejectionReason = input.remarks;
    rest.correctionMessage = undefined;
  } else if (input.decision === 'CORRECTIONS_REQUIRED') {
    rest.correctionMessage = input.remarks;
    rest.rejectionReason = undefined;
  } else {
    rest.rejectionReason = undefined;
    rest.correctionMessage = undefined;
  }
  await rest.save();

  const actionLabelMap: Record<typeof input.decision, string> = {
    APPROVED: 'Approved Restaurant Partner Documents',
    REJECTED: 'Rejected Restaurant Application',
    CORRECTIONS_REQUIRED: 'Requested Restaurant Document Corrections',
  };

  await AdminAuditLog.create({
    targetType: 'RESTAURANT',
    targetId: restObjectId,
    action: actionLabelMap[input.decision],
    previousStatus,
    newStatus: input.decision,
    actorId: new Types.ObjectId(actor.id),
    actorName,
    actorRole: actor.role,
    remarks: input.remarks,
  });

  const [audits, updatedLean] = await Promise.all([
    AdminAuditLog.find({
      targetType: 'RESTAURANT',
      targetId: restObjectId,
    })
      .sort({ createdAt: -1 })
      .lean(),
    Restaurant.findById(restObjectId).select('+privateDocuments').lean(),
  ]);

  return buildRestaurantDto(
    (updatedLean ??
      (rest.toObject({ transform: false }) as IRestaurant & {
        _id: Types.ObjectId;
      })) as IRestaurant & { _id: Types.ObjectId },
    audits,
    storageIndex
  );
}

export async function getRestaurantPrivateDocumentFile(
  restaurantId: string,
  docId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  fileName: string;
}> {
  const restObjectId = validateObjectId(restaurantId, 'restaurant ID');
  const rest = await Restaurant.findById(restObjectId)
    .select('+privateDocuments')
    .lean();
  if (!rest) {
    throw new AppError('Restaurant application not found', 404);
  }

  const candidates = [
    rest.privateDocuments?.fssaiCertificate,
    rest.privateDocuments?.ownerIdentityProof,
  ].filter(Boolean);

  const matched = candidates.find((d) => d?.documentId === docId);
  if (!matched) {
    throw new AppError('Private restaurant document not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    gridFsFileId: matched.gridFsFileId,
    storageKey: matched.storageKey,
    originalFileName: matched.originalName,
  });

  return {
    binary,
    mimeType: matched.mimeType,
    fileName: matched.originalName,
  };
}

export async function listFieldOfficers() {
  const [officers, metas, profiles, assignments] = await Promise.all([
    User.find({ role: 'VERIFICATION_OFFICER' })
      .sort({ createdAt: -1 })
      .select('name email phone isActive createdAt')
      .lean(),
    FieldOfficerMeta.find().lean(),
    FieldOfficerProfile.find().select('userId address.city address.district').lean(),
    InspectionAssignment.find().select('officerId status').lean(),
  ]);

  const regionMap = new Map<string, string>();
  for (const p of profiles) {
    const cityOrDistrict = [p.address?.city, p.address?.district]
      .filter(Boolean)
      .join(', ');
    if (cityOrDistrict) {
      regionMap.set(p.userId.toString(), cityOrDistrict);
    }
  }
  for (const m of metas) {
    regionMap.set(m.userId.toString(), m.assignedRegion);
  }

  const countsMap = new Map<
    string,
    { active: number; completed: number }
  >();
  for (const a of assignments) {
    const key = a.officerId.toString();
    const cur = countsMap.get(key) ?? { active: 0, completed: 0 };
    if (a.status === 'COMPLETED') {
      cur.completed += 1;
    } else if (
      [
        'ASSIGNED',
        'PENDING',
        'SCHEDULED',
        'IN_PROGRESS',
        'RESCHEDULE_REQUESTED',
        'REINSPECTION_REQUESTED',
      ].includes(a.status)
    ) {
      cur.active += 1;
    }
    countsMap.set(key, cur);
  }

  return officers.map((o) => {
    const id = o._id.toString();
    const counts = countsMap.get(id) ?? { active: 0, completed: 0 };
    return {
      id,
      name: o.name,
      email: o.email,
      phone: o.phone,
      assignedRegion: regionMap.get(id) ?? 'Unassigned',
      isActive: Boolean(o.isActive),
      activeAssignmentsCount: counts.active,
      completedInspectionsCount: counts.completed,
      createdAt: formatDateLabel(o.createdAt),
    };
  });
}

export async function createFieldOfficer(
  input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    assignedRegion: string;
  },
  actor: ActorIdentity
) {
  const existing = await User.findOne({ email: input.email.toLowerCase() }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const [passwordHash, actorName] = await Promise.all([
    bcrypt.hash(input.password, BCRYPT_ROUNDS),
    getAdminActorName(actor.id),
  ]);

  const createdUser = await User.create({
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    passwordHash,
    authProvider: 'LOCAL',
    role: 'VERIFICATION_OFFICER',
    isActive: true,
  });

  await FieldOfficerMeta.create({
    userId: createdUser._id,
    assignedRegion: input.assignedRegion.trim(),
  });

  await AdminAuditLog.create({
    targetType: 'FIELD_OFFICER',
    targetId: createdUser._id,
    action: `Created Field Officer ${createdUser.name}`,
    newStatus: 'ACTIVE',
    actorId: new Types.ObjectId(actor.id),
    actorName,
    actorRole: actor.role,
    remarks: `Assigned region: ${input.assignedRegion.trim()}`,
  });

  return {
    id: createdUser._id.toString(),
    name: createdUser.name,
    email: createdUser.email,
    phone: createdUser.phone,
    assignedRegion: input.assignedRegion.trim(),
    isActive: createdUser.isActive,
    activeAssignmentsCount: 0,
    completedInspectionsCount: 0,
    createdAt: formatDateLabel(createdUser.createdAt),
  };
}

export async function listAdminInspections() {
  const [assignments, institutions, officers, reports] = await Promise.all([
    InspectionAssignment.find().sort({ createdAt: -1 }).lean(),
    Institution.find().select('name institutionType address.city').lean(),
    User.find({ role: 'VERIFICATION_OFFICER' }).select('name').lean(),
    InspectionReport.find().sort({ createdAt: -1 }).lean(),
  ]);

  const instMap = new Map<
    string,
    { name: string; institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME'; city: string }
  >();
  for (const i of institutions) {
    instMap.set(i._id.toString(), {
      name: i.name,
      institutionType: i.institutionType,
      city: i.address?.city ?? '',
    });
  }

  const officerMap = new Map<string, string>();
  for (const o of officers) officerMap.set(o._id.toString(), o.name);

  const reportByAssignment = new Map<
    string,
    IInspectionReport & { _id: Types.ObjectId }
  >();
  for (const r of reports) {
    const key = r.assignmentId?.toString();
    if (key && !reportByAssignment.has(key)) {
      reportByAssignment.set(key, r);
    }
  }

  return assignments.map((a) => {
    const id = a._id.toString();
    const report = reportByAssignment.get(id);
    const instInfo = instMap.get(a.institutionId.toString());
    return {
      id,
      institutionId: a.institutionId.toString(),
      institutionName: instInfo?.name ?? 'Institution',
      institutionType: instInfo?.institutionType ?? 'ORPHANAGE',
      city: instInfo?.city ?? '',
      officerId: a.officerId.toString(),
      officerName: officerMap.get(a.officerId.toString()) ?? 'Field Officer',
      status: a.status,
      scheduledAt: formatDateLabel(a.scheduledDate ?? a.scheduledAt),
      report: report ? mapInspectionReportDto(report, officerMap) : undefined,
    };
  });
}

export async function reassignInspection(
  inspectionId: string,
  input: { officerId: string; scheduledAt: string },
  actor: ActorIdentity
) {
  const assignmentObjectId = validateObjectId(inspectionId, 'inspection ID');
  const officerObjectId = validateObjectId(input.officerId, 'officer ID');

  const [assignment, officer, actorName] = await Promise.all([
    InspectionAssignment.findById(assignmentObjectId),
    User.findOne({
      _id: officerObjectId,
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    }).select('name'),
    getAdminActorName(actor.id),
  ]);

  if (!assignment) {
    throw new AppError('Inspection assignment not found', 404);
  }
  if (assignment.status === 'COMPLETED') {
    throw new AppError('Completed inspections cannot be reassigned', 400);
  }
  if (!officer) {
    throw new AppError(
      'Selected active VERIFICATION_OFFICER account was not found',
      404
    );
  }

  const prevStatus = assignment.status;
  const previousOfficerId = assignment.officerId.toString();
  const rescheduledDate = new Date(input.scheduledAt);
  assignment.officerId = officerObjectId;
  assignment.scheduledAt = rescheduledDate;
  assignment.scheduledDate = rescheduledDate;
  if (
    assignment.status === 'REINSPECTION_REQUESTED' ||
    assignment.status === 'RESCHEDULE_REQUESTED'
  ) {
    assignment.status = 'SCHEDULED';
  }
  if (assignment.rescheduleRequest) {
    assignment.rescheduleRequest = {
      ...assignment.rescheduleRequest,
      status: 'RESOLVED',
      resolvedAt: new Date(),
      resolvedNote: `Admin rescheduled visit to ${formatDateLabel(input.scheduledAt)} (${officer.name})`,
    };
  }
  assignment.auditTrail = assignment.auditTrail ?? [];
  assignment.auditTrail.push({
    action: 'REASSIGNED_BY_ADMIN',
    actorId: new Types.ObjectId(actor.id),
    actorRole: actor.role,
    previousStatus: prevStatus,
    newStatus: assignment.status,
    note: `Reassigned to ${officer.name} for ${formatDateLabel(input.scheduledAt)}`,
    timestamp: new Date(),
  });
  await assignment.save();

  const inst = await Institution.findById(assignment.institutionId)
    .select('name institutionType address.city')
    .lean();

  await AdminAuditLog.create({
    targetType: 'INSPECTION',
    targetId: assignment._id,
    action: `Reassigned Inspection to ${officer.name}`,
    previousStatus: prevStatus,
    newStatus: assignment.status,
    actorId: new Types.ObjectId(actor.id),
    actorName,
    actorRole: actor.role,
    remarks: `Rescheduled visit: ${formatDateLabel(input.scheduledAt)}`,
  });

  await syncInstitutionVerificationTrackingFromCanonical(
    assignment.institutionId,
    { resetRescheduleFlags: true }
  );

  const assignmentIdStr = assignment._id.toString();
  const instName = inst?.name ?? 'Institution';
  const scheduledDateLabel = formatDateLabel(input.scheduledAt);
  const eventStamp = Date.now();

  if (previousOfficerId !== officerObjectId.toString()) {
    await Promise.all([
      createNotificationSafe({
        recipientUserId: officerObjectId,
        eventKey: `inspection-reassigned-in:${assignmentIdStr}:${officerObjectId.toString()}:${eventStamp}`,
        eventType: 'INSPECTION_ASSIGNED',
        toastType: 'INFO',
        title: 'New Inspection Assigned',
        message: `Admin assigned you to inspect ${instName} on ${scheduledDateLabel}.`,
        relatedAssignmentId: assignment._id,
        relatedInstitutionId: assignment.institutionId,
        destinationPath: `/assignments/${assignmentIdStr}`,
      }),
      createNotificationSafe({
        recipientUserId: previousOfficerId,
        eventKey: `inspection-reassigned-out:${assignmentIdStr}:${previousOfficerId}:${eventStamp}`,
        eventType: 'INSPECTION_REASSIGNED',
        toastType: 'WARNING',
        title: 'Inspection Assignment Reassigned',
        message: `Your inspection assignment for ${instName} was reassigned to ${officer.name}.`,
        relatedAssignmentId: assignment._id,
        relatedInstitutionId: assignment.institutionId,
        destinationPath: '/assignments',
      }),
    ]);
  } else {
    await createNotificationSafe({
      recipientUserId: officerObjectId,
      eventKey: `inspection-rescheduled:${assignmentIdStr}:${rescheduledDate.toISOString()}:${eventStamp}`,
      eventType: 'INSPECTION_RESCHEDULED',
      toastType: 'INFO',
      title: 'Inspection Visit Rescheduled',
      message: `Admin rescheduled your inspection for ${instName} to ${scheduledDateLabel}.`,
      relatedAssignmentId: assignment._id,
      relatedInstitutionId: assignment.institutionId,
      destinationPath: `/assignments/${assignmentIdStr}`,
    });
  }

  return {
    id: assignment._id.toString(),
    institutionId: assignment.institutionId.toString(),
    institutionName: inst?.name ?? 'Institution',
    institutionType: inst?.institutionType ?? 'ORPHANAGE',
    city: inst?.address?.city ?? '',
    officerId: officer._id.toString(),
    officerName: officer.name,
    status: assignment.status,
    scheduledAt: formatDateLabel(assignment.scheduledDate ?? assignment.scheduledAt),
  };
}

export async function listPlatformUsers(query: {
  role?: UserRole;
  search?: string;
}) {
  const filter: Record<string, unknown> = {};
  if (query.role) {
    filter.role = query.role;
  }
  if (query.search) {
    const safe = escapeRegex(query.search);
    filter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { email: { $regex: safe, $options: 'i' } },
      { phone: { $regex: safe, $options: 'i' } },
    ];
  }

  const users = await User.find(filter)
    .sort({ createdAt: -1 })
    .select('name email phone role authProvider isActive createdAt')
    .lean();

  return users.map((u) => ({
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    phone: u.phone ?? null,
    role: u.role,
    authProvider: u.authProvider ?? 'LOCAL',
    isActive: Boolean(u.isActive),
    createdAt: formatDateLabel(u.createdAt),
  }));
}

export async function updatePlatformUserStatus(
  userId: string,
  isActive: boolean,
  actor: ActorIdentity
) {
  const targetId = validateObjectId(userId, 'user ID');
  if (targetId.toString() === actor.id && !isActive) {
    throw new AppError('You cannot deactivate your own active ADMIN account', 400);
  }

  const [target, actorName] = await Promise.all([
    User.findById(targetId).select(
      'name email phone role authProvider isActive createdAt'
    ),
    getAdminActorName(actor.id),
  ]);

  if (!target) {
    throw new AppError('User account not found', 404);
  }

  if (target.role === 'ADMIN' && !isActive) {
    throw new AppError(
      'Administrator accounts cannot be deactivated from standard user management',
      403
    );
  }

  const previousStatus = target.isActive ? 'ACTIVE' : 'INACTIVE';
  target.isActive = isActive;
  await target.save();

  await AdminAuditLog.create({
    targetType: 'USER',
    targetId: target._id,
    action: `${isActive ? 'Activated' : 'Deactivated'} user account (${target.name})`,
    previousStatus,
    newStatus: isActive ? 'ACTIVE' : 'INACTIVE',
    actorId: new Types.ObjectId(actor.id),
    actorName,
    actorRole: actor.role,
  });

  return {
    id: target._id.toString(),
    name: target.name,
    email: target.email,
    phone: target.phone ?? null,
    role: target.role,
    authProvider: target.authProvider ?? 'LOCAL',
    isActive: Boolean(target.isActive),
    createdAt: formatDateLabel(target.createdAt),
  };
}

export async function listAdminNeeds() {
  const needs = await NeedModel.find().sort({ createdAt: -1 }).lean();
  const instIds = Array.from(
    new Set(needs.map((n) => n.institutionId?.toString()).filter(Boolean))
  )
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));

  const institutions = instIds.length
    ? await Institution.find({ _id: { $in: instIds } })
        .select('name institutionType address.city location.area')
        .lean()
    : [];
  const instMap = new Map<
    string,
    {
      name: string;
      institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME';
      city: string;
      area: string;
    }
  >();
  for (const inst of institutions) {
    instMap.set(inst._id.toString(), {
      name: inst.name,
      institutionType: inst.institutionType,
      city: inst.address?.city ?? '',
      area: inst.location?.area ?? '',
    });
  }

  return needs.map((n) => {
    const instInfo = instMap.get(n.institutionId.toString());
    return {
      id: n._id.toString(),
      institutionId: n.institutionId.toString(),
      institutionName: instInfo?.name ?? 'Institution',
      institutionType: instInfo?.institutionType ?? 'ORPHANAGE',
      city: instInfo?.city ?? '',
      area: instInfo?.area ?? '',
      title: n.title,
      category: n.category,
      urgency: n.urgency,
      requiredQuantity: n.quantityRequired,
      remainingQuantity: n.remainingQuantity,
      unit: n.unit,
      status: mapNeedStatusToAdmin(n.status),
      occasionType:
        n.category === 'CELEBRATE_WITH_PURPOSE' ? 'CELEBRATE_WITH_PURPOSE' : undefined,
      createdAt: formatDateLabel(n.createdAt),
    };
  });
}

export async function listAdminDonations() {
  const donations = await Donation.find().sort({ createdAt: -1 }).lean();
  return donations.map((d) => ({
    id: d._id.toString(),
    donorName: d.actualDonorName || d.donorName,
    needTitle: d.needTitle,
    institutionName: d.institutionName,
    category: d.category,
    contributionType:
      d.contributionType === 'COMMUNITY' ? 'COMMUNITY' : 'INDIVIDUAL',
    communityName: d.communityName ?? undefined,
    quantity: d.quantity,
    unit: d.unit,
    status: mapDonationStatusToAdmin(d.status),
    createdAt: d.submittedAtLabel || formatDateLabel(d.createdAt),
  }));
}

export async function listAdminFoodOffers() {
  const [offers, restaurants] = await Promise.all([
    FoodOffer.find().sort({ createdAt: -1 }).lean(),
    Restaurant.find().select('city').lean(),
  ]);
  const cityMap = new Map<string, string>();
  for (const r of restaurants) {
    cityMap.set(r._id.toString(), r.city);
  }
  return offers.map((fo) => ({
    id: fo._id.toString(),
    restaurantName: fo.restaurantName,
    title: fo.itemName,
    servings: fo.quantity,
    city: cityMap.get(fo.restaurantId.toString()) ?? 'Local',
    collectionWindow:
      fo.pickupWindowLabel ||
      (fo.availableUntil ? formatDateTimeLabel(fo.availableUntil) : 'Scheduled'),
    safetyVerified: fo.eligibilityStatus === 'ELIGIBLE',
    status: mapFoodOfferStatusToAdmin(fo.offerStatus),
  }));
}

export async function listAdminComplaints() {
  const complaints = await PlatformComplaint.find()
    .sort({ createdAt: -1 })
    .lean();
  return complaints.map((c) => ({
    id: c._id.toString(),
    category: c.category,
    raisedByName: c.raisedByName,
    targetName: c.targetName,
    summary: c.summary,
    status: c.status,
    createdAt: formatDateLabel(c.createdAt),
  }));
}

export async function getAdminReportsAnalytics() {
  const now = new Date();
  const sixWeeksAgo = new Date(now);
  sixWeeksAgo.setDate(now.getDate() - 42);

  const [
    institutions,
    restaurants,
    officers,
    assignments,
    donations,
  ] = await Promise.all([
    Institution.find().select('verificationStatus').lean(),
    Restaurant.find().select('applicationStatus').lean(),
    User.find({ role: 'VERIFICATION_OFFICER' }).select('name').lean(),
    InspectionAssignment.find().select('officerId status').lean(),
    Donation.find({ createdAt: { $gte: sixWeeksAgo } })
      .select('createdAt')
      .lean(),
  ]);

  const institutionStats = {
    total: institutions.length,
    approved: institutions.filter((i) => i.verificationStatus === 'APPROVED').length,
    pending: institutions.filter((i) =>
      ['PENDING', 'UNDER_REVIEW', 'NOT_SUBMITTED'].includes(i.verificationStatus)
    ).length,
    rejected: institutions.filter((i) => i.verificationStatus === 'REJECTED').length,
  };

  const restaurantStats = {
    total: restaurants.length,
    approved: restaurants.filter((r) => r.applicationStatus === 'APPROVED').length,
    pending: restaurants.filter((r) =>
      [
        'SUBMITTED',
        'PENDING',
        'PENDING_REVIEW',
        'UNDER_REVIEW',
        'CORRECTION_REQUIRED',
        'CORRECTIONS_REQUIRED',
      ].includes(r.applicationStatus)
    ).length,
    rejected: restaurants.filter((r) => r.applicationStatus === 'REJECTED').length,
  };

  const bucketLabels: Array<{ label: string; start: number; end: number; count: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const startDate = new Date(now);
    startDate.setDate(now.getDate() - (i + 1) * 7);
    const endDate = new Date(now);
    endDate.setDate(now.getDate() - i * 7);
    bucketLabels.push({
      label: endDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      start: startDate.getTime(),
      end: endDate.getTime(),
      count: 0,
    });
  }

  for (const d of donations) {
    const ts = new Date(d.createdAt).getTime();
    const bucket = bucketLabels.find((b) => ts >= b.start && ts <= b.end);
    if (bucket) {
      bucket.count += 1;
    }
  }

  const donationTrend = bucketLabels.map(({ label, count }) => ({
    label,
    count,
  }));

  const officerMap = new Map<
    string,
    { officerId: string; officerName: string; assignedCount: number; completedCount: number; reinspectionCount: number }
  >();
  for (const o of officers) {
    const id = o._id.toString();
    officerMap.set(id, {
      officerId: id,
      officerName: o.name,
      assignedCount: 0,
      completedCount: 0,
      reinspectionCount: 0,
    });
  }

  for (const a of assignments) {
    const id = a.officerId.toString();
    const row = officerMap.get(id);
    if (!row) continue;
    row.assignedCount += 1;
    if (a.status === 'COMPLETED') row.completedCount += 1;
    if (a.status === 'REINSPECTION_REQUESTED') row.reinspectionCount += 1;
  }

  return {
    verificationBreakdown: [
      { label: 'Approved Institutions', count: institutionStats.approved },
      { label: 'Pending Institutions', count: institutionStats.pending },
      { label: 'Approved Restaurants', count: restaurantStats.approved },
      { label: 'Pending Restaurants', count: restaurantStats.pending },
    ],
    institutionStats,
    restaurantStats,
    donationTrend,
    officerPerformance: Array.from(officerMap.values()),
  };
}
