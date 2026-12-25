import { Schema, Types } from 'mongoose';

export const PICKUP_COORDINATION_STATUSES = [
  'NOT_SCHEDULED',
  'PROPOSED',
  'ACCEPTED',
  'REJECTED',
  'RESCHEDULE_REQUESTED',
  'CONFIRMED',
  'PICKUP_INITIATED',
  'PICKUP_IN_PROGRESS',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'COMPLETED',
] as const;
export type PickupCoordinationStatus =
  (typeof PICKUP_COORDINATION_STATUSES)[number];

export const PICKUP_PARTICIPANT_ROLES = [
  'DONOR',
  'RESTAURANT',
  'INSTITUTION',
] as const;
export type PickupParticipantRole = (typeof PICKUP_PARTICIPANT_ROLES)[number];

export interface IPickupCoordinationProposal {
  proposalVersion: number;
  method: string;
  scheduledDate: string;
  scheduledTimeSlot: string;
  pickupLocation: string;
  instructions?: string | null;
  proposedByUserId: Types.ObjectId;
  proposedByRole: PickupParticipantRole;
  proposedAt: Date;
  respondedByUserId?: Types.ObjectId | null;
  respondedByRole?: PickupParticipantRole | null;
  respondedAt?: Date | null;
  responseStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED';
  rejectionReason?: string | null;
}

export interface IConfirmedPickupDetails {
  proposalVersion: number;
  method: string;
  scheduledDate: string;
  scheduledTimeSlot: string;
  pickupLocation: string;
  instructions?: string | null;
  confirmedAt: Date;
}

export type DeliveryOtpStatus = 'NONE' | 'SENT' | 'VERIFIED' | 'EXPIRED';

export interface IDeliveryVerification {
  travelConfirmedByUserId?: Types.ObjectId | null;
  travelConfirmedByRole?: PickupParticipantRole | null;
  travelConfirmedAt?: Date | null;
  travelAcknowledgementText?: string | null;
  otpStatus?: DeliveryOtpStatus | null;
  otpHash?: string | null;
  otpRequestedByUserId?: Types.ObjectId | null;
  otpRequestedByRole?: PickupParticipantRole | null;
  otpRecipientRole?: PickupParticipantRole | null;
  otpRequestedAt?: Date | null;
  otpExpiresAt?: Date | null;
  otpResendAvailableAt?: Date | null;
  otpSendCount?: number;
  otpSendWindowStart?: Date | null;
  otpAttemptCount?: number;
  otpVerifiedAt?: Date | null;
  otpVerifiedByUserId?: Types.ObjectId | null;
  otpVerifiedByRole?: PickupParticipantRole | null;
  finalAcknowledgementByUserId?: Types.ObjectId | null;
  finalAcknowledgementByRole?: PickupParticipantRole | null;
  finalAcknowledgementAt?: Date | null;
  finalAcknowledgementText?: string | null;
}

export interface IDigitalReceiptMetadata {
  receiptNumber: string;
  storageKey: string;
  storageDriver: 'GRIDFS' | 'LOCAL_PRIVATE';
  gridFsFileId?: string | null;
  mimeType: 'application/pdf';
  sizeBytes: number;
  generatedAt: Date;
}

export interface IPickupCoordination {
  status: PickupCoordinationStatus;
  currentVersion: number;
  activeProposal?: IPickupCoordinationProposal | null;
  confirmedDetails?: IConfirmedPickupDetails | null;
  history: IPickupCoordinationProposal[];
  pickedUpAt?: Date | null;
  deliveredAt?: Date | null;
  completedAt?: Date | null;
  deliveryVerification?: IDeliveryVerification | null;
  digitalReceipt?: IDigitalReceiptMetadata | null;
}

const proposalSchema = new Schema<IPickupCoordinationProposal>(
  {
    proposalVersion: { type: Number, required: true, min: 1 },
    method: { type: String, required: true, trim: true },
    scheduledDate: { type: String, required: true, trim: true },
    scheduledTimeSlot: { type: String, required: true, trim: true },
    pickupLocation: { type: String, required: true, trim: true },
    instructions: { type: String, trim: true, default: null },
    proposedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    proposedByRole: {
      type: String,
      enum: PICKUP_PARTICIPANT_ROLES,
      required: true,
    },
    proposedAt: { type: Date, required: true },
    respondedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    respondedByRole: {
      type: String,
      enum: [...PICKUP_PARTICIPANT_ROLES, null],
      default: null,
    },
    respondedAt: { type: Date, default: null },
    responseStatus: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'SUPERSEDED'],
      required: true,
      default: 'PENDING',
    },
    rejectionReason: { type: String, trim: true, default: null },
  },
  { _id: false }
);

const confirmedDetailsSchema = new Schema<IConfirmedPickupDetails>(
  {
    proposalVersion: { type: Number, required: true, min: 1 },
    method: { type: String, required: true, trim: true },
    scheduledDate: { type: String, required: true, trim: true },
    scheduledTimeSlot: { type: String, required: true, trim: true },
    pickupLocation: { type: String, required: true, trim: true },
    instructions: { type: String, trim: true, default: null },
    confirmedAt: { type: Date, required: true },
  },
  { _id: false }
);

const deliveryVerificationSchema = new Schema<IDeliveryVerification>(
  {
    travelConfirmedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    travelConfirmedByRole: {
      type: String,
      enum: [...PICKUP_PARTICIPANT_ROLES, null],
      default: null,
    },
    travelConfirmedAt: { type: Date, default: null },
    travelAcknowledgementText: { type: String, trim: true, default: null },
    otpStatus: {
      type: String,
      enum: ['NONE', 'SENT', 'VERIFIED', 'EXPIRED', null],
      default: 'NONE',
    },
    otpHash: { type: String, select: false, default: null },
    otpRequestedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    otpRequestedByRole: {
      type: String,
      enum: [...PICKUP_PARTICIPANT_ROLES, null],
      default: null,
    },
    otpRecipientRole: {
      type: String,
      enum: [...PICKUP_PARTICIPANT_ROLES, null],
      default: null,
    },
    otpRequestedAt: { type: Date, default: null },
    otpExpiresAt: { type: Date, default: null },
    otpResendAvailableAt: { type: Date, default: null },
    otpSendCount: { type: Number, default: 0, min: 0 },
    otpSendWindowStart: { type: Date, default: null },
    otpAttemptCount: { type: Number, default: 0, min: 0 },
    otpVerifiedAt: { type: Date, default: null },
    otpVerifiedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    otpVerifiedByRole: {
      type: String,
      enum: [...PICKUP_PARTICIPANT_ROLES, null],
      default: null,
    },
    finalAcknowledgementByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    finalAcknowledgementByRole: {
      type: String,
      enum: [...PICKUP_PARTICIPANT_ROLES, null],
      default: null,
    },
    finalAcknowledgementAt: { type: Date, default: null },
    finalAcknowledgementText: { type: String, trim: true, default: null },
  },
  { _id: false }
);

const digitalReceiptSchema = new Schema<IDigitalReceiptMetadata>(
  {
    receiptNumber: { type: String, required: true, trim: true },
    storageKey: { type: String, required: true, trim: true },
    storageDriver: { type: String, enum: ['GRIDFS', 'LOCAL_PRIVATE'], required: true },
    gridFsFileId: { type: String, trim: true, default: null },
    mimeType: { type: String, enum: ['application/pdf'], required: true, default: 'application/pdf' },
    sizeBytes: { type: Number, required: true, min: 1 },
    generatedAt: { type: Date, required: true },
  },
  { _id: false }
);

export const pickupCoordinationSchema = new Schema<IPickupCoordination>(
  {
    status: {
      type: String,
      enum: PICKUP_COORDINATION_STATUSES,
      required: true,
      default: 'NOT_SCHEDULED',
    },
    currentVersion: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    activeProposal: {
      type: proposalSchema,
      default: null,
    },
    confirmedDetails: {
      type: confirmedDetailsSchema,
      default: null,
    },
    history: {
      type: [proposalSchema],
      default: [],
    },
    pickedUpAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    deliveryVerification: { type: deliveryVerificationSchema, default: null },
    digitalReceipt: { type: digitalReceiptSchema, default: null },
  },
  { _id: false }
);
