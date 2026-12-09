import { Building2, User, Utensils } from 'lucide-react';
import {
  CONTRIBUTION_SOURCE_LABELS,
  CONTRIBUTION_STATUS_META,
  type ContributionSourceType,
  type ContributionStatus,
} from './i-contribution.types';

export function ContributionStatusBadge({ status }: { status: ContributionStatus }) {
  const meta = CONTRIBUTION_STATUS_META[status] ?? CONTRIBUTION_STATUS_META.SUBMITTED;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function ContributionSourceBadge({
  sourceType,
}: {
  sourceType: ContributionSourceType;
}) {
  const Icon =
    sourceType === 'COMMUNITY'
      ? Building2
      : sourceType === 'RESTAURANT'
        ? Utensils
        : User;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
      <Icon className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
      <span>{CONTRIBUTION_SOURCE_LABELS[sourceType] ?? sourceType}</span>
    </span>
  );
}
