import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  HeartHandshake,
  Lock,
  Package,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { useAuth } from '../../context/AuthContext';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { NeedForm } from './i-NeedForm';
import {
  NeedCategoryPill,
  NeedProgressBar,
  NeedStatusBadge,
  NeedUrgencyBadge,
} from './i-NeedStatusBadge';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import {
  closeInstitutionNeed,
  fetchInstitutionNeedById,
  updateInstitutionNeed,
} from './i-need.service';
import {
  formatNeedDate,
  getNeedFulfilmentPercent,
  type CreateNeedPayload,
  type InstitutionNeedDetailData,
  type UpdateNeedPayload,
} from './i-need.types';

function NeedDetailContent({
  onDashboardMutated,
}: {
  onDashboardMutated: () => Promise<void>;
}) {
  const { requestId } = useParams<{ requestId: string }>();
  const location = useLocation();
  const { logout } = useAuth();

  const locationState = location.state as { justCreated?: boolean } | null;
  const [bannerMessage, setBannerMessage] = useState<string | null>(
    locationState?.justCreated
      ? 'Institutional requirement published and visible under Active Requests.'
      : null
  );

  const [detail, setDetail] = useState<InstitutionNeedDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});

  const [isClosingConfirmOpen, setIsClosingConfirmOpen] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!requestId) {
      setLoadError('Missing requirement identifier.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchInstitutionNeedById(requestId);
      setDetail(data);
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load institutional requirement details.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setLoadError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [logout, requestId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleSaveEdit = async (payload: CreateNeedPayload | UpdateNeedPayload) => {
    if (!requestId) return;

    setIsSavingEdit(true);
    setEditError(null);
    setEditFieldErrors({});

    try {
      const updatedNeed = await updateInstitutionNeed(
        requestId,
        payload as UpdateNeedPayload
      );
      setDetail((prev) => (prev ? { ...prev, need: updatedNeed } : null));
      setIsEditing(false);
      setBannerMessage('Requirement details updated successfully.');
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to update requirement right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setEditError(parsed.message);
      setEditFieldErrors(parsed.fieldErrors ?? {});
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmClose = async () => {
    if (!requestId || isClosing) return;

    setIsClosing(true);
    setCloseError(null);

    try {
      const trimmedReason = closeReason.trim();
      const updatedNeed = await closeInstitutionNeed(
        requestId,
        trimmedReason ? { reason: trimmedReason } : {}
      );
      setDetail((prev) => (prev ? { ...prev, need: updatedNeed } : null));
      setIsClosingConfirmOpen(false);
      setIsEditing(false);
      setBannerMessage('Requirement has been closed cleanly.');
      void onDashboardMutated();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to close requirement right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setCloseError(parsed.message);
    } finally {
      setIsClosing(false);
    }
  };

  if (isLoading) {
    return (
      <Card className="mx-auto max-w-4xl py-12 text-center text-sm text-[#8A6A5C]">
        Loading requirement details...
      </Card>
    );
  }

  if (loadError || !detail) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          to={INSTITUTION_ROUTES.REQUESTS}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to My Requests
        </Link>
        <Card className="space-y-4 p-6">
          <div role="alert" className="flex items-start gap-3 text-sm text-[#8E2A1E]">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{loadError ?? 'Requirement record could not be loaded.'}</span>
          </div>
          <Button
            type="button"
            icon={RefreshCw}
            iconPosition="left"
            onClick={() => void loadDetail()}
          >
            Try Again
          </Button>
        </Card>
      </div>
    );
  }

  const { need, contributions, contributionSummaryAvailable } = detail;
  const isEditable = need.status === 'ACTIVE' || need.status === 'PARTIALLY_FULFILLED';
  const fulfilmentPercent = getNeedFulfilmentPercent(need);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={INSTITUTION_ROUTES.REQUESTS}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to My Requests
        </Link>
        <CardRefreshButton
          onRefresh={loadDetail}
          title="Refresh latest request item progress and contributions"
        />
      </div>

      {bannerMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#3A7D56]/30 bg-[#E7F3EC] px-4 py-3 text-xs font-medium text-[#225839]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {bannerMessage}
          </span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="cursor-pointer font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Requirement Overview Card */}
      <Card className="p-5 sm:p-8">
        <div className="flex flex-col gap-4 border-b border-[#EBD4C6] pb-5 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <NeedCategoryPill category={need.category} />
              <NeedUrgencyBadge urgency={need.urgency} />
              <NeedStatusBadge status={need.status} />
            </div>
            <h1 className="font-display text-2xl leading-tight text-[#2B1A12] sm:text-3xl">
              {need.title}
            </h1>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A6A5C]">
              <Package className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Resource: {need.itemName} ({need.quantityRequired} {need.unit})
            </p>
          </div>

          {isEditable && (
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                variant="secondary"
                icon={Edit3}
                iconPosition="left"
                onClick={() => {
                  setIsEditing((prev) => !prev);
                  setIsClosingConfirmOpen(false);
                  setEditError(null);
                  setEditFieldErrors({});
                }}
                className="min-h-[42px] px-4 py-2 text-xs"
              >
                {isEditing ? 'Close Editor' : 'Edit Requirement'}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setIsClosingConfirmOpen((prev) => !prev);
                  setIsEditing(false);
                  setCloseError(null);
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border border-[#A8382A]/40 bg-[#F9E3DF] px-4 py-2 text-xs font-semibold text-[#8E2A1E] transition-colors hover:bg-[#A8382A] hover:text-[#FCF4EE]"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Close Requirement
              </button>
            </div>
          )}
        </div>

        {/* Inline Close Confirmation Panel */}
        {isClosingConfirmOpen && isEditable && (
          <div className="mt-5 space-y-3 rounded-2xl border border-[#A8382A]/30 bg-[#F9E3DF]/60 p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[#8E2A1E]">
              Confirm Closing This Requirement
            </h2>
            <p className="text-xs leading-relaxed text-[#5E2820]">
              Closing stops new donor commitments. Fulfilled quantities already recorded (
              {need.fulfilledQuantity} {need.unit}) remain preserved.
            </p>
            <div>
              <label
                htmlFor="close-need-reason"
                className="block text-xs font-semibold text-[#5E2820]"
              >
                Reason for closing (optional)
              </label>
              <input
                id="close-need-reason"
                type="text"
                maxLength={300}
                value={closeReason}
                onChange={(e) => setCloseReason(e.target.value)}
                disabled={isClosing}
                placeholder="e.g., Requirement fulfilled offline or schedule changed"
                className="mt-1.5 h-11 w-full rounded-[12px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-xs text-[#2B1A12]"
              />
            </div>
            {closeError && (
              <p role="alert" className="text-xs font-medium text-[#8E2A1E]">
                {closeError}
              </p>
            )}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isClosing}
                onClick={() => void handleConfirmClose()}
                className="cursor-pointer rounded-full bg-[#8E2A1E] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#6E1F15] disabled:opacity-50"
              >
                {isClosing ? 'Closing...' : 'Yes, Close Requirement'}
              </button>
              <button
                type="button"
                disabled={isClosing}
                onClick={() => setIsClosingConfirmOpen(false)}
                className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
              >
                Keep Active
              </button>
            </div>
          </div>
        )}

        {/* Inline Edit Form */}
        {isEditing && isEditable ? (
          <div className="mt-6">
            <NeedForm
              mode="edit"
              initialNeed={need}
              isSubmitting={isSavingEdit}
              serverError={editError}
              serverFieldErrors={editFieldErrors}
              onSubmit={handleSaveEdit}
              onCancel={() => setIsEditing(false)}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Fulfilment & Narrative */}
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg text-[#2B1A12]">
                    Quantity Fulfilment Progress
                  </h2>
                  <span className="text-xs font-bold text-[#B85F38]">
                    {fulfilmentPercent}% Complete
                  </span>
                </div>

                <NeedProgressBar need={need} showCaption={false} />

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[#FCF4EE] p-3 border border-[#EBD4C6]">
                    <p className="text-[11px] font-medium text-[#8A6A5C]">Required</p>
                    <p className="mt-0.5 text-sm font-bold text-[#2B1A12]">
                      {need.quantityRequired} {need.unit}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FCF4EE] p-3 border border-[#EBD4C6]">
                    <p className="text-[11px] font-medium text-[#8A6A5C]">Fulfilled</p>
                    <p className="mt-0.5 text-sm font-bold text-[#3A7D56]">
                      {need.fulfilledQuantity} {need.unit}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FCF4EE] p-3 border border-[#EBD4C6]">
                    <p className="text-[11px] font-medium text-[#8A6A5C]">Remaining</p>
                    <p className="mt-0.5 text-sm font-bold text-[#B85F38]">
                      {need.remainingQuantity} {need.unit}
                    </p>
                  </div>
                </div>
              </div>

              {need.items && need.items.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/50 p-5">
                  <h2 className="font-display text-lg text-[#2B1A12]">
                    Requested Items Breakdown ({need.items.length})
                  </h2>
                  <div className="space-y-2.5">
                    {need.items.map((item) => {
                      const pct =
                        item.quantityRequired > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (item.fulfilledQuantity / item.quantityRequired) * 100
                              )
                            )
                          : 0;
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#2B1A12]">
                              {item.itemName}{' '}
                              <span className="font-medium text-[#8A6A5C]">
                                ({item.category})
                              </span>
                            </span>
                            <NeedStatusBadge status={item.status} />
                          </div>
                          {item.description && (
                            <p className="mt-1 text-[11px] text-[#8A6A5C]">
                              {item.description}
                            </p>
                          )}
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F2D9C9]">
                            <div
                              className="h-full rounded-full bg-[#B85F38]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-[#6E5043]">
                            <span>
                              Fulfilled: <strong>{item.fulfilledQuantity}</strong> · Reserved:{' '}
                              <strong>{item.reservedQuantity}</strong> · Open:{' '}
                              <strong className="text-[#B85F38]">
                                {item.availableQuantity}
                              </strong>
                            </span>
                            <span>
                              Target: {item.quantityRequired} {item.unit} ({pct}%)
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h2 className="font-display text-lg text-[#2B1A12]">
                  Description &amp; Notes
                </h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-[#3A2016]">
                  {need.description}
                </p>
                {need.additionalDetails && (
                  <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4 text-xs text-[#3A2016]">
                    <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                      Additional Details
                    </p>
                    <p className="mt-1 whitespace-pre-line leading-relaxed">
                      {need.additionalDetails}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Contribution Summary */}
            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 space-y-3 text-xs">
                <h2 className="font-display text-lg text-[#2B1A12]">
                  Schedule &amp; Lifecycle
                </h2>

                <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                    <Calendar className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    Required By (IST)
                  </span>
                  <span className="font-semibold text-[#2B1A12]">
                    {new Intl.DateTimeFormat('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(need.requiredByDate))}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-b border-[#EBD4C6] pb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[#8A6A5C]">
                    <Clock className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    Created On
                  </span>
                  <span className="font-semibold text-[#2B1A12]">
                    {formatNeedDate(need.createdAt)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#8A6A5C]">Last Updated</span>
                  <span className="font-semibold text-[#2B1A12]">
                    {formatNeedDate(need.updatedAt)}
                  </span>
                </div>

                {need.status === 'CLOSED' && (
                  <div className="mt-2 rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] p-3 space-y-1">
                    <p className="font-semibold text-[#3A2016]">
                      Closed on {formatNeedDate(need.closedAt)}
                    </p>
                    {need.closeReason && (
                      <p className="text-[#8A6A5C]">Reason: {need.closeReason}</p>
                    )}
                  </div>
                )}

                {!isEditable && (
                  <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-[#6E5043]">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Editing and closing are disabled because this requirement is{' '}
                      <strong>{need.status}</strong>.
                    </span>
                  </div>
                )}
              </div>

              {/* Real Contribution Summary (No Fabricated Data) */}
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg text-[#2B1A12]">
                    Contribution Summary
                  </h2>
                  <span className="rounded-full bg-[#FCF4EE] px-2.5 py-0.5 text-xs font-bold text-[#3A2016] border border-[#EBD4C6]">
                    {contributions.length}
                  </span>
                </div>

                {contributions.length === 0 ? (
                  <div className="flex items-start gap-3 rounded-xl border border-dashed border-[#EBD4C6] bg-[#FCF4EE]/80 p-4 text-xs text-[#8A6A5C]">
                    <HeartHandshake
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed">
                      {contributionSummaryAvailable
                        ? 'No donor contributions have been linked to this requirement yet.'
                        : 'Contribution records will appear here once donor fulfilment commitments connect.'}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {contributions.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#2B1A12]">
                            {item.donorName}
                            {item.itemName ? ` · ${item.itemName}` : ''}
                          </p>
                          <p className="text-[#8A6A5C]">
                            {item.quantity} {item.unit} · {formatNeedDate(item.createdAt)}
                          </p>
                        </div>
                        <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 font-semibold text-[#3A2016]">
                          {item.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

export function InstitutionNeedDetailPage() {
  return (
    <InstitutionDashboardLayout>
      {({ reload }) => <NeedDetailContent onDashboardMutated={reload} />}
    </InstitutionDashboardLayout>
  );
}
