import { useNotificationContext } from '../components/notifications/ToastProvider';

export function useNotifications() {
  return useNotificationContext();
}
