import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type FeedbackVariant = 'success' | 'warning' | 'error' | 'info';

export interface FeedbackVariantToken {
  container: string;
  chip: string;
  icon: string;
  badge: string;
  role: 'status' | 'alert';
  Icon: typeof Info;
}

/**
 * Centralised HRIDAYA feedback design tokens derived from the brand's
 * warm cream, peach, terracotta, and chocolate-brown palette.
 */
export const FEEDBACK_TOKENS: Record<FeedbackVariant, FeedbackVariantToken> = {
  success: {
    container:
      'bg-[var(--hridaya-success-bg)] border-[var(--hridaya-success-border)] text-[var(--hridaya-success-text)]',
    chip: 'bg-[var(--hridaya-success-chip)] text-[var(--hridaya-success-icon)]',
    icon: 'text-[var(--hridaya-success-icon)]',
    badge:
      'bg-[var(--hridaya-success-bg)] border-[var(--hridaya-success-border)] text-[var(--hridaya-success-text)]',
    role: 'status',
    Icon: CheckCircle2,
  },
  warning: {
    container:
      'bg-[var(--hridaya-warning-bg)] border-[var(--hridaya-warning-border)] text-[var(--hridaya-warning-text)]',
    chip: 'bg-[var(--hridaya-warning-chip)] text-[var(--hridaya-warning-icon)]',
    icon: 'text-[var(--hridaya-warning-icon)]',
    badge:
      'bg-[var(--hridaya-warning-bg)] border-[var(--hridaya-warning-border)] text-[var(--hridaya-warning-text)]',
    role: 'status',
    Icon: AlertTriangle,
  },
  error: {
    container:
      'bg-[var(--hridaya-error-bg)] border-[var(--hridaya-error-border)] text-[var(--hridaya-error-text)]',
    chip: 'bg-[var(--hridaya-error-chip)] text-[var(--hridaya-error-icon)]',
    icon: 'text-[var(--hridaya-error-icon)]',
    badge:
      'bg-[var(--hridaya-error-bg)] border-[var(--hridaya-error-border)] text-[var(--hridaya-error-text)]',
    role: 'alert',
    Icon: XCircle,
  },
  info: {
    container:
      'bg-[var(--hridaya-info-bg)] border-[var(--hridaya-info-border)] text-[var(--hridaya-info-text)]',
    chip: 'bg-[var(--hridaya-info-chip)] text-[var(--hridaya-info-icon)]',
    icon: 'text-[var(--hridaya-info-icon)]',
    badge:
      'bg-[var(--hridaya-info-bg)] border-[var(--hridaya-info-border)] text-[var(--hridaya-info-text)]',
    role: 'status',
    Icon: Info,
  },
};
