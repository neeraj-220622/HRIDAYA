import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  fetchNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../../services/notification.service';
import type {
  NotificationToastType,
  SafeNotificationDto,
  ToastItem,
} from '../../types/notification';
import { ToastContainer } from './ToastContainer';

const DEFAULT_TOAST_DURATION_MS = 5500;
const POLL_INTERVAL_MS = 20000;
const MAX_VISIBLE_TOASTS = 4;

export interface ShowToastOptions {
  toastType?: NotificationToastType;
  title: string;
  message: string;
  destinationPath?: string | null;
  notificationId?: string | null;
  durationMs?: number;
}

export interface NotificationContextValue {
  notifications: SafeNotificationDto[];
  unreadCount: number;
  isLoadingNotifications: boolean;
  showToast: (options: ShowToastOptions) => string;
  dismissToast: (id: string) => void;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined
);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notifications, setNotifications] = useState<SafeNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);

  const timersRef = useRef<Map<string, number>>(new Map());
  const cursorRef = useRef<string | null>(null);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedUserIdRef = useRef<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((options: ShowToastOptions): string => {
    const id =
      options.notificationId ||
      `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const durationMs =
      options.durationMs && options.durationMs > 0
        ? options.durationMs
        : DEFAULT_TOAST_DURATION_MS;

    setToasts((prev) => {
      const deduped = prev.filter((item) => item.id !== id);
      const next: ToastItem[] = [
        {
          id,
          toastType: options.toastType ?? 'INFO',
          title: options.title,
          message: options.message,
          destinationPath: options.destinationPath ?? null,
          notificationId: options.notificationId ?? null,
          durationMs,
        },
        ...deduped,
      ];
      return next.slice(0, MAX_VISIBLE_TOASTS);
    });

    const oldTimer = timersRef.current.get(id);
    if (oldTimer !== undefined) {
      window.clearTimeout(oldTimer);
    }
    const timerId = window.setTimeout(() => {
      timersRef.current.delete(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, durationMs);
    timersRef.current.set(id, timerId);

    return id;
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const mergeIncomingNotifications = useCallback(
    (incoming: SafeNotificationDto[], showPopupForNew: boolean) => {
      if (incoming.length === 0) return;

      setNotifications((prev) => {
        const byId = new Map<string, SafeNotificationDto>();
        for (const item of incoming) {
          byId.set(item.id, item);
        }
        for (const existing of prev) {
          if (!byId.has(existing.id)) {
            byId.set(existing.id, existing);
          }
        }
        return Array.from(byId.values())
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
          .slice(0, 40);
      });

      for (const notif of incoming) {
        const alreadySeen = seenNotificationIdsRef.current.has(notif.id);
        seenNotificationIdsRef.current.add(notif.id);
        if (showPopupForNew && !alreadySeen && !notif.isRead) {
          showToast({
            toastType: notif.toastType,
            title: notif.title,
            message: notif.message,
            destinationPath: notif.destinationPath,
            notificationId: notif.id,
          });
        }
      }
    },
    [showToast]
  );

  const pollNotifications = useCallback(
    async (isInitial = false) => {
      if (!isAuthenticated || !user?.id || user.role !== 'VERIFICATION_OFFICER') {
        return;
      }
      try {
        if (isInitial) setIsLoadingNotifications(true);
        const result = await fetchNotificationsApi(
          isInitial || !cursorRef.current
            ? { limit: 30 }
            : { since: cursorRef.current, limit: 30 }
        );
        const nextCursor = result.cursor ?? result.serverTime;
        if (nextCursor) {
          cursorRef.current = nextCursor;
        }
        setUnreadCount(result.unreadCount);

        if (isInitial) {
          const recentCutoffMs = Date.now() - 3 * 60 * 1000;
          setNotifications(result.notifications);
          for (const notif of result.notifications) {
            const isRecentUnread =
              !notif.isRead &&
              new Date(notif.createdAt).getTime() >= recentCutoffMs;
            const seenBefore = seenNotificationIdsRef.current.has(notif.id);
            seenNotificationIdsRef.current.add(notif.id);
            if (isRecentUnread && !seenBefore) {
              showToast({
                toastType: notif.toastType,
                title: notif.title,
                message: notif.message,
                destinationPath: notif.destinationPath,
                notificationId: notif.id,
              });
            }
          }
        } else {
          mergeIncomingNotifications(result.notifications, true);
        }
      } catch {
        // Silent background polling failure; never interrupt officer workflow
      } finally {
        if (isInitial) setIsLoadingNotifications(false);
      }
    },
    [isAuthenticated, user?.id, user?.role, mergeIncomingNotifications, showToast]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id || user.role !== 'VERIFICATION_OFFICER') {
      setNotifications([]);
      setUnreadCount(0);
      cursorRef.current = null;
      seenNotificationIdsRef.current.clear();
      initialLoadedUserIdRef.current = null;
      return;
    }

    const isNewUserSession = initialLoadedUserIdRef.current !== user.id;
    if (isNewUserSession) {
      cursorRef.current = null;
      seenNotificationIdsRef.current.clear();
      initialLoadedUserIdRef.current = user.id;
      void pollNotifications(true);
    }

    const intervalId = window.setInterval(() => {
      void pollNotifications(false);
    }, POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pollNotifications(false);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [isAuthenticated, user?.id, user?.role, pollNotifications]);

  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      const updated = await markNotificationReadApi(notificationId);
      setNotifications((prev) => {
        const wasUnread = prev.some((n) => n.id === notificationId && !n.isRead);
        if (wasUnread) {
          setUnreadCount((count) => Math.max(0, count - 1));
        }
        return prev.map((n) => (n.id === notificationId ? updated : n));
      });
    } catch {
      // Keep UI responsive even if mark-read fails transiently
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await markAllNotificationsReadApi();
      const readAt = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.isRead ? n : { ...n, isRead: true, readAt }))
      );
      setUnreadCount(0);
    } catch {
      // Ignore transient mark-all failures
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    await pollNotifications(false);
  }, [pollNotifications]);

  const handleClickToast = useCallback(
    (toast: ToastItem) => {
      dismissToast(toast.id);
      if (toast.notificationId) {
        void markAsRead(toast.notificationId);
      }
      if (toast.destinationPath) {
        navigate(toast.destinationPath);
      }
    },
    [dismissToast, markAsRead, navigate]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      unreadCount,
      isLoadingNotifications,
      showToast,
      dismissToast,
      markAsRead,
      markAllAsRead,
      refreshNotifications,
    }),
    [
      notifications,
      unreadCount,
      isLoadingNotifications,
      showToast,
      dismissToast,
      markAsRead,
      markAllAsRead,
      refreshNotifications,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        onClickToast={handleClickToast}
      />
    </NotificationContext.Provider>
  );
}

export function useNotificationContext(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside a ToastProvider.');
  }
  return ctx;
}
