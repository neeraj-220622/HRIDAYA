import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Clock,
  HandHeart,
  Layers,
  MapPin,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { Input } from '../../components/common/Input';
import { formatDonorDistance } from './d-donor.service';
import type {
  DeliveryMethod,
  DonationContributionType,
  DonorCommunityPreview,
  DonorNeedPreview,
  DonorNeedRequestItemPreview,
  SubmitDonationDraft,
} from './d-donor.types';
import { UrgencyBadge } from './d-status-badge';

export interface NeedDetailPanelProps {
  need: DonorNeedPreview;
  donorName: string;
  activeCommunities: DonorCommunityPreview[];
  initialCommunityId?: string;
  embedded?: boolean;
  overlay?: boolean;
  onBack?: () => void;
  onRefreshNeed?: (needId: string) => Promise<void>;
  onSubmitDonation: (draft: SubmitDonationDraft) => Promise<boolean>;
}

export function NeedDetailPanel({
  need,
  donorName,
  activeCommunities,
  initialCommunityId,
  embedded = false,
  overlay = false,
  onBack,
  onRefreshNeed,
  onSubmitDonation,
}: NeedDetailPanelProps) {
  const communitySelectId = useId();
  const hasActiveCommunities = activeCommunities.length > 0;
  const initialUseCommunity = Boolean(
    initialCommunityId &&
      activeCommunities.some((c) => c.id === initialCommunityId)
  );

  const needItems: DonorNeedRequestItemPreview[] = Array.isArray(need.items)
    ? need.items
    : [];
  const defaultOpenItem =
    needItems.find((item) => item.availableQuantity > 0) ?? needItems[0] ?? null;
  const [selectedItemId, setSelectedItemId] = useState<string>(
    defaultOpenItem?.id ?? ''
  );

  const selectedItem =
    needItems.find((item) => item.id === selectedItemId) ?? defaultOpenItem;
  const activeMaxQuantity = selectedItem
    ? selectedItem.availableQuantity
    : need.remainingQuantity;
  const activeUnit = selectedItem ? selectedItem.unit : need.unit;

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
    String(Math.min(10, Math.max(1, activeMaxQuantity)))
  );
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod | null>(null);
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
    const firstOpen =
      (Array.isArray(need.items) ? need.items : []).find(
        (it) => it.availableQuantity > 0
      ) ?? need.items?.[0];
    setSelectedItemId(firstOpen?.id ?? '');
    const maxQ = firstOpen ? firstOpen.availableQuantity : need.remainingQuantity;
    setQuantityInput(String(Math.min(10, Math.max(1, maxQ))));
    setQuantityError(undefined);
    setFormError(null);
    submitKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}`;
  }, [need.id, need.remainingQuantity, need.items]);

  const selectedCommunity = activeCommunities.find(
    (c) => c.id === selectedCommunityId
  );

  const presetQuantities = Array.from(
    new Set(
      [5, 10, 25, activeMaxQuantity].filter(
        (q) => q >= 1 && q <= activeMaxQuantity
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
    if (parsedQuantity > activeMaxQuantity) {
      setQuantityError(
        `Cannot exceed remaining need of ${activeMaxQuantity} ${activeUnit}.`
      );
      return;
    }

    if (contributionType === 'COMMUNITY' && !selectedCommunityId) {
      setFormError(
        'An ACTIVE community membership is required for community donations.'
      );
      return;
    }

    if (!deliveryMethod) {
      setFormError(
        'Please select a delivery method (I Will Deliver Myself or Institution Will Pick Up).'
      );
      return;
    }

    setQuantityError(undefined);
    setIsSubmitting(true);
    try {
      const ok = await onSubmitDonation({
        donationKind: 'NEED_FULFILMENT',
        needId: need.id,
        ...(selectedItem ? { needItemId: selectedItem.id, unit: selectedItem.unit } : {}),
        quantity: parsedQuantity,
        preferredDeliveryMethod: deliveryMethod,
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
    <div className="space-y-6">
      {!embedded && !overlay && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Explore
        </button>
      )}

      <div
        className={
          overlay
            ? 'space-y-6'
            : 'space-y-6 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_6px_22px_rgba(80,40,20,0.08)] sm:p-7'
        }
      >
        {!overlay && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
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
              {onRefreshNeed && (
                <CardRefreshButton
                  compact
                  onRefresh={() => onRefreshNeed(need.id)}
                  title="Refresh latest request quantities and items"
                />
              )}
            </div>

            <h3 className="mt-3.5 font-display text-2xl leading-snug text-[#2B1A12]">
              {need.title}
            </h3>
          </>
        )}

        <div className="space-y-3.5 rounded-2xl border border-[#EBD4C6] bg-[#FAF0E8]/70 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-2.5 text-xs font-medium text-[#6F5044] sm:grid-cols-2">
            <div className="flex items-start gap-2 text-[#3A2016]">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
                  Institution
                </p>
                <p className="font-semibold text-[#2B1A12]">
                  {need.institutionName} (
                  {need.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home'})
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
                  Location
                </p>
                <p className="font-medium text-[#2B1A12]">
                  {need.area}, {need.city} ·{' '}
                  {formatDonorDistance(need.distanceKm, need.distanceLabel, need.distanceAccuracy)}
                </p>
              </div>
            </div>
            {need.requiredByDate && (
              <div className="flex items-start gap-2 sm:col-span-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
                    Needed By
                  </p>
                  <p className="font-medium text-[#2B1A12]">
                    {new Date(need.requiredByDate).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    IST
                  </p>
                </div>
              </div>
            )}
          </div>

          {need.description && (
            <p className="border-t border-[#EBD4C6]/80 pt-3 text-sm leading-relaxed text-[#2B1A12]/85">
              {need.description}
            </p>
          )}
        </div>

        {needItems.length > 0 && (
          <div className="space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8A6A5C]">
              <Layers className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Select an item to contribute ({needItems.length})
            </p>
            <div className="space-y-2.5">
              {needItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const progressPct =
                  item.quantityRequired > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (item.fulfilledQuantity / item.quantityRequired) * 100
                        )
                      )
                    : 0;
                const itemClosed =
                  item.availableQuantity <= 0 ||
                  ['FULFILLED', 'CLOSED', 'EXPIRED'].includes(item.status);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={itemClosed}
                    onClick={() => {
                      setSelectedItemId(item.id);
                      setQuantityInput(
                        String(Math.min(10, Math.max(1, item.availableQuantity)))
                      );
                      setQuantityError(undefined);
                    }}
                    className={`w-full space-y-2.5 rounded-2xl border p-4 text-left transition-all ${
                      itemClosed
                        ? 'cursor-not-allowed border-[#EBD4C6] bg-[#F6E8DF]/50 opacity-65'
                        : isSelected
                          ? 'cursor-pointer border-[#B85F38] bg-[#FFF8F1] ring-2 ring-[#B85F38]/20'
                          : 'cursor-pointer border-[#EBD4C6] bg-[#FCF4EE] hover:border-[#B85F38]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-[#2B1A12]">
                          {item.itemName}{' '}
                          <span className="text-xs font-medium text-[#8A6A5C]">
                            · {item.category}
                          </span>
                        </p>
                        {item.description && (
                          <p className="text-xs leading-relaxed text-[#6F5044]">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-[#F6E8DF] px-2.5 py-1 text-xs font-bold text-[#B85F38]">
                        {item.availableQuantity} {item.unit} left
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2D9C9]">
                      <div
                        className="h-full rounded-full bg-[#B85F38]"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A6A5C]">
                      <span>
                        Fulfilled: {item.fulfilledQuantity} · Reserved:{' '}
                        {item.reservedQuantity}
                      </span>
                      <span>
                        Target: {item.quantityRequired} {item.unit} ({item.status})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 sm:p-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
              {selectedItem ? `Target · ${selectedItem.itemName}` : 'Required'}
            </p>
            <p className="mt-1 font-display text-2xl text-[#3A2016]">
              {selectedItem ? selectedItem.quantityRequired : need.requiredQuantity}{' '}
              <span className="font-sans text-xs font-medium text-[#8A6A5C]">
                {activeUnit}
              </span>
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
              Remaining Open
            </p>
            <p className="mt-1 font-display text-2xl text-[#B85F38]">
              {activeMaxQuantity}{' '}
              <span className="font-sans text-xs font-medium text-[#8A6A5C]">
                {activeUnit}
              </span>
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="space-y-4 rounded-2xl border border-[#EBD4C6] bg-[#FAF0E8]/60 p-4 sm:p-5"
        >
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
                  const isMax = preset === activeMaxQuantity;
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
                      {isMax && preset > 10 ? `Fulfil All (${preset})` : `+${preset} ${activeUnit}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Input
            label={`Quantity (${activeUnit}, max ${activeMaxQuantity})`}
            type="number"
            min={1}
            max={activeMaxQuantity}
            step={1}
            value={quantityInput}
            error={quantityError}
            onChange={(e) => {
              setQuantityInput(e.target.value);
              if (quantityError) setQuantityError(undefined);
            }}
          />

          <div>
            <span className="block text-xs font-semibold tracking-wide text-[#8A6A5C]">
              Delivery method *
            </span>
            <div className="mt-1.5 grid grid-cols-1 gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setDeliveryMethod('DELIVER_BY_DONOR');
                  setFormError(null);
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                  deliveryMethod === 'DELIVER_BY_DONOR'
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                I Will Deliver Myself
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeliveryMethod('PICKUP_BY_INSTITUTION');
                  setFormError(null);
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                  deliveryMethod === 'PICKUP_BY_INSTITUTION'
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Institution Will Pick Up
              </button>
            </div>
            {!deliveryMethod && (
              <p className="mt-1 text-[11px] text-[#8A6A5C]">
                Select one option before submitting your contribution.
              </p>
            )}
          </div>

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
            disabled={activeMaxQuantity <= 0 || need.status === 'EXPIRED' || isSubmitting}
            className="w-full"
          >
            {need.status === 'EXPIRED'
              ? 'Request Expired'
              : activeMaxQuantity <= 0
                ? 'Already Fulfilled'
                : isSubmitting
                  ? 'Submitting Donation...'
                  : 'Submit & Coordinate Delivery →'}
          </Button>
        </form>
      </div>
    </div>
  );
}
