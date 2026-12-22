import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  BROWSER_INTERRUPTION_REVIEW_POLICY,
  ensureIntegrityReviewForAttempt,
  evaluateCameraIntelligencePolicy,
  expireStaleAttempts,
  getIntegrityEventsForAttempt,
  nowIso,
  recordIntegrityEvent,
  resolveCameraPolicy,
  store,
  summarizeAttemptIntegrityEvents,
  type AttemptIntegrityEventRecord,
  type IntegrityEventCategory,
  type IntegrityEventMetadata,
  type IntegrityEventType,
  type IntegrityReviewSummary,
} from './store.ts';

const MAX_EVENT_BODY_BYTES = 4096;
const MAX_REASON_LENGTH = 200;
const MAX_DURATION_MS = BROWSER_INTERRUPTION_REVIEW_POLICY.maxDurationMs;
const MAX_FACE_COUNT = 50;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_EVENTS_PER_WINDOW = 30;
const MAX_EVENTS_PER_ATTEMPT = 500;

const BROWSER_EVENT_TYPES = new Set<IntegrityEventType>([
  'TAB_HIDDEN',
  'TAB_VISIBLE',
  'WINDOW_BLUR',
  'WINDOW_FOCUS',
]);

const CAMERA_EVENT_TYPES = new Set<IntegrityEventType>([
  'FACE_NOT_DETECTED',
  'MULTIPLE_FACES_DETECTED',
  'FACE_DETECTED',
  'CAMERA_PERMISSION_DENIED',
  'CAMERA_DISCONNECTED',
]);

const ALLOWED_METADATA_KEYS = new Set<string>([
  'duration_ms',
  'confidence',
  'face_count',
  'reason',
  'detector_backend',
]);

const ALLOWED_DETECTOR_BACKENDS = new Set(['mediapipe', 'native', 'unavailable']);

function resolveEventCategory(eventType: IntegrityEventType): IntegrityEventCategory | null {
  if (BROWSER_EVENT_TYPES.has(eventType)) {
    return 'BROWSER';
  }
  if (CAMERA_EVENT_TYPES.has(eventType)) {
    return 'CAMERA';
  }
  return null;
}

function validateAndNormalizeMetadata(rawMetadata: unknown): {
  metadata?: IntegrityEventMetadata;
  error?: string;
} {
  if (rawMetadata === undefined || rawMetadata === null) {
    return { metadata: {} };
  }
  if (typeof rawMetadata !== 'object' || Array.isArray(rawMetadata)) {
    return { error: 'metadata must be a JSON object when provided.' };
  }

  const record = rawMetadata as Record<string, unknown>;
  const keys = Object.keys(record);
  for (const key of keys) {
    if (!ALLOWED_METADATA_KEYS.has(key)) {
      return { error: `Unsupported metadata field: ${key}.` };
    }
  }

  const normalized: IntegrityEventMetadata = {};

  if (record.duration_ms !== undefined) {
    const val = record.duration_ms;
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > MAX_DURATION_MS) {
      return {
        error: `metadata.duration_ms must be a finite number between 0 and ${MAX_DURATION_MS}.`,
      };
    }
    normalized.duration_ms = Math.round(val);
  }

  if (record.confidence !== undefined) {
    const val = record.confidence;
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 1) {
      return { error: 'metadata.confidence must be a finite number between 0 and 1.' };
    }
    normalized.confidence = Number(val.toFixed(4));
  }

  if (record.face_count !== undefined) {
    const val = record.face_count;
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > MAX_FACE_COUNT) {
      return {
        error: `metadata.face_count must be an integer between 0 and ${MAX_FACE_COUNT}.`,
      };
    }
    normalized.face_count = val;
  }

  if (record.reason !== undefined) {
    if (typeof record.reason !== 'string') {
      return { error: 'metadata.reason must be a string.' };
    }
    const cleaned = record.reason.trim();
    if (cleaned.length > MAX_REASON_LENGTH) {
      return { error: `metadata.reason cannot exceed ${MAX_REASON_LENGTH} characters.` };
    }
    if (/data:image\/|;base64,/i.test(cleaned)) {
      return { error: 'Image or binary payloads are not permitted in integrity event metadata.' };
    }
    if (cleaned) {
      normalized.reason = cleaned;
    }
  }

  if (record.detector_backend !== undefined) {
    if (
      typeof record.detector_backend !== 'string' ||
      !ALLOWED_DETECTOR_BACKENDS.has(record.detector_backend)
    ) {
      return { error: 'metadata.detector_backend must be one of mediapipe, native, or unavailable.' };
    }
    normalized.detector_backend = record.detector_backend as IntegrityEventMetadata['detector_backend'];
  }

  return { metadata: normalized };
}

function computeAttemptMaxDurationMs(attempt: {
  started_at: string;
  expires_at: string;
}): number | null {
  const startedMs = Date.parse(attempt.started_at);
  const expiresMs = Date.parse(attempt.expires_at);
  if (Number.isNaN(startedMs) || Number.isNaN(expiresMs) || expiresMs <= startedMs) {
    return null;
  }
  return expiresMs - startedMs;
}

function formatDurationLabel(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

function evaluateBrowserInterruptionPolicy(summary: IntegrityReviewSummary): {
  triggered: boolean;
  triggerReason: string | null;
} {
  const { minInterruptionCount, minReportedHiddenDurationMs } = BROWSER_INTERRUPTION_REVIEW_POLICY;
  const countTriggered = summary.browser_interruption_count >= minInterruptionCount;
  const durationTriggered =
    summary.reported_hidden_duration_ms !== null &&
    summary.reported_hidden_duration_ms >= minReportedHiddenDurationMs;

  if (!countTriggered && !durationTriggered) {
    return { triggered: false, triggerReason: null };
  }

  if (countTriggered && durationTriggered && summary.reported_hidden_duration_ms !== null) {
    return {
      triggered: true,
      triggerReason: `Client reported ${summary.browser_interruption_count} browser interruption events and ${formatDurationLabel(summary.reported_hidden_duration_ms)} estimated hidden tab duration (threshold: ${minInterruptionCount} interruptions or ${formatDurationLabel(minReportedHiddenDurationMs)}).`,
    };
  }

  if (countTriggered) {
    return {
      triggered: true,
      triggerReason: `Client reported ${summary.browser_interruption_count} browser interruption events during the attempt (threshold: ${minInterruptionCount}).`,
    };
  }

  return {
    triggered: true,
    triggerReason: `Client reported ${formatDurationLabel(summary.reported_hidden_duration_ms ?? 0)} estimated hidden tab duration during the attempt (threshold: ${formatDurationLabel(minReportedHiddenDurationMs)}).`,
  };
}

function serializeIntegrityEvent(event: AttemptIntegrityEventRecord) {
  return {
    id: event.id,
    attempt_id: event.attempt_id,
    category: event.category,
    event_type: event.event_type,
    recorded_at: event.recorded_at,
    metadata: { ...event.metadata },
    trust_level: event.trust_level,
  };
}

export const integrityRouter = Router();

integrityRouter.post(
  '/attempts/:attemptId/integrity-events/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_EVENT_BODY_BYTES) {
        res.status(413).json({
          detail: `Integrity event payload exceeds the ${MAX_EVENT_BODY_BYTES}-byte limit.`,
        });
        return;
      }
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const serializedSize = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    if (serializedSize > MAX_EVENT_BODY_BYTES) {
      res.status(413).json({
        detail: `Integrity event payload exceeds the ${MAX_EVENT_BODY_BYTES}-byte limit.`,
      });
      return;
    }

    const candidateId = req.user!.id;
    const attemptId = String(req.params.attemptId);
    const attempt = store.attempts.get(attemptId);
    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    expireStaleAttempts(candidateId, attempt.assessmentId);

    const assessment = store.assessments.get(attempt.assessmentId);
    if (!assessment || assessment.status !== 'PUBLISHED') {
      if (attempt.status === 'IN_PROGRESS') {
        attempt.status = 'EXPIRED';
        attempt.updated_at = nowIso();
      }
      res.status(400).json({
        detail: 'This assessment has been archived and can no longer record integrity events.',
      });
      return;
    }

    if (attempt.status === 'SUBMITTED') {
      res.status(400).json({
        detail: 'This attempt has already been submitted and can no longer record integrity events.',
      });
      return;
    }

    if (attempt.status !== 'IN_PROGRESS' || Date.parse(attempt.expires_at) <= Date.now()) {
      if (attempt.status === 'IN_PROGRESS') {
        attempt.status = 'EXPIRED';
        attempt.updated_at = nowIso();
      }
      res.status(400).json({
        detail: 'This attempt has expired and can no longer record integrity events.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawEventType = typeof body.event_type === 'string' ? body.event_type.trim() : '';
    const category = resolveEventCategory(rawEventType as IntegrityEventType);
    if (!category) {
      res.status(400).json({ event_type: ['Unsupported integrity event type.'] });
      return;
    }

    if (body.category !== undefined) {
      const providedCategory = typeof body.category === 'string' ? body.category.trim() : '';
      if (providedCategory !== category) {
        res.status(400).json({
          category: [`Event type ${rawEventType} belongs to category ${category}.`],
        });
        return;
      }
    }

    const metadataCheck = validateAndNormalizeMetadata(body.metadata);
    if (metadataCheck.error) {
      res.status(400).json({ metadata: [metadataCheck.error] });
      return;
    }

    const nowMs = Date.now();
    const existingAttemptEvents = getIntegrityEventsForAttempt(attempt.id);
    const totalForAttempt = existingAttemptEvents.length;
    let recentForAttempt = 0;
    for (const existing of existingAttemptEvents) {
      if (nowMs - Date.parse(existing.recorded_at) <= RATE_LIMIT_WINDOW_MS) {
        recentForAttempt += 1;
      }
    }

    if (totalForAttempt >= MAX_EVENTS_PER_ATTEMPT || recentForAttempt >= MAX_EVENTS_PER_WINDOW) {
      res.status(429).json({
        detail: 'Integrity event rate limit exceeded for this attempt.',
      });
      return;
    }

    const recordedAt = nowIso();
    const attemptMaxDurationMs = computeAttemptMaxDurationMs(attempt);
    const normalizedMetadata: IntegrityEventMetadata = { ...(metadataCheck.metadata ?? {}) };
    if (
      normalizedMetadata.duration_ms !== undefined &&
      attemptMaxDurationMs !== null &&
      normalizedMetadata.duration_ms > attemptMaxDurationMs
    ) {
      normalizedMetadata.duration_ms = attemptMaxDurationMs;
    }

    const effectiveCameraPolicy = resolveCameraPolicy(
      attempt.camera_policy ?? assessment.camera_policy,
    );
    const cameraDisconnectTriggered =
      effectiveCameraPolicy === 'REQUIRED' && rawEventType === 'CAMERA_DISCONNECTED';
    if (cameraDisconnectTriggered) {
      attempt.integrity_review_required = true;
      if (!attempt.camera_interrupted_at) {
        attempt.camera_interrupted_at = recordedAt;
      }
      attempt.updated_at = recordedAt;
    }

    const record: AttemptIntegrityEventRecord = {
      id: randomUUID(),
      attempt_id: attempt.id,
      assessment_id: attempt.assessmentId,
      candidate_id: candidateId,
      category,
      event_type: rawEventType as IntegrityEventType,
      recorded_at: recordedAt,
      metadata: normalizedMetadata,
      trust_level: 'CLIENT_OBSERVATION',
    };

    recordIntegrityEvent(record);

    const updatedEvents = getIntegrityEventsForAttempt(attempt.id);
    const updatedSummary = summarizeAttemptIntegrityEvents(
      updatedEvents,
      attempt.camera_interrupted_at ?? null,
      null,
      {
        maxAttemptDurationMs: attemptMaxDurationMs,
        cameraPolicy: effectiveCameraPolicy,
        attemptStatus: attempt.status,
      },
    );
    const browserPolicy = evaluateBrowserInterruptionPolicy(updatedSummary);
    const cameraPolicyEval = updatedSummary.camera_intelligence_summary
      ? evaluateCameraIntelligencePolicy(
          updatedSummary.camera_intelligence_summary,
          effectiveCameraPolicy,
        )
      : {
          triggered: false,
          absenceTriggered: false,
          multipleFacesTriggered: false,
          disconnectTriggered: false,
          triggerReason: null,
        };

    if (
      (browserPolicy.triggered || cameraPolicyEval.triggered) &&
      !attempt.integrity_review_required
    ) {
      attempt.integrity_review_required = true;
      attempt.updated_at = recordedAt;
    }

    if (attempt.integrity_review_required) {
      const reasonParts: string[] = [];
      if (cameraDisconnectTriggered) {
        reasonParts.push(
          'Unexpected camera disconnection recorded during a camera-required assessment.',
        );
      }
      if (cameraPolicyEval.triggerReason) {
        reasonParts.push(cameraPolicyEval.triggerReason);
      }
      if (browserPolicy.triggerReason) {
        reasonParts.push(browserPolicy.triggerReason);
      }
      const triggerReason = reasonParts.length > 0 ? reasonParts.join(' ') : undefined;

      ensureIntegrityReviewForAttempt(attempt, {
        triggerReason,
        recordedAt,
        maxAttemptDurationMs: attemptMaxDurationMs,
      });
    }

    res.status(201).json({
      ...serializeIntegrityEvent(record),
      integrity_review_required: Boolean(attempt.integrity_review_required),
    });
  },
);
