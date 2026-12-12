import crypto from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Institution, IInstitution } from '../../models/institution.model';
import { IRestaurant, Restaurant } from '../../models/restaurant.model';
import { INeed, NeedModel } from '../institution/i-need.model';
import {
  ExplainableNeedMatchResult,
  NeedMatchCandidate,
  evaluateFoodOfferEligibility,
  scoreEligibleOfferForNeed,
} from './r-food-eligibility.service';
import {
  FoodOffer,
  FoodOfferDocument,
  IFoodOfferPickupDetails,
} from './r-food-offer.model';
import {
  UploadedFoodOfferPhotoMeta,
  readFoodOfferPhotoBuffer,
  removeFoodOfferPhotoFile,
} from './r-food-offer-upload';
import {
  CreateFoodOfferInput,
  UpdateFoodOfferInput,
} from './r-food-offer.validator';
import {
  calculateHaversineDistanceKm,
  extractCoordinatesFromTextOrUrl,
  formatDistanceLabel,
  normalizeCoordinates,
} from '../../services/location.service';
import { expireOverdueNeeds } from '../../services/needExpiry.service';
import {
  type SafePickupCoordinationDto,
  resolveCanonicalFulfillmentMethod,
  serializePickupCoordination,
} from '../../services/pickupCoordination.service';
import type { IPickupCoordination } from '../../models/pickupCoordination.subschema';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../notifications/notification.service';

const FOOD_ELIGIBLE_NEED_CATEGORIES = new Set<string>([
  'FOOD',
  'GROCERIES',
  'CELEBRATE_WITH_PURPOSE',
]);

export interface SerializedFoodOffer {
  id: string;
  restaurantId: string;
  restaurantName: string;
  itemName: string;
  foodCategory: string;
  quantity: number;
  allocatedQuantity: number;
  remainingQuantity: number;
  unit: string;
  description: string;
  preparedAt: string | null;
  availableUntil: string;
  storageType: string;
  storageTemperatureCelsius: number | null;
  sealedPackaging: boolean;
  markedUnsafe: boolean;
  pickupAddress: string;
  pickupWindowLabel?: string;
  preferredDeliveryMethod: string;
  targetNeedId: string | null;
  targetNeedItemId: string | null;
  targetInstitutionId: string | null;
  targetInstitutionName: string | null;
  hasPhoto: boolean;
  photoUrl: string | null;
  eligibilityStatus: string;
  ineligibilityReasons: string[];
  eligibilityRuleChecks: Array<{
    ruleCode: string;
    label: string;
    passed: boolean;
    reason?: string;
  }>;
  offerStatus: string;
  acceptedInstitutionId: string | null;
  acceptedInstitutionName: string | null;
  acceptedQuantity: number;
  acceptedAt: string | null;
  pickupDetails: {
    method: string;
    scheduledDate: string;
    scheduledTimeSlot: string;
    notes?: string;
    updatedByRole: string;
    updatedAt: string;
  } | null;
  pickupCoordination: SafePickupCoordinationDto;
  rejectedByInstitutions: Array<{
    institutionId: string;
    institutionName: string;
    reason: string;
    rejectedAt: string;
  }>;
  receivedQuantity: number | null;
  receiptNotes?: string;
  receiptConfirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export function serializeFoodOffer(doc: FoodOfferDocument | Record<string, unknown>): SerializedFoodOffer {
  const raw = doc as FoodOfferDocument;
  const id = String(raw._id);
  const pickup = raw.pickupDetails as IFoodOfferPickupDetails | null | undefined;
  return {
    id,
    restaurantId: String(raw.restaurantId),
    restaurantName: raw.restaurantName,
    itemName: raw.itemName,
    foodCategory: raw.foodCategory,
    quantity: raw.quantity,
    allocatedQuantity: raw.allocatedQuantity ?? 0,
    remainingQuantity: raw.remainingQuantity,
    unit: raw.unit,
    description: raw.description,
    preparedAt: raw.preparedAt ? new Date(raw.preparedAt).toISOString() : null,
    availableUntil: new Date(raw.availableUntil).toISOString(),
    storageType: raw.storageType,
    storageTemperatureCelsius:
      typeof raw.storageTemperatureCelsius === 'number'
        ? raw.storageTemperatureCelsius
        : null,
    sealedPackaging: Boolean(raw.sealedPackaging),
    markedUnsafe: Boolean(raw.markedUnsafe),
    pickupAddress: raw.pickupAddress,
    ...(raw.pickupWindowLabel ? { pickupWindowLabel: raw.pickupWindowLabel } : {}),
    preferredDeliveryMethod: raw.preferredDeliveryMethod ?? 'INSTITUTION_PICKUP',
    targetNeedId: raw.targetNeedId ? String(raw.targetNeedId) : null,
    targetNeedItemId: raw.targetNeedItemId ? String(raw.targetNeedItemId) : null,
    targetInstitutionId: raw.targetInstitutionId ? String(raw.targetInstitutionId) : null,
    targetInstitutionName: raw.targetInstitutionName ?? null,
    hasPhoto: Boolean(raw.imageDocument?.storedFileName),
    photoUrl: raw.imageDocument?.storedFileName
      ? `/api/food-offers/${id}/photo`
      : null,
    eligibilityStatus: raw.eligibilityStatus,
    ineligibilityReasons: raw.ineligibilityReasons ?? [],
    eligibilityRuleChecks: (raw.eligibilityRuleChecks ?? []).map((chk) => ({
      ruleCode: chk.ruleCode,
      label: chk.label,
      passed: chk.passed,
      ...(chk.reason ? { reason: chk.reason } : {}),
    })),
    offerStatus: raw.offerStatus,
    acceptedInstitutionId: raw.acceptedInstitutionId
      ? String(raw.acceptedInstitutionId)
      : null,
    acceptedInstitutionName: raw.acceptedInstitutionName ?? null,
    acceptedQuantity: raw.acceptedQuantity ?? 0,
    acceptedAt: raw.acceptedAt ? new Date(raw.acceptedAt).toISOString() : null,
    pickupDetails: pickup
      ? {
          method: pickup.method,
          scheduledDate: pickup.scheduledDate,
          scheduledTimeSlot: pickup.scheduledTimeSlot,
          ...(pickup.notes ? { notes: pickup.notes } : {}),
          updatedByRole: pickup.updatedByRole,
          updatedAt: new Date(pickup.updatedAt).toISOString(),
        }
      : null,
    pickupCoordination: serializePickupCoordination(
      'food-offer',
      id,
      raw.offerStatus,
      raw.pickupCoordination,
      resolveCanonicalFulfillmentMethod({
        targetType: 'food-offer',
        preferredDeliveryMethod: raw.preferredDeliveryMethod,
        method: raw.pickupDetails?.method,
        confirmedMethod: raw.pickupCoordination?.confirmedDetails?.method,
      })
    ),
    rejectedByInstitutions: (raw.rejectedByInstitutions ?? []).map((rej) => ({
      institutionId: String(rej.institutionId),
      institutionName: rej.institutionName,
      reason: rej.reason,
      rejectedAt: new Date(rej.rejectedAt).toISOString(),
    })),
    receivedQuantity:
      typeof raw.receivedQuantity === 'number' ? raw.receivedQuantity : null,
    ...(raw.receiptNotes ? { receiptNotes: raw.receiptNotes } : {}),
    receiptConfirmedAt: raw.receiptConfirmedAt
      ? new Date(raw.receiptConfirmedAt).toISOString()
      : null,
    cancelledAt: raw.cancelledAt ? new Date(raw.cancelledAt).toISOString() : null,
    ...(raw.cancellationReason ? { cancellationReason: raw.cancellationReason } : {}),
    createdAt: new Date(raw.createdAt).toISOString(),
    updatedAt: new Date(raw.updatedAt).toISOString(),
  };
}

function assertObjectId(id: string, label: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label} ID.`, 400);
  }
  return new Types.ObjectId(id);
}

async function ensureApprovedRestaurantForUser(
  userId: string
): Promise<IRestaurant & { _id: Types.ObjectId }> {
  const restaurant = await Restaurant.findOne({ userId });
  if (!restaurant) {
    throw new AppError(
      'Restaurant onboarding application must be submitted first.',
      403,
      'RESTAURANT_ONBOARDING_REQUIRED'
    );
  }
  if (restaurant.applicationStatus !== 'APPROVED') {
    throw new AppError(
      'Only verified and approved restaurants can manage food offers.',
      403,
      'RESTAURANT_NOT_APPROVED'
    );
  }
  return restaurant as IRestaurant & { _id: Types.ObjectId };
}

async function ensureApprovedActiveInstitutionForUser(
  userId: string
): Promise<IInstitution & { _id: Types.ObjectId }> {
  const institution = await Institution.findOne({
    representatives: new Types.ObjectId(userId),
    isActive: true,
  });
  if (!institution) {
    throw new AppError(
      'An active linked institution record is required.',
      403,
      'INSTITUTION_NOT_LINKED'
    );
  }
  if (institution.verificationStatus !== 'APPROVED') {
    throw new AppError(
      'Only verified and approved institutions can access food offers.',
      403,
      'INSTITUTION_NOT_APPROVED'
    );
  }
  return institution as IInstitution & { _id: Types.ObjectId };
}

function formatRestaurantPickupAddress(restaurant: IRestaurant): string {
  return [
    restaurant.doorNumber,
    restaurant.street,
    restaurant.city,
    restaurant.district,
    `${restaurant.state} ${restaurant.pinCode}`,
  ]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

function buildAutoOfferIdempotencyKey(
  userId: string,
  input: CreateFoodOfferInput
): string {
  const bucketSeconds = Math.floor(Date.now() / 10000);
  const fingerprint = JSON.stringify({
    userId,
    itemName: input.itemName.trim().toLowerCase(),
    foodCategory: input.foodCategory,
    quantity: input.quantity,
    unit: input.unit,
    availableUntil: input.availableUntil.toISOString(),
    targetNeedId: input.targetNeedId ?? null,
    targetInstitutionId: input.targetInstitutionId ?? null,
    bucketSeconds,
  });
  const hash = crypto.createHash('sha256').update(fingerprint).digest('hex').slice(0, 24);
  return `auto-offer:${hash}`;
}

async function resolveOptionalTargetNeedAndInstitution(params: {
  targetNeedId?: string;
  targetNeedItemId?: string;
  targetInstitutionId?: string;
  restaurantId?: Types.ObjectId;
}): Promise<{
  needId: Types.ObjectId | null;
  needItemId: Types.ObjectId | null;
  institutionId: Types.ObjectId | null;
  institutionName: string | null;
}> {
  if (params.targetNeedId) {
    const needObjId = assertObjectId(params.targetNeedId, 'need');
    const need = await NeedModel.findById(needObjId);
    if (!need) {
      throw new AppError('Target institutional need not found.', 404);
    }
    if (
      need.status === 'EXPIRED' ||
      (need.requiredByDate && new Date(need.requiredByDate).getTime() <= Date.now())
    ) {
      throw new AppError(
        'Target institutional need has expired and is no longer accepting offers.',
        409
      );
    }
    if (!['ACTIVE', 'PARTIALLY_FULFILLED'].includes(need.status)) {
      throw new AppError(
        'Target institutional need is no longer open for fulfilment.',
        409
      );
    }
    if (
      need.requestAudience === 'SPECIFIC_RESTAURANT' &&
      (!params.restaurantId ||
        !need.targetRestaurantId ||
        String(need.targetRestaurantId) !== String(params.restaurantId))
    ) {
      throw new AppError(
        'This food request is targeted to a specific restaurant.',
        403,
        'TARGETED_REQUEST_FORBIDDEN'
      );
    }
    const inst = await Institution.findById(need.institutionId);
    if (!inst || !inst.isActive || inst.verificationStatus !== 'APPROVED') {
      throw new AppError(
        'Target institution must be verified and approved.',
        403
      );
    }
    if (
      params.targetInstitutionId &&
      String(inst._id) !== params.targetInstitutionId
    ) {
      throw new AppError(
        'Target need does not belong to the selected institution.',
        400
      );
    }

    const items = Array.isArray(need.items) ? need.items : [];
    let resolvedNeedItemId: Types.ObjectId | null = null;
    if (items.length > 0) {
      if (params.targetNeedItemId) {
        const matched = items.find(
          (item) => item._id && String(item._id) === params.targetNeedItemId
        );
        if (!matched) {
          throw new AppError(
            'Target item was not found inside this institution request.',
            404
          );
        }
        if (!FOOD_ELIGIBLE_NEED_CATEGORIES.has(matched.category)) {
          throw new AppError(
            'Restaurants can only fulfil food, groceries, or celebration meal items.',
            400,
            'RESTAURANT_NON_FOOD_ITEM_FORBIDDEN'
          );
        }
        if (!['ACTIVE', 'PARTIALLY_FULFILLED'].includes(matched.status)) {
          throw new AppError(
            `Target item (${matched.itemName}) is no longer open for fulfilment.`,
            409
          );
        }
        resolvedNeedItemId = matched._id ?? null;
      } else {
        const foodItems = items.filter(
          (item) =>
            FOOD_ELIGIBLE_NEED_CATEGORIES.has(item.category) &&
            ['ACTIVE', 'PARTIALLY_FULFILLED'].includes(item.status)
        );
        if (foodItems.length === 0) {
          throw new AppError(
            'This request has no active food or grocery items eligible for restaurant offers.',
            400,
            'RESTAURANT_NON_FOOD_ITEM_FORBIDDEN'
          );
        }
        if (foodItems.length === 1 && foodItems[0]._id) {
          resolvedNeedItemId = foodItems[0]._id;
        }
      }
    } else if (!FOOD_ELIGIBLE_NEED_CATEGORIES.has(need.category)) {
      throw new AppError(
        'Restaurants can only fulfil food, groceries, or celebration meal requests.',
        400,
        'RESTAURANT_NON_FOOD_ITEM_FORBIDDEN'
      );
    }

    return {
      needId: need._id,
      needItemId: resolvedNeedItemId,
      institutionId: inst._id,
      institutionName: inst.name,
    };
  }

  if (params.targetInstitutionId) {
    const instObjId = assertObjectId(params.targetInstitutionId, 'institution');
    const inst = await Institution.findById(instObjId);
    if (!inst) {
      throw new AppError('Target institution not found.', 404);
    }
    if (!inst.isActive || inst.verificationStatus !== 'APPROVED') {
      throw new AppError(
        'Target institution must be verified and approved.',
        403
      );
    }
    return {
      needId: null,
      needItemId: null,
      institutionId: inst._id,
      institutionName: inst.name,
    };
  }

  return {
    needId: null,
    needItemId: null,
    institutionId: null,
    institutionName: null,
  };
}

async function notifyTargetedInstitutionOfFoodOffer(
  offer: {
    _id: Types.ObjectId;
    itemName: string;
    quantity: number;
    unit: string;
    targetNeedId?: Types.ObjectId | null;
    targetNeedItemId?: Types.ObjectId | null;
    targetInstitutionId?: Types.ObjectId | null;
  },
  restaurantName: string
): Promise<void> {
  if (!offer.targetInstitutionId) {
    return;
  }
  await notifyInstitutionRepresentatives(offer.targetInstitutionId, (uid) => ({
    eventKey: `offer-submitted-${offer._id.toString()}-${uid}`,
    eventType: 'FOOD_OFFER_SUBMITTED',
    toastType: 'INFO',
    title: 'New restaurant food offer received',
    message: `${restaurantName} offered ${offer.quantity} ${offer.unit} of ${offer.itemName}.`,
    relatedRequestId: offer.targetNeedId ?? null,
    relatedItemId: offer.targetNeedItemId ?? null,
    relatedOfferId: offer._id,
    relatedInstitutionId: offer.targetInstitutionId,
    destinationPath: '/institution/offers',
  }));
}

export async function createFoodOffer(params: {
  userId: string;
  input: CreateFoodOfferInput;
  idempotencyKeyHeader?: string;
  uploadedPhoto?: UploadedFoodOfferPhotoMeta;
}): Promise<{ offer: SerializedFoodOffer; deduplicated: boolean }> {
  const restaurant = await ensureApprovedRestaurantForUser(params.userId);
  const { input } = params;

  const effectiveKey =
    params.idempotencyKeyHeader?.trim() ||
    input.idempotencyKey?.trim() ||
    buildAutoOfferIdempotencyKey(params.userId, input);

  const existingReplay = await FoodOffer.findOne({
    restaurantUserId: new Types.ObjectId(params.userId),
    idempotencyKey: effectiveKey,
  });
  if (existingReplay) {
    if (params.uploadedPhoto) {
      await removeFoodOfferPhotoFile(params.uploadedPhoto.storageKey);
    }
    return { offer: serializeFoodOffer(existingReplay), deduplicated: true };
  }

  const target = await resolveOptionalTargetNeedAndInstitution({
    targetNeedId: input.targetNeedId,
    targetNeedItemId: input.targetNeedItemId,
    targetInstitutionId: input.targetInstitutionId,
    restaurantId: restaurant._id,
  });

  const resolvedPickupAddress =
    input.pickupAddress?.trim() || formatRestaurantPickupAddress(restaurant);

  const eligibility = evaluateFoodOfferEligibility({
    foodCategory: input.foodCategory,
    quantity: input.quantity,
    preparedAt: input.preparedAt ?? null,
    availableUntil: input.availableUntil,
    storageType: input.storageType,
    storageTemperatureCelsius:
      typeof input.storageTemperatureCelsius === 'number'
        ? input.storageTemperatureCelsius
        : null,
    sealedPackaging: input.sealedPackaging ?? (input.saveAsDraft ? undefined : true),
    markedUnsafe: input.markedUnsafe,
    pickupAddress: resolvedPickupAddress,
    draftPendingMode: input.saveAsDraft,
  });

  if (!input.saveAsDraft && eligibility.eligibilityStatus !== 'ELIGIBLE') {
    if (params.uploadedPhoto) {
      await removeFoodOfferPhotoFile(params.uploadedPhoto.storageKey);
    }
    throw new AppError(
      eligibility.ineligibilityReasons.join(' '),
      400,
      'FOOD_OFFER_INELIGIBLE'
    );
  }

  const offerStatus =
    input.saveAsDraft || eligibility.eligibilityStatus !== 'ELIGIBLE'
      ? 'DRAFT'
      : 'PUBLISHED';

  try {
    const created = await FoodOffer.create({
      restaurantId: restaurant._id,
      restaurantUserId: new Types.ObjectId(params.userId),
      restaurantName: restaurant.restaurantName,
      itemName: input.itemName.trim(),
      foodCategory: input.foodCategory,
      quantity: input.quantity,
      allocatedQuantity: 0,
      remainingQuantity: input.quantity,
      unit: input.unit,
      description: input.description.trim(),
      preparedAt: input.preparedAt ?? null,
      availableUntil: input.availableUntil,
      storageType: input.storageType,
      storageTemperatureCelsius:
        typeof input.storageTemperatureCelsius === 'number'
          ? input.storageTemperatureCelsius
          : null,
      sealedPackaging: input.sealedPackaging ?? true,
      markedUnsafe: Boolean(input.markedUnsafe),
      pickupAddress: resolvedPickupAddress,
      pickupWindowLabel: input.pickupWindowLabel?.trim() || undefined,
      preferredDeliveryMethod: input.preferredDeliveryMethod,
      targetNeedId: target.needId,
      targetNeedItemId: target.needItemId,
      targetInstitutionId: target.institutionId,
      targetInstitutionName: target.institutionName,
      imageDocument: params.uploadedPhoto
        ? {
            fileName: params.uploadedPhoto.originalName,
            storedFileName: params.uploadedPhoto.storageKey,
            mimeType: params.uploadedPhoto.mimeType,
            sizeBytes: params.uploadedPhoto.sizeBytes,
          }
        : null,
      eligibilityStatus: eligibility.eligibilityStatus,
      ineligibilityReasons: eligibility.ineligibilityReasons,
      eligibilityRuleChecks: eligibility.ruleChecks,
      offerStatus,
      idempotencyKey: effectiveKey,
    });

    if (offerStatus === 'PUBLISHED') {
      await notifyTargetedInstitutionOfFoodOffer(created, restaurant.restaurantName);
    }

    return { offer: serializeFoodOffer(created), deduplicated: false };
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: number }).code === 11000
    ) {
      if (params.uploadedPhoto) {
        await removeFoodOfferPhotoFile(params.uploadedPhoto.storageKey);
      }
      const winner = await FoodOffer.findOne({
        restaurantUserId: new Types.ObjectId(params.userId),
        idempotencyKey: effectiveKey,
      });
      if (winner) {
        return { offer: serializeFoodOffer(winner), deduplicated: true };
      }
    }
    throw err;
  }
}

export async function listRestaurantOwnFoodOffers(
  userId: string
): Promise<SerializedFoodOffer[]> {
  const restaurant = await ensureApprovedRestaurantForUser(userId);
  const offers = await FoodOffer.find({ restaurantId: restaurant._id }).sort({
    createdAt: -1,
  });
  return offers.map((o) => serializeFoodOffer(o));
}

export async function getFoodOfferDetailForActor(params: {
  userId: string;
  role: string;
  offerId: string;
}): Promise<SerializedFoodOffer> {
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }

  if (params.role === 'RESTAURANT_REPRESENTATIVE') {
    const restaurant = await ensureApprovedRestaurantForUser(params.userId);
    if (String(offer.restaurantId) !== String(restaurant._id)) {
      throw new AppError(
        'You do not have permission to view another restaurant offer.',
        403
      );
    }
    return serializeFoodOffer(offer);
  }

  if (params.role === 'INSTITUTION_REPRESENTATIVE') {
    const institution = await ensureApprovedActiveInstitutionForUser(params.userId);
    const isAcceptedByInst =
      offer.acceptedInstitutionId &&
      String(offer.acceptedInstitutionId) === String(institution._id);
    const isDiscoverableEligible =
      offer.eligibilityStatus === 'ELIGIBLE' &&
      offer.offerStatus === 'PUBLISHED' &&
      offer.remainingQuantity > 0 &&
      offer.availableUntil.getTime() > Date.now() &&
      (!offer.targetInstitutionId ||
        String(offer.targetInstitutionId) === String(institution._id));

    if (!isAcceptedByInst && !isDiscoverableEligible) {
      throw new AppError(
        'This food offer is not eligible or accessible for your institution.',
        403
      );
    }
    return serializeFoodOffer(offer);
  }

  throw new AppError('Role cannot access food offer details.', 403);
}

export async function updateRestaurantFoodOffer(params: {
  userId: string;
  offerId: string;
  input: UpdateFoodOfferInput;
}): Promise<SerializedFoodOffer> {
  const restaurant = await ensureApprovedRestaurantForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (String(offer.restaurantId) !== String(restaurant._id)) {
    throw new AppError('Cannot modify another restaurant food offer.', 403);
  }
  if (!['DRAFT', 'PUBLISHED', 'REJECTED'].includes(offer.offerStatus)) {
    throw new AppError(
      `Cannot update food offer in ${offer.offerStatus} status.`,
      409
    );
  }

  const { input } = params;
  if (input.itemName !== undefined) offer.itemName = input.itemName;
  if (input.foodCategory !== undefined) offer.foodCategory = input.foodCategory;
  if (input.quantity !== undefined) {
    offer.quantity = input.quantity;
    offer.remainingQuantity = input.quantity;
  }
  if (input.unit !== undefined) offer.unit = input.unit;
  if (input.description !== undefined) offer.description = input.description;
  if (input.preparedAt !== undefined) offer.preparedAt = input.preparedAt;
  if (input.availableUntil !== undefined) offer.availableUntil = input.availableUntil;
  if (input.storageType !== undefined) offer.storageType = input.storageType;
  if (input.storageTemperatureCelsius !== undefined) {
    offer.storageTemperatureCelsius = input.storageTemperatureCelsius;
  }
  if (input.sealedPackaging !== undefined) offer.sealedPackaging = input.sealedPackaging;
  if (input.markedUnsafe !== undefined) offer.markedUnsafe = input.markedUnsafe;
  if (input.pickupAddress !== undefined) offer.pickupAddress = input.pickupAddress;
  if (input.pickupWindowLabel !== undefined) offer.pickupWindowLabel = input.pickupWindowLabel;
  if (input.preferredDeliveryMethod !== undefined) {
    offer.preferredDeliveryMethod = input.preferredDeliveryMethod;
  }

  if (
    input.targetNeedId !== undefined ||
    input.targetNeedItemId !== undefined ||
    input.targetInstitutionId !== undefined
  ) {
    if (input.targetNeedId === null && input.targetInstitutionId === null) {
      offer.targetNeedId = null;
      offer.targetNeedItemId = null;
      offer.targetInstitutionId = null;
      offer.targetInstitutionName = null;
    } else {
      const target = await resolveOptionalTargetNeedAndInstitution({
        targetNeedId: input.targetNeedId ?? undefined,
        targetNeedItemId: input.targetNeedItemId ?? undefined,
        targetInstitutionId: input.targetInstitutionId ?? undefined,
        restaurantId: restaurant._id,
      });
      offer.targetNeedId = target.needId;
      offer.targetNeedItemId = target.needItemId;
      offer.targetInstitutionId = target.institutionId;
      offer.targetInstitutionName = target.institutionName;
    }
  }

  const eligibility = evaluateFoodOfferEligibility({
    foodCategory: offer.foodCategory,
    quantity: offer.quantity,
    preparedAt: offer.preparedAt ?? null,
    availableUntil: offer.availableUntil,
    storageType: offer.storageType,
    storageTemperatureCelsius: offer.storageTemperatureCelsius ?? null,
    sealedPackaging: offer.sealedPackaging,
    markedUnsafe: offer.markedUnsafe,
    pickupAddress: offer.pickupAddress,
    draftPendingMode: offer.offerStatus === 'DRAFT' && !input.publish,
  });

  offer.eligibilityStatus = eligibility.eligibilityStatus;
  offer.ineligibilityReasons = eligibility.ineligibilityReasons;
  offer.eligibilityRuleChecks = eligibility.ruleChecks;

  if (input.publish) {
    if (eligibility.eligibilityStatus !== 'ELIGIBLE') {
      throw new AppError(
        eligibility.ineligibilityReasons.join(' '),
        400,
        'FOOD_OFFER_INELIGIBLE'
      );
    }
    offer.offerStatus = 'PUBLISHED';
  } else if (offer.offerStatus === 'PUBLISHED' && eligibility.eligibilityStatus !== 'ELIGIBLE') {
    offer.offerStatus = 'DRAFT';
  }

  await offer.save();
  return serializeFoodOffer(offer);
}

export async function publishRestaurantDraftOffer(
  userId: string,
  offerId: string
): Promise<SerializedFoodOffer> {
  const restaurant = await ensureApprovedRestaurantForUser(userId);
  const offerObjId = assertObjectId(offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (String(offer.restaurantId) !== String(restaurant._id)) {
    throw new AppError('Cannot publish another restaurant food offer.', 403);
  }
  if (offer.offerStatus !== 'DRAFT') {
    throw new AppError(
      `Only DRAFT offers can be published (current status: ${offer.offerStatus}).`,
      409
    );
  }

  const eligibility = evaluateFoodOfferEligibility({
    foodCategory: offer.foodCategory,
    quantity: offer.quantity,
    preparedAt: offer.preparedAt ?? null,
    availableUntil: offer.availableUntil,
    storageType: offer.storageType,
    storageTemperatureCelsius: offer.storageTemperatureCelsius ?? null,
    sealedPackaging: offer.sealedPackaging,
    markedUnsafe: offer.markedUnsafe,
    pickupAddress: offer.pickupAddress,
    draftPendingMode: false,
  });

  offer.eligibilityStatus = eligibility.eligibilityStatus;
  offer.ineligibilityReasons = eligibility.ineligibilityReasons;
  offer.eligibilityRuleChecks = eligibility.ruleChecks;

  if (eligibility.eligibilityStatus !== 'ELIGIBLE') {
    await offer.save();
    throw new AppError(
      eligibility.ineligibilityReasons.join(' '),
      400,
      'FOOD_OFFER_INELIGIBLE'
    );
  }

  offer.offerStatus = 'PUBLISHED';
  await offer.save();
  await notifyTargetedInstitutionOfFoodOffer(offer, restaurant.restaurantName);
  return serializeFoodOffer(offer);
}

export async function cancelRestaurantFoodOffer(params: {
  userId: string;
  offerId: string;
  reason?: string;
}): Promise<SerializedFoodOffer> {
  const restaurant = await ensureApprovedRestaurantForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (String(offer.restaurantId) !== String(restaurant._id)) {
    throw new AppError('Cannot cancel another restaurant food offer.', 403);
  }

  const allowedCancellable = [
    'DRAFT',
    'PUBLISHED',
    'REJECTED',
    'ACCEPTED',
    'PICKUP_SCHEDULED',
  ];
  if (!allowedCancellable.includes(offer.offerStatus)) {
    throw new AppError(
      `Cannot cancel offer after it has reached ${offer.offerStatus} status.`,
      409
    );
  }

  const trimmedReason = params.reason?.trim() ?? '';
  if (
    ['ACCEPTED', 'PICKUP_SCHEDULED'].includes(offer.offerStatus) &&
    trimmedReason.length < 3
  ) {
    throw new AppError(
      'Please provide a cancellation reason (at least 3 characters) when cancelling an accepted offer.',
      400
    );
  }

  const previousInstitutionId = offer.acceptedInstitutionId;
  const cancellationFields: Record<string, unknown> = {
    offerStatus: 'CANCELLED',
    cancelledAt: new Date(),
  };
  if (trimmedReason) cancellationFields.cancellationReason = trimmedReason;
  const cancelledOffer = await FoodOffer.findOneAndUpdate(
    {
      _id: offerObjId,
      restaurantId: restaurant._id,
      offerStatus: offer.offerStatus,
      receiptConfirmedAt: null,
    },
    { $set: cancellationFields },
    { new: true }
  );
  if (!cancelledOffer) {
    throw new AppError('Food offer changed before cancellation could be saved.', 409);
  }

  if (previousInstitutionId) {
    await notifyInstitutionRepresentatives(previousInstitutionId, (uid) => ({
      eventKey: `offer-cancelled-${cancelledOffer._id.toString()}-${uid}`,
      eventType: 'FOOD_OFFER_CANCELLED',
      toastType: 'WARNING',
      title: 'Accepted food offer cancelled by restaurant',
      message: `${restaurant.restaurantName} cancelled "${cancelledOffer.itemName}". Reason: ${trimmedReason}.`,
      relatedOfferId: cancelledOffer._id,
      destinationPath: '/institution/food-offers',
    }));
  }

  return serializeFoodOffer(cancelledOffer);
}

export async function submitOfferAgainstInstitutionNeed(params: {
  userId: string;
  offerId: string;
  targetNeedId?: string;
  targetNeedItemId?: string;
  targetInstitutionId?: string;
}): Promise<SerializedFoodOffer> {
  const restaurant = await ensureApprovedRestaurantForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (String(offer.restaurantId) !== String(restaurant._id)) {
    throw new AppError('Cannot modify another restaurant food offer.', 403);
  }
  if (!['DRAFT', 'PUBLISHED'].includes(offer.offerStatus)) {
    throw new AppError(
      `Offer cannot be submitted to an institution from ${offer.offerStatus} status.`,
      409
    );
  }

  const eligibility = evaluateFoodOfferEligibility({
    foodCategory: offer.foodCategory,
    quantity: offer.quantity,
    preparedAt: offer.preparedAt ?? null,
    availableUntil: offer.availableUntil,
    storageType: offer.storageType,
    storageTemperatureCelsius: offer.storageTemperatureCelsius ?? null,
    sealedPackaging: offer.sealedPackaging,
    markedUnsafe: offer.markedUnsafe,
    pickupAddress: offer.pickupAddress,
    draftPendingMode: false,
  });

  offer.eligibilityStatus = eligibility.eligibilityStatus;
  offer.ineligibilityReasons = eligibility.ineligibilityReasons;
  offer.eligibilityRuleChecks = eligibility.ruleChecks;

  if (eligibility.eligibilityStatus !== 'ELIGIBLE') {
    await offer.save();
    throw new AppError(
      eligibility.ineligibilityReasons.join(' '),
      400,
      'FOOD_OFFER_INELIGIBLE'
    );
  }

  const target = await resolveOptionalTargetNeedAndInstitution({
    targetNeedId: params.targetNeedId,
    targetNeedItemId: params.targetNeedItemId,
    targetInstitutionId: params.targetInstitutionId,
    restaurantId: restaurant._id,
  });

  offer.targetNeedId = target.needId;
  offer.targetNeedItemId = target.needItemId;
  offer.targetInstitutionId = target.institutionId;
  offer.targetInstitutionName = target.institutionName;
  offer.offerStatus = 'PUBLISHED';
  await offer.save();

  await notifyTargetedInstitutionOfFoodOffer(offer, restaurant.restaurantName);

  return serializeFoodOffer(offer);
}

export interface MatchingInstitutionNeedView {
  id: string;
  targetNeedId: string;
  targetNeedItemId: string | null;
  itemId: string;
  institutionId: string;
  institutionName: string;
  institutionType: string;
  city: string;
  area: string;
  address: string;
  distanceKm: number | null;
  distanceLabel: string;
  title: string;
  itemName: string;
  category: string;
  description: string;
  quantityRequired: number;
  fulfilledQuantity: number;
  reservedQuantity: number;
  unallocatedRemaining: number;
  unit: string;
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  requiredByDate: string;
  requestAudience?: 'ANY_ELIGIBLE_RESTAURANT' | 'SPECIFIC_RESTAURANT' | null;
  isDirectRequestToMe?: boolean;
  institutionDescription?: string;
  residentCapacity?: number | null;
  matchEvaluation?: ExplainableNeedMatchResult;
}

export async function listMatchingVerifiedNeedsForRestaurant(params: {
  userId: string;
  offerId?: string;
}): Promise<{
  needs: MatchingInstitutionNeedView[];
  offerEligibilityStatus?: string;
}> {
  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const restaurant = await ensureApprovedRestaurantForUser(params.userId);
  const restaurantCoords =
    normalizeCoordinates(
      restaurant.location?.latitude,
      restaurant.location?.longitude
    ) ?? extractCoordinatesFromTextOrUrl(restaurant.mapLocation);

  let offer: FoodOfferDocument | null = null;
  if (params.offerId) {
    const offerObjId = assertObjectId(params.offerId, 'food offer');
    offer = await FoodOffer.findById(offerObjId);
    if (!offer) {
      throw new AppError('Food offer not found.', 404);
    }
    if (String(offer.restaurantId) !== String(restaurant._id)) {
      throw new AppError('Cannot run matching for another restaurant offer.', 403);
    }
    if (offer.eligibilityStatus !== 'ELIGIBLE') {
      throw new AppError(
        'Ineligible or unchecked food offers cannot enter matching. Resolve eligibility issues first.',
        400,
        'FOOD_OFFER_INELIGIBLE'
      );
    }
  }

  const approvedInstitutions = await Institution.find({
    verificationStatus: 'APPROVED',
    isActive: true,
  }).lean();
  const instMap = new Map<string, (typeof approvedInstitutions)[number]>();
  for (const inst of approvedInstitutions) {
    instMap.set(String(inst._id), inst);
  }
  const instIds = approvedInstitutions.map((i) => i._id);
  if (instIds.length === 0) {
    return {
      needs: [],
      ...(offer ? { offerEligibilityStatus: offer.eligibilityStatus } : {}),
    };
  }

  const openNeeds = await NeedModel.find({
    institutionId: { $in: instIds },
    status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
    $and: [
      {
        $or: [
          { category: { $in: ['FOOD', 'GROCERIES', 'CELEBRATE_WITH_PURPOSE'] } },
          { 'items.category': { $in: ['FOOD', 'GROCERIES', 'CELEBRATE_WITH_PURPOSE'] } },
        ],
      },
      {
        $or: [
          { requestAudience: { $ne: 'SPECIFIC_RESTAURANT' } },
          {
            requestAudience: 'SPECIFIC_RESTAURANT',
            targetRestaurantId: restaurant._id,
          },
        ],
      },
    ],
  })
    .sort({ createdAt: -1 })
    .lean();

  const nowMs = Date.now();
  const results: MatchingInstitutionNeedView[] = [];
  for (const n of openNeeds as Array<INeed & { _id: Types.ObjectId }>) {
    if (
      n.requestAudience === 'SPECIFIC_RESTAURANT' &&
      String(n.targetRestaurantId ?? '') !== String(restaurant._id)
    ) {
      continue;
    }
    if (n.requiredByDate && new Date(n.requiredByDate).getTime() <= nowMs) {
      continue;
    }
    const inst = instMap.get(String(n.institutionId));
    if (!inst) continue;

    const distanceKm = calculateHaversineDistanceKm(restaurantCoords, inst.location);
    const distanceLabel = formatDistanceLabel(distanceKm);
    const instAddress = [
      inst.address?.street,
      inst.address?.city,
      inst.address?.state,
    ]
      .filter(Boolean)
      .join(', ');

    const items = Array.isArray(n.items) ? n.items : [];
    if (items.length > 0) {
      for (const item of items) {
        if (!FOOD_ELIGIBLE_NEED_CATEGORIES.has(item.category)) {
          continue;
        }
        if (!['ACTIVE', 'PARTIALLY_FULFILLED'].includes(item.status)) {
          continue;
        }
        const itemUnallocated = Math.max(
          0,
          Number(
            (
              item.quantityRequired -
              (item.fulfilledQuantity ?? 0) -
              (item.reservedQuantity ?? 0)
            ).toFixed(2)
          )
        );
        if (itemUnallocated <= 0) continue;

        const candidate: NeedMatchCandidate = {
          id: String(n._id),
          institutionId: String(inst._id),
          institutionName: inst.name,
          institutionCity: inst.address?.city,
          urgency: n.urgency,
          unit: item.unit,
          unallocatedRemaining: itemUnallocated,
          requiredByDate: new Date(n.requiredByDate),
        };

        const matchEvaluation = offer
          ? scoreEligibleOfferForNeed({
              eligibilityStatus: offer.eligibilityStatus,
              offerQuantity: offer.remainingQuantity,
              offerAvailableUntil: offer.availableUntil,
              restaurantCity: restaurant.city,
              need: candidate,
            })
          : undefined;

        const itemIdStr = item._id ? String(item._id) : String(n._id);
        results.push({
          id: String(n._id),
          targetNeedId: String(n._id),
          targetNeedItemId: item._id ? String(item._id) : null,
          itemId: itemIdStr,
          institutionId: String(inst._id),
          institutionName: inst.name,
          institutionType: inst.institutionType,
          city: inst.address?.city ?? '',
          area: inst.location?.area ?? inst.address?.district ?? '',
          address: instAddress,
          distanceKm,
          distanceLabel,
          title: n.title,
          itemName: item.itemName,
          category: item.category,
          description: item.description?.trim() || n.description,
          quantityRequired: item.quantityRequired,
          fulfilledQuantity: item.fulfilledQuantity ?? 0,
          reservedQuantity: item.reservedQuantity ?? 0,
          unallocatedRemaining: itemUnallocated,
          unit: item.unit,
          urgency: n.urgency,
          requiredByDate: new Date(n.requiredByDate).toISOString(),
          requestAudience: n.requestAudience ?? null,
          isDirectRequestToMe: n.requestAudience === 'SPECIFIC_RESTAURANT',
          institutionDescription: inst.description,
          residentCapacity: inst.residentCapacity ?? null,
          ...(matchEvaluation ? { matchEvaluation } : {}),
        });
      }
      continue;
    }

    if (!FOOD_ELIGIBLE_NEED_CATEGORIES.has(n.category)) {
      continue;
    }

    const unallocatedRemaining = Math.max(
      0,
      Number(
        (n.quantityRequired - (n.fulfilledQuantity ?? 0) - (n.reservedQuantity ?? 0)).toFixed(
          2
        )
      )
    );
    if (unallocatedRemaining <= 0) continue;

    const candidate: NeedMatchCandidate = {
      id: String(n._id),
      institutionId: String(inst._id),
      institutionName: inst.name,
      institutionCity: inst.address?.city,
      urgency: n.urgency,
      unit: n.unit,
      unallocatedRemaining,
      requiredByDate: new Date(n.requiredByDate),
    };

    const matchEvaluation = offer
      ? scoreEligibleOfferForNeed({
          eligibilityStatus: offer.eligibilityStatus,
          offerQuantity: offer.remainingQuantity,
          offerAvailableUntil: offer.availableUntil,
          restaurantCity: restaurant.city,
          need: candidate,
        })
      : undefined;

    results.push({
      id: String(n._id),
      targetNeedId: String(n._id),
      targetNeedItemId: null,
      itemId: String(n._id),
      institutionId: String(inst._id),
      institutionName: inst.name,
      institutionType: inst.institutionType,
      city: inst.address?.city ?? '',
      area: inst.location?.area ?? inst.address?.district ?? '',
      address: instAddress,
      distanceKm,
      distanceLabel,
      title: n.title,
      itemName: n.itemName,
      category: n.category,
      description: n.description,
      quantityRequired: n.quantityRequired,
      fulfilledQuantity: n.fulfilledQuantity ?? 0,
      reservedQuantity: n.reservedQuantity ?? 0,
      unallocatedRemaining,
      unit: n.unit,
      urgency: n.urgency,
      requiredByDate: new Date(n.requiredByDate).toISOString(),
      requestAudience: n.requestAudience ?? null,
      isDirectRequestToMe: n.requestAudience === 'SPECIFIC_RESTAURANT',
      institutionDescription: inst.description,
      residentCapacity: inst.residentCapacity ?? null,
      ...(matchEvaluation ? { matchEvaluation } : {}),
    });
  }

  if (offer) {
    results.sort(
      (a, b) =>
        (b.matchEvaluation?.compositeScore ?? 0) - (a.matchEvaluation?.compositeScore ?? 0)
    );
  }

  return {
    needs: results,
    ...(offer ? { offerEligibilityStatus: offer.eligibilityStatus } : {}),
  };
}

export async function coordinateFoodOfferDeliveryByRestaurant(params: {
  userId: string;
  offerId: string;
  method: 'INSTITUTION_PICKUP' | 'RESTAURANT_DELIVER';
  scheduledDate: string;
  scheduledTimeSlot: string;
  notes?: string;
}): Promise<SerializedFoodOffer> {
  const restaurant = await ensureApprovedRestaurantForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (String(offer.restaurantId) !== String(restaurant._id)) {
    throw new AppError('Cannot coordinate delivery for another restaurant offer.', 403);
  }
  if (!['ACCEPTED', 'PICKUP_SCHEDULED'].includes(offer.offerStatus)) {
    throw new AppError(
      'Pickup/delivery scheduling is allowed only after an institution accepts the offer.',
      409
    );
  }

  const hadConfirmed = Boolean(
    offer.pickupCoordination?.confirmedDetails ||
      offer.pickupCoordination?.status === 'CONFIRMED' ||
      offer.pickupCoordination?.status === 'ACCEPTED'
  );
  const nextVersion = (offer.pickupCoordination?.currentVersion ?? 0) + 1;
  const now = new Date();
  const supersededHistory = (offer.pickupCoordination?.history ?? []).map((entry) =>
    entry.responseStatus === 'PENDING'
      ? { ...entry, responseStatus: 'SUPERSEDED' as const }
      : entry
  );
  const proposal = {
    proposalVersion: nextVersion,
    method: params.method,
    scheduledDate: params.scheduledDate.trim(),
    scheduledTimeSlot: params.scheduledTimeSlot.trim(),
    pickupLocation: offer.pickupAddress || 'Restaurant outlet',
    instructions: params.notes?.trim() || null,
    proposedByUserId: new Types.ObjectId(params.userId),
    proposedByRole: 'RESTAURANT' as const,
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
    pickedUpAt: offer.pickupCoordination?.pickedUpAt ?? null,
    deliveredAt: offer.pickupCoordination?.deliveredAt ?? null,
    completedAt: offer.pickupCoordination?.completedAt ?? null,
  };

  offer.pickupDetails = {
    method: params.method,
    scheduledDate: params.scheduledDate.trim(),
    scheduledTimeSlot: params.scheduledTimeSlot.trim(),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    updatedByRole: 'RESTAURANT',
    updatedAt: now,
  };
  offer.pickupCoordination = nextCoord;
  offer.offerStatus = 'PICKUP_SCHEDULED';
  await offer.save();

  if (offer.acceptedInstitutionId) {
    await notifyInstitutionRepresentatives(offer.acceptedInstitutionId, (uid) => ({
      eventKey: `pickup-prop-offer-${offer._id.toString()}-v${nextVersion}-${uid}`,
      eventType: hadConfirmed ? 'PICKUP_UPDATED' : 'PICKUP_PROPOSED',
      toastType: 'INFO',
      title: hadConfirmed
        ? 'Restaurant updated pickup schedule'
        : 'Restaurant proposed pickup schedule',
      message: `${restaurant.restaurantName} proposed ${params.scheduledDate.trim()} (${params.scheduledTimeSlot.trim()}) for "${offer.itemName}".`,
      relatedOfferId: offer._id,
      destinationPath: '/institution/food-offers',
    }));
  }

  return serializeFoodOffer(offer);
}

export async function listFoodOffersForInstitution(
  userId: string
): Promise<{
  availableOffers: SerializedFoodOffer[];
  acceptedOffers: SerializedFoodOffer[];
}> {
  const institution = await ensureApprovedActiveInstitutionForUser(userId);
  const now = new Date();

  const [availableDocs, acceptedDocs] = await Promise.all([
    FoodOffer.find({
      eligibilityStatus: 'ELIGIBLE',
      offerStatus: 'PUBLISHED',
      availableUntil: { $gt: now },
      remainingQuantity: { $gt: 0 },
      'rejectedByInstitutions.institutionId': { $ne: institution._id },
      $or: [{ targetInstitutionId: null }, { targetInstitutionId: institution._id }],
    }).sort({ availableUntil: 1, createdAt: -1 }),
    FoodOffer.find({
      acceptedInstitutionId: institution._id,
    }).sort({ acceptedAt: -1, createdAt: -1 }),
  ]);

  return {
    availableOffers: availableDocs.map((doc) => serializeFoodOffer(doc)),
    acceptedOffers: acceptedDocs.map((doc) => serializeFoodOffer(doc)),
  };
}

export async function acceptFoodOfferByInstitution(params: {
  userId: string;
  offerId: string;
  acceptedQuantity?: number;
}): Promise<SerializedFoodOffer> {
  const institution = await ensureApprovedActiveInstitutionForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');

  const existing = await FoodOffer.findById(offerObjId);
  if (!existing) {
    throw new AppError('Food offer not found.', 404);
  }
  if (existing.eligibilityStatus !== 'ELIGIBLE') {
    throw new AppError(
      'Ineligible food offers cannot be accepted.',
      400,
      'FOOD_OFFER_INELIGIBLE'
    );
  }
  if (
    existing.targetInstitutionId &&
    String(existing.targetInstitutionId) !== String(institution._id)
  ) {
    throw new AppError(
      'This targeted food offer belongs to another verified institution.',
      403
    );
  }
  if (existing.availableUntil.getTime() <= Date.now()) {
    throw new AppError('This food offer has passed its available-until deadline.', 409);
  }
  if (existing.offerStatus !== 'PUBLISHED' || existing.remainingQuantity <= 0) {
    throw new AppError(
      'This food offer has already been claimed by another institution or is no longer open.',
      409,
      'OFFER_ALREADY_ALLOCATED'
    );
  }

  const requestedQty = params.acceptedQuantity ?? existing.remainingQuantity;
  if (requestedQty <= 0) {
    throw new AppError('Accepted quantity must be positive.', 400);
  }

  const now = new Date();
  const updated = await FoodOffer.findOneAndUpdate(
    {
      _id: offerObjId,
      eligibilityStatus: 'ELIGIBLE',
      offerStatus: 'PUBLISHED',
      availableUntil: { $gt: now },
      remainingQuantity: { $gte: requestedQty },
      $or: [{ targetInstitutionId: null }, { targetInstitutionId: institution._id }],
    },
    {
      $inc: {
        allocatedQuantity: requestedQty,
        remainingQuantity: -requestedQty,
      },
      $set: {
        offerStatus: 'ACCEPTED',
        acceptedInstitutionId: institution._id,
        acceptedInstitutionName: institution.name,
        acceptedQuantity: requestedQty,
        acceptedAt: now,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      'This food offer has already been claimed by another institution or lacks sufficient remaining quantity.',
      409,
      'OFFER_ALREADY_ALLOCATED'
    );
  }

  if (updated.targetNeedId) {
    try {
      const needDoc = await NeedModel.findById(updated.targetNeedId)
        .select('items')
        .lean();
      if (needDoc) {
        const { contributionStore } = await import(
          '../institution/i-contribution.service'
        );
        const reserved = await contributionStore.reserveNeedCapacityAtomic({
          needId: String(updated.targetNeedId),
          needItemId: updated.targetNeedItemId
            ? String(updated.targetNeedItemId)
            : null,
          institutionObjectId: institution._id,
          quantity: requestedQty,
          hasItemSubdocs: Array.isArray(needDoc.items) && needDoc.items.length > 0,
        });
        if (!reserved) {
          await FoodOffer.updateOne(
            { _id: offerObjId },
            {
              $inc: {
                allocatedQuantity: -requestedQty,
                remainingQuantity: requestedQty,
              },
              $set: {
                offerStatus: 'PUBLISHED',
                acceptedInstitutionId: null,
                acceptedInstitutionName: null,
                acceptedQuantity: 0,
                acceptedAt: null,
              },
            }
          );
          throw new AppError(
            'Linked institution requirement no longer has enough remaining quantity.',
            409,
            'INSUFFICIENT_NEED_CAPACITY'
          );
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }
  }

  await createNotificationSafe({
    recipientUserId: updated.restaurantUserId,
    eventKey: `offer-accepted-${updated._id.toString()}-${updated.restaurantUserId.toString()}`,
    eventType: 'FOOD_OFFER_ACCEPTED',
    toastType: 'SUCCESS',
    title: 'Food offer accepted by institution',
    message: `${institution.name} accepted ${requestedQty} ${updated.unit} of ${updated.itemName}. Coordinate pickup to proceed.`,
    relatedRequestId: updated.targetNeedId ?? null,
    relatedItemId: updated.targetNeedItemId ?? null,
    relatedOfferId: updated._id,
    destinationPath: `/restaurant/offers/${updated._id.toString()}`,
  });

  return serializeFoodOffer(updated);
}

export async function rejectFoodOfferByInstitution(params: {
  userId: string;
  offerId: string;
  rejectionReason: string;
}): Promise<SerializedFoodOffer> {
  const institution = await ensureApprovedActiveInstitutionForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');

  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (offer.eligibilityStatus !== 'ELIGIBLE') {
    throw new AppError('Ineligible food offers cannot be reviewed.', 400);
  }
  if (offer.offerStatus !== 'PUBLISHED') {
    throw new AppError(
      `Only published offers can be declined (current status: ${offer.offerStatus}).`,
      409
    );
  }
  if (
    offer.targetInstitutionId &&
    String(offer.targetInstitutionId) !== String(institution._id)
  ) {
    throw new AppError('This targeted food offer belongs to another institution.', 403);
  }

  const alreadyRejected = offer.rejectedByInstitutions.some(
    (entry) => String(entry.institutionId) === String(institution._id)
  );
  if (!alreadyRejected) {
    offer.rejectedByInstitutions.push({
      institutionId: institution._id,
      institutionName: institution.name,
      reason: params.rejectionReason.trim(),
      rejectedAt: new Date(),
    });
  }

  if (
    offer.targetInstitutionId &&
    String(offer.targetInstitutionId) === String(institution._id)
  ) {
    offer.offerStatus = 'REJECTED';
  }

  await offer.save();

  await createNotificationSafe({
    recipientUserId: offer.restaurantUserId,
    eventKey: `offer-rejected-${offer._id.toString()}-${institution._id.toString()}`,
    eventType: 'FOOD_OFFER_REJECTED',
    toastType: 'WARNING',
    title: 'Food offer declined by institution',
    message: `${institution.name} declined "${offer.itemName}": ${params.rejectionReason.trim()}.`,
    relatedRequestId: offer.targetNeedId ?? null,
    relatedItemId: offer.targetNeedItemId ?? null,
    relatedOfferId: offer._id,
    destinationPath: `/restaurant/offers/${offer._id.toString()}`,
  });

  return serializeFoodOffer(offer);
}

export async function coordinateFoodOfferPickupByInstitution(params: {
  userId: string;
  offerId: string;
  method: 'INSTITUTION_PICKUP' | 'RESTAURANT_DELIVER';
  scheduledDate: string;
  scheduledTimeSlot: string;
  notes?: string;
}): Promise<SerializedFoodOffer> {
  const institution = await ensureApprovedActiveInstitutionForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (
    !offer.acceptedInstitutionId ||
    String(offer.acceptedInstitutionId) !== String(institution._id)
  ) {
    throw new AppError(
      'Only the accepting institution can coordinate pickup for this food offer.',
      403
    );
  }
  if (!['ACCEPTED', 'PICKUP_SCHEDULED'].includes(offer.offerStatus)) {
    throw new AppError(
      `Cannot schedule pickup when offer status is ${offer.offerStatus}.`,
      409
    );
  }

  const hadConfirmed = Boolean(
    offer.pickupCoordination?.confirmedDetails ||
      offer.pickupCoordination?.status === 'CONFIRMED' ||
      offer.pickupCoordination?.status === 'ACCEPTED'
  );
  const nextVersion = (offer.pickupCoordination?.currentVersion ?? 0) + 1;
  const now = new Date();
  const supersededHistory = (offer.pickupCoordination?.history ?? []).map((entry) =>
    entry.responseStatus === 'PENDING'
      ? { ...entry, responseStatus: 'SUPERSEDED' as const }
      : entry
  );
  const proposal = {
    proposalVersion: nextVersion,
    method: params.method,
    scheduledDate: params.scheduledDate.trim(),
    scheduledTimeSlot: params.scheduledTimeSlot.trim(),
    pickupLocation: offer.pickupAddress || 'Restaurant outlet',
    instructions: params.notes?.trim() || null,
    proposedByUserId: new Types.ObjectId(params.userId),
    proposedByRole: 'INSTITUTION' as const,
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
    pickedUpAt: offer.pickupCoordination?.pickedUpAt ?? null,
    deliveredAt: offer.pickupCoordination?.deliveredAt ?? null,
    completedAt: offer.pickupCoordination?.completedAt ?? null,
  };

  offer.pickupDetails = {
    method: params.method,
    scheduledDate: params.scheduledDate.trim(),
    scheduledTimeSlot: params.scheduledTimeSlot.trim(),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    updatedByRole: 'INSTITUTION',
    updatedAt: now,
  };
  offer.pickupCoordination = nextCoord;
  offer.offerStatus = 'PICKUP_SCHEDULED';
  await offer.save();

  await createNotificationSafe({
    recipientUserId: offer.restaurantUserId,
    eventKey: `pickup-prop-offer-${offer._id.toString()}-v${nextVersion}-${offer.restaurantUserId.toString()}`,
    eventType: hadConfirmed ? 'PICKUP_UPDATED' : 'PICKUP_PROPOSED',
    toastType: 'INFO',
    title: hadConfirmed
      ? 'Institution updated pickup schedule'
      : 'Institution proposed pickup schedule',
    message: `${institution.name} proposed ${params.scheduledDate.trim()} (${params.scheduledTimeSlot.trim()}) for "${offer.itemName}".`,
    relatedOfferId: offer._id,
    destinationPath: `/restaurant/offers/${offer._id.toString()}`,
  });

  return serializeFoodOffer(offer);
}

export async function confirmFoodOfferReceiptByInstitution(params: {
  userId: string;
  offerId: string;
  receivedQuantity: number;
  receiptNotes?: string;
}): Promise<SerializedFoodOffer> {
  const institution = await ensureApprovedActiveInstitutionForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) {
    throw new AppError('Food offer not found.', 404);
  }
  if (
    !offer.acceptedInstitutionId ||
    String(offer.acceptedInstitutionId) !== String(institution._id)
  ) {
    throw new AppError(
      'Only the accepting institution can confirm physical food receipt.',
      403
    );
  }
  if (
    !['ACCEPTED', 'PICKUP_SCHEDULED', 'IN_TRANSIT', 'DELIVERED'].includes(
      offer.offerStatus
    )
  ) {
    throw new AppError(
      `Receipt cannot be confirmed from ${offer.offerStatus} status.`,
      409
    );
  }
  if (params.receivedQuantity > offer.acceptedQuantity) {
    throw new AppError(
      `Received quantity (${params.receivedQuantity}) cannot exceed accepted quantity (${offer.acceptedQuantity}).`,
      400
    );
  }

  const now = new Date();
  const receiptUpdate: Record<string, unknown> = {
    offerStatus: 'RECEIPT_CONFIRMED',
    receivedQuantity: params.receivedQuantity,
    receiptConfirmedAt: now,
    receiptConfirmedByUserId: new Types.ObjectId(params.userId),
  };
  if (params.receiptNotes?.trim()) {
    receiptUpdate.receiptNotes = params.receiptNotes.trim();
  }
  if (offer.pickupCoordination) {
    receiptUpdate.pickupCoordination = {
      ...offer.pickupCoordination,
      status: 'COMPLETED',
      completedAt: now,
    };
  }
  const confirmedOffer = await FoodOffer.findOneAndUpdate(
    {
      _id: offerObjId,
      acceptedInstitutionId: institution._id,
      offerStatus: offer.offerStatus,
      receiptConfirmedAt: null,
    },
    { $set: receiptUpdate },
    { new: true }
  );
  if (!confirmedOffer) {
    throw new AppError('Food offer changed before receipt confirmation could be saved.', 409);
  }

  if (confirmedOffer.targetNeedId) {
    const { contributionStore } = await import(
      '../institution/i-contribution.service'
    );
    await contributionStore
      .settleNeedOnReceipt({
        needId: String(confirmedOffer.targetNeedId),
        needItemId: confirmedOffer.targetNeedItemId ? String(confirmedOffer.targetNeedItemId) : null,
        institutionObjectId: institution._id,
        pledgedQuantity: confirmedOffer.acceptedQuantity,
        receivedQuantity: params.receivedQuantity,
      })
      .catch(() => undefined);
  }

  await createNotificationSafe({
    recipientUserId: confirmedOffer.restaurantUserId,
    eventKey: `offer-receipt-${confirmedOffer._id.toString()}-${confirmedOffer.restaurantUserId.toString()}`,
    eventType: 'RECEIPT_CONFIRMED',
    toastType: 'SUCCESS',
    title: 'Food donation receipt confirmed',
    message: `${institution.name} confirmed receipt of ${params.receivedQuantity} ${confirmedOffer.unit} of ${confirmedOffer.itemName}.`,
    relatedRequestId: confirmedOffer.targetNeedId ?? null,
    relatedItemId: confirmedOffer.targetNeedItemId ?? null,
    relatedOfferId: confirmedOffer._id,
    destinationPath: `/restaurant/offers/${confirmedOffer._id.toString()}`,
  });

  return serializeFoodOffer(confirmedOffer);
}

export async function cancelFoodOfferByInstitution(params: {
  userId: string;
  offerId: string;
}): Promise<SerializedFoodOffer> {
  const institution = await ensureApprovedActiveInstitutionForUser(params.userId);
  const offerObjId = assertObjectId(params.offerId, 'food offer');
  const offer = await FoodOffer.findById(offerObjId);
  if (!offer) throw new AppError('Food offer not found.', 404);
  if (!offer.acceptedInstitutionId || String(offer.acceptedInstitutionId) !== String(institution._id)) {
    throw new AppError('Only the accepting institution can cancel this food offer.', 403);
  }
  const cancellableStatuses = ['ACCEPTED', 'PICKUP_SCHEDULED', 'IN_TRANSIT', 'DELIVERED'];
  if (!cancellableStatuses.includes(offer.offerStatus) || offer.receiptConfirmedAt) {
    throw new AppError('This food offer can no longer be cancelled.', 409);
  }
  const updated = await FoodOffer.findOneAndUpdate(
    { _id: offerObjId, acceptedInstitutionId: institution._id, offerStatus: offer.offerStatus, receiptConfirmedAt: null },
    { $set: { offerStatus: 'CANCELLED', cancelledAt: new Date(), cancellationReason: 'Cancelled by institution' } },
    { new: true }
  );
  if (!updated) throw new AppError('Food offer changed before cancellation could be saved.', 409);
  await createNotificationSafe({
    recipientUserId: offer.restaurantUserId,
    eventKey: `food-offer-cancelled-by-institution-${offer._id}`,
    eventType: 'FOOD_OFFER_CANCELLED',
    toastType: 'WARNING',
    title: 'Accepted food offer cancelled',
    message: `${institution.name} cancelled the accepted offer "${offer.itemName}" before receipt confirmation.`,
    relatedOfferId: offer._id,
    destinationPath: `/restaurant/offers/${offer._id.toString()}`,
  });
  await notifyInstitutionRepresentatives(institution._id, (uid) => ({
    eventKey: `food-offer-cancelled-by-institution-${offer._id}-${uid}`,
    eventType: 'FOOD_OFFER_CANCELLED',
    toastType: 'WARNING',
    title: 'Food offer cancelled',
    message: `The accepted offer "${offer.itemName}" from ${offer.restaurantName} was cancelled.`,
    relatedOfferId: offer._id,
    destinationPath: '/institution/food-offers',
  }));
  return serializeFoodOffer(updated);
}

export async function getFoodOfferPhotoForActor(params: {
  userId: string;
  role: string;
  offerId: string;
}): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  const detail = await getFoodOfferDetailForActor(params);
  if (!detail.hasPhoto) {
    throw new AppError('No photo attached to this food offer.', 404);
  }
  const offer = await FoodOffer.findById(params.offerId);
  if (!offer?.imageDocument?.storedFileName) {
    throw new AppError('No photo attached to this food offer.', 404);
  }
  try {
    const buffer = await readFoodOfferPhotoBuffer(offer.imageDocument.storedFileName);
    return {
      buffer,
      mimeType: offer.imageDocument.mimeType,
      fileName: offer.imageDocument.fileName,
    };
  } catch {
    throw new AppError('Food offer photo file is unavailable.', 404);
  }
}

export async function ensureFoodOfferIndexes(): Promise<void> {
  await FoodOffer.init();
}

export async function ensureRestaurantScopeForDonorDenied(): Promise<never> {
  throw new AppError('Donors cannot manage or accept restaurant food offers.', 403);
}
