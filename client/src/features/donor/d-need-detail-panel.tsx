import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  HandHeart,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import type {
  DonationContributionType,
  DonorCommunityPreview,
  DonorNeedPreview,
  SubmitDonationDraft,
} from './d-donor.types';
import { UrgencyBadge } from './d-status-badge';

export interface NeedDetailPanelProps {
  need: DonorNeedPreview;
  donorName: string;
  activeCommunities: DonorCommunityPreview[];
  initialCommunityId?: string;
  embedded?: boolean;
  onBack?: () => void;
  onSubmitDonation: (draft: SubmitDonationDraft) => Promise<boolean>;
}

export function NeedDetailPanel({
  need,
  donorName,
  activeCommunities,
  initialCommunityId,
  embedded = false,
  onBack,
  onSubmitDonation,
}: NeedDetailPanelProps) {
  const communitySelectId = useId();
  const hasActiveCommunities = activeCommunities.length > 0;
  const initialUseCommunity = Boolean(
    initialCommunityId &&
      activeCommunities.some((c) => c.id === initialCommunityId)
  );

  const [contributionType, setContributionType] =
    useState<DonationContributionType>(
      initialUseCommunity ? 'COMMUNITY' : 'INDIVIDUAL'
    );
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>(
    initialUseCommunity && initialCommunityId
      ? initialCommunityId
      : activeCommunities[0]?.id ?? ''
  );
  const [quantityInput, setQuantityInput] = useState<string>(
    String(Math.min(10, Math.max(1, need.remainingQuantity)))
  );
  const [note, setNote] = useState<string>('');
  const [quantityError, setQuantityError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}`
  );

  useEffect(() => {
    setQuantityInput(String(Math.min(10, Math.max(1, need.remainingQuantity))));
    setQuantityError(undefined);
    setFormError(null);
    submitKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}`;
  }, [need.id, need.remainingQuantity]);

  const selectedCommunity = activeCommunities.find(
    (c) => c.id === selectedCommunityId
  );

  const presetQuantities = Array.from(
    new Set(
      [5, 10, 25, need.remainingQuantity].filter(
        (q) => q >= 1 && q <= need.remainingQuantity
      )
    )
  ).slice(0, 4);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedQuantity = Number(quantityInput);
    if (!quantityInput.trim() || Number.isNaN(parsedQuantity)) {
      setQuantityError('Please enter a valid quantity.');
      return;
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setQuantityError('Quantity must be a whole number of at least 1.');
      return;
    }
    if (parsedQuantity > need.remainingQuantity) {
      setQuantityError(
        `Cannot exceed remaining need of ${need.remainingQuantity} ${need.unit}.`
      );
      return;
    }

    if (contributionType === 'COMMUNITY' && !selectedCommunityId) {
      setFormError(
        'An ACTIVE community membership is required for community donations.'
      );
      return;
    }

    setQuantityError(undefined);
    setIsSubmitting(true);
    try {
      const ok = await onSubmitDonation({
        donationKind: 'NEED_FULFILMENT',
        needId: need.id,
        quantity: parsedQuantity,
        contributionType,
        communityId:
          contributionType === 'COMMUNITY' ? selectedCommunityId : undefined,
        note: note.trim() || undefined,
        idempotencyKey: submitKeyRef.current,
      });
      if (ok) {
        submitKeyRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}`;
      } else {
        setFormError(
          'Donation could not be confirmed by the server. Please check details and retry.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {!embedded && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Explore
        </button>
      )}

      <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-[0_6px_22px_rgba(80,40,20,0.08)] sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#F2D9C9] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
            {need.category}
          </span>
          <UrgencyBadge urgency={need.urgency} />
          {need.occasionTag && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#B85F38]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {need.occasionTag}
            </span>
          )}
        </div>

        <h3 className="mt-3.5 font-display text-2xl leading-snug text-[#2B1A12]">
          {need.title}
        </h3>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-[#8A6A5C]">
          <span className="inline-flex items-center gap-1.5 text-[#3A2016]">
            <Building2 className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
            {need.institutionName} (
            {need.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home'})
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
            {need.area}, {need.city}
            {typeof need.distanceKm === 'number' ? ` · ${need.distanceKm} km` : ''}
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#2B1A12]/80 sm:text-sm">
          {need.description}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5">
          <div>
            <p className="text-[11px] font-semibold text-[#8A6A5C]">Required</p>
            <p className="mt-0.5 font-display text-xl text-[#3A2016]">
              {need.requiredQuantity}{' '}
              <span className="font-sans text-xs font-medium text-[#8A6A5C]">
                {need.unit}
              </span>
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-[#8A6A5C]">
              Remaining Open
            </p>
            <p className="mt-0.5 font-display text-xl text-[#B85F38]">
              {need.remainingQuantity}{' '}
              <span className="font-sans text-xs font-medium text-[#8A6A5C]">
                {need.unit}
              </span>
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
              Contribute as
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-1">
              <button
                type="button"
                onClick={() => {
                  setContributionType('INDIVIDUAL');
                  setFormError(null);
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                  contributionType === 'INDIVIDUAL'
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
                Individual
              </button>
              <button
                type="button"
                disabled={!hasActiveCommunities}
                onClick={() => {
                  setContributionType('COMMUNITY');
                  setFormError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  contributionType === 'COMMUNITY'
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'cursor-pointer text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Community
              </button>
            </div>
          </div>

          {contributionType === 'COMMUNITY' && hasActiveCommunities && (
            <div>
              <label
                htmlFor={communitySelectId}
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Active community
              </label>
              <select
                id={communitySelectId}
                value={selectedCommunityId}
                onChange={(e) => setSelectedCommunityId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {activeCommunities.map((community) => (
                  <option key={community.id} value={community.id}>
                    {community.name} ({community.currentUserRole ?? 'MEMBER'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {presetQuantities.length > 0 && (
            <div>
              <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
                Quick quantity
              </span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {presetQuantities.map((preset) => {
                  const isSelected = Number(quantityInput) === preset;
                  const isMax = preset === need.remainingQuantity;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setQuantityInput(String(preset));
                        if (quantityError) setQuantityError(undefined);
                      }}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                          : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:border-[#B85F38]'
                      }`}
                    >
                      {isMax && preset > 10 ? `Fulfil All (${preset})` : `+${preset} ${need.unit}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Input
            label={`Quantity (${need.unit}, max ${need.remainingQuantity})`}
            type="number"
            min={1}
            max={need.remainingQuantity}
            step={1}
            value={quantityInput}
            error={quantityError}
            onChange={(e) => {
              setQuantityInput(e.target.value);
              if (quantityError) setQuantityError(undefined);
            }}
          />

          <Input
            label="Coordination note (optional)"
            type="text"
            placeholder="Preferred drop-off or packaging note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-2.5 text-xs text-[#3A2016]">
            <span>
              <strong>Donor:</strong> {donorName}
            </span>
            {contributionType === 'COMMUNITY' && selectedCommunity && (
              <span className="ml-2 text-[#B85F38]">
                · via {selectedCommunity.name}
              </span>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={need.remainingQuantity <= 0 || isSubmitting}
            className="w-full"
          >
            {need.remainingQuantity <= 0
              ? 'Need Already Fulfilled'
              : isSubmitting
                ? 'Submitting Donation...'
                : 'Submit & Coordinate Delivery →'}
          </Button>
        </form>
      </div>
    </div>
  );
}
