import type { ReactNode } from 'react';
import { FEEDBACK_TOKENS, type FeedbackVariant } from './feedback.tokens';

export interface StatusBadgeProps {
  variant?: FeedbackVariant;
  label: ReactNode;
  className?: string;
}

export function StatusBadge({
  variant = 'info',
  label,
  className = '',
}: StatusBadgeProps) {
  const token = FEEDBACK_TOKENS[variant];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${token.badge} ${className}`}
    >
      {label}
    </span>
  );
}
