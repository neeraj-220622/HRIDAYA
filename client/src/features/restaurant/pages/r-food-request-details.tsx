import { useState } from 'react';
import { Clock, Package, Share2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { FoodRequestIllustration } from '../components/r-illustrations';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantUrgencyBadge } from '../components/r-status-badge';
import { useRestaurant } from '../data/r-restaurant-context';
import { formatRestaurantDistance } from '../data/r-service';

export function RestaurantFoodRequestDetailsPage() {
  const { requestId } = useParams<{ requestId: string }>();
  const navigate = useNavigate();
  const { basePath, getRequestById } = useRestaurant();
  const [shareNote, setShareNote] = useState<string | null>(null);

  const request = requestId ? getRequestById(requestId) : undefined;

  if (!request) {
    return (
      <RestaurantShell
        activeSection="explore"
        title="Food Request"
        backTo={`${basePath}/explore`}
      >
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <p className="font-display text-xl text-[#2B1A12]">
            Food request not found
          </p>
          <p className="mt-2 text-sm text-[#8A6A5C]">
            This demo food request could not be located.
          </p>
          <Link
            to={`${basePath}/explore`}
            className="mt-5 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE]"
          >
            Back to Food Requests
          </Link>
        </div>
      </RestaurantShell>
    );
  }

  const unitLower = (request.unitLabel || request.unit).toLowerCase();
  const progressPercent =
    request.totalQuantity > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((request.fulfilledQuantity / request.totalQuantity) * 100))
        )
      : 0;

  const handleShare = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setShareNote('Link copied.');
        setTimeout(() => setShareNote(null), 2000);
      }
    } catch {
      setShareNote('Ready to share.');
      setTimeout(() => setShareNote(null), 2000);
    }
  };

  return (
    <RestaurantShell
      activeSection="explore"
      title="Food Request Details"
      backTo={`${basePath}/explore`}
      headerRight={
        <button
          type="button"
          onClick={() => void handleShare()}
          aria-label="Share food request"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
      }
    >
      <div className="mx-auto max-w-2xl space-y-5">
        {shareNote && (
          <p role="status" className="text-right text-xs font-semibold text-[#B85F38]">
            {shareNote}
          </p>
        )}

        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6">
          <FoodRequestIllustration
            variant={request.imageVariant}
            title={request.foodTitle}
          />

          <div className="mt-5 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl text-[#2B1A12]">
                {request.foodTitle}
              </h2>
              <Link
                to={`${basePath}/institutions/${request.institutionId}`}
                className="mt-1 inline-block text-xs font-semibold text-[#B85F38] hover:underline"
              >
                {request.institutionName} •{' '}
                {formatRestaurantDistance(request.distanceKm, request.distanceLabel)}
              </Link>
            </div>
            <RestaurantUrgencyBadge urgency={request.urgency} />
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-[#8A6A5C]">
            {request.description}
          </p>

          <div className="mt-4">
            <div className="r-progress-track h-2.5 w-full">
              <div
                className={`r-progress-fill h-full ${
                  request.urgency === 'HIGH' ? 'r-progress-fill-urgent' : ''
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#3A2016]">
              {request.remainingQuantity} / {request.totalQuantity} {unitLower} remaining
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-y border-[#EBD4C6] py-4 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-medium text-[#8A6A5C]">Need by</p>
                <p className="text-xs font-bold text-[#2B1A12]">{request.needByLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Package className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-medium text-[#8A6A5C]">
                  Request Category
                </p>
                <p className="text-xs font-bold text-[#2B1A12]">
                  {request.foodCategoryLabel}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="text-sm font-bold text-[#2B1A12]">Request Details</h3>
            <dl className="mt-3 space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-[#8A6A5C]">Total Quantity</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {request.totalQuantity} {unitLower}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8A6A5C]">Already Fulfilled</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {request.fulfilledQuantity} {unitLower}
                </dd>
              </div>
              {request.reservedQuantity > 0 && (
                <div className="flex items-center justify-between">
                  <dt className="text-[#8A6A5C]">Reserved / In Progress</dt>
                  <dd className="font-bold text-[#2B1A12]">
                    {request.reservedQuantity} {unitLower}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-[#EBD4C6] pt-2">
                <dt className="font-semibold text-[#3A2016]">Remaining Open</dt>
                <dd className="font-bold text-[#B85F38]">
                  {request.remainingQuantity} {unitLower}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6">
            <Button
              type="button"
              variant="primary"
              onClick={() => navigate(`${basePath}/donate/${request.id}`)}
              className="w-full"
            >
              Donate Food
            </Button>
          </div>
        </div>
      </div>
    </RestaurantShell>
  );
}
