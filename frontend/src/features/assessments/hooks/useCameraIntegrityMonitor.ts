import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { recordAttemptIntegrityEvent } from '../assessmentsApi';
import {
  buildCameraDiagnosticFailure,
  CAMERA_DIAGNOSTIC_MESSAGES,
  classifyCameraMediaError,
  probeCameraEnvironment,
  type CameraDiagnosticCode,
  type CameraDiagnosticsInfo,
} from '../integrity/cameraDiagnostics';
import {
  createDefaultFaceDetector,
  isCameraMediaSupported,
  type FaceDetectorFactory,
  type FaceDetectorInstance,
} from '../integrity/faceDetectionEngine';
import type { IntegrityEventMetadata, IntegrityEventType } from '../types';

export type { CameraDiagnosticCode, CameraDiagnosticsInfo } from '../integrity/cameraDiagnostics';

export type CameraMonitorStatus =
  | 'off'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'disconnected';

export type FacePresenceCondition = 'NONE' | 'ONE' | 'MULTIPLE' | null;

export interface CameraMonitoringController {
  status: CameraMonitorStatus;
  diagnosticCode: CameraDiagnosticCode | null;
  diagnostics: CameraDiagnosticsInfo | null;
  faceCondition: FacePresenceCondition;
  statusDetail: string | null;
  hasActivatedInSession: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  startCameraMonitoring: () => Promise<void>;
  stopCameraMonitoring: () => void;
}

interface UseCameraIntegrityMonitorOptions {
  attemptId: string | null;
  active: boolean;
  preflightOnly?: boolean;
  detectionIntervalMs?: number;
  consecutiveSamplesThreshold?: number;
  sustainedHeartbeatIntervalMs?: number;
  detectorFactory?: FaceDetectorFactory;
}

const DEFAULT_DETECTION_INTERVAL_MS = 1500;
const DEFAULT_CONSECUTIVE_SAMPLES_THRESHOLD = 2;
const DEFAULT_SUSTAINED_HEARTBEAT_INTERVAL_MS = 15_000;

function classifyFaceCondition(faceCount: number): Exclude<FacePresenceCondition, null> {
  if (faceCount <= 0) {
    return 'NONE';
  }
  if (faceCount === 1) {
    return 'ONE';
  }
  return 'MULTIPLE';
}

function mapConditionToEventType(
  condition: Exclude<FacePresenceCondition, null>,
): Extract<IntegrityEventType, 'FACE_NOT_DETECTED' | 'FACE_DETECTED' | 'MULTIPLE_FACES_DETECTED'> {
  if (condition === 'NONE') {
    return 'FACE_NOT_DETECTED';
  }
  if (condition === 'ONE') {
    return 'FACE_DETECTED';
  }
  return 'MULTIPLE_FACES_DETECTED';
}

export function useCameraIntegrityMonitor({
  attemptId,
  active,
  preflightOnly = false,
  detectionIntervalMs = DEFAULT_DETECTION_INTERVAL_MS,
  consecutiveSamplesThreshold = DEFAULT_CONSECUTIVE_SAMPLES_THRESHOLD,
  sustainedHeartbeatIntervalMs = DEFAULT_SUSTAINED_HEARTBEAT_INTERVAL_MS,
  detectorFactory = createDefaultFaceDetector,
}: UseCameraIntegrityMonitorOptions): CameraMonitoringController {
  const [internalStatus, setInternalStatus] = useState<CameraMonitorStatus>('off');
  const [diagnosticCode, setDiagnosticCode] = useState<CameraDiagnosticCode | null>(null);
  const [diagnostics, setDiagnostics] = useState<CameraDiagnosticsInfo | null>(null);
  const [faceCondition, setFaceCondition] = useState<FacePresenceCondition>(null);
  const [statusDetail, setStatusDetail] = useState<string | null>(null);
  const [hasActivatedInSession, setHasActivatedInSession] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<FaceDetectorInstance | null>(null);
  const intervalIdRef = useRef<number | null>(null);
  const sessionSeqRef = useRef(0);
  const activeRef = useRef(active);
  const attemptIdRef = useRef(attemptId);
  const preflightOnlyRef = useRef(preflightOnly);
  const isMountedRef = useRef(true);
  const detectInFlightRef = useRef(false);

  const pendingConditionRef = useRef<FacePresenceCondition>(null);
  const pendingStreakRef = useRef(0);
  const lastReportedConditionRef = useRef<FacePresenceCondition>(null);
  const activeAnomalyTimingRef = useRef<{
    condition: 'NONE' | 'MULTIPLE';
    startedAtMs: number;
    lastEmittedAtMs: number;
  } | null>(null);

  useEffect(() => {
    activeRef.current = active;
    attemptIdRef.current = attemptId;
    preflightOnlyRef.current = preflightOnly;
  }, [active, attemptId, preflightOnly]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Never bridge local timing across browser suspension / hidden tabs.
        activeAnomalyTimingRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const sendCameraEvent = useCallback(
    (
      targetAttemptId: string | null,
      eventType: Extract<
        IntegrityEventType,
        | 'FACE_NOT_DETECTED'
        | 'MULTIPLE_FACES_DETECTED'
        | 'FACE_DETECTED'
        | 'CAMERA_PERMISSION_DENIED'
        | 'CAMERA_DISCONNECTED'
      >,
      metadata: IntegrityEventMetadata = {},
    ) => {
      if (!targetAttemptId) {
        return;
      }
      void recordAttemptIntegrityEvent(targetAttemptId, {
        event_type: eventType,
        category: 'CAMERA',
        metadata,
      }).catch(() => {
        // Observational camera telemetry must never interrupt saving or submission.
      });
    },
    [],
  );

  const teardownMediaResources = useCallback(() => {
    if (intervalIdRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
    detectInFlightRef.current = false;

    const currentStream = streamRef.current;
    if (currentStream) {
      for (const track of currentStream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (detectorRef.current) {
      try {
        detectorRef.current.close();
      } catch {
        // Ignore detector disposal errors
      }
      detectorRef.current = null;
    }

    pendingConditionRef.current = null;
    pendingStreakRef.current = 0;
    lastReportedConditionRef.current = null;
    activeAnomalyTimingRef.current = null;
  }, []);

  const stopCameraMonitoring = useCallback(() => {
    sessionSeqRef.current += 1;
    teardownMediaResources();
    if (isMountedRef.current) {
      setInternalStatus('off');
      setDiagnosticCode(null);
      setDiagnostics(null);
      setFaceCondition(null);
      setStatusDetail(null);
    }
  }, [teardownMediaResources]);

  useEffect(() => {
    if (!active || (!preflightOnly && !attemptId)) {
      sessionSeqRef.current += 1;
      teardownMediaResources();
    }
  }, [active, attemptId, preflightOnly, teardownMediaResources]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionSeqRef.current += 1;
      teardownMediaResources();
    };
  }, [teardownMediaResources]);

  const runDetectionTick = useCallback(
    async (sessionSeq: number, targetAttemptId: string | null) => {
      if (
        !isMountedRef.current ||
        sessionSeq !== sessionSeqRef.current ||
        !activeRef.current ||
        detectInFlightRef.current
      ) {
        return;
      }

      const video = videoRef.current;
      const detector = detectorRef.current;
      if (!video || !detector) {
        return;
      }
      if (video.readyState < 2) {
        return;
      }

      detectInFlightRef.current = true;
      try {
        const result = await detector.detect(video);
        if (
          !isMountedRef.current ||
          sessionSeq !== sessionSeqRef.current ||
          !activeRef.current
        ) {
          return;
        }

        const nextCondition = classifyFaceCondition(result.faceCount);
        if (pendingConditionRef.current === nextCondition) {
          pendingStreakRef.current += 1;
        } else {
          pendingConditionRef.current = nextCondition;
          pendingStreakRef.current = 1;
        }

        if (pendingStreakRef.current < Math.max(1, consecutiveSamplesThreshold)) {
          return;
        }

        setFaceCondition(nextCondition);
        const nowMs = Date.now();
        const isTabVisible = typeof document === 'undefined' || !document.hidden;
        const previousCondition = lastReportedConditionRef.current;

        if (previousCondition === nextCondition) {
          if (
            (nextCondition === 'NONE' || nextCondition === 'MULTIPLE') &&
            activeAnomalyTimingRef.current &&
            activeAnomalyTimingRef.current.condition === nextCondition &&
            isTabVisible &&
            sustainedHeartbeatIntervalMs > 0 &&
            nowMs - activeAnomalyTimingRef.current.lastEmittedAtMs >= sustainedHeartbeatIntervalMs
          ) {
            const elapsedMs = Math.max(0, nowMs - activeAnomalyTimingRef.current.startedAtMs);
            activeAnomalyTimingRef.current.lastEmittedAtMs = nowMs;
            const heartbeatMetadata: IntegrityEventMetadata = {
              face_count: result.faceCount,
              detector_backend: result.backend,
              duration_ms: elapsedMs,
            };
            if (result.confidence !== null) {
              heartbeatMetadata.confidence = result.confidence;
            }
            sendCameraEvent(
              targetAttemptId,
              mapConditionToEventType(nextCondition),
              heartbeatMetadata,
            );
          }
          return;
        }

        lastReportedConditionRef.current = nextCondition;
        const metadata: IntegrityEventMetadata = {
          face_count: result.faceCount,
          detector_backend: result.backend,
        };
        if (result.confidence !== null) {
          metadata.confidence = result.confidence;
        }

        if (nextCondition === 'ONE') {
          if (
            (previousCondition === 'NONE' || previousCondition === 'MULTIPLE') &&
            activeAnomalyTimingRef.current &&
            activeAnomalyTimingRef.current.condition === previousCondition &&
            isTabVisible
          ) {
            metadata.duration_ms = Math.max(
              0,
              nowMs - activeAnomalyTimingRef.current.startedAtMs,
            );
          }
          activeAnomalyTimingRef.current = null;
        } else {
          activeAnomalyTimingRef.current = isTabVisible
            ? {
                condition: nextCondition,
                startedAtMs: nowMs,
                lastEmittedAtMs: nowMs,
              }
            : null;
        }

        sendCameraEvent(targetAttemptId, mapConditionToEventType(nextCondition), metadata);
      } catch (detectErr) {
        const errName =
          detectErr && typeof detectErr === 'object' && 'name' in detectErr
            ? String((detectErr as { name?: unknown }).name)
            : '';
        if (errName === 'NotSupportedError') {
          const failedSeq = ++sessionSeqRef.current;
          teardownMediaResources();
          void probeCameraEnvironment().then((env) => {
            if (!isMountedRef.current || sessionSeqRef.current !== failedSeq) {
              return;
            }
            const code: CameraDiagnosticCode = 'DETECTOR_INITIALIZATION_FAILED';
            setInternalStatus('unavailable');
            setDiagnosticCode(code);
            setDiagnostics(buildCameraDiagnosticFailure(code, env, detectErr));
            setFaceCondition(null);
            setStatusDetail(CAMERA_DIAGNOSTIC_MESSAGES[code]);
          });
        }
        // Skip transient single-frame detector errors without destabilizing the attempt.
      } finally {
        detectInFlightRef.current = false;
      }
    },
    [consecutiveSamplesThreshold, sendCameraEvent, sustainedHeartbeatIntervalMs, teardownMediaResources],
  );

  const startCameraMonitoring = useCallback(async () => {
    if (!activeRef.current || (!preflightOnlyRef.current && !attemptIdRef.current)) {
      return;
    }

    const targetAttemptId = attemptIdRef.current;
    const sessionSeq = ++sessionSeqRef.current;
    teardownMediaResources();

    setInternalStatus('requesting');
    setDiagnosticCode(null);
    setDiagnostics(null);
    setFaceCondition(null);
    setStatusDetail('Waiting for camera permission...');

    if (!isCameraMediaSupported()) {
      const env = await probeCameraEnvironment();
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      const code: CameraDiagnosticCode = 'CAMERA_UNAVAILABLE';
      setInternalStatus('unavailable');
      setDiagnosticCode(code);
      setDiagnostics(buildCameraDiagnosticFailure(code, env));
      setFaceCondition(null);
      setStatusDetail(CAMERA_DIAGNOSTIC_MESSAGES[code]);
      return;
    }

    let acquiredStream: MediaStream;
    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
    } catch (err) {
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      const env = await probeCameraEnvironment();
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      const code = classifyCameraMediaError(err, env);
      const failureDiagnostics = buildCameraDiagnosticFailure(code, env, err);
      setDiagnosticCode(code);
      setDiagnostics(failureDiagnostics);
      setFaceCondition(null);
      setStatusDetail(CAMERA_DIAGNOSTIC_MESSAGES[code]);

      if (code === 'PERMISSION_DENIED') {
        setInternalStatus('denied');
        sendCameraEvent(targetAttemptId, 'CAMERA_PERMISSION_DENIED', {
          reason: 'Camera access was denied by browser or operating system.',
        });
      } else {
        setInternalStatus('unavailable');
      }
      return;
    }

    if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current || !activeRef.current) {
      for (const track of acquiredStream.getTracks()) {
        track.stop();
      }
      return;
    }

    let detector: FaceDetectorInstance;
    try {
      detector = await detectorFactory();
    } catch (detectorErr) {
      for (const track of acquiredStream.getTracks()) {
        track.stop();
      }
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      const env = await probeCameraEnvironment();
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      const code: CameraDiagnosticCode = 'DETECTOR_INITIALIZATION_FAILED';
      setInternalStatus('unavailable');
      setDiagnosticCode(code);
      setDiagnostics(buildCameraDiagnosticFailure(code, env, detectorErr));
      setFaceCondition(null);
      setStatusDetail(CAMERA_DIAGNOSTIC_MESSAGES[code]);
      return;
    }

    if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current || !activeRef.current) {
      for (const track of acquiredStream.getTracks()) {
        track.stop();
      }
      detector.close();
      return;
    }

    streamRef.current = acquiredStream;
    detectorRef.current = detector;

    const handleTrackEnded = () => {
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      sessionSeqRef.current += 1;
      teardownMediaResources();
      setInternalStatus('disconnected');
      setDiagnosticCode(null);
      setDiagnostics(null);
      setFaceCondition(null);
      setStatusDetail('Camera disconnected during the attempt. No images were uploaded.');
      if (activeRef.current) {
        sendCameraEvent(targetAttemptId, 'CAMERA_DISCONNECTED', {
          reason: 'Camera track ended unexpectedly.',
        });
      }
    };

    for (const track of acquiredStream.getVideoTracks()) {
      track.onended = handleTrackEnded;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = acquiredStream;
      if (typeof videoRef.current.play === 'function') {
        try {
          await videoRef.current.play();
        } catch {
          // Ignore autoplay promise rejections in headless/test environments.
        }
      }
    }

    setInternalStatus('active');
    setDiagnosticCode(null);
    setDiagnostics(null);
    setHasActivatedInSession(true);
    setStatusDetail('Processing frames locally in your browser. Zero images are uploaded or stored.');

    void runDetectionTick(sessionSeq, targetAttemptId);
    if (typeof window !== 'undefined') {
      intervalIdRef.current = window.setInterval(() => {
        void runDetectionTick(sessionSeq, targetAttemptId);
      }, detectionIntervalMs);
    }
  }, [detectorFactory, detectionIntervalMs, runDetectionTick, sendCameraEvent, teardownMediaResources]);

  const effectiveStatus: CameraMonitorStatus =
    !active || (!preflightOnly && !attemptId) ? 'off' : internalStatus;
  const effectiveDiagnosticCode: CameraDiagnosticCode | null =
    effectiveStatus === 'denied' || effectiveStatus === 'unavailable' ? diagnosticCode : null;
  const effectiveDiagnostics: CameraDiagnosticsInfo | null =
    effectiveDiagnosticCode !== null ? diagnostics : null;

  return {
    status: effectiveStatus,
    diagnosticCode: effectiveDiagnosticCode,
    diagnostics: effectiveDiagnostics,
    faceCondition: effectiveStatus === 'active' ? faceCondition : null,
    statusDetail: effectiveStatus === 'off' && !active ? null : statusDetail,
    hasActivatedInSession,
    videoRef,
    startCameraMonitoring,
    stopCameraMonitoring,
  };
}
