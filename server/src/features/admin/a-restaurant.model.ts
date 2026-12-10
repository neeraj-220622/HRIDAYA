import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const RESTAURANT_APPLICATION_STATUSES = [
  'SUBMITTED',
  'PENDING',
  'UNDER_REVIEW',
  'CORRECTIONS_REQUIRED',
  'APPROVED',
  'REJECTED',
] as const;
export type RestaurantApplicationStatus =
  (typeof RESTAURANT_APPLICATION_STATUSES)[number];

export interface IRestaurantPrivateDoc {
  documentId: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IRestaurant {
  userId: Types.ObjectId;
  restaurantName: string;
  businessType: string;
  ownerName: string;
  ownerFullName?: string;
  mobileNumber: string;
  yearEstablished?: number;
  numberOfOutlets?: number;
  description?: string;
  doorNumber?: string;
  street?: string;
  city: string;
  district?: string;
  state: string;
  pinCode?: string;
  fssaiNumber: string;
  fssaiCategory?: string;
  fssaiCertificateDocumentId?: string;
  ownerIdentityDocumentId?: string;
  privateDocuments?: {
    fssaiCertificate?: IRestaurantPrivateDoc;
    ownerIdentityProof?: IRestaurantPrivateDoc;
  };
  applicationStatus: RestaurantApplicationStatus;
  submittedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type RestaurantDocument = HydratedDocument<IRestaurant>;

const privateDocSubSchema = new Schema<IRestaurantPrivateDoc>(
  {
    documentId: { type: String, required: true, trim: true },
    storageKey: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const restaurantSchema = new Schema<IRestaurant>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    restaurantName: {
      type: String,
      required: true,
      trim: true,
    },
    businessType: {
      type: String,
      required: true,
      trim: true,
      default: 'Restaurant',
    },
    ownerName: {
      type: String,
      required: true,
      trim: true,
    },
    ownerFullName: {
      type: String,
      trim: true,
    },
    mobileNumber: {
      type: String,
      required: true,
      trim: true,
    },
    yearEstablished: {
      type: Number,
    },
    numberOfOutlets: {
      type: Number,
    },
    description: {
      type: String,
      trim: true,
    },
    doorNumber: {
      type: String,
      trim: true,
    },
    street: {
      type: String,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    district: {
      type: String,
      trim: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
    },
    pinCode: {
      type: String,
      trim: true,
    },
    fssaiNumber: {
      type: String,
      required: true,
      trim: true,
    },
    fssaiCategory: {
      type: String,
      trim: true,
    },
    fssaiCertificateDocumentId: {
      type: String,
      trim: true,
    },
    ownerIdentityDocumentId: {
      type: String,
      trim: true,
    },
    privateDocuments: {
      fssaiCertificate: { type: privateDocSubSchema },
      ownerIdentityProof: { type: privateDocSubSchema },
    },
    applicationStatus: {
      type: String,
      enum: RESTAURANT_APPLICATION_STATUSES,
      default: 'SUBMITTED',
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'restaurants',
    timestamps: true,
    strict: false,
  }
);

restaurantSchema.index({ userId: 1 });
restaurantSchema.index({ applicationStatus: 1, submittedAt: -1 });
restaurantSchema.index({ fssaiNumber: 1 });

export const Restaurant = model<IRestaurant>('Restaurant', restaurantSchema);
