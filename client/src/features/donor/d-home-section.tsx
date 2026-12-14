import {
  ArrowRight,
  Building2,
  CalendarHeart,
  ChevronRight,
  HandHeart,
  History,
  MapPin,
  Users,
} from 'lucide-react';
import { formatDonorDistance } from './d-donor.service';
import type {
  DonorNeedPreview,
  SpecialOccasionRequestPreview,
} from './d-donor.types';
import {
  OccasionStatusBadge,
  UrgencyBadge,
} from './d-status-badge';

export interface DonorHomeSectionProps {
  donorName: string;
  isCommunityRep?: boolean;
  urgentNeeds: DonorNeedPreview[];
  occasionRequests: SpecialOccasionRequestPreview[];
  onDonateToNeed: () => void;
  onStartSpecialOccasion: () => void;
  onOpenMyGiving: () => void;
  onOpenMyCommunity: () => void;
  onSelectNeed: (need: DonorNeedPreview) => void;
  onViewOccasionRequests: () => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function DonorHomeSection({
  donorName,
  isCommunityRep = false,
  urgentNeeds,
  occasionRequests,
  onDonateToNeed,
  onStartSpecialOccasion,
  onOpenMyGiving,
  onOpenMyCommunity,
  onSelectNeed,
  onViewOccasionRequests,
}: DonorHomeSectionProps) {
  const firstName = donorName.split(' ')[0] || donorName;

  const quickActions = [
    {
      title: 'Donate to a Need',
      subtitle: 'Fulfil verified items',
      icon: HandHeart,
      onClick: onDonateToNeed,
    },
    ...(!isCommunityRep
      ? [
          {
            title: 'Special Occasion',
            subtitle: 'Birthdays & milestones',
            icon: CalendarHeart,
            onClick: onStartSpecialOccasion,
          },
        ]
      : []),
    {
      title: 'My Giving',
      subtitle: 'Track & schedule',
      icon: History,
      onClick: onOpenMyGiving,
    },
    {
      title: 'My Community',
      subtitle: 'Drives & circles',
      icon: Users,
      onClick: onOpenMyCommunity,
    },
  ];

  return (
    <section aria-label="Donor home overview" className="space-y-6">
      <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)] sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
                A Little From You
              </p>
            </div>
            <h1 className="mt-1.5 font-display text-3xl text-[#2B1A12] sm:text-4xl">
              {getTimeGreeting()}, {firstName}!
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#8A6A5C]">
              Celebrate your special days by sharing joy, or fulfil an urgent
              verified need near you.
            </p>
          </div>
        </div>

        <div className={`mt-6 grid grid-cols-2 gap-3.5 ${isCommunityRep ? 'sm:grid-cols-3' : 'sm:grid-cols-4'}`}>
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.title}
                type="button"
                onClick={action.onClick}
                className="hridaya-card-interactive flex cursor-pointer flex-col items-start gap-2.5 rounded-[20px] border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4 text-left transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#2B1A12]">
                    {action.title}
                  </p>
                  <p className="text-xs text-[#8A6A5C]">{action.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className={`space-y-4 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)] ${isCommunityRep ? 'lg:col-span-12' : 'lg:col-span-7'}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl text-[#2B1A12]">
                Urgent Needs Near You
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Verified institutions actively awaiting support
              </p>
            </div>
            <button
              type="button"
              onClick={onDonateToNeed}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5">
            {urgentNeeds.length === 0 ? (
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 text-center text-xs text-[#8A6A5C]">
                No open institutional needs available right now. Check back soon.
              </div>
            ) : (
            urgentNeeds.slice(0, 3).map((need) => (
              <button
                key={need.id}
                type="button"
                onClick={() => onSelectNeed(need)}
                className="hridaya-card-interactive flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-left transition-colors hover:border-[#B85F38] sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3A2016]">
                      <Building2
                        className="h-3.5 w-3.5 shrink-0 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{need.institutionName}</span>
                    </span>
                    <UrgencyBadge urgency={need.urgency} />
                  </div>
                  <p className="text-[15px] font-semibold leading-snug text-[#2B1A12] break-words">
                    {need.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#8A6A5C]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                      {need.area}, {need.city} ·{' '}
                      {formatDonorDistance(need.distanceKm, need.distanceLabel, need.distanceAccuracy)}
                    </span>
                    <span className="rounded-full bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-bold text-[#B85F38]">
                      {need.remainingQuantity} {need.unit} left
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-[#8A6A5C]"
                  aria-hidden="true"
                />
              </button>
            ))
            )}
          </div>
        </div>

        {!isCommunityRep && (
          <div className="space-y-4 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)] lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">
                  Occasion Requests
                </h2>
                <p className="text-xs text-[#8A6A5C]">
                  Celebrate with Purpose visits
                </p>
              </div>
              <button
                type="button"
                onClick={onViewOccasionRequests}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]"
              >
                Track ({occasionRequests.length})
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              {occasionRequests.length === 0 ? (
                <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 text-center text-xs text-[#8A6A5C]">
                  No special occasion requests yet. Plan a celebration visit below.
                </div>
              ) : (
              occasionRequests.slice(0, 3).map((req) => (
                <button
                  key={req.id}
                  type="button"
                  onClick={onViewOccasionRequests}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-left transition-colors hover:border-[#B85F38]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#2B1A12]">
                      {req.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#8A6A5C]">
                      {req.institutionName} · {req.occasionDate}
                    </p>
                  </div>
                  <OccasionStatusBadge status={req.status} />
                </button>
              ))
              )}
            </div>

            <button
              type="button"
              onClick={onStartSpecialOccasion}
              className="w-full cursor-pointer rounded-full bg-[#3A2016] px-5 py-3 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
            >
              Plan a New Special Occasion →
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
