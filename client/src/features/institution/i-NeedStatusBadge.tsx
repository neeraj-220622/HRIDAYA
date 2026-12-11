import {
  NEED_CATEGORY_LABELS,
  NEED_STATUS_META,
  NEED_URGENCY_META,
  getNeedFulfilmentPercent,
  type InstitutionNeed,
  type NeedCategory,
  type NeedStatus,
  type NeedUrgency,
} from './i-need.types';

export function NeedStatusBadge({ status }: { status: NeedStatus }) {
  const meta = NEED_STATUS_META[status] ?? NEED_STATUS_META.ACTIVE;
  const harmonizedClass =
    status === 'FULFILLED'
      ? 'border-[#3A2016]/30 bg-[#3A2016] text-[#FCF4EE]'
      : meta.badgeClass;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${harmonizedClass}`}
    >
      {meta.label}
    </span>
  );
}

export function NeedUrgencyBadge({ urgency }: { urgency: NeedUrgency }) {
  const meta = NEED_URGENCY_META[urgency] ?? NEED_URGENCY_META.MEDIUM;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function NeedCategoryPill({ category }: { category: NeedCategory }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2016]">
      {NEED_CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function NeedProgressBar({
  need,
  showCaption = true,
}: {
  need: Pick<
    InstitutionNeed,
    'quantityRequired' | 'fulfilledQuantity' | 'remainingQuantity' | 'unit' | 'status'
  >;
  showCaption?: boolean;
}) {
  const percent = getNeedFulfilmentPercent(need);
  const barFillClass =
    need.status === 'FULFILLED'
      ? 'bg-[#3A2016]'
      : need.status === 'EXPIRED'
        ? 'bg-amber-600'
        : need.status === 'CLOSED'
          ? 'bg-[#A68B7E]'
          : 'bg-[#B85F38]';

  return (
    <div className="space-y-1.5">
      {showCaption && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#3A2016]">
            {need.fulfilledQuantity} / {need.quantityRequired} {need.unit} fulfilled
          </span>
          <span className="font-semibold text-[#8A6A5C]">{percent}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Requirement fulfilment progress"
        className="h-2.5 w-full overflow-hidden rounded-full bg-[#EBD4C6]"
      >
        <div
          style={{ width: `${percent}%` }}
          className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
        />
      </div>
    </div>
  );
}
