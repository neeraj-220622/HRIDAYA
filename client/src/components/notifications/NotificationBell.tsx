import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../hooks/useNotifications';
import { resolveNotificationDestination } from '../../utils/notificationDestination';
import { useAICompanionContext } from '../chatbot/chatbot.context';

function formatRelativeTime(isoDate: string): string {
  const diffSec = Math.max(
    0,
    Math.round((Date.now() - new Date(isoDate).getTime()) / 1000)
  );
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export function NotificationBell({ className = '' }: { className?: string }) {
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useNotifications();
  const navigate = useNavigate();
  const aiContext = useAICompanionContext();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef(0);

  useEffect(() => {
    const nonce = aiContext?.notificationsOpenNonce ?? 0;
    if (nonce > 0 && nonce !== lastTriggerRef.current) {
      lastTriggerRef.current = nonce;
      setOpen(true);
      void refreshNotifications();
    }
  }, [aiContext?.notificationsOpenNonce, refreshNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) {
            void refreshNotifications();
          }
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] shadow-xs transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-[#B85F38] px-1 py-0.5 text-[10px] font-bold leading-none text-[#FCF4EE]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_18px_40px_rgba(58,32,22,0.18)] sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-[#EBD4C6] bg-[#F6E8DF]/80 px-4 py-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                Notifications
              </h3>
              <p className="text-[11px] text-[#8A6A5C]">
                {unreadCount > 0
                  ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}`
                  : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  void markAllAsRead();
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#3A2016] px-2.5 py-1 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
              >
                <CheckCheck className="h-3 w-3" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-[#EBD4C6]/60 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#8A6A5C]">
                No notifications yet. Live updates on requests, pickups, and approvals will appear here.
              </p>
            ) : (
              notifications.map((notif) => {
                const destination = resolveNotificationDestination(notif);
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      if (!notif.isRead) {
                        void markAsRead(notif.id);
                      }
                      setOpen(false);
                      if (destination) {
                        navigate(destination, {
                          state: { notificationNonce: Date.now() },
                        });
                      }
                    }}
                    className={`group flex w-full cursor-pointer items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#F2D9C9]/45 ${
                      notif.isRead ? 'opacity-80 hover:opacity-100' : 'bg-[#FFF9F4]'
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        notif.isRead ? 'bg-transparent' : 'bg-[#B85F38]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-[#2B1A12] group-hover:text-[#B85F38]">
                          {notif.title}
                        </span>
                        <span className="shrink-0 text-[10px] text-[#8A6A5C]">
                          {formatRelativeTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#5E453B]">
                        {notif.message}
                      </p>
                      {destination && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B85F38] group-hover:underline">
                          View details
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
