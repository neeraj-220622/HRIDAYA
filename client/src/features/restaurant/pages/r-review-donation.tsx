import { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Package,
  Truck,
  Utensils,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantStepIndicator } from '../components/r-step-indicator';
import { useRestaurant } from '../data/r-restaurant-context';
import type { RestaurantDonation } from '../types/r-types';

function formatReadableDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RestaurantReviewDonationPage() {
  const { requestId } = useParams<{ requestId: string }>();
  const navigate = useNavigate();
  const {
    basePath,
    isPreviewMode,
    getRequestById,
    draft,
    submitDonation,
    isSubmittingDonation,
  } = useRestaurant();

  const [confirmedSafe, setConfirmedSafe] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submittedDonation, setSubmittedDonation] =
    useState<RestaurantDonation | null>(null);

  const request = requestId ? getRequestById(requestId) : undefined;
  const activeDraft = draft && request && draft.requestId === request.id ? draft : null;

  if (submittedDonation) {
    return (
      <RestaurantShell
        activeSection="donations"
        title="Donation Submitted"
        backTo={`${basePath}/donations`}
      >
        <div className="mx-auto max-w-xl rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px]">
          <RestaurantStepIndicator currentStep={3} />

          <div className="mt-6 flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-2xl text-[#2B1A12]">
              Surplus Food Offer Published
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#8A6A5C]">
              Your donation offer of{' '}
              <strong className="text-[#2B1A12]">
                {submittedDonation.quantity} {submittedDonation.unit.toLowerCase()}
              </strong>{' '}
              ({submittedDonation.foodName}) for{' '}
              <strong className="text-[#2B1A12]">
                {submittedDonation.institutionName}
              </strong>{' '}
              has been saved and published to verified institutions.
            </p>
            <p className="mt-2 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-3 py-1 text-[11px] font-semibold text-[#1E4620]">
              Persisted in MongoDB · Eligible for Institution Matching
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate(basePath)}
              className="flex-1"
            >
              Back to Home
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() =>
                navigate(`${basePath}/donations/${submittedDonation.id}`)
              }
              className="flex-1"
            >
              Track Donation
            </Button>
          </div>
        </div>
      </RestaurantShell>
    );
  }

  if (!request || !activeDraft) {
    return (
      <RestaurantShell
        activeSection="explore"
        title="Review Donation"
        backTo={
          requestId ? `${basePath}/donate/${requestId}` : `${basePath}/explore`
        }
      >
        <div className="rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center">
          <p className="font-display text-xl text-[#2B1A12]">
            No donation details to review
          </p>
          <p className="mt-2 text-sm text-[#8A6A5C]">
            Please complete Step 1 (Food Details) before reviewing your donation.
          </p>
          <Link
            to={
              requestId ? `${basePath}/donate/${requestId}` : `${basePath}/explore`
            }
            className="mt-5 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE]"
          >
            Enter Food Details
          </Link>
        </div>
      </RestaurantShell>
    );
  }

  const handleConfirmSubmit = async () => {
    if (!confirmedSafe) {
      setValidationError(
        'Please confirm that the food is safe, freshly prepared, and suitable for consumption.'
      );
      return;
    }
    if (isSubmittingDonation) {
      return;
    }

    setValidationError(null);
    try {
      const created = await submitDonation(activeDraft);
      setSubmittedDonation(created);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to submit demo donation.'
      );
    }
  };

  return (
    <RestaurantShell
      activeSection="explore"
      title="Review Donation"
      backTo={`${basePath}/donate/${request.id}`}
    >
      <div className="mx-auto max-w-xl space-y-5">
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6">
          <RestaurantStepIndicator currentStep={2} />

          <h2 className="mt-5 font-display text-lg text-[#2B1A12]">
            Donation Summary
          </h2>

          <dl className="mt-3 divide-y divide-[#EBD4C6] rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 text-sm">
            <div className="flex items-start gap-3 py-3">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-medium text-[#8A6A5C]">Institution</dt>
                <dd className="font-bold text-[#2B1A12]">{request.institutionName}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-medium text-[#8A6A5C]">Food</dt>
                <dd className="font-bold text-[#2B1A12]">{activeDraft.foodName}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-medium text-[#8A6A5C]">Quantity</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {activeDraft.quantity} {activeDraft.unit.toLowerCase()}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-medium text-[#8A6A5C]">Prepared At</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {formatReadableDateTime(activeDraft.preparedAt)}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                aria-hidden="true"
              />
              <div>
                <dt className="text-[11px] font-medium text-[#8A6A5C]">Safe Until</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {formatReadableDateTime(activeDraft.safeUntil)}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-medium text-[#8A6A5C]">Delivery</dt>
                <dd className="font-bold text-[#2B1A12]">
                  {activeDraft.deliveryMethod === 'WE_DELIVER'
                    ? 'We Deliver'
                    : 'Institution Pickup'}
                </dd>
              </div>
            </div>
          </dl>

          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-xs leading-relaxed text-[#2B1A12]">
            <input
              type="checkbox"
              checked={confirmedSafe}
              disabled={isSubmittingDonation}
              onChange={(e) => {
                setConfirmedSafe(e.target.checked);
                if (validationError) setValidationError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#3A2016]"
            />
            <span>
              I confirm that the food is safe, freshly prepared and suitable for
              consumption.
            </span>
          </label>

          <p className="mt-3 text-[11px] text-[#8A6A5C]">
            {isPreviewMode
              ? 'Demo Preview Mode: operational submission is disabled until verified.'
              : 'Live Submission: eligibility checks run automatically before verified institutions can accept.'}
          </p>

          {validationError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="mt-5">
            <Button
              type="button"
              variant="primary"
              disabled={isSubmittingDonation || isPreviewMode}
              onClick={() => void handleConfirmSubmit()}
              className="w-full"
            >
              {isPreviewMode
                ? 'Submit Donation (Disabled in Demo Preview)'
                : isSubmittingDonation
                  ? 'Submitting...'
                  : 'Submit Donation'}
            </Button>
          </div>
        </div>
      </div>
    </RestaurantShell>
  );
}
