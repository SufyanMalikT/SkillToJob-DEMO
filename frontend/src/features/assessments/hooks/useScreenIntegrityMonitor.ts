import { useEffect, useRef, useState } from 'react';
import { AuthApiError } from '../../auth/authApi';
import { recordAttemptIntegrityEvent } from '../assessmentsApi';
import type { IntegrityEventMetadata, IntegrityEventType } from '../types';

export interface ScreenMonitoringSummary {
  status: 'active' | 'inactive';
  interruptionCount: number;
  detectedCount?: number;
  recordedCount?: number;
  failedCount?: number;
  lastEventType: IntegrityEventType | null;
}

interface UseScreenIntegrityMonitorOptions {
  attemptId: string | null;
  active: boolean;
  coalesceWindowMs?: number;
}

const DEFAULT_COALESCE_WINDOW_MS = 150;

interface MonitorCounts {
  attemptId: string | null;
  detectedCount: number;
  recordedCount: number;
  failedCount: number;
  lastEventType: IntegrityEventType | null;
}

const EMPTY_COUNTS: MonitorCounts = {
  attemptId: null,
  detectedCount: 0,
  recordedCount: 0,
  failedCount: 0,
  lastEventType: null,
};

export function useScreenIntegrityMonitor({
  attemptId,
  active,
  coalesceWindowMs = DEFAULT_COALESCE_WINDOW_MS,
}: UseScreenIntegrityMonitorOptions): ScreenMonitoringSummary {
  const [counts, setCounts] = useState<MonitorCounts>(EMPTY_COUNTS);

  const isTabHiddenRef = useRef(false);
  const hiddenStartedAtRef = useRef<number | null>(null);
  const isWindowBlurredRef = useRef(false);
  const blurredStartedAtRef = useRef<number | null>(null);
  const pendingBlurTimerRef = useRef<number | null>(null);
  const pendingBlurStartedAtRef = useRef<number | null>(null);
  const lastTabEventAtRef = useRef<number>(0);

  useEffect(() => {
    const clearPendingBlur = () => {
      if (pendingBlurTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(pendingBlurTimerRef.current);
      }
      pendingBlurTimerRef.current = null;
      pendingBlurStartedAtRef.current = null;
    };

    if (!active || !attemptId || typeof document === 'undefined' || typeof window === 'undefined') {
      clearPendingBlur();
      isTabHiddenRef.current = false;
      hiddenStartedAtRef.current = null;
      isWindowBlurredRef.current = false;
      blurredStartedAtRef.current = null;
      return;
    }

    let listenerActive = true;

    const dispatchEvent = (
      eventType: Extract<
        IntegrityEventType,
        'TAB_HIDDEN' | 'TAB_VISIBLE' | 'WINDOW_BLUR' | 'WINDOW_FOCUS'
      >,
      metadata: IntegrityEventMetadata = {},
    ) => {
      if (!listenerActive) {
        return;
      }
      const isInterruptionEvent = eventType === 'TAB_HIDDEN' || eventType === 'WINDOW_BLUR';
      setCounts((prev) => {
        const base =
          prev.attemptId === attemptId
            ? prev
            : { ...EMPTY_COUNTS, attemptId };
        return {
          ...base,
          lastEventType: eventType,
          detectedCount: isInterruptionEvent ? base.detectedCount + 1 : base.detectedCount,
        };
      });

      void recordAttemptIntegrityEvent(attemptId, {
        event_type: eventType,
        category: 'BROWSER',
        metadata,
      })
        .then(() => {
          if (listenerActive && isInterruptionEvent) {
            setCounts((prev) => {
              const base =
                prev.attemptId === attemptId
                  ? prev
                  : { ...EMPTY_COUNTS, attemptId };
              return {
                ...base,
                recordedCount: base.recordedCount + 1,
              };
            });
          }
        })
        .catch((err: unknown) => {
          if (listenerActive) {
            setCounts((prev) => {
              const base =
                prev.attemptId === attemptId
                  ? prev
                  : { ...EMPTY_COUNTS, attemptId };
              return {
                ...base,
                failedCount: base.failedCount + 1,
              };
            });
          }
          if (import.meta.env.DEV) {
            const status = err instanceof AuthApiError ? err.status : undefined;
            console.warn('[integrity-monitor] Failed to record screen integrity event', {
              eventType,
              ...(status !== undefined ? { status } : {}),
              reason: err instanceof Error ? err.message : 'Unknown error',
            });
          }
          // Integrity telemetry is observational and must never interrupt saving or submission.
        });
    };

    const handleVisibilityChange = () => {
      if (!listenerActive) {
        return;
      }
      const now = Date.now();
      const hidden = document.visibilityState === 'hidden';

      if (hidden) {
        // Browsers often fire window.blur milliseconds before visibilitychange: hidden.
        // Cancel any pending blur so a single tab switch records only TAB_HIDDEN.
        clearPendingBlur();
        if (isTabHiddenRef.current) {
          return;
        }
        isTabHiddenRef.current = true;
        hiddenStartedAtRef.current = now;
        lastTabEventAtRef.current = now;
        dispatchEvent('TAB_HIDDEN');
        return;
      }

      clearPendingBlur();
      if (!isTabHiddenRef.current) {
        return;
      }
      const durationMs =
        hiddenStartedAtRef.current !== null ? Math.max(0, now - hiddenStartedAtRef.current) : 0;
      isTabHiddenRef.current = false;
      hiddenStartedAtRef.current = null;
      lastTabEventAtRef.current = now;
      dispatchEvent('TAB_VISIBLE', { duration_ms: durationMs });
    };

    const handleWindowBlur = () => {
      if (!listenerActive) {
        return;
      }
      const now = Date.now();
      // Tab switching fires visibilitychange + blur together; avoid recording a duplicate blur when hidden.
      if (document.visibilityState === 'hidden' || isTabHiddenRef.current) {
        clearPendingBlur();
        return;
      }
      if (isWindowBlurredRef.current || pendingBlurTimerRef.current !== null) {
        return;
      }
      if (now - lastTabEventAtRef.current < coalesceWindowMs) {
        return;
      }
      if (coalesceWindowMs <= 0) {
        isWindowBlurredRef.current = true;
        blurredStartedAtRef.current = now;
        dispatchEvent('WINDOW_BLUR');
        return;
      }

      // Defer WINDOW_BLUR briefly so a trailing visibilitychange: hidden or immediate focus supersedes it.
      pendingBlurStartedAtRef.current = now;
      pendingBlurTimerRef.current = window.setTimeout(() => {
        const startedAt = pendingBlurStartedAtRef.current ?? Date.now();
        pendingBlurTimerRef.current = null;
        pendingBlurStartedAtRef.current = null;
        if (
          !listenerActive ||
          document.visibilityState === 'hidden' ||
          isTabHiddenRef.current ||
          isWindowBlurredRef.current
        ) {
          return;
        }
        isWindowBlurredRef.current = true;
        blurredStartedAtRef.current = startedAt;
        dispatchEvent('WINDOW_BLUR');
      }, coalesceWindowMs);
    };

    const handleWindowFocus = () => {
      if (!listenerActive) {
        return;
      }
      if (pendingBlurTimerRef.current !== null) {
        clearPendingBlur();
        return;
      }
      const now = Date.now();
      if (!isWindowBlurredRef.current) {
        return;
      }
      const durationMs =
        blurredStartedAtRef.current !== null ? Math.max(0, now - blurredStartedAtRef.current) : 0;
      isWindowBlurredRef.current = false;
      blurredStartedAtRef.current = null;
      dispatchEvent('WINDOW_FOCUS', { duration_ms: durationMs });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      listenerActive = false;
      clearPendingBlur();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      isTabHiddenRef.current = false;
      hiddenStartedAtRef.current = null;
      isWindowBlurredRef.current = false;
      blurredStartedAtRef.current = null;
    };
  }, [attemptId, active, coalesceWindowMs]);

  const scopedCounts = counts.attemptId === attemptId ? counts : EMPTY_COUNTS;

  return {
    status: active && Boolean(attemptId) ? 'active' : 'inactive',
    interruptionCount: scopedCounts.detectedCount,
    detectedCount: scopedCounts.detectedCount,
    recordedCount: scopedCounts.recordedCount,
    failedCount: scopedCounts.failedCount,
    lastEventType: scopedCounts.lastEventType,
  };
}
