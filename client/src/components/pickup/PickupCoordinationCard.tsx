import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  advancePickupHandoverStageApi,
  fetchPickupCoordinationApi,
  proposePickupScheduleApi,
  respondToPickupProposalApi,
} from '../../services/pickup.service';
import type {
  CanonicalFulfillmentMethod,
  PickupHandoverStage,
  PickupParticipantRole,
  PickupTargetType,
  SafePickupCoordinationDto,
} from '../../types/pickup';
import { CardRefreshButton } from '../common/CardRefreshButton';

const METHOD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'DELIVER_BY_DONOR', label: 'Donor Drops Off at Institution' },
  { value: 'INSTITUTION_PICKUP', label: 'Institution / Volunteer Pickup' },
  { value: 'VOLUNTEER_PICKUP', label: 'Verified Volunteer Pickup' },
  { value: 'RESTAURANT_DELIVER', label: 'Restaurant Partner Delivery' },
  { value: 'SELF_DELIVERY', label: 'Self / Direct Handover' },
  { value: 'COMMUNITY_VAN', label: 'Community Collection Van' },
];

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

  const [method, setMethod] = useState(
    defaultMethod ||
      initialCoordination?.activeProposal?.method ||
      (targetType === 'food-offer' ? 'INSTITUTION_PICKUP' : 'DELIVER_BY_DONOR')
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

  const handleStageAdvance = async (stage: PickupHandoverStage) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await advancePickupHandoverStageApi(targetType, targetId, {
        stage,
      });
      const feedback =
        stage === 'PICKUP_INITIATED'
          ? 'Pickup initiated. Waiting for contributor pickup confirmation.'
          : stage === 'PICKED_UP'
            ? 'Contribution picked up. Waiting for Institution to confirm delivery.'
            : stage === 'OUT_FOR_DELIVERY'
              ? 'Marked on the way. Waiting for Institution to confirm receipt.'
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
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
        >
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {confirmed && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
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
              {confirmed.method.replace(/_/g, ' ')}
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
              {activeProposal.method.replace(/_/g, ' ')}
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
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {targetType === 'donation' ? 'Request Changes' : 'Decline & Request Change'}
                </button>
              </div>

              {showRejectBox && (
                <div className="space-y-2 rounded-xl border border-rose-200 bg-white/80 p-3">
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
                    className="rounded-full bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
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
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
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
                  : coordStatus.replace(/_/g, ' ')}
              </span>
            </div>

            <p className="text-[11px] text-[#6F5044]">
              {isContributionCompleted
                ? 'Delivery confirmed and contribution completed.'
                : isInstitutionPickup
                  ? coordStatus === 'PICKED_UP'
                    ? currentRole === 'INSTITUTION'
                      ? 'Contribution has been picked up. Confirm once it reaches your institution.'
                      : 'Contribution picked up. Waiting for Institution to confirm delivery.'
                    : coordStatus === 'PICKUP_INITIATED' ||
                        coordStatus === 'PICKUP_IN_PROGRESS'
                      ? currentRole === 'INSTITUTION'
                        ? 'Pickup initiated. Waiting for contributor to confirm physical pickup.'
                        : 'Institution is coming to collect your contribution.'
                      : currentRole === 'INSTITUTION'
                        ? 'Ready to initiate pickup from the contributor.'
                        : 'Waiting for Institution to initiate pickup.'
                  : coordStatus === 'OUT_FOR_DELIVERY'
                    ? currentRole === 'INSTITUTION'
                      ? 'Contribution is on the way.'
                      : 'You are on the way. Waiting for Institution to confirm receipt.'
                    : currentRole === 'INSTITUTION'
                      ? 'Waiting for contributor to start delivery.'
                      : 'Accepted. Click On the Way when you start travelling to the institution.'}
            </p>
          </div>

          {!isContributionCompleted && (
            <div className="flex flex-wrap gap-2">
              {isInstitutionPickup ? (
                <>
                  {currentRole === 'INSTITUTION' && isPreHandover && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStageAdvance('PICKUP_INITIATED')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-60"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      {busy ? 'Updating...' : 'Initiate Pickup'}
                    </button>
                  )}

                  {currentRole !== 'INSTITUTION' &&
                    (coordStatus === 'PICKUP_INITIATED' ||
                      coordStatus === 'PICKUP_IN_PROGRESS') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStageAdvance('PICKED_UP')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#B85F38] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#3A2016] disabled:opacity-60"
                      >
                        <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {busy ? 'Updating...' : 'Picked Up'}
                      </button>
                    )}

                  {currentRole === 'INSTITUTION' && coordStatus === 'PICKED_UP' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStageAdvance('COMPLETED')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {busy ? 'Confirming...' : 'Mark Delivered'}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {currentRole !== 'INSTITUTION' && isPreHandover && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStageAdvance('OUT_FOR_DELIVERY')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#B85F38] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#3A2016] disabled:opacity-60"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      {busy ? 'Updating...' : 'On the Way'}
                    </button>
                  )}

                  {currentRole === 'INSTITUTION' &&
                    coordStatus === 'OUT_FOR_DELIVERY' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStageAdvance('COMPLETED')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {busy ? 'Confirming...' : 'Confirm Delivery'}
                      </button>
                    )}
                </>
              )}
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
                  onChange={(e) => setMethod(e.target.value)}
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
