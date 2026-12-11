import type { AssignmentStatus, ChecklistResult } from '../types/fieldOfficer';

export function AssignmentStatusBadge({ status }: { status: AssignmentStatus }) {
  const styles: Record<AssignmentStatus, string> = {
    PENDING: 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8F4322]',
    SCHEDULED: 'border-[#B85F38]/40 bg-[#E9B68F]/40 text-[#8F4322]',
    IN_PROGRESS: 'border-[#B85F38] bg-[#B85F38]/15 text-[#B85F38]',
    COMPLETED: 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]',
    RESCHEDULE_REQUESTED: 'border-[#A8382A]/35 bg-[#A8382A]/10 text-[#A8382A]',
    CANCELLED: 'border-[#D9C0B0] bg-[#F6E8DF] text-[#8A6A5C]',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${styles[status]}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function ChecklistResultBadge({ result }: { result: ChecklistResult }) {
  const styles: Record<ChecklistResult, string> = {
    VERIFIED: 'bg-[#3A2016] text-[#FCF4EE]',
    NOT_VERIFIED: 'bg-[#A8382A] text-[#FCF4EE]',
    NEEDS_CLARIFICATION: 'bg-[#E9B68F] text-[#3A2016]',
    NOT_APPLICABLE: 'border border-[#D9C0B0] bg-[#F6E8DF] text-[#8A6A5C]',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${styles[result]}`}
    >
      {result.replace(/_/g, ' ')}
    </span>
  );
}
