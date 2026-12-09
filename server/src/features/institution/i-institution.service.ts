import { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import {
  IInstitution,
  Institution,
  InstitutionType,
  VerificationStatus,
} from '../../models/institution.model';
import { User, UserRole } from '../../models/user.model';
import type {
  CreateInstitutionApplicationInput,
  SafeInstitutionApplicationDto,
} from './i-institution.types';

const ACTIVE_APPLICATION_STATUSES: ReadonlyArray<VerificationStatus> = [
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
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

interface InstitutionRecord {
  _id?: { toString(): string };
  id?: string;
  name: string;
  institutionType: InstitutionType;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: IInstitution['address'];
  verificationStatus: VerificationStatus;
  isActive: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface OnboardingMetadataFallback {
  registrationNumber: string | null;
  district?: string;
  residentCapacity: number | null;
  designation: string;
  representativeContactPhone?: string;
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

function resolveEntityId(record: { _id?: { toString(): string }; id?: string }): string {
  if (typeof record.id === 'string' && record.id.trim()) {
    return record.id;
  }
  return record._id ? record._id.toString() : '';
}

function toSafeInstitutionDto(
  institution: InstitutionRecord,
  representative: {
    userId: string;
    fullName: string;
    email: string;
    phone: string;
  },
  metadata: OnboardingMetadataFallback
): SafeInstitutionApplicationDto {
  return {
    id: resolveEntityId(institution),
    name: institution.name,
    institutionType: institution.institutionType,
    registrationNumber: metadata.registrationNumber,
    description: institution.description,
    contactEmail: institution.contactEmail,
    contactPhone: institution.contactPhone,
    residentCapacity: metadata.residentCapacity,
    address: {
      street: institution.address.street,
      district: metadata.district ?? institution.address.city,
      state: institution.address.state,
      postalCode: institution.address.postalCode,
      country: institution.address.country || 'India',
    },
    representative: {
      userId: representative.userId,
      fullName: representative.fullName,
      designation: metadata.designation,
      email: representative.email,
      contactPhone: metadata.representativeContactPhone || representative.phone,
    },
    verificationStatus: institution.verificationStatus,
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
      'Only institution representative accounts can submit institution applications',
      403
    );
  }

  return {
    userId: resolveEntityId(representative) || authenticatedUserId,
    fullName: representative.name,
    email: representative.email,
    phone: representative.phone,
  };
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

  const institutionLabel =
    input.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-age home';
  const resolvedDescription =
    input.description?.trim() ||
    `${institutionLabel} serving ${input.residentCapacity} residents in ${input.address.district}, ${input.address.state}.`;

  // TODO(schema-approval): Persist registrationNumber, residentCapacity, address.district,
  // and representativeDesignation directly once approved in server/src/models/institution.model.ts.
  const createdInstitution = (await Institution.create({
    name: input.name,
    institutionType: input.institutionType,
    description: resolvedDescription,
    contactEmail: input.contactEmail,
    contactPhone: input.contactPhone,
    address: {
      street: input.address.street,
      city: input.address.district,
      state: input.address.state,
      postalCode: input.address.postalCode,
      country: 'India',
    },
    location: {
      area: input.address.district,
    },
    representatives: [representativeObjectId],
    // Security invariant: initial submitted status is always forced to PENDING on the server.
    verificationStatus: 'PENDING',
    isActive: true,
  })) as unknown as InstitutionRecord;

  return toSafeInstitutionDto(createdInstitution, representative, {
    registrationNumber: input.registrationNumber,
    district: input.address.district,
    residentCapacity: input.residentCapacity,
    designation: input.representativeDesignation,
    representativeContactPhone: input.representativeContactPhone?.trim(),
  });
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

  return toSafeInstitutionDto(institution, representative, {
    registrationNumber: null,
    residentCapacity: null,
    designation: 'Institution Representative',
  });
}
