import type {
  AttemptIntegrityEventRecord,
  AttemptStatus,
  CameraPolicy,
  IntegrityEventType,
} from './store.ts';

export type CameraPatternType =
  | 'SUSTAINED_FACE_ABSENCE'
  | 'REPEATED_MULTIPLE_FACES'
  | 'SUSTAINED_MULTIPLE_FACES'
  | 'CAMERA_DISCONNECTED';

export type CameraActivePattern = 'FACE_ABSENCE' | 'MULTIPLE_FACES' | null;

export interface CameraIntelligencePolicy {
  /** Minimum measured absence duration (ms) to qualify FACE_NOT_DETECTED for human review. */
  minSustainedAbsenceDurationMs: number;
  /** Minimum consecutive non-duplicate FACE_NOT_DETECTED observations to qualify for human review. */
  minConsecutiveAbsenceObservations: number;
  /** Cooldown window (ms) for collapsing rapid duplicate identical camera observations. */
  duplicateEventWindowMs: number;
  /** Maximum inter-observation gap (ms) considered continuous camera sampling without explicit duration_ms. */
  maxReliableTimestampGapMs: number;
  /** Minimum non-duplicate MULTIPLE_FACES_DETECTED observations in an attempt to qualify for human review. */
  minMultipleFaceObservations: number;
  /** Minimum consecutive non-duplicate MULTIPLE_FACES_DETECTED observations to qualify for human review. */
  minConsecutiveMultipleFaceObservations: number;
  /** Minimum measured multiple-face duration (ms) to qualify for human review. */
  minSustainedMultipleFaceDurationMs: number;
  /** Hard upper bound (ms) accepted for client-reported camera duration metadata. */
  maxDurationMs: number;
  /** Whether sustained face absence requires assessment camera_policy === 'REQUIRED' to trigger review. */
  requireCameraPolicyForAbsenceTrigger: boolean;
  /** Whether multiple-face patterns require assessment camera_policy === 'REQUIRED' to trigger review. */
  requireCameraPolicyForMultipleFacesTrigger: boolean;
}

export const CAMERA_INTELLIGENCE_REVIEW_POLICY: Readonly<CameraIntelligencePolicy> = {
  minSustainedAbsenceDurationMs: 30_000,
  minConsecutiveAbsenceObservations: 3,
  duplicateEventWindowMs: 1_000,
  maxReliableTimestampGapMs: 120_000,
  minMultipleFaceObservations: 3,
  minConsecutiveMultipleFaceObservations: 3,
  minSustainedMultipleFaceDurationMs: 15_000,
  maxDurationMs: 24 * 60 * 60 * 1000,
  requireCameraPolicyForAbsenceTrigger: true,
  requireCameraPolicyForMultipleFacesTrigger: false,
} as const;

export interface CameraPatternStats {
  observation_count: number;
  max_consecutive_observations: number;
  current_consecutive_observations: number;
  episode_count: number;
  measured_duration_ms: number | null;
  duration_is_estimated: true;
  unknown_duration_episodes: number;
  first_observed_at: string | null;
  latest_observed_at: string | null;
  recovered_at: string | null;
  recovered: boolean;
  threshold_met: boolean;
}

export interface CameraMultipleFacesStats extends CameraPatternStats {
  max_face_count_observed: number | null;
}

export interface CameraIntelligenceSummary {
  detected_patterns: CameraPatternType[];
  active_pattern: CameraActivePattern;
  face_absence: CameraPatternStats;
  multiple_faces: CameraMultipleFacesStats;
  deduplicated_duplicates_count: number;
  policy_thresholds: {
    min_sustained_absence_duration_ms: number;
    min_consecutive_absence_observations: number;
    min_multiple_face_observations: number;
    min_consecutive_multiple_face_observations: number;
    min_sustained_multiple_face_duration_ms: number;
    duplicate_event_window_ms: number;
  };
  trigger_reason: string | null;
  trust_level: 'CLIENT_OBSERVATION';
}

export interface CameraIntelligencePolicyEvaluation {
  triggered: boolean;
  absenceTriggered: boolean;
  multipleFacesTriggered: boolean;
  disconnectTriggered: boolean;
  triggerReason: string | null;
}

export function validateCameraIntelligencePolicy(
  policy: Partial<CameraIntelligencePolicy> | null | undefined,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
    return { valid: false, errors: ['Camera intelligence policy must be an object.'] };
  }

  const positiveIntFields: Array<keyof CameraIntelligencePolicy> = [
    'minSustainedAbsenceDurationMs',
    'minConsecutiveAbsenceObservations',
    'maxReliableTimestampGapMs',
    'minMultipleFaceObservations',
    'minConsecutiveMultipleFaceObservations',
    'minSustainedMultipleFaceDurationMs',
    'maxDurationMs',
  ];

  for (const field of positiveIntFields) {
    const value = policy[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 1) {
      errors.push(`${String(field)} must be a positive integer.`);
    }
  }

  if (
    typeof policy.duplicateEventWindowMs !== 'number' ||
    !Number.isFinite(policy.duplicateEventWindowMs) ||
    !Number.isInteger(policy.duplicateEventWindowMs) ||
    policy.duplicateEventWindowMs < 0
  ) {
    errors.push('duplicateEventWindowMs must be a non-negative integer.');
  }

  if (
    typeof policy.maxDurationMs === 'number' &&
    typeof policy.minSustainedAbsenceDurationMs === 'number' &&
    policy.minSustainedAbsenceDurationMs > policy.maxDurationMs
  ) {
    errors.push('minSustainedAbsenceDurationMs cannot exceed maxDurationMs.');
  }

  if (
    typeof policy.maxDurationMs === 'number' &&
    typeof policy.minSustainedMultipleFaceDurationMs === 'number' &&
    policy.minSustainedMultipleFaceDurationMs > policy.maxDurationMs
  ) {
    errors.push('minSustainedMultipleFaceDurationMs cannot exceed maxDurationMs.');
  }

  if (
    typeof policy.minMultipleFaceObservations === 'number' &&
    typeof policy.minConsecutiveMultipleFaceObservations === 'number' &&
    policy.minConsecutiveMultipleFaceObservations > policy.minMultipleFaceObservations
  ) {
    errors.push(
      'minConsecutiveMultipleFaceObservations cannot exceed minMultipleFaceObservations.',
    );
  }

  if (typeof policy.requireCameraPolicyForAbsenceTrigger !== 'boolean') {
    errors.push('requireCameraPolicyForAbsenceTrigger must be a boolean.');
  }

  if (typeof policy.requireCameraPolicyForMultipleFacesTrigger !== 'boolean') {
    errors.push('requireCameraPolicyForMultipleFacesTrigger must be a boolean.');
  }

  return { valid: errors.length === 0, errors };
}

function sortEventsChronologically(
  events: AttemptIntegrityEventRecord[],
): AttemptIntegrityEventRecord[] {
  return [...events].sort((a, b) => {
    const timeA = Date.parse(a.recorded_at);
    const timeB = Date.parse(b.recorded_at);
    const aValid = !Number.isNaN(timeA);
    const bValid = !Number.isNaN(timeB);
    if (aValid && bValid && timeA !== timeB) {
      return timeA - timeB;
    }
    if (aValid !== bValid) {
      return aValid ? -1 : 1;
    }
    return a.recorded_at.localeCompare(b.recorded_at) || a.id.localeCompare(b.id);
  });
}

function parseValidatedDurationMs(
  rawDuration: unknown,
  effectiveMaxDurationMs: number,
): number | null {
  if (typeof rawDuration !== 'number' || !Number.isFinite(rawDuration) || rawDuration < 0) {
    return null;
  }
  return Math.min(Math.round(rawDuration), effectiveMaxDurationMs);
}

interface ActiveEpisodeState {
  pattern: 'FACE_ABSENCE' | 'MULTIPLE_FACES';
  startedAtIso: string;
  startedAtMs: number;
  lastObsAtMs: number;
  lastObsReportedDurationMs: number | null;
  observationCount: number;
  maxExplicitDurationMs: number | null;
  timestampSpanReliable: boolean;
}

export function analyzeCameraIntelligence(
  events: AttemptIntegrityEventRecord[],
  options?: {
    cameraPolicy?: CameraPolicy;
    attemptStatus?: AttemptStatus | null;
    maxAttemptDurationMs?: number | null;
    policy?: CameraIntelligencePolicy;
  },
): CameraIntelligenceSummary {
  const policy = options?.policy ?? CAMERA_INTELLIGENCE_REVIEW_POLICY;
  const cameraPolicy = options?.cameraPolicy ?? 'OPTIONAL';
  const attemptStatus = options?.attemptStatus ?? null;
  const rawMaxAttemptDuration = options?.maxAttemptDurationMs ?? null;
  const effectiveMaxDurationMs =
    rawMaxAttemptDuration !== null &&
    Number.isFinite(rawMaxAttemptDuration) &&
    rawMaxAttemptDuration > 0
      ? Math.min(policy.maxDurationMs, Math.round(rawMaxAttemptDuration))
      : policy.maxDurationMs;

  const sortedEvents = sortEventsChronologically(events);

  let absenceObsCount = 0;
  let absenceMaxConsecutive = 0;
  let absenceCurrentConsecutive = 0;
  let absenceEpisodeCount = 0;
  let absenceDurationSum = 0;
  let absenceReliableDurationEpisodes = 0;
  let absenceUnknownDurationEpisodes = 0;
  let absenceFirstAt: string | null = null;
  let absenceLatestAt: string | null = null;
  let absenceRecoveredAt: string | null = null;
  let absenceRecovered = false;

  let multiObsCount = 0;
  let multiMaxConsecutive = 0;
  let multiCurrentConsecutive = 0;
  let multiEpisodeCount = 0;
  let multiDurationSum = 0;
  let multiReliableDurationEpisodes = 0;
  let multiUnknownDurationEpisodes = 0;
  let multiMaxFaceCount: number | null = null;
  let multiFirstAt: string | null = null;
  let multiLatestAt: string | null = null;
  let multiRecoveredAt: string | null = null;
  let multiRecovered = false;

  let disconnectCount = 0;
  let deduplicatedDuplicatesCount = 0;
  let activeEpisode: ActiveEpisodeState | null = null;

  const closeActiveEpisode = (
    reason: 'RECOVERY' | 'SWITCH' | 'INTERRUPTED',
    closingEvent?: AttemptIntegrityEventRecord,
  ) => {
    if (!activeEpisode) {
      return;
    }

    let recoveryExplicitDuration: number | null = null;
    if (reason === 'RECOVERY' && closingEvent) {
      recoveryExplicitDuration = parseValidatedDurationMs(
        closingEvent.metadata?.duration_ms,
        effectiveMaxDurationMs,
      );
    }

    let episodeMeasuredDuration: number | null = activeEpisode.maxExplicitDurationMs;
    if (recoveryExplicitDuration !== null) {
      episodeMeasuredDuration =
        episodeMeasuredDuration === null
          ? recoveryExplicitDuration
          : Math.max(episodeMeasuredDuration, recoveryExplicitDuration);
    }

    // Only derive timestamp span when >= 2 deduplicated observations occurred continuously
    // within reliable polling bounds without intervening disconnect or browser suspension.
    if (
      episodeMeasuredDuration === null &&
      activeEpisode.timestampSpanReliable &&
      activeEpisode.observationCount >= 2 &&
      !Number.isNaN(activeEpisode.startedAtMs) &&
      !Number.isNaN(activeEpisode.lastObsAtMs) &&
      activeEpisode.lastObsAtMs > activeEpisode.startedAtMs
    ) {
      episodeMeasuredDuration = Math.min(
        activeEpisode.lastObsAtMs - activeEpisode.startedAtMs,
        effectiveMaxDurationMs,
      );
    }

    if (activeEpisode.pattern === 'FACE_ABSENCE') {
      if (episodeMeasuredDuration !== null) {
        absenceDurationSum += episodeMeasuredDuration;
        absenceReliableDurationEpisodes += 1;
      } else {
        absenceUnknownDurationEpisodes += 1;
      }
      if (reason === 'RECOVERY' && closingEvent) {
        absenceRecovered = true;
        absenceRecoveredAt = closingEvent.recorded_at;
      }
      absenceCurrentConsecutive = 0;
    } else {
      if (episodeMeasuredDuration !== null) {
        multiDurationSum += episodeMeasuredDuration;
        multiReliableDurationEpisodes += 1;
      } else {
        multiUnknownDurationEpisodes += 1;
      }
      if (reason === 'RECOVERY' && closingEvent) {
        multiRecovered = true;
        multiRecoveredAt = closingEvent.recorded_at;
      }
      multiCurrentConsecutive = 0;
    }

    activeEpisode = null;
  };

  for (const ev of sortedEvents) {
    const eventTimeMs = Date.parse(ev.recorded_at);
    const eventDurationMs = parseValidatedDurationMs(
      ev.metadata?.duration_ms,
      effectiveMaxDurationMs,
    );

    if (ev.event_type === 'FACE_NOT_DETECTED') {
      if (activeEpisode && activeEpisode.pattern !== 'FACE_ABSENCE') {
        closeActiveEpisode('SWITCH', ev);
      }

      if (!activeEpisode) {
        absenceEpisodeCount += 1;
        absenceObsCount += 1;
        absenceCurrentConsecutive = 1;
        absenceMaxConsecutive = Math.max(absenceMaxConsecutive, absenceCurrentConsecutive);
        if (!absenceFirstAt) absenceFirstAt = ev.recorded_at;
        absenceLatestAt = ev.recorded_at;
        absenceRecovered = false;
        activeEpisode = {
          pattern: 'FACE_ABSENCE',
          startedAtIso: ev.recorded_at,
          startedAtMs: eventTimeMs,
          lastObsAtMs: eventTimeMs,
          lastObsReportedDurationMs: eventDurationMs,
          observationCount: 1,
          maxExplicitDurationMs: eventDurationMs,
          timestampSpanReliable: !Number.isNaN(eventTimeMs),
        };
        continue;
      }

      const timeDiff =
        !Number.isNaN(eventTimeMs) && !Number.isNaN(activeEpisode.lastObsAtMs)
          ? eventTimeMs - activeEpisode.lastObsAtMs
          : null;
      const hasDurationProgression =
        eventDurationMs !== null &&
        (activeEpisode.lastObsReportedDurationMs === null ||
          eventDurationMs > activeEpisode.lastObsReportedDurationMs);
      const isRapidDuplicate =
        timeDiff !== null &&
        timeDiff >= 0 &&
        timeDiff < policy.duplicateEventWindowMs &&
        !hasDurationProgression;

      if (isRapidDuplicate) {
        deduplicatedDuplicatesCount += 1;
        continue;
      }

      absenceObsCount += 1;
      absenceCurrentConsecutive += 1;
      absenceMaxConsecutive = Math.max(absenceMaxConsecutive, absenceCurrentConsecutive);
      absenceLatestAt = ev.recorded_at;
      absenceRecovered = false;

      if (
        timeDiff === null ||
        timeDiff < 0 ||
        timeDiff > policy.maxReliableTimestampGapMs
      ) {
        activeEpisode.timestampSpanReliable = false;
      }
      if (!Number.isNaN(eventTimeMs)) {
        activeEpisode.lastObsAtMs = eventTimeMs;
      }
      activeEpisode.observationCount += 1;
      if (eventDurationMs !== null) {
        activeEpisode.lastObsReportedDurationMs = eventDurationMs;
        activeEpisode.maxExplicitDurationMs =
          activeEpisode.maxExplicitDurationMs === null
            ? eventDurationMs
            : Math.max(activeEpisode.maxExplicitDurationMs, eventDurationMs);
      }
      continue;
    }

    if (ev.event_type === 'MULTIPLE_FACES_DETECTED') {
      if (
        typeof ev.metadata?.face_count === 'number' &&
        Number.isFinite(ev.metadata.face_count) &&
        ev.metadata.face_count >= 2
      ) {
        const roundedFaceCount = Math.round(ev.metadata.face_count);
        multiMaxFaceCount =
          multiMaxFaceCount === null
            ? roundedFaceCount
            : Math.max(multiMaxFaceCount, roundedFaceCount);
      }

      if (activeEpisode && activeEpisode.pattern !== 'MULTIPLE_FACES') {
        closeActiveEpisode('SWITCH', ev);
      }

      if (!activeEpisode) {
        multiEpisodeCount += 1;
        multiObsCount += 1;
        multiCurrentConsecutive = 1;
        multiMaxConsecutive = Math.max(multiMaxConsecutive, multiCurrentConsecutive);
        if (!multiFirstAt) multiFirstAt = ev.recorded_at;
        multiLatestAt = ev.recorded_at;
        multiRecovered = false;
        activeEpisode = {
          pattern: 'MULTIPLE_FACES',
          startedAtIso: ev.recorded_at,
          startedAtMs: eventTimeMs,
          lastObsAtMs: eventTimeMs,
          lastObsReportedDurationMs: eventDurationMs,
          observationCount: 1,
          maxExplicitDurationMs: eventDurationMs,
          timestampSpanReliable: !Number.isNaN(eventTimeMs),
        };
        continue;
      }

      const timeDiff =
        !Number.isNaN(eventTimeMs) && !Number.isNaN(activeEpisode.lastObsAtMs)
          ? eventTimeMs - activeEpisode.lastObsAtMs
          : null;
      const hasDurationProgression =
        eventDurationMs !== null &&
        (activeEpisode.lastObsReportedDurationMs === null ||
          eventDurationMs > activeEpisode.lastObsReportedDurationMs);
      const isRapidDuplicate =
        timeDiff !== null &&
        timeDiff >= 0 &&
        timeDiff < policy.duplicateEventWindowMs &&
        !hasDurationProgression;

      if (isRapidDuplicate) {
        deduplicatedDuplicatesCount += 1;
        continue;
      }

      multiObsCount += 1;
      multiCurrentConsecutive += 1;
      multiMaxConsecutive = Math.max(multiMaxConsecutive, multiCurrentConsecutive);
      multiLatestAt = ev.recorded_at;
      multiRecovered = false;

      if (
        timeDiff === null ||
        timeDiff < 0 ||
        timeDiff > policy.maxReliableTimestampGapMs
      ) {
        activeEpisode.timestampSpanReliable = false;
      }
      if (!Number.isNaN(eventTimeMs)) {
        activeEpisode.lastObsAtMs = eventTimeMs;
      }
      activeEpisode.observationCount += 1;
      if (eventDurationMs !== null) {
        activeEpisode.lastObsReportedDurationMs = eventDurationMs;
        activeEpisode.maxExplicitDurationMs =
          activeEpisode.maxExplicitDurationMs === null
            ? eventDurationMs
            : Math.max(activeEpisode.maxExplicitDurationMs, eventDurationMs);
      }
      continue;
    }

    if (ev.event_type === 'FACE_DETECTED') {
      if (activeEpisode) {
        closeActiveEpisode('RECOVERY', ev);
      }
      continue;
    }

    if (
      ev.event_type === 'CAMERA_DISCONNECTED' ||
      ev.event_type === 'CAMERA_PERMISSION_DENIED' ||
      ev.event_type === 'TAB_HIDDEN' ||
      ev.event_type === 'WINDOW_BLUR'
    ) {
      if (ev.event_type === 'CAMERA_DISCONNECTED') {
        disconnectCount += 1;
      }
      if (activeEpisode) {
        closeActiveEpisode('INTERRUPTED', ev);
      }
    }
  }

  // Evaluate any still-open episode at read time without fabricating end timestamps.
  let openAbsenceDuration: number | null = null;
  let openAbsenceUnknown = 0;
  let openMultiDuration: number | null = null;
  let openMultiUnknown = 0;
  let unresolvedActivePattern: CameraActivePattern = activeEpisode ? activeEpisode.pattern : null;

  if (activeEpisode) {
    let epDuration = activeEpisode.maxExplicitDurationMs;
    if (
      epDuration === null &&
      activeEpisode.timestampSpanReliable &&
      activeEpisode.observationCount >= 2 &&
      !Number.isNaN(activeEpisode.startedAtMs) &&
      !Number.isNaN(activeEpisode.lastObsAtMs) &&
      activeEpisode.lastObsAtMs > activeEpisode.startedAtMs
    ) {
      epDuration = Math.min(
        activeEpisode.lastObsAtMs - activeEpisode.startedAtMs,
        effectiveMaxDurationMs,
      );
    }

    if (activeEpisode.pattern === 'FACE_ABSENCE') {
      if (epDuration !== null) {
        openAbsenceDuration = epDuration;
      } else {
        openAbsenceUnknown = 1;
      }
    } else {
      if (epDuration !== null) {
        openMultiDuration = epDuration;
      } else {
        openMultiUnknown = 1;
      }
    }

    if (attemptStatus === 'SUBMITTED' || attemptStatus === 'EXPIRED') {
      unresolvedActivePattern = null;
    }
  }

  const totalMeasuredAbsenceDuration =
    absenceReliableDurationEpisodes > 0 || openAbsenceDuration !== null
      ? Math.min(absenceDurationSum + (openAbsenceDuration ?? 0), effectiveMaxDurationMs)
      : null;

  const totalMeasuredMultiDuration =
    multiReliableDurationEpisodes > 0 || openMultiDuration !== null
      ? Math.min(multiDurationSum + (openMultiDuration ?? 0), effectiveMaxDurationMs)
      : null;

  const absenceThresholdMet =
    (!policy.requireCameraPolicyForAbsenceTrigger || cameraPolicy === 'REQUIRED') &&
    ((totalMeasuredAbsenceDuration !== null &&
      totalMeasuredAbsenceDuration >= policy.minSustainedAbsenceDurationMs) ||
      absenceMaxConsecutive >= policy.minConsecutiveAbsenceObservations);

  const repeatedMultiThresholdMet =
    (!policy.requireCameraPolicyForMultipleFacesTrigger || cameraPolicy === 'REQUIRED') &&
    (multiObsCount >= policy.minMultipleFaceObservations ||
      multiMaxConsecutive >= policy.minConsecutiveMultipleFaceObservations);

  const sustainedMultiDurationThresholdMet =
    (!policy.requireCameraPolicyForMultipleFacesTrigger || cameraPolicy === 'REQUIRED') &&
    totalMeasuredMultiDuration !== null &&
    totalMeasuredMultiDuration >= policy.minSustainedMultipleFaceDurationMs;

  const multiThresholdMet = repeatedMultiThresholdMet || sustainedMultiDurationThresholdMet;

  const detectedPatterns: CameraPatternType[] = [];
  if (cameraPolicy === 'REQUIRED' && disconnectCount > 0) {
    detectedPatterns.push('CAMERA_DISCONNECTED');
  }
  if (absenceThresholdMet) {
    detectedPatterns.push('SUSTAINED_FACE_ABSENCE');
  }
  if (repeatedMultiThresholdMet) {
    detectedPatterns.push('REPEATED_MULTIPLE_FACES');
  }
  if (sustainedMultiDurationThresholdMet) {
    detectedPatterns.push('SUSTAINED_MULTIPLE_FACES');
  }

  const triggerParts: string[] = [];
  if (absenceThresholdMet) {
    if (
      totalMeasuredAbsenceDuration !== null &&
      totalMeasuredAbsenceDuration >= policy.minSustainedAbsenceDurationMs
    ) {
      triggerParts.push(
        `Client reported sustained face absence (${Math.round(totalMeasuredAbsenceDuration / 1000)}s measured; threshold: ${Math.round(policy.minSustainedAbsenceDurationMs / 1000)}s).`,
      );
    } else {
      triggerParts.push(
        `Client reported ${absenceMaxConsecutive} consecutive face-not-detected observations (threshold: ${policy.minConsecutiveAbsenceObservations}).`,
      );
    }
  }
  if (multiThresholdMet) {
    if (sustainedMultiDurationThresholdMet && totalMeasuredMultiDuration !== null) {
      triggerParts.push(
        `Client reported sustained multiple-face observations (${Math.round(totalMeasuredMultiDuration / 1000)}s measured; threshold: ${Math.round(policy.minSustainedMultipleFaceDurationMs / 1000)}s).`,
      );
    } else {
      triggerParts.push(
        `Client reported ${multiObsCount} multiple-face observations during the attempt (threshold: ${policy.minMultipleFaceObservations}).`,
      );
    }
  }

  const summary: CameraIntelligenceSummary = {
    detected_patterns: detectedPatterns,
    active_pattern: unresolvedActivePattern,
    face_absence: {
      observation_count: absenceObsCount,
      max_consecutive_observations: absenceMaxConsecutive,
      current_consecutive_observations:
        attemptStatus === 'SUBMITTED' || attemptStatus === 'EXPIRED'
          ? 0
          : absenceCurrentConsecutive,
      episode_count: absenceEpisodeCount,
      measured_duration_ms: totalMeasuredAbsenceDuration,
      duration_is_estimated: true,
      unknown_duration_episodes: absenceUnknownDurationEpisodes + openAbsenceUnknown,
      first_observed_at: absenceFirstAt,
      latest_observed_at: absenceLatestAt,
      recovered_at: absenceRecoveredAt,
      recovered: absenceRecovered,
      threshold_met: absenceThresholdMet,
    },
    multiple_faces: {
      observation_count: multiObsCount,
      max_consecutive_observations: multiMaxConsecutive,
      current_consecutive_observations:
        attemptStatus === 'SUBMITTED' || attemptStatus === 'EXPIRED'
          ? 0
          : multiCurrentConsecutive,
      episode_count: multiEpisodeCount,
      measured_duration_ms: totalMeasuredMultiDuration,
      duration_is_estimated: true,
      unknown_duration_episodes: multiUnknownDurationEpisodes + openMultiUnknown,
      max_face_count_observed: multiMaxFaceCount,
      first_observed_at: multiFirstAt,
      latest_observed_at: multiLatestAt,
      recovered_at: multiRecoveredAt,
      recovered: multiRecovered,
      threshold_met: multiThresholdMet,
    },
    deduplicated_duplicates_count: deduplicatedDuplicatesCount,
    policy_thresholds: {
      min_sustained_absence_duration_ms: policy.minSustainedAbsenceDurationMs,
      min_consecutive_absence_observations: policy.minConsecutiveAbsenceObservations,
      min_multiple_face_observations: policy.minMultipleFaceObservations,
      min_consecutive_multiple_face_observations: policy.minConsecutiveMultipleFaceObservations,
      min_sustained_multiple_face_duration_ms: policy.minSustainedMultipleFaceDurationMs,
      duplicate_event_window_ms: policy.duplicateEventWindowMs,
    },
    trigger_reason: triggerParts.length > 0 ? triggerParts.join(' ') : null,
    trust_level: 'CLIENT_OBSERVATION',
  };

  return summary;
}

export function evaluateCameraIntelligencePolicy(
  summary: CameraIntelligenceSummary,
  cameraPolicy: CameraPolicy,
): CameraIntelligencePolicyEvaluation {
  const absenceTriggered = summary.face_absence.threshold_met;
  const multipleFacesTriggered = summary.multiple_faces.threshold_met;
  const disconnectTriggered =
    cameraPolicy === 'REQUIRED' && summary.detected_patterns.includes('CAMERA_DISCONNECTED');

  return {
    triggered: absenceTriggered || multipleFacesTriggered || disconnectTriggered,
    absenceTriggered,
    multipleFacesTriggered,
    disconnectTriggered,
    triggerReason: summary.trigger_reason,
  };
}

export type CameraIntelligenceEventType = Extract<
  IntegrityEventType,
  | 'FACE_NOT_DETECTED'
  | 'MULTIPLE_FACES_DETECTED'
  | 'FACE_DETECTED'
  | 'CAMERA_PERMISSION_DENIED'
  | 'CAMERA_DISCONNECTED'
>;
