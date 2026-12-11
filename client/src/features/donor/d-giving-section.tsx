import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Info,
  Package,
  Search,
  Truck,
  User,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { Input } from '../../components/common/Input';
import { PickupCoordinationCard } from '../../components/pickup/PickupCoordinationCard';
import api from '../../services/api';
import { fetchDonationByIdApi } from './d-donor.service';
import type {
  DeliveryMethod,
  DeliveryScheduleDraft,
  DonationContributionType,
  DonorDonationPreview,
} from './d-donor.types';
import {
  ContributionProgressStepper,
  ContributionStatusBadge,
  ContributionTypeBadge,
  DonationKindBadge,
} from './d-status-badge';

type GivingViewMode = 'history' | 'details' | 'delivery' | 'receipt';
type HistoryStatusFilter = 'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'CANCELLED';

export interface GivingSectionProps {
  donations: DonorDonationPreview[];
  selectedDonationId: string | null;
  onSelectDonation: (donationId: string | null) => void;
  onScheduleDelivery: (draft: DeliveryScheduleDraft) => Promise<boolean>;
  onConfirmReceipt: (donationId: string) => Promise<boolean>;
  onDonationUpdated?: (donation: DonorDonationPreview) => void;
}

const TIME_SLOTS = [
  '09:00 AM – 11:00 AM',
  '10:00 AM – 12:00 PM',
  '02:00 PM – 04:00 PM',
  '04:00 PM – 06:00 PM',
];

const isCompletedStatus = (status: string) =>
  status === 'RECEIPT_CONFIRMED' || status === 'RECEIVED';

const isTerminalNegativeStatus = (status: string) =>
  status === 'CANCELLED' || status === 'REJECTED';

export function GivingSection({
  donations,
  selectedDonationId,
  onSelectDonation,
  onScheduleDelivery,
  onConfirmReceipt: _onConfirmReceipt,
  onDonationUpdated,
}: GivingSectionProps) {
  const [viewMode, setViewMode] = useState<GivingViewMode>(
    selectedDonationId ? 'details' : 'history'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DonationContributionType>(
    'ALL'
  );

  const activeDonation =
    donations.find((d) => d.id === selectedDonationId) ?? null;

  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMethod>('DELIVER_BY_DONOR');
  const [deliveryDate, setDeliveryDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [deliverySlot, setDeliverySlot] = useState(TIME_SLOTS[1]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!activeDonation?.hasPhoto || !activeDonation.photoUrl) {
      setPhotoPreviewUrl(null);
      return;
    }
    const cleanPath = activeDonation.photoUrl.replace(/^\/api/, '');
    void api
      .get<Blob>(cleanPath, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setPhotoPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPhotoPreviewUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeDonation?.id, activeDonation?.hasPhoto, activeDonation?.photoUrl]);

  const counts = useMemo(() => {
    const completed = donations.filter((d) => isCompletedStatus(d.status)).length;
    const cancelled = donations.filter((d) => isTerminalNegativeStatus(d.status)).length;
    const inProgress = donations.length - completed - cancelled;
    return { all: donations.length, completed, inProgress, cancelled };
  }, [donations]);

  const filteredDonations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return donations.filter((item) => {
      if (statusFilter === 'COMPLETED' && !isCompletedStatus(item.status)) {
        return false;
      }
      if (statusFilter === 'CANCELLED' && !isTerminalNegativeStatus(item.status)) {
        return false;
      }
      if (
        statusFilter === 'IN_PROGRESS' &&
        (isCompletedStatus(item.status) || isTerminalNegativeStatus(item.status))
      ) {
        return false;
      }
      if (typeFilter !== 'ALL' && item.contributionType !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.institutionName.toLowerCase().includes(q) ||
        item.needTitle.toLowerCase().includes(q) ||
        (item.itemName?.toLowerCase().includes(q) ?? false) ||
        (item.communityName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [donations, searchTerm, statusFilter, typeFilter]);

  const openDetails = (donation: DonorDonationPreview) => {
    onSelectDonation(donation.id);
    setDeliveryMethod(donation.method);
    setDeliverySlot(donation.scheduledTimeSlot || TIME_SLOTS[1]);
    setViewMode(isCompletedStatus(donation.status) ? 'receipt' : 'details');
  };

  const handleConfirmSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeDonation) return;

    setIsUpdating(true);
    try {
      const ok = await onScheduleDelivery({
        donationId: activeDonation.id,
        method: deliveryMethod,
        scheduledDate: deliveryDate,
        scheduledTimeSlot: deliverySlot,
      });
      if (ok) {
        setViewMode('details');
      }
    } finally {
      setIsUpdating(false);
    }
  };

  // D13. Receipt Confirmation
  if (viewMode === 'receipt' && activeDonation) {
    return (
      <section aria-label="Receipt confirmation" className="space-y-5">
        <button
          type="button"
          onClick={() => {
            onSelectDonation(null);
            setViewMode('history');
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Giving History
        </button>

        <div className="mx-auto max-w-2xl rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-7 text-center shadow-[0_6px_24px_rgba(80,40,20,0.09)] sm:p-9">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </span>

          <h2 className="mt-4 font-display text-3xl text-[#2B1A12]">
            Contribution Received!
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#8A6A5C]">
            <strong>{activeDonation.institutionName}</strong> has confirmed the
            receipt of your donation.
          </p>

          <dl className="mt-6 space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5 text-left text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#8A6A5C]">Items Received</dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.quantity} {activeDonation.unit} ({activeDonation.needTitle})
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#8A6A5C]">Received On</dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.receivedAtLabel ?? activeDonation.scheduledDateLabel}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#8A6A5C]">Actual Donor</dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.actualDonorName}
              </dd>
            </div>
            {activeDonation.communityName && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#8A6A5C]">Community</dt>
                <dd className="font-semibold text-[#B85F38]">
                  {activeDonation.communityName}
                </dd>
              </div>
            )}
            <div className="border-t border-[#EBD4C6] pt-3">
              <dt className="text-xs font-semibold text-[#8A6A5C]">Remarks</dt>
              <dd className="mt-1 text-sm text-[#2B1A12]">
                {activeDonation.receiptRemarks ??
                  'All items received in good condition. Thank you!'}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              variant="secondary"
              onClick={() => setViewMode('details')}
              className="flex-1"
            >
              View Contribution Details
            </Button>
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={() => {
                onSelectDonation(null);
                setViewMode('history');
              }}
              className="flex-1"
            >
              View Giving History
            </Button>
          </div>
        </div>
      </section>
    );
  }

  // D12. Delivery Coordination
  if (viewMode === 'delivery' && activeDonation) {
    return (
      <section aria-label="Delivery coordination" className="space-y-5">
        <button
          type="button"
          onClick={() => setViewMode('details')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Contribution Details
        </button>

        <form
          onSubmit={(e) => void handleConfirmSchedule(e)}
          className="mx-auto max-w-2xl space-y-5 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
                Delivery Coordination
              </p>
              <h2 className="mt-1 font-display text-2xl text-[#2B1A12]">
                {activeDonation.institutionName}
              </h2>
              <p className="mt-0.5 text-xs text-[#8A6A5C]">
                Your contribution: {activeDonation.quantity} {activeDonation.unit} ·{' '}
                {activeDonation.needTitle}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
              Choose Delivery Option
            </p>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                deliveryMethod === 'DELIVER_BY_DONOR'
                  ? 'border-[#B85F38] bg-[#F2D9C9]/55'
                  : 'border-[#EBD4C6] bg-[#F6E8DF]/60'
              }`}
            >
              <input
                type="radio"
                name="deliveryMethod"
                checked={deliveryMethod === 'DELIVER_BY_DONOR'}
                onChange={() => setDeliveryMethod('DELIVER_BY_DONOR')}
                className="mt-1 accent-[#B85F38]"
              />
              <div>
                <p className="text-sm font-bold text-[#2B1A12]">
                  Deliver to Institution
                </p>
                <p className="text-xs text-[#8A6A5C]">
                  Drop off directly at {activeDonation.institutionAddress}
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                deliveryMethod === 'PICKUP_BY_INSTITUTION'
                  ? 'border-[#B85F38] bg-[#F2D9C9]/55'
                  : 'border-[#EBD4C6] bg-[#F6E8DF]/60'
              }`}
            >
              <input
                type="radio"
                name="deliveryMethod"
                checked={deliveryMethod === 'PICKUP_BY_INSTITUTION'}
                onChange={() => setDeliveryMethod('PICKUP_BY_INSTITUTION')}
                className="mt-1 accent-[#B85F38]"
              />
              <div>
                <p className="text-sm font-bold text-[#2B1A12]">
                  Request Pickup
                </p>
                <p className="text-xs text-[#8A6A5C]">
                  Let the institution coordinator pick up from you
                </p>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Delivery Date"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
            />
            <div>
              <label
                htmlFor="delivery-time-slot"
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Time Slot
              </label>
              <select
                id="delivery-time-slot"
                value={deliverySlot}
                onChange={(e) => setDeliverySlot(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 text-xs text-[#8A6A5C]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
            <span>
              The institution will be notified about your delivery schedule.
            </span>
          </div>

          <Button
            type="submit"
            variant="primary"
            icon={ArrowRight}
            disabled={isUpdating}
            className="w-full"
          >
            {isUpdating ? 'Saving Schedule...' : 'Confirm Schedule'}
          </Button>
        </form>
      </section>
    );
  }

  // D11. Contribution Details
  if (viewMode === 'details' && activeDonation) {
    return (
      <section aria-label="Contribution details" className="space-y-5">
        <button
          type="button"
          onClick={() => {
            onSelectDonation(null);
            setViewMode('history');
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Giving History
        </button>

        <div className="mx-auto max-w-2xl space-y-6 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">
                  {activeDonation.institutionName}
                </h2>
                <p className="text-xs text-[#8A6A5C]">
                  {activeDonation.donationKind === 'DIRECT_OFFER'
                    ? `${activeDonation.itemName ?? activeDonation.needTitle} · Direct Offer`
                    : `${activeDonation.needTitle} · ${activeDonation.category}`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CardRefreshButton
                compact
                onRefresh={async () => {
                  const fresh = await fetchDonationByIdApi(activeDonation.id);
                  onDonationUpdated?.(fresh);
                }}
                title="Refresh contribution status and pickup coordination"
              />
              <DonationKindBadge kind={activeDonation.donationKind} />
              <ContributionStatusBadge status={activeDonation.status} />
            </div>
          </div>

          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4">
            <ContributionProgressStepper status={activeDonation.status} />
          </div>

          <dl className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-[#8A6A5C]">
                <Package className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                Quantity
              </dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.quantity} {activeDonation.unit}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-[#8A6A5C]">
                <Truck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                Method
              </dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.method === 'DELIVER_BY_DONOR'
                  ? 'Delivery (by you)'
                  : 'Institution Pickup'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-[#8A6A5C]">
                <Calendar className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                Scheduled On
              </dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.scheduledDateLabel}
              </dd>
            </div>
            {activeDonation.scheduledTimeSlot && (
              <div className="flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-[#8A6A5C]">
                  <Clock className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                  Time Slot
                </dt>
                <dd className="font-semibold text-[#2B1A12]">
                  {activeDonation.scheduledTimeSlot}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-[#8A6A5C]">
                <User className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                Actual Donor
              </dt>
              <dd className="font-semibold text-[#2B1A12]">
                {activeDonation.actualDonorName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#8A6A5C]">Attribution</dt>
              <dd>
                <ContributionTypeBadge
                  type={activeDonation.contributionType}
                  communityName={activeDonation.communityName}
                />
              </dd>
            </div>
            {activeDonation.description && (
              <div className="space-y-1 border-t border-[#EBD4C6] pt-2.5">
                <dt className="text-xs font-semibold text-[#8A6A5C]">
                  Item Description
                </dt>
                <dd className="text-xs leading-relaxed text-[#2B1A12]">
                  {activeDonation.description}
                </dd>
              </div>
            )}
            {photoPreviewUrl && (
              <div className="space-y-2 border-t border-[#EBD4C6] pt-2.5">
                <dt className="text-xs font-semibold text-[#8A6A5C]">
                  Attached Item Photo
                </dt>
                <dd>
                  <img
                    src={photoPreviewUrl}
                    alt={activeDonation.itemName ?? activeDonation.needTitle}
                    className="max-h-48 rounded-xl border border-[#EBD4C6] object-cover"
                  />
                </dd>
              </div>
            )}
          </dl>

          {!isTerminalNegativeStatus(activeDonation.status) && (
            <div className="space-y-3">
              {isCompletedStatus(activeDonation.status) ? (
                <Button
                  variant="primary"
                  icon={ArrowRight}
                  onClick={() => setViewMode('receipt')}
                  className="w-full"
                >
                  View Receipt Confirmation
                </Button>
              ) : activeDonation.status === 'ACCEPTED' ||
                activeDonation.status === 'PICKUP_ARRANGED' ? (
                <div className="space-y-4">
                  <PickupCoordinationCard
                    targetType="donation"
                    targetId={activeDonation.id}
                    currentRole="DONOR"
                    initialCoordination={activeDonation.pickupCoordination}
                    defaultLocation={activeDonation.institutionAddress}
                    allowsScheduling={
                      activeDonation.status === 'ACCEPTED' ||
                      activeDonation.status === 'PICKUP_ARRANGED'
                    }
                    onUpdated={() => {
                      void fetchDonationByIdApi(activeDonation.id).then((fresh) =>
                        onDonationUpdated?.(fresh)
                      );
                    }}
                  />
                  <Button
                    variant="secondary"
                    icon={ArrowRight}
                    onClick={() => setViewMode('delivery')}
                    className="w-full"
                  >
                    {activeDonation.status === 'PICKUP_ARRANGED'
                      ? 'Quick Legacy Delivery Update'
                      : 'Coordinate Delivery'}
                  </Button>
                  <p className="rounded-xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2.5 text-center text-xs text-[#8A6A5C]">
                    Physical receipt confirmation is recorded by the receiving institution once items arrive.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {['IN_TRANSIT', 'DELIVERED'].includes(activeDonation.status) && (
                    <PickupCoordinationCard
                      targetType="donation"
                      targetId={activeDonation.id}
                      currentRole="DONOR"
                      initialCoordination={activeDonation.pickupCoordination}
                      defaultLocation={activeDonation.institutionAddress}
                      allowsScheduling={false}
                      onUpdated={() => {
                        void fetchDonationByIdApi(activeDonation.id).then((fresh) =>
                          onDonationUpdated?.(fresh)
                        );
                      }}
                    />
                  )}
                  <p className="rounded-xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2.5 text-center text-xs text-[#8A6A5C]">
                    {activeDonation.status === 'SUBMITTED'
                      ? 'Awaiting institution review and acceptance before delivery coordination.'
                      : 'Delivery recorded. Waiting for the institution to confirm physical receipt.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeDonation.status === 'REJECTED' && activeDonation.rejectionReason && (
            <div className="rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]">
              <strong>Institution note:</strong> {activeDonation.rejectionReason}
            </div>
          )}
        </div>
      </section>
    );
  }

  // D14. Giving History
  return (
    <section aria-label="Giving history" className="space-y-6">
      <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-[0_2px_10px_rgba(80,40,20,0.06)] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
                Giving History
              </p>
            </div>
            <h2 className="mt-1.5 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Your contributions &amp; delivery tracking
            </h2>
          </div>

          <div
            role="group"
            aria-label="Filter by contribution type"
            className="inline-flex rounded-full border border-[#EBD4C6] bg-[#F6E8DF] p-1"
          >
            {(['ALL', 'INDIVIDUAL', 'COMMUNITY'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setTypeFilter(option)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  typeFilter === option
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                {option === 'ALL'
                  ? 'All Types'
                  : option === 'INDIVIDUAL'
                    ? 'Individual'
                    : 'Community'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <label htmlFor="giving-history-search" className="sr-only">
              Search by institution, item, or community
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
              aria-hidden="true"
            />
            <input
              id="giving-history-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by institution, item, or community..."
              className="h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/60 pr-4 pl-11 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/80 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'ALL', label: `All (${counts.all})` },
                { key: 'IN_PROGRESS', label: `In Progress (${counts.inProgress})` },
                { key: 'COMPLETED', label: `Completed (${counts.completed})` },
                { key: 'CANCELLED', label: `Cancelled (${counts.cancelled})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.key
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredDonations.length === 0 ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center text-sm text-[#8A6A5C]">
          {donations.length === 0
            ? 'You have not submitted any donations yet. Browse open needs to make your first contribution.'
            : 'No contributions match your current filters.'}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredDonations.map((donation) => (
            <button
              key={donation.id}
              type="button"
              onClick={() => openDetails(donation)}
              className="hridaya-card-interactive flex w-full cursor-pointer items-center justify-between gap-4 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_2px_10px_rgba(80,40,20,0.06)]"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <DonationKindBadge kind={donation.donationKind} />
                  <ContributionTypeBadge
                    type={donation.contributionType}
                    communityName={donation.communityName}
                  />
                  <ContributionStatusBadge status={donation.status} />
                </div>
                <h3 className="font-display text-xl text-[#2B1A12]">
                  {donation.institutionName}
                </h3>
                <p className="text-xs text-[#8A6A5C]">
                  {donation.itemName ?? donation.needTitle} · {donation.quantity} {donation.unit} ·{' '}
                  {donation.scheduledDateLabel}
                </p>
                <p className="text-[11px] font-medium text-[#3A2016]">
                  Actual donor: {donation.actualDonorName}
                </p>
              </div>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-[#8A6A5C]"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
