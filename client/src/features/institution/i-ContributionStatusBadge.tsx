import { Building2, Gift, PackageCheck, User, Utensils } from 'lucide-react';
import {
  CONTRIBUTION_SOURCE_LABELS,
  CONTRIBUTION_STATUS_META,
  type ContributionSourceType,
  type ContributionStatus,
  type DonationKind,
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

export function ContributionKindBadge({ kind }: { kind: DonationKind }) {
  if (kind === 'DIRECT_OFFER') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38]/40 bg-[#E9B68F]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
        <Gift className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
        <span>Direct Offer</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E5043]">
      <PackageCheck className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
      <span>Need Fulfilment</span>
    </span>
  );
}
