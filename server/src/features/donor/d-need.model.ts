import { HydratedDocument, Schema, Types, model } from 'mongoose';
import {
  INSTITUTION_TYPES,
  InstitutionType,
} from '../../models/institution.model';

export const NEED_URGENCIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type NeedUrgency = (typeof NEED_URGENCIES)[number];

export const NEED_STATUSES = ['OPEN', 'FULFILLED'] as const;
export type NeedStatus = (typeof NEED_STATUSES)[number];

export interface IDonorNeed {
  institutionId: Types.ObjectId;
  institutionName: string;
  institutionType: InstitutionType;
  city: string;
  area: string;
  distanceKm: number;
  title: string;
  category: string;
  description: string;
  urgency: NeedUrgency;
  unit: string;
  requiredQuantity: number;
  remainingQuantity: number;
  status: NeedStatus;
  occasionTag?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type DonorNeedDocument = HydratedDocument<IDonorNeed>;

const donorNeedSchema = new Schema<IDonorNeed>(
  {
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
      index: true,
    },
    institutionName: {
      type: String,
      required: true,
      trim: true,
    },
    institutionType: {
      type: String,
      required: true,
      enum: INSTITUTION_TYPES,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    distanceKm: {
      type: Number,
      default: 2.5,
      min: 0,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    urgency: {
      type: String,
      required: true,
      enum: NEED_URGENCIES,
      default: 'MEDIUM',
    },
    unit: {
      type: String,
      required: true,
      trim: true,
      default: 'items',
    },
    requiredQuantity: {
      type: Number,
      required: true,
      min: 1,
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      required: true,
      enum: NEED_STATUSES,
      default: 'OPEN',
    },
    occasionTag: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export const DonorNeed = model<IDonorNeed>('DonorNeed', donorNeedSchema);
