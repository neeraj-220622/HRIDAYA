import { useEffect, useRef } from 'react';

export interface UseAutoSyncOptions {
  enabled?: boolean;
  intervalMs?: number;
  minFocusGapMs?: number;
}

/**
 * Controlled background dashboard synchronization:
 * - Polls at a single non-excessive interval while the tab is visible.
 * - Triggers an immediate refresh when the browser tab becomes visible/focused.
 * - Prevents overlapping in-flight requests and cleans up on unmount.
 */
export function useAutoSync(
  syncFn: () => void | Promise<void>,
  options: UseAutoSyncOptions = {}
): void {
  const { enabled = true, intervalMs = 20000, minFocusGapMs = 2500 } = options;
  const syncRef = useRef(syncFn);
  const inFlightRef = useRef(false);
  const lastRunAtRef = useRef(0);

  useEffect(() => {
    syncRef.current = syncFn;
  }, [syncFn]);

  useEffect(() => {
    if (!enabled) return;

    let unmounted = false;

    const runSync = async () => {
      if (unmounted || inFlightRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      inFlightRef.current = true;
      lastRunAtRef.current = Date.now();
      try {
        await syncRef.current();
      } catch {
        // Silent background sync: preserve current UI state on transient errors
      } finally {
        inFlightRef.current = false;
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (Date.now() - lastRunAtRef.current < minFocusGapMs) {
        return;
      }
      void runSync();
    };

    const timerId = window.setInterval(() => {
      void runSync();
    }, intervalMs);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      unmounted = true;
      window.clearInterval(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [enabled, intervalMs, minFocusGapMs]);
}
