import type { SafePickupCoordinationDto } from '../../types/pickup';

export type DonorWorkspaceTab =
  | 'home'
  | 'explore'
  | 'community'
  | 'giving'
  | 'profile';

export type NeedUrgency = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type InstitutionType = 'ORPHANAGE' | 'OLD_AGE_HOME';

export type CommunityRole = 'CREATOR' | 'ADMIN' | 'MEMBER';

export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'REMOVED';

export type DonationKind = 'NEED_FULFILMENT' | 'DIRECT_OFFER';

export type DirectOfferCategory =
  | 'FOOD'
  | 'CLOTHING'
  | 'EDUCATION'
  | 'HYGIENE'
  | 'GROCERIES'
  | 'MEDICINE'
  | 'ESSENTIALS'
  | 'OTHER';

export type DirectOfferUnit =
  | 'kg'
  | 'litres'
  | 'packets'
  | 'meals'
  | 'sets'
  | 'pieces'
  | 'boxes'
  | 'kits'
  | 'units';

export type DonationContributionType = 'INDIVIDUAL' | 'COMMUNITY';

export type ContributionStepStatus =
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PICKUP_ARRANGED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'RECEIPT_CONFIRMED'
  | 'RECEIVED'
  | 'CANCELLED';

export type DeliveryMethod = 'DELIVER_BY_DONOR' | 'PICKUP_BY_INSTITUTION';

export type OccasionCategory =
  | 'BIRTHDAY'
  | 'ANNIVERSARY'
  | 'FESTIVAL'
  | 'SPECIAL_EVENT'
  | 'REMEMBRANCE'
  | 'OTHER';

export type OccasionRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface VerifiedInstitutionPreview {
  id: string;
  name: string;
  institutionType: InstitutionType;
  area: string;
  city: string;
  residentLabel: string;
  distanceKm?: number | null;
  distanceLabel?: string;
  distanceAccuracy?: 'EXACT' | 'APPROXIMATE' | null;
  locationAttribution?: string | null;
  location?: { latitude: number; longitude: number } | null;
  needsSummary: string[];
  verified: boolean;
}

export type NearbyRadiusKm = 5 | 10 | 25 | 50;

export type NearbySearchMode = 'COORDINATES' | 'LOCALITY';

export interface NearbyInstitutionsQuery {
  lat?: number;
  lng?: number;
  radiusKm?: NearbyRadiusKm;
  institutionType?: InstitutionType;
  search?: string;
}

export interface NearbyInstitutionItem {
  id: string;
  name: string;
  institutionType: InstitutionType;
  area: string;
  city: string;
  district: string;
  state: string;
  distanceKm: number | null;
  distanceLabel: string;
  distanceAccuracy: 'EXACT' | 'APPROXIMATE' | null;
  locationAttribution?: string | null;
  location: { latitude: number; longitude: number } | null;
  verified: boolean;
  openNeedsCount: number;
  openNeeds: DonorNeedPreview[];
}

export interface NearbyInstitutionsResponse {
  donorLocation: { latitude: number; longitude: number } | null;
  radiusKm: NearbyRadiusKm;
  searchMode: NearbySearchMode;
  searchQuery: string | null;
  institutions: NearbyInstitutionItem[];
}

export interface DonorNeedRequestItemPreview {
  id: string;
  itemName: string;
  category: string;
  description: string;
  quantityRequired: number;
  reservedQuantity: number;
  fulfilledQuantity: number;
  remainingQuantity: number;
  availableQuantity: number;
  unit: string;
  status: string;
}

export interface DonorNeedPreview {
  id: string;
  title: string;
  category: string;
  institutionId: string;
  institutionName: string;
  institutionType: InstitutionType;
  city: string;
  area: string;
  distanceKm?: number | null;
  distanceLabel?: string;
  distanceAccuracy?: 'EXACT' | 'APPROXIMATE' | null;
  locationAttribution?: string | null;
  description: string;
  urgency: NeedUrgency;
  unit: string;
  requiredQuantity: number;
  remainingQuantity: number;
  isMultiItem?: boolean;
  items?: DonorNeedRequestItemPreview[];
  requiredByDate?: string;
  deadlineTimezone?: string;
  status?: 'OPEN' | 'FULFILLED' | 'EXPIRED';
  occasionTag?: string;
  occasionType?: string;
}

export interface CommunityMemberPreview {
  id: string;
  name: string;
  role: CommunityRole;
  status: MembershipStatus;
  joinedAt?: string;
  joinedAtLabel: string;
}

export interface CommunityActivityPreview {
  id: string;
  actorName: string;
  summary: string;
  timestampLabel: string;
}

export interface DonorCommunityPreview {
  id: string;
  name: string;
  area: string;
  city: string;
  description: string;
  creatorId?: string;
  creatorName: string;
  activeMemberCount: number;
  activeDriveCount: number;
  currentUserRole?: CommunityRole;
  currentUserStatus?: MembershipStatus;
  members: CommunityMemberPreview[];
  activities: CommunityActivityPreview[];
}

export interface CommunityDrivePreview {
  id: string;
  title: string;
  communityId: string;
  communityName: string;
  description: string;
  collectionPeriod: string;
  collectionLocation: string;
  itemCategories: string[];
  additionalNotes?: string;
  targetInstitutionId: string;
  targetInstitutionName: string;
  collectedItems: number;
  targetItems: number;
  status: 'ONGOING' | 'PICKUP_SCHEDULED' | 'COMPLETED';
  pickupScheduleLabel?: string;
}

export interface DonorDonationPreview {
  id: string;
  donationKind?: DonationKind;
  donorId?: string;
  needId: string;
  needItemId?: string;
  needTitle: string;
  itemName?: string;
  category: string;
  description?: string;
  institutionId?: string;
  institutionName: string;
  institutionAddress: string;
  quantity: number;
  receivedQuantity?: number;
  receiptConfirmedAt?: string;
  unit: string;
  contributionType: DonationContributionType;
  donationType?: DonationContributionType;
  actualDonorName: string;
  communityId?: string;
  communityName?: string;
  status: ContributionStepStatus;
  method: DeliveryMethod;
  preferredDeliveryMethod?: DeliveryMethod;
  scheduledDateLabel: string;
  scheduledTimeSlot?: string;
  submittedAtLabel: string;
  receivedAtLabel?: string;
  receiptRemarks?: string;
  rejectionReason?: string | null;
  note?: string;
  hasPhoto?: boolean;
  photoUrl?: string;
  pickupCoordination?: SafePickupCoordinationDto;
}

export interface OccasionScheduleItem {
  id: string;
  time: string;
  activity: string;
}

export interface SpecialOccasionRequestPreview {
  id: string;
  occasionCategory: OccasionCategory;
  title: string;
  occasionDate: string;
  description: string;
  contributionTypes: string[];
  proposedActivities: string[];
  itinerary: OccasionScheduleItem[];
  institutionId: string;
  institutionName: string;
  status: OccasionRequestStatus;
  submittedAtLabel: string;
  institutionRemarks?: string;
}

export type SubmitDonationDraft =
  | {
      donationKind?: 'NEED_FULFILMENT';
      needId: string;
      needItemId?: string;
      unit?: string;
      quantity: number;
      preferredDeliveryMethod?: DeliveryMethod;
      contributionType: DonationContributionType;
      communityId?: string;
      note?: string;
      idempotencyKey?: string;
    }
  | {
      donationKind: 'DIRECT_OFFER';
      institutionId: string;
      itemName: string;
      category: DirectOfferCategory;
      quantity: number;
      unit: DirectOfferUnit;
      description: string;
      preferredDeliveryMethod: DeliveryMethod;
      contributionType: DonationContributionType;
      communityId?: string;
      note?: string;
      photoFile?: File | null;
      idempotencyKey?: string;
    };

export interface DeliveryScheduleDraft {
  donationId: string;
  method: DeliveryMethod;
  scheduledDate: string;
  scheduledTimeSlot: string;
}

export interface CreateCommunityDraft {
  name: string;
  area: string;
  city: string;
  description: string;
}

export interface CreateDriveDraft {
  title: string;
  communityId: string;
  description: string;
  collectionPeriod: string;
  collectionLocation: string;
  itemCategories: string[];
  additionalNotes?: string;
  targetInstitutionId: string;
  targetItems: number;
}

export interface CreateOccasionDraft {
  occasionCategory: OccasionCategory;
  title: string;
  occasionDate: string;
  description: string;
  contributionTypes: string[];
  proposedActivities: string[];
  itinerary: OccasionScheduleItem[];
  institutionId: string;
}

export interface DonorOnboardingProfile {
  name: string;
  dob: string;
  phone: string;
  aadhaarMasked: string;
  documentFileName: string;
  documentFileSizeLabel: string;
  address: string;
  submittedAtLabel: string;
}

export interface SaveOnboardingPayload {
  name: string;
  dob: string;
  phone: string;
  aadhaarNumber: string;
  documentFileName: string;
  documentMimeType: string;
  documentSizeBytes: number;
  address: string;
}

export interface DonorOnboardingState {
  resolved: boolean;
  skipped: boolean;
  profile?: DonorOnboardingProfile;
}
