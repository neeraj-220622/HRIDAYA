import { Building2, ChevronRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useRestaurant } from '../data/r-restaurant-context';
import { formatRestaurantDistance } from '../data/r-service';
import type { FoodRequestItem } from '../types/r-types';
import { RestaurantUrgencyBadge } from './r-status-badge';

export interface RequestCardProps {
  request: FoodRequestItem;
  compact?: boolean;
}

export function RestaurantRequestCard({ request, compact = false }: RequestCardProps) {
  const { basePath } = useRestaurant();
  const unitLower = (request.unitLabel || request.unit).toLowerCase();
  const progressPercent =
    request.totalQuantity > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((request.fulfilledQuantity / request.totalQuantity) * 100))
        )
      : 0;
  const locality = [request.area, request.city].filter(Boolean).join(', ');

  return (
    <div className="hridaya-card-interactive rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 shadow-[0_2px_10px_rgba(80,40,20,0.08)] sm:p-5">
      <div className="flex items-start gap-3.5">
        <Link
          to={`${basePath}/institutions/${request.institutionId}`}
          aria-label={`View ${request.institutionName} details`}
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
        >
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                to={`${basePath}/institutions/${request.institutionId}`}
                className="block cursor-pointer truncate text-sm font-bold text-[#2B1A12] hover:text-[#B85F38] focus-visible:outline-none focus-visible:underline"
              >
                {request.institutionName}
              </Link>
              <p className="truncate text-xs font-medium text-[#8A6A5C]">
                {request.institutionTypeLabel}
                {locality ? ` • ${locality}` : ''}
              </p>
              {request.isDirectRequestToMe && (
                <span className="mt-1 inline-flex items-center rounded-full border border-[#B85F38]/40 bg-[#F2D9C9]/75 px-2.5 py-0.5 text-[10px] font-bold text-[#3A2016]">
                  Direct Request from Institution
                </span>
              )}
            </div>

            <Link
              to={`${basePath}/requests/${request.id}`}
              aria-label={`Open ${request.foodTitle} request details`}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A6A5C] transition-colors hover:bg-[#F2D9C9] hover:text-[#3A2016]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <Link
            to={`${basePath}/requests/${request.id}`}
            className="mt-2 block cursor-pointer focus-visible:outline-none"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-[#3A2016]">
                {request.foodTitle}
              </p>
              <span className="rounded-full bg-[#F6E8DF] px-2 py-0.5 text-[10px] font-semibold text-[#8A6A5C]">
                {request.foodCategoryLabel}
              </span>
            </div>

            <p className="mt-1 text-xs font-medium text-[#8A6A5C]">
              <strong className="text-[#3A2016]">
                {request.remainingQuantity} / {request.totalQuantity} {unitLower}
              </strong>{' '}
              remaining
              {request.reservedQuantity > 0
                ? ` • ${request.reservedQuantity} ${unitLower} reserved`
                : ''}
            </p>

            {!compact && (
              <div className="r-progress-track mt-2 h-2 w-full">
                <div
                  className={`r-progress-fill h-full ${
                    request.urgency === 'HIGH' ? 'r-progress-fill-urgent' : ''
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}
          </Link>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#8A6A5C]">
              <span className="inline-flex items-center gap-1 font-medium">
                <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                {formatRestaurantDistance(request.distanceKm, request.distanceLabel)}
              </span>
              <span>Need by {request.needByLabel}</span>
            </div>

            <RestaurantUrgencyBadge urgency={request.urgency} />
          </div>
        </div>
      </div>
    </div>
  );
}
