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

export type DonationContributionType = 'INDIVIDUAL' | 'COMMUNITY';

export type ContributionStepStatus =
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'IN_TRANSIT'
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
  distanceKm: number;
  needsSummary: string[];
  verified: boolean;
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
  distanceKm: number;
  description: string;
  urgency: NeedUrgency;
  unit: string;
  requiredQuantity: number;
  remainingQuantity: number;
  occasionTag?: string;
  isDemoData?: boolean;
}

export interface CommunityMemberPreview {
  id: string;
  name: string;
  role: CommunityRole;
  status: MembershipStatus;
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
  creatorName: string;
  activeMemberCount: number;
  activeDriveCount: number;
  currentUserRole?: CommunityRole;
  currentUserStatus?: MembershipStatus;
  members: CommunityMemberPreview[];
  activities: CommunityActivityPreview[];
  isDemoData?: boolean;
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
  isDemoData?: boolean;
}

export interface DonorDonationPreview {
  id: string;
  needId: string;
  needTitle: string;
  category: string;
  institutionName: string;
  institutionAddress: string;
  quantity: number;
  unit: string;
  contributionType: DonationContributionType;
  actualDonorName: string;
  communityId?: string;
  communityName?: string;
  status: ContributionStepStatus;
  method: DeliveryMethod;
  scheduledDateLabel: string;
  scheduledTimeSlot?: string;
  submittedAtLabel: string;
  receivedAtLabel?: string;
  receiptRemarks?: string;
  note?: string;
  isDemoData?: boolean;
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
  isDemoData?: boolean;
}

export interface SubmitDonationDraft {
  needId: string;
  quantity: number;
  contributionType: DonationContributionType;
  communityId?: string;
  note?: string;
}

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
