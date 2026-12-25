import { useEffect } from 'react';
import { X } from 'lucide-react';
import { FEEDBACK_TOKENS, type FeedbackVariant } from './feedback.tokens';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: FeedbackVariant;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'warning',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;
  const token = FEEDBACK_TOKENS[variant];
  const { Icon } = token;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hridaya-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A12]/40 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--hridaya-border)] bg-[var(--hridaya-surface)] p-6 shadow-[0_18px_48px_rgba(58,32,22,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${token.chip}`}
            >
              <Icon className={`h-4 w-4 ${token.icon}`} aria-hidden="true" />
            </span>
            <div>
              <h3
                id="hridaya-confirm-title"
                className="font-display text-lg text-[#2B1A12]"
              >
                {title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6E5043]">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close dialog"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A6A5C] transition-colors hover:bg-[#3A2016]/10 hover:text-[#3A2016] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="cursor-pointer rounded-full border border-[var(--hridaya-border)] bg-[var(--hridaya-warm-bg)] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`cursor-pointer rounded-full px-5 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors disabled:opacity-50 ${
              variant === 'error'
                ? 'bg-[#8E3A2C] hover:bg-[#6E2A1F]'
                : 'bg-[#3A2016] hover:bg-[#B85F38]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
