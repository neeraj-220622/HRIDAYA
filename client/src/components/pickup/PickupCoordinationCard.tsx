import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  MapPin,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { InlineMessage } from '../feedback';
import {
  advancePickupHandoverStageApi,
  downloadDeliveryReceiptApi,
  fetchPickupCoordinationApi,
  proposePickupScheduleApi,
  requestDeliveryOtpApi,
  respondToPickupProposalApi,
  verifyDeliveryOtpApi,
} from '../../services/pickup.service';
import type {
  CanonicalFulfillmentMethod,
  PickupHandoverStage,
  PickupParticipantRole,
  PickupTargetType,
  SafePickupCoordinationDto,
} from '../../types/pickup';
import { CardRefreshButton } from '../common/CardRefreshButton';

type HandoverMethodValue = 'DELIVER_BY_DONOR' | 'INSTITUTION_PICKUP';

const METHOD_OPTIONS: Array<{ value: HandoverMethodValue; label: string }> = [
  { value: 'DELIVER_BY_DONOR', label: 'Donor Drops Off at Institution' },
  { value: 'INSTITUTION_PICKUP', label: 'Institution / Volunteer Pickup' },
];

function normalizeHandoverMethod(
  rawMethod: string | null | undefined,
  targetType: PickupTargetType
): HandoverMethodValue {
  const upper = (rawMethod ?? '').trim().toUpperCase();
  if (
    upper === 'INSTITUTION_PICKUP' ||
    upper === 'PICKUP_BY_INSTITUTION' ||
    upper === 'PICKUP' ||
    upper === 'VOLUNTEER_PICKUP' ||
    upper === 'COMMUNITY_VAN'
  ) {
    return 'INSTITUTION_PICKUP';
  }
  if (
    upper === 'DELIVER_BY_DONOR' ||
    upper === 'SELF_DELIVERY' ||
    upper === 'DELIVERY' ||
    upper === 'RESTAURANT_DELIVER' ||
    upper === 'RESTAURANT_DELIVERY'
  ) {
    return 'DELIVER_BY_DONOR';
  }
  return targetType === 'food-offer' ? 'INSTITUTION_PICKUP' : 'DELIVER_BY_DONOR';
}

function formatHandoverMethodLabel(rawMethod: string): string {
  const upper = rawMethod.trim().toUpperCase();
  if (upper === 'DELIVER_BY_DONOR') {
    return 'Donor Drops Off at Institution';
  }
  if (upper === 'INSTITUTION_PICKUP' || upper === 'PICKUP_BY_INSTITUTION') {
    return 'Institution / Volunteer Pickup';
  }
  return rawMethod.replace(/_/g, ' ');
}

const DEFAULT_TIME_SLOTS = [
  '09:00 AM – 11:00 AM IST',
  '11:00 AM – 01:00 PM IST',
  '02:00 PM – 04:00 PM IST',
  '04:00 PM – 06:00 PM IST',
  '06:00 PM – 08:00 PM IST',
];

function extractPickupError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return err instanceof Error ? err.message : 'Unable to update pickup coordination.';
}

function getRoleLabel(role: PickupParticipantRole | null): string {
  if (role === 'DONOR') return 'Donor';
  if (role === 'RESTAURANT') return 'Restaurant';
  if (role === 'INSTITUTION') return 'Institution';
  return 'Other party';
}

function resolveFulfillmentMethod(
  coord: SafePickupCoordinationDto | null,
  defaultMethod: string | undefined,
  targetType: PickupTargetType
): CanonicalFulfillmentMethod {
  if (coord?.fulfillmentMethod) return coord.fulfillmentMethod;
  const raw = (
    coord?.confirmedDetails?.method ||
    coord?.activeProposal?.method ||
    defaultMethod ||
    ''
  )
    .trim()
    .toUpperCase();
  if (
    raw === 'PICKUP_BY_INSTITUTION' ||
    raw === 'INSTITUTION_PICKUP' ||
    raw === 'PICKUP'
  ) {
    return 'INSTITUTION_PICKUP';
  }
  if (
    raw === 'DELIVER_BY_DONOR' ||
    raw === 'RESTAURANT_DELIVER' ||
    raw === 'SELF_DELIVERY' ||
    raw === 'DELIVERY' ||
    raw === 'RESTAURANT_DELIVERY'
  ) {
    return 'SELF_DELIVERY';
  }
  return targetType === 'food-offer' ? 'INSTITUTION_PICKUP' : 'SELF_DELIVERY';
}

export interface PickupCoordinationCardProps {
  targetType: PickupTargetType;
  targetId: string;
  currentRole: PickupParticipantRole;
  initialCoordination?: SafePickupCoordinationDto | null;
  defaultLocation?: string;
  defaultMethod?: string;
  allowsScheduling?: boolean;
  onUpdated?: (coord: SafePickupCoordinationDto) => void;
}

export function PickupCoordinationCard({
  targetType,
  targetId,
  currentRole,
  initialCoordination,
  defaultLocation = '',
  defaultMethod,
  allowsScheduling = true,
  onUpdated,
}: PickupCoordinationCardProps) {
  const [coord, setCoord] = useState<SafePickupCoordinationDto | null>(
    initialCoordination ?? null
  );
  const [showProposalForm, setShowProposalForm] = useState(
    !initialCoordination ||
      initialCoordination.status === 'NOT_SCHEDULED' ||
      initialCoordination.status === 'REJECTED'
  );
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setCoord(initialCoordination ?? null);
    if (
      initialCoordination?.status === 'NOT_SCHEDULED' ||
      initialCoordination?.status === 'REJECTED'
    ) {
      setShowProposalForm(true);
    } else if (
      initialCoordination?.status === 'CONFIRMED' ||
      initialCoordination?.status === 'PICKED_UP' ||
      initialCoordination?.status === 'DELIVERED' ||
      initialCoordination?.status === 'COMPLETED'
    ) {
      setShowProposalForm(false);
    }
  }, [initialCoordination, targetId]);

  const [method, setMethod] = useState<HandoverMethodValue>(() =>
    normalizeHandoverMethod(
      initialCoordination?.activeProposal?.method ?? defaultMethod,
      targetType
    )
  );
  const [scheduledDate, setScheduledDate] = useState(
    initialCoordination?.activeProposal?.scheduledDate ||
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [scheduledTimeSlot, setScheduledTimeSlot] = useState(
    initialCoordination?.activeProposal?.scheduledTimeSlot || DEFAULT_TIME_SLOTS[1]
  );
  const [pickupLocation, setPickupLocation] = useState(
    initialCoordination?.activeProposal?.pickupLocation ||
      defaultLocation ||
      'Verified campus / outlet pickup point'
  );
  const [instructions, setInstructions] = useState(
    initialCoordination?.activeProposal?.instructions || ''
  );

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [travelConfirmed, setTravelConfirmed] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [acknowledgementConfirmed, setAcknowledgementConfirmed] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const verif = coord?.deliveryVerification;
    if (!verif?.otpResendAvailableAt && !verif?.otpExpiresAt) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [coord?.deliveryVerification?.otpResendAvailableAt, coord?.deliveryVerification?.otpExpiresAt]);

  useEffect(() => {
    setTravelConfirmed(false);
    setOtpInput('');
    setAcknowledgementConfirmed(false);
    setErrorMsg(null);
  }, [targetId, coord?.status]);

  const applyCoordUpdate = (next: SafePickupCoordinationDto, msg?: string) => {
    setCoord(next);
    if (msg) setSuccessMsg(msg);
    setErrorMsg(null);
    onUpdated?.(next);
  };

  const handleRefresh = async () => {
    const fresh = await fetchPickupCoordinationApi(targetType, targetId);
    applyCoordUpdate(fresh);
  };

  const handlePropose = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await proposePickupScheduleApi(targetType, targetId, {
        method,
        scheduledDate,
        scheduledTimeSlot,
        pickupLocation,
        instructions: instructions.trim() || undefined,
      });
      setShowProposalForm(false);
      applyCoordUpdate(updated, 'Pickup proposal sent for confirmation.');
    } catch (err) {
      setErrorMsg(extractPickupError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (action: 'ACCEPT' | 'REJECT') => {
    if (busy || !coord?.activeProposal) return;
    if (action === 'REJECT' && rejectReason.trim().length < 5) {
      setErrorMsg('Please provide a reason (at least 5 characters) when declining.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await respondToPickupProposalApi(targetType, targetId, {
        action,
        proposalVersion: coord.activeProposal.proposalVersion,
        ...(action === 'REJECT' ? { rejectionReason: rejectReason.trim() } : {}),
      });
      setShowRejectBox(false);
      setRejectReason('');
      applyCoordUpdate(
        updated,
        action === 'ACCEPT'
          ? 'Pickup schedule mutually confirmed.'
          : 'Proposal declined with feedback.'
      );
    } catch (err) {
      setErrorMsg(extractPickupError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStageAdvance = async (
    stage: PickupHandoverStage,
    requiresTravelConfirmation = false
  ) => {
    if (busy) return;
    if (requiresTravelConfirmation && !travelConfirmed) {
      setErrorMsg('Please select the confirmation checkbox before proceeding.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await advancePickupHandoverStageApi(targetType, targetId, {
        stage,
        ...(requiresTravelConfirmation ? { travelConfirmed: true } : {}),
      });
      const feedback =
        stage === 'PICKUP_INITIATED'
          ? 'Marked On the Way. Contributor can now request the Pickup OTP upon collection.'
          : stage === 'PICKED_UP'
            ? 'Contribution picked up. Waiting for Institution to confirm delivery.'
            : stage === 'OUT_FOR_DELIVERY'
              ? 'Marked On the Way. Institution can now request Delivery OTP upon handover.'
              : stage === 'COMPLETED' || stage === 'DELIVERED'
                ? 'Delivery confirmed and contribution completed.'
                : `Delivery status updated to ${stage.replace(/_/g, ' ')}.`;
      applyCoordUpdate(updated, feedback);
    } catch (err) {
      setErrorMsg(extractPickupError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await requestDeliveryOtpApi(targetType, targetId);
      applyCoordUpdate(
        updated,
        isInstitutionPickup
          ? 'Pickup verification OTP sent to the institution’s registered email.'
          : 'Delivery verification OTP sent to the donor’s registered email.'
      );
    } catch (err) {
      setErrorMsg(extractPickupError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmedOtp = otpInput.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setErrorMsg('Please enter the 6-digit verification OTP.');
      return;
    }
    if (!acknowledgementConfirmed) {
      setErrorMsg('Please select the mandatory acknowledgement checkbox.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await verifyDeliveryOtpApi(targetType, targetId, {
        otp: trimmedOtp,
        acknowledgementConfirmed: true,
      });
      setOtpInput('');
      setAcknowledgementConfirmed(false);
      applyCoordUpdate(
        updated,
        'Handover verified via OTP and digital donation receipt generated.'
      );
    } catch (err) {
      setErrorMsg(extractPickupError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadReceipt = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await downloadDeliveryReceiptApi(
        targetType,
        targetId,
        coord?.digitalReceipt?.receiptNumber
      );
    } catch (err) {
      setErrorMsg(extractPickupError(err));
    } finally {
      setBusy(false);
    }
  };

  const activeProposal = coord?.activeProposal ?? null;
  const confirmed = coord?.confirmedDetails ?? null;
  const isWaitingMyResponse =
    Boolean(activeProposal && activeProposal.responseStatus === 'PENDING') &&
    coord?.awaitingResponseFrom === currentRole;
  const isWaitingOtherResponse =
    Boolean(activeProposal && activeProposal.responseStatus === 'PENDING') &&
    coord?.awaitingResponseFrom !== currentRole;
  const fulfillmentMethod = resolveFulfillmentMethod(coord, defaultMethod, targetType);
  const isInstitutionPickup = fulfillmentMethod === 'INSTITUTION_PICKUP';
  const coordStatus = coord?.status ?? 'NOT_SCHEDULED';
  const isContributionCompleted =
    coordStatus === 'COMPLETED' ||
    coord?.recordStatus === 'RECEIPT_CONFIRMED' ||
    coord?.recordStatus === 'COMPLETED';
  const isAcceptedOrInDelivery =
    [
      'ACCEPTED',
      'PICKUP_ARRANGED',
      'PICKUP_SCHEDULED',
      'IN_TRANSIT',
      'DELIVERED',
      'RECEIPT_CONFIRMED',
      'COMPLETED',
    ].includes(coord?.recordStatus ?? '') ||
    Boolean(confirmed) ||
    [
      'CONFIRMED',
      'PICKUP_INITIATED',
      'PICKUP_IN_PROGRESS',
      'PICKED_UP',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'COMPLETED',
    ].includes(coordStatus);
  const isPreHandover = [
    'NOT_SCHEDULED',
    'PROPOSED',
    'ACCEPTED',
    'CONFIRMED',
  ].includes(coordStatus);
  const isHandoverLocked = [
    'PICKUP_INITIATED',
    'PICKUP_IN_PROGRESS',
    'PICKED_UP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COMPLETED',
  ].includes(coordStatus);

  return (
    <section className="rounded-3xl border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            <h3 className="font-display text-lg text-[#2B1A12]">
              Mutual Pickup Coordination
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[#8A6A5C]">
            Schedule updates require confirmation by the participating counterparty before handover.
          </p>
        </div>

        <CardRefreshButton
          compact
          onRefresh={handleRefresh}
          title="Refresh pickup coordination status"
        />
      </div>

      {errorMsg && (
        <InlineMessage variant="error" className="mt-3">
          {errorMsg}
        </InlineMessage>
      )}

      {successMsg && (
        <InlineMessage variant="success" className="mt-3">
          {successMsg}
        </InlineMessage>
      )}

      {confirmed && (
        <div className="mt-4 rounded-2xl border border-[var(--hridaya-success-border)] bg-[var(--hridaya-success-bg)] p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hridaya-success-icon)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>
              Mutually Confirmed Schedule (v{confirmed.proposalVersion})
            </span>
          </div>
          <div className="mt-2 grid gap-2 text-xs text-[#2B1A12] sm:grid-cols-2">
            <div>
              <span className="font-semibold text-[#6F5044]">Date & Slot: </span>
              {confirmed.scheduledDate} · {confirmed.scheduledTimeSlot}
            </div>
            <div>
              <span className="font-semibold text-[#6F5044]">Method: </span>
              {formatHandoverMethodLabel(confirmed.method)}
            </div>
            <div className="sm:col-span-2 flex items-start gap-1.5">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B85F38]" />
              <span>{confirmed.pickupLocation}</span>
            </div>
            {confirmed.instructions && (
              <div className="sm:col-span-2 text-[#5E453B]">
                <span className="font-semibold">Notes: </span>
                {confirmed.instructions}
              </div>
            )}
          </div>
        </div>
      )}

      {activeProposal && activeProposal.responseStatus === 'PENDING' && (
        <div className="mt-4 rounded-2xl border border-[#E9B68F] bg-[#FFF8F1] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9A4824]">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Proposal v{activeProposal.proposalVersion} by{' '}
              {getRoleLabel(activeProposal.proposedByRole)}
            </span>
            <span className="rounded-full bg-[#E9B68F]/45 px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
              {isWaitingMyResponse
                ? 'Your confirmation required'
                : `Waiting for ${getRoleLabel(coord?.awaitingResponseFrom ?? null)}`}
            </span>
          </div>

          <div className="mt-2.5 space-y-1 text-xs text-[#2B1A12]">
            <p>
              <span className="font-semibold">When:</span>{' '}
              {activeProposal.scheduledDate} ({activeProposal.scheduledTimeSlot})
            </p>
            <p>
              <span className="font-semibold">Method:</span>{' '}
              {formatHandoverMethodLabel(activeProposal.method)}
            </p>
            <p>
              <span className="font-semibold">Location:</span>{' '}
              {activeProposal.pickupLocation}
            </p>
            {activeProposal.instructions && (
              <p>
                <span className="font-semibold">Instructions:</span>{' '}
                {activeProposal.instructions}
              </p>
            )}
          </div>

          {isWaitingMyResponse && (
            <div className="mt-3 space-y-2.5 border-t border-[#EBD4C6] pt-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRespond('ACCEPT')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {targetType === 'donation' ? 'Accept Schedule' : 'Confirm Schedule'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowRejectBox((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--hridaya-error-border)] bg-[var(--hridaya-error-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--hridaya-error-text)] transition-colors hover:bg-[var(--hridaya-error-chip)]"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {targetType === 'donation' ? 'Request Changes' : 'Decline & Request Change'}
                </button>
              </div>

              {showRejectBox && (
                <div className="space-y-2 rounded-xl border border-[var(--hridaya-error-border)] bg-white/80 p-3">
                  <label className="block text-xs font-semibold text-[#3A2016]">
                    {targetType === 'donation'
                      ? 'Requested changes / reason (minimum 5 characters)'
                      : 'Reason for declining (minimum 5 characters)'}
                  </label>
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g., Gate closes at 5 PM, please suggest morning slot."
                    className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespond('REJECT')}
                    className="cursor-pointer rounded-full bg-[#8E3A2C] px-3.5 py-1.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#6E2A1F] disabled:opacity-60"
                  >
                    {targetType === 'donation'
                      ? 'Send Change Request'
                      : 'Submit Decline Reason'}
                  </button>
                </div>
              )}
            </div>
          )}

          {isWaitingOtherResponse && (
            <p className="mt-2.5 text-[11px] font-medium text-[#8A6A5C]">
              Awaiting {getRoleLabel(coord?.awaitingResponseFrom ?? null)} confirmation. You can propose a revised schedule if timing changes.
            </p>
          )}
        </div>
      )}

      {activeProposal && activeProposal.responseStatus === 'REJECTED' && (
        <div className="mt-4 rounded-2xl border border-[var(--hridaya-warning-border)] bg-[var(--hridaya-warning-bg)] p-3.5 text-xs text-[var(--hridaya-warning-text)]">
          <p className="font-bold">
            Proposal v{activeProposal.proposalVersion} Declined by{' '}
            {getRoleLabel(activeProposal.respondedByRole)}
          </p>
          {activeProposal.rejectionReason && (
            <p className="mt-1">Reason: {activeProposal.rejectionReason}</p>
          )}
        </div>
      )}

      {isAcceptedOrInDelivery && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/70 px-4 py-3.5">
          <div className="space-y-1 text-xs text-[#3A2016]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">Delivery Method:</span>
              <span className="rounded-full bg-[#3A2016] px-2.5 py-0.5 text-[11px] font-semibold text-[#FCF4EE]">
                {isInstitutionPickup ? 'Request Pickup' : 'Deliver Myself'}
              </span>
              <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#5E453B]">
                {isContributionCompleted
                  ? 'Completed'
                  : coord?.deliveryVerification?.otpStatus === 'SENT'
                    ? 'OTP Requested'
                    : coordStatus.replace(/_/g, ' ')}
              </span>
            </div>

            <p className="text-[11px] text-[#6F5044]">
              {isContributionCompleted
                ? 'Handover verified via OTP and contribution completed.'
                : isInstitutionPickup
                  ? coordStatus === 'PICKUP_INITIATED' ||
                    coordStatus === 'PICKUP_IN_PROGRESS'
                    ? currentRole === 'INSTITUTION'
                      ? coord?.deliveryVerification?.otpStatus === 'SENT'
                        ? 'Pickup OTP sent to your institution email. Share it with the donor during collection.'
                        : 'On the way for collection. Donor will request Pickup OTP upon collection.'
                      : 'Institution is on the way. Request Pickup OTP once items are collected.'
                    : currentRole === 'INSTITUTION'
                      ? 'Confirm below and click Initiate Pickup when your representative leaves to collect.'
                      : 'Waiting for Institution to initiate pickup.'
                  : coordStatus === 'OUT_FOR_DELIVERY'
                    ? currentRole === 'INSTITUTION'
                      ? 'Contributor is on the way. Request Delivery OTP when items arrive.'
                      : coord?.deliveryVerification?.otpStatus === 'SENT'
                        ? 'Delivery OTP sent to your registered email. Share it with the institution upon handover.'
                        : 'You are on the way. Institution will request Delivery OTP when you arrive.'
                    : currentRole === 'INSTITUTION'
                      ? 'Waiting for contributor to start delivery (On the Way).'
                      : 'Accepted. Confirm below and click On the Way when starting delivery.'}
            </p>
          </div>

          {isContributionCompleted && coord?.digitalReceipt?.available && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDownloadReceipt()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download Receipt
              </button>
            </div>
          )}

          {!isContributionCompleted && (
            <div className="w-full space-y-3 border-t border-[#EBD4C6]/80 pt-3">
              {/* Workflow B Step 1: Institution Initiate Pickup */}
              {isInstitutionPickup && currentRole === 'INSTITUTION' && isPreHandover && (
                <div className="space-y-2.5">
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#EBD4C6] bg-white/80 p-3 text-xs text-[#2B1A12]">
                    <input
                      type="checkbox"
                      checked={travelConfirmed}
                      onChange={(e) => {
                        setTravelConfirmed(e.target.checked);
                        if (e.target.checked) setErrorMsg(null);
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#B85F38]"
                    />
                    <span>
                      I confirm that our institution representative will personally collect this contribution from the donor.
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy || !travelConfirmed}
                      onClick={() => handleStageAdvance('PICKUP_INITIATED', true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      {busy ? 'Updating...' : 'Initiate Pickup'}
                    </button>
                    {!travelConfirmed && (
                      <span className="text-[11px] text-[#8A6A5C]">
                        Select the confirmation checkbox above to enable Initiate Pickup.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Workflow A Step 1: Donor On the Way */}
              {!isInstitutionPickup && currentRole !== 'INSTITUTION' && isPreHandover && (
                <div className="space-y-2.5">
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#EBD4C6] bg-white/80 p-3 text-xs text-[#2B1A12]">
                    <input
                      type="checkbox"
                      checked={travelConfirmed}
                      onChange={(e) => {
                        setTravelConfirmed(e.target.checked);
                        if (e.target.checked) setErrorMsg(null);
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#B85F38]"
                    />
                    <span>
                      I confirm that I will personally deliver this contribution to the institution.
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy || !travelConfirmed}
                      onClick={() => handleStageAdvance('OUT_FOR_DELIVERY', true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#B85F38] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#3A2016] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      {busy ? 'Updating...' : 'On the Way'}
                    </button>
                    {!travelConfirmed && (
                      <span className="text-[11px] text-[#8A6A5C]">
                        Select the confirmation checkbox above to enable On the Way.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Workflow A Step 2 & 3 (Institution verifies Donor OTP) OR Workflow B Step 2 & 3 (Donor verifies Institution OTP) */}
              {((!isInstitutionPickup &&
                currentRole === 'INSTITUTION' &&
                coordStatus === 'OUT_FOR_DELIVERY') ||
                (isInstitutionPickup &&
                  currentRole !== 'INSTITUTION' &&
                  (coordStatus === 'PICKUP_INITIATED' ||
                    coordStatus === 'PICKUP_IN_PROGRESS'))) && (() => {
                const verif = coord?.deliveryVerification;
                const otpSent = verif?.otpStatus === 'SENT';
                const resendWaitSec = verif?.otpResendAvailableAt
                  ? Math.max(
                      0,
                      Math.ceil(
                        (new Date(verif.otpResendAvailableAt).getTime() - nowTick) /
                          1000
                      )
                    )
                  : 0;
                const expiresSec = verif?.otpExpiresAt
                  ? Math.max(
                      0,
                      Math.ceil(
                        (new Date(verif.otpExpiresAt).getTime() - nowTick) / 1000
                      )
                    )
                  : 0;
                const isOtpValidFormat = /^\d{6}$/.test(otpInput.trim());
                const canSubmitVerify =
                  otpSent && isOtpValidFormat && acknowledgementConfirmed && !busy;

                return (
                  <form onSubmit={handleVerifyOtp} className="space-y-3 rounded-xl border border-[#EBD4C6] bg-white/85 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={busy || resendWaitSec > 0}
                        onClick={() => void handleRequestOtp()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#B85F38] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#B85F38] hover:text-[#FCF4EE] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        {otpSent
                          ? resendWaitSec > 0
                            ? `Resend OTP (${resendWaitSec}s)`
                            : isInstitutionPickup
                              ? 'Resend Pickup OTP'
                              : 'Resend Delivery OTP'
                          : isInstitutionPickup
                            ? 'Request Pickup OTP'
                            : 'Request Delivery OTP'}
                      </button>
                      {otpSent && expiresSec > 0 && (
                        <span className="text-[11px] font-medium text-[#6F5044]">
                          OTP expires in {Math.floor(expiresSec / 60)}m{' '}
                          {String(expiresSec % 60).padStart(2, '0')}s
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#5E453B]">
                        {isInstitutionPickup
                          ? 'Enter 6-digit Pickup OTP (provided by Institution)'
                          : 'Enter 6-digit Delivery OTP (provided by Donor)'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) =>
                          setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="6-digit OTP"
                        className="w-full max-w-xs rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-sm font-semibold tracking-widest text-[#2B1A12]"
                      />
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE]/80 p-3 text-xs text-[#2B1A12]">
                      <input
                        type="checkbox"
                        checked={acknowledgementConfirmed}
                        onChange={(e) => {
                          setAcknowledgementConfirmed(e.target.checked);
                          if (e.target.checked) setErrorMsg(null);
                        }}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#B85F38]"
                      />
                      <span>
                        {isInstitutionPickup
                          ? 'I acknowledge that the institution has collected this contribution and agree that the donated resources are intended solely for the welfare and benefit of the people under its care.'
                          : "We acknowledge receipt of this contribution and confirm that these resources will be used solely for the welfare and benefit of the people under our organization's care, and not for personal or selfish purposes."}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={!canSubmitVerify}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {busy
                          ? 'Verifying...'
                          : isInstitutionPickup
                            ? 'Confirm Handover'
                            : 'Confirm Delivery'}
                      </button>
                      {!canSubmitVerify && (
                        <span className="text-[11px] text-[#8A6A5C]">
                          {!otpSent
                            ? 'Request an OTP first, enter the 6-digit code, and select the acknowledgement checkbox.'
                            : !isOtpValidFormat
                              ? 'Enter the 6-digit OTP and select the acknowledgement checkbox.'
                              : 'Select the acknowledgement checkbox to confirm.'}
                        </span>
                      )}
                    </div>
                  </form>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {allowsScheduling && !isHandoverLocked && !isContributionCompleted && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowProposalForm((prev) => !prev)}
            className="text-xs font-semibold text-[#B85F38] underline underline-offset-4 hover:text-[#3A2016]"
          >
            {showProposalForm
              ? 'Hide schedule form'
              : activeProposal || confirmed
                ? 'Propose Updated / Rescheduled Pickup'
                : 'Propose Pickup Schedule'}
          </button>

          {showProposalForm && (
            <form
              onSubmit={handlePropose}
              className="mt-3 grid gap-3 rounded-2xl border border-[#EBD4C6] bg-white/75 p-4 sm:grid-cols-2"
            >
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#5E453B]">
                  Handover Method
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as HandoverMethodValue)}
                  className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#2B1A12]"
                >
                  {METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#5E453B]">
                  Pickup Date
                </label>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#2B1A12]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#5E453B]">
                  Time Window (IST)
                </label>
                <select
                  value={scheduledTimeSlot}
                  onChange={(e) => setScheduledTimeSlot(e.target.value)}
                  className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#2B1A12]"
                >
                  {DEFAULT_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#5E453B]">
                  Pickup Location
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#2B1A12]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#5E453B]">
                  Notes / Gate Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Contact gate volunteer or packaging note"
                  className="w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#2B1A12]"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
                >
                  {busy ? 'Sending...' : 'Send Proposal for Confirmation'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {coord && coord.history.length > 0 && (
        <div className="mt-3 border-t border-[#EBD4C6]/70 pt-2.5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="text-[11px] font-semibold text-[#8A6A5C] hover:text-[#3A2016]"
          >
            {showHistory
              ? 'Hide proposal history'
              : `View coordination history (${coord.history.length})`}
          </button>

          {showHistory && (
            <ul className="mt-2 space-y-1.5 text-[11px] text-[#5E453B]">
              {coord.history.map((entry) => (
                <li
                  key={entry.proposalVersion}
                  className="rounded-xl border border-[#EBD4C6]/70 bg-white/60 px-3 py-1.5"
                >
                  <span className="font-bold">v{entry.proposalVersion}</span> ·{' '}
                  {getRoleLabel(entry.proposedByRole)} proposed {entry.scheduledDate} (
                  {entry.scheduledTimeSlot}) —{' '}
                  <span className="font-semibold">{entry.responseStatus}</span>
                  {entry.rejectionReason ? ` (${entry.rejectionReason})` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
