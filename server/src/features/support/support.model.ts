import { HydratedDocument, Schema, Types, model } from 'mongoose';
import type { UserRole } from '../../models/user.model';

export const SUPPORT_TICKET_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED'] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

export interface ISupportTicket {
  userId: Types.ObjectId;
  userName: string;
  userEmail: string;
  userRole: UserRole;
  category: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminNotes?: string | null;
  resolvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportTicketDocument = HydratedDocument<ISupportTicket>;

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, required: true, trim: true, lowercase: true },
    userRole: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    subject: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 1500 },
    status: {
      type: String,
      required: true,
      enum: SUPPORT_TICKET_STATUSES,
      default: 'OPEN',
      index: true,
    },
    adminNotes: { type: String, trim: true, default: null },
    resolvedAt: { type: Date, default: null },
  },
  {
    collection: 'supporttickets',
    timestamps: true,
  }
);

supportTicketSchema.index({ userId: 1, createdAt: -1 });

export const SupportTicket = model<ISupportTicket>('SupportTicket', supportTicketSchema);
