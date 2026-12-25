import { useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export interface CardRefreshButtonProps {
  onRefresh: () => Promise<void>;
  label?: string;
  compact?: boolean;
  className?: string;
  title?: string;
}

export function CardRefreshButton({
  onRefresh,
  label = 'Refresh',
  compact = false,
  className = '',
  title = 'Refresh card details',
}: CardRefreshButtonProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (isRefreshing) {
      return;
    }

    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      await onRefresh();
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to refresh card.';
      setErrorMessage(msg);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className={`inline-flex flex-col items-end gap-1 ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isRefreshing}
        aria-label={title}
        title={title}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9] disabled:cursor-wait disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#B85F38]' : ''}`}
          aria-hidden="true"
        />
        {!compact && <span>{isRefreshing ? 'Refreshing...' : label}</span>}
      </button>

      {errorMessage && (
        <span
          role="alert"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--hridaya-error-icon)]"
        >
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </span>
      )}
    </div>
  );
}
