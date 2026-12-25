import { CheckCircle2, MapPin, Navigation, RefreshCw } from 'lucide-react';

export type DonorLocationStatus =
  | 'IDLE'
  | 'CHECKING'
  | 'ENABLED'
  | 'DENIED'
  | 'UNAVAILABLE'
  | 'ERROR';

interface DonorLocationControlProps {
  status: DonorLocationStatus;
  busy?: boolean;
  onEnable: () => void;
  onRefresh: () => void;
  compact?: boolean;
  errorMessage?: string | null;
}

export function DonorLocationControl({
  status,
  busy = false,
  onEnable,
  onRefresh,
  compact = false,
  errorMessage,
}: DonorLocationControlProps) {
  const buttonClass = compact
    ? 'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3A2016] px-5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:cursor-not-allowed disabled:opacity-60'
    : 'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9] disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === 'ENABLED' ? (
        <>
          <span className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--hridaya-success-border)] bg-[var(--hridaya-success-bg)] px-4 text-xs font-semibold text-[var(--hridaya-success-text)]" role="status">
            <CheckCircle2 className="h-4 w-4 text-[var(--hridaya-success-icon)]" aria-hidden="true" />
            Location enabled
          </span>
          <button type="button" onClick={onRefresh} disabled={busy} className={buttonClass}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? 'Refreshing...' : 'Refresh Location'}
          </button>
        </>
      ) : status === 'DENIED' ? (
        <>
          <p className="max-w-sm text-xs text-[var(--hridaya-error-text)]" role="status">
            Location permission denied. Allow location in your browser site settings, then retry. You can search by locality in Nearby Institutions.
          </p>
          <button type="button" onClick={onRefresh} disabled={busy} className={buttonClass}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Location
          </button>
        </>
      ) : status === 'ERROR' ? (
        <>
          <p className="max-w-sm text-xs text-[var(--hridaya-error-text)]" role="alert">
            {errorMessage || 'Location could not be updated. Please try again.'}
          </p>
          <button type="button" onClick={onRefresh} disabled={busy} className={buttonClass}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Location
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={status === 'UNAVAILABLE' ? onRefresh : onEnable}
          disabled={busy || status === 'CHECKING'}
          className={buttonClass}
          title={status === 'UNAVAILABLE' ? 'Retry device location' : 'Request device location'}
        >
          {status === 'UNAVAILABLE' ? (
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {busy
            ? 'Getting Location...'
            : status === 'UNAVAILABLE'
              ? 'Retry Location'
              : status === 'CHECKING'
                ? 'Checking Location...'
                : 'Enable Location'}
        </button>
      )}
      {status === 'UNAVAILABLE' && (
        <p className="basis-full text-xs text-[var(--hridaya-warning-icon)]" role="status">
          {errorMessage || 'Location unavailable. Check device location settings or search by locality in Nearby Institutions.'}
        </p>
      )}
    </div>
  );
}
