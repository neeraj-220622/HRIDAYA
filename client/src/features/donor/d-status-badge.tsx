import { Check, Gift, PackageCheck } from 'lucide-react';
import type { SafePickupCoordinationDto } from '../../types/pickup';
import {
  deriveDonationWorkflowStage,
  type DonationWorkflowStage,
  getDonationWorkflowMeta,
} from '../../utils/donationWorkflow';
import type {
  CommunityRole,
  ContributionStepStatus,
  DonationContributionType,
  DonationKind,
  MembershipStatus,
  NeedUrgency,
  OccasionRequestStatus,
} from './d-donor.types';

const URGENCY_STYLES: Record<NeedUrgency, string> = {
  CRITICAL: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  HIGH: 'border-[#B85F38]/40 bg-[#E9B68F]/45 text-[#3A2016]',
  MEDIUM: 'border-[#EBD4C6] bg-[#F2D9C9] text-[#3A2016]',
  LOW: 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]',
};

const ROLE_STYLES: Record<CommunityRole, string> = {
  CREATOR: 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]',
  ADMIN: 'border-[#B85F38]/45 bg-[#E9B68F]/45 text-[#3A2016]',
  MEMBER: 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]',
};

const MEMBERSHIP_STYLES: Record<MembershipStatus, string> = {
  ACTIVE: 'border-[#3A2016]/25 bg-[#E9B68F]/40 text-[#3A2016]',
  PENDING: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#B85F38]',
  REJECTED: 'border-[#A8382A]/30 bg-[#A8382A]/10 text-[#A8382A]',
  REMOVED: 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]',
};

const OCCASION_STATUS_STYLES: Record<OccasionRequestStatus, string> = {
  PENDING: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#B85F38]',
  APPROVED: 'border-[#3A2016]/25 bg-[#E9B68F]/50 text-[#3A2016]',
  REJECTED: 'border-[#A8382A]/30 bg-[#A8382A]/10 text-[#A8382A]',
};

export function UrgencyBadge({ urgency }: { urgency: NeedUrgency }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase ${URGENCY_STYLES[urgency]}`}
    >
      {urgency}
    </span>
  );
}

export function CommunityRoleBadge({ role }: { role: CommunityRole }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${ROLE_STYLES[role]}`}
    >
      {role}
    </span>
  );
}

export function MembershipStatusBadge({ status }: { status: MembershipStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${MEMBERSHIP_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function ContributionTypeBadge({
  type,
  communityName,
}: {
  type: DonationContributionType;
  communityName?: string;
}) {
  if (type === 'COMMUNITY') {
    return (
      <span className="inline-flex items-center rounded-full border border-[#B85F38]/40 bg-[#E9B68F]/40 px-3 py-0.5 text-[11px] font-semibold text-[#3A2016]">
        Community{communityName ? ` · ${communityName}` : ''}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-0.5 text-[11px] font-semibold text-[#8A6A5C]">
      Individual
    </span>
  );
}

export function ContributionStatusBadge({
  status,
  pickupCoordination,
}: {
  status: ContributionStepStatus;
  pickupCoordination?: SafePickupCoordinationDto | null;
}) {
  const stage = deriveDonationWorkflowStage(status, pickupCoordination);
  const meta = getDonationWorkflowMeta(stage, 'DONOR');

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function OccasionStatusBadge({
  status,
}: {
  status: OccasionRequestStatus;
}) {
  const label =
    status === 'PENDING'
      ? 'Pending'
      : status === 'APPROVED'
        ? 'Approved'
        : 'Rejected';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${OCCASION_STATUS_STYLES[status]}`}
    >
      {label}
    </span>
  );
}

const STEPPER_STAGES: ReadonlyArray<{
  key: 'SUBMITTED' | 'ACCEPTED' | 'CONFIRMED' | 'PICKED_UP' | 'DELIVERED' | 'RECEIVED';
  label: string;
}> = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'CONFIRMED', label: 'Pickup' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'RECEIVED', label: 'Completed' },
];

function resolveStepperIndex(stage: DonationWorkflowStage): number {
  switch (stage) {
    case 'CONTRIBUTION_SUBMITTED':
      return 0;
    case 'CONTRIBUTION_ACCEPTED':
    case 'PICKUP_PROPOSED':
    case 'PICKUP_CHANGES_REQUESTED':
      return 1;
    case 'PICKUP_CONFIRMED':
      return 2;
    case 'PICKED_UP':
      return 3;
    case 'DELIVERED':
      return 4;
    case 'RECEIPT_CONFIRMED':
      return 5;
    default:
      return 0;
  }
}

export function DonationKindBadge({ kind }: { kind?: DonationKind }) {
  if (kind === 'DIRECT_OFFER') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/40 bg-[#E9B68F]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
        <Gift className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
        Direct Offer
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E5043]">
      <PackageCheck className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
      Need Fulfilment
    </span>
  );
}

export function ContributionProgressStepper({
  status,
  pickupCoordination,
}: {
  status: ContributionStepStatus;
  pickupCoordination?: SafePickupCoordinationDto | null;
}) {
  if (status === 'CANCELLED' || status === 'REJECTED') {
    return (
      <div className="rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs font-semibold text-[#A8382A]">
        {status === 'REJECTED'
          ? 'This contribution was declined by the institution.'
          : 'This contribution was cancelled.'}
      </div>
    );
  }

  const stage = deriveDonationWorkflowStage(status, pickupCoordination);
  const activeIndex = resolveStepperIndex(stage);

  return (
    <div className="grid grid-cols-6 gap-1">
      {STEPPER_STAGES.map((stage, index) => {
        const completed = index <= activeIndex;
        return (
          <div key={stage.key} className="flex flex-col items-center text-center">
            <div className="flex w-full items-center">
              <div
                className={`h-0.5 flex-1 ${
                  index === 0
                    ? 'bg-transparent'
                    : index <= activeIndex
                      ? 'bg-[#B85F38]'
                      : 'bg-[#EBD4C6]'
                }`}
              />
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                  completed
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]'
                }`}
              >
                {completed ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <div
                className={`h-0.5 flex-1 ${
                  index === STEPPER_STAGES.length - 1
                    ? 'bg-transparent'
                    : index < activeIndex
                      ? 'bg-[#B85F38]'
                      : 'bg-[#EBD4C6]'
                }`}
              />
            </div>
            <span
              className={`mt-1.5 text-[11px] font-semibold ${
                completed ? 'text-[#2B1A12]' : 'text-[#8A6A5C]'
              }`}
            >
              {stage.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
