import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const CONTRIBUTION_TYPES = ['INDIVIDUAL', 'COMMUNITY'] as const;
export type ContributionType = (typeof CONTRIBUTION_TYPES)[number];

export const DONATION_STATUSES = [
  'SUBMITTED',
  'ACCEPTED',
  'IN_TRANSIT',
  'RECEIVED',
  'CANCELLED',
] as const;
export type DonationStatus = (typeof DONATION_STATUSES)[number];

export const DELIVERY_METHODS = [
  'DELIVER_BY_DONOR',
  'PICKUP_BY_INSTITUTION',
] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export interface IDonorDonation {
  donorId: Types.ObjectId;
  actualDonorName: string;
  needId: Types.ObjectId;
  needTitle: string;
  category: string;
  institutionId: Types.ObjectId;
  institutionName: string;
  institutionAddress: string;
  quantity: number;
  unit: string;
  contributionType: ContributionType;
  communityId?: Types.ObjectId;
  communityName?: string;
  status: DonationStatus;
  method: DeliveryMethod;
  scheduledDateLabel: string;
  scheduledTimeSlot?: string;
  submittedAtLabel: string;
  receivedAtLabel?: string;
  receiptRemarks?: string;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DonorDonationDocument = HydratedDocument<IDonorDonation>;

const donorDonationSchema = new Schema<IDonorDonation>(
  {
    donorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actualDonorName: {
      type: String,
      required: true,
      trim: true,
    },
    needId: {
      type: Schema.Types.ObjectId,
      ref: 'DonorNeed',
      required: true,
      index: true,
    },
    needTitle: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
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
    contributionType: {
      type: String,
      required: true,
      enum: CONTRIBUTION_TYPES,
    },
    communityId: {
      type: Schema.Types.ObjectId,
      ref: 'DonorCommunity',
      index: true,
    },
    communityName: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: DONATION_STATUSES,
      default: 'SUBMITTED',
    },
    method: {
      type: String,
      required: true,
      enum: DELIVERY_METHODS,
      default: 'DELIVER_BY_DONOR',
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
    },
    submittedAtLabel: {
      type: String,
      required: true,
      trim: true,
    },
    receivedAtLabel: {
      type: String,
      trim: true,
    },
    receiptRemarks: {
      type: String,
      trim: true,
    },
    note: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

donorDonationSchema.index({ donorId: 1, createdAt: -1 });
donorDonationSchema.index({ communityId: 1, contributionType: 1, createdAt: -1 });
donorDonationSchema.index({ needId: 1, createdAt: -1 });
donorDonationSchema.index({ institutionId: 1 });

export const DonorDonation = model<IDonorDonation>(
  'DonorDonation',
  donorDonationSchema
);
