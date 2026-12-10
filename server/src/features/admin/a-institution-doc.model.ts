import { HydratedDocument, Schema, Types, model } from 'mongoose';

export interface IInstitutionDocRecord {
  ownerUserId: Types.ObjectId;
  institutionId?: Types.ObjectId;
  category: string;
  originalFileName: string;
  storageKey: string;
  storageDriver: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type InstitutionDocRecordDocument = HydratedDocument<IInstitutionDocRecord>;

const institutionDocRecordSchema = new Schema<IInstitutionDocRecord>(
  {
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    originalFileName: {
      type: String,
      required: true,
      trim: true,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
    },
    storageDriver: {
      type: String,
      default: 'LOCAL_PRIVATE',
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    sha256: {
      type: String,
      trim: true,
    },
  },
  {
    collection: 'institutiondocuments',
    timestamps: true,
    strict: false,
  }
);

institutionDocRecordSchema.index({ ownerUserId: 1 });
institutionDocRecordSchema.index({ institutionId: 1 });

export const InstitutionDocRecord = model<IInstitutionDocRecord>(
  'InstitutionDocument',
  institutionDocRecordSchema
);
