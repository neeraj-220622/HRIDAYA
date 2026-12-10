import { HydratedDocument, Schema, Types, model } from 'mongoose';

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
