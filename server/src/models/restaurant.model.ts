import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const RESTAURANT_BUSINESS_TYPES = [
  'Restaurant',
  'Hotel Restaurant',
  'Café',
  'Bakery',
  'Cloud Kitchen',
  'Catering Service',
  'Other',
] as const;

export type RestaurantBusinessType = (typeof RESTAURANT_BUSINESS_TYPES)[number];

export const FSSAI_CATEGORIES = [
  'Basic Registration',
  'State Licence',
  'Central Licence',
] as const;

export type FssaiCategory = (typeof FSSAI_CATEGORIES)[number];

export const RESTAURANT_APPLICATION_STATUSES = [
  'SUBMITTED',
  'PENDING_REVIEW',
  'UNDER_REVIEW',
  'CORRECTION_REQUIRED',
  'APPROVED',
  'REJECTED',
] as const;

export type RestaurantApplicationStatus =
  (typeof RESTAURANT_APPLICATION_STATUSES)[number];

export interface IPrivateDocumentMeta {
  documentId: string;
  storageKey: string;
  storageDriver?: 'LOCAL_PRIVATE' | 'GRIDFS';
  gridFsFileId?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IRestaurant {
  userId: Types.ObjectId;
  // Business details
  restaurantName: string;
  legalBusinessName?: string;
  businessType: RestaurantBusinessType;
  ownerName: string;
  yearEstablished?: number;
  numberOfOutlets: number;
  description?: string;
  // Contact details
  ownerFullName: string;
  mobileNumber: string;
  landlineNumber?: string;
  alternateContactPerson?: string;
  alternateContactNumber?: string;
  // Location
  doorNumber: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  mapLocation?: string;
  location?: {
    latitude?: number;
    longitude?: number;
  };
  // FSSAI & Identity
  fssaiNumber: string;
  fssaiCategory: FssaiCategory;
  fssaiCertificateDocumentId: string;
  ownerIdentityDocumentId: string;
  privateDocuments?: {
    fssaiCertificate: IPrivateDocumentMeta;
    ownerIdentityProof: IPrivateDocumentMeta;
  };
  // Verification
  applicationStatus: RestaurantApplicationStatus;
  submittedAt: Date;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  correctionMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type RestaurantDocument = HydratedDocument<IRestaurant>;

const privateDocumentMetaSchema = new Schema<IPrivateDocumentMeta>(
  {
    documentId: { type: String, required: true, trim: true },
    storageKey: { type: String, required: true, trim: true },
    storageDriver: {
      type: String,
      enum: ['LOCAL_PRIVATE', 'GRIDFS'],
      default: 'GRIDFS',
    },
    gridFsFileId: { type: String, trim: true },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

function stripPrivateDocuments(
  _doc: unknown,
  ret: Record<string, unknown>
): Record<string, unknown> {
  delete ret.privateDocuments;
  return ret;
}

const restaurantSchema = new Schema<IRestaurant>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      unique: true,
    },
    restaurantName: {
      type: String,
      required: [true, 'Restaurant name is required'],
      trim: true,
      minlength: [1, 'Restaurant name cannot be empty'],
    },
    legalBusinessName: {
      type: String,
      trim: true,
    },
    businessType: {
      type: String,
      required: [true, 'Business type is required'],
      enum: {
        values: RESTAURANT_BUSINESS_TYPES,
        message: '{VALUE} is not a valid restaurant business type',
      },
    },
    ownerName: {
      type: String,
      required: [true, 'Restaurant owner name is required'],
      trim: true,
      minlength: [1, 'Owner name cannot be empty'],
    },
    yearEstablished: {
      type: Number,
      min: [1900, 'Year established must be 1900 or later'],
      max: [2100, 'Year established is invalid'],
    },
    numberOfOutlets: {
      type: Number,
      required: [true, 'Number of outlets is required'],
      min: [1, 'At least 1 outlet is required'],
      default: 1,
    },
    description: {
      type: String,
      trim: true,
    },
    ownerFullName: {
      type: String,
      required: [true, "Owner's full name is required"],
      trim: true,
      minlength: [1, "Owner's full name cannot be empty"],
    },
    mobileNumber: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
    },
    landlineNumber: {
      type: String,
      trim: true,
    },
    alternateContactPerson: {
      type: String,
      trim: true,
    },
    alternateContactNumber: {
      type: String,
      trim: true,
    },
    doorNumber: {
      type: String,
      required: [true, 'Door number / building name is required'],
      trim: true,
    },
    street: {
      type: String,
      required: [true, 'Street / area is required'],
      trim: true,
    },
    city: {
      type: String,
      required: [true, 'Village / town / city is required'],
      trim: true,
    },
    district: {
      type: String,
      required: [true, 'District is required'],
      trim: true,
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
    },
    pinCode: {
      type: String,
      required: [true, 'PIN code is required'],
      trim: true,
      match: [/^[1-9][0-9]{5}$/, 'Please provide a valid 6-digit Indian PIN code'],
    },
    mapLocation: {
      type: String,
      trim: true,
    },
    location: {
      type: {
        latitude: { type: Number, min: -90, max: 90 },
        longitude: { type: Number, min: -180, max: 180 },
      },
      _id: false,
      default: undefined,
    },
    fssaiNumber: {
      type: String,
      required: [true, 'FSSAI registration / licence number is required'],
      trim: true,
      match: [/^\d{14}$/, 'FSSAI number must be 14 digits'],
    },
    fssaiCategory: {
      type: String,
      required: [true, 'FSSAI licence category is required'],
      enum: {
        values: FSSAI_CATEGORIES,
        message: '{VALUE} is not a valid FSSAI licence category',
      },
    },
    fssaiCertificateDocumentId: {
      type: String,
      required: [true, 'FSSAI certificate document ID is required'],
      trim: true,
    },
    ownerIdentityDocumentId: {
      type: String,
      required: [true, 'Owner identity document ID is required'],
      trim: true,
    },
    privateDocuments: {
      type: {
        fssaiCertificate: { type: privateDocumentMetaSchema, required: true },
        ownerIdentityProof: { type: privateDocumentMetaSchema, required: true },
      },
      select: false,
    },
    applicationStatus: {
      type: String,
      enum: {
        values: RESTAURANT_APPLICATION_STATUSES,
        message: '{VALUE} is not a valid restaurant application status',
      },
      default: 'SUBMITTED',
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    correctionMessage: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: stripPrivateDocuments,
    },
    toObject: {
      transform: stripPrivateDocuments,
    },
  }
);

restaurantSchema.index({ applicationStatus: 1, submittedAt: -1 });
restaurantSchema.index({ fssaiNumber: 1 }, { unique: true });

export const Restaurant = model<IRestaurant>('Restaurant', restaurantSchema);
