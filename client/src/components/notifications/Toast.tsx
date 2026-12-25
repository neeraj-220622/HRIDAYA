import { X } from 'lucide-react';
import type { NotificationToastType, ToastItem } from '../../types/notification';
import { FEEDBACK_TOKENS, type FeedbackVariant } from '../feedback/feedback.tokens';

const TOAST_VARIANT_MAP: Record<NotificationToastType, FeedbackVariant> = {
  SUCCESS: 'success',
  INFO: 'info',
  WARNING: 'warning',
  ERROR: 'error',
};

export interface ToastProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  onClickToast?: (toast: ToastItem) => void;
}

export function Toast({ toast, onDismiss, onClickToast }: ToastProps) {
  const variant = TOAST_VARIANT_MAP[toast.toastType] ?? 'info';
  const token = FEEDBACK_TOKENS[variant];
  const { Icon } = token;
  const isClickable = Boolean(toast.destinationPath && onClickToast);

  return (
    <div
      role={toast.toastType === 'ERROR' ? 'alert' : 'status'}
      onClick={
        isClickable
          ? () => {
              onClickToast?.(toast);
            }
          : undefined
      }
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl border p-3.5 shadow-[0_12px_32px_rgba(58,32,22,0.14)] transition-all duration-200 ${
        token.container
      } ${isClickable ? 'cursor-pointer hover:brightness-[0.98]' : ''}`}
    >
      <span
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${token.chip}`}
      >
        <Icon className={`h-4 w-4 ${token.icon}`} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold leading-snug tracking-wide">
          {toast.title}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed opacity-90">
          {toast.message}
        </p>
        {toast.destinationPath && (
          <p className="mt-1 text-[11px] font-semibold text-[#B85F38]">
            Click to view details
          </p>
        )}
      </div>

      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={(event) => {
          event.stopPropagation();
          onDismiss(toast.id);
        }}
        className="mt-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 transition-colors hover:bg-[#3A2016]/10 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
