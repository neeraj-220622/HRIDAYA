import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Utensils,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { PickupCoordinationCard } from '../../components/pickup/PickupCoordinationCard';
import { useAuth } from '../../context/AuthContext';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import {
  acceptInstitutionFoodOffer,
  confirmInstitutionFoodOfferReceipt,
  coordinateInstitutionFoodOfferPickup,
  fetchFoodOfferPhotoBlob,
  fetchInstitutionFoodOffers,
  rejectInstitutionFoodOffer,
} from './i-food-offer.service';
import type {
  InstitutionFoodOfferDeliveryMethod,
  InstitutionFoodOfferItem,
} from './i-food-offer.types';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';

const PICKUP_TIME_SLOTS = [
  '10:00 AM – 12:00 PM',
  '12:00 PM – 2:00 PM',
  '2:00 PM – 4:00 PM',
  '4:00 PM – 6:00 PM',
  '6:00 PM – 8:00 PM',
] as const;

function FoodOfferPhotoThumbnail({ photoUrl, alt }: { photoUrl: string; alt: string }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    void fetchFoodOfferPhotoBlob(photoUrl)
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res);
          return;
        }
        url = res;
        setBlobUrl(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photoUrl]);

  if (!blobUrl) return null;
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]">
      <img src={blobUrl} alt={alt} className="max-h-48 w-full object-cover" />
    </div>
  );
}

function FoodOffersContent() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'AVAILABLE' | 'ACCEPTED'>('AVAILABLE');
  const [availableOffers, setAvailableOffers] = useState<InstitutionFoodOfferItem[]>([]);
  const [acceptedOffers, setAcceptedOffers] = useState<InstitutionFoodOfferItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [mutatingOfferId, setMutatingOfferId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [rejectingOfferId, setRejectingOfferId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [pickupOfferId, setPickupOfferId] = useState<string | null>(null);
  const [pickupDate, setPickupDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pickupSlot, setPickupSlot] = useState<string>(PICKUP_TIME_SLOTS[2]);
  const [pickupMethod, setPickupMethod] =
    useState<InstitutionFoodOfferDeliveryMethod>('INSTITUTION_PICKUP');
  const [pickupNotes, setPickupNotes] = useState('');

  const [receiptOfferId, setReceiptOfferId] = useState<string | null>(null);
  const [receivedQtyInput, setReceivedQtyInput] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');

  const loadOffers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchInstitutionFoodOffers();
      setAvailableOffers(data.availableOffers);
      setAcceptedOffers(data.acceptedOffers);
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load restaurant food offers.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setErrorMessage(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  const handleAccept = async (offer: InstitutionFoodOfferItem) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setMutatingOfferId(offer.id);
    try {
      await acceptInstitutionFoodOffer(offer.id);
      setStatusMessage(
        `Accepted "${offer.itemName}" (${offer.remainingQuantity} ${offer.unit.toLowerCase()}) from ${offer.restaurantName}.`
      );
      await loadOffers();
      setActiveTab('ACCEPTED');
    } catch (err) {
      setErrorMessage(
        parseInstitutionServiceError(err, 'Could not accept food offer.').message
      );
      await loadOffers();
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleConfirmReject = async (offerId: string) => {
    if (rejectionReason.trim().length < 5) {
      setErrorMessage('Please enter a rejection reason of at least 5 characters.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setMutatingOfferId(offerId);
    try {
      await rejectInstitutionFoodOffer(offerId, rejectionReason.trim());
      setRejectingOfferId(null);
      setRejectionReason('');
      setStatusMessage('Surplus food offer declined.');
      await loadOffers();
    } catch (err) {
      setErrorMessage(
        parseInstitutionServiceError(err, 'Failed to decline food offer.').message
      );
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleConfirmPickup = async (offerId: string) => {
    if (!pickupDate.trim()) {
      setErrorMessage('Pickup date is required.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setMutatingOfferId(offerId);
    try {
      await coordinateInstitutionFoodOfferPickup(offerId, {
        method: pickupMethod,
        scheduledDate: pickupDate,
        scheduledTimeSlot: pickupSlot,
        notes: pickupNotes.trim() || undefined,
      });
      setPickupOfferId(null);
      setPickupNotes('');
      setStatusMessage('Pickup schedule saved cleanly.');
      await loadOffers();
    } catch (err) {
      setErrorMessage(
        parseInstitutionServiceError(err, 'Failed to schedule pickup.').message
      );
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleConfirmReceipt = async (offer: InstitutionFoodOfferItem) => {
    const qty = Number(receivedQtyInput);
    if (!Number.isFinite(qty) || qty <= 0 || qty > offer.acceptedQuantity) {
      setErrorMessage(
        `Received quantity must be between 1 and ${offer.acceptedQuantity}.`
      );
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setMutatingOfferId(offer.id);
    try {
      await confirmInstitutionFoodOfferReceipt(offer.id, {
        receivedQuantity: qty,
        receiptNotes: receiptNotes.trim() || undefined,
      });
      setReceiptOfferId(null);
      setReceivedQtyInput('');
      setReceiptNotes('');
      setStatusMessage(`Receipt confirmed for "${offer.itemName}".`);
      await loadOffers();
    } catch (err) {
      setErrorMessage(
        parseInstitutionServiceError(err, 'Failed to confirm physical receipt.').message
      );
    } finally {
      setMutatingOfferId(null);
    }
  };

  const visibleList = activeTab === 'AVAILABLE' ? availableOffers : acceptedOffers;

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
              SURPLUS FOOD COORDINATION
            </p>
            <h1 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Eligible Restaurant Food Offers
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
              Discover safety-screened surplus meals and ingredients from verified
              restaurant partners, coordinate pickup, and confirm physical receipt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CardRefreshButton
              onRefresh={loadOffers}
              title="Refresh available and accepted food offers"
            />
            <Link
              to={INSTITUTION_ROUTES.DONATIONS}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Incoming Contributions
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-[#EBD4C6] pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('AVAILABLE')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'AVAILABLE'
                ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
            }`}
          >
            <span>Available Food Offers</span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px]">
              {availableOffers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ACCEPTED')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'ACCEPTED'
                ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
            }`}
          >
            <span>Accepted &amp; Fulfilment</span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px]">
              {acceptedOffers.length}
            </span>
          </button>
        </div>
      </Card>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/35 bg-[#FDECEA] px-4 py-3 text-xs font-medium text-[#A8382A]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#2D6A4F]/30 bg-[#E6F4EA] px-4 py-3 text-xs font-medium text-[#1E4620]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {isLoading ? (
        <Card className="p-10 text-center">
          <Loader2
            className="mx-auto h-6 w-6 animate-spin text-[#B85F38]"
            aria-hidden="true"
          />
          <p className="mt-2 text-xs font-medium text-[#8A6A5C]">
            Loading eligible surplus food offers...
          </p>
        </Card>
      ) : visibleList.length === 0 ? (
        <Card className="p-8 text-center">
          <Utensils className="mx-auto h-8 w-8 text-[#B85F38]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-xl text-[#2B1A12]">
            {activeTab === 'AVAILABLE'
              ? 'No eligible surplus food offers available right now'
              : 'No accepted restaurant food offers yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#8A6A5C]">
            {activeTab === 'AVAILABLE'
              ? 'Only verified-restaurant offers that pass food-safety and pickup-window eligibility checks appear here.'
              : 'Accept an available surplus food offer to coordinate pickup and confirm physical receipt.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleList.map((offer) => {
            const busy = mutatingOfferId === offer.id;
            const canAccept =
              offer.offerStatus === 'PUBLISHED' && offer.remainingQuantity > 0;
            const canPickup =
              offer.offerStatus === 'ACCEPTED' ||
              offer.offerStatus === 'PICKUP_SCHEDULED';
            const canConfirmReceipt =
              offer.offerStatus === 'ACCEPTED' ||
              offer.offerStatus === 'PICKUP_SCHEDULED' ||
              offer.offerStatus === 'IN_TRANSIT' ||
              offer.offerStatus === 'DELIVERED';

            return (
              <Card key={offer.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1E4620]">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {offer.eligibilityStatus}
                      </span>
                      <h2 className="mt-2 font-display text-xl text-[#2B1A12]">
                        {offer.itemName}
                      </h2>
                      <p className="text-xs font-semibold text-[#8F4322]">
                        {offer.restaurantName}
                      </p>
                    </div>
                    <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-[11px] font-bold text-[#3A2016]">
                      {offer.offerStatus.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-[#6E5043]">
                    {offer.description}
                  </p>

                  <dl className="mt-3.5 grid grid-cols-2 gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3 text-xs">
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Available Qty
                      </dt>
                      <dd className="mt-0.5 font-bold text-[#2B1A12]">
                        {activeTab === 'AVAILABLE'
                          ? offer.remainingQuantity
                          : offer.acceptedQuantity}{' '}
                        {offer.unit}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Available Until
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                        {new Date(offer.availableUntil).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Storage &amp; Hygiene
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#2B1A12]">
                        {offer.storageType.replace(/_/g, ' ')}
                        {typeof offer.storageTemperatureCelsius === 'number'
                          ? ` (${offer.storageTemperatureCelsius} °C)`
                          : ''}{' '}
                        · {offer.sealedPackaging ? 'Sealed packaging confirmed' : 'Unsealed'}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8A6A5C]">
                        <MapPin className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                        Pickup Address
                      </dt>
                      <dd className="mt-0.5 text-[#2B1A12]">{offer.pickupAddress}</dd>
                    </div>
                  </dl>

                  {offer.hasPhoto && offer.photoUrl && (
                    <FoodOfferPhotoThumbnail
                      photoUrl={offer.photoUrl}
                      alt={offer.itemName}
                    />
                  )}

                  {offer.pickupDetails && (
                    <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-xs text-[#2B1A12]">
                      <CalendarClock
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-bold">
                          Pickup: {offer.pickupDetails.scheduledDate} •{' '}
                          {offer.pickupDetails.scheduledTimeSlot}
                        </p>
                        <p className="text-[#8A6A5C]">
                          {offer.pickupDetails.method === 'RESTAURANT_DELIVER'
                            ? 'Restaurant Delivery'
                            : 'Institution Pickup'}
                          {offer.pickupDetails.notes ? ` · ${offer.pickupDetails.notes}` : ''}
                        </p>
                      </div>
                    </div>
                  )}

                  {offer.receiptConfirmedAt && (
                    <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[#2D6A4F]/30 bg-[#E6F4EA] p-3 text-xs text-[#1E4620]">
                      <PackageCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-bold">
                          Receipt Confirmed ({offer.receivedQuantity ?? offer.acceptedQuantity}{' '}
                          {offer.unit})
                        </p>
                        {offer.receiptNotes && <p>{offer.receiptNotes}</p>}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-3 border-t border-[#EBD4C6] pt-3.5">
                  {canAccept && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        disabled={busy}
                        onClick={() => void handleAccept(offer)}
                        className="flex-1 text-xs"
                      >
                        {busy ? 'Processing...' : 'Accept Food Offer'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          setRejectingOfferId(
                            rejectingOfferId === offer.id ? null : offer.id
                          );
                          setRejectionReason('');
                        }}
                        className="text-xs"
                      >
                        Decline
                      </Button>
                    </div>
                  )}

                  {rejectingOfferId === offer.id && (
                    <div className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3 text-xs">
                      <input
                        type="text"
                        placeholder="Reason for declining (min 5 chars)..."
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          disabled={busy}
                          onClick={() => void handleConfirmReject(offer.id)}
                          className="text-xs"
                        >
                          Confirm Decline
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setRejectingOfferId(null)}
                          className="text-xs"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {activeTab === 'ACCEPTED' &&
                    !['CANCELLED', 'EXPIRED'].includes(offer.offerStatus) && (
                      <div className="space-y-3">
                        <PickupCoordinationCard
                          targetType="food-offer"
                          targetId={offer.id}
                          currentRole="INSTITUTION"
                          initialCoordination={offer.pickupCoordination}
                          defaultLocation={offer.pickupAddress}
                          allowsScheduling={['ACCEPTED', 'PICKUP_SCHEDULED'].includes(
                            offer.offerStatus
                          )}
                          onUpdated={() => {
                            void loadOffers();
                          }}
                        />
                        {(canPickup || canConfirmReceipt) && (
                          <div className="flex flex-wrap gap-2">
                            {canPickup && (
                              <Button
                                type="button"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => {
                                  setPickupOfferId(
                                    pickupOfferId === offer.id ? null : offer.id
                                  );
                                  setReceiptOfferId(null);
                                }}
                                className="text-xs"
                              >
                                Quick Schedule Override
                              </Button>
                            )}
                            {canConfirmReceipt && (
                              <Button
                                type="button"
                                variant="primary"
                                disabled={busy}
                                onClick={() => {
                                  setReceiptOfferId(
                                    receiptOfferId === offer.id ? null : offer.id
                                  );
                                  setPickupOfferId(null);
                                  setReceivedQtyInput(String(offer.acceptedQuantity));
                                  setReceiptNotes('');
                                }}
                                className="flex-1 text-xs"
                              >
                                Confirm Food Receipt
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                  {pickupOfferId === offer.id && (
                    <div className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3 text-xs">
                      <input
                        type="date"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs"
                      />
                      <select
                        value={pickupSlot}
                        onChange={(e) => setPickupSlot(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs"
                      >
                        {PICKUP_TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                      <select
                        value={pickupMethod}
                        onChange={(e) =>
                          setPickupMethod(
                            e.target.value as InstitutionFoodOfferDeliveryMethod
                          )
                        }
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs"
                      >
                        <option value="INSTITUTION_PICKUP">Institution Pickup</option>
                        <option value="RESTAURANT_DELIVER">Restaurant Delivery</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Pickup notes (optional)..."
                        value={pickupNotes}
                        onChange={(e) => setPickupNotes(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        disabled={busy}
                        onClick={() => void handleConfirmPickup(offer.id)}
                        className="w-full text-xs"
                      >
                        Save Pickup Window
                      </Button>
                    </div>
                  )}

                  {receiptOfferId === offer.id && (
                    <div className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3 text-xs">
                      <label className="block font-semibold text-[#3A2016]">
                        Received Quantity ({offer.unit}, max {offer.acceptedQuantity})
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={offer.acceptedQuantity}
                        value={receivedQtyInput}
                        onChange={(e) => setReceivedQtyInput(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Inspection / receipt remarks (optional)..."
                        value={receiptNotes}
                        onChange={(e) => setReceiptNotes(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] px-3 text-xs"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          disabled={busy}
                          onClick={() => void handleConfirmReceipt(offer)}
                          className="flex-1 text-xs"
                        >
                          {busy ? 'Confirming...' : 'Complete Receipt Confirmation'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setReceiptOfferId(null)}
                          className="text-xs"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function InstitutionFoodOffersPage() {
  return (
    <InstitutionDashboardLayout>
      {() => <FoodOffersContent />}
    </InstitutionDashboardLayout>
  );
}
