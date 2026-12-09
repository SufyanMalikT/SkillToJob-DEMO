import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { recordAttemptIntegrityEvent } from '../assessmentsApi';
import {
  createDefaultFaceDetector,
  isCameraMediaSupported,
  type FaceDetectorFactory,
  type FaceDetectorInstance,
} from '../integrity/faceDetectionEngine';
import type { IntegrityEventMetadata, IntegrityEventType } from '../types';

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
  detectorFactory?: FaceDetectorFactory;
}

const DEFAULT_DETECTION_INTERVAL_MS = 1500;
const DEFAULT_CONSECUTIVE_SAMPLES_THRESHOLD = 2;

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const name = 'name' in err ? String(err.name) : '';
  return name === 'NotAllowedError' || name === 'PermissionDeniedError';
}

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
  detectorFactory = createDefaultFaceDetector,
}: UseCameraIntegrityMonitorOptions): CameraMonitoringController {
  const [internalStatus, setInternalStatus] = useState<CameraMonitorStatus>('off');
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

  useEffect(() => {
    activeRef.current = active;
    attemptIdRef.current = attemptId;
    preflightOnlyRef.current = preflightOnly;
  }, [active, attemptId, preflightOnly]);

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
  }, []);

  const stopCameraMonitoring = useCallback(() => {
    sessionSeqRef.current += 1;
    teardownMediaResources();
    if (isMountedRef.current) {
      setInternalStatus('off');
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
        if (lastReportedConditionRef.current === nextCondition) {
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
        sendCameraEvent(targetAttemptId, mapConditionToEventType(nextCondition), metadata);
      } catch {
        // Skip single-frame detector errors without destabilizing the attempt.
      } finally {
        detectInFlightRef.current = false;
      }
    },
    [consecutiveSamplesThreshold, sendCameraEvent],
  );

  const startCameraMonitoring = useCallback(async () => {
    if (!activeRef.current || (!preflightOnlyRef.current && !attemptIdRef.current)) {
      return;
    }

    const targetAttemptId = attemptIdRef.current;
    const sessionSeq = ++sessionSeqRef.current;
    teardownMediaResources();

    if (!isCameraMediaSupported()) {
      setInternalStatus('unavailable');
      setFaceCondition(null);
      setStatusDetail('Camera capture is not supported in this browser.');
      return;
    }

    setInternalStatus('requesting');
    setFaceCondition(null);
    setStatusDetail('Waiting for camera permission...');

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
      if (isPermissionDeniedError(err)) {
        setInternalStatus('denied');
        setStatusDetail(
          'Camera permission was denied. Check your browser camera permissions and try again. Denial is never treated as misconduct.',
        );
        sendCameraEvent(targetAttemptId, 'CAMERA_PERMISSION_DENIED', {
          reason: 'Browser camera permission denied by user.',
        });
      } else {
        setInternalStatus('unavailable');
        setStatusDetail('No working camera device is available on this system.');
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
    } catch {
      for (const track of acquiredStream.getTracks()) {
        track.stop();
      }
      if (!isMountedRef.current || sessionSeq !== sessionSeqRef.current) {
        return;
      }
      setInternalStatus('unavailable');
      setFaceCondition(null);
      setStatusDetail(
        'Local face detection could not initialize in this browser. Screen monitoring remains active.',
      );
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

  return {
    status: effectiveStatus,
    faceCondition: effectiveStatus === 'active' ? faceCondition : null,
    statusDetail: effectiveStatus === 'off' && !active ? null : statusDetail,
    hasActivatedInSession,
    videoRef,
    startCameraMonitoring,
    stopCameraMonitoring,
  };
}
