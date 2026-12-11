import api from './api';
import type { SafeNotificationDto } from '../types/notification';

export interface NotificationListResponse {
  notifications: SafeNotificationDto[];
  unreadCount: number;
  serverTime: string;
}

export async function fetchNotificationsApi(params?: {
  since?: string;
  unreadOnly?: boolean;
  limit?: number;
}): Promise<NotificationListResponse> {
  const response = await api.get<{
    success: boolean;
    data: NotificationListResponse;
  }>('/notifications', {
    params: {
      ...(params?.since ? { since: params.since } : {}),
      ...(params?.unreadOnly ? { unreadOnly: 'true' } : {}),
      ...(params?.limit ? { limit: params.limit } : {}),
    },
  });

  return response.data.data;
}

export async function markNotificationReadApi(
  notificationId: string
): Promise<SafeNotificationDto> {
  const response = await api.patch<{
    success: boolean;
    data: { notification: SafeNotificationDto };
  }>(`/notifications/${notificationId}/read`);
  return response.data.data.notification;
}

export async function markAllNotificationsReadApi(): Promise<{
  modifiedCount: number;
}> {
  const response = await api.patch<{
    success: boolean;
    data: { modifiedCount: number };
  }>('/notifications/read-all');
  return response.data.data;
}
