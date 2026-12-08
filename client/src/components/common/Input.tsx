import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label: string;
  error?: string;
  rightElement?: ReactNode;
  containerClassName?: string;
  inputClassName?: string;
}

export function Input({
  id,
  label,
  type = 'text',
  placeholder,
  error,
  rightElement,
  disabled = false,
  containerClassName = '',
  inputClassName = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className={`w-full ${containerClassName}`.trim()}>
      <label
        htmlFor={inputId}
        className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={inputId}
          type={type}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`h-12 w-full rounded-[14px] border bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55 ${
            rightElement ? 'pr-12' : ''
          } ${
            error
              ? 'border-[#A8382A] focus-visible:ring-[#A8382A]'
              : 'border-[#EBD4C6] focus-visible:border-[#B85F38]'
          } ${inputClassName}`.trim()}
          {...rest}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-2 flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 text-xs font-medium text-[#A8382A]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
