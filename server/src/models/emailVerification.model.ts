import { HydratedDocument, Schema, Types, model } from 'mongoose';

export interface IEmailVerification {
  userId: Types.ObjectId;
  email: string;
  otpHash: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date | null;
  attemptCount: number;
  lastSentAt: Date;
  sendWindowStart: Date;
  sendCountInWindow: number;
  createdAt: Date;
  updatedAt: Date;
}

export type EmailVerificationDocument = HydratedDocument<IEmailVerification>;

const emailVerificationSchema = new Schema<IEmailVerification>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
      select: false,
    },
    tokenHash: {
      type: String,
      required: true,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    lastSentAt: {
      type: Date,
      required: true,
    },
    sendWindowStart: {
      type: Date,
      required: true,
    },
    sendCountInWindow: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
  },
  {
    collection: 'emailverifications',
    timestamps: true,
  }
);

export const EmailVerification = model<IEmailVerification>(
  'EmailVerification',
  emailVerificationSchema
);
