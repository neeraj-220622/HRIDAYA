import type { ReactNode } from 'react';
import { FEEDBACK_TOKENS, type FeedbackVariant } from './feedback.tokens';

export interface InlineMessageProps {
  variant?: FeedbackVariant;
  children: ReactNode;
  showIcon?: boolean;
  className?: string;
}

export function InlineMessage({
  variant = 'info',
  children,
  showIcon = true,
  className = '',
}: InlineMessageProps) {
  const token = FEEDBACK_TOKENS[variant];
  const { Icon } = token;

  return (
    <div
      role={token.role}
      className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${token.container} ${className}`}
    >
      {showIcon && (
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${token.icon}`} aria-hidden="true" />
      )}
      <span className="leading-relaxed">{children}</span>
    </div>
  );
}
