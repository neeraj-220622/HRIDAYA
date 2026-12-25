export type PickupTargetType = 'donation' | 'food-offer';
export type PickupParticipantRole = 'DONOR' | 'RESTAURANT' | 'INSTITUTION';
export type CanonicalFulfillmentMethod = 'INSTITUTION_PICKUP' | 'SELF_DELIVERY';
export type PickupHandoverStage =
  | 'PICKUP_INITIATED'
  | 'PICKUP_IN_PROGRESS'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED';

export type PickupCoordinationStatus =
  | 'NOT_SCHEDULED'
  | 'PROPOSED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'RESCHEDULE_REQUESTED'
  | 'CONFIRMED'
  | 'PICKUP_INITIATED'
  | 'PICKUP_IN_PROGRESS'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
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

export interface SafeDeliveryVerificationDto {
  travelConfirmedAt: string | null;
  travelConfirmedByRole: PickupParticipantRole | null;
  travelAcknowledgementText: string | null;
  otpStatus: 'NONE' | 'SENT' | 'VERIFIED' | 'EXPIRED';
  otpRecipientRole: PickupParticipantRole | null;
  otpRequestedAt: string | null;
  otpExpiresAt: string | null;
  otpResendAvailableAt: string | null;
  otpAttemptCount: number;
  otpVerifiedAt: string | null;
  finalAcknowledgementAt: string | null;
  finalAcknowledgementByRole: PickupParticipantRole | null;
  finalAcknowledgementText: string | null;
}

export interface SafeDigitalReceiptDto {
  receiptNumber: string;
  generatedAt: string;
  sizeBytes: number;
  available: boolean;
}

export interface SafePickupCoordinationDto {
  targetType: PickupTargetType;
  targetId: string;
  recordStatus: string;
  fulfillmentMethod?: CanonicalFulfillmentMethod;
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
  deliveryVerification?: SafeDeliveryVerificationDto | null;
  digitalReceipt?: SafeDigitalReceiptDto | null;
}
