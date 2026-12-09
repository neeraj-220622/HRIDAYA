import crypto from 'node:crypto';
import mongoose, { ClientSession, FilterQuery, Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Institution } from '../../models/institution.model';
import { User } from '../../models/user.model';
import { DonorCommunity, DonorCommunityDocument } from './d-community.model';
import { DonorDonation, DonorDonationDocument } from './d-donation.model';
import { DonorProfile, DonorProfileDocument } from './d-donor-profile.model';
import type {
  CreateCommunityInput,
  CreateDonationInput,
  CreateDriveInput,
  CreateOccasionInput,
  DonorOnboardingInput,
  ListCommunitiesQueryInput,
  ListNeedsQueryInput,
  ScheduleDeliveryInput,
  UpdateMembershipInput,
} from './d-donor.validator';
import { CommunityDrive, CommunityDriveDocument } from './d-drive.model';
import { DonorNeed, DonorNeedDocument, IDonorNeed } from './d-need.model';
import {
  SpecialOccasionRequest,
  SpecialOccasionRequestDocument,
} from './d-occasion.model';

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
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeNeed(doc: DonorNeedDocument) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    category: doc.category,
    institutionId: doc.institutionId.toString(),
    institutionName: doc.institutionName,
    institutionType: doc.institutionType,
    city: doc.city,
    area: doc.area,
    distanceKm: doc.distanceKm,
    description: doc.description,
    urgency: doc.urgency,
    unit: doc.unit,
    requiredQuantity: doc.requiredQuantity,
    remainingQuantity: doc.remainingQuantity,
    status: doc.status,
    occasionTag: doc.occasionTag ?? doc.occasionType,
    occasionType: doc.occasionType ?? doc.occasionTag,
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

function serializeDonation(doc: DonorDonationDocument) {
  return {
    id: doc._id.toString(),
    donorId: doc.donorId.toString(),
    needId: doc.needId.toString(),
    needTitle: doc.needTitle,
    category: doc.category,
    institutionId: doc.institutionId.toString(),
    institutionName: doc.institutionName,
    institutionAddress: doc.institutionAddress,
    quantity: doc.quantity,
    unit: doc.unit,
    contributionType: doc.contributionType,
    donationType: doc.contributionType,
    actualDonorName: doc.actualDonorName,
    communityId: doc.communityId?.toString(),
    communityName: doc.communityName,
    status: doc.status,
    method: doc.method,
    scheduledDateLabel: doc.scheduledDateLabel,
    scheduledTimeSlot: doc.scheduledTimeSlot,
    submittedAtLabel: doc.submittedAtLabel,
    receivedAtLabel: doc.receivedAtLabel,
    receiptRemarks: doc.receiptRemarks,
    note: doc.note,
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
        onboardingCompleted: true,
        onboardingSkipped: false,
        submittedAtLabel: formatTodayLabel(),
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  return serializeOnboardingProfile(doc);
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

export async function getDonorWorkspaceData(userId: string) {
  const [
    onboardingDoc,
    institutionDocs,
    communityDocs,
    driveDocs,
    donationDocs,
    occasionDocs,
  ] = await Promise.all([
    DonorProfile.findOne({ userId }),
    Institution.find({ verificationStatus: 'APPROVED', isActive: true }).sort({
      createdAt: 1,
    }),
    DonorCommunity.find({ isActive: true }).sort({ createdAt: -1 }),
    CommunityDrive.find().sort({ createdAt: -1 }),
    DonorDonation.find({ donorId: userId }).sort({ createdAt: -1 }),
    SpecialOccasionRequest.find({ donorId: userId }).sort({ createdAt: -1 }),
  ]);

  const approvedInstIds = institutionDocs.map((inst) => inst._id);
  const needsDocs =
    approvedInstIds.length > 0
      ? await DonorNeed.find({
          isActive: true,
          status: 'OPEN',
          remainingQuantity: { $gt: 0 },
          institutionId: { $in: approvedInstIds },
        }).sort({ createdAt: -1 })
      : [];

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

  const institutions = institutionDocs.map((inst) => ({
    id: inst._id.toString(),
    name: inst.name,
    institutionType: inst.institutionType,
    area: inst.location?.area ?? inst.address.city,
    city: inst.address.city,
    residentLabel:
      inst.institutionType === 'ORPHANAGE' ? 'Children care' : 'Senior care',
    needsSummary: needsDocs
      .filter((n) => n.institutionId.toString() === inst._id.toString())
      .map((n) => n.category),
    verified: inst.verificationStatus === 'APPROVED',
  }));

  return {
    onboarding: serializeOnboardingProfile(onboardingDoc),
    needs: needsDocs.map(serializeNeed),
    institutions,
    communities,
    drives: driveDocs.map(serializeDrive),
    donations: donationDocs.map(serializeDonation),
    occasionRequests: occasionDocs.map(serializeOccasion),
  };
}

export async function listDonorNeeds(filters: ListNeedsQueryInput = {}) {
  const approvedInstitutions = await Institution.find({
    verificationStatus: 'APPROVED',
    isActive: true,
  });
  const approvedInstIds = approvedInstitutions.map((inst) => inst._id);
  if (approvedInstIds.length === 0) {
    return [];
  }

  const query: FilterQuery<IDonorNeed> = {
    isActive: true,
    status: 'OPEN',
    remainingQuantity: { $gt: 0 },
    institutionId: { $in: approvedInstIds },
  };

  if (filters.category) {
    query.category = filters.category;
  }
  if (filters.urgency) {
    query.urgency = filters.urgency;
  }
  if (filters.institutionType) {
    query.institutionType = filters.institutionType;
  }
  if (filters.city) {
    query.city = new RegExp(`^${escapeRegex(filters.city)}$`, 'i');
  }
  if (filters.occasion === 'true') {
    query.$or = [
      { occasionTag: { $exists: true, $nin: [''] } },
      { occasionType: { $exists: true, $nin: [''] } },
    ];
  }
  if (filters.search && filters.search.trim()) {
    const pattern = new RegExp(escapeRegex(filters.search.trim()), 'i');
    const searchConds = [
      { title: pattern },
      { institutionName: pattern },
      { city: pattern },
      { area: pattern },
      { category: pattern },
      { description: pattern },
    ];
    if (query.$or) {
      query.$and = [{ $or: query.$or }, { $or: searchConds }];
      delete query.$or;
    } else {
      query.$or = searchConds;
    }
  }

  const docs = await DonorNeed.find(query).sort({ createdAt: -1 });
  return docs.map(serializeNeed);
}

export async function getNeedById(needId: string) {
  if (!Types.ObjectId.isValid(needId)) {
    throw new AppError('Invalid need identifier', 400);
  }

  const need = await DonorNeed.findById(needId);
  if (!need || !need.isActive) {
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

  return serializeNeed(need);
}

export async function listMyDonations(userId: string) {
  const docs = await DonorDonation.find({ donorId: userId }).sort({
    createdAt: -1,
  });
  return docs.map(serializeDonation);
}

export async function getDonationById(userId: string, donationId: string) {
  if (!Types.ObjectId.isValid(donationId)) {
    throw new AppError('Invalid donation identifier', 400);
  }

  const donation = await DonorDonation.findById(donationId);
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

export async function createDonation(
  userId: string,
  input: CreateDonationInput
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

  return runWithTransaction(async (session) => {
    const updatedNeed = await DonorNeed.findOneAndUpdate(
      {
        _id: input.needId,
        isActive: true,
        status: 'OPEN',
        remainingQuantity: { $gte: input.quantity },
      },
      {
        $inc: { remainingQuantity: -input.quantity },
      },
      { new: true, session }
    );

    if (!updatedNeed) {
      const existingNeed = await DonorNeed.findById(input.needId).session(
        session ?? null
      );
      if (!existingNeed || !existingNeed.isActive) {
        throw new AppError('Need not found', 404);
      }
      if (
        existingNeed.status === 'FULFILLED' ||
        existingNeed.remainingQuantity === 0
      ) {
        throw new AppError('This need has already been fulfilled', 409);
      }
      throw new AppError(
        `Requested quantity exceeds remaining need (${existingNeed.remainingQuantity} ${existingNeed.unit})`,
        409
      );
    }

    const rollbackNeedUpdate = async () => {
      if (!session && mongoose.connection.readyState === 1) {
        await DonorNeed.updateOne(
          { _id: updatedNeed._id },
          { $inc: { remainingQuantity: input.quantity }, $set: { status: 'OPEN' } }
        ).catch(() => undefined);
      }
    };

    try {
      const institution = await Institution.findById(
        updatedNeed.institutionId
      ).session(session ?? null);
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

      if (updatedNeed.remainingQuantity === 0) {
        updatedNeed.status = 'FULFILLED';
        await updatedNeed.save({ session });
      }

      const institutionAddress = `${institution.address.street}, ${institution.address.city}`;

      const [createdDonation] = await DonorDonation.create(
        [
          {
            donorId: new Types.ObjectId(userId),
            actualDonorName: donorName,
            needId: updatedNeed._id,
            needTitle: updatedNeed.title,
            category: updatedNeed.category,
            institutionId: updatedNeed.institutionId,
            institutionName: updatedNeed.institutionName,
            institutionAddress,
            quantity: input.quantity,
            unit: updatedNeed.unit,
            contributionType: input.contributionType,
            communityId: verifiedCommunity?._id,
            communityName: verifiedCommunity?.name,
            status: 'SUBMITTED',
            method: 'DELIVER_BY_DONOR',
            scheduledDateLabel: 'Not scheduled yet',
            submittedAtLabel: formatTodayLabel(),
            note: input.note,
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
                    summary: `Contributed ${input.quantity} ${updatedNeed.unit} toward ${updatedNeed.title}`,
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
        need: serializeNeed(updatedNeed),
      };
    } catch (error) {
      await rollbackNeedUpdate();
      throw error;
    }
  });
}

export async function scheduleDonationDelivery(
  userId: string,
  donationId: string,
  input: ScheduleDeliveryInput
) {
  if (!Types.ObjectId.isValid(donationId)) {
    throw new AppError('Invalid donation identifier', 400);
  }

  const donation = await DonorDonation.findOne({ _id: donationId, donorId: userId });
  if (!donation) {
    throw new AppError('Donation not found', 404);
  }
  if (donation.status === 'RECEIVED' || donation.status === 'CANCELLED') {
    throw new AppError(
      'Delivery schedule cannot be modified for completed or cancelled donations',
      409
    );
  }

  donation.method = input.method;
  donation.scheduledDateLabel = input.scheduledDate;
  donation.scheduledTimeSlot = input.scheduledTimeSlot;
  donation.status = 'IN_TRANSIT';
  await donation.save();

  return serializeDonation(donation);
}

export async function confirmDonationReceipt(
  userId: string,
  donationId: string
) {
  if (!Types.ObjectId.isValid(donationId)) {
    throw new AppError('Invalid donation identifier', 400);
  }

  const donation = await DonorDonation.findOne({ _id: donationId, donorId: userId });
  if (!donation) {
    throw new AppError('Donation not found', 404);
  }
  if (donation.status === 'CANCELLED') {
    throw new AppError('Cancelled donation cannot be marked received', 409);
  }

  donation.status = 'RECEIVED';
  donation.receivedAtLabel = formatTodayLabel();
  donation.receiptRemarks =
    donation.receiptRemarks ?? 'All items received in good condition. Thank you!';
  await donation.save();

  return serializeDonation(donation);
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
    DonorDonation.find({
      contributionType: 'COMMUNITY',
      communityId,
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

  const donations = await DonorDonation.find({
    contributionType: 'COMMUNITY',
    communityId,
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
