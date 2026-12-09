import mongoose, { ClientSession, Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { requireApprovedInstitutionContext } from './i-institution.service';
import { NeedModel } from './i-need.model';
import {
  CONTRIBUTION_SOURCE_TYPES,
  CONTRIBUTION_STATUSES,
  type ContributionCountsDto,
  type ContributionFilterGroup,
  type ContributionSourceType,
  type ContributionStatus,
  type InstitutionContributionDetailResponseDto,
  type InstitutionContributionListResponseDto,
  type LinkedNeedSnapshotDto,
  type ListContributionsFilterInput,
  type RejectContributionInput,
  type SafeContributionDto,
  type SafePickupDetailsDto,
} from './i-contribution.types';

export interface StoredContributionDoc {
  _id?: { toString(): string } | string;
  id?: string;
  donorId?: Types.ObjectId | string;
  donorName?: string;
  organizationName?: string;
  institutionId: Types.ObjectId | string;
  needId?: Types.ObjectId | string | null;
  needTitle?: string;
  communityId?: Types.ObjectId | string | null;
  communityName?: string | null;
  sourceType?: string;
  contributionType?: string;
  quantity: number;
  unit?: string;
  status: string;
  acceptedAt?: Date | string | null;
  rejectedAt?: Date | string | null;
  rejectionReason?: string | null;
  reviewedByUserId?: Types.ObjectId | string | null;
  pickupDetails?: {
    method?: string | null;
    scheduledDate?: Date | string | null;
    timeWindow?: string | null;
    notes?: string | null;
  } | null;
  deliveredAt?: Date | string | null;
  receivedQuantity?: number | null;
  receiptConfirmedAt?: Date | string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface NeedCapacityRecord {
  _id?: { toString(): string } | string;
  id?: string;
  institutionId: Types.ObjectId | string;
  title: string;
  category: string;
  itemName: string;
  quantityRequired: number;
  fulfilledQuantity: number;
  reservedQuantity?: number;
  remainingQuantity: number;
  unit: string;
  status: string;
}

const VALID_SOURCE_SET = new Set<string>(CONTRIBUTION_SOURCE_TYPES);
const VALID_STATUS_SET = new Set<string>(CONTRIBUTION_STATUSES);

function toIsoString(value: Date | string | undefined | null): string {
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

function normalizeSourceType(doc: StoredContributionDoc): ContributionSourceType {
  const raw = (doc.sourceType || doc.contributionType || 'INDIVIDUAL').toUpperCase();
  if (VALID_SOURCE_SET.has(raw)) {
    return raw as ContributionSourceType;
  }
  if (raw.includes('COMMUNITY')) {
    return 'COMMUNITY';
  }
  if (raw.includes('RESTAURANT') || raw.includes('HOTEL') || raw.includes('FOOD_OFFER')) {
    return 'RESTAURANT';
  }
  return 'INDIVIDUAL';
}

function normalizeStatus(status: string | undefined): ContributionStatus {
  const upper = (status || 'SUBMITTED').toUpperCase();
  if (VALID_STATUS_SET.has(upper)) {
    return upper as ContributionStatus;
  }
  return 'SUBMITTED';
}

function resolveIdString(value: { toString(): string } | string | undefined | null): string {
  if (!value) {
    return '';
  }
  return typeof value === 'string' ? value : value.toString();
}

function mapPickupDetails(
  raw: StoredContributionDoc['pickupDetails']
): SafePickupDetailsDto | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  return {
    method: typeof raw.method === 'string' ? raw.method : null,
    scheduledDate: toNullableIsoString(raw.scheduledDate),
    timeWindow: typeof raw.timeWindow === 'string' ? raw.timeWindow : null,
    notes: typeof raw.notes === 'string' ? raw.notes : null,
  };
}

function toSafeContributionDto(
  doc: StoredContributionDoc,
  needTitleFallback?: string
): SafeContributionDto {
  const sourceType = normalizeSourceType(doc);
  const donorAttribution =
    doc.communityName?.trim() && sourceType === 'COMMUNITY'
      ? doc.donorName?.trim() || doc.communityName.trim()
      : doc.organizationName?.trim() ||
        doc.donorName?.trim() ||
        (sourceType === 'RESTAURANT' ? 'Hospitality Partner' : 'HRIDAYA Donor');

  return {
    id: doc.id?.trim() || resolveIdString(doc._id),
    institutionId: resolveIdString(doc.institutionId),
    needId: doc.needId ? resolveIdString(doc.needId) : null,
    needTitle: doc.needTitle?.trim() || needTitleFallback || 'Institutional Requirement',
    donorName: donorAttribution,
    communityId: doc.communityId ? resolveIdString(doc.communityId) : null,
    communityName: doc.communityName?.trim() || null,
    sourceType,
    quantity: typeof doc.quantity === 'number' ? doc.quantity : 0,
    unit: doc.unit?.trim() || 'units',
    status: normalizeStatus(doc.status),
    acceptedAt: toNullableIsoString(doc.acceptedAt),
    rejectedAt: toNullableIsoString(doc.rejectedAt),
    rejectionReason: doc.rejectionReason?.trim() || null,
    pickupDetails: mapPickupDetails(doc.pickupDetails),
    deliveredAt: toNullableIsoString(doc.deliveredAt),
    receivedQuantity:
      typeof doc.receivedQuantity === 'number' ? doc.receivedQuantity : null,
    receiptConfirmedAt: toNullableIsoString(doc.receiptConfirmedAt),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

function toLinkedNeedSnapshot(need: NeedCapacityRecord): LinkedNeedSnapshotDto {
  return {
    id: need.id?.trim() || resolveIdString(need._id),
    title: need.title,
    category: need.category,
    itemName: need.itemName,
    quantityRequired: need.quantityRequired,
    fulfilledQuantity: need.fulfilledQuantity,
    reservedQuantity: typeof need.reservedQuantity === 'number' ? need.reservedQuantity : 0,
    remainingQuantity: need.remainingQuantity,
    unit: need.unit,
    status: need.status,
  };
}

function matchesStatusGroup(
  status: ContributionStatus,
  group: ContributionFilterGroup
): boolean {
  switch (group) {
    case 'PENDING_REVIEW':
      return status === 'SUBMITTED';
    case 'ACCEPTED':
      return status === 'ACCEPTED';
    case 'REJECTED':
      return status === 'REJECTED';
    case 'IN_FULFILMENT':
      return status === 'PICKUP_ARRANGED' || status === 'DELIVERED';
    case 'COMPLETED':
      return status === 'RECEIPT_CONFIRMED';
    case 'ALL':
    default:
      return true;
  }
}

function computeContributionCounts(
  items: ReadonlyArray<SafeContributionDto>
): ContributionCountsDto {
  let pendingReview = 0;
  let accepted = 0;
  let rejected = 0;
  let inFulfilment = 0;
  let completed = 0;

  for (const item of items) {
    if (item.status === 'SUBMITTED') {
      pendingReview += 1;
    } else if (item.status === 'ACCEPTED') {
      accepted += 1;
    } else if (item.status === 'REJECTED') {
      rejected += 1;
    } else if (
      item.status === 'PICKUP_ARRANGED' ||
      item.status === 'DELIVERED'
    ) {
      inFulfilment += 1;
    } else if (item.status === 'RECEIPT_CONFIRMED') {
      completed += 1;
    }
  }

  return {
    all: items.length,
    pendingReview,
    accepted,
    rejected,
    inFulfilment,
    completed,
  };
}

function getDonationsCollection() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return null;
  }
  return mongoose.connection.db.collection('donations');
}

function isUnsupportedTransactionError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return /Transaction numbers are only allowed on a replica set|does not support transactions/i.test(
    error.message
  );
}

/**
 * Persistence adapter over shared `donations` collection + `NeedModel`,
 * isolated cleanly so live Atlas queries use native transactions / atomic
 * conditional updates and offline unit tests can stub cleanly via `mock.method`.
 */
export const contributionStore = {
  async findByInstitution(
    institutionObjectId: Types.ObjectId
  ): Promise<StoredContributionDoc[]> {
    const col = getDonationsCollection();
    if (!col) {
      return [];
    }
    const docs = await col
      .find({ institutionId: institutionObjectId })
      .sort({ createdAt: -1 })
      .toArray();
    return docs as unknown as StoredContributionDoc[];
  },

  async findById(contributionId: string): Promise<StoredContributionDoc | null> {
    const col = getDonationsCollection();
    if (!col) {
      return null;
    }
    const doc = await col.findOne({ _id: new Types.ObjectId(contributionId) });
    return (doc as unknown as StoredContributionDoc | null) ?? null;
  },

  async findNeedById(needId: string): Promise<NeedCapacityRecord | null> {
    if (!Types.ObjectId.isValid(needId)) {
      return null;
    }
    const need = await NeedModel.findById(needId);
    return (need as unknown as NeedCapacityRecord | null) ?? null;
  },

  async findNeedsByIds(needIds: string[]): Promise<Map<string, NeedCapacityRecord>> {
    const validIds = needIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    const map = new Map<string, NeedCapacityRecord>();
    if (validIds.length === 0) {
      return map;
    }

    const found = await NeedModel.find({ _id: { $in: validIds } });
    for (const item of found as unknown as NeedCapacityRecord[]) {
      const key = item.id?.trim() || resolveIdString(item._id);
      if (key) {
        map.set(key, item);
      }
    }
    return map;
  },

  async reserveNeedCapacityAtomic(params: {
    needId: string;
    institutionObjectId: Types.ObjectId;
    quantity: number;
    session?: ClientSession;
  }): Promise<NeedCapacityRecord | null> {
    const updated = await NeedModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(params.needId),
        institutionId: params.institutionObjectId,
        status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
        $expr: {
          $gte: [
            {
              $subtract: [
                '$quantityRequired',
                {
                  $add: [
                    '$fulfilledQuantity',
                    { $ifNull: ['$reservedQuantity', 0] },
                  ],
                },
              ],
            },
            params.quantity,
          ],
        },
      },
      {
        $inc: { reservedQuantity: params.quantity },
      },
      {
        new: true,
        ...(params.session ? { session: params.session } : {}),
      }
    );

    return (updated as unknown as NeedCapacityRecord | null) ?? null;
  },

  async releaseNeedCapacityAtomic(params: {
    needId: string;
    institutionObjectId: Types.ObjectId;
    quantity: number;
  }): Promise<void> {
    await NeedModel.updateOne(
      {
        _id: new Types.ObjectId(params.needId),
        institutionId: params.institutionObjectId,
        reservedQuantity: { $gte: params.quantity },
      },
      {
        $inc: { reservedQuantity: -params.quantity },
      }
    );
  },

  async transitionSubmittedStatus(params: {
    contributionId: string;
    institutionObjectId: Types.ObjectId;
    nextStatus: 'ACCEPTED' | 'REJECTED';
    reviewerUserId: Types.ObjectId;
    rejectionReason?: string;
    session?: ClientSession;
  }): Promise<StoredContributionDoc | null> {
    const col = getDonationsCollection();
    if (!col) {
      return null;
    }

    const now = new Date();
    const setFields: Record<string, unknown> = {
      status: params.nextStatus,
      reviewedByUserId: params.reviewerUserId,
      updatedAt: now,
    };

    if (params.nextStatus === 'ACCEPTED') {
      setFields.acceptedAt = now;
    } else {
      setFields.rejectedAt = now;
      setFields.rejectionReason = params.rejectionReason ?? null;
    }

    const result = await col.findOneAndUpdate(
      {
        _id: new Types.ObjectId(params.contributionId),
        institutionId: params.institutionObjectId,
        status: 'SUBMITTED',
      },
      { $set: setFields },
      {
        returnDocument: 'after',
        ...(params.session ? { session: params.session } : {}),
      }
    );

    return (result as unknown as StoredContributionDoc | null) ?? null;
  },

  async runInOptionalTransaction<T>(
    work: (session?: ClientSession) => Promise<T>
  ): Promise<T> {
    if (mongoose.connection.readyState !== 1) {
      return work(undefined);
    }

    let session: ClientSession | null = null;
    try {
      session = await mongoose.startSession();
      let result!: T;
      await session.withTransaction(async () => {
        result = await work(session ?? undefined);
      });
      return result;
    } catch (error) {
      if (isUnsupportedTransactionError(error)) {
        return work(undefined);
      }
      throw error;
    } finally {
      if (session) {
        await session.endSession();
      }
    }
  },
};

export async function listInstitutionContributions(
  authenticatedUserId: string,
  filter: ListContributionsFilterInput = {}
): Promise<InstitutionContributionListResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  const rawDocs = await contributionStore.findByInstitution(ctx.institutionObjectId);

  const missingNeedTitleIds = rawDocs
    .filter((doc) => !doc.needTitle && doc.needId)
    .map((doc) => resolveIdString(doc.needId));
  const needMap = await contributionStore.findNeedsByIds(missingNeedTitleIds);

  const safeAll = rawDocs.map((doc) => {
    const needIdStr = doc.needId ? resolveIdString(doc.needId) : '';
    const needRecord = needIdStr ? needMap.get(needIdStr) : undefined;
    return toSafeContributionDto(doc, needRecord?.title);
  });

  const counts = computeContributionCounts(safeAll);
  const statusGroup = filter.statusGroup ?? 'ALL';

  const filtered = safeAll.filter((item) => {
    if (filter.source && item.sourceType !== filter.source) {
      return false;
    }
    return matchesStatusGroup(item.status, statusGroup);
  });

  return {
    contributions: filtered,
    counts,
  };
}

export async function getInstitutionContributionById(
  authenticatedUserId: string,
  contributionId: string
): Promise<InstitutionContributionDetailResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);

  if (!Types.ObjectId.isValid(contributionId)) {
    throw new AppError('Invalid contribution identifier', 400, 'INVALID_CONTRIBUTION_ID');
  }

  const rawDoc = await contributionStore.findById(contributionId);
  if (!rawDoc) {
    throw new AppError('Incoming contribution not found', 404, 'CONTRIBUTION_NOT_FOUND');
  }

  if (resolveIdString(rawDoc.institutionId) !== ctx.institutionId) {
    throw new AppError(
      'You do not have permission to access this contribution',
      403,
      'CONTRIBUTION_ACCESS_DENIED'
    );
  }

  const needIdStr = rawDoc.needId ? resolveIdString(rawDoc.needId) : '';
  const linkedNeed = needIdStr ? await contributionStore.findNeedById(needIdStr) : null;

  return {
    contribution: toSafeContributionDto(rawDoc, linkedNeed?.title),
    linkedNeed: linkedNeed ? toLinkedNeedSnapshot(linkedNeed) : null,
  };
}

export async function acceptInstitutionContribution(
  authenticatedUserId: string,
  contributionId: string
): Promise<InstitutionContributionDetailResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);

  if (!Types.ObjectId.isValid(contributionId)) {
    throw new AppError('Invalid contribution identifier', 400, 'INVALID_CONTRIBUTION_ID');
  }

  const existing = await contributionStore.findById(contributionId);
  if (!existing) {
    throw new AppError('Incoming contribution not found', 404, 'CONTRIBUTION_NOT_FOUND');
  }

  if (resolveIdString(existing.institutionId) !== ctx.institutionId) {
    throw new AppError(
      'You do not have permission to manage this contribution',
      403,
      'CONTRIBUTION_ACCESS_DENIED'
    );
  }

  const currentStatus = normalizeStatus(existing.status);
  if (
    currentStatus === 'ACCEPTED' ||
    currentStatus === 'PICKUP_ARRANGED' ||
    currentStatus === 'DELIVERED' ||
    currentStatus === 'RECEIPT_CONFIRMED'
  ) {
    throw new AppError(
      'This contribution has already been accepted',
      409,
      'DUPLICATE_CONTRIBUTION_DECISION'
    );
  }

  if (currentStatus !== 'SUBMITTED') {
    throw new AppError(
      `Cannot accept a contribution with status ${currentStatus}`,
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }

  if (typeof existing.quantity !== 'number' || existing.quantity <= 0) {
    throw new AppError(
      'Contribution quantity must be positive before acceptance',
      400,
      'INVALID_CONTRIBUTION_QUANTITY'
    );
  }

  const needIdStr = existing.needId ? resolveIdString(existing.needId) : '';
  if (!needIdStr || !Types.ObjectId.isValid(needIdStr)) {
    throw new AppError(
      'Linked institutional requirement reference is invalid or missing',
      400,
      'MISSING_LINKED_NEED'
    );
  }

  const linkedNeed = await contributionStore.findNeedById(needIdStr);
  if (!linkedNeed) {
    throw new AppError(
      'Linked institutional requirement no longer exists',
      404,
      'NEED_NOT_FOUND'
    );
  }

  if (resolveIdString(linkedNeed.institutionId) !== ctx.institutionId) {
    throw new AppError(
      'Linked requirement does not belong to your institution',
      403,
      'NEED_ACCESS_DENIED'
    );
  }

  if (linkedNeed.status === 'CLOSED' || linkedNeed.status === 'FULFILLED') {
    throw new AppError(
      `Cannot accept contributions for a ${linkedNeed.status.toLowerCase()} requirement`,
      409,
      'NEED_NOT_ACCEPTING_CONTRIBUTIONS'
    );
  }

  return contributionStore.runInOptionalTransaction(async (session) => {
    const reservedNeed = await contributionStore.reserveNeedCapacityAtomic({
      needId: needIdStr,
      institutionObjectId: ctx.institutionObjectId,
      quantity: existing.quantity,
      session,
    });

    if (!reservedNeed) {
      throw new AppError(
        'Insufficient unallocated remaining capacity on the linked requirement to accept this contribution',
        409,
        'INSUFFICIENT_NEED_CAPACITY'
      );
    }

    const updatedContribution = await contributionStore.transitionSubmittedStatus({
      contributionId,
      institutionObjectId: ctx.institutionObjectId,
      nextStatus: 'ACCEPTED',
      reviewerUserId: ctx.representativeObjectId,
      session,
    });

    if (!updatedContribution) {
      if (!session) {
        await contributionStore.releaseNeedCapacityAtomic({
          needId: needIdStr,
          institutionObjectId: ctx.institutionObjectId,
          quantity: existing.quantity,
        });
      }
      throw new AppError(
        'This contribution was already reviewed concurrently',
        409,
        'INVALID_CONTRIBUTION_TRANSITION'
      );
    }

    return {
      contribution: toSafeContributionDto(updatedContribution, reservedNeed.title),
      linkedNeed: toLinkedNeedSnapshot(reservedNeed),
    };
  });
}

export async function rejectInstitutionContribution(
  authenticatedUserId: string,
  contributionId: string,
  input: RejectContributionInput
): Promise<InstitutionContributionDetailResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);

  if (!Types.ObjectId.isValid(contributionId)) {
    throw new AppError('Invalid contribution identifier', 400, 'INVALID_CONTRIBUTION_ID');
  }

  const existing = await contributionStore.findById(contributionId);
  if (!existing) {
    throw new AppError('Incoming contribution not found', 404, 'CONTRIBUTION_NOT_FOUND');
  }

  if (resolveIdString(existing.institutionId) !== ctx.institutionId) {
    throw new AppError(
      'You do not have permission to manage this contribution',
      403,
      'CONTRIBUTION_ACCESS_DENIED'
    );
  }

  const currentStatus = normalizeStatus(existing.status);
  if (currentStatus === 'REJECTED') {
    throw new AppError(
      'This contribution has already been rejected',
      409,
      'DUPLICATE_CONTRIBUTION_DECISION'
    );
  }

  if (currentStatus !== 'SUBMITTED') {
    throw new AppError(
      `Cannot reject a contribution with status ${currentStatus}`,
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }

  const updated = await contributionStore.transitionSubmittedStatus({
    contributionId,
    institutionObjectId: ctx.institutionObjectId,
    nextStatus: 'REJECTED',
    reviewerUserId: ctx.representativeObjectId,
    rejectionReason: input.rejectionReason,
  });

  if (!updated) {
    throw new AppError(
      'This contribution was already reviewed concurrently',
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }

  const needIdStr = updated.needId ? resolveIdString(updated.needId) : '';
  const linkedNeed = needIdStr ? await contributionStore.findNeedById(needIdStr) : null;

  return {
    contribution: toSafeContributionDto(updated, linkedNeed?.title),
    linkedNeed: linkedNeed ? toLinkedNeedSnapshot(linkedNeed) : null,
  };
}
