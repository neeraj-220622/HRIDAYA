export type PickupTargetType = 'donation' | 'food-offer';
export type PickupParticipantRole = 'DONOR' | 'RESTAURANT' | 'INSTITUTION';
export type PickupHandoverStage = 'PICKUP_IN_PROGRESS' | 'PICKED_UP' | 'DELIVERED';

export type PickupCoordinationStatus =
  | 'NOT_SCHEDULED'
  | 'PROPOSED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'RESCHEDULE_REQUESTED'
  | 'CONFIRMED'
  | 'PICKUP_IN_PROGRESS'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'COMPLETED';

export interface SafePickupProposalDto {
  proposalVersion: number;
  method: string;
  scheduledDate: string;
  scheduledTimeSlot: string;
  pickupLocation: string;
  instructions: string | null;
  proposedByUserId: string;
  proposedByRole: PickupParticipantRole;
  proposedAt: string;
  respondedByUserId: string | null;
  respondedByRole: PickupParticipantRole | null;
  respondedAt: string | null;
  responseStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED';
  rejectionReason: string | null;
}

export interface SafePickupCoordinationDto {
  targetType: PickupTargetType;
  targetId: string;
  recordStatus: string;
  status: PickupCoordinationStatus;
  currentVersion: number;
  awaitingResponseFrom: PickupParticipantRole | null;
  activeProposal: SafePickupProposalDto | null;
  confirmedDetails: {
    proposalVersion: number;
    method: string;
    scheduledDate: string;
    scheduledTimeSlot: string;
    pickupLocation: string;
    instructions: string | null;
    confirmedAt: string;
  } | null;
  history: SafePickupProposalDto[];
  pickedUpAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
}
