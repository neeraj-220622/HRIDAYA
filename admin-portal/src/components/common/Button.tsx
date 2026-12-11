import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger';
  type?: 'button' | 'submit' | 'reset';
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
}

export function Button({
  children,
  variant = 'primary',
  type = 'button',
  disabled = false,
  icon: Icon,
  iconPosition = 'right',
  className = '',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6E8DF] disabled:cursor-not-allowed disabled:opacity-45 min-h-[40px] sm:text-sm';

  const variantStyle =
    variant === 'primary'
      ? 'bg-[#3A2016] text-[#FCF4EE] hover:bg-[#B85F38] shadow-[0_2px_10px_rgba(80,40,20,0.12)]'
      : variant === 'danger'
        ? 'border border-[#A8382A]/40 bg-[#A8382A]/10 text-[#A8382A] hover:bg-[#A8382A] hover:text-[#FCF4EE]'
        : 'border border-[#B85F38]/55 bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F2D9C9]';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${variantStyle} ${className}`.trim()}
      {...rest}
    >
      {Icon && iconPosition === 'left' && (
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
      {Icon && iconPosition === 'right' && (
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}
