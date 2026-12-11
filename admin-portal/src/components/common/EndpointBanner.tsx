import { AlertCircle, RefreshCw, ServerOff } from 'lucide-react';
import type { EndpointAvailability } from '../../types/admin';

export interface EndpointBannerProps {
  status?: EndpointAvailability;
  endpoint?: string;
  message?: string;
  sourceNote?: string;
  onRetry?: () => void;
}

export function EndpointBanner({
  status,
  endpoint,
  message,
  sourceNote,
  onRetry,
}: EndpointBannerProps) {
  return (
    <div className="space-y-2.5">
      {status === 'MISSING_API' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B85F38]/40 bg-[#FCF4EE] px-4 py-3 text-xs text-[#3A2016]"
        >
          <div className="flex items-start gap-2.5">
            <ServerOff
              className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold">
                Backend Endpoint Unavailable ({endpoint})
              </p>
              <p className="mt-0.5 text-[#8A6A5C]">
                {message ||
                  `Unable to reach ${endpoint} on the Express backend.`}
              </p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1.5 text-[11px] font-semibold text-[#3A2016] hover:border-[#B85F38]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      )}

      {(status === 'ERROR' || status === 'UNAUTHORIZED') && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{message || 'Unable to load administrative records.'}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#A8382A]/40 bg-[#FCF4EE] px-3 py-1.5 text-[11px] font-semibold text-[#A8382A] hover:bg-[#A8382A]/10"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      )}

      {sourceNote && (
        <div className="rounded-2xl border border-[#EBD4C6] bg-[#F2D9C9]/55 px-4 py-2 text-xs text-[#3A2016]">
          {sourceNote}
        </div>
      )}
    </div>
  );
}
