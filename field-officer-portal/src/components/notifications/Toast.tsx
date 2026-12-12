import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import type { NotificationToastType, ToastItem } from '../../types/notification';

interface ToastStyle {
  border: string;
  accentBg: string;
  iconColor: string;
  Icon: typeof Info;
}

const TOAST_STYLES: Record<NotificationToastType, ToastStyle> = {
  SUCCESS: {
    border: 'border-emerald-300 bg-[#FCF4EE] text-[#1F3A2C]',
    accentBg: 'bg-emerald-100 text-emerald-700',
    iconColor: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  INFO: {
    border: 'border-[#E9B68F] bg-[#FCF4EE] text-[#3A2016]',
    accentBg: 'bg-[#E9B68F]/45 text-[#9A4824]',
    iconColor: 'text-[#B85F38]',
    Icon: Info,
  },
  WARNING: {
    border: 'border-amber-300 bg-[#FFF8EB] text-[#4A2E0B]',
    accentBg: 'bg-amber-100 text-amber-800',
    iconColor: 'text-amber-700',
    Icon: AlertTriangle,
  },
  ERROR: {
    border: 'border-rose-300 bg-[#FFF3F3] text-[#5C1A1B]',
    accentBg: 'bg-rose-100 text-rose-700',
    iconColor: 'text-rose-700',
    Icon: XCircle,
  },
};

export interface ToastProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  onClickToast?: (toast: ToastItem) => void;
}

export function Toast({ toast, onDismiss, onClickToast }: ToastProps) {
  const style = TOAST_STYLES[toast.toastType] ?? TOAST_STYLES.INFO;
  const { Icon } = style;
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
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl border p-3.5 shadow-[0_12px_32px_rgba(58,32,22,0.16)] transition-all duration-200 ${
        style.border
      } ${isClickable ? 'cursor-pointer hover:brightness-[0.98]' : ''}`}
    >
      <span
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.accentBg}`}
      >
        <Icon className={`h-4 w-4 ${style.iconColor}`} aria-hidden="true" />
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
