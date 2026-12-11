import type { SafePickupCoordinationDto } from '../../services/pickupCoordination.service';

export const DONATION_KINDS = ['NEED_FULFILMENT', 'DIRECT_OFFER'] as const;
export type DonationKind = (typeof DONATION_KINDS)[number];

export const CONTRIBUTION_SOURCE_TYPES = [
  'INDIVIDUAL',
  'COMMUNITY',
  'RESTAURANT',
] as const;
export type ContributionSourceType = (typeof CONTRIBUTION_SOURCE_TYPES)[number];

export const CONTRIBUTION_STATUSES = [
  'SUBMITTED',
  'ACCEPTED',
  'REJECTED',
  'PICKUP_ARRANGED',
  'DELIVERED',
  'RECEIPT_CONFIRMED',
  'CANCELLED',
] as const;
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

export const CONTRIBUTION_FILTER_GROUPS = [
  'ALL',
  'PENDING_REVIEW',
  'ACCEPTED',
  'REJECTED',
  'IN_FULFILMENT',
  'COMPLETED',
] as const;
export type ContributionFilterGroup = (typeof CONTRIBUTION_FILTER_GROUPS)[number];

export interface SafePickupDetailsDto {
  method: string | null;
  scheduledDate: string | null;
  timeWindow: string | null;
  notes: string | null;
}

export interface SafeContributionDto {
  id: string;
  donationKind: DonationKind;
  institutionId: string;
  needId: string | null;
  needItemId: string | null;
  needTitle: string;
  itemName: string;
  category: string | null;
  description: string | null;
  preferredDeliveryMethod: string | null;
  donorName: string;
  communityId: string | null;
  communityName: string | null;
  sourceType: ContributionSourceType;
  quantity: number;
  unit: string;
  status: ContributionStatus;
  acceptedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  pickupDetails: SafePickupDetailsDto | null;
  pickupCoordination: SafePickupCoordinationDto | null;
  deliveredAt: string | null;
  receivedQuantity: number | null;
  receiptConfirmedAt: string | null;
  receiptNotes: string | null;
  hasPhoto: boolean;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContributionCountsDto {
  all: number;
  pendingReview: number;
  accepted: number;
  rejected: number;
  inFulfilment: number;
  completed: number;
}

export interface InstitutionContributionListResponseDto {
  contributions: SafeContributionDto[];
  counts: ContributionCountsDto;
}

export interface LinkedNeedSnapshotDto {
  id: string;
  title: string;
  category: string;
  itemName: string;
  quantityRequired: number;
  fulfilledQuantity: number;
  reservedQuantity: number;
  remainingQuantity: number;
  unit: string;
  status: string;
}

export interface InstitutionContributionDetailResponseDto {
  contribution: SafeContributionDto;
  linkedNeed: LinkedNeedSnapshotDto | null;
}

export interface ListContributionsFilterInput {
  statusGroup?: ContributionFilterGroup;
  source?: ContributionSourceType;
  donationKind?: DonationKind;
}

export interface RejectContributionInput {
  rejectionReason: string;
}

export interface RecordDeliveryInput {
  method?: string;
  notes?: string;
}

export interface ConfirmReceiptInput {
  receivedQuantity: number;
  receiptNotes?: string;
}

export interface InstitutionHistoryEventDto {
  id: string;
  requestId: string | null;
  itemId?: string | null;
  itemName?: string | null;
  contributionId?: string | null;
  offerId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  fromStatus?: string | null;
  toStatus?: string | null;
  eventType:
    | 'INSTITUTION_SUBMITTED'
    | 'INSTITUTION_VERIFIED'
    | 'NEED_CREATED'
    | 'NEED_FULFILLED'
    | 'NEED_EXPIRED'
    | 'NEED_CLOSED'
    | 'CONTRIBUTION_SUBMITTED'
    | 'CONTRIBUTION_ACCEPTED'
    | 'CONTRIBUTION_REJECTED'
    | 'PICKUP_PROPOSED'
    | 'PICKUP_ACCEPTED'
    | 'PICKUP_REJECTED'
    | 'CONTRIBUTION_DELIVERED'
    | 'RECEIPT_CONFIRMED'
    | 'FOOD_OFFER_ACCEPTED'
    | 'FOOD_OFFER_CANCELLED'
    | 'FOOD_OFFER_RECEIPT_CONFIRMED';
  title: string;
  description: string;
  occurredAt: string;
  referenceId: string;
  referenceType: 'INSTITUTION' | 'NEED' | 'CONTRIBUTION' | 'FOOD_OFFER';
}

export type RequestHistoryClassification = 'ACTIVE' | 'INACTIVE' | 'DIRECT';

export interface InstitutionRequestHistoryGroupDto {
  requestId: string;
  title: string;
  category: string;
  status: string;
  classification: RequestHistoryClassification;
  isActive: boolean;
  isMultiItem: boolean;
  createdAt: string | null;
  requiredByDate: string | null;
  closedAt: string | null;
  expiredAt: string | null;
  closeReason: string | null;
  itemsSummary: Array<{
    id: string;
    itemName: string;
    category: string;
    quantityRequired: number;
    fulfilledQuantity: number;
    reservedQuantity: number;
    unit: string;
    status: string;
  }>;
  events: InstitutionHistoryEventDto[];
}

export interface InstitutionHistoryResponseDto {
  completedNeeds: LinkedNeedSnapshotDto[];
  finalizedContributions: SafeContributionDto[];
  timeline: InstitutionHistoryEventDto[];
  activeRequestHistories: InstitutionRequestHistoryGroupDto[];
  inactiveRequestHistories: InstitutionRequestHistoryGroupDto[];
  directOfferHistory: InstitutionRequestHistoryGroupDto | null;
  requestHistories: InstitutionRequestHistoryGroupDto[];
}
