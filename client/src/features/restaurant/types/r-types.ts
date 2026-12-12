import type { SafePickupCoordinationDto } from '../../../types/pickup';

export type InstitutionCategory = 'ORPHANAGE' | 'OLD_AGE_HOME';

export type FoodCategory = 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';

export type FoodPreference = 'Vegetarian' | 'Vegan' | 'Vegetarian & Non-Vegetarian';

export type UrgencyLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export type QuantityUnit = 'Meals' | 'Kg' | 'Packs';

export type DonationStatus =
  | 'PENDING_APPROVAL'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'EXPIRED';

export type DonationFilterTab =
  | 'ALL'
  | 'PENDING'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED';

export type ExploreQuickFilter = 'NEARBY' | 'URGENT' | 'DATE';

export type DeliveryMethod = 'INSTITUTION_PICKUP' | 'WE_DELIVER';

export type TimelineStepState = 'completed' | 'current' | 'upcoming';

export interface RestaurantInstitution {
  id: string;
  name: string;
  category: InstitutionCategory;
  categoryLabel: string;
  verified: boolean;
  distanceKm: number | null;
  distanceLabel?: string;
  about: string;
  residentsLabel: string;
  establishedYear?: number;
  address: string;
  coverVariant: 'orphanage' | 'old-age-home' | 'care-center';
  galleryItems: Array<{ id: string; title: string; caption: string }>;
}

export interface FoodRequestItem {
  id: string;
  targetNeedId?: string;
  targetNeedItemId?: string | null;
  itemName?: string;
  institutionId: string;
  institutionName: string;
  institutionCategory: InstitutionCategory;
  institutionTypeLabel: string;
  foodTitle: string;
  foodCategory: FoodCategory;
  foodCategoryLabel: string;
  description: string;
  totalQuantity: number;
  fulfilledQuantity: number;
  reservedQuantity: number;
  remainingQuantity: number;
  unit: QuantityUnit;
  unitLabel: string;
  city?: string;
  area?: string;
  address?: string;
  distanceKm: number | null;
  distanceLabel?: string;
  urgency: UrgencyLevel;
  needByLabel: string;
  needByIso: string;
  foodPreference: FoodPreference;
  requestAudience?: 'ANY_ELIGIBLE_RESTAURANT' | 'SPECIFIC_RESTAURANT' | null;
  isDirectRequestToMe?: boolean;
  imageVariant: 'rice-curry' | 'sambar-rice' | 'idli-breakfast' | 'dry-rations' | 'packed-snacks';
}

export interface RequestSearchFilters {
  query: string;
  maxDistanceKm: number | null;
  institutionTypes: InstitutionCategory[];
  foodCategories: FoodCategory[];
  urgencies: UrgencyLevel[];
}

export interface DonationDraft {
  requestId: string;
  targetNeedId?: string;
  targetNeedItemId?: string | null;
  targetInstitutionId?: string;
  foodName: string;
  foodCategory: FoodCategory;
  quantity: number;
  unit: QuantityUnit;
  preparedAt: string;
  safeUntil: string;
  deliveryMethod: DeliveryMethod;
}

export interface DonationTimelineStep {
  stepNumber: number;
  title: string;
  subtitle: string;
  state: TimelineStepState;
}

export interface DeliverySchedule {
  date: string;
  timeSlot: string;
  method: DeliveryMethod;
  notes?: string;
}

export interface RestaurantDonation {
  id: string;
  requestId: string;
  institutionId: string;
  institutionName: string;
  foodName: string;
  foodCategory: FoodCategory;
  quantity: number;
  unit: QuantityUnit;
  preparedAt: string;
  safeUntil: string;
  deliveryMethod: DeliveryMethod;
  status: DonationStatus;
  offerStatus?: FoodOfferStatus;
  statusLabel: string;
  submittedAtLabel: string;
  cancelledAt?: string | null;
  cancellationReason?: string;
  deliverySchedule?: DeliverySchedule;
  timeline: DonationTimelineStep[];
}

export interface RestaurantProfileInfo {
  restaurantName: string;
  verified: boolean;
  accountStatus: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  cuisineTypes: string;
  operatingHours: string;
  dailySurplusCapacity: string;
  verificationDocuments: Array<{ name: string; status: string }>;
}

export type FoodStorageType =
  | 'HOT_HELD'
  | 'REFRIGERATED'
  | 'FROZEN'
  | 'ROOM_TEMPERATURE'
  | 'AMBIENT_SEALED';

export type FoodEligibilityStatus = 'PENDING_CHECK' | 'ELIGIBLE' | 'INELIGIBLE';

export type FoodOfferStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'ACCEPTED'
  | 'PICKUP_SCHEDULED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'RECEIPT_CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type FoodOfferDeliveryMethod = 'INSTITUTION_PICKUP' | 'RESTAURANT_DELIVER';

export interface FoodOfferRuleCheck {
  ruleCode: string;
  label: string;
  passed: boolean;
  reason?: string;
}

export interface FoodOfferPickupDetails {
  method: FoodOfferDeliveryMethod;
  scheduledDate: string;
  scheduledTimeSlot: string;
  notes?: string;
  updatedByRole: string;
  updatedAt: string;
}

export interface FoodOfferRejectionRecord {
  institutionId: string;
  institutionName: string;
  reason: string;
  rejectedAt: string;
}

export interface RestaurantFoodOffer {
  id: string;
  restaurantId: string;
  restaurantName: string;
  itemName: string;
  foodCategory: FoodCategory;
  quantity: number;
  allocatedQuantity: number;
  remainingQuantity: number;
  unit: QuantityUnit;
  description: string;
  preparedAt: string | null;
  availableUntil: string;
  storageType: FoodStorageType;
  storageTemperatureCelsius: number | null;
  sealedPackaging: boolean;
  markedUnsafe: boolean;
  pickupAddress: string;
  pickupWindowLabel?: string;
  preferredDeliveryMethod: FoodOfferDeliveryMethod;
  targetNeedId: string | null;
  targetNeedItemId?: string | null;
  targetInstitutionId: string | null;
  targetInstitutionName: string | null;
  hasPhoto: boolean;
  photoUrl: string | null;
  eligibilityStatus: FoodEligibilityStatus;
  ineligibilityReasons: string[];
  eligibilityRuleChecks: FoodOfferRuleCheck[];
  offerStatus: FoodOfferStatus;
  acceptedInstitutionId: string | null;
  acceptedInstitutionName: string | null;
  acceptedQuantity: number;
  acceptedAt: string | null;
  pickupDetails: FoodOfferPickupDetails | null;
  pickupCoordination?: SafePickupCoordinationDto;
  rejectedByInstitutions: FoodOfferRejectionRecord[];
  receivedQuantity: number | null;
  receiptNotes?: string;
  receiptConfirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFoodOfferDraft {
  itemName: string;
  foodCategory: FoodCategory;
  quantity: number;
  unit: QuantityUnit;
  description: string;
  preparedAt?: string;
  availableUntil: string;
  storageType: FoodStorageType;
  storageTemperatureCelsius?: number;
  sealedPackaging: boolean;
  markedUnsafe: boolean;
  pickupAddress?: string;
  pickupWindowLabel?: string;
  preferredDeliveryMethod: FoodOfferDeliveryMethod;
  targetNeedId?: string;
  targetNeedItemId?: string;
  targetInstitutionId?: string;
  saveAsDraft?: boolean;
  photoFile?: File | null;
  idempotencyKey?: string;
}

export interface MatchingNeedEvaluation {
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

export interface MatchingInstitutionNeed {
  id: string;
  targetNeedId?: string;
  targetNeedItemId?: string | null;
  itemId?: string;
  institutionId: string;
  institutionName: string;
  institutionType: InstitutionCategory;
  city: string;
  area: string;
  address: string;
  distanceKm?: number | null;
  distanceLabel?: string;
  title: string;
  itemName: string;
  category: string;
  description: string;
  quantityRequired: number;
  fulfilledQuantity?: number;
  reservedQuantity?: number;
  unallocatedRemaining: number;
  unit: string;
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  requiredByDate: string;
  requestAudience?: 'ANY_ELIGIBLE_RESTAURANT' | 'SPECIFIC_RESTAURANT' | null;
  isDirectRequestToMe?: boolean;
  institutionDescription?: string;
  residentCapacity?: number | null;
  matchEvaluation?: MatchingNeedEvaluation;
}

