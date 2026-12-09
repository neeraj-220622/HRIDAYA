import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  HandHeart,
  MapPin,
  Users,
  X,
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

export interface NewDonationModalProps {
  isOpen: boolean;
  needs: DonorNeedPreview[];
  donorName: string;
  activeCommunities: DonorCommunityPreview[];
  onClose: () => void;
  onSubmitDonation: (draft: SubmitDonationDraft) => Promise<boolean>;
}

export function NewDonationModal({
  isOpen,
  needs,
  donorName,
  activeCommunities,
  onClose,
  onSubmitDonation,
}: NewDonationModalProps) {
  const needSelectId = useId();
  const communitySelectId = useId();

  const openNeeds = needs.filter((n) => n.remainingQuantity > 0);
  const [selectedNeedId, setSelectedNeedId] = useState<string>(
    openNeeds[0]?.id ?? ''
  );
  const [contributionType, setContributionType] =
    useState<DonationContributionType>('INDIVIDUAL');
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>(
    activeCommunities[0]?.id ?? ''
  );
  const [quantityInput, setQuantityInput] = useState<string>('5');
  const [note, setNote] = useState<string>('');
  const [quantityError, setQuantityError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedNeed =
    openNeeds.find((n) => n.id === selectedNeedId) ?? openNeeds[0] ?? null;
  const hasActiveCommunities = activeCommunities.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    const firstOpen = openNeeds[0];
    if (firstOpen && !openNeeds.some((n) => n.id === selectedNeedId)) {
      setSelectedNeedId(firstOpen.id);
    }
    setQuantityError(undefined);
    setFormError(null);
  }, [isOpen, openNeeds, selectedNeedId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const presetQuantities = selectedNeed
    ? Array.from(
        new Set(
          [5, 10, 20, selectedNeed.remainingQuantity].filter(
            (q) => q >= 1 && q <= selectedNeed.remainingQuantity
          )
        )
      ).slice(0, 4)
    : [];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!selectedNeed) {
      setFormError('No open institutional needs are currently available.');
      return;
    }

    const parsedQuantity = Number(quantityInput);
    if (!quantityInput.trim() || Number.isNaN(parsedQuantity)) {
      setQuantityError('Please enter a valid quantity.');
      return;
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setQuantityError('Quantity must be a whole number of at least 1.');
      return;
    }
    if (parsedQuantity > selectedNeed.remainingQuantity) {
      setQuantityError(
        `Cannot exceed remaining need of ${selectedNeed.remainingQuantity} ${selectedNeed.unit}.`
      );
      return;
    }
    if (contributionType === 'COMMUNITY' && !selectedCommunityId) {
      setFormError(
        'An ACTIVE community membership is required to donate as a community.'
      );
      return;
    }

    setQuantityError(undefined);
    setIsSubmitting(true);
    try {
      const ok = await onSubmitDonation({
        needId: selectedNeed.id,
        quantity: parsedQuantity,
        contributionType,
        communityId:
          contributionType === 'COMMUNITY' ? selectedCommunityId : undefined,
        note: note.trim() || undefined,
      });
      if (ok) {
        setNote('');
        onClose();
      } else {
        setFormError(
          'Donation could not be confirmed by the server. Please verify and retry.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-donation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A12]/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="auth-card-transition max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_20px_50px_rgba(43,26,18,0.28)] sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              Quick Pledge
            </p>
            <h2
              id="new-donation-modal-title"
              className="mt-1 font-display text-2xl text-[#2B1A12]"
            >
              Make a New Donation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new donation modal"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {openNeeds.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5 text-sm text-[#8A6A5C]">
            All listed needs have been fulfilled. Check back soon for new
            institutional requests.
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor={needSelectId}
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Select verified need
              </label>
              <select
                id={needSelectId}
                value={selectedNeed?.id ?? ''}
                onChange={(e) => {
                  const nextNeed = openNeeds.find((n) => n.id === e.target.value);
                  setSelectedNeedId(e.target.value);
                  if (nextNeed) {
                    setQuantityInput(
                      String(Math.min(5, nextNeed.remainingQuantity))
                    );
                  }
                  setQuantityError(undefined);
                }}
                className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3.5 text-sm font-medium text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {openNeeds.map((need) => (
                  <option key={need.id} value={need.id}>
                    {need.title} — {need.institutionName} ({need.remainingQuantity}{' '}
                    {need.unit} left)
                  </option>
                ))}
              </select>
            </div>

            {selectedNeed && (
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#3A2016]">
                    <Building2
                      className="h-3.5 w-3.5 text-[#B85F38]"
                      aria-hidden="true"
                    />
                    {selectedNeed.institutionName}
                  </span>
                  <UrgencyBadge urgency={selectedNeed.urgency} />
                </div>
                <p className="mt-1 inline-flex items-center gap-1 text-[#8A6A5C]">
                  <MapPin
                    className="h-3 w-3 text-[#B85F38]"
                    aria-hidden="true"
                  />
                  {selectedNeed.area}, {selectedNeed.city} · Remaining:{' '}
                  <strong className="text-[#B85F38]">
                    {selectedNeed.remainingQuantity} {selectedNeed.unit}
                  </strong>
                </p>
              </div>
            )}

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
                  Select active community
                </label>
                <select
                  id={communitySelectId}
                  value={selectedCommunityId}
                  onChange={(e) => setSelectedCommunityId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12]"
                >
                  {activeCommunities.map((comm) => (
                    <option key={comm.id} value={comm.id}>
                      {comm.name} ({comm.currentUserRole ?? 'MEMBER'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {presetQuantities.length > 0 && selectedNeed && (
              <div className="flex flex-wrap gap-2">
                {presetQuantities.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setQuantityInput(String(preset));
                      setQuantityError(undefined);
                    }}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      Number(quantityInput) === preset
                        ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                        : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:border-[#B85F38]'
                    }`}
                  >
                    +{preset} {selectedNeed.unit}
                  </button>
                ))}
              </div>
            )}

            <Input
              label={`Quantity (${selectedNeed?.unit ?? 'items'})`}
              type="number"
              min={1}
              max={selectedNeed?.remainingQuantity ?? 1}
              step={1}
              value={quantityInput}
              error={quantityError}
              onChange={(e) => {
                setQuantityInput(e.target.value);
                if (quantityError) setQuantityError(undefined);
              }}
            />

            <Input
              label="Delivery note (optional)"
              type="text"
              placeholder="Packaging or preferred drop-off window"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <p className="text-[11px] text-[#8A6A5C]">
              Recorded donor: <strong className="text-[#3A2016]">{donorName}</strong>
            </p>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                onClick={onClose}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting}
                className="flex-1"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Donation →'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
