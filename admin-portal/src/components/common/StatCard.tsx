import type { LucideIcon } from 'lucide-react';

export interface StatCardProps {
  label: string;
  value: number | string | null;
  hint?: string;
  icon: LucideIcon;
  tone?: 'default' | 'accent';
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
}: StatCardProps) {
  const isAccent = tone === 'accent';
  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        isAccent
          ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
          : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#2B1A12]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold ${
            isAccent ? 'text-[#E9B68F]' : 'text-[#8A6A5C]'
          }`}
        >
          {label}
        </span>
        <Icon
          className={`h-4 w-4 ${isAccent ? 'text-[#E9B68F]' : 'text-[#B85F38]'}`}
          aria-hidden="true"
        />
      </div>
      <p className="mt-2 font-display text-2xl sm:text-3xl">
        {value === null ? '—' : value}
      </p>
      {hint && (
        <p
          className={`mt-1 text-[11px] ${
            isAccent ? 'text-[#F2D9C9]/80' : 'text-[#8A6A5C]'
          }`}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
