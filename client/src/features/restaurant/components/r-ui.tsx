import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

export function RestaurantSectionCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

export function RestaurantActionCard({
  to,
  icon: Icon,
  title,
  description,
  highlighted = false,
}: {
  to: string;
  icon: LucideIcon;
  title: string;
  description: string;
  highlighted?: boolean;
}) {
  return (
    <Link
      to={to}
      className={`group flex cursor-pointer flex-col justify-between rounded-[22px] border p-5 text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
        highlighted
          ? 'border-[#E9B68F] bg-[#F5E2D5]/90 shadow-[0_6px_20px_rgba(184,95,56,0.10)] hover:border-[#B85F38] hover:shadow-[0_10px_26px_rgba(184,95,56,0.16)]'
          : 'border-[#EBD4C6] bg-[#FCF4EE]/95 shadow-[0_4px_18px_rgba(58,32,22,0.05)] hover:border-[#B85F38] hover:shadow-[0_10px_26px_rgba(184,95,56,0.12)]'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] transition-all duration-200 group-hover:scale-105 ${
            highlighted
              ? 'bg-[#B85F38] text-[#FCF4EE] group-hover:bg-[#3A2016]'
              : 'bg-[#F6E8DF] text-[#B85F38] group-hover:bg-[#E9B68F]/55 group-hover:text-[#3A2016]'
          }`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-lg leading-snug text-[#2B1A12]">
            {title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
            {description}
          </p>
        </div>
      </div>
    </Link>
  );
}

export function RestaurantEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_4px_18px_rgba(58,32,22,0.05)]">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-[16px] bg-[#F6E8DF] text-[#B85F38]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-display text-xl text-[#2B1A12]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
