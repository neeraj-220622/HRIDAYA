import { ArrowRight, Building2, CalendarClock } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { RestaurantProgressTimeline } from '../components/r-progress-timeline';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantDonationStatusBadge } from '../components/r-status-badge';
import { useRestaurant } from '../data/r-restaurant-context';

export function RestaurantDonationDetailsPage() {
  const { donationId } = useParams<{ donationId: string }>();
  const navigate = useNavigate();
  const { basePath, getDonationById } = useRestaurant();

  const donation = donationId ? getDonationById(donationId) : undefined;

  if (!donation) {
    return (
      <RestaurantShell
        activeSection="donations"
        title="Donation Details"
        backTo={`${basePath}/donations`}
      >
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <p className="font-display text-xl text-[#2B1A12]">
            Donation record not found
          </p>
          <Link
            to={`${basePath}/donations`}
            className="mt-4 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE]"
          >
            Back to My Donations
          </Link>
        </div>
      </RestaurantShell>
    );
  }

  const canCoordinateDelivery =
    donation.status === 'ACCEPTED' || donation.status === 'IN_PROGRESS';

  return (
    <RestaurantShell
      activeSection="donations"
      title="Donation Details"
      backTo={`${basePath}/donations`}
    >
      <div className="mx-auto max-w-xl space-y-5">
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl text-[#2B1A12]">
                  {donation.institutionName}
                </h2>
                <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                  Demo Data
                </span>
              </div>
              <p className="mt-1 text-sm font-medium text-[#3A2016]">
                {donation.foodName} • {donation.quantity}{' '}
                {donation.unit.toLowerCase()}
              </p>
              <div className="mt-3">
                <RestaurantDonationStatusBadge status={donation.status} />
              </div>
            </div>
          </div>

          {donation.deliverySchedule && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 text-xs text-[#2B1A12]">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">
                  Scheduled: {donation.deliverySchedule.date} •{' '}
                  {donation.deliverySchedule.timeSlot}
                </p>
                <p className="mt-0.5 text-[#8A6A5C]">
                  Method:{' '}
                  {donation.deliverySchedule.method === 'WE_DELIVER'
                    ? 'We Deliver'
                    : 'Institution Pickup'}
                  {donation.deliverySchedule.notes
                    ? ` — ${donation.deliverySchedule.notes}`
                    : ''}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6">
            <h3 className="font-display text-lg text-[#2B1A12]">
              Donation Timeline
            </h3>
            <p className="mt-0.5 text-xs text-[#8A6A5C]">
              Simulated demo timeline — live status sync connects with backend fulfilment APIs.
            </p>
            <div className="mt-4">
              <RestaurantProgressTimeline steps={donation.timeline} />
            </div>
          </div>

          {canCoordinateDelivery && (
            <div className="mt-6">
              <Button
                type="button"
                variant="primary"
                icon={ArrowRight}
                onClick={() =>
                  navigate(`${basePath}/donations/${donation.id}/delivery`)
                }
                className="w-full"
              >
                {donation.deliverySchedule
                  ? 'Update Delivery Schedule'
                  : 'Coordinate Delivery'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </RestaurantShell>
  );
}
