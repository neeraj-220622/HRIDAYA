import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  children: ReactNode;
  variant?: 'primary' | 'secondary';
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
  onClick,
  ...rest
}: ButtonProps) {
  const baseClasses =
    'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6E8DF] disabled:cursor-not-allowed disabled:opacity-45 min-h-[46px]';

  const variantClasses =
    variant === 'primary'
      ? 'bg-[#3A2016] text-[#FCF4EE] hover:bg-[#B85F38] shadow-[0_2px_10px_rgba(80,40,20,0.14)]'
      : 'border-[1.5px] border-[#B85F38] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F2D9C9] hover:border-[#3A2016]';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`${baseClasses} ${variantClasses} ${className}`.trim()}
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
