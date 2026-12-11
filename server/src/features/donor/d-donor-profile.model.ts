import { HydratedDocument, Schema, Types, model } from 'mongoose';

export interface IDonorProfile {
  userId: Types.ObjectId;
  name: string;
  dob?: string;
  phone?: string;
  aadhaarLast4?: string;
  aadhaarHash?: string;
  documentFileName?: string;
  documentMimeType?: string;
  documentSizeBytes?: number;
  documentFileSizeLabel?: string;
  address?: string;
  city?: string;
  locationLabel?: string;
  latitude?: number;
  longitude?: number;
  onboardingCompleted: boolean;
  onboardingSkipped: boolean;
  submittedAtLabel?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DonorProfileDocument = HydratedDocument<IDonorProfile>;

function stripSensitiveFields(
  _doc: unknown,
  ret: Record<string, unknown>
): Record<string, unknown> {
  delete ret.aadhaarHash;
  return ret;
}

const donorProfileSchema = new Schema<IDonorProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    dob: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    aadhaarLast4: {
      type: String,
      trim: true,
      match: [/^\d{4}$/, 'Aadhaar last 4 digits must be 4 digits'],
    },
    aadhaarHash: {
      type: String,
      select: false,
    },
    documentFileName: {
      type: String,
      trim: true,
    },
    documentMimeType: {
      type: String,
      trim: true,
    },
    documentSizeBytes: {
      type: Number,
      min: 0,
    },
    documentFileSizeLabel: {
      type: String,
      trim: true,
    },
    address: {
      type: String,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
    },
    locationLabel: {
      type: String,
      trim: true,
    },
    latitude: {
      type: Number,
      min: -90,
      max: 90,
    },
    longitude: {
      type: Number,
      min: -180,
      max: 180,
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    onboardingSkipped: {
      type: Boolean,
      default: false,
    },
    submittedAtLabel: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripSensitiveFields },
    toObject: { transform: stripSensitiveFields },
  }
);

export const DonorProfile = model<IDonorProfile>(
  'DonorProfile',
  donorProfileSchema
);
