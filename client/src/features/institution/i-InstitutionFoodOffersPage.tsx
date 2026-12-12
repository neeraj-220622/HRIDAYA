import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Gift,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  ShieldCheck,
  Store,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { PickupCoordinationCard } from '../../components/pickup/PickupCoordinationCard';
import { useAuth } from '../../context/AuthContext';
import { useAutoSync } from '../../hooks/useAutoSync';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import {
  acceptInstitutionFoodOffer,
  cancelInstitutionFoodOffer,
  confirmInstitutionFoodOfferReceipt,
  coordinateInstitutionFoodOfferPickup,
  fetchFoodOfferPhotoBlob,
  fetchInstitutionFoodOfferById,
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

function FoodOfferPhotoThumbnail({
  photoUrl,
  alt,
  variant = 'detail',
}: {
  photoUrl: string;
  alt: string;
  variant?: 'compact' | 'detail';
}) {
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

  if (variant === 'compact') {
    return (
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#EBD4C6] bg-[#F6E8DF] sm:h-16 sm:w-16">
        <img src={blobUrl} alt={alt} className="h-full w-full object-cover" />
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]">
      <img src={blobUrl} alt={alt} className="max-h-56 w-full object-cover" />
    </div>
  );
}

function formatOfferShortDate(value: string | null): string {
  if (!value) return 'Not specified';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatOfferDateTime(value: string | null): string {
  if (!value) return 'Not specified';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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

  const [selectedOffer, setSelectedOffer] = useState<InstitutionFoodOfferItem | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const [isPickupFormOpen, setIsPickupFormOpen] = useState(false);
  const [pickupDate, setPickupDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pickupSlot, setPickupSlot] = useState<string>(PICKUP_TIME_SLOTS[2]);
  const [pickupMethod, setPickupMethod] =
    useState<InstitutionFoodOfferDeliveryMethod>('INSTITUTION_PICKUP');
  const [pickupNotes, setPickupNotes] = useState('');

  const [isReceiptFormOpen, setIsReceiptFormOpen] = useState(false);
  const [receivedQtyInput, setReceivedQtyInput] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');

  const loadOffers = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
      }
      setErrorMessage(null);
      try {
        const data = await fetchInstitutionFoodOffers();
        setAvailableOffers(data.availableOffers);
        setAcceptedOffers(data.acceptedOffers);
        setSelectedOffer((prev) => {
          if (!prev) return null;
          const updated =
            data.availableOffers.find((o) => o.id === prev.id) ??
            data.acceptedOffers.find((o) => o.id === prev.id);
          return updated ?? prev;
        });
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
    },
    [logout]
  );

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  useAutoSync(() => loadOffers(true));

  const resetModalForms = useCallback(() => {
    setIsRejecting(false);
    setRejectionReason('');
    setIsPickupFormOpen(false);
    setPickupNotes('');
    setIsReceiptFormOpen(false);
    setReceivedQtyInput('');
    setReceiptNotes('');
    setDetailError(null);
  }, []);

  const closeDetailModal = useCallback(() => {
    setSelectedOffer(null);
    setIsDetailLoading(false);
    resetModalForms();
  }, [resetModalForms]);

  useEffect(() => {
    if (!selectedOffer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDetailModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOffer, closeDetailModal]);

  const loadAuthoritativeOffer = useCallback(
    async (offerId: string) => {
      setIsDetailLoading(true);
      setDetailError(null);
      try {
        const freshOffer = await fetchInstitutionFoodOfferById(offerId);
        setSelectedOffer((prev) => (prev && prev.id === offerId ? freshOffer : prev));
      } catch (err) {
        const parsed = parseInstitutionServiceError(
          err,
          'Unable to load the latest offer details.'
        );
        if (parsed.status === 401) {
          logout();
          return;
        }
        setDetailError(parsed.message);
      } finally {
        setIsDetailLoading(false);
      }
    },
    [logout]
  );

  const openOfferDetail = (offer: InstitutionFoodOfferItem) => {
    resetModalForms();
    setSelectedOffer(offer);
    void loadAuthoritativeOffer(offer.id);
  };

  const handleAccept = async (offer: InstitutionFoodOfferItem) => {
    setErrorMessage(null);
    setDetailError(null);
    setStatusMessage(null);
    setMutatingOfferId(offer.id);
    try {
      const updated = await acceptInstitutionFoodOffer(offer.id);
      setSelectedOffer(updated);
      setStatusMessage(
        `Accepted "${offer.itemName}" (${offer.remainingQuantity} ${offer.unit.toLowerCase()}) from ${offer.restaurantName}.`
      );
      await loadOffers(true);
      setActiveTab('ACCEPTED');
    } catch (err) {
      const msg = parseInstitutionServiceError(err, 'Could not accept food offer.').message;
      setDetailError(msg);
      await loadOffers(true);
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleConfirmReject = async (offerId: string) => {
    if (rejectionReason.trim().length < 5) {
      setDetailError('Please enter a rejection reason of at least 5 characters.');
      return;
    }
    setErrorMessage(null);
    setDetailError(null);
    setStatusMessage(null);
    setMutatingOfferId(offerId);
    try {
      await rejectInstitutionFoodOffer(offerId, rejectionReason.trim());
      closeDetailModal();
      setStatusMessage('Surplus food offer declined.');
      await loadOffers(true);
    } catch (err) {
      setDetailError(
        parseInstitutionServiceError(err, 'Failed to decline food offer.').message
      );
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleConfirmPickup = async (offerId: string) => {
    if (!pickupDate.trim()) {
      setDetailError('Pickup date is required.');
      return;
    }
    setErrorMessage(null);
    setDetailError(null);
    setStatusMessage(null);
    setMutatingOfferId(offerId);
    try {
      const updated = await coordinateInstitutionFoodOfferPickup(offerId, {
        method: pickupMethod,
        scheduledDate: pickupDate,
        scheduledTimeSlot: pickupSlot,
        notes: pickupNotes.trim() || undefined,
      });
      setSelectedOffer(updated);
      setIsPickupFormOpen(false);
      setPickupNotes('');
      setStatusMessage('Pickup schedule saved cleanly.');
      await loadOffers(true);
    } catch (err) {
      setDetailError(
        parseInstitutionServiceError(err, 'Failed to schedule pickup.').message
      );
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleConfirmReceipt = async (offer: InstitutionFoodOfferItem) => {
    const qty = Number(receivedQtyInput);
    if (!Number.isFinite(qty) || qty <= 0 || qty > offer.acceptedQuantity) {
      setDetailError(
        `Received quantity must be between 1 and ${offer.acceptedQuantity}.`
      );
      return;
    }
    setErrorMessage(null);
    setDetailError(null);
    setStatusMessage(null);
    setMutatingOfferId(offer.id);
    try {
      const updated = await confirmInstitutionFoodOfferReceipt(offer.id, {
        receivedQuantity: qty,
        receiptNotes: receiptNotes.trim() || undefined,
      });
      setSelectedOffer(updated);
      setIsReceiptFormOpen(false);
      setReceivedQtyInput('');
      setReceiptNotes('');
      setStatusMessage(`Receipt confirmed for "${offer.itemName}".`);
      await loadOffers(true);
    } catch (err) {
      setDetailError(
        parseInstitutionServiceError(err, 'Failed to confirm physical receipt.').message
      );
    } finally {
      setMutatingOfferId(null);
    }
  };

  const handleCancelOffer = async (offer: InstitutionFoodOfferItem) => {
    setErrorMessage(null);
    setDetailError(null);
    setStatusMessage(null);
    setMutatingOfferId(offer.id);
    try {
      const updated = await cancelInstitutionFoodOffer(offer.id);
      setSelectedOffer(updated);
      setStatusMessage(`Cancelled "${offer.itemName}". The restaurant was notified.`);
      await loadOffers(true);
    } catch (err) {
      setDetailError(parseInstitutionServiceError(err, 'Could not cancel food offer.').message);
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
              restaurant partners. Select any offer card to inspect full details,
              accept or decline, and track delivery.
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
        <div
          className={`grid gap-4 ${
            visibleList.length === 1 ? 'grid-cols-1' : 'lg:grid-cols-2'
          }`}
        >
          {visibleList.map((offer) => {
            const displayQty =
              activeTab === 'AVAILABLE' ? offer.remainingQuantity : offer.acceptedQuantity;

            return (
              <button
                key={offer.id}
                type="button"
                onClick={() => openOfferDetail(offer)}
                aria-label={`View details for ${offer.itemName} from ${offer.restaurantName}`}
                className="group flex w-full cursor-pointer flex-col justify-between rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 text-left shadow-[0_8px_24px_rgba(43,26,18,0.04)] transition-all hover:border-[#B85F38] hover:shadow-[0_14px_34px_rgba(43,26,18,0.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] sm:p-6"
              >
                <div className="space-y-4">
                  {/* Top row: Category / Type badge on left, Offer Status on right */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/30 bg-[#F2D9C9]/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#8F4322]">
                        {offer.foodCategory.replace(/_/g, ' ')}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1E4620]">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {offer.eligibilityStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-0.5 text-[11px] font-bold text-[#3A2016]">
                      {offer.offerStatus.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {/* Second row: Restaurant name as card title */}
                  <div>
                    <h2 className="font-display text-xl text-[#2B1A12] transition-colors group-hover:text-[#B85F38]">
                      {offer.restaurantName}
                    </h2>
                  </div>

                  {/* Information section: bordered box with left labels and right-aligned values */}
                  <div className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                        <Package className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                        Offered Item
                      </span>
                      <span className="text-right font-semibold text-[#2B1A12]">
                        {offer.itemName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2">
                      <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                        <Gift className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                        {activeTab === 'AVAILABLE' ? 'Available Quantity' : 'Accepted Quantity'}
                      </span>
                      <span className="font-bold text-[#3A2016]">
                        {displayQty} {offer.unit}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#EBD4C6]/70 pt-2">
                      <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                        Available Until
                      </span>
                      <span className="text-right font-semibold text-[#3A2016]">
                        {formatOfferDateTime(offer.availableUntil)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom row: Submission date on left, View Details -> on right */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6] pt-3.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                    <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    Submitted {formatOfferShortDate(offer.createdAt)}
                  </span>

                  <span className="inline-flex items-center gap-1 font-semibold text-[#B85F38] transition-colors group-hover:text-[#3A2016]">
                    View Details
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedOffer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Food offer details for ${selectedOffer.itemName}`}
          onClick={closeDetailModal}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#2B1A12]/65 px-3 pt-[80px] pb-20 backdrop-blur-xs sm:px-4 sm:pt-[88px] lg:items-center lg:pb-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[calc(100dvh-10.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_20px_50px_rgba(43,26,18,0.28)] lg:max-h-[calc(100dvh-7.5rem)]"
          >
            {/* Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#EBD4C6] px-5 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-0.5 text-[11px] font-bold text-[#3A2016]">
                    {selectedOffer.offerStatus.replace(/_/g, ' ')}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1E4620]">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {selectedOffer.eligibilityStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-xl text-[#2B1A12] sm:text-2xl">
                  {selectedOffer.itemName}
                </h2>
                <p className="text-xs font-semibold text-[#8F4322]">
                  {selectedOffer.restaurantName}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetailModal}
                aria-label="Close food offer details"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {isDetailLoading && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3.5 py-2.5 text-xs text-[#8A6A5C]"
                >
                  <Loader2 className="h-4 w-4 animate-spin text-[#B85F38]" aria-hidden="true" />
                  <span>Refreshing authoritative offer details...</span>
                </div>
              )}

              {detailError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2.5 rounded-2xl border border-[#A8382A]/35 bg-[#FDECEA] px-4 py-3 text-xs font-medium text-[#A8382A]"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{detailError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAuthoritativeOffer(selectedOffer.id)}
                    className="shrink-0 cursor-pointer font-bold underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              {selectedOffer.hasPhoto && selectedOffer.photoUrl && (
                <FoodOfferPhotoThumbnail
                  photoUrl={selectedOffer.photoUrl}
                  alt={selectedOffer.itemName}
                  variant="detail"
                />
              )}

              {/* Complete Restaurant Information */}
              <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                  <Store className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Restaurant Information
                </h3>
                <dl className="mt-2.5 space-y-2">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                      Restaurant Name
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                      {selectedOffer.restaurantName}
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8A6A5C]">
                      <MapPin className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                      Pickup Address
                    </dt>
                    <dd className="mt-0.5 text-[#2B1A12]">{selectedOffer.pickupAddress}</dd>
                  </div>
                  {selectedOffer.targetInstitutionName && (
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Targeted Institution
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#2B1A12]">
                        {selectedOffer.targetInstitutionName}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* Food Items & Quantities */}
              <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                  <Package className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Food Item &amp; Quantities
                </h3>
                <dl className="mt-2.5 grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">Item</dt>
                    <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                      {selectedOffer.itemName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">Category</dt>
                    <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                      {selectedOffer.foodCategory.replace(/_/g, ' ')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                      Available Quantity
                    </dt>
                    <dd className="mt-0.5 font-bold text-[#2B1A12]">
                      {selectedOffer.remainingQuantity} {selectedOffer.unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                      Total Offered
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                      {selectedOffer.quantity} {selectedOffer.unit}
                    </dd>
                  </div>
                  {selectedOffer.acceptedQuantity > 0 && (
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Accepted Quantity
                      </dt>
                      <dd className="mt-0.5 font-bold text-[#3A2016]">
                        {selectedOffer.acceptedQuantity} {selectedOffer.unit}
                      </dd>
                    </div>
                  )}
                  {typeof selectedOffer.receivedQuantity === 'number' && (
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Received Quantity
                      </dt>
                      <dd className="mt-0.5 font-bold text-[#1E4620]">
                        {selectedOffer.receivedQuantity} {selectedOffer.unit}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* Description & Availability / Expiry */}
              <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                  <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Description, Storage &amp; Availability
                </h3>
                <p className="mt-2 leading-relaxed text-[#6E5043]">
                  {selectedOffer.description}
                </p>
                <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                      Prepared At
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#2B1A12]">
                      {formatOfferDateTime(selectedOffer.preparedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                      Available Until (Expiry)
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                      {formatOfferDateTime(selectedOffer.availableUntil)}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                      Storage &amp; Hygiene
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#2B1A12]">
                      {selectedOffer.storageType.replace(/_/g, ' ')}
                      {typeof selectedOffer.storageTemperatureCelsius === 'number'
                        ? ` (${selectedOffer.storageTemperatureCelsius} °C)`
                        : ''}{' '}
                      ·{' '}
                      {selectedOffer.sealedPackaging
                        ? 'Sealed packaging confirmed'
                        : 'Unsealed'}
                    </dd>
                  </div>
                  {selectedOffer.pickupWindowLabel && (
                    <div className="sm:col-span-2">
                      <dt className="text-[10px] font-bold uppercase text-[#8A6A5C]">
                        Pickup Window
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#2B1A12]">
                        {selectedOffer.pickupWindowLabel}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* Food Eligibility Information */}
              <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Food Eligibility Information
                </h3>
                <p className="mt-2 font-semibold text-[#2B1A12]">
                  Status: {selectedOffer.eligibilityStatus.replace(/_/g, ' ')}
                </p>
                {selectedOffer.eligibilityRuleChecks.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {selectedOffer.eligibilityRuleChecks.map((check) => (
                      <li
                        key={check.ruleCode}
                        className="flex items-start gap-2 text-[#2B1A12]"
                      >
                        {check.passed ? (
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]"
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A8382A]"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          <span className="font-medium">{check.label}</span>
                          {check.reason ? ` — ${check.reason}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedOffer.ineligibilityReasons.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[#A8382A]">
                    {selectedOffer.ineligibilityReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Existing Pickup / Delivery Information */}
              <section className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Pickup &amp; Delivery Information
                </h3>
                <p className="mt-2 font-medium text-[#2B1A12]">
                  Preferred Method:{' '}
                  {selectedOffer.preferredDeliveryMethod === 'RESTAURANT_DELIVER'
                    ? 'Restaurant Delivery'
                    : 'Institution Pickup'}
                </p>

                {selectedOffer.pickupDetails && (
                  <div className="mt-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                    <p className="font-bold text-[#2B1A12]">
                      Scheduled: {selectedOffer.pickupDetails.scheduledDate} •{' '}
                      {selectedOffer.pickupDetails.scheduledTimeSlot}
                    </p>
                    <p className="text-[#8A6A5C]">
                      {selectedOffer.pickupDetails.method === 'RESTAURANT_DELIVER'
                        ? 'Restaurant Delivery'
                        : 'Institution Pickup'}
                      {selectedOffer.pickupDetails.notes
                        ? ` · ${selectedOffer.pickupDetails.notes}`
                        : ''}
                    </p>
                  </div>
                )}

                {selectedOffer.receiptConfirmedAt && (
                  <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#2D6A4F]/30 bg-[#E6F4EA] p-3 text-[#1E4620]">
                    <PackageCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-bold">
                        Receipt Confirmed (
                        {selectedOffer.receivedQuantity ?? selectedOffer.acceptedQuantity}{' '}
                        {selectedOffer.unit})
                      </p>
                      {selectedOffer.receiptNotes && <p>{selectedOffer.receiptNotes}</p>}
                    </div>
                  </div>
                )}
              </section>

              {/* Status-driven Actions */}
              {(() => {
                const busy = mutatingOfferId === selectedOffer.id;
                const canAccept =
                  selectedOffer.offerStatus === 'PUBLISHED' &&
                  selectedOffer.remainingQuantity > 0;
                const canPickup =
                  selectedOffer.offerStatus === 'ACCEPTED' ||
                  selectedOffer.offerStatus === 'PICKUP_SCHEDULED';
                const canConfirmReceipt =
                  selectedOffer.offerStatus === 'ACCEPTED' ||
                  selectedOffer.offerStatus === 'PICKUP_SCHEDULED' ||
                  selectedOffer.offerStatus === 'IN_TRANSIT' ||
                  selectedOffer.offerStatus === 'DELIVERED';
                const isAcceptedLifecycle =
                  selectedOffer.offerStatus !== 'PUBLISHED' &&
                  !['CANCELLED', 'EXPIRED'].includes(selectedOffer.offerStatus);

                return (
                  <div className="space-y-3 border-t border-[#EBD4C6] pt-4">
                    {canAccept && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          disabled={busy}
                          onClick={() => void handleAccept(selectedOffer)}
                          className="flex-1 text-xs"
                        >
                          {busy ? 'Processing...' : 'Accept Food Offer'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => {
                            setIsRejecting((prev) => !prev);
                            setRejectionReason('');
                          }}
                          className="text-xs"
                        >
                          Decline
                        </Button>
                      </div>
                    )}

                    {isRejecting && (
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
                            onClick={() => void handleConfirmReject(selectedOffer.id)}
                            className="text-xs"
                          >
                            Confirm Decline
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsRejecting(false)}
                            className="text-xs"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}

                    {isAcceptedLifecycle && (
                      <div className="space-y-3">
                        <PickupCoordinationCard
                          targetType="food-offer"
                          targetId={selectedOffer.id}
                          currentRole="INSTITUTION"
                          initialCoordination={selectedOffer.pickupCoordination}
                          defaultLocation={selectedOffer.pickupAddress}
                          defaultMethod={selectedOffer.preferredDeliveryMethod}
                          allowsScheduling={['ACCEPTED', 'PICKUP_SCHEDULED'].includes(
                            selectedOffer.offerStatus
                          )}
                          onUpdated={() => {
                            void loadOffers(true);
                            void loadAuthoritativeOffer(selectedOffer.id);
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
                                  setIsPickupFormOpen((prev) => !prev);
                                  setIsReceiptFormOpen(false);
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
                                  setIsReceiptFormOpen((prev) => !prev);
                                  setIsPickupFormOpen(false);
                                  setReceivedQtyInput(String(selectedOffer.acceptedQuantity));
                                  setReceiptNotes('');
                                }}
                                className="flex-1 text-xs"
                              >
                                Confirm Food Receipt
                              </Button>
                            )}
                            {canConfirmReceipt && (
                              <Button
                                type="button"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => void handleCancelOffer(selectedOffer)}
                                className="text-xs"
                              >
                                {busy ? 'Cancelling...' : 'Cancel Offer'}
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {isPickupFormOpen && (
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
                          onClick={() => void handleConfirmPickup(selectedOffer.id)}
                          className="w-full text-xs"
                        >
                          Save Pickup Window
                        </Button>
                      </div>
                    )}

                    {isReceiptFormOpen && (
                      <div className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3 text-xs">
                        <label className="block font-semibold text-[#3A2016]">
                          Received Quantity ({selectedOffer.unit}, max{' '}
                          {selectedOffer.acceptedQuantity})
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={selectedOffer.acceptedQuantity}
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
                            onClick={() => void handleConfirmReceipt(selectedOffer)}
                            className="flex-1 text-xs"
                          >
                            {busy ? 'Confirming...' : 'Complete Receipt Confirmation'}
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsReceiptFormOpen(false)}
                            className="text-xs"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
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
