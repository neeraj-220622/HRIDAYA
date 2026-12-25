import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const NOTIFICATION_TOAST_TYPES = [
  'SUCCESS',
  'INFO',
  'WARNING',
  'ERROR',
] as const;
export type NotificationToastType = (typeof NOTIFICATION_TOAST_TYPES)[number];

export const NOTIFICATION_EVENT_TYPES = [
  'CONTRIBUTION_SUBMITTED',
  'CONTRIBUTION_ACCEPTED',
  'CONTRIBUTION_REJECTED',
  'CONTRIBUTION_CANCELLED',
  'SPECIAL_OCCASION_APPROVED',
  'SPECIAL_OCCASION_REJECTED',
  'FOOD_OFFER_SUBMITTED',
  'FOOD_OFFER_ACCEPTED',
  'FOOD_OFFER_REJECTED',
  'FOOD_OFFER_CANCELLED',
  'DONATION_DELIVERED',
  'RECEIPT_CONFIRMED',
  'PICKUP_PROPOSED',
  'PICKUP_ACCEPTED',
  'PICKUP_REJECTED',
  'PICKUP_UPDATED',
  'PICKUP_STAGE_UPDATED',
  'REQUEST_APPROACHING_EXPIRY',
  'REQUEST_EXPIRED',
  'SUPPORT_TICKET_SUBMITTED',
  'SUPPORT_TICKET_UPDATED',
  'INSPECTION_ASSIGNED',
  'INSPECTION_REASSIGNED',
  'INSPECTION_RESCHEDULED',
  'VISIT_RESCHEDULE_REQUESTED',
  'VISIT_ACKNOWLEDGED',
  'REINSPECTION_REQUESTED',
  'INSPECTION_REPORT_REVIEWED',
  'VISIT_STARTED',
  'INSPECTION_REPORT_SUBMITTED',
  'UTILISATION_REPORT_SUBMITTED',
  'UTILISATION_REPORT_REVIEWED',
  'UTILISATION_CLARIFICATION_REQUESTED',
  'UTILISATION_PARTNER_ASSIGNED',
  'UTILISATION_FINDINGS_SUBMITTED',
  'UTILISATION_CONCERN_SUBMITTED',
  'UTILISATION_CONCERN_UPDATED',
  'DONATION_IMPACT_SHARED',
] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

export interface INotification {
  recipientUserId: Types.ObjectId;
  eventKey: string;
  eventType: NotificationEventType;
  toastType: NotificationToastType;
  title: string;
  message: string;
  relatedRequestId?: Types.ObjectId | null;
  relatedItemId?: Types.ObjectId | null;
  relatedContributionId?: Types.ObjectId | null;
  relatedOfferId?: Types.ObjectId | null;
  relatedAssignmentId?: Types.ObjectId | null;
  relatedInstitutionId?: Types.ObjectId | null;
  destinationPath?: string | null;
  isRead: boolean;
  readAt?: Date | null;
  expiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<INotification>;

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

const notificationSchema = new Schema<INotification>(
  {
    recipientUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    eventKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    eventType: {
      type: String,
      enum: NOTIFICATION_EVENT_TYPES,
      required: true,
      index: true,
    },
    toastType: {
      type: String,
      enum: NOTIFICATION_TOAST_TYPES,
      required: true,
      default: 'INFO',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    relatedRequestId: {
      type: Schema.Types.ObjectId,
      ref: 'Need',
      default: null,
    },
    relatedItemId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    relatedContributionId: {
      type: Schema.Types.ObjectId,
      ref: 'Donation',
      default: null,
    },
    relatedOfferId: {
      type: Schema.Types.ObjectId,
      ref: 'FoodOffer',
      default: null,
    },
    relatedAssignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'InspectionAssignment',
      default: null,
    },
    relatedInstitutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
    },
    destinationPath: {
      type: String,
      trim: true,
      maxlength: 260,
      default: null,
    },
    isRead: {
      type: Boolean,
      required: true,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + NINETY_DAYS_MS),
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipientUserId: 1, eventKey: 1 }, { unique: true });
notificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Notification = model<INotification>(
  'Notification',
  notificationSchema
);
