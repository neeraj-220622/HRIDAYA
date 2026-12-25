import { HydratedDocument, Schema, Types, model } from 'mongoose';
import {
  type IPickupCoordination,
  pickupCoordinationSchema,
} from './pickupCoordination.subschema';

export const DONATION_KINDS = ['NEED_FULFILMENT', 'DIRECT_OFFER'] as const;
export type DonationKind = (typeof DONATION_KINDS)[number];

export const DIRECT_OFFER_CATEGORIES = [
  'FOOD',
  'CLOTHING',
  'EDUCATION',
  'HYGIENE',
  'GROCERIES',
  'MEDICINE',
  'ESSENTIALS',
  'OTHER',
] as const;
export type DirectOfferCategory = (typeof DIRECT_OFFER_CATEGORIES)[number];

export const DONOR_CONTRIBUTION_TYPES = ['INDIVIDUAL', 'COMMUNITY'] as const;
export type DonorContributionType = (typeof DONOR_CONTRIBUTION_TYPES)[number];

export const CONTRIBUTION_SOURCE_TYPES = [
  'INDIVIDUAL',
  'COMMUNITY',
  'RESTAURANT',
] as const;
export type ContributionSourceType = (typeof CONTRIBUTION_SOURCE_TYPES)[number];

export const DONOR_DELIVERY_METHODS = [
  'DELIVER_BY_DONOR',
  'PICKUP_BY_INSTITUTION',
] as const;
export type DonorDeliveryMethod = (typeof DONOR_DELIVERY_METHODS)[number];

export const CANONICAL_DONATION_STATUSES = [
  'SUBMITTED',
  'ACCEPTED',
  'REJECTED',
  'PICKUP_ARRANGED',
  'IN_TRANSIT',
  'DELIVERED',
  'RECEIPT_CONFIRMED',
  'RECEIVED',
  'CANCELLED',
] as const;
export type CanonicalDonationStatus =
  (typeof CANONICAL_DONATION_STATUSES)[number];

export const DONATION_PICKUP_METHODS = [
  'DELIVER_BY_DONOR',
  'PICKUP_BY_INSTITUTION',
  'DELIVERY',
  'PICKUP',
  'RESTAURANT_DELIVERY',
] as const;
export type DonationPickupMethod = (typeof DONATION_PICKUP_METHODS)[number];

export interface IDonationPickupDetails {
  method?: string | null;
  scheduledDate?: Date | string | null;
  timeWindow?: string | null;
  notes?: string | null;
}

export interface IDonationPhotoDocument {
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IUtilisationReservation {
  reportId: Types.ObjectId;
  reservationId: string;
  quantity: number;
  status: 'RESERVED' | 'CONSUMED' | 'RELEASED';
  createdAt: Date;
}

export interface IDonation {
  donationKind: DonationKind;
  donorId: Types.ObjectId;
  donorName: string;
  actualDonorName: string;
  institutionId: Types.ObjectId;
  institutionName: string;
  institutionAddress: string;
  needId?: Types.ObjectId | null;
  needItemId?: Types.ObjectId | null;
  needTitle: string;
  itemName?: string | null;
  category: string;
  description?: string | null;
  sourceType: ContributionSourceType;
  contributionType: ContributionSourceType;
  communityId?: Types.ObjectId | null;
  communityName?: string | null;
  foodOfferId?: Types.ObjectId | null;
  quantity: number;
  unit: string;
  status: CanonicalDonationStatus;
  method: DonationPickupMethod;
  preferredDeliveryMethod?: DonorDeliveryMethod | null;
  scheduledDateLabel: string;
  scheduledTimeSlot?: string | null;
  submittedAtLabel: string;
  pickupDetails?: IDonationPickupDetails | null;
  pickupCoordination?: IPickupCoordination | null;
  photoDocument?: IDonationPhotoDocument | null;
  idempotencyKey?: string | null;
  acceptedAt?: Date | null;
  rejectedAt?: Date | null;
  rejectionReason?: string | null;
  reviewedByUserId?: Types.ObjectId | null;
  deliveredAt?: Date | null;
  receivedQuantity?: number | null;
  /** Derived accounting counters; receivedQuantity remains the capacity source. */
  utilisationReservedQuantity?: number;
  utilisationConsumedQuantity?: number;
  utilisationReservations?: IUtilisationReservation[];
  receiptConfirmedAt?: Date | null;
  receiptConfirmedByUserId?: Types.ObjectId | null;
  receivedAtLabel?: string | null;
  receiptNotes?: string | null;
  receiptRemarks?: string | null;
  note?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type DonationDocument = HydratedDocument<IDonation>;

const pickupDetailsSchema = new Schema<IDonationPickupDetails>(
  {
    method: { type: String, trim: true, default: null },
    scheduledDate: { type: Schema.Types.Mixed, default: null },
    timeWindow: { type: String, trim: true, default: null },
    notes: { type: String, trim: true, default: null },
  },
  { _id: false }
);

const donationPhotoSchema = new Schema<IDonationPhotoDocument>(
  {
    storageKey: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const utilisationReservationSchema = new Schema<IUtilisationReservation>(
  {
    reportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', required: true },
    reservationId: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.01 },
    status: { type: String, enum: ['RESERVED', 'CONSUMED', 'RELEASED'], required: true },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const donationSchema = new Schema<IDonation>(
  {
    donationKind: {
      type: String,
      required: true,
      enum: DONATION_KINDS,
      default: 'NEED_FULFILMENT',
      index: true,
    },
    donorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    donorName: {
      type: String,
      required: true,
      trim: true,
    },
    actualDonorName: {
      type: String,
      required: true,
      trim: true,
    },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
    },
    institutionName: {
      type: String,
      required: true,
      trim: true,
    },
    institutionAddress: {
      type: String,
      required: true,
      trim: true,
    },
    needId: {
      type: Schema.Types.ObjectId,
      ref: 'Need',
      default: null,
    },
    needItemId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    needTitle: {
      type: String,
      required: true,
      trim: true,
    },
    itemName: {
      type: String,
      trim: true,
      default: null,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: null,
    },
    sourceType: {
      type: String,
      required: true,
      enum: CONTRIBUTION_SOURCE_TYPES,
    },
    contributionType: {
      type: String,
      required: true,
      enum: CONTRIBUTION_SOURCE_TYPES,
    },
    communityId: {
      type: Schema.Types.ObjectId,
      ref: 'DonorCommunity',
      default: null,
      index: true,
    },
    communityName: {
      type: String,
      trim: true,
      default: null,
    },
    foodOfferId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: CANONICAL_DONATION_STATUSES,
      default: 'SUBMITTED',
    },
    method: {
      type: String,
      required: true,
      enum: DONATION_PICKUP_METHODS,
      default: 'DELIVER_BY_DONOR',
    },
    preferredDeliveryMethod: {
      type: String,
      enum: [...DONOR_DELIVERY_METHODS, null],
      default: null,
    },
    scheduledDateLabel: {
      type: String,
      required: true,
      trim: true,
      default: 'Not scheduled yet',
    },
    scheduledTimeSlot: {
      type: String,
      trim: true,
      default: null,
    },
    submittedAtLabel: {
      type: String,
      required: true,
      trim: true,
    },
    pickupDetails: {
      type: pickupDetailsSchema,
      default: null,
    },
    pickupCoordination: {
      type: pickupCoordinationSchema,
      default: null,
    },
    photoDocument: {
      type: donationPhotoSchema,
      default: null,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    acceptedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: null },
    reviewedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    deliveredAt: { type: Date, default: null },
    receivedQuantity: { type: Number, default: null },
    utilisationReservedQuantity: { type: Number, min: 0, default: 0 },
    utilisationConsumedQuantity: { type: Number, min: 0, default: 0 },
    utilisationReservations: { type: [utilisationReservationSchema], default: [] },
    receiptConfirmedAt: { type: Date, default: null },
    receiptConfirmedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    receivedAtLabel: { type: String, trim: true, default: null },
    receiptNotes: { type: String, trim: true, default: null },
    receiptRemarks: { type: String, trim: true, default: null },
    note: { type: String, trim: true, default: null },
  },
  {
    collection: 'donations',
    timestamps: true,
  }
);

donationSchema.index({ donorId: 1, createdAt: -1 });
donationSchema.index({ communityId: 1, sourceType: 1, createdAt: -1 });
donationSchema.index({ institutionId: 1, status: 1, createdAt: -1 });
donationSchema.index({ needId: 1, status: 1 });
donationSchema.index(
  { donorId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const Donation = model<IDonation>('Donation', donationSchema);
