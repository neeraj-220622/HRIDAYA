import mongoose, { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { requireApprovedInstitutionContext } from './i-institution.service';
import {
  NeedCategory,
  NeedModel,
  NeedStatus,
  NeedUnit,
  NeedUrgency,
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
  requiredByDate: Date | string;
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

function toSafeNeedDto(need: StoredNeedEntity): SafeNeedDto {
  return {
    id: resolveNeedId(need),
    institutionId: need.institutionId.toString(),
    title: need.title,
    category: need.category,
    itemName: need.itemName,
    description: need.description,
    additionalDetails: need.additionalDetails ?? '',
    quantityRequired: need.quantityRequired,
    fulfilledQuantity: need.fulfilledQuantity,
    remainingQuantity: need.remainingQuantity,
    unit: need.unit,
    urgency: need.urgency,
    status: need.status,
    requiredByDate: toIsoString(need.requiredByDate),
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
  const rawDocs = await donationsCol
    .find({ needId: needObjectId, institutionId: institutionObjectId })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  const contributions: NeedContributionItemDto[] = rawDocs.map((doc) => ({
    id: doc._id ? String(doc._id) : '',
    donorName:
      typeof doc.donorName === 'string' && doc.donorName.trim()
        ? doc.donorName
        : 'HRIDAYA Donor',
    quantity: typeof doc.quantity === 'number' ? doc.quantity : 0,
    unit: typeof doc.unit === 'string' ? doc.unit : 'units',
    status: typeof doc.status === 'string' ? doc.status : 'PLEDGED',
    createdAt: toIsoString(doc.createdAt as Date | string | undefined),
  }));

  return {
    contributions,
    contributionSummaryAvailable: true,
  };
}

function computeNeedCounts(needs: ReadonlyArray<StoredNeedEntity>): NeedListCountsDto {
  let active = 0;
  let fulfilled = 0;
  let closed = 0;

  for (const item of needs) {
    if (ACTIVE_NEED_STATUSES.has(item.status)) {
      active += 1;
    } else if (item.status === 'FULFILLED') {
      fulfilled += 1;
    } else if (item.status === 'CLOSED') {
      closed += 1;
    }
  }

  return {
    all: needs.length,
    active,
    fulfilled,
    closed,
  };
}

function matchesFilter(
  need: StoredNeedEntity,
  filter: ListNeedsFilterInput
): boolean {
  if (filter.category && need.category !== filter.category) {
    return false;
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

  const created = (await NeedModel.create({
    institutionId: ctx.institutionObjectId,
    createdByUserId: ctx.representativeObjectId,
    title: input.title,
    category: input.category,
    itemName: input.itemName,
    description: input.description,
    additionalDetails: input.additionalDetails ?? '',
    quantityRequired: input.quantityRequired,
    fulfilledQuantity: 0,
    remainingQuantity: input.quantityRequired,
    unit: input.unit,
    urgency: input.urgency,
    status: 'ACTIVE',
    requiredByDate: input.requiredByDate,
  })) as unknown as StoredNeedEntity;

  return toSafeNeedDto(created);
}

export async function listInstitutionNeeds(
  authenticatedUserId: string,
  filter: ListNeedsFilterInput = {}
): Promise<InstitutionNeedListResponseDto> {
  const ctx = await requireApprovedInstitutionContext(authenticatedUserId);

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

  if (need.status === 'FULFILLED' || need.status === 'CLOSED') {
    throw new AppError(
      `Cannot edit a requirement while its status is ${need.status}`,
      409,
      'INVALID_NEED_STATUS_TRANSITION'
    );
  }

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
    input.quantityRequired !== undefined ? input.quantityRequired : need.quantityRequired;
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

  if (input.title !== undefined) {
    need.title = input.title;
  }
  if (input.category !== undefined) {
    need.category = input.category;
  }
  if (input.itemName !== undefined) {
    need.itemName = input.itemName;
  }
  if (input.description !== undefined) {
    need.description = input.description;
  }
  if (input.additionalDetails !== undefined) {
    need.additionalDetails = input.additionalDetails;
  }
  if (input.unit !== undefined) {
    need.unit = input.unit;
  }
  if (input.urgency !== undefined) {
    need.urgency = input.urgency;
  }
  if (input.requiredByDate !== undefined) {
    need.requiredByDate = input.requiredByDate;
  }

  need.quantityRequired = nextQuantityRequired;
  need.remainingQuantity = nextRemainingQuantity;
  need.status = nextStatus;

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

  if (typeof need.save === 'function') {
    await need.save();
  }

  return toSafeNeedDto(need);
}
