import { Building2, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useRestaurant } from '../data/r-restaurant-context';
import type { RestaurantDonation } from '../types/r-types';
import { RestaurantDonationStatusBadge } from './r-status-badge';

export function RestaurantDonationCard({
  donation,
}: {
  donation: RestaurantDonation;
}) {
  const { basePath } = useRestaurant();
  return (
    <Link
      to={`${basePath}/offers/${donation.id}`}
      className="hridaya-card-interactive flex h-full cursor-pointer flex-col justify-between rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 shadow-[0_2px_10px_rgba(80,40,20,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016]">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug text-[#2B1A12] break-words">
                {donation.institutionName}
              </p>
              <p className="mt-0.5 text-xs font-medium text-[#8A6A5C] break-words">
                {donation.foodName}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#3A2016]">
                {donation.quantity} {donation.unit.toLowerCase()}
              </p>
            </div>

            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#8A6A5C]" aria-hidden="true" />
          </div>

          {donation.status === 'CANCELLED' && donation.cancellationReason && (
            <p className="mt-2 line-clamp-2 text-[11px] text-rose-800 break-words">
              Cancelled: {donation.cancellationReason}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6]/80 pt-3">
        <RestaurantDonationStatusBadge status={donation.status} />
        <span className="text-[11px] font-medium text-[#8A6A5C]">
          {donation.submittedAtLabel}
        </span>
      </div>
    </Link>
  );
}
