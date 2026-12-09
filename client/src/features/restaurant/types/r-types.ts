export type InstitutionCategory = 'ORPHANAGE' | 'OLD_AGE_HOME';

export type FoodCategory = 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';

export type UrgencyLevel = 'URGENT' | 'HIGH' | 'MEDIUM';

export type FoodPreference = 'Vegetarian' | 'Vegan' | 'Vegetarian & Non-Vegetarian';

export type QuantityUnit = 'Meals' | 'Kg' | 'Packs';

export type DonationStatus =
  | 'PENDING_APPROVAL'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'COMPLETED';

export type DonationFilterTab = 'ALL' | 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type ExploreQuickFilter = 'NEARBY' | 'URGENT' | 'DATE';

export type DeliveryMethod = 'INSTITUTION_PICKUP' | 'WE_DELIVER';

export type TimelineStepState = 'completed' | 'current' | 'upcoming';

export interface RestaurantInstitution {
  id: string;
  name: string;
  category: InstitutionCategory;
  categoryLabel: string;
  verified: boolean;
  distanceKm: number;
  about: string;
  residentsLabel: string;
  establishedYear: number;
  address: string;
  coverVariant: 'orphanage' | 'old-age-home' | 'care-center';
  galleryItems: Array<{ id: string; title: string; caption: string }>;
}

export interface FoodRequestItem {
  id: string;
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
  remainingQuantity: number;
  unit: QuantityUnit;
  distanceKm: number;
  urgency: UrgencyLevel;
  needByLabel: string;
  needByIso: string;
  foodPreference: FoodPreference;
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
  statusLabel: string;
  submittedAtLabel: string;
  isDemo: true;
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
