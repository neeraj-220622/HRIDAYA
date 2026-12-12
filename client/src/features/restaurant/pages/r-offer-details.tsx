import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { CardRefreshButton } from '../../../components/common/CardRefreshButton';
import { PickupCoordinationCard } from '../../../components/pickup/PickupCoordinationCard';
import { RestaurantProgressTimeline } from '../components/r-progress-timeline';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantDonationStatusBadge } from '../components/r-status-badge';
import { useRestaurant } from '../data/r-restaurant-context';
import {
  getRestaurantApiErrorMessage,
  mapFoodOfferToDonationCard,
  restaurantService,
} from '../data/r-service';
import type { MatchingInstitutionNeed, RestaurantFoodOffer } from '../types/r-types';

export function RestaurantOfferDetailsPage() {
  const { offerId, donationId } = useParams<{
    offerId?: string;
    donationId?: string;
  }>();
  const resolvedId = offerId ?? donationId;
  const navigate = useNavigate();

  const {
    basePath,
    getOfferById,
    publishFoodOffer,
    cancelFoodOffer,
  } = useRestaurant();

  const contextOffer = resolvedId ? getOfferById(resolvedId) : undefined;
  const [offer, setOffer] = useState<RestaurantFoodOffer | null>(
    contextOffer ?? null
  );
  const [rankedMatches, setRankedMatches] = useState<MatchingInstitutionNeed[]>([]);
  const [photoBlobUrl, setPhotoBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(!contextOffer);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (contextOffer) {
      setOffer(contextOffer);
    }
  }, [contextOffer]);

  useEffect(() => {
    if (!resolvedId) return;
    let active = true;
    setIsLoading(true);
    void restaurantService
      .getFoodOfferById(resolvedId)
      .then((loaded) => {
        if (!active) return;
        setOffer(loaded);
        if (loaded.eligibilityStatus === 'ELIGIBLE') {
          void restaurantService
            .listMatchingNeeds(loaded.id)
            .then((matches) => {
              if (active) setRankedMatches(matches);
            })
            .catch(() => {
              // ignore non-critical match score refresh failures
            });
        }
      })
      .catch(() => {
        // leave null if genuinely not found
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resolvedId]);

  useEffect(() => {
    if (!offer?.hasPhoto || !offer.photoUrl) {
      setPhotoBlobUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    void restaurantService
      .fetchOfferPhotoBlobUrl(offer.photoUrl)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setPhotoBlobUrl(url);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [offer?.hasPhoto, offer?.photoUrl]);

  if (isLoading && !offer) {
    return (
      <RestaurantShell
        activeSection="donations"
        title="Food Offer Details"
        backTo={`${basePath}/donations`}
      >
        <div className="mx-auto max-w-2xl rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]">
          Loading food offer details...
        </div>
      </RestaurantShell>
    );
  }

  if (!offer) {
    return (
      <RestaurantShell
        activeSection="donations"
        title="Food Offer Details"
        backTo={`${basePath}/donations`}
      >
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <p className="font-display text-xl text-[#2B1A12]">
            Food offer record not found
          </p>
          <Link
            to={`${basePath}/donations`}
            className="mt-4 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE]"
          >
            Back to My Offers &amp; Donations
          </Link>
        </div>
      </RestaurantShell>
    );
  }

  const mappedCard = mapFoodOfferToDonationCard(offer);
  const canCoordinateDelivery =
    offer.offerStatus === 'ACCEPTED' || offer.offerStatus === 'PICKUP_SCHEDULED';
  const canPublishDraft =
    offer.offerStatus === 'DRAFT' && offer.eligibilityStatus === 'ELIGIBLE';
  const canCancel = [
    'DRAFT',
    'PUBLISHED',
    'REJECTED',
    'ACCEPTED',
    'PICKUP_SCHEDULED',
  ].includes(offer.offerStatus);
  const requiresCancelReason = ['ACCEPTED', 'PICKUP_SCHEDULED'].includes(
    offer.offerStatus
  );

  const handlePublish = async () => {
    setActionError(null);
    setIsMutating(true);
    try {
      const updated = await publishFoodOffer(offer.id);
      setOffer(updated);
    } catch (error) {
      setActionError(getRestaurantApiErrorMessage(error, 'Failed to publish draft offer.'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleCancel = async () => {
    const trimmed = cancelReason.trim();
    if (requiresCancelReason && trimmed.length < 3) {
      setActionError(
        'Please enter a cancellation reason (at least 3 characters) for an accepted offer.'
      );
      return;
    }
    setActionError(null);
    setIsMutating(true);
    try {
      const updated = await cancelFoodOffer(
        offer.id,
        trimmed || 'Cancelled by restaurant partner.'
      );
      setOffer(updated);
      setIsCancelConfirmOpen(false);
      setCancelReason('');
    } catch (error) {
      setActionError(getRestaurantApiErrorMessage(error, 'Failed to cancel offer.'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleSubmitToNeed = async (need: MatchingInstitutionNeed) => {
    setActionError(null);
    setIsMutating(true);
    try {
      const updated = await restaurantService.submitOfferToNeed(offer.id, {
        targetNeedId: need.targetNeedId || need.id,
        ...(need.targetNeedItemId
          ? { targetNeedItemId: need.targetNeedItemId }
          : {}),
        targetInstitutionId: need.institutionId,
      });
      setOffer(updated);
    } catch (error) {
      setActionError(
        getRestaurantApiErrorMessage(error, 'Could not submit offer to institution need.')
      );
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <RestaurantShell
      activeSection="donations"
      title="Food Offer Details"
      backTo={`${basePath}/donations`}
    >
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl text-[#2B1A12]">
                  {offer.itemName}
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    offer.eligibilityStatus === 'ELIGIBLE'
                      ? 'border-[#2D6A4F]/30 bg-[#E6F4EA] text-[#1E4620]'
                      : 'border-[#A8382A]/30 bg-[#FDECEA] text-[#A8382A]'
                  }`}
                >
                  {offer.eligibilityStatus.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium text-[#3A2016]">
                {offer.quantity} {offer.unit.toLowerCase()} ({offer.remainingQuantity} unallocated) •{' '}
                {offer.foodCategory.replace(/_/g, ' ')}
              </p>
              <p className="mt-0.5 text-xs text-[#8A6A5C]">
                {offer.acceptedInstitutionName
                  ? `Accepted by: ${offer.acceptedInstitutionName}`
                  : offer.targetInstitutionName
                    ? `Targeted to: ${offer.targetInstitutionName}`
                    : 'Open to all verified institutions'}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <RestaurantDonationStatusBadge status={mappedCard.status} />
                  <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                    Status: {offer.offerStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <CardRefreshButton
                  compact
                  onRefresh={async () => {
                    const fresh = await restaurantService.getFoodOfferById(offer.id);
                    setOffer(fresh);
                  }}
                  title="Refresh food offer and pickup schedule"
                />
              </div>
            </div>
          </div>

          {actionError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-[#A8382A]/35 bg-[#FDECEA] px-3.5 py-2.5 text-xs text-[#A8382A]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          <div className="mt-5 grid gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="font-bold uppercase tracking-wide text-[#8A6A5C]">
                Available Until
              </span>
              <p className="mt-0.5 font-semibold text-[#2B1A12]">
                {new Date(offer.availableUntil).toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <span className="font-bold uppercase tracking-wide text-[#8A6A5C]">
                Storage Condition
              </span>
              <p className="mt-0.5 font-semibold text-[#2B1A12]">
                {offer.storageType.replace(/_/g, ' ')}
                {typeof offer.storageTemperatureCelsius === 'number'
                  ? ` (${offer.storageTemperatureCelsius} °C)`
                  : ''}
              </p>
            </div>
            <div className="sm:col-span-2">
              <span className="flex items-center gap-1 font-bold uppercase tracking-wide text-[#8A6A5C]">
                <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                Pickup Address
              </span>
              <p className="mt-0.5 font-medium text-[#2B1A12]">{offer.pickupAddress}</p>
            </div>
            <div className="sm:col-span-2">
              <span className="font-bold uppercase tracking-wide text-[#8A6A5C]">
                Description
              </span>
              <p className="mt-0.5 text-[#2B1A12]">{offer.description}</p>
            </div>
          </div>

          {photoBlobUrl && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]">
              <img
                src={photoBlobUrl}
                alt={offer.itemName}
                className="max-h-56 w-full object-cover"
              />
            </div>
          )}

          {offer.pickupDetails && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 text-xs text-[#2B1A12]">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">
                  Coordinated Schedule: {offer.pickupDetails.scheduledDate} •{' '}
                  {offer.pickupDetails.scheduledTimeSlot}
                </p>
                <p className="mt-0.5 text-[#8A6A5C]">
                  Method:{' '}
                  {offer.pickupDetails.method === 'RESTAURANT_DELIVER'
                    ? 'Restaurant Drop-Off'
                    : 'Institution Pickup'}
                  {offer.pickupDetails.notes ? ` — ${offer.pickupDetails.notes}` : ''}
                </p>
              </div>
            </div>
          )}

          {offer.offerStatus === 'CANCELLED' && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">Offer Cancelled</p>
                {offer.cancelledAt && (
                  <p className="mt-0.5">
                    Cancelled on{' '}
                    {new Date(offer.cancelledAt).toLocaleString('en-IN')}
                  </p>
                )}
                {offer.cancellationReason && (
                  <p className="mt-0.5">Reason: {offer.cancellationReason}</p>
                )}
              </div>
            </div>
          )}

          {['ACCEPTED', 'PICKUP_SCHEDULED', 'IN_TRANSIT', 'DELIVERED'].includes(
            offer.offerStatus
          ) && (
            <div className="mt-5">
              <PickupCoordinationCard
                targetType="food-offer"
                targetId={offer.id}
                currentRole="RESTAURANT"
                initialCoordination={offer.pickupCoordination}
                defaultLocation={offer.pickupAddress}
                defaultMethod={offer.preferredDeliveryMethod}
                allowsScheduling={canCoordinateDelivery}
                onUpdated={() => {
                  void restaurantService.getFoodOfferById(offer.id).then(setOffer);
                }}
              />
            </div>
          )}

          {offer.receiptConfirmedAt && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#2D6A4F]/30 bg-[#E6F4EA] p-4 text-xs text-[#1E4620]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  Physical Receipt Confirmed ({offer.receivedQuantity ?? offer.acceptedQuantity}{' '}
                  {offer.unit.toLowerCase()})
                </p>
                <p className="mt-0.5">
                  Confirmed on {new Date(offer.receiptConfirmedAt).toLocaleString('en-IN')}
                  {offer.receiptNotes ? ` · "${offer.receiptNotes}"` : ''}
                </p>
              </div>
            </div>
          )}

          {offer.rejectedByInstitutions.length > 0 && (
            <div className="mt-4 rounded-2xl border border-[#A8382A]/25 bg-[#FDECEA]/70 p-4 text-xs text-[#8E2A1E]">
              <p className="flex items-center gap-1.5 font-bold">
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Institution Feedback / Declines
              </p>
              <ul className="mt-2 space-y-1">
                {offer.rejectedByInstitutions.map((rej) => (
                  <li key={`${rej.institutionId}-${rej.rejectedAt}`}>
                    <strong>{rej.institutionName}:</strong> {rej.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Explainable Eligibility Rule Checks */}
          <div className="mt-5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#3A2016]">
              <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              Eligibility Rules Breakdown
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              {offer.eligibilityRuleChecks.map((rule) => (
                <li
                  key={rule.ruleCode}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FCF4EE] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-[#2B1A12]">{rule.label}</span>
                    {rule.reason && (
                      <p className="text-[11px] text-[#A8382A]">{rule.reason}</p>
                    )}
                  </div>
                  <span
                    className={`font-bold ${
                      rule.passed ? 'text-[#2D6A4F]' : 'text-[#A8382A]'
                    }`}
                  >
                    {rule.passed ? 'PASS' : 'FAIL'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6">
            <h3 className="font-display text-lg text-[#2B1A12]">
              Fulfilment Timeline
            </h3>
            <div className="mt-4">
              <RestaurantProgressTimeline steps={mappedCard.timeline} />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {canPublishDraft && (
              <Button
                type="button"
                variant="primary"
                disabled={isMutating}
                onClick={() => void handlePublish()}
                className="flex-1"
              >
                Publish Offer
              </Button>
            )}
            {canCoordinateDelivery && (
              <Button
                type="button"
                variant="primary"
                icon={ArrowRight}
                onClick={() => navigate(`${basePath}/donations/${offer.id}/delivery`)}
                className="flex-1"
              >
                {offer.pickupDetails ? 'Update Delivery Schedule' : 'Coordinate Delivery'}
              </Button>
            )}
            {canCancel && (
              <Button
                type="button"
                variant="secondary"
                disabled={isMutating}
                onClick={() => setIsCancelConfirmOpen((v) => !v)}
              >
                {isCancelConfirmOpen ? 'Close Cancel Box' : 'Cancel Offer'}
              </Button>
            )}
          </div>

          {canCancel && isCancelConfirmOpen && (
            <div className="mt-4 space-y-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-950">
              <p className="font-bold">Confirm Food Offer Cancellation</p>
              <p>
                {requiresCancelReason
                  ? 'Because an institution has already accepted this offer, please enter a reason so they are notified immediately.'
                  : 'Cancelling moves this offer out of your active dashboard into History.'}
              </p>
              <textarea
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation..."
                className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-[#2B1A12]"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="primary"
                  disabled={isMutating}
                  onClick={() => void handleCancel()}
                  className="text-xs"
                >
                  {isMutating ? 'Cancelling...' : 'Confirm Cancellation'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isMutating}
                  onClick={() => setIsCancelConfirmOpen(false)}
                  className="text-xs"
                >
                  Keep Offer
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Rule-Based Matching Recommendations (strictly eligible published/draft offers) */}
        {offer.eligibilityStatus === 'ELIGIBLE' &&
          ['DRAFT', 'PUBLISHED'].includes(offer.offerStatus) &&
          rankedMatches.length > 0 && (
            <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] sm:p-6">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#B85F38]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Explainable Rule-Based Matching (Weighted D / U / Q / T)
              </p>
              <div className="mt-3 space-y-3">
                {rankedMatches.map((need) => (
                  <div
                    key={need.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-bold text-[#2B1A12]">
                        {need.institutionName} — {need.title}
                        {need.itemName ? ` (${need.itemName})` : ''}
                      </p>
                      <p className="mt-0.5 text-[#8A6A5C]">
                        Remaining: {need.unallocatedRemaining} {need.unit} • Score:{' '}
                        <strong className="text-[#3A2016]">
                          {need.matchEvaluation?.compositeScore ?? 0}/100
                        </strong>
                      </p>
                      {need.matchEvaluation?.explanation && (
                        <p className="mt-1 text-[11px] text-[#6E5043]">
                          {need.matchEvaluation.explanation}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isMutating}
                      onClick={() => void handleSubmitToNeed(need)}
                    >
                      Submit to Need
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
      </div>
    </RestaurantShell>
  );
}
