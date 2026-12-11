import {
  Activity,
  ArrowLeft,
  Check,
  HandHeart,
  MapPin,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import type {
  CommunityMemberPreview,
  DonorCommunityPreview,
  DonorDonationPreview,
} from './d-donor.types';
import {
  CommunityRoleBadge,
  ContributionStatusBadge,
  MembershipStatusBadge,
} from './d-status-badge';

export interface CommunityDetailProps {
  community: DonorCommunityPreview;
  communityDonations: DonorDonationPreview[];
  isLoadingDonations?: boolean;
  donationsError?: string | null;
  onRetryDonations?: () => void;
  onBack: () => void;
  onJoinRequest: (communityId: string) => void;
  onUpdateMemberStatus: (
    communityId: string,
    memberId: string,
    nextStatus: 'ACTIVE' | 'REJECTED' | 'REMOVED'
  ) => void;
  onContributeForCommunity: (communityId: string) => void;
}

export function CommunityDetail({
  community,
  communityDonations,
  isLoadingDonations = false,
  donationsError = null,
  onRetryDonations,
  onBack,
  onJoinRequest,
  onUpdateMemberStatus,
  onContributeForCommunity,
}: CommunityDetailProps) {
  const canManageMembers =
    community.currentUserStatus === 'ACTIVE' &&
    (community.currentUserRole === 'CREATOR' ||
      community.currentUserRole === 'ADMIN');

  const isActiveMember = community.currentUserStatus === 'ACTIVE';
  const isPendingMember = community.currentUserStatus === 'PENDING';

  return (
    <section aria-label="Community details" className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Communities
      </button>

      <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)] sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {community.currentUserRole && (
                <CommunityRoleBadge role={community.currentUserRole} />
              )}
              {community.currentUserStatus && (
                <MembershipStatusBadge status={community.currentUserStatus} />
              )}
            </div>

            <h2 className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
              {community.name}
            </h2>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium text-[#8A6A5C]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                {community.area}, {community.city}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                {community.activeMemberCount} active members
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                Created by {community.creatorName}
              </span>
            </div>

            <p className="max-w-2xl text-sm leading-relaxed text-[#2B1A12]/85">
              {community.description}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            {isActiveMember ? (
              <Button
                variant="primary"
                icon={HandHeart}
                onClick={() => onContributeForCommunity(community.id)}
              >
                Contribute as Community
              </Button>
            ) : isPendingMember ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-5 py-3 text-xs font-semibold text-[#3A2016]">
                <UserCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                Join Request Pending Approval
              </span>
            ) : (
              <Button
                variant="primary"
                icon={UserPlus}
                onClick={() => onJoinRequest(community.id)}
              >
                Request to Join
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)] lg:col-span-7">
          <div>
            <h3 className="font-display text-xl text-[#2B1A12]">
              Members &amp; Permissions
            </h3>
            <p className="text-xs text-[#8A6A5C]">
              {canManageMembers
                ? 'Active creators and admins can approve pending join requests or manage members.'
                : 'Only active creators and admins can manage community membership.'}
            </p>
          </div>

          <ul className="space-y-3">
            {community.members.map((member: CommunityMemberPreview) => {
              const showApproveReject =
                canManageMembers && member.status === 'PENDING';
              const showRemove =
                canManageMembers &&
                member.status === 'ACTIVE' &&
                member.role !== 'CREATOR';

              return (
                <li
                  key={member.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#2B1A12]">
                        {member.name}
                      </p>
                      <CommunityRoleBadge role={member.role} />
                      <MembershipStatusBadge status={member.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#8A6A5C]">
                      {member.joinedAtLabel}
                    </p>
                  </div>

                  {(showApproveReject || showRemove) && (
                    <div className="flex flex-wrap gap-2">
                      {showApproveReject && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMemberStatus(
                                community.id,
                                member.id,
                                'ACTIVE'
                              )
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#3A2016] px-3 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMemberStatus(
                                community.id,
                                member.id,
                                'REJECTED'
                              )
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#A8382A]/40 bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#A8382A] transition-colors hover:bg-[#A8382A]/10"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Reject
                          </button>
                        </>
                      )}

                      {showRemove && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMemberStatus(
                              community.id,
                              member.id,
                              'REMOVED'
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#8A6A5C] transition-colors hover:border-[#A8382A]/40 hover:text-[#A8382A]"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)]">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              <h3 className="font-display text-xl text-[#2B1A12]">
                Recent Activity
              </h3>
            </div>
            <ul className="mt-4 space-y-3">
              {community.activities.map((activity) => (
                <li
                  key={activity.id}
                  className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5"
                >
                  <p className="text-xs font-semibold text-[#2B1A12]">
                    {activity.actorName}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#8A6A5C]">
                    {activity.summary}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[#B85F38]">
                    {activity.timestampLabel}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)]">
            <h3 className="font-display text-xl text-[#2B1A12]">
              Community Contributions
            </h3>
            <p className="mt-1 text-xs text-[#8A6A5C]">
              Shows the actual donor behind every contribution.
            </p>
            {isLoadingDonations ? (
              <p
                role="status"
                className="mt-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs text-[#8A6A5C]"
              >
                Loading community contributions...
              </p>
            ) : donationsError ? (
              <div
                role="alert"
                className="mt-4 space-y-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 p-4 text-xs text-[#A8382A]"
              >
                <p>{donationsError}</p>
                {onRetryDonations && (
                  <button
                    type="button"
                    onClick={onRetryDonations}
                    className="cursor-pointer rounded-full bg-[#3A2016] px-3 py-1 text-[11px] font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : communityDonations.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs text-[#8A6A5C]">
                No community donations recorded yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {communityDonations.map((donation) => (
                  <li
                    key={donation.id}
                    className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#2B1A12]">
                        {donation.needTitle}
                      </p>
                      <ContributionStatusBadge status={donation.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#8A6A5C]">
                      {donation.quantity} {donation.unit} → {donation.institutionName}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-[#3A2016]">
                      Donor: {donation.actualDonorName} ·{' '}
                      <span className="font-normal text-[#8A6A5C]">
                        {donation.submittedAtLabel}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
