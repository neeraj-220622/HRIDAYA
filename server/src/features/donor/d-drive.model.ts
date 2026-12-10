import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const DRIVE_STATUSES = [
  'ONGOING',
  'PICKUP_SCHEDULED',
  'COMPLETED',
] as const;
export type DriveStatus = (typeof DRIVE_STATUSES)[number];

export interface ICommunityDrive {
  title: string;
  communityId: Types.ObjectId;
  communityName: string;
  creatorId?: Types.ObjectId;
  description: string;
  collectionPeriod: string;
  collectionLocation: string;
  itemCategories: string[];
  additionalNotes?: string;
  targetInstitutionId: Types.ObjectId;
  targetInstitutionName: string;
  collectedItems: number;
  targetItems: number;
  status: DriveStatus;
  pickupScheduleLabel?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CommunityDriveDocument = HydratedDocument<ICommunityDrive>;

const communityDriveSchema = new Schema<ICommunityDrive>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    communityId: {
      type: Schema.Types.ObjectId,
      ref: 'DonorCommunity',
      required: true,
      index: true,
    },
    communityName: {
      type: String,
      required: true,
      trim: true,
    },
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    collectionPeriod: {
      type: String,
      required: true,
      trim: true,
    },
    collectionLocation: {
      type: String,
      required: true,
      trim: true,
    },
    itemCategories: {
      type: [String],
      required: true,
      default: [],
    },
    additionalNotes: {
      type: String,
      trim: true,
    },
    targetInstitutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
    },
    targetInstitutionName: {
      type: String,
      required: true,
      trim: true,
    },
    collectedItems: {
      type: Number,
      default: 0,
      min: 0,
    },
    targetItems: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      required: true,
      enum: DRIVE_STATUSES,
      default: 'ONGOING',
    },
    pickupScheduleLabel: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

export const CommunityDrive = model<ICommunityDrive>(
  'CommunityDrive',
  communityDriveSchema
);
