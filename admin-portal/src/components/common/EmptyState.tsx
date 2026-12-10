import type { LucideIcon } from 'lucide-react';

export function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#F2D9C9] text-[#B85F38]">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-3 font-display text-xl text-[#2B1A12]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
        {description}
      </p>
    </div>
  );
}
