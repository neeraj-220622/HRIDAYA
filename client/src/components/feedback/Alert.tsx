import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { FEEDBACK_TOKENS, type FeedbackVariant } from './feedback.tokens';

export interface AlertProps {
  variant?: FeedbackVariant;
  title?: string;
  description?: ReactNode;
  children?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

export function Alert({
  variant = 'info',
  title,
  description,
  children,
  onDismiss,
  className = '',
}: AlertProps) {
  const token = FEEDBACK_TOKENS[variant];
  const { Icon } = token;

  return (
    <div
      role={token.role}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-xs shadow-[0_2px_10px_rgba(80,40,20,0.05)] ${token.container} ${className}`}
    >
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${token.chip}`}
      >
        <Icon className={`h-4 w-4 ${token.icon}`} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1 space-y-0.5">
        {title && (
          <p className="font-semibold leading-snug tracking-wide">{title}</p>
        )}
        {description && (
          <p className="leading-relaxed opacity-90">{description}</p>
        )}
        {children}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="mt-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 transition-colors hover:bg-[#3A2016]/10 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
