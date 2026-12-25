import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Gift,
  Info,
  Package,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { PickupCoordinationCard } from '../../components/pickup/PickupCoordinationCard';
import { downloadDeliveryReceiptApi } from '../../services/pickup.service';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { deriveDonationWorkflowStage } from '../../utils/donationWorkflow';
import {
  ContributionKindBadge,
  ContributionSourceBadge,
  ContributionStatusBadge,
} from './i-ContributionStatusBadge';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import {
  acceptInstitutionContribution,
  cancelInstitutionContribution,
  confirmContributionReceipt,
  fetchInstitutionContributionById,
  recordContributionDelivery,
  rejectInstitutionContribution,
} from './i-contribution.service';
import {
  formatContributionDate,
  type InstitutionContributionDetailData,
} from './i-contribution.types';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';

function ContributionDetailContent({
  onDashboardMutated,
}: {
  onDashboardMutated: () => Promise<void>;
}) {
  const { donationId } = useParams<{ donationId: string }>();
  const { logout } = useAuth();

  const [detail, setDetail] = useState<InstitutionContributionDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isAccepting, setIsAccepting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isRejectFormOpen, setIsRejectFormOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reasonValidationError, setReasonValidationError] = useState<string | null>(
    null
  );
  const [isRejecting, setIsRejecting] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [isDeliveryFormOpen, setIsDeliveryFormOpen] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState('DROP_OFF');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [isRecordingDelivery, setIsRecordingDelivery] = useState(false);

  const [isReceiptFormOpen, setIsReceiptFormOpen] = useState(false);
  const [receivedQuantityInput, setReceivedQuantityInput] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');
  const [receiptValidationError, setReceiptValidationError] = useState<string | null>(null);
  const [isConfirmingReceipt, setIsConfirmingReceipt] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const hasPhoto = detail?.contribution.hasPhoto;
    const contribId = detail?.contribution.id;
    if (!hasPhoto || !contribId) {
      setPhotoPreviewUrl(null);
      return;
    }
    void api
      .get<Blob>(`/institutions/contributions/${contribId}/photo`, {
        responseType: 'blob',
      })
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
  }, [detail?.contribution.hasPhoto, detail?.contribution.id]);

  const loadContribution = useCallback(async () => {
    if (!donationId) {
      setLoadError('Missing contribution identifier.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchInstitutionContributionById(donationId);
      setDetail(data);
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load contribution details.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setLoadError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [donationId, logout]);

  useEffect(() => {
    void loadContribution();
  }, [loadContribution]);

  const handleAccept = async () => {
    if (!donationId || isAccepting || isRejecting || isCancelling) {
      return;
    }

    setIsAccepting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await acceptInstitutionContribution(donationId);
      setDetail(updated);
      setIsRejectFormOpen(false);
      setActionSuccess(
        updated.contribution.donationKind === 'DIRECT_OFFER'
          ? 'Direct donation offer accepted. Delivery coordination and receipt confirmation remain separate next steps.'
          : 'Contribution accepted. Capacity is now reserved on the linked requirement; pickup coordination and receipt confirmation remain separate next steps.'
      );
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to accept this contribution right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setActionError(parsed.message);
    } finally {
      setIsAccepting(false);
    }
  };

  const handleReject = async () => {
    if (!donationId || isAccepting || isRejecting || isCancelling) {
      return;
    }

    const trimmed = rejectionReason.trim();
    if (trimmed.length < 5) {
      setReasonValidationError(
        'Please provide a rejection reason of at least 5 characters.'
      );
      return;
    }

    setReasonValidationError(null);
    setActionError(null);
    setActionSuccess(null);
    setIsRejecting(true);

    try {
      const updated = await rejectInstitutionContribution(donationId, trimmed);
      setDetail(updated);
      setIsRejectFormOpen(false);
      setRejectionReason('');
      setActionSuccess('Contribution has been rejected with your reason recorded.');
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to reject this contribution right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setActionError(parsed.message);
    } finally {
      setIsRejecting(false);
    }
  };

  const handleCancel = async () => {
    if (!donationId || isCancelling) return;
    setIsCancelling(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await cancelInstitutionContribution(donationId);
      setDetail(updated);
      setActionSuccess('Contribution cancelled. The contributor and institution representatives were notified.');
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(err, 'Unable to cancel this contribution right now.');
      if (parsed.status === 401) { logout(); return; }
      setActionError(parsed.message);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleRecordDelivery = async () => {
    if (!donationId || isRecordingDelivery || isConfirmingReceipt) {
      return;
    }

    setIsRecordingDelivery(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await recordContributionDelivery(donationId, {
        method: deliveryMethod.trim() || undefined,
        notes: deliveryNotes.trim() || undefined,
      });
      setDetail(updated);
      setIsDeliveryFormOpen(false);
      setActionSuccess(
        'Delivery recorded. Next, verify the received items and confirm physical receipt.'
      );
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to record delivery arrival right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setActionError(parsed.message);
    } finally {
      setIsRecordingDelivery(false);
    }
  };

  const handleConfirmReceipt = async () => {
    if (!donationId || !detail || isRecordingDelivery || isConfirmingReceipt) {
      return;
    }

    const qty = Number(receivedQuantityInput);
    if (!receivedQuantityInput.trim() || !Number.isFinite(qty) || qty <= 0) {
      setReceiptValidationError('Enter a valid positive received quantity.');
      return;
    }
    if (qty > detail.contribution.quantity) {
      setReceiptValidationError(
        `Received quantity cannot exceed committed quantity (${detail.contribution.quantity} ${detail.contribution.unit}).`
      );
      return;
    }

    setReceiptValidationError(null);
    setActionError(null);
    setActionSuccess(null);
    setIsConfirmingReceipt(true);

    try {
      const updated = await confirmContributionReceipt(donationId, {
        receivedQuantity: qty,
        ...(receiptNotes.trim() ? { receiptNotes: receiptNotes.trim() } : {}),
      });
      setDetail(updated);
      setIsReceiptFormOpen(false);
      setIsDeliveryFormOpen(false);
      setActionSuccess(
        updated.contribution.donationKind === 'DIRECT_OFFER'
          ? `Physical receipt confirmed (${qty} ${detail.contribution.unit}) for this direct donation offer.`
          : `Physical receipt confirmed (${qty} ${detail.contribution.unit}). Linked requirement fulfilment totals have been updated.`
      );
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to confirm physical receipt right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setActionError(parsed.message);
    } finally {
      setIsConfirmingReceipt(false);
    }
  };

  if (isLoading) {
    return (
      <Card className="mx-auto max-w-4xl py-12 text-center text-sm text-[#8A6A5C]">
        Loading contribution details...
      </Card>
    );
  }

  if (loadError || !detail) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          to={INSTITUTION_ROUTES.DONATIONS}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Incoming Contributions
        </Link>
        <Card className="space-y-4 p-6">
          <div role="alert" className="flex items-start gap-3 text-sm text-[#8E2A1E]">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{loadError ?? 'Contribution record could not be loaded.'}</span>
          </div>
          <Button
            type="button"
            icon={RefreshCw}
            iconPosition="left"
            onClick={() => void loadContribution()}
          >
            Try Again
          </Button>
        </Card>
      </div>
    );
  }

  const { contribution, linkedNeed } = detail;
  const workflowStage = deriveDonationWorkflowStage(
    contribution.status,
    contribution.pickupCoordination
  );
  const canReview =
    workflowStage === 'CONTRIBUTION_SUBMITTED' && !contribution.acceptedAt;
  const canRecordDelivery = workflowStage === 'PICKED_UP';
  const canConfirmReceipt = workflowStage === 'DELIVERED';
  const handoverStartedCoordStatuses = new Set([
    'PICKUP_INITIATED',
    'PICKUP_IN_PROGRESS',
    'PICKED_UP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COMPLETED',
  ]);
  const hasHandoverStarted =
    handoverStartedCoordStatuses.has(
      (contribution.pickupCoordination?.status ?? '').toUpperCase()
    ) ||
    ['IN_TRANSIT', 'DELIVERED', 'RECEIPT_CONFIRMED', 'RECEIVED'].includes(
      contribution.status
    );
  const canCancel =
    !hasHandoverStarted &&
    !['CANCELLED', 'REJECTED'].includes(contribution.status) &&
    !contribution.receiptConfirmedAt;
  const confirmedSchedule = contribution.pickupCoordination?.confirmedDetails ?? null;
  const showPickupCoordination = [
    'CONTRIBUTION_ACCEPTED',
    'PICKUP_PROPOSED',
    'PICKUP_CHANGES_REQUESTED',
    'PICKUP_CONFIRMED',
    'PICKED_UP',
    'DELIVERED',
  ].includes(workflowStage);
  const allowsPickupScheduling = [
    'CONTRIBUTION_ACCEPTED',
    'PICKUP_PROPOSED',
    'PICKUP_CHANGES_REQUESTED',
    'PICKUP_CONFIRMED',
  ].includes(workflowStage);
  const unallocatedQuantity = linkedNeed
    ? Math.max(
        0,
        Number(
          (
            linkedNeed.quantityRequired -
            linkedNeed.fulfilledQuantity -
            linkedNeed.reservedQuantity
          ).toFixed(2)
        )
      )
    : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={INSTITUTION_ROUTES.DONATIONS}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Incoming Contributions
        </Link>
        <CardRefreshButton
          onRefresh={loadContribution}
          title="Refresh contribution status and mutual pickup schedule"
        />
      </div>

      {actionSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#B85F38]/40 bg-[#F2D9C9] px-4 py-3 text-xs font-medium text-[#3A2016]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/35 bg-[#F9E3DF] px-4 py-3 text-xs font-medium text-[#8E2A1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      <Card className="p-5 sm:p-8">
        <div className="flex flex-col gap-4 border-b border-[#EBD4C6] pb-5 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ContributionKindBadge kind={contribution.donationKind} />
              <ContributionSourceBadge sourceType={contribution.sourceType} />
              <ContributionStatusBadge
                status={contribution.status}
                pickupCoordination={contribution.pickupCoordination}
              />
            </div>
            <h1 className="font-display text-2xl leading-tight text-[#2B1A12] sm:text-3xl">
              {contribution.donorName}
            </h1>
            <p className="text-xs text-[#8A6A5C]">
              {contribution.donationKind === 'DIRECT_OFFER' ? 'Offered ' : 'Committed '}
              <strong className="text-[#2B1A12]">
                {contribution.quantity} {contribution.unit}
              </strong>{' '}
              {contribution.donationKind === 'DIRECT_OFFER' ? 'directly — ' : 'for '}
              <strong className="text-[#3A2016]">
                {contribution.donationKind === 'DIRECT_OFFER'
                  ? contribution.itemName
                  : contribution.needTitle}
              </strong>
            </p>
          </div>

          {canReview && (
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                disabled={isAccepting || isRejecting || isCancelling}
                onClick={() => void handleAccept()}
                className="min-h-[42px] px-5 py-2 text-xs"
              >
                {isAccepting ? 'Accepting...' : 'Accept Contribution'}
              </Button>
              <button
                type="button"
                disabled={isAccepting || isRejecting || isCancelling}
                onClick={() => {
                  setIsRejectFormOpen((prev) => !prev);
                  setReasonValidationError(null);
                  setActionError(null);
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border border-[#A8382A]/40 bg-[#F9E3DF] px-4 py-2 text-xs font-semibold text-[#8E2A1E] transition-colors hover:bg-[#A8382A] hover:text-[#FCF4EE] disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                {isRejectFormOpen ? 'Cancel Rejection' : 'Reject Contribution'}
              </button>
            </div>
          )}

          {canCancel && (
            <Button type="button" disabled={isCancelling} onClick={() => void handleCancel()} className="min-h-[42px] border border-[#A8382A]/40 bg-[#F9E3DF] px-5 py-2 text-xs text-[#8E2A1E]">
              {isCancelling ? 'Cancelling...' : 'Cancel Contribution'}
            </Button>
          )}

          {(canRecordDelivery || canConfirmReceipt) && (
            <div className="flex flex-wrap gap-2.5">
              {canRecordDelivery && (
                <Button
                  type="button"
                  variant="secondary"
                  icon={Truck}
                  iconPosition="left"
                  disabled={isRecordingDelivery || isConfirmingReceipt}
                  onClick={() => {
                    setIsDeliveryFormOpen((prev) => !prev);
                    setIsReceiptFormOpen(false);
                    setActionError(null);
                  }}
                  className="min-h-[42px] px-4 py-2 text-xs"
                >
                  {isDeliveryFormOpen ? 'Cancel Delivery Form' : 'Mark Arrived (Delivered)'}
                </Button>
              )}
              {canConfirmReceipt && (
                <Button
                  type="button"
                  icon={CheckCircle2}
                  iconPosition="left"
                  disabled={isRecordingDelivery || isConfirmingReceipt}
                  onClick={() => {
                    setReceivedQuantityInput(String(contribution.quantity));
                    setReceiptValidationError(null);
                    setIsReceiptFormOpen((prev) => !prev);
                    setIsDeliveryFormOpen(false);
                    setActionError(null);
                  }}
                  className="min-h-[42px] px-5 py-2 text-xs"
                >
                  {isReceiptFormOpen ? 'Cancel Receipt' : 'Confirm Physical Receipt'}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Inline Delivery Recording Panel */}
        {canRecordDelivery && isDeliveryFormOpen && (
          <div className="mt-5 space-y-3 rounded-2xl border border-[#B85F38]/35 bg-[#F2D9C9]/45 p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[#3A2016]">
              Record Delivery Arrival
            </h2>
            <p className="text-xs leading-relaxed text-[#6E5043]">
              Mark that items have reached your facility before counting and confirming
              the final received quantity.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="delivery-method"
                  className="block text-xs font-semibold text-[#3A2016]"
                >
                  Delivery Method
                </label>
                <select
                  id="delivery-method"
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value)}
                  disabled={isRecordingDelivery}
                  className="mt-1 h-10 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                >
                  <option value="DROP_OFF">Donor Drop-Off at Institution</option>
                  <option value="PICKUP">Institution / Volunteer Pickup</option>
                  <option value="COURIER">Partner Delivery</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="delivery-notes"
                  className="block text-xs font-semibold text-[#3A2016]"
                >
                  Arrival Notes (Optional)
                </label>
                <input
                  id="delivery-notes"
                  type="text"
                  maxLength={300}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  disabled={isRecordingDelivery}
                  placeholder="e.g., Received at gate office"
                  className="mt-1 h-10 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isRecordingDelivery}
                onClick={() => void handleRecordDelivery()}
                className="cursor-pointer rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-50"
              >
                {isRecordingDelivery ? 'Saving Delivery...' : 'Mark as Delivered'}
              </button>
              <button
                type="button"
                disabled={isRecordingDelivery}
                onClick={() => setIsDeliveryFormOpen(false)}
                className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Inline Physical Receipt Confirmation Panel */}
        {canConfirmReceipt && isReceiptFormOpen && (
          <div className="mt-5 space-y-3 rounded-2xl border border-[#B85F38]/40 bg-[#F2D9C9]/55 p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[#3A2016]">
              Confirm Physical Receipt &amp; Quantity
            </h2>
            <p className="text-xs leading-relaxed text-[#6E5043]">
              Confirm the actual inspected quantity received (max{' '}
              {contribution.quantity} {contribution.unit}). Confirming receipt
              converts reserved commitment into fulfilled Need quantity.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="receipt-quantity"
                  className="block text-xs font-semibold text-[#3A2016]"
                >
                  Actual Received Quantity ({contribution.unit}) *
                </label>
                <input
                  id="receipt-quantity"
                  type="number"
                  min={0.01}
                  max={contribution.quantity}
                  step="any"
                  value={receivedQuantityInput}
                  onChange={(e) => {
                    setReceivedQuantityInput(e.target.value);
                    if (receiptValidationError) {
                      setReceiptValidationError(null);
                    }
                  }}
                  disabled={isConfirmingReceipt}
                  className="mt-1 h-10 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                />
                {receiptValidationError && (
                  <p role="alert" className="mt-1 text-xs font-medium text-[#8E2A1E]">
                    {receiptValidationError}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="receipt-notes"
                  className="block text-xs font-semibold text-[#3A2016]"
                >
                  Receipt Notes (Optional)
                </label>
                <input
                  id="receipt-notes"
                  type="text"
                  maxLength={400}
                  value={receiptNotes}
                  onChange={(e) => setReceiptNotes(e.target.value)}
                  disabled={isConfirmingReceipt}
                  placeholder="e.g., Inspected packaging and stored in pantry"
                  className="mt-1 h-10 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isConfirmingReceipt}
                onClick={() => void handleConfirmReceipt()}
                className="cursor-pointer rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-50"
              >
                {isConfirmingReceipt ? 'Confirming Receipt...' : 'Confirm Receipt & Update Need'}
              </button>
              <button
                type="button"
                disabled={isConfirmingReceipt}
                onClick={() => setIsReceiptFormOpen(false)}
                className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Inline Rejection Reason Panel */}
        {canReview && isRejectFormOpen && (
          <div className="mt-5 space-y-3 rounded-2xl border border-[#A8382A]/35 bg-[#F9E3DF]/65 p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[#8E2A1E]">
              Provide Rejection Reason
            </h2>
            <p className="text-xs leading-relaxed text-[#5E2820]">
              Please explain why this contribution cannot be accepted (for example,
              schedule incompatibility or duplicate item stock). A reason is required
              and will be recorded cleanly.
            </p>
            <div>
              <label
                htmlFor="contribution-rejection-reason"
                className="block text-xs font-semibold text-[#5E2820]"
              >
                Rejection Reason *
              </label>
              <textarea
                id="contribution-rejection-reason"
                rows={3}
                maxLength={400}
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  if (reasonValidationError) {
                    setReasonValidationError(null);
                  }
                }}
                disabled={isRejecting}
                placeholder="Explain clearly why your institution cannot accept this contribution..."
                className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8382A]"
              />
              {reasonValidationError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#8E2A1E]">
                  {reasonValidationError}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isRejecting}
                onClick={() => void handleReject()}
                className="cursor-pointer rounded-full bg-[#8E2A1E] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#6E1F15] disabled:opacity-50"
              >
                {isRejecting ? 'Recording Rejection...' : 'Confirm Rejection'}
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={() => setIsRejectFormOpen(false)}
                className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Left: Linked Requirement & Lifecycle Stage Clarification */}
          <div className="space-y-5 lg:col-span-7">
            <div className="space-y-3.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg text-[#2B1A12]">
                  {contribution.donationKind === 'DIRECT_OFFER'
                    ? 'Direct Donation Offer Details'
                    : 'Linked Requirement'}
                </h2>
                {contribution.donationKind === 'NEED_FULFILMENT' && contribution.needId && (
                  <Link
                    to={`/institution/requests/${contribution.needId}`}
                    className="font-semibold text-[#B85F38] hover:text-[#3A2016]"
                  >
                    Open Requirement →
                  </Link>
                )}
              </div>

              <p className="text-sm font-semibold text-[#2B1A12]">
                {contribution.donationKind === 'DIRECT_OFFER'
                  ? contribution.itemName
                  : linkedNeed
                    ? linkedNeed.title
                    : contribution.needTitle}
              </p>

              {contribution.donationKind === 'DIRECT_OFFER' && (
                <div className="space-y-2.5 pt-1 text-xs">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                      <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                        Category
                      </p>
                      <p className="mt-0.5 font-bold text-[#2B1A12]">
                        {contribution.category ?? 'OTHER'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                      <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                        Offered Quantity
                      </p>
                      <p className="mt-0.5 font-bold text-[#B85F38]">
                        {contribution.quantity} {contribution.unit}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                      <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                        Preferred Method
                      </p>
                      <p className="mt-0.5 font-bold text-[#3A2016]">
                        {contribution.preferredDeliveryMethod === 'PICKUP_BY_INSTITUTION'
                          ? 'Institution Pickup'
                          : 'Donor Delivery'}
                      </p>
                    </div>
                  </div>
                  {contribution.description && (
                    <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-[#6E5043]">
                      <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                        Item Description
                      </p>
                      <p className="mt-1 leading-relaxed text-[#2B1A12]">
                        {contribution.description}
                      </p>
                    </div>
                  )}
                  {photoPreviewUrl && (
                    <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                      <p className="mb-2 text-[10px] font-semibold uppercase text-[#8A6A5C]">
                        Attached Item Photo
                      </p>
                      <img
                        src={photoPreviewUrl}
                        alt={contribution.itemName}
                        className="max-h-56 w-auto rounded-xl border border-[#EBD4C6] object-cover"
                      />
                    </div>
                  )}
                </div>
              )}

              {contribution.donationKind === 'NEED_FULFILMENT' && linkedNeed && (
                <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                      Required
                    </p>
                    <p className="mt-0.5 font-bold text-[#2B1A12]">
                      {linkedNeed.quantityRequired} {linkedNeed.unit}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                      Reserved
                    </p>
                    <p className="mt-0.5 font-bold text-[#B85F38]">
                      {linkedNeed.reservedQuantity} {linkedNeed.unit}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                      Received
                    </p>
                    <p className="mt-0.5 font-bold text-[#3A2016]">
                      {linkedNeed.fulfilledQuantity} {linkedNeed.unit}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#8A6A5C]">
                      Unallocated
                    </p>
                    <p className="mt-0.5 font-bold text-[#2B1A12]">
                      {unallocatedQuantity} {linkedNeed.unit}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-[#6E5043]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <span>
                  {contribution.donationKind === 'DIRECT_OFFER'
                    ? 'Direct donation offers follow accept, pickup coordination, and physical receipt confirmation without altering any published Need quantities.'
                    : 'Accepting a contribution reserves quantity cleanly while physical delivery and actual received quantity remain pending confirmation.'}
                </span>
              </div>

              {showPickupCoordination && (
                <PickupCoordinationCard
                  targetType="donation"
                  targetId={contribution.id}
                  currentRole="INSTITUTION"
                  initialCoordination={contribution.pickupCoordination}
                  defaultLocation="Institution campus"
                  defaultMethod={contribution.preferredDeliveryMethod ?? undefined}
                  allowsScheduling={allowsPickupScheduling}
                  onUpdated={() => {
                    void loadContribution();
                  }}
                />
              )}
            </div>

            {contribution.status === 'REJECTED' && (
              <div className="space-y-1.5 rounded-2xl border border-[#A8382A]/35 bg-[#F9E3DF]/55 p-4 text-xs">
                <p className="font-bold text-[#8E2A1E]">
                  Rejection Recorded ({formatContributionDate(contribution.rejectedAt, true)})
                </p>
                <p className="text-[#5E2820]">
                  Reason: {contribution.rejectionReason ?? 'No reason recorded.'}
                </p>
              </div>
            )}
          </div>

          {/* Right: Attribution, Schedule & Lifecycle Audit */}
          <div className="flex w-full flex-col items-center justify-center lg:col-span-5">
            <div className="w-full max-w-md space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 text-xs">
              <h2 className="font-display text-lg text-[#2B1A12]">
                Contribution Summary
              </h2>

              <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Truck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Delivery Method
                </span>
                <span className="font-semibold text-[#2B1A12]">
                  {contribution.preferredDeliveryMethod === 'PICKUP_BY_INSTITUTION' ||
                  contribution.pickupCoordination?.fulfillmentMethod === 'INSTITUTION_PICKUP'
                    ? 'Institution Will Pick Up'
                    : 'I Will Deliver Myself'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Gift className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Quantity Pledged
                </span>
                <span className="font-bold text-[#2B1A12]">
                  {contribution.quantity} {contribution.unit}
                </span>
              </div>

              {contribution.communityName && (
                <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                  <span className="text-[#8A6A5C]">Community Group</span>
                  <span className="font-semibold text-[#2B1A12]">
                    {contribution.communityName}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Submitted On
                </span>
                <span className="font-semibold text-[#2B1A12]">
                  {formatContributionDate(contribution.createdAt, true)}
                </span>
              </div>

              {contribution.acceptedAt && (
                <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                    <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    Accepted On
                  </span>
                  <span className="font-semibold text-[#2B1A12]">
                    {formatContributionDate(contribution.acceptedAt, true)}
                  </span>
                </div>
              )}

              <div className="flex items-start justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Scheduled On
                </span>
                <span className="text-right font-semibold text-[#2B1A12]">
                  {confirmedSchedule
                    ? `${confirmedSchedule.scheduledDate} · ${confirmedSchedule.scheduledTimeSlot}`
                    : 'Not scheduled yet'}
                </span>
              </div>

              {contribution.pickupDetails && (
                <div className="flex items-start justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                    <Truck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    Pickup / Delivery
                  </span>
                  <span className="text-right font-semibold text-[#2B1A12]">
                    {contribution.pickupDetails.method ?? 'Scheduled'}{' '}
                    {contribution.pickupDetails.timeWindow
                      ? `(${contribution.pickupDetails.timeWindow})`
                      : ''}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                  <Package className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Receipt Confirmed
                </span>
                <span className="font-semibold text-[#2B1A12]">
                  {contribution.receiptConfirmedAt
                    ? `${contribution.receivedQuantity ?? contribution.quantity} ${contribution.unit} on ${formatContributionDate(contribution.receiptConfirmedAt)}`
                    : 'Pending physical receipt'}
                </span>
              </div>

              {contribution.pickupCoordination?.digitalReceipt?.available && (
                <div className="border-t border-[#EBD4C6] pt-3">
                  <Button
                    type="button"
                    onClick={() =>
                      void downloadDeliveryReceiptApi(
                        'donation',
                        contribution.id,
                        contribution.pickupCoordination?.digitalReceipt?.receiptNumber
                      )
                    }
                    className="w-full py-2 text-xs"
                  >
                    Download Receipt ({contribution.pickupCoordination.digitalReceipt.receiptNumber})
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function InstitutionDonationDetailPage() {
  return (
    <InstitutionDashboardLayout>
      {({ reload }) => <ContributionDetailContent onDashboardMutated={reload} />}
    </InstitutionDashboardLayout>
  );
}
