import type { ToastItem } from '../../types/notification';
import { Toast } from './Toast';

export interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onClickToast?: (toast: ToastItem) => void;
}

export function ToastContainer({
  toasts,
  onDismiss,
  onClickToast,
}: ToastContainerProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed left-3 right-3 top-[calc(4.35rem+env(safe-area-inset-top,0px))] z-50 flex flex-col gap-2.5 md:bottom-5 md:left-auto md:right-5 md:top-auto md:w-[24rem]"
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          toast={toast}
          onDismiss={onDismiss}
          onClickToast={onClickToast}
        />
      ))}
    </div>
  );
}
