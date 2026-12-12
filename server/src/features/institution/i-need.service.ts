import mongoose, { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Restaurant } from '../../models/restaurant.model';
import { expireOverdueNeeds } from '../../services/needExpiry.service';
import { createNotificationSafe } from '../notifications/notification.service';
import { requireApprovedInstitutionContext } from './i-institution.service';
import {
  type INeedRequestItem,
  NeedCategory,
  NeedModel,
  NeedStatus,
  NeedUnit,
  NeedUrgency,
  type RequestAudience,
  areAllNeedItemsFood,
} from './i-need.model';
import type {
  CloseNeedInput,
  CreateNeedInput,
  InstitutionNeedDetailResponseDto,
  InstitutionNeedListResponseDto,
  ListNeedsFilterInput,
  NeedContributionItemDto,
  NeedListCountsDto,
  SafeNeedDto,
  SafeNeedRequestItemDto,
  UpdateNeedInput,
} from './i-need.types';

interface StoredNeedEntity {
  _id?: { toString(): string };
  id?: string;
  institutionId: Types.ObjectId | string;
  createdByUserId?: Types.ObjectId | string;
  title: string;
  category: NeedCategory;
  itemName: string;
  description: string;
  additionalDetails?: string;
  quantityRequired: number;
  fulfilledQuantity: number;
  reservedQuantity?: number;
  remainingQuantity: number;
  unit: NeedUnit;
  urgency: NeedUrgency;
  status: NeedStatus;
  isMultiItem?: boolean;
  items?: INeedRequestItem[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: Types.ObjectId | string | null;
  targetRestaurantName?: string | null;
  requiredByDate: Date | string;
  deadlineTimezone?: string;
  expiredAt?: Date | string | null;
  closedAt?: Date | string | null;
  closedByUserId?: Types.ObjectId | string | null;
  closeReason?: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  save?: () => Promise<unknown>;
}

const ACTIVE_NEED_STATUSES: ReadonlySet<NeedStatus> = new Set([
  'ACTIVE',
  'PARTIALLY_FULFILLED',
]);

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

function resolveNeedId(record: { _id?: { toString(): string }; id?: string }): string {
  if (typeof record.id === 'string' && record.id.trim()) {
    return record.id;
  }
  return record._id ? record._id.toString() : '';
}

function mapNeedItems(need: StoredNeedEntity): SafeNeedRequestItemDto[] {
  const rawItems = Array.isArray(need.items) && need.items.length > 0 ? need.items : null;
  if (!rawItems) {
    const reserved = typeof need.reservedQuantity === 'number' ? need.reservedQuantity : 0;
    const available = Math.max(
      0,
      Number((need.quantityRequired - need.fulfilledQuantity - reserved).toFixed(2))
    );
    return [
      {
        id: resolveNeedId(need),
        itemName: need.itemName,
        category: need.category,
        description: need.description,
        quantityRequired: need.quantityRequired,
        reservedQuantity: reserved,
        fulfilledQuantity: need.fulfilledQuantity,
        remainingQuantity: need.remainingQuantity,
        availableQuantity: available,
        unit: need.unit,
        status: need.status,
        createdAt: toIsoString(need.createdAt),
        updatedAt: toIsoString(need.updatedAt),
      },
    ];
  }

  return rawItems.map((item) => {
    const reserved = typeof item.reservedQuantity === 'number' ? item.reservedQuantity : 0;
    const fulfilled = typeof item.fulfilledQuantity === 'number' ? item.fulfilledQuantity : 0;
    const remaining = Math.max(
      0,
      Number((item.quantityRequired - fulfilled).toFixed(2))
    );
    const available = Math.max(
      0,
      Number((item.quantityRequired - fulfilled - reserved).toFixed(2))
    );
    return {
      id: item._id ? item._id.toString() : resolveNeedId(need),
      itemName: item.itemName,
      category: item.category,
      description: item.description ?? '',
      quantityRequired: item.quantityRequired,
      reservedQuantity: reserved,
      fulfilledQuantity: fulfilled,
      remainingQuantity: remaining,
      availableQuantity: available,
      unit: item.unit,
      status: item.status,
      createdAt: toIsoString(item.createdAt ?? need.createdAt),
      updatedAt: toIsoString(item.updatedAt ?? need.updatedAt),
    };
  });
}

export function toSafeNeedDto(need: StoredNeedEntity): SafeNeedDto {
  const items = mapNeedItems(need);
  const reserved =
    typeof need.reservedQuantity === 'number'
      ? need.reservedQuantity
      : items.reduce((sum, it) => sum + it.reservedQuantity, 0);
  const available = Math.max(
    0,
    Number((need.quantityRequired - need.fulfilledQuantity - reserved).toFixed(2))
  );

  return {
    id: resolveNeedId(need),
    institutionId: need.institutionId.toString(),
    title: need.title,
    category: need.category,
    itemName: need.itemName,
    description: need.description,
    additionalDetails: need.additionalDetails ?? '',
    quantityRequired: need.quantityRequired,
    reservedQuantity: Number(reserved.toFixed(2)),
    fulfilledQuantity: need.fulfilledQuantity,
    remainingQuantity: need.remainingQuantity,
    availableQuantity: available,
    unit: need.unit,
    urgency: need.urgency,
    status: need.status,
    isMultiItem: Boolean(need.isMultiItem || items.length > 1),
    items,
    requestAudience: need.requestAudience ?? null,
    targetRestaurantId: need.targetRestaurantId ? String(need.targetRestaurantId) : null,
    targetRestaurantName: need.targetRestaurantName ?? null,
    requiredByDate: toIsoString(need.requiredByDate),
    deadlineTimezone: need.deadlineTimezone ?? 'Asia/Kolkata',
    expiredAt: toNullableIsoString(need.expiredAt),
    closedAt: toNullableIsoString(need.closedAt),
    closeReason: need.closeReason ?? null,
    createdAt: toIsoString(need.createdAt),
    updatedAt: toIsoString(need.updatedAt),
  };
}

async function resolveSortedNeeds(queryOrPromise: unknown): Promise<StoredNeedEntity[]> {
  if (
    queryOrPromise &&
    typeof (queryOrPromise as { sort?: unknown }).sort === 'function'
  ) {
    return (
      queryOrPromise as { sort: (order: Record<string, 1 | -1>) => Promise<StoredNeedEntity[]> }
    ).sort({ createdAt: -1 });
  }
  return (await (queryOrPromise as Promise<StoredNeedEntity[]>)) ?? [];
}

async function loadOwnedNeedOrThrow(
  needId: string,
  ownerInstitutionId: string
): Promise<StoredNeedEntity> {
  if (!Types.ObjectId.isValid(needId)) {
    throw new AppError('Invalid requirement identifier', 400, 'INVALID_NEED_ID');
  }

  const need = (await NeedModel.findById(needId)) as StoredNeedEntity | null;
  if (!need) {
    throw new AppError('Institutional requirement not found', 404, 'NEED_NOT_FOUND');
  }

  if (need.institutionId.toString() !== ownerInstitutionId) {
    throw new AppError(
      'You do not have permission to access or modify this institutional requirement',
      403,
      'NEED_ACCESS_DENIED'
    );
  }

  return need;
}

async function queryNeedContributions(
  needObjectId: Types.ObjectId,
  institutionObjectId: Types.ObjectId
): Promise<{
  contributions: NeedContributionItemDto[];
  contributionSummaryAvailable: boolean;
}> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return {
      contributions: [],
      contributionSummaryAvailable: false,
    };
  }

  const donationsCol = mongoose.connection.db.collection('donations');
  const offersCol = mongoose.connection.db.collection('foodoffers');
  const [rawDocs, rawOfferDocs] = await Promise.all([
    donationsCol
      .find({ needId: needObjectId, institutionId: institutionObjectId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
    offersCol
      .find({
        targetNeedId: needObjectId,
        offerStatus: { $nin: ['DRAFT', 'CANCELLED'] },
        $or: [
          { acceptedInstitutionId: institutionObjectId },
          { targetInstitutionId: institutionObjectId },
          { acceptedInstitutionId: null, targetInstitutionId: null },
        ],
      })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
  ]);

  const donationItems: NeedContributionItemDto[] = rawDocs.map((doc) => ({
    id: doc._id ? String(doc._id) : '',
    needItemId: doc.needItemId ? String(doc.needItemId) : null,
    itemName: typeof doc.itemName === 'string' ? doc.itemName : null,
    donorName:
      typeof doc.donorName === 'string' && doc.donorName.trim()
        ? doc.donorName
        : 'HRIDAYA Donor',
    quantity: typeof doc.quantity === 'number' ? doc.quantity : 0,
    unit: typeof doc.unit === 'string' ? doc.unit : 'units',
    status: typeof doc.status === 'string' ? doc.status : 'PLEDGED',
    createdAt: toIsoString(doc.createdAt as Date | string | undefined),
  }));

  const offerItems: NeedContributionItemDto[] = rawOfferDocs.map((doc) => ({
    id: doc._id ? String(doc._id) : '',
    needItemId: doc.targetNeedItemId ? String(doc.targetNeedItemId) : null,
    itemName: typeof doc.itemName === 'string' ? doc.itemName : null,
    donorName:
      typeof doc.restaurantName === 'string' && doc.restaurantName.trim()
        ? `${doc.restaurantName} (Restaurant)`
        : 'Partner Restaurant',
    quantity:
      typeof doc.acceptedQuantity === 'number' && doc.acceptedQuantity > 0
        ? doc.acceptedQuantity
        : typeof doc.quantity === 'number'
          ? doc.quantity
          : 0,
    unit: typeof doc.unit === 'string' ? doc.unit : 'units',
    status: typeof doc.offerStatus === 'string' ? doc.offerStatus : 'PUBLISHED',
    createdAt: toIsoString(doc.createdAt as Date | string | undefined),
  }));

  const contributions = [...donationItems, ...offerItems]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);

  return {
    contributions,
    contributionSummaryAvailable: true,
  };
}

function computeNeedCounts(needs: ReadonlyArray<StoredNeedEntity>): NeedListCountsDto {
  let active = 0;
  let fulfilled = 0;
  let expired = 0;
  let closed = 0;

  for (const item of needs) {
    if (ACTIVE_NEED_STATUSES.has(item.status)) {
      active += 1;
    } else if (item.status === 'FULFILLED') {
      fulfilled += 1;
    } else if (item.status === 'EXPIRED') {
      expired += 1;
    } else if (item.status === 'CLOSED') {
      closed += 1;
    }
  }

  return {
    all: needs.length,
    active,
    fulfilled,
    ...(expired > 0 ? { expired } : {}),
    closed,
  };
}

function matchesFilter(
  need: StoredNeedEntity,
  filter: ListNeedsFilterInput
): boolean {
  if (filter.category) {
    const items = Array.isArray(need.items) ? need.items : [];
    const matchesTop = need.category === filter.category;
    const matchesItem = items.some((it) => it.category === filter.category);
    if (!matchesTop && !matchesItem) {
      return false;
    }
  }
  if (filter.urgency && need.urgency !== filter.urgency) {
    return false;
  }

  const statusFilter = filter.status ?? 'ALL';
  if (statusFilter === 'ALL') {
    return true;
  }
  if (statusFilter === 'OPEN_GROUP') {
    return ACTIVE_NEED_STATUSES.has(need.status);
  }
  return need.status === statusFilter;
}

export async function createInstitutionNeed(
  authenticatedUserId: string,
  input: CreateNeedInput
): Promise<SafeNeedDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);

  const rawItems =
    Array.isArray(input.items) && input.items.length > 0
      ? input.items
      : [
          {
            itemName: input.itemName!,
            category: input.category!,
            description: input.description,
            quantityRequired: input.quantityRequired!,
            unit: input.unit!,
          },
        ];

  const normalizedItems = rawItems.map((item) => ({
    _id: new Types.ObjectId(),
    itemName: item.itemName,
    category: item.category,
    description: item.description ?? '',
    quantityRequired: item.quantityRequired,
    reservedQuantity: 0,
    fulfilledQuantity: 0,
    remainingQuantity: item.quantityRequired,
    unit: item.unit,
    status: 'ACTIVE' as const,
  }));

  const isMultiItem = normalizedItems.length > 1;
  const primaryCategory = input.category ?? normalizedItems[0].category;
  const primaryUnit = input.unit ?? normalizedItems[0].unit;
  const summaryItemName = isMultiItem
    ? `${normalizedItems[0].itemName} (+${normalizedItems.length - 1} more)`
    : normalizedItems[0].itemName;
  const totalRequired = Number(
    normalizedItems
      .reduce((sum, item) => sum + item.quantityRequired, 0)
      .toFixed(2)
  );

  const allFood = areAllNeedItemsFood(normalizedItems);
  let resolvedAudience: RequestAudience | null = null;
  let resolvedTargetRestaurantId: Types.ObjectId | null = null;
  let resolvedTargetRestaurantName: string | null = null;
  let targetRestaurantUserId: Types.ObjectId | null = null;

  if (!allFood && (input.requestAudience || input.targetRestaurantId)) {
    throw new AppError(
      'Restaurant targeting is only permitted when all requested items are food-related.',
      400,
      'NON_FOOD_TARGETING_NOT_ALLOWED'
    );
  }

  if (allFood && input.requestAudience === 'SPECIFIC_RESTAURANT') {
    if (!input.targetRestaurantId || !Types.ObjectId.isValid(input.targetRestaurantId)) {
      throw new AppError(
        'Please select a valid approved restaurant.',
        400,
        'INVALID_TARGET_RESTAURANT'
      );
    }
    const targetRest = await Restaurant.findOne({
      _id: new Types.ObjectId(input.targetRestaurantId),
      applicationStatus: 'APPROVED',
      isActive: true,
    })
      .select('restaurantName userId')
      .lean();
    if (!targetRest) {
      throw new AppError(
        'Selected restaurant is not approved or eligible to receive targeted requests.',
        400,
        'INVALID_TARGET_RESTAURANT'
      );
    }
    resolvedAudience = 'SPECIFIC_RESTAURANT';
    resolvedTargetRestaurantId = targetRest._id;
    resolvedTargetRestaurantName = targetRest.restaurantName;
    targetRestaurantUserId = targetRest.userId;
  } else if (allFood && input.requestAudience === 'ANY_ELIGIBLE_RESTAURANT') {
    resolvedAudience = 'ANY_ELIGIBLE_RESTAURANT';
  }

  const created = (await NeedModel.create({
    institutionId: ctx.institutionObjectId,
    createdByUserId: ctx.representativeObjectId,
    title: input.title,
    category: primaryCategory,
    itemName: summaryItemName,
    description: input.description,
    additionalDetails: input.additionalDetails ?? '',
    quantityRequired: totalRequired,
    fulfilledQuantity: 0,
    reservedQuantity: 0,
    remainingQuantity: totalRequired,
    unit: primaryUnit,
    urgency: input.urgency,
    status: 'ACTIVE',
    isMultiItem,
    items: normalizedItems,
    requestAudience: resolvedAudience,
    targetRestaurantId: resolvedTargetRestaurantId,
    targetRestaurantName: resolvedTargetRestaurantName,
    requiredByDate: input.requiredByDate,
    deadlineTimezone: 'Asia/Kolkata',
    expiredAt: null,
  })) as unknown as StoredNeedEntity;

  if (resolvedAudience === 'SPECIFIC_RESTAURANT' && targetRestaurantUserId) {
    const needIdStr = resolveNeedId(created);
    await createNotificationSafe({
      recipientUserId: targetRestaurantUserId,
      eventKey: `targeted-need-${needIdStr}-${String(targetRestaurantUserId)}`,
      eventType: 'FOOD_OFFER_SUBMITTED',
      toastType: 'INFO',
      title: 'Direct food request from institution',
      message: `${ctx.institution.name} sent you a direct food request: "${input.title}" (${totalRequired} ${primaryUnit}).`,
      relatedRequestId: needIdStr,
      destinationPath: '/restaurant/explore',
    });
  }

  return toSafeNeedDto(created);
}

export async function listInstitutionNeeds(
  authenticatedUserId: string,
  filter: ListNeedsFilterInput = {}
): Promise<InstitutionNeedListResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const allNeeds = await resolveSortedNeeds(
    NeedModel.find({ institutionId: ctx.institutionObjectId })
  );

  const counts = computeNeedCounts(allNeeds);
  const filtered = allNeeds.filter((need) => matchesFilter(need, filter));

  return {
    needs: filtered.map(toSafeNeedDto),
    counts,
  };
}

export async function getInstitutionNeedById(
  authenticatedUserId: string,
  needId: string
): Promise<InstitutionNeedDetailResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }
  const need = await loadOwnedNeedOrThrow(needId, ctx.institutionId);

  const contributionData = await queryNeedContributions(
    new Types.ObjectId(needId),
    ctx.institutionObjectId
  );

  return {
    need: toSafeNeedDto(need),
    contributions: contributionData.contributions,
    contributionSummaryAvailable: contributionData.contributionSummaryAvailable,
  };
}

export async function updateInstitutionNeed(
  authenticatedUserId: string,
  needId: string,
  input: UpdateNeedInput
): Promise<SafeNeedDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  const need = await loadOwnedNeedOrThrow(needId, ctx.institutionId);

  if (
    need.status === 'FULFILLED' ||
    need.status === 'CLOSED' ||
    need.status === 'EXPIRED'
  ) {
    throw new AppError(
      `Cannot edit a requirement while its status is ${need.status}`,
      409,
      'INVALID_NEED_STATUS_TRANSITION'
    );
  }

  if (Array.isArray(input.items) && input.items.length > 0) {
    const existingById = new Map<string, INeedRequestItem>();
    for (const item of need.items ?? []) {
      if (item._id) {
        existingById.set(item._id.toString(), item);
      }
    }

    const nextItems: INeedRequestItem[] = input.items.map((incoming) => {
      const existingItem = incoming.itemId
        ? existingById.get(incoming.itemId)
        : undefined;

      if (existingItem) {
        const fulfilled = existingItem.fulfilledQuantity ?? 0;
        const reserved = existingItem.reservedQuantity ?? 0;

        if (
          fulfilled > 0 &&
          (incoming.category !== existingItem.category ||
            incoming.itemName !== existingItem.itemName ||
            incoming.unit !== existingItem.unit)
        ) {
          throw new AppError(
            `Category, item name, and unit for "${existingItem.itemName}" cannot be changed after donor contributions have started`,
            409,
            'NEED_PARTIALLY_FULFILLED_LOCKED'
          );
        }

        if (incoming.quantityRequired < fulfilled) {
          throw new AppError(
            `Required quantity for "${incoming.itemName}" (${incoming.quantityRequired}) cannot be less than already fulfilled quantity (${fulfilled})`,
            400,
            'QUANTITY_BELOW_FULFILLED'
          );
        }
        if (incoming.quantityRequired < fulfilled + reserved) {
          throw new AppError(
            `Required quantity for "${incoming.itemName}" (${incoming.quantityRequired}) cannot be less than fulfilled plus accepted quantity (${fulfilled + reserved})`,
            400,
            'QUANTITY_BELOW_RESERVED'
          );
        }

        const remaining = Math.max(
          0,
          Number((incoming.quantityRequired - fulfilled).toFixed(2))
        );
        const itemStatus: NeedStatus =
          remaining === 0
            ? 'FULFILLED'
            : fulfilled > 0
              ? 'PARTIALLY_FULFILLED'
              : 'ACTIVE';

        return {
          _id: existingItem._id,
          itemName: incoming.itemName,
          category: incoming.category,
          description: incoming.description ?? '',
          quantityRequired: incoming.quantityRequired,
          reservedQuantity: reserved,
          fulfilledQuantity: fulfilled,
          remainingQuantity: remaining,
          unit: incoming.unit,
          status: itemStatus,
        };
      }

      return {
        _id: new Types.ObjectId(),
        itemName: incoming.itemName,
        category: incoming.category,
        description: incoming.description ?? '',
        quantityRequired: incoming.quantityRequired,
        reservedQuantity: 0,
        fulfilledQuantity: 0,
        remainingQuantity: incoming.quantityRequired,
        unit: incoming.unit,
        status: 'ACTIVE',
      };
    });

    // Guard against removing an existing item that already has fulfilled/reserved qty
    const retainedIds = new Set(
      input.items.map((i) => i.itemId).filter((v): v is string => Boolean(v))
    );
    for (const oldItem of need.items ?? []) {
      const oldId = oldItem._id?.toString();
      if (
        oldId &&
        !retainedIds.has(oldId) &&
        ((oldItem.fulfilledQuantity ?? 0) > 0 || (oldItem.reservedQuantity ?? 0) > 0)
      ) {
        throw new AppError(
          `Cannot remove "${oldItem.itemName}" because it has active or fulfilled contributions`,
          409,
          'NEED_PARTIALLY_FULFILLED_LOCKED'
        );
      }
    }

    need.items = nextItems;
    need.isMultiItem = nextItems.length > 1;
    need.category = input.category ?? nextItems[0].category;
    need.unit = input.unit ?? nextItems[0].unit;
    need.itemName = need.isMultiItem
      ? `${nextItems[0].itemName} (+${nextItems.length - 1} more)`
      : nextItems[0].itemName;
    need.quantityRequired = Number(
      nextItems.reduce((sum, it) => sum + it.quantityRequired, 0).toFixed(2)
    );
    need.fulfilledQuantity = Number(
      nextItems.reduce((sum, it) => sum + (it.fulfilledQuantity ?? 0), 0).toFixed(2)
    );
    need.reservedQuantity = Number(
      nextItems.reduce((sum, it) => sum + (it.reservedQuantity ?? 0), 0).toFixed(2)
    );
    need.remainingQuantity = Math.max(
      0,
      Number((need.quantityRequired - need.fulfilledQuantity).toFixed(2))
    );
    need.status = nextItems.every((it) => it.status === 'FULFILLED')
      ? 'FULFILLED'
      : nextItems.some((it) => (it.fulfilledQuantity ?? 0) > 0 || it.status === 'FULFILLED')
        ? 'PARTIALLY_FULFILLED'
        : 'ACTIVE';
  } else {
    if (
      need.fulfilledQuantity > 0 &&
      ((input.category !== undefined && input.category !== need.category) ||
        (input.itemName !== undefined && input.itemName !== need.itemName) ||
        (input.unit !== undefined && input.unit !== need.unit))
    ) {
      throw new AppError(
        'Category, item name, and unit cannot be changed after donor contributions have started',
        409,
        'NEED_PARTIALLY_FULFILLED_LOCKED'
      );
    }

    const nextQuantityRequired =
      input.quantityRequired !== undefined
        ? input.quantityRequired
        : need.quantityRequired;
    const currentReserved =
      typeof need.reservedQuantity === 'number' ? need.reservedQuantity : 0;

    if (nextQuantityRequired < need.fulfilledQuantity) {
      throw new AppError(
        `Required quantity (${nextQuantityRequired}) cannot be less than already fulfilled quantity (${need.fulfilledQuantity})`,
        400,
        'QUANTITY_BELOW_FULFILLED'
      );
    }

    if (nextQuantityRequired < need.fulfilledQuantity + currentReserved) {
      throw new AppError(
        `Required quantity (${nextQuantityRequired}) cannot be less than fulfilled plus accepted quantity (${need.fulfilledQuantity + currentReserved})`,
        400,
        'QUANTITY_BELOW_RESERVED'
      );
    }

    const nextRemainingQuantity = Math.max(
      0,
      Number((nextQuantityRequired - need.fulfilledQuantity).toFixed(2))
    );

    let nextStatus: NeedStatus = need.status;
    if (nextRemainingQuantity === 0) {
      nextStatus = 'FULFILLED';
    } else if (need.fulfilledQuantity > 0) {
      nextStatus = 'PARTIALLY_FULFILLED';
    } else {
      nextStatus = 'ACTIVE';
    }

    if (input.category !== undefined) {
      need.category = input.category;
    }
    if (input.itemName !== undefined) {
      need.itemName = input.itemName;
    }
    if (input.unit !== undefined) {
      need.unit = input.unit;
    }

    need.quantityRequired = nextQuantityRequired;
    need.remainingQuantity = nextRemainingQuantity;
    need.status = nextStatus;

    if (Array.isArray(need.items) && need.items.length === 1) {
      need.items[0].itemName = need.itemName;
      need.items[0].category = need.category;
      need.items[0].unit = need.unit;
      need.items[0].quantityRequired = nextQuantityRequired;
      need.items[0].remainingQuantity = nextRemainingQuantity;
      need.items[0].status = nextStatus;
    }
  }

  if (input.title !== undefined) {
    need.title = input.title;
  }
  if (input.description !== undefined) {
    need.description = input.description;
  }
  if (input.additionalDetails !== undefined) {
    need.additionalDetails = input.additionalDetails;
  }
  if (input.urgency !== undefined) {
    need.urgency = input.urgency;
  }
  if (input.requiredByDate !== undefined) {
    need.requiredByDate = input.requiredByDate;
  }

  if (typeof need.save === 'function') {
    await need.save();
  }

  return toSafeNeedDto(need);
}

export async function closeInstitutionNeed(
  authenticatedUserId: string,
  needId: string,
  input: CloseNeedInput = {}
): Promise<SafeNeedDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);
  const need = await loadOwnedNeedOrThrow(needId, ctx.institutionId);

  if (need.status === 'CLOSED') {
    throw new AppError(
      'This requirement is already closed',
      409,
      'INVALID_NEED_STATUS_TRANSITION'
    );
  }

  if (need.status === 'FULFILLED') {
    throw new AppError(
      'A fulfilled requirement cannot be closed',
      409,
      'INVALID_NEED_STATUS_TRANSITION'
    );
  }

  need.status = 'CLOSED';
  need.closedAt = new Date();
  need.closedByUserId = ctx.representativeObjectId;
  need.closeReason = input.reason?.trim() || null;

  if (Array.isArray(need.items)) {
    for (const item of need.items) {
      if (item.status !== 'FULFILLED') {
        item.status = 'CLOSED';
      }
    }
  }

  if (typeof need.save === 'function') {
    await need.save();
  }

  return toSafeNeedDto(need);
}
