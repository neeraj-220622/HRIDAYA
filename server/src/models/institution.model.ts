import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const INSTITUTION_TYPES = ['ORPHANAGE', 'OLD_AGE_HOME'] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const VERIFICATION_STATUSES = [
  'NOT_SUBMITTED',
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface IInstitutionAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface IInstitutionLocation {
  area?: string;
  latitude?: number;
  longitude?: number;
}

export interface IInstitution {
  name: string;
  institutionType: InstitutionType;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: IInstitutionAddress;
  location: IInstitutionLocation;
  representatives: Types.ObjectId[];
  verificationStatus: VerificationStatus;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type InstitutionDocument = HydratedDocument<IInstitution>;

const institutionAddressSchema = new Schema<IInstitutionAddress>(
  {
    street: {
      type: String,
      required: [true, 'Street address is required'],
      trim: true,
      minlength: [1, 'Street address cannot be empty'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      minlength: [1, 'City cannot be empty'],
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      minlength: [1, 'State cannot be empty'],
    },
    postalCode: {
      type: String,
      required: [true, 'Postal code is required'],
      trim: true,
      minlength: [1, 'Postal code cannot be empty'],
    },
    country: {
      type: String,
      required: [true, 'Country is required'],
      trim: true,
      default: 'India',
    },
  },
  { _id: false }
);

const institutionLocationSchema = new Schema<IInstitutionLocation>(
  {
    area: {
      type: String,
      trim: true,
    },
    latitude: {
      type: Number,
      min: [-90, 'Latitude must be between -90 and 90'],
      max: [90, 'Latitude must be between -90 and 90'],
    },
    longitude: {
      type: Number,
      min: [-180, 'Longitude must be between -180 and 180'],
      max: [180, 'Longitude must be between -180 and 180'],
    },
  },
  { _id: false }
);

const institutionSchema = new Schema<IInstitution>(
  {
    name: {
      type: String,
      required: [true, 'Institution name is required'],
      trim: true,
      minlength: [1, 'Institution name cannot be empty'],
    },
    institutionType: {
      type: String,
      required: [true, 'Institution type is required'],
      enum: {
        values: INSTITUTION_TYPES,
        message: '{VALUE} is not a valid institution type',
      },
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [1, 'Description cannot be empty'],
    },
    contactEmail: {
      type: String,
      required: [true, 'Contact email is required'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid contact email address'],
    },
    contactPhone: {
      type: String,
      required: [true, 'Contact phone is required'],
      trim: true,
      minlength: [1, 'Contact phone cannot be empty'],
    },
    address: {
      type: institutionAddressSchema,
      required: [true, 'Address is required'],
    },
    location: {
      type: institutionLocationSchema,
      required: [true, 'Location is required'],
    },
    representatives: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: [],
    },
    verificationStatus: {
      type: String,
      enum: {
        values: VERIFICATION_STATUSES,
        message: '{VALUE} is not a valid verification status',
      },
      default: 'NOT_SUBMITTED',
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

export const Institution = model<IInstitution>('Institution', institutionSchema);
