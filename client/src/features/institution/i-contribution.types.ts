import type { SafePickupCoordinationDto } from '../../types/pickup';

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

export type ContributionFilterGroup =
  | 'ALL'
  | 'PENDING_REVIEW'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'IN_FULFILMENT'
  | 'COMPLETED';

export interface SafePickupDetails {
  method: string | null;
  scheduledDate: string | null;
  timeWindow: string | null;
  notes: string | null;
}

export interface InstitutionContribution {
  id: string;
  donationKind: DonationKind;
  institutionId: string;
  needId: string | null;
  needItemId?: string | null;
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
  pickupDetails: SafePickupDetails | null;
  pickupCoordination?: SafePickupCoordinationDto;
  deliveredAt: string | null;
  receivedQuantity: number | null;
  receiptConfirmedAt: string | null;
  receiptNotes: string | null;
  hasPhoto: boolean;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContributionCounts {
  all: number;
  pendingReview: number;
  accepted: number;
  rejected: number;
  inFulfilment: number;
  completed: number;
}

export interface InstitutionContributionListData {
  contributions: InstitutionContribution[];
  counts: ContributionCounts;
}

export interface LinkedNeedSnapshot {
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

export interface InstitutionContributionDetailData {
  contribution: InstitutionContribution;
  linkedNeed: LinkedNeedSnapshot | null;
}

export interface InstitutionHistoryEvent {
  id: string;
  eventType: string;
  title: string;
  description: string;
  occurredAt: string;
  referenceId: string;
  referenceType: 'INSTITUTION' | 'NEED' | 'CONTRIBUTION' | 'FOOD_OFFER';
  requestId?: string | null;
  itemId?: string | null;
  itemName?: string | null;
  contributionId?: string | null;
  offerId?: string | null;
  actorName?: string | null;
  fromStatus?: string | null;
  toStatus?: string | null;
  status?: string | null;
}

export type RequestHistoryClassification = 'ACTIVE' | 'INACTIVE' | 'DIRECT';

export interface InstitutionRequestHistoryGroup {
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
  itemsSummary?: Array<{
    id: string;
    itemName: string;
    category: string;
    quantityRequired: number;
    fulfilledQuantity: number;
    reservedQuantity: number;
    unit: string;
    status: string;
  }>;
  events: InstitutionHistoryEvent[];
}

export interface InstitutionHistoryData {
  completedNeeds: LinkedNeedSnapshot[];
  finalizedContributions: InstitutionContribution[];
  timeline: InstitutionHistoryEvent[];
  activeRequestHistories?: InstitutionRequestHistoryGroup[];
  inactiveRequestHistories?: InstitutionRequestHistoryGroup[];
  directOfferHistory?: InstitutionRequestHistoryGroup | null;
  requestHistories?: InstitutionRequestHistoryGroup[];
}

export const CONTRIBUTION_SOURCE_LABELS: Record<ContributionSourceType, string> = {
  INDIVIDUAL: 'Individual',
  COMMUNITY: 'Community',
  RESTAURANT: 'Restaurant',
};

export const CONTRIBUTION_STATUS_META: Record<
  ContributionStatus,
  { label: string; badgeClass: string }
> = {
  SUBMITTED: {
    label: 'Pending Review',
    badgeClass: 'border-[#B85F38]/45 bg-[#F2D9C9] text-[#B85F38]',
  },
  ACCEPTED: {
    label: 'Accepted',
    badgeClass: 'border-[#B85F38]/40 bg-[#FCF4EE] text-[#3A2016]',
  },
  REJECTED: {
    label: 'Rejected',
    badgeClass: 'border-[#A8382A]/35 bg-[#F9E3DF] text-[#8E2A1E]',
  },
  PICKUP_ARRANGED: {
    label: 'In Fulfilment · Pickup Arranged',
    badgeClass: 'border-[#C26A3F]/45 bg-[#E9B68F]/40 text-[#3A2016]',
  },
  DELIVERED: {
    label: 'In Fulfilment · Delivered',
    badgeClass: 'border-[#3A2016]/35 bg-[#E9B68F]/60 text-[#3A2016]',
  },
  RECEIPT_CONFIRMED: {
    label: 'Completed · Receipt Confirmed',
    badgeClass: 'border-[#3A2016]/35 bg-[#3A2016] text-[#FCF4EE]',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'border-[#D9BFA9] bg-[#EFE3DA] text-[#6E5043]',
  },
};

export function formatContributionDate(
  isoValue: string | null | undefined,
  includeTime = false
): string {
  if (!isoValue) {
    return 'Not recorded';
  }
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return isoValue;
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime
      ? { hour: '2-digit', minute: '2-digit' }
      : {}),
  }).format(parsed);
}
