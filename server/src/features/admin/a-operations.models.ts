import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const FOOD_OFFER_STATUSES = [
  'AVAILABLE',
  'ALLOCATED',
  'COMPLETED',
  'EXPIRED',
] as const;
export type FoodOfferStatus = (typeof FOOD_OFFER_STATUSES)[number];

export interface IFoodOffer {
  restaurantId: Types.ObjectId;
  restaurantName: string;
  title: string;
  servings: number;
  dietaryType: string;
  collectionWindow: string;
  status: FoodOfferStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type FoodOfferDocument = HydratedDocument<IFoodOffer>;

const foodOfferSchema = new Schema<IFoodOffer>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    restaurantName: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    servings: { type: Number, required: true, min: 1 },
    dietaryType: { type: String, required: true, trim: true, default: 'Veg' },
    collectionWindow: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: FOOD_OFFER_STATUSES,
      default: 'AVAILABLE',
      index: true,
    },
  },
  {
    collection: 'foodoffers',
    timestamps: true,
    strict: false,
  }
);

export const FoodOffer = model<IFoodOffer>('FoodOffer', foodOfferSchema);

export const COMPLAINT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export interface IPlatformComplaint {
  category: string;
  raisedById?: Types.ObjectId;
  raisedByName: string;
  targetName: string;
  summary: string;
  status: ComplaintStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type PlatformComplaintDocument = HydratedDocument<IPlatformComplaint>;

const platformComplaintSchema = new Schema<IPlatformComplaint>(
  {
    category: { type: String, required: true, trim: true },
    raisedById: { type: Schema.Types.ObjectId, ref: 'User' },
    raisedByName: { type: String, required: true, trim: true },
    targetName: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: 'OPEN',
      index: true,
    },
  },
  {
    collection: 'complaints',
    timestamps: true,
    strict: false,
  }
);

export const PlatformComplaint = model<IPlatformComplaint>(
  'PlatformComplaint',
  platformComplaintSchema
);
