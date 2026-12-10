import { env } from '../../config/env';
import {
  FOOD_OFFER_CATEGORIES,
  FOOD_STORAGE_TYPES,
  FoodEligibilityStatus,
  FoodOfferCategory,
  FoodStorageType,
  IFoodEligibilityRuleCheck,
} from './r-food-offer.model';

export const THERMAL_STORAGE_TYPES: ReadonlyArray<FoodStorageType> = [
  'HOT_HELD',
  'REFRIGERATED',
  'FROZEN',
];

export function getFoodEligibilityConfig(): {
  minPickupLeadMinutes: number;
  minPickupAddressLength: number;
  supportedCategories: ReadonlyArray<FoodOfferCategory>;
  thermalStorageTypes: ReadonlyArray<FoodStorageType>;
} {
  return {
    minPickupLeadMinutes: env.FOOD_MIN_PICKUP_LEAD_MINUTES,
    minPickupAddressLength: 8,
    supportedCategories: FOOD_OFFER_CATEGORIES,
    thermalStorageTypes: THERMAL_STORAGE_TYPES,
  };
}

export interface FoodEligibilityEvaluationInput {
  foodCategory?: string | null;
  quantity?: number | null;
  preparedAt?: Date | null;
  availableUntil?: Date | null;
  storageType?: string | null;
  storageTemperatureCelsius?: number | null;
  sealedPackaging?: boolean | null;
  markedUnsafe?: boolean | null;
  pickupAddress?: string | null;
  draftPendingMode?: boolean;
  now?: Date;
}

export interface FoodEligibilityResult {
  eligibilityStatus: FoodEligibilityStatus;
  ineligibilityReasons: string[];
  ruleChecks: IFoodEligibilityRuleCheck[];
}

export function evaluateFoodOfferEligibility(
  input: FoodEligibilityEvaluationInput
): FoodEligibilityResult {
  const config = getFoodEligibilityConfig();
  const now = input.now ?? new Date();
  const ruleChecks: IFoodEligibilityRuleCheck[] = [];
  const ineligibilityReasons: string[] = [];
  let missingNonFatalSafetyFields = false;

  const pushCheck = (
    ruleCode: string,
    label: string,
    passed: boolean,
    reason?: string,
    missingOnly = false
  ) => {
    ruleChecks.push({
      ruleCode,
      label,
      passed,
      ...(passed || !reason ? {} : { reason }),
    });
    if (!passed && reason) {
      ineligibilityReasons.push(reason);
      if (missingOnly) {
        missingNonFatalSafetyFields = true;
      }
    }
  };

  const categorySupported =
    typeof input.foodCategory === 'string' &&
    config.supportedCategories.includes(input.foodCategory as FoodOfferCategory);
  pushCheck(
    'SUPPORTED_CATEGORY',
    'Supported Food Category',
    categorySupported,
    'Food category must be COOKED_MEALS, PACKED_FOOD, or RAW_INGREDIENTS.'
  );

  const validQuantity =
    typeof input.quantity === 'number' &&
    Number.isFinite(input.quantity) &&
    input.quantity > 0;
  pushCheck(
    'POSITIVE_QUANTITY',
    'Positive Surplus Quantity',
    validQuantity,
    'Offered food quantity must be greater than zero.'
  );

  const hasValidAvailableUntil =
    input.availableUntil instanceof Date &&
    !Number.isNaN(input.availableUntil.getTime());
  const notExpired = hasValidAvailableUntil && input.availableUntil!.getTime() > now.getTime();
  pushCheck(
    'NOT_EXPIRED',
    'Food Not Expired',
    notExpired,
    hasValidAvailableUntil
      ? 'Offer has passed its available-until deadline and is expired.'
      : 'A valid available-until date and time must be provided.'
  );

  const leadMs = config.minPickupLeadMinutes * 60 * 1000;
  const pickupFeasible =
    notExpired &&
    input.availableUntil!.getTime() - now.getTime() >= leadMs &&
    typeof input.pickupAddress === 'string' &&
    input.pickupAddress.trim().length >= config.minPickupAddressLength;
  pushCheck(
    'PICKUP_FEASIBLE',
    'Operational Pickup Feasibility',
    pickupFeasible,
    !notExpired
      ? 'Available-until window must remain open for collection.'
      : typeof input.pickupAddress !== 'string' ||
          input.pickupAddress.trim().length < config.minPickupAddressLength
        ? `Pickup address of at least ${config.minPickupAddressLength} characters is required.`
        : `At least ${config.minPickupLeadMinutes} minutes before available-until deadline is required for collection.`
  );

  let prepValid = true;
  let prepMissingOnly = false;
  let prepReason: string | undefined;
  if (input.foodCategory === 'COOKED_MEALS') {
    if (!(input.preparedAt instanceof Date) || Number.isNaN(input.preparedAt.getTime())) {
      prepValid = false;
      prepMissingOnly = true;
      prepReason = 'Preparation timestamp is required for cooked meals.';
    } else if (input.preparedAt.getTime() > now.getTime()) {
      prepValid = false;
      prepReason = 'Cooked meal preparation timestamp cannot be in the future.';
    } else if (
      hasValidAvailableUntil &&
      input.preparedAt.getTime() >= input.availableUntil!.getTime()
    ) {
      prepValid = false;
      prepReason = 'Preparation timestamp must precede the available-until deadline.';
    }
  } else if (input.preparedAt instanceof Date && !Number.isNaN(input.preparedAt.getTime())) {
    if (input.preparedAt.getTime() > now.getTime()) {
      prepValid = false;
      prepReason = 'Preparation timestamp cannot be in the future.';
    } else if (
      hasValidAvailableUntil &&
      input.preparedAt.getTime() >= input.availableUntil!.getTime()
    ) {
      prepValid = false;
      prepReason = 'Preparation timestamp must precede the available-until deadline.';
    }
  }
  pushCheck(
    'PREPARATION_TIME_VALID',
    'Preparation Metadata Validity',
    prepValid,
    prepReason,
    prepMissingOnly
  );

  const hasValidStorageType =
    typeof input.storageType === 'string' &&
    FOOD_STORAGE_TYPES.includes(input.storageType as FoodStorageType);
  const needsThermalReading =
    hasValidStorageType &&
    config.thermalStorageTypes.includes(input.storageType as FoodStorageType);
  const hasThermalTemp =
    typeof input.storageTemperatureCelsius === 'number' &&
    Number.isFinite(input.storageTemperatureCelsius);
  const storageRecorded = hasValidStorageType && (!needsThermalReading || hasThermalTemp);
  pushCheck(
    'STORAGE_CONDITIONS_RECORDED',
    'Storage Conditions Recorded',
    storageRecorded,
    !hasValidStorageType
      ? 'Storage condition classification must be provided.'
      : `Recorded storage temperature (°C) is required when storage type is ${input.storageType}.`,
    !hasValidStorageType || (needsThermalReading && !hasThermalTemp)
  );

  const packagingSealed = input.sealedPackaging === true;
  pushCheck(
    'HYGIENIC_PACKAGING',
    'Sealed Hygienic Packaging',
    packagingSealed,
    'Sealed food-grade packaging confirmation is required before matching.',
    input.sealedPackaging === undefined || input.sealedPackaging === null
  );

  const explicitlySafe = input.markedUnsafe !== true;
  pushCheck(
    'NOT_MARKED_UNSAFE',
    'Not Flagged Unsafe',
    explicitlySafe,
    'Food offer is explicitly marked unsafe and excluded from matching.'
  );

  if (ineligibilityReasons.length === 0) {
    return {
      eligibilityStatus: 'ELIGIBLE',
      ineligibilityReasons: [],
      ruleChecks,
    };
  }

  const hardFailureExists = ruleChecks.some(
    (chk) =>
      !chk.passed &&
      !['PREPARATION_TIME_VALID', 'STORAGE_CONDITIONS_RECORDED', 'HYGIENIC_PACKAGING'].includes(
        chk.ruleCode
      )
  );

  const eligibilityStatus: FoodEligibilityStatus =
    input.draftPendingMode && missingNonFatalSafetyFields && !hardFailureExists
      ? 'PENDING_CHECK'
      : 'INELIGIBLE';

  return {
    eligibilityStatus,
    ineligibilityReasons,
    ruleChecks,
  };
}

export interface NeedMatchCandidate {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionCity?: string;
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  unit: string;
  unallocatedRemaining: number;
  requiredByDate: Date;
}

export interface ExplainableNeedMatchResult {
  needId: string;
  compositeScore: number;
  factors: {
    distanceSuitability: number;
    needUrgency: number;
    quantityCompatibility: number;
    collectionTimeSuitability: number;
  };
  weightedContributions: {
    distance: number;
    urgency: number;
    quantity: number;
    timing: number;
  };
  explanation: string;
}

/**
 * Explainable weighted rule-based matching using Day 1 documented weights:
 * S = 0.30*D + 0.25*U + 0.20*Q + 0.25*T (0..100). Never executes for ineligible offers.
 */
export function scoreEligibleOfferForNeed(params: {
  eligibilityStatus: FoodEligibilityStatus;
  offerQuantity: number;
  offerAvailableUntil: Date;
  restaurantCity: string;
  need: NeedMatchCandidate;
}): ExplainableNeedMatchResult {
  if (params.eligibilityStatus !== 'ELIGIBLE') {
    throw new Error('Only ELIGIBLE food offers can enter rule-based matching.');
  }

  const sameCity =
    Boolean(params.restaurantCity.trim()) &&
    Boolean(params.need.institutionCity?.trim()) &&
    params.restaurantCity.trim().toLowerCase() ===
      params.need.institutionCity!.trim().toLowerCase();

  const distanceSuitability = sameCity ? 90 : 50;
  const needUrgency =
    params.need.urgency === 'HIGH' ? 95 : params.need.urgency === 'MEDIUM' ? 65 : 35;

  const remaining = Math.max(0.01, params.need.unallocatedRemaining);
  const ratio = Math.min(params.offerQuantity, remaining) / Math.max(params.offerQuantity, remaining);
  const quantityCompatibility = Math.round(40 + ratio * 60);

  const msDiff = params.need.requiredByDate.getTime() - params.offerAvailableUntil.getTime();
  const collectionTimeSuitability = msDiff >= 0 ? 90 : 60;

  const distance = Number((0.3 * distanceSuitability).toFixed(2));
  const urgency = Number((0.25 * needUrgency).toFixed(2));
  const quantity = Number((0.2 * quantityCompatibility).toFixed(2));
  const timing = Number((0.25 * collectionTimeSuitability).toFixed(2));
  const compositeScore = Number((distance + urgency + quantity + timing).toFixed(2));

  const explanation = [
    sameCity
      ? `Same city (${params.restaurantCity}) gives high proximity score`
      : 'Regional cross-city match score',
    `${params.need.urgency} urgency requirement`,
    `${quantityCompatibility}/100 quantity alignment (${params.offerQuantity} offered vs ${params.need.unallocatedRemaining} remaining)`,
  ].join('; ');

  return {
    needId: params.need.id,
    compositeScore,
    factors: {
      distanceSuitability,
      needUrgency,
      quantityCompatibility,
      collectionTimeSuitability,
    },
    weightedContributions: {
      distance,
      urgency,
      quantity,
      timing,
    },
    explanation,
  };
}
