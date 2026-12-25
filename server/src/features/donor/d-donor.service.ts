import crypto from 'node:crypto';
import mongoose, { ClientSession, FilterQuery, Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Donation, DonationDocument } from '../../models/donation.model';
import { Institution, InstitutionType } from '../../models/institution.model';
import { User } from '../../models/user.model';
import { INeed, NeedDocument, NeedModel } from '../institution/i-need.model';
import { DonorCommunity, DonorCommunityDocument } from './d-community.model';
import { DonorProfile, DonorProfileDocument } from './d-donor-profile.model';
import type {
  CreateCommunityInput,
  CreateDonationInput,
  CreateDriveInput,
  CreateOccasionInput,
  DonorLocationInput,
  DonorLocationQueryInput,
  DonorOnboardingInput,
  ListCommunitiesQueryInput,
  ListNeedsQueryInput,
  ScheduleDeliveryInput,
  UpdateMembershipInput,
} from './d-donor.validator';
import {
  calculateHaversineDistanceKm,
  formatDistanceLabel,
  isValidCoordinates,
  normalizeCoordinates,
  type Coordinates,
} from '../../services/location.service';
import { expireOverdueNeeds } from '../../services/needExpiry.service';
import {
  resolveCanonicalFulfillmentMethod,
  serializePickupCoordination,
} from '../../services/pickupCoordination.service';
import { notifyInstitutionRepresentatives } from '../notifications/notification.service';
import type { IPickupCoordination } from '../../models/pickupCoordination.subschema';
import {
  readDonationPhotoBuffer,
  removeDonationPhotoFile,
  type UploadedDonationPhotoMeta,
} from './d-donation-upload';
import { CommunityDrive, CommunityDriveDocument } from './d-drive.model';
import {
  SpecialOccasionRequest,
  SpecialOccasionRequestDocument,
} from './d-occasion.model';
import { resolveMissingInstitutionCoordinates } from './d-institution-location.service';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTodayLabel(): string {
  return new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function serializeOnboardingProfile(doc: DonorProfileDocument | null) {
  if (!doc) {
    return { resolved: false, skipped: false, profile: undefined };
  }

  const hasCoords = isValidCoordinates(doc.latitude, doc.longitude);
  const location =
    hasCoords || doc.city || doc.locationLabel
      ? {
          city: doc.city ?? undefined,
          locationLabel: doc.locationLabel ?? undefined,
          latitude: hasCoords ? doc.latitude : undefined,
          longitude: hasCoords ? doc.longitude : undefined,
        }
      : undefined;

  const profile =
    doc.onboardingCompleted && doc.dob && doc.phone && doc.aadhaarLast4 && doc.address
      ? {
          name: doc.name,
          dob: doc.dob,
          phone: doc.phone,
          aadhaarMasked: `XXXX XXXX ${doc.aadhaarLast4}`,
          documentFileName: doc.documentFileName ?? 'ID Document',
          documentFileSizeLabel: doc.documentFileSizeLabel ?? '',
          address: doc.address,
          submittedAtLabel: doc.submittedAtLabel ?? formatTodayLabel(),
        }
      : undefined;

  return {
    resolved: doc.onboardingCompleted || doc.onboardingSkipped,
    skipped: doc.onboardingSkipped && !doc.onboardingCompleted,
    profile,
    ...(location ? { location } : {}),
  };
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ApprovedInstitutionSummary {
  _id: Types.ObjectId | string;
  name: string;
  institutionType: InstitutionType;
  address: {
    street?: string;
    city?: string;
    district?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  location?: {
    area?: string;
    latitude?: number;
    longitude?: number;
    coordinateAccuracy?: 'EXACT' | 'APPROXIMATE';
    coordinateAttribution?: string;
    coordinateSource?: 'MANUAL' | 'GEOCODED_ADDRESS' | 'GEOCODED_LOCALITY';
    geocodingAttemptedAt?: Date;
  };
  verificationStatus: string;
  isActive: boolean;
}

export async function resolveDonorCoordinates(
  userId?: string,
  queryCoords?: DonorLocationQueryInput,
  requesterRole?: string
): Promise<Coordinates | null> {
  const fromQuery = normalizeCoordinates(queryCoords?.lat, queryCoords?.lng);
  if (fromQuery) {
    return fromQuery;
  }

  if (!userId || !Types.ObjectId.isValid(userId)) {
    return null;
  }

  if (
    requesterRole !== 'COMMUNITY_REPRESENTATIVE' &&
    typeof DonorProfile.findOne === 'function'
  ) {
    const profile = await DonorProfile.findOne({ userId });
    const fromProfile = normalizeCoordinates(
      profile?.latitude,
      profile?.longitude
    );
    if (fromProfile) {
      return fromProfile;
    }
  }

  if (typeof User.findById === 'function') {
    const user = await User.findById(userId);
    const fromUser = normalizeCoordinates(
      user?.location?.latitude,
      user?.location?.longitude
    );
    if (fromUser) {
      return fromUser;
    }
  }

  return null;
}

export function getUnallocatedNeedQuantity(doc: {
  quantityRequired: number;
  fulfilledQuantity?: number;
  reservedQuantity?: number;
}): number {
  const fulfilled =
    typeof doc.fulfilledQuantity === 'number' ? doc.fulfilledQuantity : 0;
  const reserved =
    typeof doc.reservedQuantity === 'number' ? doc.reservedQuantity : 0;
  return Math.max(
    0,
    Number((doc.quantityRequired - fulfilled - reserved).toFixed(2))
  );
}

export function isNeedExpiredAt(doc: {
  status?: string;
  requiredByDate?: Date | string;
}): boolean {
  if (doc.status === 'EXPIRED') return true;
  if (!doc.requiredByDate) return false;
  const dt = new Date(doc.requiredByDate);
  return !Number.isNaN(dt.getTime()) && dt.getTime() <= Date.now();
}

export function serializeNeed(
  doc: NeedDocument,
  institution?: ApprovedInstitutionSummary,
  donorCoords?: Coordinates | null
) {
  const instCity =
    institution?.address?.district?.trim() ||
    institution?.address?.city?.trim() ||
    'Bengaluru';
  const instArea =
    institution?.location?.area?.trim() ||
    institution?.address?.district?.trim() ||
    institution?.address?.city?.trim() ||
    'Community Area';

  const distanceKm = calculateHaversineDistanceKm(
    donorCoords,
    institution?.location
  );
  const distanceLabel = formatDistanceLabel(distanceKm);
  const distanceAccuracy = distanceKm === null
    ? null
    : institution?.location?.coordinateAccuracy ?? 'EXACT';

  const items = Array.isArray(doc.items)
    ? doc.items.map((item) => {
        const fulfilled =
          typeof item.fulfilledQuantity === 'number'
            ? item.fulfilledQuantity
            : 0;
        const reserved =
          typeof item.reservedQuantity === 'number' ? item.reservedQuantity : 0;
        const available = getUnallocatedNeedQuantity(item);
        return {
          id: item._id ? item._id.toString() : doc._id.toString(),
          itemName: item.itemName,
          category: item.category,
          description: item.description ?? '',
          quantityRequired: item.quantityRequired,
          reservedQuantity: reserved,
          fulfilledQuantity: fulfilled,
          remainingQuantity: Math.max(
            0,
            Number((item.quantityRequired - fulfilled).toFixed(2))
          ),
          availableQuantity: available,
          unit: item.unit,
          status: item.status,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        };
      })
    : [];

  const unallocated =
    items.length > 0
      ? Number(
          items.reduce((sum, item) => sum + item.availableQuantity, 0).toFixed(2)
        )
      : getUnallocatedNeedQuantity(doc);

  const expired = isNeedExpiredAt(doc);
  const donorNeedStatus = expired
    ? 'EXPIRED'
    : unallocated === 0 || doc.status === 'FULFILLED' || doc.status === 'CLOSED'
      ? 'FULFILLED'
      : 'OPEN';

  return {
    id: doc._id.toString(),
    title: doc.title,
    category: doc.category,
    institutionId: doc.institutionId.toString(),
    institutionName: institution?.name ?? 'Verified Institution',
    institutionType: institution?.institutionType ?? 'ORPHANAGE',
    city: instCity,
    area: instArea,
    distanceKm,
    distanceLabel,
    distanceAccuracy,
    locationAttribution: institution?.location?.coordinateAttribution ?? null,
    description: doc.description,
    urgency: doc.urgency,
    unit: doc.unit,
    requiredQuantity: doc.quantityRequired,
    remainingQuantity: unallocated,
    isMultiItem: Boolean(doc.isMultiItem || items.length > 1),
    items,
    requiredByDate: doc.requiredByDate,
    deadlineTimezone: doc.deadlineTimezone ?? 'Asia/Kolkata',
    status: donorNeedStatus,
    occasionTag:
      doc.category === 'CELEBRATE_WITH_PURPOSE'
        ? 'Celebrate with Purpose'
        : undefined,
    occasionType:
      doc.category === 'CELEBRATE_WITH_PURPOSE'
        ? 'Celebrate with Purpose'
        : undefined,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function serializeCommunity(doc: DonorCommunityDocument, viewerUserId?: string) {
  const viewerMember = viewerUserId
    ? doc.members.find((m) => m.userId?.toString() === viewerUserId)
    : undefined;

  const activeMemberCount = doc.members.filter(
    (m) => m.status === 'ACTIVE'
  ).length;

  return {
    id: doc._id.toString(),
    name: doc.name,
    area: doc.area,
    city: doc.city,
    description: doc.description,
    creatorId: doc.creatorId?.toString(),
    creatorName: doc.creatorName,
    activeMemberCount,
    activeDriveCount: 0,
    currentUserRole: viewerMember?.role,
    currentUserStatus: viewerMember?.status,
    members: doc.members.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      role: m.role,
      status: m.status,
      joinedAt: m.joinedAt,
      joinedAtLabel: m.joinedAtLabel,
    })),
    activities: doc.activities.map((a) => ({
      id: a._id.toString(),
      actorName: a.actorName,
      summary: a.summary,
      timestampLabel: a.timestampLabel,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function serializeDrive(doc: CommunityDriveDocument) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    communityId: doc.communityId.toString(),
    communityName: doc.communityName,
    description: doc.description,
    collectionPeriod: doc.collectionPeriod,
    collectionLocation: doc.collectionLocation,
    itemCategories: doc.itemCategories,
    additionalNotes: doc.additionalNotes,
    targetInstitutionId: doc.targetInstitutionId.toString(),
    targetInstitutionName: doc.targetInstitutionName,
    collectedItems: doc.collectedItems,
    targetItems: doc.targetItems,
    status: doc.status,
    pickupScheduleLabel: doc.pickupScheduleLabel,
  };
}

function serializeDonation(doc: DonationDocument) {
  const effectiveType =
    doc.contributionType ?? doc.sourceType ?? 'INDIVIDUAL';
  const effectiveDonorName =
    doc.actualDonorName?.trim() || doc.donorName?.trim() || 'HRIDAYA Donor';
  const confirmedDateLabel =
    doc.receivedAtLabel ??
    (doc.receiptConfirmedAt
      ? new Date(doc.receiptConfirmedAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : undefined);

  const normalizedStatus =
    doc.status === 'IN_TRANSIT' ? 'PICKUP_ARRANGED' : doc.status;

  return {
    id: doc._id.toString(),
    donationKind: doc.donationKind ?? 'NEED_FULFILMENT',
    donorId: doc.donorId.toString(),
    needId: doc.needId ? doc.needId.toString() : '',
    needItemId: doc.needItemId ? doc.needItemId.toString() : undefined,
    needTitle: doc.needTitle,
    itemName: doc.itemName ?? doc.needTitle,
    category: doc.category,
    description: doc.description ?? undefined,
    institutionId: doc.institutionId.toString(),
    institutionName: doc.institutionName,
    institutionAddress: doc.institutionAddress,
    quantity: doc.quantity,
    receivedQuantity: doc.receivedQuantity ?? undefined,
    receiptConfirmedAt: doc.receiptConfirmedAt?.toISOString?.() ?? undefined,
    unit: doc.unit,
    contributionType: effectiveType,
    donationType: effectiveType,
    actualDonorName: effectiveDonorName,
    communityId: doc.communityId?.toString(),
    communityName: doc.communityName ?? undefined,
    status: normalizedStatus,
    method: doc.method,
    preferredDeliveryMethod: doc.preferredDeliveryMethod ?? undefined,
    scheduledDateLabel: doc.pickupCoordination?.confirmedDetails?.scheduledDate
      ? doc.pickupCoordination.confirmedDetails.scheduledDate
      : doc.pickupCoordination
        ? 'Not scheduled yet'
        : doc.scheduledDateLabel || 'Not scheduled yet',
    scheduledTimeSlot: doc.pickupCoordination?.confirmedDetails?.scheduledTimeSlot
      ? doc.pickupCoordination.confirmedDetails.scheduledTimeSlot
      : doc.pickupCoordination
        ? undefined
        : doc.scheduledTimeSlot ?? undefined,
    submittedAtLabel: doc.submittedAtLabel,
    receivedAtLabel: confirmedDateLabel,
    receiptRemarks: doc.receiptRemarks ?? doc.receiptNotes ?? undefined,
    rejectionReason: doc.rejectionReason ?? undefined,
    note: doc.note ?? undefined,
    hasPhoto: Boolean(doc.photoDocument?.storageKey),
    photoUrl: doc.photoDocument?.storageKey
      ? `/api/donations/${doc._id.toString()}/photo`
      : undefined,
    pickupCoordination: serializePickupCoordination(
      'donation',
      doc._id.toString(),
      normalizedStatus,
      doc.pickupCoordination,
      resolveCanonicalFulfillmentMethod({
        targetType: 'donation',
        preferredDeliveryMethod: doc.preferredDeliveryMethod,
        method: doc.method,
        confirmedMethod: doc.pickupCoordination?.confirmedDetails?.method,
      })
    ),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function serializeOccasion(doc: SpecialOccasionRequestDocument) {
  return {
    id: doc._id.toString(),
    occasionCategory: doc.occasionCategory,
    title: doc.title,
    occasionDate: doc.occasionDate,
    description: doc.description,
    contributionTypes: doc.contributionTypes,
    proposedActivities: doc.proposedActivities,
    itinerary: doc.itinerary,
    institutionId: doc.institutionId.toString(),
    institutionName: doc.institutionName,
    status: doc.status,
    submittedAtLabel: doc.submittedAtLabel,
    institutionRemarks: doc.institutionRemarks,
  };
}

async function resolveAuthenticatedDonor(userId: string) {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError('Authenticated donor account not found', 401);
  }
  return user;
}

export async function getOnboardingState(userId: string) {
  const profile = await DonorProfile.findOne({ userId });
  return serializeOnboardingProfile(profile);
}

export async function saveOnboardingProfile(
  userId: string,
  input: DonorOnboardingInput
) {
  await resolveAuthenticatedDonor(userId);

  const aadhaarLast4 = input.aadhaarNumber.slice(-4);
  const aadhaarHash = crypto
    .createHash('sha256')
    .update(input.aadhaarNumber)
    .digest('hex');

  const coords = normalizeCoordinates(input.latitude, input.longitude);
  const doc = await DonorProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId: new Types.ObjectId(userId),
        name: input.name,
        dob: input.dob,
        phone: input.phone,
        aadhaarLast4,
        aadhaarHash,
        documentFileName: input.documentFileName,
        documentMimeType: input.documentMimeType,
        documentSizeBytes: input.documentSizeBytes,
        documentFileSizeLabel: formatFileSize(input.documentSizeBytes),
        address: input.address,
        ...(input.city ? { city: input.city } : {}),
        ...(input.locationLabel ? { locationLabel: input.locationLabel } : {}),
        ...(coords
          ? { latitude: coords.latitude, longitude: coords.longitude }
          : {}),
        onboardingCompleted: true,
        onboardingSkipped: false,
        submittedAtLabel: formatTodayLabel(),
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  if (coords && typeof User.findByIdAndUpdate === 'function') {
    await User.findByIdAndUpdate(userId, {
      $set: {
        location: {
          area: input.locationLabel ?? input.city ?? undefined,
          latitude: coords.latitude,
          longitude: coords.longitude,
        },
      },
    });
  }

  return serializeOnboardingProfile(doc);
}

export async function updateDonorLocation(
  userId: string,
  input: DonorLocationInput
) {
  const user = await resolveAuthenticatedDonor(userId);
  const coords = normalizeCoordinates(input.latitude, input.longitude);
  if (!coords) {
    throw new AppError('Valid latitude and longitude coordinates are required', 400);
  }

  const profile = await DonorProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        latitude: coords.latitude,
        longitude: coords.longitude,
        ...(input.city ? { city: input.city } : {}),
        ...(input.locationLabel ? { locationLabel: input.locationLabel } : {}),
      },
      $setOnInsert: {
        userId: new Types.ObjectId(userId),
        name: user.name,
        onboardingCompleted: false,
        onboardingSkipped: false,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  if (typeof User.findByIdAndUpdate === 'function') {
    await User.findByIdAndUpdate(userId, {
      $set: {
        location: {
          area: input.locationLabel ?? input.city ?? undefined,
          latitude: coords.latitude,
          longitude: coords.longitude,
        },
      },
    });
  }

  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    city: profile?.city ?? input.city ?? null,
    locationLabel: profile?.locationLabel ?? input.locationLabel ?? null,
  };
}

export async function skipOnboardingForDonor(userId: string) {
  const user = await resolveAuthenticatedDonor(userId);
  const existing = await DonorProfile.findOne({ userId });
  if (existing && existing.onboardingCompleted) {
    return serializeOnboardingProfile(existing);
  }

  const doc = await DonorProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId: new Types.ObjectId(userId),
        name: existing?.name ?? user.name,
        onboardingSkipped: true,
      },
    },
    { upsert: true, new: true }
  );

  return serializeOnboardingProfile(doc);
}

export async function getDonorWorkspaceData(
  userId: string,
  requesterRole?: string,
  queryCoords?: DonorLocationQueryInput
) {
  const isCommunityRep = requesterRole === 'COMMUNITY_REPRESENTATIVE';
  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const [
    onboardingDoc,
    donorCoords,
    institutionDocs,
    communityDocs,
    driveDocs,
    donationDocs,
    occasionDocs,
  ] = await Promise.all([
    isCommunityRep ? Promise.resolve(null) : DonorProfile.findOne({ userId }),
    resolveDonorCoordinates(userId, queryCoords, requesterRole),
    Institution.find({ verificationStatus: 'APPROVED', isActive: true }).sort({
      createdAt: 1,
    }),
    DonorCommunity.find({ isActive: true }).sort({ createdAt: -1 }),
    CommunityDrive.find().sort({ createdAt: -1 }),
    Donation.find({ donorId: userId }).sort({ createdAt: -1 }),
    isCommunityRep
      ? Promise.resolve([])
      : SpecialOccasionRequest.find({ donorId: userId }).sort({ createdAt: -1 }),
  ]);

  await resolveMissingInstitutionCoordinates(
    institutionDocs as unknown as Array<{
      _id: { toString(): string };
      address: ApprovedInstitutionSummary['address'];
      location: NonNullable<ApprovedInstitutionSummary['location']>;
      verificationStatus: string;
      isActive: boolean;
    }>
  );

  const approvedInstIds = institutionDocs.map((inst) => inst._id);
  const instMap = new Map<string, ApprovedInstitutionSummary>();
  for (const inst of institutionDocs) {
    instMap.set(
      inst._id.toString(),
      inst as unknown as ApprovedInstitutionSummary
    );
  }

  const rawNeedsDocs =
    approvedInstIds.length > 0
      ? await NeedModel.find({
          status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
          remainingQuantity: { $gt: 0 },
          institutionId: { $in: approvedInstIds },
          requestAudience: { $ne: 'SPECIFIC_RESTAURANT' },
        }).sort({ createdAt: -1 })
      : [];
  const needsDocs = rawNeedsDocs.filter(
    (doc) => !isNeedExpiredAt(doc) && getUnallocatedNeedQuantity(doc) > 0
  );

  const drivesByCommunity = new Map<string, number>();
  for (const drive of driveDocs) {
    if (drive.status !== 'COMPLETED') {
      const key = drive.communityId.toString();
      drivesByCommunity.set(key, (drivesByCommunity.get(key) ?? 0) + 1);
    }
  }

  const communities = communityDocs.map((c) => {
    const serialized = serializeCommunity(c, userId);
    return {
      ...serialized,
      activeDriveCount: drivesByCommunity.get(serialized.id) ?? 0,
    };
  });

  const institutions = institutionDocs.map((inst) => {
    const summary = inst as unknown as ApprovedInstitutionSummary;
    const distanceKm = calculateHaversineDistanceKm(donorCoords, summary.location);
    return {
      id: inst._id.toString(),
      name: inst.name,
      institutionType: inst.institutionType,
      area: inst.location?.area ?? inst.address.district ?? inst.address.city,
      city: inst.address.district ?? inst.address.city,
      distanceKm,
      distanceLabel: formatDistanceLabel(distanceKm),
      distanceAccuracy: distanceKm === null
        ? null
        : summary.location?.coordinateAccuracy ?? 'EXACT',
      locationAttribution: summary.location?.coordinateAttribution ?? null,
      location:
        isValidCoordinates(summary.location?.latitude, summary.location?.longitude)
          ? {
              latitude: summary.location!.latitude,
              longitude: summary.location!.longitude,
            }
          : null,
      residentLabel:
        inst.institutionType === 'ORPHANAGE' ? 'Children care' : 'Senior care',
      needsSummary: needsDocs
        .filter((n) => n.institutionId.toString() === inst._id.toString())
        .map((n) => n.category),
      verified: inst.verificationStatus === 'APPROVED',
    };
  });

  const activeCommunityIds = new Set(
    communityDocs.map((c) => c._id.toString())
  );
  const scopedDrives = isCommunityRep
    ? driveDocs.filter((d) => activeCommunityIds.has(d.communityId.toString()))
    : driveDocs;

  return {
    onboarding: isCommunityRep
      ? { resolved: true, skipped: false, profile: undefined }
      : serializeOnboardingProfile(onboardingDoc),
    donorLocation: donorCoords,
    needs: needsDocs.map((doc) =>
      serializeNeed(doc, instMap.get(doc.institutionId.toString()), donorCoords)
    ),
    institutions,
    communities,
    drives: scopedDrives.map(serializeDrive),
    donations: donationDocs.map(serializeDonation),
    occasionRequests: occasionDocs.map(serializeOccasion),
  };
}

export async function listDonorNeeds(
  filters: ListNeedsQueryInput = {},
  userId?: string
) {
  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const donorCoords = await resolveDonorCoordinates(userId, {
    lat: filters.lat,
    lng: filters.lng,
  });

  const instFilter: Record<string, unknown> = {
    verificationStatus: 'APPROVED',
    isActive: true,
  };
  if (filters.institutionType) {
    instFilter.institutionType = filters.institutionType;
  }

  const approvedInstitutions = await Institution.find(instFilter);
  const instMap = new Map<string, ApprovedInstitutionSummary>();
  for (const inst of approvedInstitutions) {
    instMap.set(
      inst._id.toString(),
      inst as unknown as ApprovedInstitutionSummary
    );
  }

  const approvedInstIds = approvedInstitutions.map((inst) => inst._id);
  if (approvedInstIds.length === 0) {
    return [];
  }

  const query: FilterQuery<INeed> = {
    status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
    remainingQuantity: { $gt: 0 },
    institutionId: { $in: approvedInstIds },
    requestAudience: { $ne: 'SPECIFIC_RESTAURANT' },
  };

  if (filters.category) {
    query.category = filters.category.toUpperCase();
  }
  if (filters.urgency && filters.urgency !== 'CRITICAL') {
    query.urgency = filters.urgency;
  }
  if (filters.occasion === 'true') {
    query.category = 'CELEBRATE_WITH_PURPOSE';
  }

  const docs = await NeedModel.find(query).sort({ createdAt: -1 });
  let results = docs
    .filter((doc) => !isNeedExpiredAt(doc) && getUnallocatedNeedQuantity(doc) > 0)
    .map((doc) =>
      serializeNeed(doc, instMap.get(doc.institutionId.toString()), donorCoords)
    );

  if (filters.city) {
    const cityRegex = new RegExp(`^${escapeRegex(filters.city)}$`, 'i');
    results = results.filter((item) => cityRegex.test(item.city));
  }

  if (filters.search && filters.search.trim()) {
    const pattern = new RegExp(escapeRegex(filters.search.trim()), 'i');
    results = results.filter(
      (item) =>
        pattern.test(item.title) ||
        pattern.test(item.institutionName) ||
        pattern.test(item.city) ||
        pattern.test(item.area) ||
        pattern.test(item.category) ||
        pattern.test(item.description) ||
        (Array.isArray(item.items) &&
          item.items.some(
            (sub) =>
              pattern.test(sub.itemName) ||
              pattern.test(sub.category) ||
              pattern.test(sub.description)
          ))
    );
  }

  return results;
}

export async function getNeedById(
  needId: string,
  userId?: string,
  queryCoords?: DonorLocationQueryInput
) {
  if (!Types.ObjectId.isValid(needId)) {
    throw new AppError('Invalid need identifier', 400);
  }

  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const need = await NeedModel.findById(needId);
  if (!need || need.status === 'CLOSED' || need.requestAudience === 'SPECIFIC_RESTAURANT') {
    throw new AppError('Need not found', 404);
  }

  const institution = await Institution.findById(need.institutionId);
  if (
    !institution ||
    !institution.isActive ||
    institution.verificationStatus !== 'APPROVED'
  ) {
    throw new AppError('Need not found', 404);
  }

  const donorCoords = await resolveDonorCoordinates(userId, queryCoords);

  return serializeNeed(
    need,
    institution as unknown as ApprovedInstitutionSummary,
    donorCoords
  );
}

export async function listMyDonations(userId: string) {
  const docs = await Donation.find({ donorId: userId }).sort({
    createdAt: -1,
  });
  return docs.map(serializeDonation);
}

export async function getDonationById(userId: string, donationId: string) {
  if (!Types.ObjectId.isValid(donationId)) {
    throw new AppError('Invalid donation identifier', 400);
  }

  const donation = await Donation.findById(donationId);
  if (!donation) {
    throw new AppError('Donation not found', 404);
  }

  const isOwner = donation.donorId.toString() === userId;
  if (!isOwner) {
    let isCommunityMember = false;
    if (donation.contributionType === 'COMMUNITY' && donation.communityId) {
      const community = await DonorCommunity.findById(donation.communityId);
      const membership = community?.members.find(
        (m) => m.userId?.toString() === userId
      );
      isCommunityMember = Boolean(
        community?.isActive && membership?.status === 'ACTIVE'
      );
    }

    if (!isCommunityMember) {
      throw new AppError(
        'You do not have permission to view this donation',
        403
      );
    }
  }

  return serializeDonation(donation);
}

function isTransactionUnsupportedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
  return (
    code === 20 ||
    msg.includes('transaction numbers are only allowed on a replica set') ||
    msg.includes('does not support transactions')
  );
}

async function runWithTransaction<T>(
  work: (session?: ClientSession) => Promise<T>
): Promise<T> {
  if (mongoose.connection.readyState !== 1) {
    return work(undefined);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return work(undefined);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

function buildAutoIdempotencyKey(
  userId: string,
  input: CreateDonationInput
): string {
  const bucket = Math.floor(Date.now() / 10_000);
  const signature = JSON.stringify({
    k: input.donationKind,
    n: input.needId ?? '',
    i: input.institutionId ?? '',
    item: input.itemName ?? '',
    c: input.category ?? '',
    u: input.unit ?? '',
    q: input.quantity,
    ct: input.contributionType,
    cm: input.communityId ?? '',
  });
  const digest = crypto
    .createHash('sha256')
    .update(`${userId}:${signature}`)
    .digest('hex')
    .slice(0, 24);
  return `auto:${bucket}:${digest}`;
}

function isDuplicateKeyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { code?: unknown }).code === 11000;
}

export async function createDonation(
  userId: string,
  input: CreateDonationInput,
  options: {
    idempotencyKey?: string;
    uploadedPhoto?: UploadedDonationPhotoMeta;
  } = {}
) {
  const donor = await resolveAuthenticatedDonor(userId);
  const onboardingDoc = await DonorProfile.findOne({ userId });
  const donorName = onboardingDoc?.name || donor.name;

  let verifiedCommunity: DonorCommunityDocument | null = null;
  if (input.contributionType === 'COMMUNITY') {
    if (!input.communityId) {
      throw new AppError(
        'Community selection is required for community donations',
        400
      );
    }
    verifiedCommunity = await DonorCommunity.findById(input.communityId);
    if (!verifiedCommunity || !verifiedCommunity.isActive) {
      throw new AppError('Community not found', 404);
    }

    const membership = verifiedCommunity.members.find(
      (m) => m.userId?.toString() === userId
    );
    if (!membership || membership.status !== 'ACTIVE') {
      throw new AppError(
        'Only ACTIVE community members can contribute on behalf of this community',
        403
      );
    }
  }

  const explicitKey =
    options.idempotencyKey?.trim() || input.idempotencyKey?.trim() || undefined;
  const isDbConnected = mongoose.connection.readyState === 1;
  const effectiveKey =
    explicitKey ?? (isDbConnected ? buildAutoIdempotencyKey(userId, input) : undefined);

  if (effectiveKey) {
    const canQueryExisting =
      isDbConnected || typeof Donation.findOne === 'function';
    const existingByKey =
      canQueryExisting && (explicitKey || isDbConnected)
        ? await Donation.findOne({ donorId: userId, idempotencyKey: effectiveKey })
        : null;
    if (existingByKey) {
      await removeDonationPhotoFile(options.uploadedPhoto?.storageKey);
      return {
        donation: serializeDonation(existingByKey),
        need: null,
        deduplicated: true,
      };
    }

    if (!explicitKey && isDbConnected) {
      const recentMatch = await Donation.findOne({
        donorId: userId,
        donationKind: input.donationKind,
        status: 'SUBMITTED',
        quantity: input.quantity,
        contributionType: input.contributionType,
        ...(input.donationKind === 'NEED_FULFILMENT'
          ? { needId: input.needId }
          : { institutionId: input.institutionId, itemName: input.itemName }),
        createdAt: { $gte: new Date(Date.now() - 10_000) },
      });
      if (recentMatch) {
        await removeDonationPhotoFile(options.uploadedPhoto?.storageKey);
        return {
          donation: serializeDonation(recentMatch),
          need: null,
          deduplicated: true,
        };
      }
    }
  }

  try {
    if (input.donationKind === 'DIRECT_OFFER') {
      if (!input.institutionId || !input.itemName || !input.category || !input.unit) {
        throw new AppError('Incomplete direct donation offer details', 400);
      }

      const institution = (await Institution.findById(
        input.institutionId
      )) as unknown as ApprovedInstitutionSummary | null;

      if (!institution) {
        throw new AppError('Institution not found', 404);
      }
      if (!institution.isActive || institution.verificationStatus !== 'APPROVED') {
        throw new AppError(
          'Direct donation offers can only be sent to verified and approved institutions',
          403
        );
      }

      const institutionAddress = `${institution.address.street ?? ''}, ${
        institution.address.district ?? institution.address.city ?? ''
      }`.replace(/^,\s*/, '');

      const deliveryPreference =
        input.preferredDeliveryMethod ?? 'DELIVER_BY_DONOR';

      return await runWithTransaction(async (session) => {
        const [createdDonation] = await Donation.create(
          [
            {
              donationKind: 'DIRECT_OFFER',
              donorId: new Types.ObjectId(userId),
              donorName,
              actualDonorName: donorName,
              needId: null,
              needTitle: input.itemName!,
              itemName: input.itemName!,
              category: input.category!,
              description: input.description ?? null,
              institutionId: institution._id,
              institutionName: institution.name,
              institutionAddress,
              quantity: input.quantity,
              unit: input.unit!,
              sourceType: input.contributionType,
              contributionType: input.contributionType,
              communityId: verifiedCommunity?._id ?? null,
              communityName: verifiedCommunity?.name ?? null,
              status: 'SUBMITTED',
              method: deliveryPreference,
              preferredDeliveryMethod: deliveryPreference,
              scheduledDateLabel: 'Not scheduled yet',
              submittedAtLabel: formatTodayLabel(),
              note: input.note ?? null,
              photoDocument: options.uploadedPhoto ?? null,
              idempotencyKey: effectiveKey ?? null,
            },
          ],
          { session }
        );

        if (verifiedCommunity) {
          await DonorCommunity.updateOne(
            { _id: verifiedCommunity._id },
            {
              $push: {
                activities: {
                  $each: [
                    {
                      actorName: donorName,
                      summary: `Offered ${input.quantity} ${input.unit} (${input.itemName}) directly to ${institution.name}`,
                      timestampLabel: formatTodayLabel(),
                    },
                  ],
                  $position: 0,
                },
              },
            },
            { session }
          );
        }

        return {
          donation: serializeDonation(createdDonation),
          need: null,
          deduplicated: false,
        };
      });
    }

    return await runWithTransaction(async (session) => {
      const needQuery = NeedModel.findById(input.needId);
      const need = (
        needQuery &&
        typeof (needQuery as unknown as { session?: unknown }).session === 'function'
          ? await (needQuery as unknown as {
              session: (s: ClientSession | null) => Promise<NeedDocument | null>;
            }).session(session ?? null)
          : await needQuery
      ) as NeedDocument | null;

      if (!need || need.requestAudience === 'SPECIFIC_RESTAURANT') {
        throw new AppError(
          need ? 'This request is directed to a specific restaurant' : 'Need not found',
          need ? 403 : 404
        );
      }

      if (isNeedExpiredAt(need)) {
        throw new AppError(
          'This need request has expired and can no longer accept contributions',
          409,
          'NEED_EXPIRED'
        );
      }

      if (need.status === 'CLOSED' || need.status === 'FULFILLED') {
        throw new AppError(
          `This need has already been ${need.status.toLowerCase()}`,
          409
        );
      }

      const instQuery = Institution.findById(need.institutionId);
      const institution =
        instQuery &&
        typeof (instQuery as unknown as { session?: unknown }).session === 'function'
          ? await (instQuery as unknown as {
              session: (
                s: ClientSession | null
              ) => Promise<ApprovedInstitutionSummary | null>;
            }).session(session ?? null)
          : ((await instQuery) as unknown as ApprovedInstitutionSummary | null);

      if (
        !institution ||
        !institution.isActive ||
        institution.verificationStatus !== 'APPROVED'
      ) {
        throw new AppError(
          'Contributions are only permitted for verified and approved institutions',
          403
        );
      }

      const needItems = Array.isArray(need.items) ? need.items : [];
      const targetItem =
        needItems.length > 0
          ? input.needItemId
            ? needItems.find((it) => it._id?.toString() === input.needItemId)
            : needItems.length === 1
              ? needItems[0]
              : undefined
          : undefined;

      if (needItems.length > 0) {
        if (!targetItem) {
          throw new AppError(
            input.needItemId
              ? 'Requested item was not found inside this institution request'
              : 'Please select an individual item inside this multi-item request',
            input.needItemId ? 404 : 400
          );
        }
        if (
          targetItem.status === 'CLOSED' ||
          targetItem.status === 'FULFILLED' ||
          targetItem.status === 'EXPIRED'
        ) {
          throw new AppError(
            `This item (${targetItem.itemName}) is ${targetItem.status.toLowerCase()} and no longer accepting contributions`,
            409
          );
        }
        if (input.unit && input.unit !== targetItem.unit) {
          throw new AppError(
            `Contribution unit (${input.unit}) does not match item unit (${targetItem.unit})`,
            400
          );
        }
      } else if (input.needItemId && input.needItemId !== need._id.toString()) {
        throw new AppError(
          'Requested item was not found inside this institution request',
          404
        );
      }

      const targetUnit = targetItem ? targetItem.unit : need.unit;
      const targetItemName = targetItem
        ? targetItem.itemName
        : (need.itemName ?? need.title);
      const targetCategory = targetItem ? targetItem.category : need.category;

      const unallocatedRemaining = targetItem
        ? getUnallocatedNeedQuantity(targetItem)
        : getUnallocatedNeedQuantity(need);
      if (unallocatedRemaining === 0) {
        throw new AppError(
          targetItem
            ? `${targetItem.itemName} has already been fully allocated`
            : 'This need has already been fully allocated',
          409
        );
      }

      if (input.quantity > unallocatedRemaining) {
        throw new AppError(
          `Requested quantity exceeds remaining need (${unallocatedRemaining} ${targetUnit})`,
          409
        );
      }

      const institutionAddress = `${institution.address.street ?? ''}, ${
        institution.address.district ?? institution.address.city ?? ''
      }`.replace(/^,\s*/, '');

      const deliveryPreference =
        input.preferredDeliveryMethod ?? 'DELIVER_BY_DONOR';

      const [createdDonation] = await Donation.create(
        [
          {
            donationKind: 'NEED_FULFILMENT',
            donorId: new Types.ObjectId(userId),
            donorName,
            actualDonorName: donorName,
            needId: need._id,
            needItemId: targetItem?._id ?? null,
            needTitle: need.title,
            itemName: targetItemName,
            category: targetCategory,
            institutionId: need.institutionId,
            institutionName: institution.name,
            institutionAddress,
            quantity: input.quantity,
            unit: targetUnit,
            sourceType: input.contributionType,
            contributionType: input.contributionType,
            communityId: verifiedCommunity?._id ?? null,
            communityName: verifiedCommunity?.name ?? null,
            status: 'SUBMITTED',
            method: deliveryPreference,
            preferredDeliveryMethod: deliveryPreference,
            scheduledDateLabel: 'Not scheduled yet',
            submittedAtLabel: formatTodayLabel(),
            note: input.note ?? null,
            idempotencyKey: effectiveKey ?? null,
          },
        ],
        { session }
      );

      if (verifiedCommunity) {
        await DonorCommunity.updateOne(
          { _id: verifiedCommunity._id },
          {
            $push: {
              activities: {
                $each: [
                  {
                    actorName: donorName,
                    summary: `Contributed ${input.quantity} ${targetUnit} of ${targetItemName} toward ${need.title}`,
                    timestampLabel: formatTodayLabel(),
                  },
                ],
                $position: 0,
              },
            },
          },
          { session }
        );
      }

      await notifyInstitutionRepresentatives(need.institutionId, (uid) => ({
        eventKey: `donation-submitted-${createdDonation._id.toString()}-${uid}`,
        eventType: 'CONTRIBUTION_SUBMITTED',
        toastType: 'INFO',
        title: 'New donor contribution received',
        message: `${verifiedCommunity?.name ?? donorName} pledged ${input.quantity} ${targetUnit} of ${targetItemName} toward ${need.title}.`,
        relatedRequestId: need._id,
        relatedItemId: targetItem?._id ?? null,
        relatedContributionId: createdDonation._id,
        destinationPath: `/institution/donations/${createdDonation._id.toString()}`,
      }));

      return {
        donation: serializeDonation(createdDonation),
        need: serializeNeed(need, institution),
        deduplicated: false,
      };
    });
  } catch (error) {
    if (effectiveKey && isDuplicateKeyError(error)) {
      const existing = await Donation.findOne({
        donorId: userId,
        idempotencyKey: effectiveKey,
      });
      if (existing) {
        await removeDonationPhotoFile(options.uploadedPhoto?.storageKey);
        return {
          donation: serializeDonation(existing),
          need: null,
          deduplicated: true,
        };
      }
    }
    throw error;
  }
}

export async function getDonationPhotoForDonorOrInstitution(params: {
  requesterUserId: string;
  requesterRole: string;
  donationId: string;
}): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
  if (!Types.ObjectId.isValid(params.donationId)) {
    throw new AppError('Invalid donation identifier', 400);
  }

  const donation = await Donation.findById(params.donationId);
  if (!donation || !donation.photoDocument?.storageKey) {
    throw new AppError('Donation photo not found', 404);
  }

  const isOwningDonor = donation.donorId.toString() === params.requesterUserId;
  let isOwningInstitution = false;
  if (params.requesterRole === 'INSTITUTION_REPRESENTATIVE') {
    const inst = await Institution.findOne({
      _id: donation.institutionId,
      isActive: true,
      verificationStatus: 'APPROVED',
      $or: [
        { representatives: params.requesterUserId },
        { 'representativeProfile.userId': params.requesterUserId },
      ],
    });
    isOwningInstitution = Boolean(inst);
  }

  if (!isOwningDonor && !isOwningInstitution) {
    throw new AppError('You do not have permission to view this photo', 403);
  }

  const buffer = await readDonationPhotoBuffer(donation.photoDocument.storageKey);
  return {
    buffer,
    mimeType: donation.photoDocument.mimeType,
    originalName: donation.photoDocument.originalName,
  };
}

export async function scheduleDonationDelivery(
  userId: string,
  donationId: string,
  input: ScheduleDeliveryInput
) {
  if (!Types.ObjectId.isValid(donationId)) {
    throw new AppError('Invalid donation identifier', 400);
  }

  const donation = await Donation.findOne({ _id: donationId, donorId: userId });
  if (!donation) {
    throw new AppError('Donation not found', 404);
  }

  if (donation.status === 'SUBMITTED') {
    throw new AppError(
      'Contribution must be accepted by the institution before scheduling delivery',
      409
    );
  }

  if (
    donation.status === 'REJECTED' ||
    donation.status === 'DELIVERED' ||
    donation.status === 'RECEIPT_CONFIRMED' ||
    donation.status === 'RECEIVED' ||
    donation.status === 'CANCELLED' ||
    ['PICKUP_IN_PROGRESS', 'PICKED_UP', 'DELIVERED', 'COMPLETED'].includes(
      donation.pickupCoordination?.status ?? ''
    )
  ) {
    throw new AppError(
      'Delivery schedule cannot be modified after handover has started or contribution is closed',
      409
    );
  }

  const parsedDate = new Date(input.scheduledDate);
  const prevCoord = donation.pickupCoordination;
  const hadConfirmed = Boolean(
    prevCoord?.confirmedDetails ||
      prevCoord?.status === 'CONFIRMED' ||
      prevCoord?.status === 'ACCEPTED'
  );
  const nextVersion = (prevCoord?.currentVersion ?? 0) + 1;
  const now = new Date();
  const supersededHistory = (prevCoord?.history ?? []).map((entry) =>
    entry.responseStatus === 'PENDING'
      ? { ...entry, responseStatus: 'SUPERSEDED' as const }
      : entry
  );
  const proposal = {
    proposalVersion: nextVersion,
    method: input.method,
    scheduledDate: input.scheduledDate,
    scheduledTimeSlot: input.scheduledTimeSlot,
    pickupLocation: donation.institutionAddress || 'Institution campus',
    instructions: donation.pickupDetails?.notes ?? null,
    proposedByUserId: new Types.ObjectId(userId),
    proposedByRole: 'DONOR' as const,
    proposedAt: now,
    respondedByUserId: null,
    respondedByRole: null,
    respondedAt: null,
    responseStatus: 'PENDING' as const,
    rejectionReason: null,
  };
  const nextCoord: IPickupCoordination = {
    status: hadConfirmed ? 'RESCHEDULE_REQUESTED' : 'PROPOSED',
    currentVersion: nextVersion,
    activeProposal: proposal,
    confirmedDetails: null,
    history: [...supersededHistory, proposal],
    pickedUpAt: prevCoord?.pickedUpAt ?? null,
    deliveredAt: prevCoord?.deliveredAt ?? null,
    completedAt: prevCoord?.completedAt ?? null,
  };

  donation.method = input.method;
  donation.scheduledDateLabel = input.scheduledDate;
  donation.scheduledTimeSlot = input.scheduledTimeSlot;
  donation.pickupDetails = {
    method: input.method,
    scheduledDate: Number.isNaN(parsedDate.getTime())
      ? input.scheduledDate
      : parsedDate,
    timeWindow: input.scheduledTimeSlot,
    notes: donation.pickupDetails?.notes ?? null,
  };
  donation.pickupCoordination = nextCoord;
  await donation.save();

  await notifyInstitutionRepresentatives(donation.institutionId, (uid) => ({
    eventKey: `pickup-prop-donation-${donation._id.toString()}-v${nextVersion}-${uid}`,
    eventType: hadConfirmed ? 'PICKUP_UPDATED' : 'PICKUP_PROPOSED',
    toastType: 'INFO',
    title: hadConfirmed
      ? 'Pickup schedule updated by donor'
      : 'Donor proposed pickup schedule',
    message: `Donor proposed ${input.scheduledDate} (${input.scheduledTimeSlot}) for ${donation.itemName ?? donation.needTitle}.`,
    relatedContributionId: donation._id,
    destinationPath: `/institution/donations/${donation._id.toString()}`,
  }));

  return serializeDonation(donation);
}

export async function confirmDonationReceipt(
  _userId: string,
  _donationId: string
): Promise<never> {
  throw new AppError(
    'Physical receipt confirmation must be recorded by the receiving institution',
    403
  );
}

export async function listCommunities(
  userId: string,
  filters: ListCommunitiesQueryInput = {}
) {
  const communityQuery: Record<string, unknown> = { isActive: true };
  if (filters.city) {
    communityQuery.city = new RegExp(`^${escapeRegex(filters.city)}$`, 'i');
  }
  if (filters.area) {
    communityQuery.area = new RegExp(`^${escapeRegex(filters.area)}$`, 'i');
  }
  if (filters.search && filters.search.trim()) {
    const pattern = new RegExp(escapeRegex(filters.search.trim()), 'i');
    communityQuery.$or = [
      { name: pattern },
      { area: pattern },
      { city: pattern },
      { description: pattern },
    ];
  }

  const [communities, drives] = await Promise.all([
    DonorCommunity.find(communityQuery).sort({ createdAt: -1 }),
    CommunityDrive.find({ status: { $ne: 'COMPLETED' } }),
  ]);

  const driveCountByCommunity = new Map<string, number>();
  for (const drive of drives) {
    const key = drive.communityId.toString();
    driveCountByCommunity.set(key, (driveCountByCommunity.get(key) ?? 0) + 1);
  }

  return communities.map((c) => {
    const serialized = serializeCommunity(c, userId);
    return {
      ...serialized,
      activeDriveCount: driveCountByCommunity.get(serialized.id) ?? 0,
    };
  });
}

export async function listMyCommunities(userId: string) {
  const [communities, drives] = await Promise.all([
    DonorCommunity.find({
      isActive: true,
      'members.userId': new Types.ObjectId(userId),
    }).sort({ createdAt: -1 }),
    CommunityDrive.find({ status: { $ne: 'COMPLETED' } }),
  ]);

  const driveCountByCommunity = new Map<string, number>();
  for (const drive of drives) {
    const key = drive.communityId.toString();
    driveCountByCommunity.set(key, (driveCountByCommunity.get(key) ?? 0) + 1);
  }

  return communities.map((c) => {
    const serialized = serializeCommunity(c, userId);
    return {
      ...serialized,
      activeDriveCount: driveCountByCommunity.get(serialized.id) ?? 0,
    };
  });
}

export async function getCommunityDetails(userId: string, communityId: string) {
  if (!Types.ObjectId.isValid(communityId)) {
    throw new AppError('Invalid community identifier', 400);
  }

  const [community, donations] = await Promise.all([
    DonorCommunity.findById(communityId),
    Donation.find({
      communityId,
      $or: [{ sourceType: 'COMMUNITY' }, { contributionType: 'COMMUNITY' }],
    }).sort({ createdAt: -1 }),
  ]);

  if (!community || !community.isActive) {
    throw new AppError('Community not found', 404);
  }

  return {
    community: serializeCommunity(community, userId),
    donations: donations.map(serializeDonation),
  };
}

export async function getCommunityDonations(communityId: string) {
  if (!Types.ObjectId.isValid(communityId)) {
    throw new AppError('Invalid community identifier', 400);
  }

  const community = await DonorCommunity.findById(communityId);
  if (!community || !community.isActive) {
    throw new AppError('Community not found', 404);
  }

  const donations = await Donation.find({
    communityId,
    $or: [{ sourceType: 'COMMUNITY' }, { contributionType: 'COMMUNITY' }],
  }).sort({ createdAt: -1 });

  return donations.map(serializeDonation);
}

export async function createCommunity(
  userId: string,
  input: CreateCommunityInput
) {
  const donor = await resolveAuthenticatedDonor(userId);
  const onboardingDoc = await DonorProfile.findOne({ userId });
  const creatorName = onboardingDoc?.name || donor.name;

  const created = await DonorCommunity.create({
    name: input.name,
    area: input.area,
    city: input.city,
    description: input.description,
    creatorId: new Types.ObjectId(userId),
    creatorName,
    members: [
      {
        userId: new Types.ObjectId(userId),
        name: creatorName,
        role: 'CREATOR',
        status: 'ACTIVE',
        joinedAt: new Date(),
        joinedAtLabel: `Created ${formatTodayLabel()}`,
      },
    ],
    activities: [
      {
        actorName: creatorName,
        summary: `Created ${input.name}`,
        timestampLabel: formatTodayLabel(),
      },
    ],
    isActive: true,
  });

  return serializeCommunity(created, userId);
}

export async function requestToJoinCommunity(
  userId: string,
  communityId: string
) {
  if (!Types.ObjectId.isValid(communityId)) {
    throw new AppError('Invalid community identifier', 400);
  }

  const donor = await resolveAuthenticatedDonor(userId);
  const onboardingDoc = await DonorProfile.findOne({ userId });
  const donorName = onboardingDoc?.name || donor.name;
  const userObjectId = new Types.ObjectId(userId);
  const now = new Date();

  const community = await DonorCommunity.findById(communityId);
  if (!community || !community.isActive) {
    throw new AppError('Community not found', 404);
  }

  const existingMember = community.members.find(
    (m) => m.userId?.toString() === userId
  );
  if (existingMember) {
    if (existingMember.status === 'ACTIVE') {
      throw new AppError('You are already an active member of this community', 409);
    }
    if (existingMember.status === 'PENDING') {
      throw new AppError('Your join request is already pending approval', 409);
    }
    existingMember.status = 'PENDING';
    existingMember.joinedAt = now;
    existingMember.joinedAtLabel = `Requested ${formatTodayLabel()}`;
    community.activities.unshift({
      _id: new Types.ObjectId(),
      actorName: donorName,
      summary: `Requested to join ${community.name}`,
      timestampLabel: formatTodayLabel(),
    });
    await community.save();
    return serializeCommunity(community, userId);
  }

  // Atomic conditional push prevents concurrent duplicate join records for the same user
  const updated = await DonorCommunity.findOneAndUpdate(
    {
      _id: communityId,
      isActive: true,
      'members.userId': { $ne: userObjectId },
    },
    {
      $push: {
        members: {
          _id: new Types.ObjectId(),
          userId: userObjectId,
          name: donorName,
          role: 'MEMBER',
          status: 'PENDING',
          joinedAt: now,
          joinedAtLabel: `Requested ${formatTodayLabel()}`,
        },
        activities: {
          $each: [
            {
              _id: new Types.ObjectId(),
              actorName: donorName,
              summary: `Requested to join ${community.name}`,
              timestampLabel: formatTodayLabel(),
            },
          ],
          $position: 0,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Your join request is already pending or active', 409);
  }

  return serializeCommunity(updated, userId);
}

export async function updateCommunityMemberStatus(
  userId: string,
  communityId: string,
  memberId: string,
  input: UpdateMembershipInput
) {
  if (!Types.ObjectId.isValid(communityId) || !Types.ObjectId.isValid(memberId)) {
    throw new AppError('Invalid community or member identifier', 400);
  }

  const community = await DonorCommunity.findById(communityId);
  if (!community || !community.isActive) {
    throw new AppError('Community not found', 404);
  }

  const actingMember = community.members.find(
    (m) => m.userId?.toString() === userId
  );
  if (
    !actingMember ||
    actingMember.status !== 'ACTIVE' ||
    (actingMember.role !== 'CREATOR' && actingMember.role !== 'ADMIN')
  ) {
    throw new AppError(
      'Only active community creators or admins can manage memberships',
      403
    );
  }

  const targetMember = community.members.find(
    (m) => m._id.toString() === memberId
  );
  if (!targetMember) {
    throw new AppError('Community member not found', 404);
  }
  if (targetMember.role === 'CREATOR') {
    throw new AppError('Community creator cannot be removed or modified', 400);
  }

  targetMember.status = input.status;
  if (input.status === 'ACTIVE') {
    targetMember.joinedAt = new Date();
    targetMember.joinedAtLabel = `Joined ${formatTodayLabel()}`;
    if (input.role) {
      targetMember.role = input.role;
    }
  }

  community.activities.unshift({
    _id: new Types.ObjectId(),
    actorName: actingMember.name,
    summary: `Updated ${targetMember.name} membership to ${input.status}`,
    timestampLabel: formatTodayLabel(),
  });

  await community.save();
  return serializeCommunity(community, userId);
}

export async function createCommunityDrive(
  userId: string,
  input: CreateDriveInput
) {
  const community = await DonorCommunity.findById(input.communityId);
  if (!community || !community.isActive) {
    throw new AppError('Community not found', 404);
  }

  const membership = community.members.find(
    (m) => m.userId?.toString() === userId
  );
  if (!membership || membership.status !== 'ACTIVE') {
    throw new AppError(
      'Only ACTIVE community members can launch a drive for this community',
      403
    );
  }

  const institution = await Institution.findById(input.targetInstitutionId);
  if (!institution || !institution.isActive || institution.verificationStatus !== 'APPROVED') {
    throw new AppError('Approved target institution not found', 404);
  }

  const drive = await CommunityDrive.create({
    title: input.title,
    communityId: community._id,
    communityName: community.name,
    creatorId: new Types.ObjectId(userId),
    description: input.description,
    collectionPeriod: input.collectionPeriod,
    collectionLocation: input.collectionLocation,
    itemCategories: input.itemCategories,
    additionalNotes: input.additionalNotes,
    targetInstitutionId: institution._id,
    targetInstitutionName: institution.name,
    collectedItems: 0,
    targetItems: input.targetItems,
    status: 'ONGOING',
  });

  community.activities.unshift({
    _id: new Types.ObjectId(),
    actorName: membership.name,
    summary: `Launched drive: ${drive.title}`,
    timestampLabel: formatTodayLabel(),
  });
  await community.save();

  return serializeDrive(drive);
}

async function verifyDriveActiveMember(userId: string, driveId: string) {
  if (!Types.ObjectId.isValid(driveId)) {
    throw new AppError('Invalid drive identifier', 400);
  }
  const drive = await CommunityDrive.findById(driveId);
  if (!drive) {
    throw new AppError('Drive not found', 404);
  }

  const community = await DonorCommunity.findById(drive.communityId);
  const membership = community?.members.find(
    (m) => m.userId?.toString() === userId
  );
  if (!membership || membership.status !== 'ACTIVE') {
    throw new AppError(
      'Only ACTIVE community members can update this drive',
      403
    );
  }

  return drive;
}

export async function addDriveInventory(
  userId: string,
  driveId: string,
  addedItems: number
) {
  const drive = await verifyDriveActiveMember(userId, driveId);
  if (drive.status === 'COMPLETED') {
    throw new AppError('Completed drives cannot accept inventory updates', 409);
  }

  drive.collectedItems += addedItems;
  await drive.save();
  return serializeDrive(drive);
}

export async function scheduleDrivePickup(
  userId: string,
  driveId: string,
  scheduleLabel: string
) {
  const drive = await verifyDriveActiveMember(userId, driveId);
  if (drive.status === 'COMPLETED') {
    throw new AppError('Completed drives cannot be rescheduled', 409);
  }

  drive.status = 'PICKUP_SCHEDULED';
  drive.pickupScheduleLabel = scheduleLabel;
  await drive.save();
  return serializeDrive(drive);
}

export async function completeDrive(userId: string, driveId: string) {
  const drive = await verifyDriveActiveMember(userId, driveId);
  drive.status = 'COMPLETED';
  await drive.save();
  return serializeDrive(drive);
}

export async function createSpecialOccasionRequest(
  userId: string,
  input: CreateOccasionInput
) {
  const donor = await resolveAuthenticatedDonor(userId);
  const onboardingDoc = await DonorProfile.findOne({ userId });
  const donorName = onboardingDoc?.name || donor.name;

  const institution = await Institution.findById(input.institutionId);
  if (!institution || !institution.isActive || institution.verificationStatus !== 'APPROVED') {
    throw new AppError('Approved target institution not found', 404);
  }

  const created = await SpecialOccasionRequest.create({
    donorId: new Types.ObjectId(userId),
    donorName,
    occasionCategory: input.occasionCategory,
    title: input.title,
    occasionDate: input.occasionDate,
    description: input.description,
    contributionTypes: input.contributionTypes,
    proposedActivities: input.proposedActivities,
    itinerary: input.itinerary,
    institutionId: institution._id,
    institutionName: institution.name,
    status: 'PENDING',
    submittedAtLabel: formatTodayLabel(),
  });

  return serializeOccasion(created);
}

export async function listMyOccasionRequests(userId: string) {
  const docs = await SpecialOccasionRequest.find({ donorId: userId }).sort({
    createdAt: -1,
  });
  return docs.map(serializeOccasion);
}
