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

export function useScreenIntegrityMonitor({
  attemptId,
  active,
  coalesceWindowMs = DEFAULT_COALESCE_WINDOW_MS,
}: UseScreenIntegrityMonitorOptions): ScreenMonitoringSummary {
  const [detectedCount, setDetectedCount] = useState(0);
  const [recordedCount, setRecordedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [lastEventType, setLastEventType] = useState<IntegrityEventType | null>(null);

  const isTabHiddenRef = useRef(false);
  const hiddenStartedAtRef = useRef<number | null>(null);
  const isWindowBlurredRef = useRef(false);
  const blurredStartedAtRef = useRef<number | null>(null);
  const lastTabEventAtRef = useRef<number>(0);
  const lastFocusEventAtRef = useRef<number>(0);

  useEffect(() => {
    if (!active || !attemptId || typeof document === 'undefined' || typeof window === 'undefined') {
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
      setLastEventType(eventType);
      if (isInterruptionEvent) {
        setDetectedCount((prev) => prev + 1);
      }

      void recordAttemptIntegrityEvent(attemptId, {
        event_type: eventType,
        category: 'BROWSER',
        metadata,
      })
        .then(() => {
          if (listenerActive && isInterruptionEvent) {
            setRecordedCount((prev) => prev + 1);
          }
        })
        .catch((err: unknown) => {
          if (listenerActive) {
            setFailedCount((prev) => prev + 1);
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
        if (isTabHiddenRef.current) {
          return;
        }
        isTabHiddenRef.current = true;
        hiddenStartedAtRef.current = now;
        lastTabEventAtRef.current = now;
        dispatchEvent('TAB_HIDDEN');
        return;
      }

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
        return;
      }
      if (isWindowBlurredRef.current) {
        return;
      }
      if (now - lastTabEventAtRef.current < coalesceWindowMs) {
        return;
      }
      isWindowBlurredRef.current = true;
      blurredStartedAtRef.current = now;
      lastFocusEventAtRef.current = now;
      dispatchEvent('WINDOW_BLUR');
    };

    const handleWindowFocus = () => {
      if (!listenerActive) {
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
      lastFocusEventAtRef.current = now;
      dispatchEvent('WINDOW_FOCUS', { duration_ms: durationMs });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      listenerActive = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      isTabHiddenRef.current = false;
      hiddenStartedAtRef.current = null;
      isWindowBlurredRef.current = false;
      blurredStartedAtRef.current = null;
    };
  }, [attemptId, active, coalesceWindowMs]);

  return {
    status: active && Boolean(attemptId) ? 'active' : 'inactive',
    interruptionCount: detectedCount,
    detectedCount,
    recordedCount,
    failedCount,
    lastEventType,
  };
}
