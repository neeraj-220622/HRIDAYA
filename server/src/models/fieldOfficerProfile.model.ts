import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const OFFICER_EXPERIENCE_TYPES = ['FRESHER', 'EXPERIENCED'] as const;
export type OfficerExperienceType = (typeof OFFICER_EXPERIENCE_TYPES)[number];

export interface IFieldOfficerDocumentMeta {
  documentId: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IFieldOfficerProfile {
  userId: Types.ObjectId;
  fullName: string;
  dateOfBirth: Date;
  phone: string;
  address: {
    houseAndStreet: string;
    city: string;
    district: string;
    state: string;
    pinCode: string;
  };
  qualification: {
    highestQualification: string;
    institutionName: string;
    passingYear: number;
  };
  experience: {
    experienceType: OfficerExperienceType;
    totalYears: number;
    previousOrganisation?: string;
    relevantExperienceSummary?: string;
  };
  qualificationCertificateDocumentId: string;
  experienceCertificateDocumentId?: string;
  qualificationCertificateDocument: IFieldOfficerDocumentMeta;
  experienceCertificateDocument?: IFieldOfficerDocumentMeta;
  createdAt: Date;
  updatedAt: Date;
}

export type FieldOfficerProfileDocument = HydratedDocument<IFieldOfficerProfile>;

const privateDocMetaSchema = new Schema<IFieldOfficerDocumentMeta>(
  {
    documentId: { type: String, required: true, trim: true },
    storageKey: { type: String, required: true, select: false },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

function stripPrivateStorageKeys(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  if (ret.qualificationCertificateDocument && typeof ret.qualificationCertificateDocument === 'object') {
    delete (ret.qualificationCertificateDocument as Record<string, unknown>).storageKey;
  }
  if (ret.experienceCertificateDocument && typeof ret.experienceCertificateDocument === 'object') {
    delete (ret.experienceCertificateDocument as Record<string, unknown>).storageKey;
  }
  return ret;
}

const fieldOfficerProfileSchema = new Schema<IFieldOfficerProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      unique: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    dateOfBirth: {
      type: Date,
      required: [true, 'Date of birth is required'],
    },
    phone: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
    },
    address: {
      houseAndStreet: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      district: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      pinCode: {
        type: String,
        required: true,
        trim: true,
        match: [/^\d{6}$/, 'PIN code must be a valid 6-digit code'],
      },
    },
    qualification: {
      highestQualification: { type: String, required: true, trim: true },
      institutionName: { type: String, required: true, trim: true },
      passingYear: { type: Number, required: true, min: 1950, max: 2100 },
    },
    experience: {
      experienceType: {
        type: String,
        required: true,
        enum: OFFICER_EXPERIENCE_TYPES,
      },
      totalYears: { type: Number, required: true, min: 0, max: 60 },
      previousOrganisation: { type: String, trim: true },
      relevantExperienceSummary: { type: String, trim: true },
    },
    qualificationCertificateDocumentId: {
      type: String,
      required: true,
      trim: true,
    },
    experienceCertificateDocumentId: {
      type: String,
      trim: true,
    },
    qualificationCertificateDocument: {
      type: privateDocMetaSchema,
      required: true,
    },
    experienceCertificateDocument: {
      type: privateDocMetaSchema,
      required: false,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripPrivateStorageKeys },
    toObject: { transform: stripPrivateStorageKeys },
  }
);

export const FieldOfficerProfile = model<IFieldOfficerProfile>(
  'FieldOfficerProfile',
  fieldOfficerProfileSchema
);
