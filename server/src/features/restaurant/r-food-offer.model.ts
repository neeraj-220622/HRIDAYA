import { HydratedDocument, Schema, Types, model } from 'mongoose';
import {
  type IPickupCoordination,
  pickupCoordinationSchema,
} from '../../models/pickupCoordination.subschema';

export const FOOD_OFFER_CATEGORIES = [
  'COOKED_MEALS',
  'PACKED_FOOD',
  'RAW_INGREDIENTS',
] as const;
export type FoodOfferCategory = (typeof FOOD_OFFER_CATEGORIES)[number];

export const FOOD_OFFER_UNITS = ['Meals', 'Kg', 'Packs'] as const;
export type FoodOfferUnit = (typeof FOOD_OFFER_UNITS)[number];

export const FOOD_STORAGE_TYPES = [
  'HOT_HELD',
  'REFRIGERATED',
  'FROZEN',
  'ROOM_TEMPERATURE',
  'AMBIENT_SEALED',
] as const;
export type FoodStorageType = (typeof FOOD_STORAGE_TYPES)[number];

export const FOOD_ELIGIBILITY_STATUSES = [
  'PENDING_CHECK',
  'ELIGIBLE',
  'INELIGIBLE',
] as const;
export type FoodEligibilityStatus = (typeof FOOD_ELIGIBILITY_STATUSES)[number];

export const FOOD_OFFER_STATUSES = [
  'DRAFT',
  'PUBLISHED',
  'ACCEPTED',
  'PICKUP_SCHEDULED',
  'IN_TRANSIT',
  'DELIVERED',
  'RECEIPT_CONFIRMED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type FoodOfferStatus = (typeof FOOD_OFFER_STATUSES)[number];

export const FOOD_DELIVERY_METHODS = [
  'INSTITUTION_PICKUP',
  'RESTAURANT_DELIVER',
] as const;
export type FoodDeliveryMethod = (typeof FOOD_DELIVERY_METHODS)[number];

export interface IFoodEligibilityRuleCheck {
  ruleCode: string;
  label: string;
  passed: boolean;
  reason?: string;
}

export interface IFoodOfferImageMeta {
  fileName: string;
  storedFileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IFoodOfferRejectionRecord {
  institutionId: Types.ObjectId;
  institutionName: string;
  reason: string;
  rejectedAt: Date;
}

export interface IFoodOfferPickupDetails {
  method: FoodDeliveryMethod;
  scheduledDate: string;
  scheduledTimeSlot: string;
  notes?: string;
  updatedByRole: 'RESTAURANT' | 'INSTITUTION';
  updatedAt: Date;
}

export interface IFoodOffer {
  restaurantId: Types.ObjectId;
  restaurantUserId: Types.ObjectId;
  restaurantName: string;
  itemName: string;
  foodCategory: FoodOfferCategory;
  quantity: number;
  allocatedQuantity: number;
  remainingQuantity: number;
  unit: FoodOfferUnit;
  description: string;
  preparedAt?: Date | null;
  availableUntil: Date;
  storageType: FoodStorageType;
  storageTemperatureCelsius?: number | null;
  sealedPackaging: boolean;
  markedUnsafe: boolean;
  pickupAddress: string;
  pickupWindowLabel?: string;
  preferredDeliveryMethod: FoodDeliveryMethod;
  targetNeedId?: Types.ObjectId | null;
  targetNeedItemId?: Types.ObjectId | null;
  targetInstitutionId?: Types.ObjectId | null;
  targetInstitutionName?: string | null;
  imageDocument?: IFoodOfferImageMeta | null;
  eligibilityStatus: FoodEligibilityStatus;
  ineligibilityReasons: string[];
  eligibilityRuleChecks: IFoodEligibilityRuleCheck[];
  offerStatus: FoodOfferStatus;
  acceptedInstitutionId?: Types.ObjectId | null;
  acceptedInstitutionName?: string | null;
  acceptedQuantity: number;
  acceptedAt?: Date | null;
  pickupDetails?: IFoodOfferPickupDetails | null;
  pickupCoordination?: IPickupCoordination | null;
  rejectedByInstitutions: IFoodOfferRejectionRecord[];
  receivedQuantity?: number | null;
  receiptNotes?: string;
  receiptConfirmedAt?: Date | null;
  receiptConfirmedByUserId?: Types.ObjectId | null;
  cancelledAt?: Date | null;
  cancellationReason?: string;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type FoodOfferDocument = HydratedDocument<IFoodOffer>;

const eligibilityRuleCheckSchema = new Schema<IFoodEligibilityRuleCheck>(
  {
    ruleCode: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    passed: { type: Boolean, required: true },
    reason: { type: String, trim: true },
  },
  { _id: false }
);

const foodOfferImageMetaSchema = new Schema<IFoodOfferImageMeta>(
  {
    fileName: { type: String, required: true, trim: true },
    storedFileName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const rejectionRecordSchema = new Schema<IFoodOfferRejectionRecord>(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true },
    institutionName: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
    rejectedAt: { type: Date, required: true },
  },
  { _id: false }
);

const pickupDetailsSchema = new Schema<IFoodOfferPickupDetails>(
  {
    method: { type: String, enum: FOOD_DELIVERY_METHODS, required: true },
    scheduledDate: { type: String, required: true, trim: true },
    scheduledTimeSlot: { type: String, required: true, trim: true },
    notes: { type: String, trim: true },
    updatedByRole: { type: String, enum: ['RESTAURANT', 'INSTITUTION'], required: true },
    updatedAt: { type: Date, required: true },
  },
  { _id: false }
);

const foodOfferSchema = new Schema<IFoodOffer>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    restaurantUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    restaurantName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    foodCategory: {
      type: String,
      required: true,
      enum: FOOD_OFFER_CATEGORIES,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },
    allocatedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unit: {
      type: String,
      required: true,
      enum: FOOD_OFFER_UNITS,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    preparedAt: {
      type: Date,
      default: null,
    },
    availableUntil: {
      type: Date,
      required: true,
    },
    storageType: {
      type: String,
      required: true,
      enum: FOOD_STORAGE_TYPES,
    },
    storageTemperatureCelsius: {
      type: Number,
      default: null,
    },
    sealedPackaging: {
      type: Boolean,
      required: true,
      default: true,
    },
    markedUnsafe: {
      type: Boolean,
      required: true,
      default: false,
    },
    pickupAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    pickupWindowLabel: {
      type: String,
      trim: true,
      maxlength: 160,
    },
    preferredDeliveryMethod: {
      type: String,
      enum: FOOD_DELIVERY_METHODS,
      required: true,
      default: 'INSTITUTION_PICKUP',
    },
    targetNeedId: {
      type: Schema.Types.ObjectId,
      ref: 'Need',
      default: null,
    },
    targetNeedItemId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    targetInstitutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
    },
    targetInstitutionName: {
      type: String,
      trim: true,
      default: null,
    },
    imageDocument: {
      type: foodOfferImageMetaSchema,
      default: null,
    },
    eligibilityStatus: {
      type: String,
      required: true,
      enum: FOOD_ELIGIBILITY_STATUSES,
      default: 'PENDING_CHECK',
    },
    ineligibilityReasons: {
      type: [String],
      default: [],
    },
    eligibilityRuleChecks: {
      type: [eligibilityRuleCheckSchema],
      default: [],
    },
    offerStatus: {
      type: String,
      required: true,
      enum: FOOD_OFFER_STATUSES,
      default: 'DRAFT',
    },
    acceptedInstitutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
    },
    acceptedInstitutionName: {
      type: String,
      trim: true,
      default: null,
    },
    acceptedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    pickupDetails: {
      type: pickupDetailsSchema,
      default: null,
    },
    pickupCoordination: {
      type: pickupCoordinationSchema,
      default: null,
    },
    rejectedByInstitutions: {
      type: [rejectionRecordSchema],
      default: [],
    },
    receivedQuantity: {
      type: Number,
      default: null,
    },
    receiptNotes: {
      type: String,
      trim: true,
      maxlength: 400,
    },
    receiptConfirmedAt: {
      type: Date,
      default: null,
    },
    receiptConfirmedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
    },
  },
  {
    timestamps: true,
    collection: 'foodoffers',
  }
);

foodOfferSchema.pre('validate', function preValidateOffer(next) {
  if (this.allocatedQuantity + this.remainingQuantity > this.quantity + 0.0001) {
    this.invalidate('remainingQuantity', 'Allocated and remaining quantities exceed offered quantity.');
  }
  next();
});

foodOfferSchema.index({ restaurantId: 1, createdAt: -1 });
foodOfferSchema.index({
  eligibilityStatus: 1,
  offerStatus: 1,
  availableUntil: 1,
  remainingQuantity: 1,
});
foodOfferSchema.index({ acceptedInstitutionId: 1, offerStatus: 1, createdAt: -1 });
foodOfferSchema.index(
  { restaurantUserId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: 'string' },
    },
  }
);

export const FoodOffer = model<IFoodOffer>('FoodOffer', foodOfferSchema);
