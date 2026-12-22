import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  BROWSER_INTERRUPTION_REVIEW_POLICY,
  clearStore,
  findIntegrityReviewByAttemptId,
  getIntegrityReviewAuditLogsForAttempt,
  seedInitialData,
  store,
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
    browser_interruption_summary: {
      interruption_count: number;
      reported_hidden_duration_ms: number | null;
      reported_hidden_duration_is_estimated: boolean;
      unknown_hidden_duration_events: number;
      first_interrupted_at: string | null;
      latest_interrupted_at: string | null;
      trust_level: string;
    };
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
      browser_interruption_count: number;
      reported_hidden_duration_ms: number | null;
      unknown_hidden_duration_events: number;
    };
  } | null;
  browser_interruption_summary: {
    interruption_count: number;
    reported_hidden_duration_ms: number | null;
    reported_hidden_duration_is_estimated: boolean;
    unknown_hidden_duration_events: number;
    first_interrupted_at: string | null;
    latest_interrupted_at: string | null;
    trigger_reason: string | null;
    policy_thresholds: {
      min_interruption_count: number;
      min_reported_hidden_duration_ms: number;
      duplicate_coalesce_window_ms: number;
    };
    trust_level: string;
  };
}

describe('Browser Interruption Review Triggers', () => {
  let server: Server;
  let baseUrl = '';
  let candidateToken = '';
  let adminToken = '';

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
      data: (rawText ? JSON.parse(textOrEmpty(rawText)) : null) as T,
      rawText,
    };
  }

  function textOrEmpty(rawText: string): string {
    return rawText;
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

  async function createRequiredAssessment(): Promise<string> {
    const skillId = Array.from(store.skills.keys())[0];
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Camera Required Check',
        description: 'Assessment requiring camera.',
        skill_ids: [skillId],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 1,
        passing_score: 70,
        camera_policy: 'REQUIRED',
      }),
    });
    expect(created.status).toBe(201);

    await api(`/api/v1/admin/assessments/${created.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task 1',
        prompt: 'Explain idempotency.',
        task_type: 'SHORT_ANSWER',
        order: 1,
        points: 10,
      }),
    });
    await api(`/api/v1/admin/assessments/${created.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    return created.data.id;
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
  });

  it('1. single TAB_HIDDEN event does not create a review', async () => {
    const attemptId = await startAttempt(candidateToken);
    const res = await postEvent(attemptId, 'TAB_HIDDEN');

    expect(res.status).toBe(201);
    expect(res.data.trust_level).toBe('CLIENT_OBSERVATION');
    expect(res.data.integrity_review_required).toBe(false);
    expect(findIntegrityReviewByAttemptId(attemptId)).toBeUndefined();
    expect(store.integrityReviews.size).toBe(0);
  });

  it('2. two distinct browser interruption events do not create a review', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 5000 });
    const res = await postEvent(attemptId, 'WINDOW_BLUR');

    expect(res.status).toBe(201);
    expect(res.data.integrity_review_required).toBe(false);
    expect(findIntegrityReviewByAttemptId(attemptId)).toBeUndefined();
  });

  it('3. three distinct interruption events create one PENDING review with trigger reason and do not auto-fail', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 4000 });
    await postEvent(attemptId, 'WINDOW_BLUR');
    await postEvent(attemptId, 'WINDOW_FOCUS', { duration_ms: 2000 });
    const third = await postEvent(attemptId, 'TAB_HIDDEN');

    expect(third.status).toBe(201);
    expect(third.data.trust_level).toBe('CLIENT_OBSERVATION');
    expect(third.data.integrity_review_required).toBe(true);

    expect(store.integrityReviews.size).toBe(1);
    const review = findIntegrityReviewByAttemptId(attemptId)!;
    expect(review.status).toBe('PENDING');
    expect(review.summary.browser_interruption_count).toBe(3);
    expect(review.summary.reported_hidden_duration_ms).toBe(4000);
    expect(review.summary.trigger_reason).toContain('3 browser interruption events');

    const logs = getIntegrityReviewAuditLogsForAttempt(attemptId);
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe('REVIEW_CREATED');
    expect(logs[0].new_status).toBe('PENDING');

    // Attempt stays IN_PROGRESS (never auto-failed)
    const attempt = store.attempts.get(attemptId)!;
    expect(attempt.status).toBe('IN_PROGRESS');
  });

  it('4. repeated interruption events after threshold update summary without duplicating reviews or audit entries', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 2000 });
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 3000 });
    await postEvent(attemptId, 'TAB_HIDDEN');

    const firstReview = findIntegrityReviewByAttemptId(attemptId)!;
    const originalId = firstReview.id;

    // Additional interruptions
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 5000 });
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'WINDOW_BLUR');

    expect(store.integrityReviews.size).toBe(1);
    expect(getIntegrityReviewAuditLogsForAttempt(attemptId)).toHaveLength(1);

    const updatedReview = findIntegrityReviewByAttemptId(attemptId)!;
    expect(updatedReview.id).toBe(originalId);
    expect(updatedReview.summary.reported_hidden_duration_ms).toBe(10000);
    expect(updatedReview.summary.browser_interruption_count).toBeGreaterThanOrEqual(4);
  });

  it('5. TAB_VISIBLE events do not increment browser interruption count', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });

    expect(store.integrityReviews.size).toBe(0);
    const detail = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detail.status).toBe(200);
    expect(detail.data.browser_interruption_summary.interruption_count).toBe(0);
    expect(detail.data.browser_interruption_summary.reported_hidden_duration_ms).toBe(4000);
  });

  it('6. WINDOW_FOCUS events do not increment browser interruption count', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'WINDOW_FOCUS', { duration_ms: 50000 });
    await postEvent(attemptId, 'WINDOW_FOCUS', { duration_ms: 50000 });
    await postEvent(attemptId, 'WINDOW_FOCUS', { duration_ms: 50000 });

    expect(store.integrityReviews.size).toBe(0);
    const detail = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detail.data.browser_interruption_summary.interruption_count).toBe(0);
    expect(detail.data.browser_interruption_summary.reported_hidden_duration_ms).toBeNull();
  });

  it('coalesces overlapping opposite-type TAB_HIDDEN and WINDOW_BLUR pairs within 150 ms', async () => {
    const attemptId = await startAttempt(candidateToken);
    // Pair 1 (should count as 1)
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'WINDOW_BLUR');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });
    // Pair 2 (should count as 1)
    await postEvent(attemptId, 'WINDOW_BLUR');
    await postEvent(attemptId, 'TAB_HIDDEN');

    const detail = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detail.data.browser_interruption_summary.interruption_count).toBe(2);
    expect(store.integrityReviews.size).toBe(0);
  });

  it('7. cumulative reported hidden duration >= 120,000 ms creates a PENDING review even with fewer than 3 interruptions', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 60_000 });
    expect(store.integrityReviews.size).toBe(0);

    await postEvent(attemptId, 'TAB_HIDDEN');
    const secondReturn = await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 60_000 });

    expect(secondReturn.status).toBe(201);
    expect(secondReturn.data.integrity_review_required).toBe(true);

    const review = findIntegrityReviewByAttemptId(attemptId)!;
    expect(review.status).toBe('PENDING');
    expect(review.summary.browser_interruption_count).toBe(2);
    expect(review.summary.reported_hidden_duration_ms).toBe(120_000);
    expect(review.summary.trigger_reason).toContain('estimated hidden tab duration');
  });

  it('8. missing duration metadata remains unknown (null), never silently zero', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE'); // no duration_ms

    const detail = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detail.status).toBe(200);
    expect(detail.data.browser_interruption_summary.reported_hidden_duration_ms).toBeNull();
    expect(detail.data.browser_interruption_summary.unknown_hidden_duration_events).toBe(1);
    expect(detail.data.browser_interruption_summary.reported_hidden_duration_is_estimated).toBe(
      true,
    );
  });

  it('9. rejects invalid/excessive duration metadata and safely caps durations exceeding attempt window', async () => {
    const attemptId = await startAttempt(candidateToken);
    const attempt = store.attempts.get(attemptId)!;
    const attemptWindowMs = Date.parse(attempt.expires_at) - Date.parse(attempt.started_at);

    const negative = await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: -10 });
    expect(negative.status).toBe(400);

    const nonNumber = await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: '5000' });
    expect(nonNumber.status).toBe(400);

    const overHardLimit = await postEvent(attemptId, 'TAB_VISIBLE', {
      duration_ms: BROWSER_INTERRUPTION_REVIEW_POLICY.maxDurationMs + 1,
    });
    expect(overHardLimit.status).toBe(400);

    // Over attempt window (e.g., 5 hours on a 30-min assessment) is safely capped to attempt window
    const overAttemptWindow = await postEvent(attemptId, 'TAB_VISIBLE', {
      duration_ms: attemptWindowMs + 60 * 60 * 1000,
    });
    expect(overAttemptWindow.status).toBe(201);
    expect(overAttemptWindow.data.metadata.duration_ms).toBe(attemptWindowMs);
  });

  it('10. REQUIRED camera disconnection trigger remains unchanged', async () => {
    const requiredAssessmentId = await createRequiredAssessment();
    const attemptId = await startAttempt(candidateToken, requiredAssessmentId, {
      camera_ready: true,
    });

    const res = await postEvent(attemptId, 'CAMERA_DISCONNECTED', {
      reason: 'device_unplugged',
    });
    expect(res.status).toBe(201);
    expect(res.data.integrity_review_required).toBe(true);

    const review = findIntegrityReviewByAttemptId(attemptId)!;
    expect(review.status).toBe('PENDING');
    expect(review.summary.trigger_reason).toContain('camera disconnection');
    expect(review.summary.browser_interruption_count).toBe(0);
  });

  it('11. OPTIONAL camera disconnection behavior remains unchanged', async () => {
    const attemptId = await startAttempt(candidateToken, SEEDED_OPTIONAL_ASSESSMENT_ID);
    const res = await postEvent(attemptId, 'CAMERA_DISCONNECTED', {
      reason: 'device_unplugged',
    });

    expect(res.status).toBe(201);
    expect(res.data.integrity_review_required).toBe(false);
    expect(store.integrityReviews.size).toBe(0);
  });

  it('12. subsequent browser telemetry does not overwrite finalized decisions or audit records', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 1000 });
    await postEvent(attemptId, 'TAB_HIDDEN');

    const decisionRes = await api(`/api/v1/admin/integrity-reviews/${attemptId}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        status: 'CLEARED',
        rationale: 'Reviewed browser events and cleared after verification.',
      }),
    });
    expect(decisionRes.status).toBe(200);

    const reviewBefore = { ...findIntegrityReviewByAttemptId(attemptId)! };
    const summaryBefore = { ...reviewBefore.summary };
    const auditLogsBefore = getIntegrityReviewAuditLogsForAttempt(attemptId);

    // Send more interruption events after final decision
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 150_000 });
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'WINDOW_BLUR');

    const reviewAfter = findIntegrityReviewByAttemptId(attemptId)!;
    const auditLogsAfter = getIntegrityReviewAuditLogsForAttempt(attemptId);

    expect(reviewAfter.status).toBe('CLEARED');
    expect(reviewAfter.reviewer_id).toBe(reviewBefore.reviewer_id);
    expect(reviewAfter.latest_decision_at).toBe(reviewBefore.latest_decision_at);
    expect(reviewAfter.updated_at).toBe(reviewBefore.updated_at);
    expect(reviewAfter.summary.trigger_reason).toBe(summaryBefore.trigger_reason);
    expect(auditLogsAfter).toEqual(auditLogsBefore);
  });

  it('exposes browser interruption summary to admin queue/detail while keeping candidate endpoint sanitized', async () => {
    const attemptId = await startAttempt(candidateToken);
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 15000 });
    await postEvent(attemptId, 'TAB_HIDDEN');
    await postEvent(attemptId, 'TAB_VISIBLE', { duration_ms: 20000 });
    await postEvent(attemptId, 'TAB_HIDDEN');

    const queueRes = await api<AdminReviewQueueResponse>('/api/v1/admin/integrity-reviews/', {
      token: adminToken,
    });
    expect(queueRes.status).toBe(200);
    expect(queueRes.data.count).toBe(1);
    const queueItem = queueRes.data.results[0];
    expect(queueItem.trigger_reason).toContain('3 browser interruption events');
    expect(queueItem.browser_interruption_summary.interruption_count).toBe(3);
    expect(queueItem.browser_interruption_summary.reported_hidden_duration_ms).toBe(35000);
    expect(queueItem.browser_interruption_summary.reported_hidden_duration_is_estimated).toBe(true);
    expect(queueItem.browser_interruption_summary.first_interrupted_at).not.toBeNull();
    expect(queueItem.browser_interruption_summary.latest_interrupted_at).not.toBeNull();
    expect(queueItem.browser_interruption_summary.trust_level).toBe('CLIENT_OBSERVATION');

    const detailRes = await api<AdminAttemptIntegrityDetailResponse>(
      `/api/v1/admin/attempts/${attemptId}/integrity/`,
      { token: adminToken },
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.data.browser_interruption_summary.policy_thresholds).toEqual({
      min_interruption_count: 3,
      min_reported_hidden_duration_ms: 120_000,
      duplicate_coalesce_window_ms: 150,
    });

    // Candidate endpoint stays strictly sanitized
    const candidateRes = await api<Record<string, unknown>>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: candidateToken },
    );
    expect(candidateRes.status).toBe(200);
    expect(candidateRes.data.has_review).toBe(true);
    expect(candidateRes.data.status).toBe('PENDING');
    expect(candidateRes.rawText).not.toContain('TAB_HIDDEN');
    expect(candidateRes.rawText).not.toContain('browser_interruption');
    expect(candidateRes.rawText).not.toContain('35000');
    expect(candidateRes.rawText).not.toContain('trigger_reason');
  });
});
