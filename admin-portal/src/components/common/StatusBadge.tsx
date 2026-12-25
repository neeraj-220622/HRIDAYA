const TONE_MAP: Record<string, string> = {
  APPROVED: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  VERIFIED: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  ACTIVE: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  AVAILABLE: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  OPEN: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  COMPLETED: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  RECEIVED: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  RESOLVED: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  SATISFACTORY: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  COMPLIANT:
    'border-[var(--hridaya-success-border)] bg-[var(--hridaya-success-bg)] text-[var(--hridaya-success-text)]',
  FULFILLED: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',
  RECOMMEND_APPROVAL: 'border-[#3A2016]/25 bg-[#E9B68F]/55 text-[#3A2016]',

  SUBMITTED: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#B85F38]',
  PENDING_ADMIN_REVIEW: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  NEEDS_CLARIFICATION: 'border-[#C26A3F]/50 bg-[#F2D9C9] text-[#B85F38]',
  NOT_APPLICABLE: 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]',
  PENDING: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#B85F38]',
  UNDER_REVIEW: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  INSPECTION_SCHEDULED: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  INSPECTION_COMPLETED: 'border-[#B85F38]/45 bg-[#E9B68F]/40 text-[#3A2016]',
  NEEDS_IMPROVEMENT: 'border-[#C26A3F]/50 bg-[#F2D9C9] text-[#B85F38]',
  RECOMMEND_REINSPECTION: 'border-[#C26A3F]/50 bg-[#F2D9C9] text-[#A8382A]',
  SCHEDULED: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  RESCHEDULE_REQUESTED: 'border-[#C26A3F]/55 bg-[#F2D9C9] text-[#8E2A1E]',
  IN_PROGRESS: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  IN_TRANSIT: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  IN_REVIEW: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  ALLOCATED: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  HIGH: 'border-[#B85F38]/45 bg-[#E9B68F]/45 text-[#3A2016]',

  CORRECTIONS_REQUIRED: 'border-[#C26A3F]/50 bg-[#F2D9C9] text-[#A8382A]',
  REINSPECTION_REQUESTED: 'border-[#C26A3F]/50 bg-[#F2D9C9] text-[#A8382A]',
  REJECTED: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  CRITICAL: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  EXPIRED: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  CANCELLED: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  INACTIVE: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  UNSATISFACTORY: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  NON_COMPLIANT: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  NOT_VERIFIED: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
  RECOMMEND_REJECTION: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalized = status.toUpperCase();
  const classes =
    TONE_MAP[normalized] ?? 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]';
  const display = label ?? normalized.replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${classes}`}
    >
      {display}
    </span>
  );
}

export function DecisionWatermark({
  status,
  compact = false,
}: {
  status?: string;
  compact?: boolean;
}) {
  const normalized = status?.toUpperCase();
  const displayLabel =
    normalized === 'VERIFIED' || normalized === 'APPROVED'
      ? 'APPROVED'
      : normalized === 'REJECTED'
      ? 'REJECTED'
      : null;

  if (!displayLabel) {
    return null;
  }

  const isApproved = displayLabel === 'APPROVED';
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden select-none"
    >
      <span
        style={{
          transform: 'rotate(-16deg)',
          opacity: compact ? 0.22 : 0.18,
        }}
        className={`rounded-xl border-4 font-display font-bold uppercase tracking-[0.22em] ${
          compact
            ? 'px-3.5 py-0.5 text-lg'
            : 'px-6 py-2 text-3xl sm:text-5xl'
        } ${
          isApproved
            ? 'border-[#8B5A3C] text-[#3A2016]'
            : 'border-[#A8382A] text-[#A8382A]'
        }`}
      >
        {displayLabel}
      </span>
    </div>
  );
}
