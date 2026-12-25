import mongoose, { ClientSession, Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import type { IPickupCoordination } from '../../models/pickupCoordination.subschema';
import {
  resolveCanonicalFulfillmentMethod,
  serializePickupCoordination,
} from '../../services/pickupCoordination.service';
import { expireOverdueNeeds } from '../../services/needExpiry.service';
import { readDonationPhotoBuffer } from '../donor/d-donation-upload';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../notifications/notification.service';
import { FoodOffer } from '../restaurant/r-food-offer.model';
import { InstitutionDocumentModel } from './i-institution-document.model';
import { requireApprovedInstitutionContext } from './i-institution.service';
import { type INeedRequestItem, NeedModel, type NeedStatus } from './i-need.model';
import {
  CONTRIBUTION_SOURCE_TYPES,
  CONTRIBUTION_STATUSES,
  type ConfirmReceiptInput,
  type ContributionCountsDto,
  type ContributionFilterGroup,
  type ContributionSourceType,
  type ContributionStatus,
  type DonationKind,
  type InstitutionContributionDetailResponseDto,
  type InstitutionContributionListResponseDto,
  type InstitutionHistoryEventDto,
  type InstitutionHistoryResponseDto,
  type InstitutionRequestHistoryGroupDto,
  type LinkedNeedSnapshotDto,
  type ListContributionsFilterInput,
  type RecordDeliveryInput,
  type RejectContributionInput,
  type SafeContributionDto,
  type SafePickupDetailsDto,
} from './i-contribution.types';

export interface StoredContributionDoc {
  _id?: { toString(): string } | string;
  id?: string;
  donationKind?: string;
  donorId?: Types.ObjectId | string;
  donorName?: string;
  organizationName?: string;
  institutionId: Types.ObjectId | string;
  needId?: Types.ObjectId | string | null;
  needItemId?: Types.ObjectId | string | null;
  needTitle?: string;
  itemName?: string | null;
  category?: string | null;
  description?: string | null;
  preferredDeliveryMethod?: string | null;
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
  pickupCoordination?: IPickupCoordination | null;
  photoDocument?: {
    storageKey?: string | null;
    originalName?: string | null;
    mimeType?: string | null;
  } | null;
  deliveredAt?: Date | string | null;
  receivedQuantity?: number | null;
  receiptConfirmedAt?: Date | string | null;
  receiptNotes?: string | null;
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
  isMultiItem?: boolean;
  items?: INeedRequestItem[];
  requiredByDate?: Date | string;
  expiredAt?: Date | string | null;
  closedAt?: Date | string | null;
  closeReason?: string | null;
}

const ACTIVE_REQUEST_HISTORY_STATUSES = new Set<string>([
  'ACTIVE',
  'PARTIALLY_FULFILLED',
]);

function classifyRequestHistoryStatus(status: string): 'ACTIVE' | 'INACTIVE' {
  return ACTIVE_REQUEST_HISTORY_STATUSES.has(status) ? 'ACTIVE' : 'INACTIVE';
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

function normalizeStatus(
  status: string | undefined,
  hint?: {
    acceptedAt?: Date | string | null;
    deliveredAt?: Date | string | null;
    receiptConfirmedAt?: Date | string | null;
    rejectedAt?: Date | string | null;
    pickupCoordination?: IPickupCoordination | null;
  }
): ContributionStatus {
  const upper = (status || '').toUpperCase();
  if (VALID_STATUS_SET.has(upper)) {
    return upper as ContributionStatus;
  }
  if (upper === 'RECEIVED') {
    return 'RECEIPT_CONFIRMED';
  }
  if (upper === 'IN_TRANSIT' || upper === 'PICKUP_SCHEDULED') {
    return 'PICKUP_ARRANGED';
  }
  if (hint?.receiptConfirmedAt) {
    return 'RECEIPT_CONFIRMED';
  }
  if (hint?.deliveredAt) {
    return 'DELIVERED';
  }
  if (hint?.rejectedAt) {
    return 'REJECTED';
  }
  if (
    hint?.acceptedAt ||
    (hint?.pickupCoordination &&
      hint.pickupCoordination.status !== 'NOT_SCHEDULED')
  ) {
    return 'ACCEPTED';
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

function resolveDonationKind(doc: StoredContributionDoc): DonationKind {
  if ((doc.donationKind || '').toUpperCase() === 'DIRECT_OFFER') {
    return 'DIRECT_OFFER';
  }
  return 'NEED_FULFILMENT';
}

function toSafeContributionDto(
  doc: StoredContributionDoc,
  needTitleFallback?: string
): SafeContributionDto {
  const donationKind = resolveDonationKind(doc);
  const sourceType = normalizeSourceType(doc);
  const donorAttribution =
    doc.communityName?.trim() && sourceType === 'COMMUNITY'
      ? doc.communityName.trim()
      : doc.organizationName?.trim() ||
        doc.donorName?.trim() ||
        (sourceType === 'RESTAURANT' ? 'Hospitality Partner' : 'HRIDAYA Donor');

  const id = doc.id?.trim() || resolveIdString(doc._id);
  const resolvedItemName =
    doc.itemName?.trim() ||
    doc.needTitle?.trim() ||
    needTitleFallback ||
    (donationKind === 'DIRECT_OFFER' ? 'Direct Donation Item' : 'Institutional Requirement');
  const hasPhoto = Boolean(doc.photoDocument?.storageKey);

  const resolvedStatus = normalizeStatus(doc.status, doc);

  return {
    id,
    donationKind,
    institutionId: resolveIdString(doc.institutionId),
    needId: doc.needId ? resolveIdString(doc.needId) : null,
    needItemId: doc.needItemId ? resolveIdString(doc.needItemId) : null,
    needTitle:
      doc.needTitle?.trim() ||
      needTitleFallback ||
      (donationKind === 'DIRECT_OFFER' ? resolvedItemName : 'Institutional Requirement'),
    itemName: resolvedItemName,
    category: doc.category?.trim() || null,
    description: doc.description?.trim() || null,
    preferredDeliveryMethod: doc.preferredDeliveryMethod?.trim() || null,
    donorName: donorAttribution,
    communityId: doc.communityId ? resolveIdString(doc.communityId) : null,
    communityName: doc.communityName?.trim() || null,
    sourceType,
    quantity: typeof doc.quantity === 'number' ? doc.quantity : 0,
    unit: doc.unit?.trim() || 'units',
    status: resolvedStatus,
    acceptedAt: toNullableIsoString(doc.acceptedAt),
    rejectedAt: toNullableIsoString(doc.rejectedAt),
    rejectionReason: doc.rejectionReason?.trim() || null,
    pickupDetails:
      mapPickupDetails(doc.pickupDetails) ??
      (doc.pickupCoordination?.confirmedDetails
        ? {
            method: doc.pickupCoordination.confirmedDetails.method ?? null,
            scheduledDate: doc.pickupCoordination.confirmedDetails.scheduledDate ?? null,
            timeWindow: doc.pickupCoordination.confirmedDetails.scheduledTimeSlot ?? null,
            notes: doc.pickupCoordination.confirmedDetails.instructions ?? null,
          }
        : null),
    pickupCoordination: serializePickupCoordination(
      'donation',
      id,
      resolvedStatus,
      doc.pickupCoordination,
      resolveCanonicalFulfillmentMethod({
        targetType: 'donation',
        preferredDeliveryMethod: doc.preferredDeliveryMethod,
        method: doc.pickupDetails?.method,
        confirmedMethod: doc.pickupCoordination?.confirmedDetails?.method,
      })
    ),
    deliveredAt: toNullableIsoString(doc.deliveredAt),
    receivedQuantity:
      typeof doc.receivedQuantity === 'number' ? doc.receivedQuantity : null,
    receiptConfirmedAt: toNullableIsoString(doc.receiptConfirmedAt),
    receiptNotes: typeof doc.receiptNotes === 'string' && doc.receiptNotes.trim() ? doc.receiptNotes.trim() : null,
    hasPhoto,
    photoUrl: hasPhoto ? `/api/institutions/contributions/${id}/photo` : null,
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

const IN_FULFILMENT_COORD_STATUSES = new Set<string>([
  'CONFIRMED',
  'ACCEPTED',
  'PICKUP_IN_PROGRESS',
  'PICKED_UP',
  'DELIVERED',
]);

function isInFulfilmentStage(item: Pick<SafeContributionDto, 'status' | 'pickupCoordination'>): boolean {
  if (item.status === 'PICKUP_ARRANGED' || item.status === 'DELIVERED') {
    return true;
  }
  return (
    item.status === 'ACCEPTED' &&
    Boolean(
      item.pickupCoordination &&
        IN_FULFILMENT_COORD_STATUSES.has(item.pickupCoordination.status)
    )
  );
}

function matchesStatusGroup(
  item: Pick<SafeContributionDto, 'status' | 'pickupCoordination'>,
  group: ContributionFilterGroup
): boolean {
  switch (group) {
    case 'PENDING_REVIEW':
      return item.status === 'SUBMITTED';
    case 'ACCEPTED':
      return item.status === 'ACCEPTED' && !isInFulfilmentStage(item);
    case 'REJECTED':
      return item.status === 'REJECTED';
    case 'IN_FULFILMENT':
      return isInFulfilmentStage(item);
    case 'COMPLETED':
      return item.status === 'RECEIPT_CONFIRMED';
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
    } else if (item.status === 'REJECTED') {
      rejected += 1;
    } else if (item.status === 'RECEIPT_CONFIRMED') {
      completed += 1;
    } else if (isInFulfilmentStage(item)) {
      inFulfilment += 1;
    } else if (item.status === 'ACCEPTED') {
      accepted += 1;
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
    needItemId?: string | null;
    institutionObjectId: Types.ObjectId;
    quantity: number;
    hasItemSubdocs?: boolean;
    session?: ClientSession;
  }): Promise<NeedCapacityRecord | null> {
    if (params.hasItemSubdocs) {
      const needObjId = new Types.ObjectId(params.needId);
      const queryOpts = params.session ? { session: params.session } : undefined;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const currentNeed = (await NeedModel.findOne(
          {
            _id: needObjId,
            institutionId: params.institutionObjectId,
            status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
          },
          null,
          queryOpts
        )) as unknown as NeedCapacityRecord | null;

        if (!currentNeed || !Array.isArray(currentNeed.items) || currentNeed.items.length === 0) {
          return null;
        }

        const targetItem = params.needItemId
          ? currentNeed.items.find(
              (it) => it._id && it._id.toString() === params.needItemId
            )
          : currentNeed.items.length === 1
            ? currentNeed.items[0]
            : undefined;

        if (
          !targetItem ||
          !targetItem._id ||
          (targetItem.status !== 'ACTIVE' && targetItem.status !== 'PARTIALLY_FULFILLED')
        ) {
          return null;
        }

        const curFulfilled = targetItem.fulfilledQuantity ?? 0;
        const curReserved = targetItem.reservedQuantity ?? 0;
        const available = targetItem.quantityRequired - curFulfilled - curReserved;
        if (available < params.quantity) {
          return null;
        }

        const updated = await NeedModel.findOneAndUpdate(
          {
            _id: needObjId,
            institutionId: params.institutionObjectId,
            status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
            items: {
              $elemMatch: {
                _id: targetItem._id,
                fulfilledQuantity: curFulfilled,
                reservedQuantity: curReserved,
                status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
              },
            },
          },
          {
            $inc: {
              reservedQuantity: params.quantity,
              'items.$.reservedQuantity': params.quantity,
            },
          },
          {
            new: true,
            ...(params.session ? { session: params.session } : {}),
          }
        );

        if (updated) {
          return updated as unknown as NeedCapacityRecord;
        }
      }
      return null;
    }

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
    needItemId?: string | null;
    institutionObjectId: Types.ObjectId;
    quantity: number;
    session?: ClientSession;
  }): Promise<void> {
    if (params.needItemId && Types.ObjectId.isValid(params.needItemId)) {
      await NeedModel.updateOne(
        {
          _id: new Types.ObjectId(params.needId),
          institutionId: params.institutionObjectId,
          reservedQuantity: { $gte: params.quantity },
          items: {
            $elemMatch: {
              _id: new Types.ObjectId(params.needItemId),
              reservedQuantity: { $gte: params.quantity },
            },
          },
        },
        {
          $inc: {
            reservedQuantity: -params.quantity,
            'items.$.reservedQuantity': -params.quantity,
          },
        },
        { ...(params.session ? { session: params.session } : {}) }
      );
      return;
    }

    await NeedModel.updateOne(
      {
        _id: new Types.ObjectId(params.needId),
        institutionId: params.institutionObjectId,
        reservedQuantity: { $gte: params.quantity },
      },
      {
        $inc: { reservedQuantity: -params.quantity },
      },
      { ...(params.session ? { session: params.session } : {}) }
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
        acceptedAt: null,
        rejectedAt: null,
      },
      { $set: setFields },
      {
        returnDocument: 'after',
        ...(params.session ? { session: params.session } : {}),
      }
    );

    return (result as unknown as StoredContributionDoc | null) ?? null;
  },

  async cancelContributionAtomic(params: {
    contributionId: string;
    institutionObjectId: Types.ObjectId;
    expectedStatus: string;
    session?: ClientSession;
  }): Promise<StoredContributionDoc | null> {
    const col = getDonationsCollection();
    if (!col) return null;
    const result = await col.findOneAndUpdate(
      {
        _id: new Types.ObjectId(params.contributionId),
        institutionId: params.institutionObjectId,
        status: params.expectedStatus,
        receiptConfirmedAt: null,
        'pickupCoordination.status': {
          $nin: [
            'PICKUP_INITIATED',
            'PICKUP_IN_PROGRESS',
            'PICKED_UP',
            'OUT_FOR_DELIVERY',
            'DELIVERED',
            'COMPLETED',
          ],
        },
        'pickupCoordination.pickedUpAt': null,
        'pickupCoordination.deliveredAt': null,
        'pickupCoordination.completedAt': null,
      },
      { $set: { status: 'CANCELLED', cancelledAt: new Date(), updatedAt: new Date() } },
      { returnDocument: 'after', ...(params.session ? { session: params.session } : {}) }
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

  async findAllNeedsByInstitution(
    institutionObjectId: Types.ObjectId
  ): Promise<
    Array<
      NeedCapacityRecord & {
        createdAt?: Date;
        updatedAt?: Date;
        closedAt?: Date | null;
        closeReason?: string | null;
      }
    >
  > {
    const found = await NeedModel.find({ institutionId: institutionObjectId }).sort({
      updatedAt: -1,
    });
    return found as unknown as Array<
      NeedCapacityRecord & {
        createdAt?: Date;
        updatedAt?: Date;
        closedAt?: Date | null;
        closeReason?: string | null;
      }
    >;
  },

  async markContributionDelivered(params: {
    contributionId: string;
    institutionObjectId: Types.ObjectId;
    existingPickup: StoredContributionDoc['pickupDetails'];
    hasPickupCoordination?: boolean;
    input: RecordDeliveryInput;
  }): Promise<StoredContributionDoc | null> {
    const col = getDonationsCollection();
    if (!col) {
      return null;
    }

    const now = new Date();
    const updatedPickup = {
      method: params.input.method ?? params.existingPickup?.method ?? 'DELIVERY',
      scheduledDate: params.existingPickup?.scheduledDate ?? null,
      timeWindow: params.existingPickup?.timeWindow ?? null,
      notes: params.input.notes ?? params.existingPickup?.notes ?? null,
    };

    const result = await col.findOneAndUpdate(
      {
        _id: new Types.ObjectId(params.contributionId),
        institutionId: params.institutionObjectId,
        status: { $in: ['ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT'] },
      },
      {
        $set: {
          status: 'DELIVERED',
          deliveredAt: now,
          pickupDetails: updatedPickup,
          ...(params.hasPickupCoordination
            ? {
                'pickupCoordination.status': 'DELIVERED',
                'pickupCoordination.deliveredAt': now,
              }
            : {}),
          updatedAt: now,
        },
      },
      { returnDocument: 'after' }
    );

    return (result as unknown as StoredContributionDoc | null) ?? null;
  },

  async claimContributionForReceipt(params: {
    contributionId: string;
    institutionObjectId: Types.ObjectId;
    confirmerUserId: Types.ObjectId;
    receivedQuantity: number;
    receiptNotes?: string;
    existingDeliveredAt?: Date | string | null;
    hasPickupCoordination?: boolean;
    session?: ClientSession;
  }): Promise<StoredContributionDoc | null> {
    const col = getDonationsCollection();
    if (!col) {
      return null;
    }

    const now = new Date();
    const result = await col.findOneAndUpdate(
      {
        _id: new Types.ObjectId(params.contributionId),
        institutionId: params.institutionObjectId,
        status: { $in: ['ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT', 'DELIVERED'] },
      },
      {
        $set: {
          status: 'RECEIPT_CONFIRMED',
          receivedQuantity: params.receivedQuantity,
          utilisationReservedQuantity: 0,
          utilisationConsumedQuantity: 0,
          utilisationReservations: [],
          receiptNotes: params.receiptNotes ?? null,
          receiptConfirmedAt: now,
          receiptConfirmedByUserId: params.confirmerUserId,
          deliveredAt: params.existingDeliveredAt ? new Date(params.existingDeliveredAt) : now,
          ...(params.hasPickupCoordination
            ? {
                'pickupCoordination.status': 'COMPLETED',
                'pickupCoordination.completedAt': now,
              }
            : {}),
          updatedAt: now,
        },
      },
      {
        returnDocument: 'after',
        ...(params.session ? { session: params.session } : {}),
      }
    );

    return (result as unknown as StoredContributionDoc | null) ?? null;
  },

  async settleNeedOnReceipt(params: {
    needId: string;
    needItemId?: string | null;
    institutionObjectId: Types.ObjectId;
    pledgedQuantity: number;
    receivedQuantity: number;
    session?: ClientSession;
  }): Promise<NeedCapacityRecord | null> {
    const queryOptions = params.session ? { session: params.session } : undefined;
    const currentNeed = (await NeedModel.findOne(
      {
        _id: new Types.ObjectId(params.needId),
        institutionId: params.institutionObjectId,
      },
      null,
      queryOptions
    )) as unknown as NeedCapacityRecord | null;

    if (!currentNeed) {
      return null;
    }

    const items = Array.isArray(currentNeed.items) ? currentNeed.items : [];
    if (items.length > 0) {
      const targetIndex = params.needItemId
        ? items.findIndex((it) => it._id && it._id.toString() === params.needItemId)
        : items.length === 1
          ? 0
          : -1;

      if (targetIndex >= 0) {
        const nextItems = items.map((it, idx) => {
          const plain =
            typeof (it as unknown as { toObject?: () => INeedRequestItem }).toObject ===
            'function'
              ? (it as unknown as { toObject: () => INeedRequestItem }).toObject()
              : { ...it };
          if (idx !== targetIndex) return plain;
          const curItemRes = plain.reservedQuantity ?? 0;
          const release = Math.min(curItemRes, params.pledgedQuantity);
          const nextItemRes = Math.max(0, Number((curItemRes - release).toFixed(2)));
          const nextItemFul = Number(
            ((plain.fulfilledQuantity ?? 0) + params.receivedQuantity).toFixed(2)
          );
          const nextItemRem = Math.max(
            0,
            Number((plain.quantityRequired - nextItemFul).toFixed(2))
          );
          let nextItemStatus: NeedStatus = plain.status;
          if (nextItemRem === 0 && plain.status !== 'CLOSED') {
            nextItemStatus = 'FULFILLED';
          } else if (nextItemFul > 0 && plain.status === 'ACTIVE') {
            nextItemStatus = 'PARTIALLY_FULFILLED';
          }
          return {
            ...plain,
            reservedQuantity: nextItemRes,
            fulfilledQuantity: nextItemFul,
            remainingQuantity: nextItemRem,
            status: nextItemStatus,
          };
        });

        const nextReserved = Number(
          nextItems.reduce((sum, it) => sum + (it.reservedQuantity ?? 0), 0).toFixed(2)
        );
        const nextFulfilled = Number(
          nextItems.reduce((sum, it) => sum + (it.fulfilledQuantity ?? 0), 0).toFixed(2)
        );
        const totalRequired = Number(
          nextItems.reduce((sum, it) => sum + it.quantityRequired, 0).toFixed(2)
        );
        const nextRemaining = Math.max(
          0,
          Number((totalRequired - nextFulfilled).toFixed(2))
        );

        let nextStatus = currentNeed.status;
        if (nextItems.every((it) => it.status === 'FULFILLED') && currentNeed.status !== 'CLOSED') {
          nextStatus = 'FULFILLED';
        } else if (
          nextFulfilled > 0 &&
          currentNeed.status === 'ACTIVE'
        ) {
          nextStatus = 'PARTIALLY_FULFILLED';
        }

        const updated = await NeedModel.findOneAndUpdate(
          {
            _id: new Types.ObjectId(params.needId),
            institutionId: params.institutionObjectId,
          },
          {
            $set: {
              items: nextItems,
              reservedQuantity: nextReserved,
              fulfilledQuantity: nextFulfilled,
              remainingQuantity: nextRemaining,
              status: nextStatus,
            },
          },
          {
            new: true,
            ...(params.session ? { session: params.session } : {}),
          }
        );

        return (updated as unknown as NeedCapacityRecord | null) ?? null;
      }
    }

    const currentReserved =
      typeof currentNeed.reservedQuantity === 'number' ? currentNeed.reservedQuantity : 0;
    const releaseAmount = Math.min(currentReserved, params.pledgedQuantity);
    const nextReserved = Math.max(
      0,
      Number((currentReserved - releaseAmount).toFixed(2))
    );
    const nextFulfilled = Number(
      (currentNeed.fulfilledQuantity + params.receivedQuantity).toFixed(2)
    );
    const nextRemaining = Math.max(
      0,
      Number((currentNeed.quantityRequired - nextFulfilled).toFixed(2))
    );

    let nextStatus = currentNeed.status;
    if (nextRemaining === 0 && currentNeed.status !== 'CLOSED') {
      nextStatus = 'FULFILLED';
    } else if (nextFulfilled > 0 && currentNeed.status === 'ACTIVE') {
      nextStatus = 'PARTIALLY_FULFILLED';
    }

    const updated = await NeedModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(params.needId),
        institutionId: params.institutionObjectId,
      },
      {
        $set: {
          reservedQuantity: nextReserved,
          fulfilledQuantity: nextFulfilled,
          remainingQuantity: nextRemaining,
          status: nextStatus,
        },
      },
      {
        new: true,
        ...(params.session ? { session: params.session } : {}),
      }
    );

    return (updated as unknown as NeedCapacityRecord | null) ?? null;
  },
};

export async function ensureInstitutionIndexes(): Promise<void> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return;
  }

  await Promise.all([
    NeedModel.createIndexes(),
    InstitutionDocumentModel.createIndexes(),
    mongoose.connection.db
      .collection('donations')
      .createIndex({ institutionId: 1, status: 1, createdAt: -1 }),
    mongoose.connection.db
      .collection('donations')
      .createIndex({ needId: 1, status: 1 }),
  ]);
}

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
    if (filter.donationKind && item.donationKind !== filter.donationKind) {
      return false;
    }
    return matchesStatusGroup(item, statusGroup);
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

  const currentStatus = normalizeStatus(existing.status, existing);
  if (
    existing.acceptedAt ||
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

  const donationKind = resolveDonationKind(existing);
  const needIdStr = existing.needId ? resolveIdString(existing.needId) : '';
  const needItemIdStr = existing.needItemId ? resolveIdString(existing.needItemId) : null;

  if (donationKind === 'DIRECT_OFFER') {
    const updatedContribution = await contributionStore.transitionSubmittedStatus({
      contributionId,
      institutionObjectId: ctx.institutionObjectId,
      nextStatus: 'ACCEPTED',
      reviewerUserId: ctx.representativeObjectId,
    });

    if (!updatedContribution) {
      throw new AppError(
        'This contribution was already reviewed concurrently',
        409,
        'INVALID_CONTRIBUTION_TRANSITION'
      );
    }

    if (updatedContribution.donorId) {
      await createNotificationSafe({
        recipientUserId: String(updatedContribution.donorId),
        eventKey: `contrib-acc-${contributionId}-${String(updatedContribution.donorId)}`,
        eventType: 'CONTRIBUTION_ACCEPTED',
        toastType: 'SUCCESS',
        title: 'Direct offer accepted',
        message: `${ctx.institution.name} accepted your direct offer of ${updatedContribution.quantity} ${updatedContribution.unit ?? 'units'}.`,
        relatedContributionId: contributionId,
        destinationPath: `/donor?tab=giving&donationId=${encodeURIComponent(contributionId)}`,
      });
    }

    return {
      contribution: toSafeContributionDto(updatedContribution),
      linkedNeed: null,
    };
  }

  if (!needIdStr || !Types.ObjectId.isValid(needIdStr)) {
    throw new AppError(
      'Linked institutional requirement reference is invalid or missing',
      400,
      'MISSING_LINKED_NEED'
    );
  }

  await expireOverdueNeeds().catch(() => undefined);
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

  if (
    linkedNeed.status === 'CLOSED' ||
    linkedNeed.status === 'FULFILLED' ||
    linkedNeed.status === 'EXPIRED'
  ) {
    throw new AppError(
      `Cannot accept contributions for a ${linkedNeed.status.toLowerCase()} requirement`,
      409,
      'NEED_NOT_ACCEPTING_CONTRIBUTIONS'
    );
  }

  if (
    linkedNeed.requiredByDate &&
    new Date(linkedNeed.requiredByDate).getTime() <= Date.now()
  ) {
    throw new AppError(
      'Cannot accept new contributions after the request deadline has expired',
      409,
      'NEED_EXPIRED'
    );
  }

  const hasItemSubdocs =
    Array.isArray(linkedNeed.items) && linkedNeed.items.length > 0;

  return contributionStore.runInOptionalTransaction(async (session) => {
    const reservedNeed = await contributionStore.reserveNeedCapacityAtomic({
      needId: needIdStr,
      needItemId: needItemIdStr,
      institutionObjectId: ctx.institutionObjectId,
      quantity: existing.quantity,
      hasItemSubdocs,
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
          needItemId: needItemIdStr,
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

    if (updatedContribution.donorId) {
      await createNotificationSafe({
        recipientUserId: String(updatedContribution.donorId),
        eventKey: `contrib-acc-${contributionId}-${String(updatedContribution.donorId)}`,
        eventType: 'CONTRIBUTION_ACCEPTED',
        toastType: 'SUCCESS',
        title: 'Contribution accepted',
        message: `${ctx.institution.name} accepted your pledge of ${updatedContribution.quantity} ${updatedContribution.unit ?? 'units'} for ${updatedContribution.itemName || reservedNeed.title}.`,
        relatedRequestId: needIdStr,
        relatedItemId: needItemIdStr,
        relatedContributionId: contributionId,
        destinationPath: `/donor?tab=giving&donationId=${encodeURIComponent(contributionId)}`,
      });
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

  const currentStatus = normalizeStatus(existing.status, existing);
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
  const needItemIdStr = updated.needItemId ? resolveIdString(updated.needItemId) : null;
  const linkedNeed = needIdStr ? await contributionStore.findNeedById(needIdStr) : null;

  if (updated.donorId) {
    await createNotificationSafe({
      recipientUserId: String(updated.donorId),
      eventKey: `contrib-rej-${contributionId}-${String(updated.donorId)}`,
      eventType: 'CONTRIBUTION_REJECTED',
      toastType: 'WARNING',
      title: 'Contribution declined',
      message: `${ctx.institution.name} declined your contribution: ${input.rejectionReason}`,
      relatedRequestId: needIdStr || null,
      relatedItemId: needItemIdStr,
      relatedContributionId: contributionId,
      destinationPath: `/donor?tab=giving&donationId=${encodeURIComponent(contributionId)}`,
    });
  }

  return {
    contribution: toSafeContributionDto(updated, linkedNeed?.title),
    linkedNeed: linkedNeed ? toLinkedNeedSnapshot(linkedNeed) : null,
  };
}

export async function cancelInstitutionContribution(
  authenticatedUserId: string,
  contributionId: string
): Promise<InstitutionContributionDetailResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  if (!Types.ObjectId.isValid(contributionId)) {
    throw new AppError('Invalid contribution identifier', 400, 'INVALID_CONTRIBUTION_ID');
  }
  const existing = await contributionStore.findById(contributionId);
  if (!existing) throw new AppError('Incoming contribution not found', 404, 'CONTRIBUTION_NOT_FOUND');
  if (resolveIdString(existing.institutionId) !== ctx.institutionId) {
    throw new AppError('You do not have permission to manage this contribution', 403, 'CONTRIBUTION_ACCESS_DENIED');
  }
  const currentStatus = normalizeStatus(existing.status, existing);
  const cancellableStatuses = new Set(['SUBMITTED', 'ACCEPTED', 'PICKUP_ARRANGED']);
  const coordStatus = (existing.pickupCoordination?.status ?? '').toUpperCase();
  const handoverStartedStatuses = new Set([
    'PICKUP_INITIATED',
    'PICKUP_IN_PROGRESS',
    'PICKED_UP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COMPLETED',
  ]);
  const hasHandoverStarted =
    handoverStartedStatuses.has(coordStatus) ||
    Boolean(
      existing.pickupCoordination?.pickedUpAt ||
        existing.pickupCoordination?.deliveredAt ||
        existing.pickupCoordination?.completedAt
    );
  if (!cancellableStatuses.has(currentStatus) || existing.receiptConfirmedAt || hasHandoverStarted) {
    throw new AppError(
      hasHandoverStarted || existing.status === 'IN_TRANSIT' || currentStatus === 'DELIVERED'
        ? 'Contribution cannot be cancelled after physical handover has started'
        : 'This contribution can no longer be cancelled',
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }
  const needId = existing.needId ? resolveIdString(existing.needId) : '';
  const needItemId = existing.needItemId ? resolveIdString(existing.needItemId) : null;
  const claimed = await contributionStore.runInOptionalTransaction(async (session) => {
    const updated = await contributionStore.cancelContributionAtomic({
      contributionId,
      institutionObjectId: ctx.institutionObjectId,
      expectedStatus: existing.status,
      session,
    });
    if (!updated) {
      throw new AppError('This contribution changed before cancellation could be saved', 409, 'INVALID_CONTRIBUTION_TRANSITION');
    }
    if (currentStatus !== 'SUBMITTED' && needId) {
      await contributionStore.releaseNeedCapacityAtomic({
        needId,
        needItemId,
        institutionObjectId: ctx.institutionObjectId,
        quantity: existing.quantity,
        session,
      });
    }
    return updated;
  });

  const sourceType = normalizeSourceType(claimed);
  const contributorName = sourceType === 'COMMUNITY'
    ? claimed.communityName?.trim() || claimed.donorName || 'Community'
    : sourceType === 'RESTAURANT'
      ? claimed.organizationName?.trim() || claimed.donorName || 'Restaurant'
      : claimed.donorName || 'Contributor';
  const contributorPath = sourceType === 'RESTAURANT' ? '/restaurant/offers' : '/donor';
  const cancellationMessage = `${ctx.institution.name} cancelled the contribution from ${contributorName} (${claimed.itemName || claimed.needTitle || 'contribution'}).`;
  if (claimed.donorId) {
    await createNotificationSafe({
      recipientUserId: String(claimed.donorId),
      eventKey: `contribution-cancelled-${contributionId}-${String(claimed.donorId)}`,
      eventType: 'CONTRIBUTION_CANCELLED',
      toastType: 'WARNING',
      title: 'Contribution cancelled',
      message: cancellationMessage,
      relatedContributionId: contributionId,
      destinationPath: contributorPath,
    });
  }
  await notifyInstitutionRepresentatives(ctx.institutionObjectId, (uid) => ({
    eventKey: `contribution-cancelled-${contributionId}-${uid}`,
    eventType: 'CONTRIBUTION_CANCELLED',
    toastType: 'WARNING',
    title: 'Contribution cancelled',
    message: `Contribution from ${contributorName} was cancelled.`,
    relatedRequestId: needId || null,
    relatedContributionId: contributionId,
    destinationPath: `/institution/donations/${contributionId}`,
  }));
  const linkedNeed = needId ? await contributionStore.findNeedById(needId) : null;
  return { contribution: toSafeContributionDto(claimed, linkedNeed?.title), linkedNeed: linkedNeed ? toLinkedNeedSnapshot(linkedNeed) : null };
}

export async function recordContributionDelivery(
  authenticatedUserId: string,
  contributionId: string,
  input: RecordDeliveryInput = {}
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
      'You do not have permission to update delivery status for this contribution',
      403,
      'CONTRIBUTION_ACCESS_DENIED'
    );
  }

  const currentStatus = normalizeStatus(existing.status, existing);
  if (currentStatus !== 'ACCEPTED' && currentStatus !== 'PICKUP_ARRANGED') {
    throw new AppError(
      `Cannot record delivery for a contribution with status ${currentStatus}`,
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }

  const updated = await contributionStore.markContributionDelivered({
    contributionId,
    institutionObjectId: ctx.institutionObjectId,
    existingPickup: existing.pickupDetails,
    hasPickupCoordination: Boolean(
      existing.pickupCoordination && typeof existing.pickupCoordination === 'object'
    ),
    input,
  });

  if (!updated) {
    throw new AppError(
      'This contribution was updated concurrently',
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }

  const needIdStr = updated.needId ? resolveIdString(updated.needId) : '';
  const needItemIdStr = updated.needItemId ? resolveIdString(updated.needItemId) : null;
  const linkedNeed = needIdStr ? await contributionStore.findNeedById(needIdStr) : null;

  if (updated.donorId) {
    await createNotificationSafe({
      recipientUserId: String(updated.donorId),
      eventKey: `contrib-del-${contributionId}-${String(updated.donorId)}`,
      eventType: 'DONATION_DELIVERED',
      toastType: 'INFO',
      title: 'Donation delivery recorded',
      message: `${ctx.institution.name} marked ${updated.itemName || linkedNeed?.title || 'your contribution'} as delivered and ready for receipt confirmation.`,
      relatedRequestId: needIdStr || null,
      relatedItemId: needItemIdStr,
      relatedContributionId: contributionId,
      destinationPath: `/donor?tab=giving&donationId=${encodeURIComponent(contributionId)}`,
    });
  }

  return {
    contribution: toSafeContributionDto(updated, linkedNeed?.title),
    linkedNeed: linkedNeed ? toLinkedNeedSnapshot(linkedNeed) : null,
  };
}

export async function confirmContributionReceipt(
  authenticatedUserId: string,
  contributionId: string,
  input: ConfirmReceiptInput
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
      'You do not have permission to confirm receipt for this contribution',
      403,
      'CONTRIBUTION_ACCESS_DENIED'
    );
  }

  const currentStatus = normalizeStatus(existing.status, existing);
  if (currentStatus === 'RECEIPT_CONFIRMED') {
    throw new AppError(
      'Receipt has already been confirmed for this contribution',
      409,
      'DUPLICATE_CONTRIBUTION_DECISION'
    );
  }

  if (
    currentStatus !== 'ACCEPTED' &&
    currentStatus !== 'PICKUP_ARRANGED' &&
    currentStatus !== 'DELIVERED'
  ) {
    throw new AppError(
      `Cannot confirm receipt while contribution status is ${currentStatus}`,
      409,
      'INVALID_CONTRIBUTION_TRANSITION'
    );
  }

  if (input.receivedQuantity > existing.quantity) {
    throw new AppError(
      `Received quantity (${input.receivedQuantity}) cannot exceed committed contribution quantity (${existing.quantity})`,
      400,
      'INVALID_RECEIVED_QUANTITY'
    );
  }

  const donationKind = resolveDonationKind(existing);
  const needIdStr = existing.needId ? resolveIdString(existing.needId) : '';
  const needItemIdStr = existing.needItemId ? resolveIdString(existing.needItemId) : null;
  const hasPickupCoord = Boolean(
    existing.pickupCoordination && typeof existing.pickupCoordination === 'object'
  );

  if (donationKind === 'DIRECT_OFFER') {
    const claimed = await contributionStore.claimContributionForReceipt({
      contributionId,
      institutionObjectId: ctx.institutionObjectId,
      confirmerUserId: ctx.representativeObjectId,
      receivedQuantity: input.receivedQuantity,
      receiptNotes: input.receiptNotes,
      existingDeliveredAt: existing.deliveredAt,
      hasPickupCoordination: hasPickupCoord,
    });

    if (!claimed) {
      throw new AppError(
        'This contribution was already confirmed or modified concurrently',
        409,
        'INVALID_CONTRIBUTION_TRANSITION'
      );
    }

    if (claimed.donorId) {
      await createNotificationSafe({
        recipientUserId: String(claimed.donorId),
        eventKey: `contrib-rec-${contributionId}-${String(claimed.donorId)}`,
        eventType: 'RECEIPT_CONFIRMED',
        toastType: 'SUCCESS',
        title: 'Donation receipt confirmed',
        message: `${ctx.institution.name} confirmed receipt of ${input.receivedQuantity} ${claimed.unit ?? 'units'} (${claimed.itemName || claimed.needTitle || 'Direct Offer'}).`,
        relatedContributionId: contributionId,
        destinationPath: `/donor?tab=giving&donationId=${encodeURIComponent(contributionId)}`,
      });
    }
    await notifyInstitutionRepresentatives(ctx.institutionObjectId, (uid) => ({
      eventKey: `contrib-rec-${contributionId}-${uid}`,
      eventType: 'RECEIPT_CONFIRMED',
      toastType: 'SUCCESS',
      title: 'Receipt confirmed',
      message: `Receipt confirmed for ${input.receivedQuantity} ${claimed.unit ?? 'units'} from ${claimed.donorName ?? 'Donor'}.`,
      relatedContributionId: contributionId,
      destinationPath: `/institution/donations/${contributionId}`,
    }));

    return {
      contribution: toSafeContributionDto(claimed),
      linkedNeed: null,
    };
  }

  if (!needIdStr || !Types.ObjectId.isValid(needIdStr)) {
    throw new AppError(
      'Linked requirement identifier is invalid or missing',
      400,
      'MISSING_LINKED_NEED'
    );
  }

  return contributionStore.runInOptionalTransaction(async (session) => {
    const claimed = await contributionStore.claimContributionForReceipt({
      contributionId,
      institutionObjectId: ctx.institutionObjectId,
      confirmerUserId: ctx.representativeObjectId,
      receivedQuantity: input.receivedQuantity,
      receiptNotes: input.receiptNotes,
      existingDeliveredAt: existing.deliveredAt,
      hasPickupCoordination: hasPickupCoord,
      session,
    });

    if (!claimed) {
      throw new AppError(
        'This contribution was already confirmed or modified concurrently',
        409,
        'INVALID_CONTRIBUTION_TRANSITION'
      );
    }

    const updatedNeed = await contributionStore.settleNeedOnReceipt({
      needId: needIdStr,
      needItemId: needItemIdStr,
      institutionObjectId: ctx.institutionObjectId,
      pledgedQuantity: existing.quantity,
      receivedQuantity: input.receivedQuantity,
      session,
    });

    if (!updatedNeed) {
      throw new AppError(
        'Linked institutional requirement could not be updated on receipt confirmation',
        404,
        'NEED_NOT_FOUND'
      );
    }

    if (claimed.donorId) {
      await createNotificationSafe({
        recipientUserId: String(claimed.donorId),
        eventKey: `contrib-rec-${contributionId}-${String(claimed.donorId)}`,
        eventType: 'RECEIPT_CONFIRMED',
        toastType: 'SUCCESS',
        title: 'Donation receipt confirmed',
        message: `${ctx.institution.name} confirmed physical receipt of ${input.receivedQuantity} ${claimed.unit ?? updatedNeed.unit} for ${claimed.itemName || updatedNeed.title}.`,
        relatedRequestId: needIdStr,
        relatedItemId: needItemIdStr,
        relatedContributionId: contributionId,
        destinationPath: `/donor?tab=giving&donationId=${encodeURIComponent(contributionId)}`,
      });
    }
    await notifyInstitutionRepresentatives(ctx.institutionObjectId, (uid) => ({
      eventKey: `contrib-rec-${contributionId}-${uid}`,
      eventType: 'RECEIPT_CONFIRMED',
      toastType: 'SUCCESS',
      title: 'Receipt confirmed',
      message: `Verified receipt of ${input.receivedQuantity} ${claimed.unit ?? updatedNeed.unit} for ${updatedNeed.title}.`,
      relatedRequestId: needIdStr,
      relatedItemId: needItemIdStr,
      relatedContributionId: contributionId,
      destinationPath: `/institution/requests/${needIdStr}`,
    }));

    return {
      contribution: toSafeContributionDto(claimed, updatedNeed.title),
      linkedNeed: toLinkedNeedSnapshot(updatedNeed),
    };
  });
}

export async function getInstitutionHistory(
  authenticatedUserId: string
): Promise<InstitutionHistoryResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const canQueryFoodOffers =
    mongoose.connection.readyState === 1 ||
    typeof (FoodOffer.find as unknown as { mock?: unknown })?.mock === 'object';

  const [allNeeds, rawContributions, relatedFoodOffers] = await Promise.all([
    contributionStore.findAllNeedsByInstitution(ctx.institutionObjectId),
    contributionStore.findByInstitution(ctx.institutionObjectId),
    canQueryFoodOffers
      ? FoodOffer.find({
          $or: [
            { acceptedInstitutionId: ctx.institutionObjectId },
            { targetInstitutionId: ctx.institutionObjectId },
          ],
        })
          .sort({ updatedAt: -1 })
          .lean()
      : Promise.resolve([]),
  ]);

  const needTitleById = new Map<string, string>();
  const requestGroups = new Map<string, InstitutionRequestHistoryGroupDto>();

  for (const n of allNeeds) {
    const id = n.id?.trim() || resolveIdString(n._id);
    if (!id) continue;
    needTitleById.set(id, n.title);
    const itemsList =
      Array.isArray(n.items) && n.items.length > 0
        ? n.items.map((it) => ({
            id: it._id ? it._id.toString() : id,
            itemName: it.itemName,
            category: it.category,
            quantityRequired: it.quantityRequired,
            fulfilledQuantity: it.fulfilledQuantity ?? 0,
            reservedQuantity: it.reservedQuantity ?? 0,
            unit: it.unit,
            status: it.status,
          }))
        : [
            {
              id,
              itemName: n.itemName,
              category: n.category,
              quantityRequired: n.quantityRequired,
              fulfilledQuantity: n.fulfilledQuantity ?? 0,
              reservedQuantity: n.reservedQuantity ?? 0,
              unit: n.unit,
              status: n.status,
            },
          ];

    const classification = classifyRequestHistoryStatus(n.status);
    requestGroups.set(id, {
      requestId: id,
      title: n.title,
      category: n.category,
      status: n.status,
      classification,
      isActive: classification === 'ACTIVE',
      isMultiItem: Boolean(n.isMultiItem || itemsList.length > 1),
      createdAt: n.createdAt ? toIsoString(n.createdAt) : null,
      requiredByDate: n.requiredByDate ? toIsoString(n.requiredByDate) : null,
      closedAt: n.closedAt ? toIsoString(n.closedAt) : null,
      expiredAt: n.expiredAt ? toIsoString(n.expiredAt) : null,
      closeReason: n.closeReason ?? null,
      itemsSummary: itemsList,
      events: [],
    });
  }

  const completedNeeds = allNeeds
    .filter((n) => n.status === 'FULFILLED' || n.status === 'CLOSED' || n.status === 'EXPIRED')
    .map(toLinkedNeedSnapshot);

  const mappedContributions = rawContributions.map((doc) => {
    const needIdStr = doc.needId ? resolveIdString(doc.needId) : '';
    return toSafeContributionDto(doc, needTitleById.get(needIdStr));
  });

  const finalizedContributions = mappedContributions.filter(
    (c) =>
      c.status === 'RECEIPT_CONFIRMED' ||
      c.status === 'REJECTED' ||
      c.status === 'CANCELLED'
  );

  const timeline: InstitutionHistoryEventDto[] = [];
  const pushEvent = (evt: InstitutionHistoryEventDto) => {
    timeline.push(evt);
    if (evt.requestId) {
      const grp = requestGroups.get(evt.requestId);
      if (grp) {
        grp.events.push(evt);
      }
    }
  };

  if (ctx.institution.submittedAt) {
    timeline.push({
      id: `inst-sub-${ctx.institutionId}`,
      requestId: null,
      eventType: 'INSTITUTION_SUBMITTED',
      title: 'Verification Application Submitted',
      description: `${ctx.institution.name} onboarding dossier queued for review.`,
      occurredAt: toIsoString(ctx.institution.submittedAt),
      referenceId: ctx.institutionId,
      referenceType: 'INSTITUTION',
    });
  }

  if (ctx.institution.verificationTracking?.decidedAt) {
    timeline.push({
      id: `inst-ver-${ctx.institutionId}`,
      requestId: null,
      eventType: 'INSTITUTION_VERIFIED',
      title: 'Institution Verified & Approved',
      description: `${ctx.institution.name} approved for public needs and contributions.`,
      occurredAt: toIsoString(ctx.institution.verificationTracking.decidedAt),
      referenceId: ctx.institutionId,
      referenceType: 'INSTITUTION',
    });
  }

  for (const need of allNeeds) {
    const nId = need.id?.trim() || resolveIdString(need._id);
    if (need.createdAt) {
      pushEvent({
        id: `need-create-${nId}`,
        requestId: nId,
        eventType: 'NEED_CREATED',
        title: `Request Created: ${need.title}`,
        description:
          Array.isArray(need.items) && need.items.length > 1
            ? `Published ${need.items.length} requested items.`
            : `Requested ${need.quantityRequired} ${need.unit} of ${need.itemName}.`,
        occurredAt: toIsoString(need.createdAt),
        referenceId: nId,
        referenceType: 'NEED',
        toStatus: 'ACTIVE',
      });
    }
    if (need.status === 'FULFILLED' && need.updatedAt) {
      pushEvent({
        id: `need-ful-${nId}`,
        requestId: nId,
        eventType: 'NEED_FULFILLED',
        title: `Request Fulfilled: ${need.title}`,
        description: `All required quantities (${need.fulfilledQuantity} / ${need.quantityRequired}) received.`,
        occurredAt: toIsoString(need.updatedAt),
        referenceId: nId,
        referenceType: 'NEED',
        toStatus: 'FULFILLED',
      });
    } else if (need.status === 'EXPIRED') {
      pushEvent({
        id: `need-exp-${nId}`,
        requestId: nId,
        eventType: 'NEED_EXPIRED',
        title: `Request Expired: ${need.title}`,
        description: `Deadline elapsed after receiving ${need.fulfilledQuantity} of ${need.quantityRequired}.`,
        occurredAt: toIsoString(need.expiredAt ?? need.requiredByDate ?? need.updatedAt),
        referenceId: nId,
        referenceType: 'NEED',
        toStatus: 'EXPIRED',
      });
    } else if (need.status === 'CLOSED') {
      pushEvent({
        id: `need-cls-${nId}`,
        requestId: nId,
        eventType: 'NEED_CLOSED',
        title: `Request Closed: ${need.title}`,
        description: `Requirement closed after ${need.fulfilledQuantity} received.`,
        occurredAt: toIsoString(need.closedAt ?? need.updatedAt),
        referenceId: nId,
        referenceType: 'NEED',
        toStatus: 'CLOSED',
      });
    }
  }

  let directGroup: InstitutionRequestHistoryGroupDto | null = null;
  const ensureDirectGroup = (): InstitutionRequestHistoryGroupDto => {
    if (!directGroup) {
      directGroup = {
        requestId: 'DIRECT_OFFERS',
        title: 'Direct Donor & Restaurant Offers',
        category: 'DIRECT_OFFER',
        status: 'DIRECT',
        classification: 'DIRECT',
        isActive: false,
        isMultiItem: false,
        createdAt: null,
        requiredByDate: null,
        closedAt: null,
        expiredAt: null,
        closeReason: null,
        itemsSummary: [],
        events: [],
      };
    }
    return directGroup;
  };

  for (const contrib of mappedContributions) {
    const reqId = contrib.needId ?? null;
    const targetPush = (evt: InstitutionHistoryEventDto) => {
      if (reqId && requestGroups.has(reqId)) {
        pushEvent(evt);
      } else {
        timeline.push(evt);
        ensureDirectGroup().events.push(evt);
      }
    };

    if (contrib.acceptedAt) {
      targetPush({
        id: `c-acc-${contrib.id}`,
        requestId: reqId,
        itemId: contrib.needItemId,
        itemName: contrib.itemName,
        contributionId: contrib.id,
        actorName: contrib.donorName,
        eventType: 'CONTRIBUTION_ACCEPTED',
        title: `${contrib.itemName} contribution accepted`,
        description: `${contrib.quantity} ${contrib.unit} from ${contrib.donorName} reserved for ${contrib.needTitle}.`,
        occurredAt: contrib.acceptedAt,
        referenceId: contrib.id,
        referenceType: 'CONTRIBUTION',
        fromStatus: 'SUBMITTED',
        toStatus: 'ACCEPTED',
      });
    }

    for (const p of contrib.pickupCoordination?.history ?? []) {
      targetPush({
        id: `c-pick-p-${contrib.id}-v${p.proposalVersion}`,
        requestId: reqId,
        itemId: contrib.needItemId,
        itemName: contrib.itemName,
        contributionId: contrib.id,
        actorId: p.proposedByUserId,
        actorName: p.proposedByRole,
        eventType: 'PICKUP_PROPOSED',
        title: `Pickup proposed (v${p.proposalVersion})`,
        description: `${p.scheduledDate} (${p.scheduledTimeSlot}) at ${p.pickupLocation}.`,
        occurredAt: p.proposedAt,
        referenceId: contrib.id,
        referenceType: 'CONTRIBUTION',
      });
      if (p.respondedAt && (p.responseStatus === 'ACCEPTED' || p.responseStatus === 'REJECTED')) {
        targetPush({
          id: `c-pick-r-${contrib.id}-v${p.proposalVersion}`,
          requestId: reqId,
          itemId: contrib.needItemId,
          itemName: contrib.itemName,
          contributionId: contrib.id,
          actorId: p.respondedByUserId,
          actorName: p.respondedByRole,
          eventType: p.responseStatus === 'ACCEPTED' ? 'PICKUP_ACCEPTED' : 'PICKUP_REJECTED',
          title:
            p.responseStatus === 'ACCEPTED'
              ? `Pickup confirmed (v${p.proposalVersion})`
              : `Pickup proposal declined (v${p.proposalVersion})`,
          description:
            p.responseStatus === 'ACCEPTED'
              ? `Mutually agreed schedule: ${p.scheduledDate} (${p.scheduledTimeSlot}).`
              : `Declined reason: ${p.rejectionReason ?? 'Changes requested'}.`,
          occurredAt: p.respondedAt,
          referenceId: contrib.id,
          referenceType: 'CONTRIBUTION',
        });
      }
    }

    if (contrib.deliveredAt) {
      targetPush({
        id: `c-del-${contrib.id}`,
        requestId: reqId,
        itemId: contrib.needItemId,
        itemName: contrib.itemName,
        contributionId: contrib.id,
        actorName: contrib.donorName,
        eventType: 'CONTRIBUTION_DELIVERED',
        title: `Delivery completed for ${contrib.itemName}`,
        description: `${contrib.quantity} ${contrib.unit} from ${contrib.donorName} marked delivered.`,
        occurredAt: contrib.deliveredAt,
        referenceId: contrib.id,
        referenceType: 'CONTRIBUTION',
        toStatus: 'DELIVERED',
      });
    }
    if (contrib.receiptConfirmedAt) {
      targetPush({
        id: `c-rec-${contrib.id}`,
        requestId: reqId,
        itemId: contrib.needItemId,
        itemName: contrib.itemName,
        contributionId: contrib.id,
        actorName: contrib.donorName,
        eventType: 'RECEIPT_CONFIRMED',
        title: `Receipt confirmed: ${contrib.itemName}`,
        description: `Verified ${contrib.receivedQuantity ?? contrib.quantity} ${contrib.unit} received from ${contrib.donorName}.`,
        occurredAt: contrib.receiptConfirmedAt,
        referenceId: contrib.id,
        referenceType: 'CONTRIBUTION',
        toStatus: 'RECEIPT_CONFIRMED',
      });
    }
    if (contrib.rejectedAt) {
      targetPush({
        id: `c-rej-${contrib.id}`,
        requestId: reqId,
        itemId: contrib.needItemId,
        itemName: contrib.itemName,
        contributionId: contrib.id,
        actorName: contrib.donorName,
        eventType: 'CONTRIBUTION_REJECTED',
        title: `Declined ${contrib.itemName} from ${contrib.donorName}`,
        description: contrib.rejectionReason
          ? `Reason: ${contrib.rejectionReason}`
          : `Declined pledge for ${contrib.needTitle}.`,
        occurredAt: contrib.rejectedAt,
        referenceId: contrib.id,
        referenceType: 'CONTRIBUTION',
        toStatus: 'REJECTED',
      });
    }
  }

  for (const offer of relatedFoodOffers) {
    const offerId = String(offer._id);
    const reqId = offer.targetNeedId ? String(offer.targetNeedId) : null;
    const itemId = offer.targetNeedItemId ? String(offer.targetNeedItemId) : null;
    const targetPush = (evt: InstitutionHistoryEventDto) => {
      if (reqId && requestGroups.has(reqId)) {
        pushEvent(evt);
      } else {
        timeline.push(evt);
        ensureDirectGroup().events.push(evt);
      }
    };

    if (offer.acceptedAt) {
      targetPush({
        id: `fo-acc-${offerId}`,
        requestId: reqId,
        itemId,
        itemName: offer.itemName,
        offerId,
        actorName: offer.restaurantName,
        eventType: 'FOOD_OFFER_ACCEPTED',
        title: `Restaurant offer accepted: ${offer.itemName}`,
        description: `${offer.acceptedQuantity || offer.quantity} ${offer.unit} from ${offer.restaurantName}.`,
        occurredAt: toIsoString(offer.acceptedAt),
        referenceId: offerId,
        referenceType: 'FOOD_OFFER',
        toStatus: 'ACCEPTED',
      });
    }
    if (offer.receiptConfirmedAt) {
      targetPush({
        id: `fo-rec-${offerId}`,
        requestId: reqId,
        itemId,
        itemName: offer.itemName,
        offerId,
        actorName: offer.restaurantName,
        eventType: 'FOOD_OFFER_RECEIPT_CONFIRMED',
        title: `Food offer receipt confirmed: ${offer.itemName}`,
        description: `Confirmed ${offer.receivedQuantity ?? offer.acceptedQuantity ?? offer.quantity} ${offer.unit} from ${offer.restaurantName}.`,
        occurredAt: toIsoString(offer.receiptConfirmedAt),
        referenceId: offerId,
        referenceType: 'FOOD_OFFER',
        toStatus: 'RECEIPT_CONFIRMED',
      });
    }
    if (offer.cancelledAt) {
      targetPush({
        id: `fo-can-${offerId}`,
        requestId: reqId,
        itemId,
        itemName: offer.itemName,
        offerId,
        actorName: offer.restaurantName,
        eventType: 'FOOD_OFFER_CANCELLED',
        title: `Restaurant offer cancelled: ${offer.itemName}`,
        description: offer.cancellationReason || `Offer cancelled by ${offer.restaurantName}.`,
        occurredAt: toIsoString(offer.cancelledAt),
        referenceId: offerId,
        referenceType: 'FOOD_OFFER',
        toStatus: 'CANCELLED',
      });
    }
  }

  timeline.sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );

  const sortedGroups = Array.from(requestGroups.values()).map((grp) => ({
    ...grp,
    events: [...grp.events].sort(
      (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
    ),
  }));

  const activeRequestHistories = sortedGroups.filter(
    (grp) => grp.classification === 'ACTIVE'
  );
  const inactiveRequestHistories = sortedGroups.filter(
    (grp) => grp.classification === 'INACTIVE'
  );

  let directOfferHistory: InstitutionRequestHistoryGroupDto | null = null;
  if (directGroup) {
    directOfferHistory = {
      ...(directGroup as InstitutionRequestHistoryGroupDto),
      events: [...(directGroup as InstitutionRequestHistoryGroupDto).events].sort(
        (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
      ),
    };
  }

  const requestHistories: InstitutionRequestHistoryGroupDto[] = [
    ...activeRequestHistories,
    ...inactiveRequestHistories,
    ...(directOfferHistory ? [directOfferHistory] : []),
  ];

  return {
    completedNeeds,
    finalizedContributions,
    timeline,
    activeRequestHistories,
    inactiveRequestHistories,
    directOfferHistory,
    requestHistories,
  };
}

export async function getInstitutionRequestHistory(
  authenticatedUserId: string,
  needId: string
): Promise<InstitutionRequestHistoryGroupDto> {
  if (!Types.ObjectId.isValid(needId)) {
    throw new AppError('Invalid request identifier', 400, 'INVALID_NEED_ID');
  }
  const full = await getInstitutionHistory(authenticatedUserId);
  const matched = full.requestHistories.find((g) => g.requestId === needId);
  if (!matched) {
    throw new AppError('Request history not found', 404, 'NEED_NOT_FOUND');
  }
  return matched;
}

export async function getInstitutionContributionPhoto(
  authenticatedUserId: string,
  contributionId: string
): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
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
      'You do not have permission to access this contribution photo',
      403,
      'CONTRIBUTION_ACCESS_DENIED'
    );
  }

  const photo = rawDoc.photoDocument;
  if (!photo?.storageKey) {
    throw new AppError('Contribution photo not found', 404, 'CONTRIBUTION_PHOTO_NOT_FOUND');
  }

  const buffer = await readDonationPhotoBuffer(photo.storageKey);
  return {
    buffer,
    mimeType: photo.mimeType || 'image/jpeg',
    originalName: photo.originalName || 'donation-photo.jpg',
  };
}
