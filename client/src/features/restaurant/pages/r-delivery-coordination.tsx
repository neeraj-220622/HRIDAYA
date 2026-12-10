import { useState, type FormEvent } from 'react';
import { Building2, Store, Truck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantDonationStatusBadge } from '../components/r-status-badge';
import { useRestaurant } from '../data/r-restaurant-context';
import type { DeliveryMethod } from '../types/r-types';

const TIME_SLOTS = [
  '10:00 AM – 12:00 PM',
  '12:00 PM – 2:00 PM',
  '2:00 PM – 4:00 PM',
  '4:00 PM – 6:00 PM',
  '6:00 PM – 8:00 PM',
] as const;

export function RestaurantDeliveryCoordinationPage() {
  const { donationId } = useParams<{ donationId: string }>();
  const navigate = useNavigate();
  const {
    basePath,
    isPreviewMode,
    getDonationById,
    scheduleDelivery,
    isSchedulingDelivery,
  } = useRestaurant();

  const donation = donationId ? getDonationById(donationId) : undefined;

  const [deliveryDate, setDeliveryDate] = useState(
    donation?.deliverySchedule?.date ?? new Date().toISOString().slice(0, 10)
  );
  const [timeSlot, setTimeSlot] = useState(
    donation?.deliverySchedule?.timeSlot ?? TIME_SLOTS[2]
  );
  const [method, setMethod] = useState<DeliveryMethod>(
    donation?.deliverySchedule?.method ?? donation?.deliveryMethod ?? 'INSTITUTION_PICKUP'
  );
  const [notes, setNotes] = useState(
    donation?.deliverySchedule?.notes ?? 'Food will be packed in sealed containers.'
  );
  const [dateError, setDateError] = useState<string | undefined>();

  if (!donation) {
    return (
      <RestaurantShell
        activeSection="donations"
        title="Coordinate Delivery"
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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deliveryDate.trim()) {
      setDateError('Delivery date is required.');
      return;
    }

    setDateError(undefined);
    await scheduleDelivery(donation.id, {
      date: deliveryDate,
      timeSlot,
      method,
      notes: notes.trim() || undefined,
    });

    navigate(`${basePath}/donations/${donation.id}`);
  };

  return (
    <RestaurantShell
      activeSection="donations"
      title="Coordinate Delivery"
      backTo={`${basePath}/donations/${donation.id}`}
    >
      <div className="mx-auto max-w-xl space-y-5">
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6">
          <div className="flex items-start gap-3.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#FCF4EE] text-[#3A2016]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#2B1A12]">
                {donation.institutionName}
              </p>
              <p className="mt-0.5 text-xs text-[#8A6A5C]">
                {donation.foodName} • {donation.quantity} {donation.unit.toLowerCase()}
              </p>
              <div className="mt-2">
                <RestaurantDonationStatusBadge status={donation.status} />
              </div>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
            <h2 className="font-display text-lg text-[#2B1A12]">Schedule Delivery</h2>

            <Input
              label="Delivery Date *"
              type="date"
              name="deliveryDate"
              value={deliveryDate}
              error={dateError}
              disabled={isSchedulingDelivery}
              onChange={(e) => {
                setDeliveryDate(e.target.value);
                if (dateError) setDateError(undefined);
              }}
            />

            <div className="w-full">
              <label
                htmlFor="r-time-slot"
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Preferred Time Slot *
              </label>
              <select
                id="r-time-slot"
                value={timeSlot}
                disabled={isSchedulingDelivery}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="space-y-2.5">
              <legend className="text-xs font-semibold tracking-wide text-[#8A6A5C]">
                Delivery Method *
              </legend>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                  method === 'INSTITUTION_PICKUP'
                    ? 'border-[#3A2016] bg-[#F2D9C9]/65'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] hover:bg-[#F6E8DF]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Store className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Institution Pickup
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      They will collect from our restaurant
                    </span>
                  </span>
                </span>
                <input
                  type="radio"
                  name="deliveryMethod"
                  checked={method === 'INSTITUTION_PICKUP'}
                  onChange={() => setMethod('INSTITUTION_PICKUP')}
                  className="h-4 w-4 accent-[#3A2016]"
                />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                  method === 'WE_DELIVER'
                    ? 'border-[#3A2016] bg-[#F2D9C9]/65'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] hover:bg-[#F6E8DF]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Truck className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      We Deliver
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Our team will deliver to the institution
                    </span>
                  </span>
                </span>
                <input
                  type="radio"
                  name="deliveryMethod"
                  checked={method === 'WE_DELIVER'}
                  onChange={() => setMethod('WE_DELIVER')}
                  className="h-4 w-4 accent-[#3A2016]"
                />
              </label>
            </fieldset>

            <div className="w-full">
              <label
                htmlFor="r-delivery-notes"
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Additional Notes (Optional)
              </label>
              <textarea
                id="r-delivery-notes"
                rows={3}
                value={notes}
                disabled={isSchedulingDelivery}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Food will be packed in sealed containers."
                className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              />
            </div>

            <p className="text-[11px] text-[#8A6A5C]">
              Demo Scheduling: Updates your local demo donation timeline until fulfilment APIs connect.
            </p>

            <Button
              type="submit"
              variant="primary"
              disabled={isSchedulingDelivery || isPreviewMode}
              className="w-full"
            >
              {isPreviewMode
                ? 'Confirm Schedule (Disabled in Demo Preview)'
                : isSchedulingDelivery
                  ? 'Saving Schedule...'
                  : 'Confirm Schedule'}
            </Button>
          </form>
        </div>
      </div>
    </RestaurantShell>
  );
}
