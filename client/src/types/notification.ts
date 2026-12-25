export const NOTIFICATION_TOAST_TYPES = [
  'SUCCESS',
  'INFO',
  'WARNING',
  'ERROR',
] as const;
export type NotificationToastType = (typeof NOTIFICATION_TOAST_TYPES)[number];

export type NotificationEventType =
  | 'CONTRIBUTION_SUBMITTED'
  | 'CONTRIBUTION_ACCEPTED'
  | 'CONTRIBUTION_REJECTED'
  | 'CONTRIBUTION_CANCELLED'
  | 'SPECIAL_OCCASION_APPROVED'
  | 'SPECIAL_OCCASION_REJECTED'
  | 'FOOD_OFFER_SUBMITTED'
  | 'FOOD_OFFER_ACCEPTED'
  | 'FOOD_OFFER_REJECTED'
  | 'FOOD_OFFER_CANCELLED'
  | 'DONATION_DELIVERED'
  | 'RECEIPT_CONFIRMED'
  | 'PICKUP_PROPOSED'
  | 'PICKUP_ACCEPTED'
  | 'PICKUP_REJECTED'
  | 'PICKUP_UPDATED'
  | 'PICKUP_STAGE_UPDATED'
  | 'REQUEST_APPROACHING_EXPIRY'
  | 'REQUEST_EXPIRED'
  | 'SUPPORT_TICKET_SUBMITTED'
  | 'SUPPORT_TICKET_UPDATED'
  | 'INSPECTION_ASSIGNED'
  | 'INSPECTION_REASSIGNED'
  | 'INSPECTION_RESCHEDULED'
  | 'VISIT_RESCHEDULE_REQUESTED'
  | 'VISIT_ACKNOWLEDGED'
  | 'REINSPECTION_REQUESTED'
  | 'INSPECTION_REPORT_REVIEWED'
  | 'VISIT_STARTED'
  | 'INSPECTION_REPORT_SUBMITTED'
  | 'DONATION_IMPACT_SHARED';

export interface SafeNotificationDto {
  id: string;
  recipientUserId: string;
  eventType: NotificationEventType;
  toastType: NotificationToastType;
  title: string;
  message: string;
  relatedRequestId: string | null;
  relatedItemId: string | null;
  relatedContributionId: string | null;
  relatedOfferId: string | null;
  relatedAssignmentId?: string | null;
  relatedInstitutionId?: string | null;
  destinationPath: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface ToastItem {
  id: string;
  toastType: NotificationToastType;
  title: string;
  message: string;
  destinationPath?: string | null;
  notificationId?: string | null;
  durationMs?: number;
}
