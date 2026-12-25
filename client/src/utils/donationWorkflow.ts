import type { SafePickupCoordinationDto } from '../types/pickup';

export type DonationWorkflowStage =
  | 'CONTRIBUTION_SUBMITTED'
  | 'CONTRIBUTION_ACCEPTED'
  | 'PICKUP_PROPOSED'
  | 'PICKUP_CHANGES_REQUESTED'
  | 'PICKUP_CONFIRMED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'RECEIPT_CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED';

export function deriveDonationWorkflowStage(
  status: string,
  pickupCoordination?: SafePickupCoordinationDto | null
): DonationWorkflowStage {
  const upper = (status || 'SUBMITTED').toUpperCase();
  const coordStatus = (pickupCoordination?.status || '').toUpperCase();

  if (upper === 'REJECTED') return 'REJECTED';
  if (upper === 'CANCELLED') return 'CANCELLED';
  if (
    upper === 'RECEIPT_CONFIRMED' ||
    upper === 'RECEIVED' ||
    coordStatus === 'COMPLETED'
  ) {
    return 'RECEIPT_CONFIRMED';
  }
  if (upper === 'DELIVERED' || coordStatus === 'DELIVERED') {
    return 'DELIVERED';
  }
  if (
    coordStatus === 'PICKED_UP' ||
    coordStatus === 'OUT_FOR_DELIVERY' ||
    upper === 'IN_TRANSIT'
  ) {
    return 'PICKED_UP';
  }
  if (
    coordStatus === 'CONFIRMED' ||
    coordStatus === 'ACCEPTED' ||
    coordStatus === 'PICKUP_INITIATED' ||
    coordStatus === 'PICKUP_IN_PROGRESS'
  ) {
    return 'PICKUP_CONFIRMED';
  }
  if (coordStatus === 'PROPOSED' || coordStatus === 'RESCHEDULE_REQUESTED') {
    return 'PICKUP_PROPOSED';
  }
  if (coordStatus === 'REJECTED') {
    return 'PICKUP_CHANGES_REQUESTED';
  }
  if (upper === 'ACCEPTED' || upper === 'PICKUP_ARRANGED') {
    return 'CONTRIBUTION_ACCEPTED';
  }
  return 'CONTRIBUTION_SUBMITTED';
}

export function getDonationWorkflowMeta(
  stage: DonationWorkflowStage,
  viewer: 'INSTITUTION' | 'DONOR'
): { label: string; badgeClass: string } {
  switch (stage) {
    case 'CONTRIBUTION_SUBMITTED':
      return {
        label: viewer === 'INSTITUTION' ? 'Pending Acceptance' : 'Submitted',
        badgeClass: 'border-[#B85F38]/45 bg-[#F2D9C9] text-[#B85F38]',
      };
    case 'CONTRIBUTION_ACCEPTED':
      return {
        label: 'Accepted',
        badgeClass: 'border-[#B85F38]/40 bg-[#FCF4EE] text-[#3A2016]',
      };
    case 'PICKUP_PROPOSED':
      return {
        label: 'Pickup Proposed',
        badgeClass:
          'border-[var(--hridaya-warning-border)] bg-[var(--hridaya-warning-bg)] text-[var(--hridaya-warning-text)]',
      };
    case 'PICKUP_CHANGES_REQUESTED':
      return {
        label: 'Pickup Changes Requested',
        badgeClass:
          'border-[var(--hridaya-warning-border)] bg-[var(--hridaya-warning-bg)] text-[var(--hridaya-warning-text)]',
      };
    case 'PICKUP_CONFIRMED':
      return {
        label: 'Pickup Confirmed',
        badgeClass:
          'border-[var(--hridaya-success-border)] bg-[var(--hridaya-success-bg)] text-[var(--hridaya-success-text)]',
      };
    case 'PICKED_UP':
      return {
        label: 'Picked Up',
        badgeClass: 'border-[#C26A3F]/50 bg-[#E9B68F]/45 text-[#3A2016]',
      };
    case 'DELIVERED':
      return {
        label: 'Delivered',
        badgeClass: 'border-[#3A2016]/35 bg-[#E9B68F]/70 text-[#2B1A12]',
      };
    case 'RECEIPT_CONFIRMED':
      return {
        label:
          viewer === 'INSTITUTION'
            ? 'Completed · Receipt Confirmed'
            : 'Completed',
        badgeClass: 'border-[#3A2016]/35 bg-[#3A2016] text-[#FCF4EE]',
      };
    case 'REJECTED':
      return {
        label: viewer === 'INSTITUTION' ? 'Rejected' : 'Declined',
        badgeClass: 'border-[#A8382A]/35 bg-[#F9E3DF] text-[#8E2A1E]',
      };
    case 'CANCELLED':
    default:
      return {
        label: 'Cancelled',
        badgeClass: 'border-[#D9BFA9] bg-[#EFE3DA] text-[#6E5043]',
      };
  }
}
