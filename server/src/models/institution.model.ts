import { HydratedDocument, Schema, Types, model } from 'mongoose';
import { isValidCoordinates, normalizeCoordinates } from '../services/location.service';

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

export const VISIT_STATUSES = [
  'NOT_SCHEDULED',
  'SCHEDULED',
  'RESCHEDULED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const INSPECTION_RECOMMENDATIONS = [
  'APPROVE',
  'REJECT',
  'REINSPECT',
] as const;
export type InspectionRecommendation = (typeof INSPECTION_RECOMMENDATIONS)[number];

export interface IInstitutionVerificationTracking {
  assignedOfficerId?: Types.ObjectId;
  assignedByAdminId?: Types.ObjectId;
  assignedAt?: Date;
  visitStatus: VisitStatus;
  appointmentDate?: Date;
  appointmentTime?: string;
  visitAcknowledgedAt?: Date;
  visitRescheduleRequested?: boolean;
  visitRescheduleRequestedAt?: Date;
  visitReschedulePreferredDate?: Date;
  visitReschedulePreferredTime?: string;
  visitRescheduleReason?: string;
  visitCompletedAt?: Date;
  authorizedVisitNotes?: string;
  internalReviewerNotes?: string;
  inspectionRecommendation?: InspectionRecommendation;
  inspectionFindings?: string;
  inspectionReportSubmitted: boolean;
  inspectionReportSubmittedAt?: Date;
  decidedAt?: Date;
  decidedByAdminId?: Types.ObjectId;
}

export interface IInstitutionAddress {
  street: string;
  city: string;
  district?: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface IInstitutionRepresentativeProfile {
  userId: Types.ObjectId;
  designation: string;
  contactPhone: string;
}

export interface IInstitutionLocation {
  area?: string;
  latitude?: number;
  longitude?: number;
  coordinateAccuracy?: 'EXACT' | 'APPROXIMATE';
  coordinateSource?: 'MANUAL' | 'GEOCODED_ADDRESS' | 'GEOCODED_LOCALITY';
  coordinateAttribution?: string;
  geocodingAttemptedAt?: Date;
  geocodingStatus?: 'RESOLVED_EXACT' | 'RESOLVED_APPROXIMATE' | 'FAILED';
  geocodingError?: string;
}

export interface IInstitutionGeoLocation {
  type: 'Point';
  coordinates: [number, number];
}

export const INSTITUTION_DOCUMENT_CATEGORIES = [
  'REGISTRATION_CERTIFICATE',
  'ADDRESS_PROOF',
  'REPRESENTATIVE_AUTHORIZATION',
  'SUPPORTING',
] as const;
export type InstitutionDocumentCategory =
  (typeof INSTITUTION_DOCUMENT_CATEGORIES)[number];

export interface IInstitutionAttachedDocument {
  documentId: Types.ObjectId;
  category: InstitutionDocumentCategory;
  originalFileName: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  sizeBytes: number;
  uploadedAt: Date;
}

export interface IInstitution {
  name: string;
  institutionType: InstitutionType;
  registrationNumber?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity?: number;
  address: IInstitutionAddress;
  location: IInstitutionLocation;
  geoLocation?: IInstitutionGeoLocation;
  representatives: Types.ObjectId[];
  representativeProfile?: IInstitutionRepresentativeProfile;
  documents?: IInstitutionAttachedDocument[];
  declarationAccepted?: boolean;
  declarationAcceptedAt?: Date;
  verificationStatus: VerificationStatus;
  verificationTracking?: IInstitutionVerificationTracking;
  rejectionReason?: string;
  submittedAt?: Date;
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
    district: {
      type: String,
      trim: true,
      minlength: [1, 'District cannot be empty'],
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
    coordinateAccuracy: {
      type: String,
      enum: ['EXACT', 'APPROXIMATE'],
    },
    coordinateSource: {
      type: String,
      enum: ['MANUAL', 'GEOCODED_ADDRESS', 'GEOCODED_LOCALITY'],
    },
    coordinateAttribution: { type: String, trim: true },
    geocodingAttemptedAt: { type: Date },
    geocodingStatus: {
      type: String,
      enum: ['RESOLVED_EXACT', 'RESOLVED_APPROXIMATE', 'FAILED'],
    },
    geocodingError: { type: String, trim: true, maxlength: 80 },
  },
  { _id: false }
);

const institutionGeoLocationSchema = new Schema<IInstitutionGeoLocation>(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coords: unknown): boolean => {
          if (!Array.isArray(coords) || coords.length !== 2) return false;
          return isValidCoordinates(coords[1], coords[0]);
        },
        message: 'GeoJSON coordinates must be valid [longitude, latitude]',
      },
    },
  },
  { _id: false }
);

const institutionVerificationTrackingSchema =
  new Schema<IInstitutionVerificationTracking>(
    {
      assignedOfficerId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      assignedByAdminId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      assignedAt: {
        type: Date,
      },
      visitStatus: {
        type: String,
        enum: {
          values: VISIT_STATUSES,
          message: '{VALUE} is not a valid physical visit status',
        },
        default: 'NOT_SCHEDULED',
      },
      appointmentDate: {
        type: Date,
      },
      appointmentTime: {
        type: String,
        trim: true,
      },
      visitAcknowledgedAt: {
        type: Date,
      },
      visitRescheduleRequested: {
        type: Boolean,
        default: false,
      },
      visitRescheduleRequestedAt: {
        type: Date,
      },
      visitReschedulePreferredDate: {
        type: Date,
      },
      visitReschedulePreferredTime: {
        type: String,
        trim: true,
      },
      visitRescheduleReason: {
        type: String,
        trim: true,
      },
      visitCompletedAt: {
        type: Date,
      },
      authorizedVisitNotes: {
        type: String,
        trim: true,
      },
      internalReviewerNotes: {
        type: String,
        trim: true,
        select: false,
      },
      inspectionRecommendation: {
        type: String,
        enum: {
          values: INSPECTION_RECOMMENDATIONS,
          message: '{VALUE} is not a valid inspection recommendation',
        },
      },
      inspectionFindings: {
        type: String,
        trim: true,
      },
      inspectionReportSubmitted: {
        type: Boolean,
        default: false,
      },
      inspectionReportSubmittedAt: {
        type: Date,
      },
      decidedAt: {
        type: Date,
      },
      decidedByAdminId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    },
    { _id: false }
  );

const institutionAttachedDocumentSchema =
  new Schema<IInstitutionAttachedDocument>(
    {
      documentId: {
        type: Schema.Types.ObjectId,
        ref: 'InstitutionDocument',
        required: true,
      },
      category: {
        type: String,
        enum: INSTITUTION_DOCUMENT_CATEGORIES,
        required: true,
      },
      originalFileName: {
        type: String,
        required: true,
        trim: true,
      },
      mimeType: {
        type: String,
        enum: ['application/pdf', 'image/jpeg', 'image/png'],
        required: true,
      },
      sizeBytes: {
        type: Number,
        required: true,
        min: 1,
      },
      uploadedAt: {
        type: Date,
        required: true,
      },
    },
    { _id: false }
  );

const institutionRepresentativeProfileSchema =
  new Schema<IInstitutionRepresentativeProfile>(
    {
      userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Representative user ID is required'],
      },
      designation: {
        type: String,
        required: [true, 'Representative designation is required'],
        trim: true,
        minlength: [1, 'Representative designation cannot be empty'],
      },
      contactPhone: {
        type: String,
        required: [true, 'Representative contact phone is required'],
        trim: true,
        minlength: [1, 'Representative contact phone cannot be empty'],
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
    registrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: [3, 'Government registration number must be at least 3 characters'],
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
    residentCapacity: {
      type: Number,
      min: [1, 'Resident capacity must be at least 1'],
      max: [10000, 'Resident capacity cannot exceed 10000'],
      validate: {
        validator: (value: number | undefined): boolean =>
          value === undefined || Number.isInteger(value),
        message: 'Resident capacity must be a whole number',
      },
    },
    address: {
      type: institutionAddressSchema,
      required: [true, 'Address is required'],
    },
    location: {
      type: institutionLocationSchema,
      required: [true, 'Location is required'],
    },
    geoLocation: {
      type: institutionGeoLocationSchema,
      default: undefined,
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
    representativeProfile: {
      type: institutionRepresentativeProfileSchema,
    },
    documents: {
      type: [institutionAttachedDocumentSchema],
      default: undefined,
    },
    declarationAccepted: {
      type: Boolean,
    },
    declarationAcceptedAt: {
      type: Date,
    },
    verificationStatus: {
      type: String,
      enum: {
        values: VERIFICATION_STATUSES,
        message: '{VALUE} is not a valid verification status',
      },
      default: 'NOT_SUBMITTED',
    },
    verificationTracking: {
      type: institutionVerificationTrackingSchema,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    submittedAt: {
      type: Date,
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

institutionSchema.pre('validate', function (next) {
  const coords = normalizeCoordinates(this.location?.latitude, this.location?.longitude);
  if (coords) {
    this.geoLocation = {
      type: 'Point',
      coordinates: [coords.longitude, coords.latitude],
    };
  } else {
    this.geoLocation = undefined;
  }
  next();
});

institutionSchema.index(
  { registrationNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { registrationNumber: { $type: 'string' } },
  }
);
institutionSchema.index({ geoLocation: '2dsphere' });

export const Institution = model<IInstitution>('Institution', institutionSchema);
