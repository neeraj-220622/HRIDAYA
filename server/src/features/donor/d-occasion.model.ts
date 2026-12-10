import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const OCCASION_CATEGORIES = [
  'BIRTHDAY',
  'ANNIVERSARY',
  'FESTIVAL',
  'SPECIAL_EVENT',
  'REMEMBRANCE',
  'OTHER',
] as const;
export type OccasionCategory = (typeof OCCASION_CATEGORIES)[number];

export const OCCASION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type OccasionRequestStatus = (typeof OCCASION_STATUSES)[number];

export interface IOccasionScheduleItem {
  id: string;
  time: string;
  activity: string;
}

export interface ISpecialOccasionRequest {
  donorId: Types.ObjectId;
  donorName: string;
  occasionCategory: OccasionCategory;
  title: string;
  occasionDate: string;
  description: string;
  contributionTypes: string[];
  proposedActivities: string[];
  itinerary: IOccasionScheduleItem[];
  institutionId: Types.ObjectId;
  institutionName: string;
  status: OccasionRequestStatus;
  submittedAtLabel: string;
  institutionRemarks?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type SpecialOccasionRequestDocument =
  HydratedDocument<ISpecialOccasionRequest>;

const itineraryItemSchema = new Schema<IOccasionScheduleItem>(
  {
    id: { type: String, required: true },
    time: { type: String, required: true, trim: true },
    activity: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const specialOccasionSchema = new Schema<ISpecialOccasionRequest>(
  {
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
    occasionCategory: {
      type: String,
      required: true,
      enum: OCCASION_CATEGORIES,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    occasionDate: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    contributionTypes: {
      type: [String],
      default: [],
    },
    proposedActivities: {
      type: [String],
      default: [],
    },
    itinerary: {
      type: [itineraryItemSchema],
      default: [],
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
    status: {
      type: String,
      required: true,
      enum: OCCASION_STATUSES,
      default: 'PENDING',
    },
    submittedAtLabel: {
      type: String,
      required: true,
      trim: true,
    },
    institutionRemarks: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

export const SpecialOccasionRequest = model<ISpecialOccasionRequest>(
  'SpecialOccasionRequest',
  specialOccasionSchema
);
