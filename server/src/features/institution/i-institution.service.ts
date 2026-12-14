import mongoose, { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import {
  isValidCoordinates,
  normalizeCoordinates,
} from '../../services/location.service';
import {
  IInstitution,
  IInstitutionAttachedDocument,
  IInstitutionRepresentativeProfile,
  IInstitutionVerificationTracking,
  Institution,
  InstitutionDocumentCategory,
  InstitutionType,
  VerificationStatus,
} from '../../models/institution.model';
import { InspectionAssignment } from '../../models/inspection.model';
import { User, UserRole } from '../../models/user.model';
import {
  canExecuteModelMethod,
  loadCanonicalVerificationState,
  projectCanonicalVerificationTracking,
} from '../../services/canonicalVerification.service';
import { createNotificationSafe } from '../notifications/notification.service';
import { SpecialOccasionRequest } from '../donor/d-occasion.model';
import {
  AllowedDocumentMimeType,
  InstitutionDocumentModel,
} from './i-institution-document.model';
import {
  checkPrivateInstitutionDocumentExists,
  deletePrivateInstitutionDocument,
  readPrivateInstitutionDocument,
  savePrivateInstitutionDocument,
  validateUploadedDocumentBinary,
} from './i-institution-storage';
import type {
  CreateInstitutionApplicationInput,
  DashboardContributionSummaryDto,
  DashboardNeedSummaryDto,
  DashboardOccasionRequestDto,
  InstitutionDashboardSummaryDto,
  SafeInstitutionApplicationDto,
  SafeInstitutionDocumentDto,
  SafeVerificationTrackingDto,
} from './i-institution.types';

const ACTIVE_APPLICATION_STATUSES: ReadonlyArray<VerificationStatus> = [
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
];

const REQUIRED_DOCUMENT_CATEGORIES: ReadonlyArray<InstitutionDocumentCategory> = [
  'REGISTRATION_CERTIFICATE',
  'ADDRESS_PROOF',
  'REPRESENTATIVE_AUTHORIZATION',
];

interface RepresentativeRecord {
  _id?: { toString(): string };
  id?: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
}

interface StoredDocumentEntity {
  _id?: { toString(): string };
  id?: string;
  ownerUserId: Types.ObjectId | string;
  institutionId?: Types.ObjectId | string;
  category: InstitutionDocumentCategory;
  originalFileName: string;
  storageKey?: string;
  gridFsFileId?: string;
  mimeType: AllowedDocumentMimeType;
  sizeBytes: number;
  createdAt?: Date | string;
}

interface InstitutionRecord {
  _id?: { toString(): string };
  id?: string;
  name: string;
  institutionType: InstitutionType;
  registrationNumber?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity?: number;
  address: IInstitution['address'];
  location?: IInstitution['location'];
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

interface DtoFallback {
  registrationNumber?: string | null;
  district?: string;
  residentCapacity?: number | null;
  designation?: string;
  representativeContactPhone?: string;
  documents?: SafeInstitutionDocumentDto[];
  declarationAccepted?: boolean;
  assignedOfficerName?: string | null;
  verificationTracking?: Partial<IInstitutionVerificationTracking>;
  documentAvailabilityMap?: Map<string, boolean>;
}

async function resolveWithSelect<T>(
  queryOrPromise: unknown,
  fields: string
): Promise<T | null> {
  if (
    queryOrPromise &&
    typeof (queryOrPromise as { select?: unknown }).select === 'function'
  ) {
    return (
      queryOrPromise as { select: (selected: string) => Promise<T | null> }
    ).select(fields);
  }
  return queryOrPromise as Promise<T | null>;
}

function toIsoString(value: Date | string | undefined): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

function toNullableIsoString(value: Date | string | undefined | null): string | null {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return null;
}

function resolveEntityId(record: { _id?: { toString(): string }; id?: string }): string {
  if (typeof record.id === 'string' && record.id.trim()) {
    return record.id;
  }
  return record._id ? record._id.toString() : '';
}

function isRegistrationNumberConflictError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const candidate = error as { code?: unknown; keyPattern?: Record<string, unknown> };
  return (
    candidate.code === 11000 &&
    Boolean(candidate.keyPattern && 'registrationNumber' in candidate.keyPattern)
  );
}

function buildDocumentContentPath(documentId: string): string {
  return `/api/institutions/documents/${documentId}/content`;
}

function toSafeDocumentDto(doc: StoredDocumentEntity): SafeInstitutionDocumentDto {
  const id = resolveEntityId(doc);
  return {
    id,
    category: doc.category,
    originalFileName: doc.originalFileName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    uploadedAt: toIsoString(doc.createdAt),
    contentPath: buildDocumentContentPath(id),
  };
}

export function toSafeVerificationTracking(
  tracking: Partial<IInstitutionVerificationTracking> | undefined,
  assignedOfficerName: string | null
): SafeVerificationTrackingDto {
  return {
    assignedOfficerId: tracking?.assignedOfficerId
      ? tracking.assignedOfficerId.toString()
      : null,
    assignedOfficerName,
    assignedAt: toNullableIsoString(tracking?.assignedAt),
    visitStatus: tracking?.visitStatus ?? 'NOT_SCHEDULED',
    appointmentDate: toNullableIsoString(tracking?.appointmentDate),
    appointmentTime: tracking?.appointmentTime?.trim() || null,
    visitAcknowledgedAt: toNullableIsoString(tracking?.visitAcknowledgedAt),
    visitRescheduleRequested: Boolean(tracking?.visitRescheduleRequested),
    visitRescheduleRequestedAt: toNullableIsoString(
      tracking?.visitRescheduleRequestedAt
    ),
    visitReschedulePreferredDate: toNullableIsoString(
      tracking?.visitReschedulePreferredDate
    ),
    visitReschedulePreferredTime:
      tracking?.visitReschedulePreferredTime?.trim() || null,
    visitRescheduleReason: tracking?.visitRescheduleReason?.trim() || null,
    visitCompletedAt: toNullableIsoString(tracking?.visitCompletedAt),
    authorizedVisitNotes: tracking?.authorizedVisitNotes?.trim() || null,
    inspectionRecommendation: tracking?.inspectionRecommendation ?? null,
    inspectionFindings: tracking?.inspectionFindings?.trim() || null,
    inspectionReportSubmitted: Boolean(tracking?.inspectionReportSubmitted),
    inspectionReportSubmittedAt: toNullableIsoString(
      tracking?.inspectionReportSubmittedAt
    ),
    decidedAt: toNullableIsoString(tracking?.decidedAt),
  };
}

export function toSafeInstitutionDto(
  institution: InstitutionRecord,
  representative: {
    userId: string;
    fullName: string;
    email: string;
    phone: string;
  },
  fallback: DtoFallback = {}
): SafeInstitutionApplicationDto {
  const storedDocuments: SafeInstitutionDocumentDto[] = Array.isArray(institution.documents)
    ? institution.documents.map((doc) => {
        const docId = doc.documentId.toString();
        const available = fallback.documentAvailabilityMap?.get(docId);
        return {
          id: docId,
          category: doc.category,
          originalFileName: doc.originalFileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          uploadedAt: toIsoString(doc.uploadedAt),
          contentPath: buildDocumentContentPath(docId),
          ...(available !== undefined ? { fileAvailable: available } : {}),
        };
      })
    : (fallback.documents ?? []);

  return {
    id: resolveEntityId(institution),
    name: institution.name,
    institutionType: institution.institutionType,
    registrationNumber:
      institution.registrationNumber ?? fallback.registrationNumber ?? null,
    description: institution.description,
    contactEmail: institution.contactEmail,
    contactPhone: institution.contactPhone,
    residentCapacity:
      institution.residentCapacity ?? fallback.residentCapacity ?? null,
    address: {
      street: institution.address.street,
      district:
        institution.address.district ??
        fallback.district ??
        institution.address.city,
      state: institution.address.state,
      postalCode: institution.address.postalCode,
      country: institution.address.country || 'India',
    },
    ...(institution.location
      ? {
          location: {
            ...(institution.location.area ? { area: institution.location.area } : {}),
            ...(isValidCoordinates(
              institution.location.latitude,
              institution.location.longitude
            )
              ? {
                  latitude: institution.location.latitude,
                  longitude: institution.location.longitude,
                }
              : {}),
          },
        }
      : {}),
    representative: {
      userId: representative.userId,
      fullName: representative.fullName,
      designation:
        institution.representativeProfile?.designation ??
        fallback.designation ??
        'Institution Representative',
      email: representative.email,
      contactPhone:
        institution.representativeProfile?.contactPhone ??
        fallback.representativeContactPhone ??
        representative.phone ??
        '',
    },
    documents: storedDocuments,
    declarationAccepted:
      institution.declarationAccepted ?? fallback.declarationAccepted ?? false,
    verificationStatus: institution.verificationStatus,
    verificationTracking: toSafeVerificationTracking(
      fallback.verificationTracking ?? institution.verificationTracking,
      fallback.assignedOfficerName ?? null
    ),
    rejectionReason:
      institution.verificationStatus === 'REJECTED'
        ? (institution.rejectionReason ?? null)
        : null,
    submittedAt: toNullableIsoString(institution.submittedAt ?? institution.createdAt),
    isActive: institution.isActive,
    createdAt: toIsoString(institution.createdAt),
    updatedAt: toIsoString(institution.updatedAt),
  };
}

async function loadAuthorizedRepresentative(
  authenticatedUserId: string
): Promise<{
  userId: string;
  fullName: string;
  email: string;
  phone: string;
}> {
  if (!Types.ObjectId.isValid(authenticatedUserId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }

  const representative = await resolveWithSelect<RepresentativeRecord>(
    User.findById(authenticatedUserId),
    'name email phone role isActive'
  );

  if (!representative || !representative.isActive) {
    throw new AppError('Account is inactive or no longer exists', 401);
  }

  if (representative.role !== 'INSTITUTION_REPRESENTATIVE') {
    throw new AppError(
      'Only institution representative accounts can access institution onboarding',
      403
    );
  }

  return {
    userId: resolveEntityId(representative) || authenticatedUserId,
    fullName: representative.name,
    email: representative.email,
    phone: representative.phone ?? '',
  };
}

export async function uploadInstitutionDocument(
  authenticatedUserId: string,
  category: InstitutionDocumentCategory,
  file: {
    originalFileName: string;
    mimeType: string;
    buffer: Buffer;
  }
): Promise<SafeInstitutionDocumentDto> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  const validated = validateUploadedDocumentBinary({
    originalFileName: file.originalFileName,
    declaredMimeType: file.mimeType,
    buffer: file.buffer,
  });

  const stored = await savePrivateInstitutionDocument(validated, {
    ownerUserId: representative.userId,
    category,
  });

  try {
    const createdDoc = (await InstitutionDocumentModel.create({
      ownerUserId: new Types.ObjectId(representative.userId),
      category,
      originalFileName: validated.safeOriginalName,
      storageKey: stored.storageKey,
      storageDriver: stored.storageDriver,
      ...(stored.gridFsFileId ? { gridFsFileId: stored.gridFsFileId } : {}),
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      sha256: validated.sha256,
    })) as unknown as StoredDocumentEntity;

    return toSafeDocumentDto(createdDoc);
  } catch (error) {
    await deletePrivateInstitutionDocument({
      storageKey: stored.storageKey,
      gridFsFileId: stored.gridFsFileId,
    });
    throw error;
  }
}

export async function getInstitutionDocumentContent(
  requesterId: string,
  requesterRole: UserRole,
  documentId: string
): Promise<{
  buffer: Buffer;
  mimeType: AllowedDocumentMimeType;
  originalFileName: string;
}> {
  if (!Types.ObjectId.isValid(documentId)) {
    throw new AppError('Invalid document identifier', 400);
  }

  const doc = await resolveWithSelect<StoredDocumentEntity>(
    InstitutionDocumentModel.findById(documentId),
    '+storageKey +gridFsFileId ownerUserId institutionId category originalFileName mimeType sizeBytes'
  );

  if (!doc) {
    throw new AppError('Document not found', 404);
  }

  const isAdmin = requesterRole === 'ADMIN';
  const isOfficer = requesterRole === 'VERIFICATION_OFFICER';
  const isOwner = doc.ownerUserId.toString() === requesterId;

  if (!isAdmin && !isOwner) {
    if (!isOfficer || !doc.institutionId) {
      throw new AppError('You do not have permission to view this document', 403);
    }

    const instObjId = new Types.ObjectId(doc.institutionId.toString());
    const officerObjId = new Types.ObjectId(requesterId);

    let hasCanonicalAssignment = false;
    if (canExecuteModelMethod(InspectionAssignment, 'findOne')) {
      const assignment = await InspectionAssignment.findOne({
        institutionId: instObjId,
        officerId: officerObjId,
        status: { $ne: 'CANCELLED' },
      });
      hasCanonicalAssignment = Boolean(assignment);
    }

    const assignedInstitution = hasCanonicalAssignment
      ? true
      : Boolean(
          await Institution.findOne({
            _id: instObjId,
            isActive: true,
            'verificationTracking.assignedOfficerId': officerObjId,
          })
        );

    if (!assignedInstitution) {
      throw new AppError(
        'You can only access verification documents for institutions assigned to you',
        403
      );
    }
  }

  if (!doc.storageKey && !doc.gridFsFileId) {
    throw new AppError('Document storage reference is unavailable', 500);
  }

  const buffer = await readPrivateInstitutionDocument({
    storageKey: doc.storageKey,
    gridFsFileId: doc.gridFsFileId,
    originalFileName: doc.originalFileName,
  });

  return {
    buffer,
    mimeType: doc.mimeType,
    originalFileName: doc.originalFileName,
  };
}

export async function deleteInstitutionDocument(
  authenticatedUserId: string,
  documentId: string
): Promise<void> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);

  if (!Types.ObjectId.isValid(documentId)) {
    throw new AppError('Invalid document identifier', 400);
  }

  const doc = await resolveWithSelect<StoredDocumentEntity>(
    InstitutionDocumentModel.findById(documentId),
    '+storageKey +gridFsFileId ownerUserId institutionId'
  );

  if (!doc) {
    throw new AppError('Document not found', 404);
  }

  if (doc.ownerUserId.toString() !== representative.userId) {
    throw new AppError('You do not have permission to delete this document', 403);
  }

  if (doc.institutionId) {
    throw new AppError(
      'Documents attached to a submitted institution application cannot be deleted',
      409,
      'DOCUMENT_LOCKED'
    );
  }

  await InstitutionDocumentModel.deleteOne({ _id: new Types.ObjectId(documentId) });
  if (doc.storageKey || doc.gridFsFileId) {
    await deletePrivateInstitutionDocument({
      storageKey: doc.storageKey,
      gridFsFileId: doc.gridFsFileId,
    });
  }
}

export async function createInstitutionApplication(
  authenticatedUserId: string,
  input: CreateInstitutionApplicationInput
): Promise<SafeInstitutionApplicationDto> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  const representativeObjectId = new Types.ObjectId(representative.userId);

  const existingApplication = (await Institution.findOne({
    representatives: representativeObjectId,
    isActive: true,
    verificationStatus: { $in: [...ACTIVE_APPLICATION_STATUSES] },
  })) as InstitutionRecord | null;

  if (existingApplication) {
    throw new AppError(
      'An active institution onboarding application already exists for your account',
      409,
      'DUPLICATE_INSTITUTION_APPLICATION'
    );
  }

  const existingRegNumber = (await Institution.findOne({
    registrationNumber: input.registrationNumber,
  })) as InstitutionRecord | null;

  if (existingRegNumber) {
    throw new AppError(
      'An institution with this government registration number is already registered',
      409,
      'DUPLICATE_REGISTRATION_NUMBER'
    );
  }

  const requestedObjectIds = input.documentIds.map((id) => new Types.ObjectId(id));
  const uploadedDocs = (await InstitutionDocumentModel.find({
    _id: { $in: requestedObjectIds },
    ownerUserId: representativeObjectId,
  })) as unknown as StoredDocumentEntity[];

  if (uploadedDocs.length !== input.documentIds.length) {
    throw new AppError(
      'One or more uploaded verification documents could not be verified for your account',
      400,
      'INVALID_DOCUMENT_REFERENCES'
    );
  }

  const uploadedCategories = new Set(uploadedDocs.map((doc) => doc.category));
  const missingCategories = REQUIRED_DOCUMENT_CATEGORIES.filter(
    (category) => !uploadedCategories.has(category)
  );

  if (missingCategories.length > 0) {
    throw new AppError(
      `Required verification documents missing: ${missingCategories.join(', ')}`,
      400,
      'MISSING_REQUIRED_DOCUMENTS'
    );
  }

  const attachedDocuments: IInstitutionAttachedDocument[] = uploadedDocs.map((doc) => ({
    documentId: new Types.ObjectId(resolveEntityId(doc)),
    category: doc.category,
    originalFileName: doc.originalFileName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    uploadedAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
  }));

  const institutionLabel =
    input.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-age home';
  const resolvedDescription =
    input.description?.trim() ||
    `${institutionLabel} serving ${input.residentCapacity} residents in ${input.address.district}, ${input.address.state}.`;
  const resolvedRepresentativePhone =
    input.representativeContactPhone?.trim() ||
    representative.phone?.trim() ||
    input.contactPhone.trim();
  const submittedAt = new Date();

  try {
    const createdInstitution = (await Institution.create({
      name: input.name,
      institutionType: input.institutionType,
      registrationNumber: input.registrationNumber,
      description: resolvedDescription,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
      residentCapacity: input.residentCapacity,
      address: {
        street: input.address.street,
        city: input.address.district,
        district: input.address.district,
        state: input.address.state,
        postalCode: input.address.postalCode,
        country: input.address.country?.trim() || 'India',
      },
      location: (() => {
        const coords = normalizeCoordinates(
          input.location?.latitude,
          input.location?.longitude
        );
        return {
          area: input.location?.area?.trim() || input.address.district,
          ...(coords
            ? { latitude: coords.latitude, longitude: coords.longitude }
            : {}),
        };
      })(),
      representatives: [representativeObjectId],
      representativeProfile: {
        userId: representativeObjectId,
        designation: input.representativeDesignation,
        contactPhone: resolvedRepresentativePhone,
      },
      documents: attachedDocuments,
      declarationAccepted: true,
      declarationAcceptedAt: submittedAt,
      // Security invariant: initial submitted status & tracking are server-controlled.
      verificationStatus: 'PENDING',
      verificationTracking: {
        visitStatus: 'NOT_SCHEDULED',
        inspectionReportSubmitted: false,
      },
      submittedAt,
      isActive: true,
    })) as unknown as InstitutionRecord;

    const createdInstitutionId = resolveEntityId(createdInstitution);
    if (Types.ObjectId.isValid(createdInstitutionId)) {
      await InstitutionDocumentModel.updateMany(
        { _id: { $in: requestedObjectIds }, ownerUserId: representativeObjectId },
        { $set: { institutionId: new Types.ObjectId(createdInstitutionId) } }
      );
    }

    return toSafeInstitutionDto(createdInstitution, representative, {
      registrationNumber: input.registrationNumber,
      district: input.address.district,
      residentCapacity: input.residentCapacity,
      designation: input.representativeDesignation,
      representativeContactPhone: resolvedRepresentativePhone,
      documents: uploadedDocs.map(toSafeDocumentDto),
      declarationAccepted: true,
    });
  } catch (error: unknown) {
    if (isRegistrationNumberConflictError(error)) {
      throw new AppError(
        'An institution with this government registration number is already registered',
        409,
        'DUPLICATE_REGISTRATION_NUMBER'
      );
    }
    throw error;
  }
}

export async function getMyInstitutionApplication(
  authenticatedUserId: string
): Promise<SafeInstitutionApplicationDto | null> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  const representativeObjectId = new Types.ObjectId(representative.userId);

  const institution = (await Institution.findOne({
    representatives: representativeObjectId,
    isActive: true,
  })) as InstitutionRecord | null;

  if (!institution) {
    return null;
  }

  const hydratedTracking = await hydrateCanonicalTrackingForInstitution(
    institution
  );

  const documentAvailabilityMap = new Map<string, boolean>();
  if (mongoose.connection.readyState === 1 && Array.isArray(institution.documents)) {
    await Promise.all(
      institution.documents.map(async (doc) => {
        const docId = doc.documentId.toString();
        let storageKey = (
          doc as IInstitutionAttachedDocument & { storageKey?: string }
        ).storageKey;
        let gridFsFileId: string | undefined;
        if (Types.ObjectId.isValid(docId)) {
          const rec = await InstitutionDocumentModel.findById(docId)
            .select('+storageKey +gridFsFileId')
            .lean();
          storageKey = storageKey ?? rec?.storageKey;
          gridFsFileId = rec?.gridFsFileId;
        }
        documentAvailabilityMap.set(
          docId,
          await checkPrivateInstitutionDocumentExists({
            storageKey,
            gridFsFileId,
          })
        );
      })
    );
  }

  return toSafeInstitutionDto(institution, representative, {
    assignedOfficerName: hydratedTracking.assignedOfficerName,
    verificationTracking: hydratedTracking.tracking,
    documentAvailabilityMap,
  });
}

export async function reuploadInstitutionDocument(
  authenticatedUserId: string,
  documentId: string,
  input: {
    originalFileName: string;
    mimeType: string;
    buffer: Buffer;
  }
): Promise<SafeInstitutionDocumentDto> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  if (!Types.ObjectId.isValid(documentId)) {
    throw new AppError('Invalid document identifier', 400);
  }

  const representativeObjectId = new Types.ObjectId(representative.userId);
  const existingDoc = await resolveWithSelect<StoredDocumentEntity>(
    InstitutionDocumentModel.findById(documentId),
    '+storageKey +gridFsFileId ownerUserId institutionId category originalFileName mimeType sizeBytes sha256 storageDriver createdAt'
  );

  if (!existingDoc) {
    throw new AppError('Document not found', 404);
  }

  const ownerMatches = existingDoc.ownerUserId.toString() === representative.userId;
  const institution = (await Institution.findOne({
    representatives: representativeObjectId,
    isActive: true,
    ...(existingDoc.institutionId ? { _id: existingDoc.institutionId } : {}),
  })) as InstitutionRecord | null;

  if (!ownerMatches && !institution) {
    throw new AppError('You do not have permission to replace this document', 403);
  }

  const validated = validateUploadedDocumentBinary({
    originalFileName: input.originalFileName,
    declaredMimeType: input.mimeType,
    buffer: input.buffer,
  });

  const savedFile = await savePrivateInstitutionDocument(validated, {
    ownerUserId: representative.userId,
    category: existingDoc.category,
  });
  const oldStorageKey = existingDoc.storageKey;
  const oldGridFsFileId = existingDoc.gridFsFileId;

  try {
    const updateDocQuery = savedFile.gridFsFileId
      ? {
          $set: {
            originalFileName: validated.safeOriginalName,
            mimeType: validated.mimeType,
            sizeBytes: validated.sizeBytes,
            sha256: validated.sha256,
            storageKey: savedFile.storageKey,
            storageDriver: savedFile.storageDriver,
            gridFsFileId: savedFile.gridFsFileId,
          },
        }
      : {
          $set: {
            originalFileName: validated.safeOriginalName,
            mimeType: validated.mimeType,
            sizeBytes: validated.sizeBytes,
            sha256: validated.sha256,
            storageKey: savedFile.storageKey,
            storageDriver: savedFile.storageDriver,
          },
          $unset: { gridFsFileId: 1 },
        };

    const updatedDoc = await InstitutionDocumentModel.findByIdAndUpdate(
      existingDoc._id ? existingDoc._id.toString() : documentId,
      updateDocQuery,
      { new: true, runValidators: true }
    );

    const targetInstId = existingDoc.institutionId ?? (institution ? resolveEntityId(institution) : undefined);
    if (targetInstId) {
      await Institution.updateOne(
        {
          _id: new Types.ObjectId(targetInstId.toString()),
          'documents.documentId': new Types.ObjectId(documentId),
        },
        {
          $set: {
            'documents.$.originalFileName': validated.safeOriginalName,
            'documents.$.mimeType': validated.mimeType,
            'documents.$.sizeBytes': validated.sizeBytes,
            'documents.$.storageKey': savedFile.storageKey,
            'documents.$.uploadedAt': new Date(),
          },
        }
      );
    }

    if ((oldStorageKey && oldStorageKey !== savedFile.storageKey) || (oldGridFsFileId && oldGridFsFileId !== savedFile.gridFsFileId)) {
      await deletePrivateInstitutionDocument({
        storageKey: oldStorageKey,
        gridFsFileId: oldGridFsFileId,
      }).catch(() => undefined);
    }

    const dto = toSafeDocumentDto((updatedDoc ?? existingDoc) as unknown as StoredDocumentEntity);
    return { ...dto, fileAvailable: true };
  } catch (error) {
    await deletePrivateInstitutionDocument({
      storageKey: savedFile.storageKey,
      gridFsFileId: savedFile.gridFsFileId,
    }).catch(() => undefined);
    throw error;
  }
}

const ACTIVE_NEED_STATUSES = ['OPEN', 'ACTIVE', 'PUBLISHED', 'PARTIALLY_FULFILLED'];
const FULFILLED_NEED_STATUSES = ['FULFILLED', 'COMPLETED'];

function mapNeedDoc(raw: Record<string, unknown>): DashboardNeedSummaryDto {
  return {
    id: raw._id ? String(raw._id) : '',
    title: typeof raw.title === 'string' ? raw.title : 'Institutional Need',
    category: typeof raw.category === 'string' ? raw.category : 'ESSENTIALS',
    quantityRequired:
      typeof raw.quantityRequired === 'number' ? raw.quantityRequired : 0,
    remainingQuantity:
      typeof raw.remainingQuantity === 'number' ? raw.remainingQuantity : 0,
    unit: typeof raw.unit === 'string' ? raw.unit : 'units',
    urgency: typeof raw.urgency === 'string' ? raw.urgency : 'NORMAL',
    status: typeof raw.status === 'string' ? raw.status : 'OPEN',
    createdAt: toIsoString(raw.createdAt as Date | string | undefined),
  };
}

function mapContributionDoc(
  raw: Record<string, unknown>
): DashboardContributionSummaryDto {
  const rawSource =
    typeof raw.sourceType === 'string'
      ? raw.sourceType
      : typeof raw.contributionType === 'string'
        ? raw.contributionType
        : undefined;

  return {
    id: raw._id ? String(raw._id) : '',
    needTitle:
      typeof raw.needTitle === 'string' ? raw.needTitle : 'Community Contribution',
    donorName:
      rawSource === 'COMMUNITY' && typeof raw.communityName === 'string'
        ? raw.communityName
        : typeof raw.donorName === 'string'
          ? raw.donorName
          : 'HRIDAYA Donor',
    ...(rawSource ? { contributionType: rawSource } : {}),
    quantity: typeof raw.quantity === 'number' ? raw.quantity : 0,
    unit: typeof raw.unit === 'string' ? raw.unit : 'units',
    status: typeof raw.status === 'string' ? raw.status : 'SUBMITTED',
    createdAt: toIsoString(raw.createdAt as Date | string | undefined),
  };
}

async function queryInstitutionOperationalData(
  institutionObjectId: Types.ObjectId
): Promise<{
  stats: InstitutionDashboardSummaryDto['stats'];
  recentRequests: DashboardNeedSummaryDto[];
  recentContributions: DashboardContributionSummaryDto[];
}> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return {
      stats: {
        activeRequests: 0,
        incomingContributions: 0,
        fulfilledRequests: 0,
      },
      recentRequests: [],
      recentContributions: [],
    };
  }

  const db = mongoose.connection.db;
  const needsCol = db.collection('needs');
  const donationsCol = db.collection('donations');

  const [
    activeRequests,
    fulfilledRequests,
    incomingContributions,
    rawRecentRequests,
    rawRecentContributions,
  ] = await Promise.all([
    needsCol.countDocuments({
      institutionId: institutionObjectId,
      status: { $in: ACTIVE_NEED_STATUSES },
    }),
    needsCol.countDocuments({
      institutionId: institutionObjectId,
      status: { $in: FULFILLED_NEED_STATUSES },
    }),
    donationsCol.countDocuments({
      institutionId: institutionObjectId,
      status: { $nin: ['CANCELLED', 'REJECTED'] },
    }),
    needsCol
      .find({
        institutionId: institutionObjectId,
        status: { $in: ACTIVE_NEED_STATUSES },
      })
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray(),
    donationsCol
      .find({ institutionId: institutionObjectId })
      .sort({ createdAt: -1 })
      .limit(2)
      .toArray(),
  ]);

  return {
    stats: {
      activeRequests,
      incomingContributions,
      fulfilledRequests,
    },
    recentRequests: rawRecentRequests.map((doc) =>
      mapNeedDoc(doc as Record<string, unknown>)
    ),
    recentContributions: rawRecentContributions.map((doc) =>
      mapContributionDoc(doc as Record<string, unknown>)
    ),
  };
}

export interface ApprovedInstitutionContext {
  representative: {
    userId: string;
    fullName: string;
    email: string;
    phone: string;
  };
  representativeObjectId: Types.ObjectId;
  institution: InstitutionRecord;
  institutionId: string;
  institutionObjectId: Types.ObjectId;
}

export async function requireApprovedInstitutionContext(
  authenticatedUserId: string
): Promise<ApprovedInstitutionContext> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  const representativeObjectId = new Types.ObjectId(representative.userId);

  const institution = (await Institution.findOne({
    representatives: representativeObjectId,
    isActive: true,
  })) as InstitutionRecord | null;

  if (!institution) {
    throw new AppError(
      'Complete institution onboarding before accessing institutional operations',
      403,
      'INSTITUTION_NOT_ONBOARDED'
    );
  }

  if (institution.verificationStatus !== 'APPROVED') {
    throw new AppError(
      'Operational features are restricted until your institution verification is APPROVED',
      403,
      'INSTITUTION_NOT_APPROVED'
    );
  }

  const institutionId = resolveEntityId(institution);
  const institutionObjectId = Types.ObjectId.isValid(institutionId)
    ? new Types.ObjectId(institutionId)
    : representativeObjectId;

  return {
    representative,
    representativeObjectId,
    institution,
    institutionId: institutionObjectId.toString(),
    institutionObjectId,
  };
}

export async function getInstitutionDashboardSummary(
  authenticatedUserId: string
): Promise<InstitutionDashboardSummaryDto> {
  const { representative, institution, institutionObjectId } =
    await requireApprovedInstitutionContext(authenticatedUserId);

  const operational = await queryInstitutionOperationalData(institutionObjectId);
  const occasionDocs = mongoose.connection.readyState === 1
    ? await SpecialOccasionRequest.find({ institutionId: institutionObjectId })
        .sort({ createdAt: -1 })
    : [];

  return {
    institution: toSafeInstitutionDto(institution, representative),
    stats: operational.stats,
    recentRequests: operational.recentRequests,
    recentContributions: operational.recentContributions,
    occasionRequests: occasionDocs.map((doc): DashboardOccasionRequestDto => ({
      id: String(doc._id),
      donorId: String(doc.donorId),
      donorName: doc.donorName,
      title: doc.title,
      occasionCategory: doc.occasionCategory,
      occasionDate: doc.occasionDate,
      description: doc.description,
      contributionTypes: doc.contributionTypes,
      proposedActivities: doc.proposedActivities,
      itinerary: doc.itinerary,
      status: doc.status,
      submittedAtLabel: doc.submittedAtLabel,
      institutionRemarks: doc.institutionRemarks,
    })),
  };
}

export async function decideInstitutionOccasionRequest(
  authenticatedUserId: string,
  requestId: string,
  decision: 'APPROVED' | 'REJECTED',
  remarks?: string
): Promise<DashboardOccasionRequestDto> {
  const { institutionObjectId, institution } =
    await requireApprovedInstitutionContext(authenticatedUserId);
  if (!Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid occasion request identifier', 400);
  }
  const request = await SpecialOccasionRequest.findOneAndUpdate(
    { _id: new Types.ObjectId(requestId), institutionId: institutionObjectId, status: 'PENDING' },
    { $set: { status: decision, institutionRemarks: remarks?.trim() || undefined } },
    { new: true }
  );
  if (!request) {
    throw new AppError('Pending occasion request not found', 404);
  }
  await createNotificationSafe({
    recipientUserId: request.donorId,
    eventKey: `occasion-${decision.toLowerCase()}-${request._id}`,
    eventType: decision === 'APPROVED' ? 'SPECIAL_OCCASION_APPROVED' : 'SPECIAL_OCCASION_REJECTED',
    toastType: decision === 'APPROVED' ? 'SUCCESS' : 'INFO',
    title: decision === 'APPROVED' ? 'Special occasion request accepted' : 'Special occasion request declined',
    message: `${institution.name} ${decision === 'APPROVED' ? 'accepted' : 'declined'} your request: ${request.title}.${request.institutionRemarks ? ` ${request.institutionRemarks}` : ''}`,
    relatedInstitutionId: institutionObjectId,
    destinationPath: '/donor',
  });
  return {
    id: String(request._id),
    donorId: String(request.donorId),
    donorName: request.donorName,
    title: request.title,
    occasionCategory: request.occasionCategory,
    occasionDate: request.occasionDate,
    description: request.description,
    contributionTypes: request.contributionTypes,
    proposedActivities: request.proposedActivities,
    itinerary: request.itinerary,
    status: request.status,
    submittedAtLabel: request.submittedAtLabel,
    institutionRemarks: request.institutionRemarks,
  };
}

export async function updateInstitutionProfile(
  authenticatedUserId: string,
  input: {
    description?: string;
    contactEmail?: string;
    contactPhone?: string;
    residentCapacity?: number;
    representativeDesignation?: string;
    representativeContactPhone?: string;
    location?: {
      area?: string;
      latitude?: number;
      longitude?: number;
    };
  }
): Promise<SafeInstitutionApplicationDto> {
  const { representative, institutionObjectId } =
    await requireApprovedInstitutionContext(authenticatedUserId);

  const updateFields: Record<string, unknown> = {};
  const unsetFields: Record<string, 1> = {};
  if (input.description !== undefined) {
    updateFields.description = input.description;
  }
  if (input.contactEmail !== undefined) {
    updateFields.contactEmail = input.contactEmail;
  }
  if (input.contactPhone !== undefined) {
    updateFields.contactPhone = input.contactPhone;
  }
  if (input.residentCapacity !== undefined) {
    updateFields.residentCapacity = input.residentCapacity;
  }
  if (input.representativeDesignation !== undefined) {
    updateFields['representativeProfile.designation'] = input.representativeDesignation;
  }
  if (input.representativeContactPhone !== undefined) {
    updateFields['representativeProfile.contactPhone'] = input.representativeContactPhone;
  }
  if (input.location !== undefined) {
    if (input.location.area !== undefined) {
      updateFields['location.area'] = input.location.area.trim();
    }
    const coords = normalizeCoordinates(
      input.location.latitude,
      input.location.longitude
    );
    if (coords) {
      updateFields['location.latitude'] = coords.latitude;
      updateFields['location.longitude'] = coords.longitude;
      updateFields['location.coordinateAccuracy'] = 'EXACT';
      updateFields['location.coordinateSource'] = 'MANUAL';
      updateFields['location.geocodingStatus'] = 'RESOLVED_EXACT';
      updateFields.geoLocation = {
        type: 'Point',
        coordinates: [coords.longitude, coords.latitude],
      };
      unsetFields['location.coordinateAttribution'] = 1;
      unsetFields['location.geocodingAttemptedAt'] = 1;
      unsetFields['location.geocodingError'] = 1;
    }
  }

  const updatedInstitution = (await Institution.findOneAndUpdate(
    {
      _id: institutionObjectId,
      isActive: true,
      verificationStatus: 'APPROVED',
    },
    {
      $set: updateFields,
      ...(Object.keys(unsetFields).length ? { $unset: unsetFields } : {}),
    },
    { new: true, runValidators: true }
  )) as InstitutionRecord | null;

  if (!updatedInstitution) {
    throw new AppError(
      'Unable to locate approved institution profile for update',
      404,
      'INSTITUTION_NOT_FOUND'
    );
  }

  return toSafeInstitutionDto(updatedInstitution, representative);
}

async function resolveAssignedOfficerName(
  assignedOfficerId: unknown
): Promise<string | null> {
  if (
    !assignedOfficerId ||
    !Types.ObjectId.isValid(String(assignedOfficerId))
  ) {
    return null;
  }
  const officer = await resolveWithSelect<{ name?: string }>(
    User.findById(String(assignedOfficerId)),
    'name'
  );
  return officer?.name?.trim() || null;
}

async function hydrateCanonicalTrackingForInstitution(
  institution: InstitutionRecord
): Promise<{
  tracking: Partial<IInstitutionVerificationTracking>;
  assignedOfficerName: string | null;
}> {
  const instIdRaw = resolveEntityId(institution);
  const canonical = Types.ObjectId.isValid(instIdRaw)
    ? await loadCanonicalVerificationState(new Types.ObjectId(instIdRaw))
    : { assignment: null, visit: null, report: null };

  const tracking = projectCanonicalVerificationTracking({
    verificationStatus: institution.verificationStatus,
    existingTracking: institution.verificationTracking,
    institutionUpdatedAt: institution.updatedAt,
    canonical,
  });

  let assignedOfficerName = await resolveAssignedOfficerName(
    tracking.assignedOfficerId
  );
  if (!assignedOfficerName && canonical.report?.officerSnapshot?.name) {
    assignedOfficerName = canonical.report.officerSnapshot.name;
  }

  return { tracking, assignedOfficerName };
}

export async function acknowledgeInstitutionVisit(
  authenticatedUserId: string
): Promise<SafeInstitutionApplicationDto> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  const representativeObjectId = new Types.ObjectId(representative.userId);

  const institution = (await Institution.findOne({
    representatives: representativeObjectId,
    isActive: true,
  })) as InstitutionRecord | null;

  if (!institution) {
    throw new AppError(
      'Institution onboarding application not found',
      404,
      'INSTITUTION_NOT_FOUND'
    );
  }

  if (institution.verificationStatus !== 'UNDER_REVIEW') {
    throw new AppError(
      'Visit acknowledgement is only available while verification is under review',
      409,
      'INVALID_VERIFICATION_STATE'
    );
  }

  const effectiveBefore = await hydrateCanonicalTrackingForInstitution(
    institution
  );
  const visitStatus = effectiveBefore.tracking.visitStatus ?? 'NOT_SCHEDULED';
  if (visitStatus !== 'SCHEDULED' && visitStatus !== 'RESCHEDULED') {
    throw new AppError(
      'An active physical visit appointment must be scheduled before acknowledging',
      409,
      'VISIT_NOT_SCHEDULED'
    );
  }

  const institutionId = new Types.ObjectId(resolveEntityId(institution));
  const updated = (await Institution.findOneAndUpdate(
    { _id: institutionId, isActive: true },
    {
      $set: {
        'verificationTracking.visitStatus': visitStatus,
        'verificationTracking.visitAcknowledgedAt': new Date(),
        'verificationTracking.visitRescheduleRequested': false,
      },
    },
    { new: true, runValidators: true }
  )) as InstitutionRecord | null;

  if (!updated) {
    throw new AppError('Unable to acknowledge visit', 404, 'INSTITUTION_NOT_FOUND');
  }

  const hydrated = await hydrateCanonicalTrackingForInstitution(updated);

  const assignedOfficerId = hydrated.tracking.assignedOfficerId;
  if (assignedOfficerId) {
    let activeAssignmentId: string | null = null;
    if (canExecuteModelMethod(InspectionAssignment, 'findOne')) {
      const activeAssignment = await InspectionAssignment.findOne({
        institutionId,
        officerId: assignedOfficerId,
        status: { $ne: 'CANCELLED' },
      })
        .sort({ visitNumber: -1, createdAt: -1 })
        .select('_id')
        .lean()
        .catch(() => null);
      activeAssignmentId = activeAssignment?._id ? activeAssignment._id.toString() : null;
    }

    await createNotificationSafe({
      recipientUserId: assignedOfficerId,
      eventKey: `visit-acknowledged:${institutionId.toString()}:${Date.now()}`,
      eventType: 'VISIT_ACKNOWLEDGED',
      toastType: 'SUCCESS',
      title: 'Visit Acknowledged',
      message: `${updated.name} acknowledged the scheduled physical verification visit.`,
      relatedAssignmentId: activeAssignmentId,
      relatedInstitutionId: institutionId,
      destinationPath: activeAssignmentId
        ? `/assignments/${activeAssignmentId}`
        : '/assignments',
    });
  }

  return toSafeInstitutionDto(updated, representative, {
    assignedOfficerName: hydrated.assignedOfficerName,
    verificationTracking: hydrated.tracking,
  });
}

export async function requestInstitutionVisitReschedule(
  authenticatedUserId: string,
  input: {
    preferredDate: Date;
    preferredTime: string;
    reason: string;
  }
): Promise<SafeInstitutionApplicationDto> {
  const representative = await loadAuthorizedRepresentative(authenticatedUserId);
  const representativeObjectId = new Types.ObjectId(representative.userId);

  const institution = (await Institution.findOne({
    representatives: representativeObjectId,
    isActive: true,
  })) as InstitutionRecord | null;

  if (!institution) {
    throw new AppError(
      'Institution onboarding application not found',
      404,
      'INSTITUTION_NOT_FOUND'
    );
  }

  if (institution.verificationStatus !== 'UNDER_REVIEW') {
    throw new AppError(
      'Visit rescheduling is only allowed while verification is under review',
      409,
      'INVALID_VERIFICATION_STATE'
    );
  }

  const effectiveBefore = await hydrateCanonicalTrackingForInstitution(
    institution
  );
  const visitStatus = effectiveBefore.tracking.visitStatus ?? 'NOT_SCHEDULED';
  if (visitStatus === 'COMPLETED') {
    throw new AppError(
      'Physical visit is already completed and cannot be rescheduled',
      409,
      'VISIT_ALREADY_COMPLETED'
    );
  }

  if (visitStatus !== 'SCHEDULED' && visitStatus !== 'RESCHEDULED') {
    throw new AppError(
      'An active scheduled physical visit is required before requesting a reschedule',
      409,
      'VISIT_NOT_SCHEDULED'
    );
  }

  const now = new Date();
  const institutionId = new Types.ObjectId(resolveEntityId(institution));
  const updated = (await Institution.findOneAndUpdate(
    { _id: institutionId, isActive: true },
    {
      $set: {
        'verificationTracking.visitStatus': visitStatus,
        'verificationTracking.visitRescheduleRequested': true,
        'verificationTracking.visitRescheduleRequestedAt': now,
        'verificationTracking.visitReschedulePreferredDate': input.preferredDate,
        'verificationTracking.visitReschedulePreferredTime': input.preferredTime,
        'verificationTracking.visitRescheduleReason': input.reason,
      },
      $unset: {
        'verificationTracking.visitAcknowledgedAt': 1,
      },
    },
    { new: true, runValidators: true }
  )) as InstitutionRecord | null;

  if (!updated) {
    throw new AppError(
      'Unable to submit visit reschedule request',
      404,
      'INSTITUTION_NOT_FOUND'
    );
  }

  let updatedAssignment: { _id?: Types.ObjectId; officerId?: Types.ObjectId } | null = null;
  if (canExecuteModelMethod(InspectionAssignment, 'findOneAndUpdate')) {
    updatedAssignment = (await InspectionAssignment.findOneAndUpdate(
      {
        institutionId,
        status: { $in: ['ASSIGNED', 'PENDING', 'SCHEDULED', 'IN_PROGRESS'] },
      },
      {
        $set: {
          status: 'RESCHEDULE_REQUESTED',
          rescheduleRequest: {
            requestedDate: input.preferredDate.toISOString(),
            requestedTime: input.preferredTime,
            requestedByRole: 'INSTITUTION_REPRESENTATIVE',
            reason: input.reason,
            requestedAt: now,
            status: 'PENDING',
          },
        },
        $push: {
          auditTrail: {
            action: 'RESCHEDULE_REQUESTED_BY_INSTITUTION',
            actorId: representativeObjectId,
            actorRole: 'INSTITUTION_REPRESENTATIVE',
            newStatus: 'RESCHEDULE_REQUESTED',
            note: `${input.preferredTime} — ${input.reason}`,
            timestamp: now,
          },
        },
      },
      { new: true }
    ).catch(() => null)) as { _id?: Types.ObjectId; officerId?: Types.ObjectId } | null;
  }

  const hydrated = await hydrateCanonicalTrackingForInstitution(updated);

  const notifyOfficerId =
    updatedAssignment?.officerId ?? hydrated.tracking.assignedOfficerId;
  if (notifyOfficerId) {
    const assignmentIdStr = updatedAssignment?._id
      ? updatedAssignment._id.toString()
      : null;
    await createNotificationSafe({
      recipientUserId: notifyOfficerId,
      eventKey: `visit-reschedule-requested:${institutionId.toString()}:${now.getTime()}`,
      eventType: 'VISIT_RESCHEDULE_REQUESTED',
      toastType: 'WARNING',
      title: 'Visit Reschedule Requested',
      message: `${updated.name} requested a visit reschedule (${input.preferredTime}). Reason: ${input.reason}`,
      relatedAssignmentId: assignmentIdStr,
      relatedInstitutionId: institutionId,
      destinationPath: assignmentIdStr
        ? `/assignments/${assignmentIdStr}/visit`
        : '/assignments',
    });
  }

  return toSafeInstitutionDto(updated, representative, {
    assignedOfficerName: hydrated.assignedOfficerName,
    verificationTracking: hydrated.tracking,
  });
}

export async function listEligibleRestaurantsForInstitution(
  authenticatedUserId: string,
  search?: string
): Promise<
  Array<{
    id: string;
    restaurantName: string;
    businessType: string;
    city: string;
    state: string;
  }>
> {
  await requireApprovedInstitutionContext(authenticatedUserId);

  const { Restaurant } = await import('../../models/restaurant.model');
  const query: Record<string, unknown> = {
    applicationStatus: 'APPROVED',
    isActive: true,
  };
  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.restaurantName = { $regex: escaped, $options: 'i' };
  }

  const docs = await Restaurant.find(query)
    .select('restaurantName businessType city state')
    .sort({ restaurantName: 1 })
    .limit(50)
    .lean();

  return docs.map((doc) => ({
    id: String(doc._id),
    restaurantName: doc.restaurantName,
    businessType: doc.businessType,
    city: doc.city ?? '',
    state: doc.state ?? '',
  }));
}
