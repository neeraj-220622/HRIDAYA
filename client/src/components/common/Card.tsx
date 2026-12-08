import type { ReactNode } from 'react';

export interface CardProps {
  children: ReactNode;
  title?: string;
  description?: string;
  className?: string;
}

export function Card({
  children,
  title,
  description,
  className = '',
}: CardProps) {
  return (
    <div
      className={`hridaya-card-interactive rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.08)] sm:p-7 ${className}`.trim()}
    >
      {title && (
        <h3 className="font-display text-xl leading-snug text-[#2B1A12]">
          {title}
        </h3>
      )}
      {description && (
        <p className="mt-2 text-sm leading-relaxed text-[#8A6A5C]">
          {description}
        </p>
      )}
      {children}
    </div>
  );
}
