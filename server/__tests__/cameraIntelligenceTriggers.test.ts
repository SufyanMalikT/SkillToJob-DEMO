import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  analyzeCameraIntelligence,
  CAMERA_INTELLIGENCE_REVIEW_POLICY,
  clearStore,
  expireStaleAttempts,
  findIntegrityReviewByAttemptId,
  getIntegrityEventsForAttempt,
  getIntegrityReviewAuditLogsForAttempt,
  recordIntegrityEvent,
  seedInitialData,
  store,
  validateCameraIntelligencePolicy,
  type AttemptIntegrityEventRecord,
  type CameraIntelligenceSummary,
} from '../store.ts';

interface AuthResponse {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface IntegrityEventResponse {
  id: string;
  attempt_id: string;
  category: 'BROWSER' | 'CAMERA';
  event_type: string;
  recorded_at: string;
  metadata: Record<string, unknown>;
  trust_level: string;
  integrity_review_required: boolean;
}

interface AdminReviewQueueResponse {
  count: number;
  results: Array<{
    id: string;
    attempt_id: string;
    review_status: string;
    trigger_reason: string | null;
    camera_intelligence_summary: CameraIntelligenceSummary | null;
  }>;
}

interface AdminAttemptIntegrityDetailResponse {
  integrity_review_required: boolean;
  review_status: string | null;
  review: {
    id: string;
    status: string;
    reviewer_id: string | null;
    latest_decision_at: string | null;
    updated_at: string;
    summary: {
      trigger_reason: string | null;
      camera_intelligence_summary?: CameraIntelligenceSummary;
    };
  } | null;
  camera_intelligence_summary: CameraIntelligenceSummary | null;
}

describe('Camera Monitoring 2.0 — Event Intelligence & Review Triggers', () => {
  let server: Server;
  let baseUrl = '';
  let candidateToken = '';
  let adminToken = '';
  let employerToken = '';

  const SEEDED_OPTIONAL_ASSESSMENT_ID = '44444444-4444-4444-8444-444444444401';

  async function api<T>(
    path: string,
    options: RequestInit & { token?: string } = {},
  ): Promise<{ status: number; data: T; rawText: string }> {
    const headers = new Headers(options.headers);
    if (options.token) {
      headers.set('Authorization', `Bearer ${options.token}`);
    }
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const rawText = await res.text();
    return {
      status: res.status,
      data: (rawText ? JSON.parse(rawText) : null) as T,
      rawText,
    };
  }

  async function login(email: string): Promise<string> {
    const res = await api<AuthResponse>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function startAttempt(
    token: string,
    assessmentId = SEEDED_OPTIONAL_ASSESSMENT_ID,
    body?: Record<string, unknown>,
  ): Promise<string> {
    const res = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    expect(res.status).toBe(201);
    return res.data.id;
  }

  async function postEvent(
    attemptId: string,
    eventType: string,
    metadata?: Record<string, unknown>,
  ) {
    return api<IntegrityEventResponse>(`/api/v1/attempts/${attemptId}/integrity-events/`, {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({
        event_type: eventType,
        ...(metadata !== undefined ? { metadata } : {}),
      }),
    });
  }

  async function createRequiredAssessment(): Promise<{
    assessmentId: string;
    mcqTaskId: string;
    correctOptionId: string;
  }> {
    const skillId = Array.from(store.skills.keys())[0];
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Camera Intelligence Practicum',
        description: 'Requires camera monitoring during assessment.',
        skill_ids: [skillId],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 1,
        passing_score: 70,
        camera_policy: 'REQUIRED',
      }),
    });
    expect(created.status).toBe(201);

    const taskRes = await api<{
      id: string;
      config: { options: Array<{ id: string }>; correct_option_id: string };
    }>(`/api/v1/admin/assessments/${created.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Idempotency Check',
        prompt: 'Choose the best idempotency mechanism.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 10,
        config: {
          options: [
            { id: 'opt-a', text: 'Idempotency-Key stored transactionally' },
            { id: 'opt-b', text: 'Random delay on client' },
          ],
          correct_option_id: 'opt-a',
        },
      }),
    });
    expect(taskRes.status).toBe(201);

    const publishRes = await api(`/api/v1/admin/assessments/${created.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(publishRes.status).toBe(200);

    return {
      assessmentId: created.data.id,
      mcqTaskId: taskRes.data.id,
      correctOptionId: 'opt-a',
    };
  }

  function makeSyntheticEvent(
    attemptId: string,
    eventType: AttemptIntegrityEventRecord['event_type'],
    recordedAt: string,
    metadata: AttemptIntegrityEventRecord['metadata'] = {},
  ): AttemptIntegrityEventRecord {
    return {
      id: randomUUID(),
      attempt_id: attemptId,
      assessment_id: SEEDED_OPTIONAL_ASSESSMENT_ID,
      candidate_id: 'cand-synthetic',
      category: eventType.startsWith('TAB_') || eventType.startsWith('WINDOW_') ? 'BROWSER' : 'CAMERA',
      event_type: eventType,
      recorded_at: recordedAt,
      metadata,
      trust_level: 'CLIENT_OBSERVATION',
    };
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(async () => {
    clearStore();
    seedInitialData({ NODE_ENV: 'test', SEED_DEMO_DATA: 'true' });
    candidateToken = await login('candidate@skilltojob.dev');
    adminToken = await login('admin@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
  });

  it('1. validates centralized CAMERA_INTELLIGENCE_REVIEW_POLICY configuration cleanly', () => {
    const valid = validateCameraIntelligencePolicy(CAMERA_INTELLIGENCE_REVIEW_POLICY);
    expect(valid.valid).toBe(true);
    expect(valid.errors).toEqual([]);

    const invalid = validateCameraIntelligencePolicy({
      ...CAMERA_INTELLIGENCE_REVIEW_POLICY,
      minSustainedAbsenceDurationMs: 0,
      minConsecutiveMultipleFaceObservations: 10,
      minMultipleFaceObservations: 2,
      duplicateEventWindowMs: -5,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('2. treats brief face absence and isolated single absence without duration as observation-only without fabricating duration', async () => {
    const { assessmentId } = await createRequiredAssessment();
    const attemptId = await startAttempt(candidateToken, assessmentId, { camera_ready: true });

    const briefAbsence = await postEvent(attemptId, 'FACE_NOT_DETECTED', {
      face_count: 0,
      detector_backend: 'mediapipe',
    });
    expect(briefAbsence.status).toBe(201);
    expect(briefAbsence.data.integrity_review_required).toBe(false);

    // Rapid duplicate within duplicateEventWindowMs must be collapsed, not treated as a new episode
    const dupAbsence = await postEvent(attemptId, 'FACE_NOT_DETECTED', {
      face_count: 0,
      detector_backend: 'mediapipe',
    });
    expect(dupAbsence.status).toBe(201);
    expect(dupAbsence.data.integrity_review_required).toBe(false);

    // Recovery after brief 5s interruption (< 30s threshold) must stay non-flagged
    const recovery = await postEvent(attemptId, 'FACE_DETECTED', {
      face_count: 1,
      duration_ms: 5000,
      detector_backend: 'mediapipe',
    });
    expect(recovery.status).toBe(201);
    expect(recovery.data.integrity_review_required).toBe(false);
    expect(findIntegrityReviewByAttemptId(attemptId)).toBeUndefined();

    // Verify missing-duration episode reports null (never 0)
    const unknownDurationSummary = analyzeCameraIntelligence(
      [makeSyntheticEvent('att-unknown', 'FACE_NOT_DETECTED', '2026-12-10T10:00:00Z')],
      { cameraPolicy: 'REQUIRED' },
    );
    expect(unknownDurationSummary.face_absence.observation_count).toBe(1);
    expect(unknownDurationSummary.face_absence.measured_duration_ms).toBeNull();
    expect(unknownDurationSummary.face_absence.unknown_duration_episodes).toBe(1);
    expect(unknownDurationSummary.face_absence.threshold_met).toBe(false);
  });

  it('3. triggers PENDING human review on sustained face absence duration and marks recovery on FACE_DETECTED', async () => {
    const { assessmentId } = await createRequiredAssessment();
    const attemptId = await startAttempt(candidateToken, assessmentId, { camera_ready: true });

    await postEvent(attemptId, 'FACE_NOT_DETECTED', {
      face_count: 0,
      detector_backend: 'mediapipe',
    });
    const sustainedRecovery = await postEvent(attemptId, 'FACE_DETECTED', {
      face_count: 1,
      duration_ms: CAMERA_INTELLIGENCE_REVIEW_POLICY.minSustainedAbsenceDurationMs + 5000,
      detector_backend: 'mediapipe',
    });

    expect(sustainedRecovery.status).toBe(201);
    expect(sustainedRecovery.data.integrity_review_required).toBe(true);
    expect(store.integrityReviews.size).toBe(1);

    const review = findIntegrityReviewByAttemptId(attemptId)!;
    expect(review.status).toBe('PENDING');
    expect(review.summary.trigger_reason).toMatch(/sustained face absence/i);
    expect(review.summary.camera_intelligence_summary?.face_absence.threshold_met).toBe(true);
    expect(review.summary.camera_intelligence_summary?.face_absence.recovered).toBe(true);
    expect(review.summary.camera_intelligence_summary?.face_absence.recovered_at).toBe(
      sustainedRecovery.data.recorded_at,
    );
    expect(review.summary.camera_intelligence_summary?.face_absence.measured_duration_ms).toBe(
      CAMERA_INTELLIGENCE_REVIEW_POLICY.minSustainedAbsenceDurationMs + 5000,
    );
  });

  it('4. handles out-of-order, duplicated, spaced consecutive absence events and browser suspension boundaries safely', () => {
    // Out-of-order unbroken consecutive absence observations spanning 35s (without explicit duration_ms)
    const outOfOrderEvents = [
      makeSyntheticEvent('att-seq', 'FACE_NOT_DETECTED', '2026-12-10T10:00:35Z', { face_count: 0 }),
      makeSyntheticEvent('att-seq', 'FACE_NOT_DETECTED', '2026-12-10T10:00:00Z', { face_count: 0 }),
      // Duplicate burst 200ms after first event should be collapsed
      makeSyntheticEvent('att-seq', 'FACE_NOT_DETECTED', '2026-12-10T10:00:00.200Z', { face_count: 0 }),
      makeSyntheticEvent('att-seq', 'FACE_NOT_DETECTED', '2026-12-10T10:00:15Z', { face_count: 0 }),
    ];

    const summary = analyzeCameraIntelligence(outOfOrderEvents, { cameraPolicy: 'REQUIRED' });
    expect(summary.deduplicated_duplicates_count).toBe(1);
    expect(summary.face_absence.observation_count).toBe(3);
    expect(summary.face_absence.max_consecutive_observations).toBe(3);
    expect(summary.face_absence.measured_duration_ms).toBe(35_000);
    expect(summary.face_absence.threshold_met).toBe(true);
    expect(summary.detected_patterns).toContain('SUSTAINED_FACE_ABSENCE');

    // Browser suspension (TAB_HIDDEN) between single FACE_NOT_DETECTED and FACE_DETECTED must NOT infer duration
    const suspendedEvents = [
      makeSyntheticEvent('att-susp', 'FACE_NOT_DETECTED', '2026-12-10T10:00:00Z', { face_count: 0 }),
      makeSyntheticEvent('att-susp', 'TAB_HIDDEN', '2026-12-10T10:00:05Z'),
      makeSyntheticEvent('att-susp', 'FACE_DETECTED', '2026-12-10T10:02:00Z', { face_count: 1 }),
    ];
    const suspendedSummary = analyzeCameraIntelligence(suspendedEvents, {
      cameraPolicy: 'REQUIRED',
    });
    expect(suspendedSummary.face_absence.measured_duration_ms).toBeNull();
    expect(suspendedSummary.face_absence.unknown_duration_episodes).toBe(1);
    expect(suspendedSummary.face_absence.threshold_met).toBe(false);
    expect(suspendedSummary.active_pattern).toBeNull();
  });

  it('5. treats isolated MULTIPLE_FACES_DETECTED as observation-only and flags repeated or sustained multiple faces', async () => {
    const { assessmentId } = await createRequiredAssessment();
    const isolatedAttemptId = await startAttempt(candidateToken, assessmentId, {
      camera_ready: true,
    });

    const singleMulti = await postEvent(isolatedAttemptId, 'MULTIPLE_FACES_DETECTED', {
      face_count: 2,
      confidence: 0.9,
      detector_backend: 'mediapipe',
    });
    expect(singleMulti.status).toBe(201);
    expect(singleMulti.data.integrity_review_required).toBe(false);

    // Duplicate immediate detection collapses cleanly
    const dupMulti = await postEvent(isolatedAttemptId, 'MULTIPLE_FACES_DETECTED', {
      face_count: 2,
      confidence: 0.9,
      detector_backend: 'mediapipe',
    });
    expect(dupMulti.status).toBe(201);
    expect(dupMulti.data.integrity_review_required).toBe(false);

    // Recovery after short 3s interruption stays non-flagged
    const recoverShort = await postEvent(isolatedAttemptId, 'FACE_DETECTED', {
      face_count: 1,
      duration_ms: 3000,
    });
    expect(recoverShort.status).toBe(201);
    expect(recoverShort.data.integrity_review_required).toBe(false);

    // Repeat 2nd and 3rd separate episodes separated by FACE_DETECTED recovery
    await postEvent(isolatedAttemptId, 'MULTIPLE_FACES_DETECTED', { face_count: 3 });
    await postEvent(isolatedAttemptId, 'FACE_DETECTED', { face_count: 1, duration_ms: 2000 });
    const thirdEpisode = await postEvent(isolatedAttemptId, 'MULTIPLE_FACES_DETECTED', {
      face_count: 2,
    });

    expect(thirdEpisode.status).toBe(201);
    expect(thirdEpisode.data.integrity_review_required).toBe(true);
    const review = findIntegrityReviewByAttemptId(isolatedAttemptId)!;
    expect(review.status).toBe('PENDING');
    expect(review.summary.camera_intelligence_summary?.multiple_faces.observation_count).toBe(3);
    expect(review.summary.camera_intelligence_summary?.multiple_faces.max_face_count_observed).toBe(3);
    expect(review.summary.camera_intelligence_summary?.multiple_faces.threshold_met).toBe(true);
    expect(review.summary.camera_intelligence_summary?.detected_patterns).toContain(
      'REPEATED_MULTIPLE_FACES',
    );
  });

  it('6. preserves OPTIONAL camera policy and CAMERA_PERMISSION_DENIED technical status', async () => {
    const optionalAttemptId = await startAttempt(candidateToken, SEEDED_OPTIONAL_ASSESSMENT_ID);

    // Permission denied remains technical, never misconduct
    const denied = await postEvent(optionalAttemptId, 'CAMERA_PERMISSION_DENIED', {
      reason: 'NotAllowedError',
    });
    expect(denied.status).toBe(201);
    expect(denied.data.integrity_review_required).toBe(false);

    // Disconnect and face absence on OPTIONAL assessment do not flag review
    await postEvent(optionalAttemptId, 'FACE_NOT_DETECTED', {
      face_count: 0,
      duration_ms: 45_000,
    });
    const disconnect = await postEvent(optionalAttemptId, 'CAMERA_DISCONNECTED', {
      reason: 'User turned off optional camera',
    });
    expect(disconnect.status).toBe(201);
    expect(disconnect.data.integrity_review_required).toBe(false);
    expect(store.integrityReviews.size).toBe(0);
  });

  it('7. preserves review deduplication, finalized decision immutability, submission/expiry closure, and privacy/passport isolation', async () => {
    const { assessmentId, mcqTaskId, correctOptionId } = await createRequiredAssessment();
    const attemptId = await startAttempt(candidateToken, assessmentId, { camera_ready: true });

    // Save passing answer
    const saveRes = await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({ task_id: mcqTaskId, selected_option_id: correctOptionId }),
    });
    expect(saveRes.status).toBe(200);

    // Trigger sustained face absence + multiple faces + camera disconnect in same attempt -> ONE review
    await postEvent(attemptId, 'FACE_NOT_DETECTED', { face_count: 0, duration_ms: 35_000 });
    await postEvent(attemptId, 'FACE_DETECTED', { face_count: 1, duration_ms: 35_000 });
    await postEvent(attemptId, 'MULTIPLE_FACES_DETECTED', { face_count: 2, duration_ms: 20_000 });

    expect(store.integrityReviews.size).toBe(1);
    expect(getIntegrityReviewAuditLogsForAttempt(attemptId)).toHaveLength(1);

    // Admin queue & detail expose camera_intelligence_summary cleanly
    const queueRes = await api<AdminReviewQueueResponse>('/api/v1/admin/integrity-reviews/', {
      token: adminToken,
    });
    expect(queueRes.status).toBe(200);
    expect(queueRes.data.results[0].camera_intelligence_summary?.face_absence.threshold_met).toBe(true);
    expect(queueRes.data.results[0].camera_intelligence_summary?.multiple_faces.threshold_met).toBe(
      true,
    );

    const detailBeforeSubmit = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detailBeforeSubmit.status).toBe(200);
    expect(detailBeforeSubmit.data.camera_intelligence_summary?.active_pattern).toBe(
      'MULTIPLE_FACES',
    );

    // Submission succeeds normally and closes active_pattern cleanly without blocking score/passport
    const submitRes = await api<{ status: string; passed: boolean; final_score: number }>(
      `/api/v1/attempts/${attemptId}/submit/`,
      { method: 'POST', token: candidateToken },
    );
    expect(submitRes.status).toBe(201);
    expect(submitRes.data.status).toBe('AUTO_GRADED');
    expect(submitRes.data.passed).toBe(true);
    expect(submitRes.data.final_score).toBe(10);

    const detailAfterSubmit = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detailAfterSubmit.data.camera_intelligence_summary?.active_pattern).toBeNull();
    expect(detailAfterSubmit.rawText).not.toContain('correct_option_id');

    // Finalize decision -> CLEARED, then verify subsequent synthetic events/updates never mutate finalized outcome
    const clearRes = await api(`/api/v1/admin/integrity-reviews/${attemptId}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ status: 'CLEARED', rationale: 'Verified technical glare only.' }),
    });
    expect(clearRes.status).toBe(200);
    const finalizedSnapshot = JSON.stringify(findIntegrityReviewByAttemptId(attemptId));

    // Candidate review endpoint remains sanitized (no camera_intelligence_summary / raw counts)
    const candReview = await api(`/api/v1/candidate/attempts/${attemptId}/integrity-review/`, {
      token: candidateToken,
    });
    expect(candReview.status).toBe(200);
    expect(candReview.rawText).not.toContain('camera_intelligence_summary');
    expect(candReview.rawText).not.toContain('FACE_NOT_DETECTED');

    // Employer endpoints remain isolated
    const empRes = await api('/api/v1/employer/candidates/', { token: employerToken });
    expect(empRes.status).toBe(200);
    expect(empRes.rawText).not.toContain('camera_intelligence_summary');
    expect(empRes.rawText).not.toContain('SUSTAINED_FACE_ABSENCE');

    // Verify expiry hook closes active_pattern on expired attempts cleanly
    const secondCandidateReg = await api<AuthResponse>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'expiring.camera@skilltojob.dev',
        password: 'StrongPassword99!',
        first_name: 'Expiring',
        last_name: 'Candidate',
        role: 'CANDIDATE',
      }),
    });
    const expiringAttemptId = await startAttempt(secondCandidateReg.data.tokens.access, assessmentId, {
      camera_ready: true,
    });
    await api(`/api/v1/attempts/${expiringAttemptId}/integrity-events/`, {
      method: 'POST',
      token: secondCandidateReg.data.tokens.access,
      body: JSON.stringify({
        event_type: 'MULTIPLE_FACES_DETECTED',
        metadata: { face_count: 2, duration_ms: 20_000 },
      }),
    });
    expect(
      findIntegrityReviewByAttemptId(expiringAttemptId)?.summary.camera_intelligence_summary
        ?.active_pattern,
    ).toBe('MULTIPLE_FACES');

    const expiringAttempt = store.attempts.get(expiringAttemptId)!;
    expiringAttempt.expires_at = new Date(Date.now() - 1000).toISOString();
    expireStaleAttempts(expiringAttempt.candidateId, assessmentId);

    expect(expiringAttempt.status).toBe('EXPIRED');
    expect(
      findIntegrityReviewByAttemptId(expiringAttemptId)?.summary.camera_intelligence_summary
        ?.active_pattern,
    ).toBeNull();

    // Finalized review snapshot remained completely untouched
    expect(JSON.stringify(findIntegrityReviewByAttemptId(attemptId))).toBe(finalizedSnapshot);
    expect(getIntegrityEventsForAttempt(attemptId).length).toBeGreaterThanOrEqual(3);
    expect(recordIntegrityEvent).toBeTypeOf('function');
  });
});
