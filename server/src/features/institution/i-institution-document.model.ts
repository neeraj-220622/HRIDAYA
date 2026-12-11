import { HydratedDocument, Schema, Types, model } from 'mongoose';
import {
  INSTITUTION_DOCUMENT_CATEGORIES,
  type InstitutionDocumentCategory,
} from '../../models/institution.model';

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export type AllowedDocumentMimeType =
  (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export interface IInstitutionDocumentRecord {
  ownerUserId: Types.ObjectId;
  institutionId?: Types.ObjectId;
  category: InstitutionDocumentCategory;
  originalFileName: string;
  storageKey: string;
  storageDriver: 'LOCAL_PRIVATE' | 'GRIDFS';
  gridFsFileId?: string;
  mimeType: AllowedDocumentMimeType;
  sizeBytes: number;
  sha256: string;
  createdAt: Date;
  updatedAt: Date;
}

export type InstitutionDocumentRecord = HydratedDocument<IInstitutionDocumentRecord>;

function stripStorageKey(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.storageKey;
  delete ret.gridFsFileId;
  return ret;
}

const institutionDocumentRecordSchema = new Schema<IInstitutionDocumentRecord>(
  {
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      index: true,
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
    storageKey: {
      type: String,
      required: true,
      select: false,
    },
    storageDriver: {
      type: String,
      enum: ['LOCAL_PRIVATE', 'GRIDFS'],
      default: 'GRIDFS',
      required: true,
    },
    gridFsFileId: {
      type: String,
      select: false,
    },
    mimeType: {
      type: String,
      enum: ALLOWED_DOCUMENT_MIME_TYPES,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    sha256: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripStorageKey },
    toObject: { transform: stripStorageKey },
  }
);

export const InstitutionDocumentModel = model<IInstitutionDocumentRecord>(
  'InstitutionDocument',
  institutionDocumentRecordSchema
);
