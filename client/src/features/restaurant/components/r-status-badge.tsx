import { AlertTriangle, Ban, CheckCircle2, Clock, Truck, XCircle } from 'lucide-react';
import type { DonationStatus, UrgencyLevel } from '../types/r-types';

const URGENCY_STYLES: Record<
  UrgencyLevel,
  { label: string; className: string }
> = {
  HIGH: {
    label: 'High Urgency',
    className: 'bg-[#A8382A]/12 text-[#A8382A] border-[#A8382A]/30',
  },
  MEDIUM: {
    label: 'Medium',
    className: 'bg-[#B85F38]/14 text-[#B85F38] border-[#B85F38]/30',
  },
  LOW: {
    label: 'Low',
    className: 'bg-[#E9B68F]/45 text-[#3A2016] border-[#EBD4C6]',
  },
};

export function RestaurantUrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const style = URGENCY_STYLES[urgency] ?? URGENCY_STYLES.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.className}`}
    >
      {urgency === 'HIGH' && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
      {style.label}
    </span>
  );
}

const DONATION_STATUS_STYLES: Record<
  DonationStatus,
  { label: string; className: string; icon: typeof Clock }
> = {
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    className: 'bg-[#E9B68F]/45 text-[#3A2016] border-[#EBD4C6]',
    icon: Clock,
  },
  ACCEPTED: {
    label: 'Accepted',
    className: 'bg-[#B85F38]/15 text-[#B85F38] border-[#B85F38]/35',
    icon: CheckCircle2,
  },
  IN_PROGRESS: {
    label: 'In Progress',
    className: 'bg-[#F2D9C9] text-[#3A2016] border-[#B85F38]/35',
    icon: Truck,
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-[#3A2016] text-[#FCF4EE] border-[#3A2016]',
    icon: CheckCircle2,
  },
  CANCELLED: {
    label: 'Cancelled',
    className:
      'bg-[var(--hridaya-error-bg)] text-[var(--hridaya-error-text)] border-[var(--hridaya-error-border)]',
    icon: Ban,
  },
  REJECTED: {
    label: 'Declined',
    className:
      'bg-[var(--hridaya-error-bg)] text-[var(--hridaya-error-text)] border-[var(--hridaya-error-border)]',
    icon: XCircle,
  },
  EXPIRED: {
    label: 'Expired',
    className:
      'bg-[var(--hridaya-warning-bg)] text-[var(--hridaya-warning-text)] border-[var(--hridaya-warning-border)]',
    icon: Clock,
  },
};

export function RestaurantDonationStatusBadge({ status }: { status: DonationStatus }) {
  const style = DONATION_STATUS_STYLES[status];
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${style.className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}
