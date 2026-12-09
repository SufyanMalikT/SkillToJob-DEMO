import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  clearStore,
  ensureIntegrityReviewForAttempt,
  findIntegrityReviewByAttemptId,
  getIntegrityEventsForAttempt,
  getIntegrityReviewAuditLogsForAttempt,
  recordIntegrityEvent,
  seedInitialData,
  store,
  type AttemptIntegrityEventRecord,
} from '../store.ts';

interface AuthResponse {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface AdminReviewQueueItem {
  id: string;
  attempt_id: string;
  attempt_number: number | null;
  attempt_status: string | null;
  assessment: {
    id: string;
    title: string;
    difficulty: string;
    camera_policy: 'OPTIONAL' | 'REQUIRED';
  };
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  submission_id: string | null;
  submission_status: string | null;
  camera_policy: 'OPTIONAL' | 'REQUIRED';
  review_status: string;
  integrity_review_required: boolean;
  event_counts: {
    total: number;
    by_category: { BROWSER: number; CAMERA: number };
    by_type: Record<string, number>;
  };
  first_camera_interrupted_at: string | null;
  latest_decision_at: string | null;
  reviewer_id: string | null;
  created_at: string;
  updated_at: string;
}

interface AdminReviewQueueResponse {
  count: number;
  current_page_count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: {
    total: number;
    pending: number;
    under_review: number;
    cleared: number;
    warning_issued: number;
    violation_confirmed: number;
    by_status: Record<string, number>;
  };
  results: AdminReviewQueueItem[];
}

interface AttemptIntegrityDetailResponse {
  attempt: {
    id: string;
    attempt_number: number;
    status: string;
    started_at: string;
    expires_at: string;
  };
  assessment: {
    id: string;
    title: string;
    camera_policy: 'OPTIONAL' | 'REQUIRED';
  };
  candidate: {
    id: string;
    full_name: string;
    email: string;
  };
  submission: {
    id: string;
    status: string;
    submitted_at: string;
    reviewed_at: string | null;
    passed: boolean | null;
    final_score: number | null;
  } | null;
  camera_policy: 'OPTIONAL' | 'REQUIRED';
  integrity_review_required: boolean;
  review_status: string | null;
  review: {
    id: string;
    attempt_id: string;
    status: string;
    summary: {
      total_events: number;
      event_counts_by_type: Record<string, number>;
      first_camera_interrupted_at: string | null;
      trigger_reason: string | null;
    };
  } | null;
  camera_interruption_summary: {
    first_interrupted_at: string | null;
    latest_interrupted_at: string | null;
    disconnect_count: number;
    permission_denied_count: number;
  };
  event_counts: {
    total: number;
    by_category: { BROWSER: number; CAMERA: number };
    by_type: Record<string, number>;
  };
  events: Array<{
    id: string;
    attempt_id: string;
    category: 'BROWSER' | 'CAMERA';
    event_type: string;
    recorded_at: string;
    metadata: Record<string, unknown>;
    trust_level: string;
  }>;
  lifecycle_events: Array<{
    event_type: string;
    timestamp: string;
    trust_level: string;
    metadata: Record<string, unknown>;
  }>;
  audit_history: Array<{
    id: string;
    review_id: string;
    attempt_id: string;
    admin_id: string | null;
    action: string;
    previous_status: string | null;
    new_status: string;
    explanation: string;
    created_at: string;
  }>;
}

describe('Admin Integrity Review — Milestone 1 Backend Foundation', () => {
  let server: Server;
  let baseUrl = '';
  let candidateToken = '';
  let secondCandidateToken = '';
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

  async function login(email: string, password = 'Password123!'): Promise<string> {
    const res = await api<AuthResponse>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function createRequiredAssessment(title = 'Camera-Required Systems Check'): Promise<{
    assessmentId: string;
    mcqTaskId: string;
    shortTaskId: string;
    correctOptionId: string;
  }> {
    const createRes = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title,
        description: 'Practical evaluation with camera policy REQUIRED.',
        skill_ids: Array.from(store.skills.keys()).slice(0, 1),
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 1,
        passing_score: 70,
        camera_policy: 'REQUIRED',
      }),
    });
    expect(createRes.status).toBe(201);
    const assessmentId = createRes.data.id;

    const taskRes = await api<{
      id: string;
    }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Concurrency Check',
        prompt: 'Choose the correct statement.',
        task_type: 'MULTIPLE_CHOICE',
        points: 10,
        order: 1,
        config: {
          options: [
            { id: 'opt-1', text: 'Use parameterized queries' },
            { id: 'opt-2', text: 'Concatenate untrusted strings' },
          ],
          correct_option_id: 'opt-1',
        },
      }),
    });
    expect(taskRes.status).toBe(201);

    const shortTaskRes = await api<{ id: string }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Threat Explanation',
          prompt: 'Explain why parameterized queries prevent injection.',
          task_type: 'SHORT_ANSWER',
          points: 10,
          order: 2,
        }),
      },
    );
    expect(shortTaskRes.status).toBe(201);

    const publishRes = await api<{ id: string; status: string }>(
      `/api/v1/admin/assessments/${assessmentId}/publish/`,
      {
        method: 'POST',
        token: adminToken,
      },
    );
    expect(publishRes.status).toBe(200);

    return {
      assessmentId,
      mcqTaskId: taskRes.data.id,
      shortTaskId: shortTaskRes.data.id,
      correctOptionId: 'opt-1',
    };
  }

  async function startAttempt(
    token: string,
    assessmentId: string,
    cameraReady = true,
  ): Promise<string> {
    const res = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
      body: JSON.stringify({ camera_ready: cameraReady }),
    });
    expect(res.status).toBe(201);
    return res.data.id;
  }

  async function postIntegrityEvent(
    token: string,
    attemptId: string,
    eventType: string,
    metadata?: Record<string, unknown>,
  ) {
    return api<{
      id: string;
      attempt_id: string;
      category: 'BROWSER' | 'CAMERA';
      event_type: string;
      recorded_at: string;
      trust_level: string;
      integrity_review_required: boolean;
    }>(`/api/v1/attempts/${attemptId}/integrity-events/`, {
      method: 'POST',
      token,
      body: JSON.stringify({ event_type: eventType, ...(metadata ? { metadata } : {}) }),
    });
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
    employerToken = await login('employer@skilltojob.dev');
    adminToken = await login('admin@skilltojob.dev');

    const reg = await api<AuthResponse>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'maya.lin@skilltojob.dev',
        password: 'StrongPassword99!',
        first_name: 'Maya',
        last_name: 'Lin',
        role: 'CANDIDATE',
      }),
    });
    expect(reg.status).toBe(201);
    secondCandidateToken = reg.data.tokens.access;
  });

  describe('1. Integrity review record creation & eligibility', () => {
    it('creates a single PENDING review and initial audit entry when a REQUIRED camera disconnect occurs', async () => {
      const { assessmentId } = await createRequiredAssessment();
      const attemptId = await startAttempt(candidateToken, assessmentId);

      const firstDisconnect = await postIntegrityEvent(
        candidateToken,
        attemptId,
        'CAMERA_DISCONNECTED',
        { reason: 'webcam_unplugged' },
      );
      expect(firstDisconnect.status).toBe(201);
      expect(firstDisconnect.data.integrity_review_required).toBe(true);

      const review = findIntegrityReviewByAttemptId(attemptId);
      expect(review).toBeDefined();
      expect(review?.status).toBe('PENDING');
      expect(review?.attempt_id).toBe(attemptId);
      expect(review?.camera_policy).toBe('REQUIRED');
      expect(review?.reviewer_id).toBeNull();
      expect(review?.latest_decision_at).toBeNull();
      expect(review?.summary.total_events).toBe(1);
      expect(review?.summary.event_counts_by_type.CAMERA_DISCONNECTED).toBe(1);
      expect(review?.summary.first_camera_interrupted_at).toBe(firstDisconnect.data.recorded_at);

      const logs = getIntegrityReviewAuditLogsForAttempt(attemptId);
      expect(logs).toHaveLength(1);
      expect(logs[0].action).toBe('REVIEW_CREATED');
      expect(logs[0].previous_status).toBeNull();
      expect(logs[0].new_status).toBe('PENDING');
      expect(logs[0].admin_id).toBeNull();

      // Repeated disconnect and other events must not create duplicate review or audit creation logs
      await new Promise((r) => setTimeout(r, 15));
      const secondDisconnect = await postIntegrityEvent(
        candidateToken,
        attemptId,
        'CAMERA_DISCONNECTED',
        { reason: 'device_lost' },
      );
      expect(secondDisconnect.status).toBe(201);

      const tabEvent = await postIntegrityEvent(candidateToken, attemptId, 'TAB_HIDDEN', {
        duration_ms: 1500,
      });
      expect(tabEvent.status).toBe(201);

      // Calling ensureIntegrityReviewForAttempt directly must remain idempotent
      const attemptRecord = store.attempts.get(attemptId)!;
      const ensured = ensureIntegrityReviewForAttempt(attemptRecord);
      expect(ensured?.id).toBe(review?.id);

      expect(store.integrityReviews.size).toBe(1);
      expect(getIntegrityReviewAuditLogsForAttempt(attemptId)).toHaveLength(1);

      const refreshedReview = findIntegrityReviewByAttemptId(attemptId)!;
      expect(refreshedReview.summary.total_events).toBe(3);
      expect(refreshedReview.summary.event_counts_by_type.CAMERA_DISCONNECTED).toBe(2);
      expect(refreshedReview.summary.browser_events).toBe(1);
      expect(refreshedReview.summary.camera_events).toBe(2);
    });

    it('does not create reviews for CAMERA_PERMISSION_DENIED, OPTIONAL disconnects, or non-disconnect signals alone', async () => {
      const { assessmentId: requiredAssessmentId } = await createRequiredAssessment();
      const requiredAttemptId = await startAttempt(candidateToken, requiredAssessmentId);

      // Permission denied alone must not create a review
      const deniedRes = await postIntegrityEvent(
        candidateToken,
        requiredAttemptId,
        'CAMERA_PERMISSION_DENIED',
        { reason: 'NotAllowedError' },
      );
      expect(deniedRes.status).toBe(201);
      expect(deniedRes.data.integrity_review_required).toBe(false);

      // Tab / focus / face-detection signals alone must not create a review
      for (const evt of [
        'TAB_HIDDEN',
        'TAB_VISIBLE',
        'WINDOW_BLUR',
        'WINDOW_FOCUS',
        'FACE_NOT_DETECTED',
        'MULTIPLE_FACES_DETECTED',
        'FACE_DETECTED',
      ]) {
        const res = await postIntegrityEvent(candidateToken, requiredAttemptId, evt);
        expect(res.status).toBe(201);
        expect(res.data.integrity_review_required).toBe(false);
      }

      // OPTIONAL policy assessment disconnect must not create a review
      const optionalAttemptId = await startAttempt(secondCandidateToken, SEEDED_OPTIONAL_ASSESSMENT_ID);
      const optionalDisconnect = await postIntegrityEvent(
        secondCandidateToken,
        optionalAttemptId,
        'CAMERA_DISCONNECTED',
      );
      expect(optionalDisconnect.status).toBe(201);
      expect(optionalDisconnect.data.integrity_review_required).toBe(false);

      expect(store.integrityReviews.size).toBe(0);
      expect(store.integrityReviewAuditLogs.size).toBe(0);
    });
  });

  describe('2. Integrity event indexing (integrityEventsByAttemptId)', () => {
    it('indexes events per attempt cleanly, avoids duplicate IDs, isolates attempts, and clears on clearStore()', async () => {
      const attemptA = await startAttempt(candidateToken, SEEDED_OPTIONAL_ASSESSMENT_ID);
      const attemptB = await startAttempt(secondCandidateToken, SEEDED_OPTIONAL_ASSESSMENT_ID);

      const ev1 = await postIntegrityEvent(candidateToken, attemptA, 'TAB_HIDDEN');
      const ev2 = await postIntegrityEvent(candidateToken, attemptA, 'WINDOW_BLUR');
      const evB1 = await postIntegrityEvent(secondCandidateToken, attemptB, 'FACE_NOT_DETECTED');

      expect(ev1.status).toBe(201);
      expect(ev2.status).toBe(201);
      expect(evB1.status).toBe(201);

      expect(store.integrityEventsByAttemptId.get(attemptA)).toEqual([ev1.data.id, ev2.data.id]);
      expect(store.integrityEventsByAttemptId.get(attemptB)).toEqual([evB1.data.id]);

      // Re-recording an existing event ID does not duplicate index entries
      const existingRecord = store.integrityEvents.get(ev1.data.id)!;
      recordIntegrityEvent(existingRecord);
      expect(store.integrityEventsByAttemptId.get(attemptA)).toEqual([ev1.data.id, ev2.data.id]);

      // getIntegrityEventsForAttempt reads from integrityEventsByAttemptId (stray unindexed record is ignored)
      const strayEvent: AttemptIntegrityEventRecord = {
        id: 'stray-unindexed-id',
        attempt_id: attemptA,
        assessment_id: SEEDED_OPTIONAL_ASSESSMENT_ID,
        candidate_id: 'cand-x',
        category: 'BROWSER',
        event_type: 'TAB_VISIBLE',
        recorded_at: new Date().toISOString(),
        metadata: {},
        trust_level: 'CLIENT_OBSERVATION',
      };
      store.integrityEvents.set(strayEvent.id, strayEvent);

      const fetchedA = getIntegrityEventsForAttempt(attemptA);
      expect(fetchedA.map((e) => e.id)).toEqual([ev1.data.id, ev2.data.id]);
      expect(getIntegrityEventsForAttempt(attemptB).map((e) => e.id)).toEqual([evB1.data.id]);

      clearStore();
      expect(store.integrityEvents.size).toBe(0);
      expect(store.integrityEventsByAttemptId.size).toBe(0);
      expect(store.integrityReviews.size).toBe(0);
      expect(store.integrityReviewAuditLogs.size).toBe(0);
    });
  });

  describe('3. Admin Integrity Review APIs & Access Control', () => {
    it('enforces ADMIN-only authorization on queue and attempt integrity detail endpoints', async () => {
      const attemptId = await startAttempt(candidateToken, SEEDED_OPTIONAL_ASSESSMENT_ID);

      for (const path of [
        '/api/v1/admin/integrity-reviews/',
        `/api/v1/admin/attempts/${attemptId}/integrity/`,
      ]) {
        const unauth = await api(path);
        expect(unauth.status).toBe(401);

        const cand = await api(path, { token: candidateToken });
        expect(cand.status).toBe(403);

        const emp = await api(path, { token: employerToken });
        expect(emp.status).toBe(403);

        const adm = await api(path, { token: adminToken });
        expect(adm.status).toBe(200);
      }
    });

    it('filters, searches, paginates, and validates query parameters on GET /api/v1/admin/integrity-reviews/', async () => {
      const { assessmentId: reqAssessmentA } = await createRequiredAssessment('Security Audit A');
      const { assessmentId: reqAssessmentB } = await createRequiredAssessment('Cloud Architecture B');

      const attempt1 = await startAttempt(candidateToken, reqAssessmentA);
      const attempt2 = await startAttempt(secondCandidateToken, reqAssessmentB);
      const attempt3 = await startAttempt(candidateToken, reqAssessmentB);

      await postIntegrityEvent(candidateToken, attempt1, 'CAMERA_DISCONNECTED');
      await postIntegrityEvent(candidateToken, attempt1, 'TAB_HIDDEN');

      await new Promise((r) => setTimeout(r, 10));
      await postIntegrityEvent(secondCandidateToken, attempt2, 'CAMERA_DISCONNECTED');

      await new Promise((r) => setTimeout(r, 10));
      await postIntegrityEvent(candidateToken, attempt3, 'CAMERA_DISCONNECTED');

      // Invalid filter values return 400
      const badStatus = await api('/api/v1/admin/integrity-reviews/?status=BOGUS', {
        token: adminToken,
      });
      expect(badStatus.status).toBe(400);

      const badPolicy = await api('/api/v1/admin/integrity-reviews/?camera_policy=MANDATORY', {
        token: adminToken,
      });
      expect(badPolicy.status).toBe(400);

      const badCategory = await api('/api/v1/admin/integrity-reviews/?signal_category=AUDIO', {
        token: adminToken,
      });
      expect(badCategory.status).toBe(400);

      const conflictCategory = await api(
        '/api/v1/admin/integrity-reviews/?signal_category=CAMERA&category=BROWSER',
        { token: adminToken },
      );
      expect(conflictCategory.status).toBe(400);

      const badEventType = await api('/api/v1/admin/integrity-reviews/?event_type=NOPE', {
        token: adminToken,
      });
      expect(badEventType.status).toBe(400);

      const badPageSize = await api('/api/v1/admin/integrity-reviews/?page_size=99', {
        token: adminToken,
      });
      expect(badPageSize.status).toBe(400);

      // Pagination: page_size=2 over 3 reviews -> count=3, current_page_count=2 on page 1, 1 on page 2
      const page1 = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?page=1&page_size=2',
        { token: adminToken },
      );
      expect(page1.status).toBe(200);
      expect(page1.data.count).toBe(3);
      expect(page1.data.current_page_count).toBe(2);
      expect(page1.data.total_pages).toBe(2);
      expect(page1.data.next).toContain('page=2');
      expect(page1.data.previous).toBeNull();
      expect(page1.data.summary.total).toBe(3);
      expect(page1.data.summary.pending).toBe(3);
      expect(page1.data.results[0].attempt_id).toBe(attempt3);

      const page2 = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?page=2&page_size=2',
        { token: adminToken },
      );
      expect(page2.status).toBe(200);
      expect(page2.data.count).toBe(3);
      expect(page2.data.current_page_count).toBe(1);
      expect(page2.data.previous).toContain('page=1');
      expect(page2.data.next).toBeNull();
      expect(page2.data.results[0].attempt_id).toBe(attempt1);

      // Filter by assessment_id (filtered count=1 while global summary stays 3)
      const byAssessment = await api<AdminReviewQueueResponse>(
        `/api/v1/admin/integrity-reviews/?assessment_id=${reqAssessmentA}`,
        { token: adminToken },
      );
      expect(byAssessment.data.count).toBe(1);
      expect(byAssessment.data.summary.total).toBe(3);
      expect(byAssessment.data.summary.pending).toBe(3);
      expect(byAssessment.data.results[0].attempt_id).toBe(attempt1);

      // Filter by signal_category=BROWSER or event_type=TAB_HIDDEN
      const byBrowser = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?signal_category=BROWSER',
        { token: adminToken },
      );
      expect(byBrowser.data.count).toBe(1);
      expect(byBrowser.data.summary.total).toBe(3);
      expect(byBrowser.data.results[0].attempt_id).toBe(attempt1);

      const byEventType = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?event_type=TAB_HIDDEN',
        { token: adminToken },
      );
      expect(byEventType.data.count).toBe(1);
      expect(byEventType.data.summary.total).toBe(3);
      expect(byEventType.data.results[0].attempt_id).toBe(attempt1);

      // Filter by search (candidate name / email / assessment title)
      const byCandidate = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?search=Maya',
        { token: adminToken },
      );
      expect(byCandidate.data.count).toBe(1);
      expect(byCandidate.data.summary.total).toBe(3);
      expect(byCandidate.data.results[0].attempt_id).toBe(attempt2);

      const byTitle = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?search=Security%20Audit',
        { token: adminToken },
      );
      expect(byTitle.data.count).toBe(1);
      expect(byTitle.data.summary.total).toBe(3);
      expect(byTitle.data.results[0].attempt_id).toBe(attempt1);

      // Filter by status returning 0 matches keeps global summary counts intact
      const byCleared = await api<AdminReviewQueueResponse>(
        '/api/v1/admin/integrity-reviews/?status=CLEARED',
        { token: adminToken },
      );
      expect(byCleared.data.count).toBe(0);
      expect(byCleared.data.results).toEqual([]);
      expect(byCleared.data.summary.total).toBe(3);
      expect(byCleared.data.summary.pending).toBe(3);
    });

    it('returns detailed attempt integrity timeline, lifecycle timestamps, counts, and zero answer leakage', async () => {
      // Unknown attempt returns 404
      const missingRes = await api('/api/v1/admin/attempts/nonexistent-id/integrity/', {
        token: adminToken,
      });
      expect(missingRes.status).toBe(404);

      const { assessmentId, mcqTaskId, shortTaskId, correctOptionId } =
        await createRequiredAssessment('Leakage Guard Assessment');
      const attemptId = await startAttempt(candidateToken, assessmentId);

      // Graceful empty-event state before any monitoring events
      const emptyDetail = await api<AttemptIntegrityDetailResponse>(
        `/api/v1/admin/attempts/${attemptId}/integrity/`,
        { token: adminToken },
      );
      expect(emptyDetail.status).toBe(200);
      expect(emptyDetail.data.events).toEqual([]);
      expect(emptyDetail.data.event_counts.total).toBe(0);
      expect(emptyDetail.data.review).toBeNull();
      expect(emptyDetail.data.review_status).toBeNull();
      expect(emptyDetail.data.audit_history).toEqual([]);
      expect(emptyDetail.data.lifecycle_events.map((e) => e.event_type)).toEqual([
        'ATTEMPT_STARTED',
      ]);

      // Save MCQ and short-answer responses
      const saveMcqRes = await api(`/api/v1/attempts/${attemptId}/responses/`, {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          task_id: mcqTaskId,
          selected_option_id: correctOptionId,
        }),
      });
      expect(saveMcqRes.status).toBe(200);

      const saveShortRes = await api(`/api/v1/attempts/${attemptId}/responses/`, {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          task_id: shortTaskId,
          response_text: 'SECRET_CANDIDATE_ANSWER_TEXT',
        }),
      });
      expect(saveShortRes.status).toBe(200);

      const d1 = await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED', {
        reason: 'first_drop',
      });
      await new Promise((r) => setTimeout(r, 15));
      const b1 = await postIntegrityEvent(candidateToken, attemptId, 'TAB_HIDDEN', {
        duration_ms: 800,
      });
      await new Promise((r) => setTimeout(r, 15));
      const d2 = await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED', {
        reason: 'second_drop',
      });

      // Flagging must NOT block submitting or alter objective grading
      const submitRes = await api<{
        id: string;
        status: string;
        objective_score: number;
      }>(`/api/v1/attempts/${attemptId}/submit/`, {
        method: 'POST',
        token: candidateToken,
      });
      expect(submitRes.status).toBe(201);
      expect(submitRes.data.status).toBe('PENDING_EVALUATION');
      expect(store.submissions.get(submitRes.data.id)?.objective_score).toBe(10);

      const evalRes = await api<{
        id: string;
        status: string;
        passed: boolean;
        objective_score: number;
        final_score: number;
      }>(
        `/api/v1/admin/submissions/${submitRes.data.id}/evaluate/`,
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({
            overall_feedback: 'CONFIDENTIAL_EVALUATOR_FEEDBACK',
            direct_task_scores: [{ task_id: shortTaskId, score: 8 }],
          }),
        },
      );
      expect(evalRes.status).toBe(200);
      expect(evalRes.data.status).toBe('EVALUATED');
      expect(evalRes.data.passed).toBe(true);
      expect(evalRes.data.objective_score).toBe(10);
      expect(evalRes.data.final_score).toBe(18);

      const detailRes = await api<AttemptIntegrityDetailResponse>(
        `/api/v1/admin/attempts/${attemptId}/integrity/`,
        { token: adminToken },
      );
      expect(detailRes.status).toBe(200);

      // Verify preserved first camera_interrupted_at vs latest_interrupted_at and immutable events
      expect(detailRes.data.integrity_review_required).toBe(true);
      expect(detailRes.data.review_status).toBe('PENDING');
      expect(detailRes.data.camera_interruption_summary.first_interrupted_at).toBe(
        d1.data.recorded_at,
      );
      expect(detailRes.data.camera_interruption_summary.latest_interrupted_at).toBe(
        d2.data.recorded_at,
      );
      expect(detailRes.data.camera_interruption_summary.disconnect_count).toBe(2);

      // Chronological client observations with CLIENT_OBSERVATION trust_level
      expect(detailRes.data.events.map((e) => e.id)).toEqual([d1.data.id, b1.data.id, d2.data.id]);
      for (const ev of detailRes.data.events) {
        expect(ev.trust_level).toBe('CLIENT_OBSERVATION');
      }

      // Server-authoritative lifecycle events from real timestamps
      expect(detailRes.data.lifecycle_events.map((e) => e.event_type)).toEqual([
        'ATTEMPT_STARTED',
        'SUBMISSION_RECORDED',
        'SUBMISSION_EVALUATED',
      ]);
      for (const lc of detailRes.data.lifecycle_events) {
        expect(lc.trust_level).toBe('SERVER_AUTHORITATIVE');
      }

      expect(detailRes.data.audit_history).toHaveLength(1);
      expect(detailRes.data.audit_history[0].action).toBe('REVIEW_CREATED');

      // Strictly zero answer or scoring key leakage
      expect(detailRes.rawText).not.toContain('SECRET_CANDIDATE_ANSWER_TEXT');
      expect(detailRes.rawText).not.toContain('CONFIDENTIAL_EVALUATOR_FEEDBACK');
      expect(detailRes.rawText).not.toContain('response_text');
      expect(detailRes.rawText).not.toContain('selected_option_id');
      expect(detailRes.rawText).not.toContain('correct_option_id');
      expect(detailRes.rawText).not.toContain('responses_snapshot');
    });
  });

  describe('4. Enriched Admin Endpoints & Employer Isolation', () => {
    it('enriches admin attempts and submissions with lightweight integrity summaries while keeping employer APIs isolated', async () => {
      const { assessmentId, mcqTaskId, correctOptionId } = await createRequiredAssessment(
        'Enrichment & Isolation Check',
      );
      const attemptId = await startAttempt(candidateToken, assessmentId);

      const disconnect = await postIntegrityEvent(
        candidateToken,
        attemptId,
        'CAMERA_DISCONNECTED',
      );
      await postIntegrityEvent(candidateToken, attemptId, 'TAB_HIDDEN');

      await api(`/api/v1/attempts/${attemptId}/responses/`, {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ task_id: mcqTaskId, selected_option_id: correctOptionId }),
      });
      const submitRes = await api<{ id: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
        method: 'POST',
        token: candidateToken,
      });
      expect(submitRes.status).toBe(201);
      const submissionId = submitRes.data.id;

      // Admin attempts list
      const attemptsList = await api<{
        results: Array<{
          id: string;
          camera_policy: string;
          integrity_review_required: boolean;
          integrity_review_status: string | null;
          integrity_event_count: number;
          camera_interrupted_at: string | null;
        }>;
      }>('/api/v1/admin/attempts/', { token: adminToken });
      expect(attemptsList.status).toBe(200);
      const listedAttempt = attemptsList.data.results.find((a) => a.id === attemptId)!;
      expect(listedAttempt.camera_policy).toBe('REQUIRED');
      expect(listedAttempt.integrity_review_required).toBe(true);
      expect(listedAttempt.integrity_review_status).toBe('PENDING');
      expect(listedAttempt.integrity_event_count).toBe(2);
      expect(listedAttempt.camera_interrupted_at).toBe(disconnect.data.recorded_at);

      // Admin attempt detail
      const attemptDetail = await api<Record<string, unknown>>(
        `/api/v1/admin/attempts/${attemptId}/`,
        { token: adminToken },
      );
      expect(attemptDetail.status).toBe(200);
      expect(attemptDetail.data.camera_policy).toBe('REQUIRED');
      expect(attemptDetail.data.integrity_review_required).toBe(true);
      expect(attemptDetail.data.integrity_review_status).toBe('PENDING');
      expect(attemptDetail.data.integrity_event_count).toBe(2);
      expect(attemptDetail.data.camera_interrupted_at).toBe(disconnect.data.recorded_at);
      expect(attemptDetail.data.events).toBeUndefined();
      expect(attemptDetail.data.audit_history).toBeUndefined();

      // Admin submissions list & detail
      const submissionsList = await api<{
        results: Array<Record<string, unknown>>;
      }>('/api/v1/admin/submissions/', { token: adminToken });
      expect(submissionsList.status).toBe(200);
      const listedSub = submissionsList.data.results.find((s) => s.id === submissionId)!;
      expect(listedSub.camera_policy).toBe('REQUIRED');
      expect(listedSub.integrity_review_required).toBe(true);
      expect(listedSub.integrity_review_status).toBe('PENDING');
      expect(listedSub.integrity_event_count).toBe(2);
      expect(listedSub.camera_interrupted_at).toBe(disconnect.data.recorded_at);

      const submissionDetail = await api<Record<string, unknown>>(
        `/api/v1/admin/submissions/${submissionId}/`,
        { token: adminToken },
      );
      expect(submissionDetail.status).toBe(200);
      expect(submissionDetail.data.camera_policy).toBe('REQUIRED');
      expect(submissionDetail.data.integrity_review_required).toBe(true);
      expect(submissionDetail.data.integrity_review_status).toBe('PENDING');
      expect(submissionDetail.data.integrity_event_count).toBe(2);
      expect(submissionDetail.data.camera_interrupted_at).toBe(disconnect.data.recorded_at);

      // Employer APIs must NEVER expose integrity telemetry or review flags
      const empDiscovery = await api<{ results: Array<{ id: string }> }>(
        '/api/v1/employer/candidates/',
        { token: employerToken },
      );
      expect(empDiscovery.status).toBe(200);
      expect(empDiscovery.data.results.length).toBeGreaterThan(0);
      expect(empDiscovery.rawText).not.toContain('integrity_review_required');
      expect(empDiscovery.rawText).not.toContain('integrity_review_status');
      expect(empDiscovery.rawText).not.toContain('integrity_event_count');
      expect(empDiscovery.rawText).not.toContain('camera_interrupted_at');

      const candId = empDiscovery.data.results[0].id;
      const empPassport = await api(`/api/v1/employer/candidates/${candId}/passport/`, {
        token: employerToken,
      });
      expect(empPassport.status).toBe(200);
      expect(empPassport.rawText).not.toContain('integrity_review_required');
      expect(empPassport.rawText).not.toContain('integrity_review_status');
      expect(empPassport.rawText).not.toContain('integrity_event_count');
      expect(empPassport.rawText).not.toContain('camera_interrupted_at');
    });
  });

  describe('5. README & Repository Documentation Accuracy', () => {
    it('documents actual package.json commands, stack, integrity workflow, and in-memory limitations', () => {
      const repoRoot = path.resolve(import.meta.dirname, '..', '..');
      const readme = readFileSync(path.join(repoRoot, 'README.md'), 'utf8');
      const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
        scripts: Record<string, string>;
      };

      for (const scriptName of Object.keys(pkg.scripts)) {
        const expectedCmd =
          scriptName === 'test' ? 'npm test' : `npm run ${scriptName}`;
        expect(readme).toContain(expectedCmd);
      }

      expect(readme).toContain('React 19');
      expect(readme).toContain('Express 5');
      expect(readme).toContain('TypeScript');
      expect(readme).toContain('CANDIDATE');
      expect(readme).toContain('EMPLOYER');
      expect(readme).toContain('ADMIN');
      expect(readme).toContain('Skill Passport');
      expect(readme).toContain('Admin Integrity Review Queue');
      expect(readme).toContain('in-memory');
      expect(readme).toContain('lost whenever the server restarts');
      expect(readme).not.toContain('Django 6.1');
      expect(readme).not.toContain('Python 3.14');
    });
  });

  describe('6. Milestone 4A Backend Administrator Review Decisions', () => {
    it('enforces authentication and ADMIN-only authorization on POST /api/v1/admin/integrity-reviews/:attemptId/decision/', async () => {
      const { assessmentId } = await createRequiredAssessment('Decision Auth Check');
      const attemptId = await startAttempt(candidateToken, assessmentId);
      await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED');

      const decisionPath = `/api/v1/admin/integrity-reviews/${attemptId}/decision/`;
      const validPayload = { status: 'UNDER_REVIEW', rationale: 'Commencing investigation.' };

      // Unauthenticated -> 401
      const unauth = await api(decisionPath, { method: 'POST', body: JSON.stringify(validPayload) });
      expect(unauth.status).toBe(401);

      // CANDIDATE -> 403
      const cand = await api(decisionPath, { method: 'POST', token: candidateToken, body: JSON.stringify(validPayload) });
      expect(cand.status).toBe(403);

      // EMPLOYER -> 403
      const emp = await api(decisionPath, { method: 'POST', token: employerToken, body: JSON.stringify(validPayload) });
      expect(emp.status).toBe(403);

      // ADMIN -> 200
      const adm = await api(decisionPath, { method: 'POST', token: adminToken, body: JSON.stringify(validPayload) });
      expect(adm.status).toBe(200);
    });

    it('returns 404 when the attempt or review does not exist', async () => {
      const missingAttemptRes = await api(
        '/api/v1/admin/integrity-reviews/nonexistent-attempt-id/decision/',
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'Valid rationale here.' }),
        },
      );
      expect(missingAttemptRes.status).toBe(404);

      // Attempt exists, but no integrity review exists for it
      const { assessmentId } = await createRequiredAssessment('No Review Check');
      const attemptId = await startAttempt(candidateToken, assessmentId);
      expect(findIntegrityReviewByAttemptId(attemptId)).toBeUndefined();

      const noReviewRes = await api(`/api/v1/admin/integrity-reviews/${attemptId}/decision/`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'Valid rationale here.' }),
      });
      expect(noReviewRes.status).toBe(404);
    });

    it('validates request payload and rejects invalid statuses or malformed rationale without creating audit entries', async () => {
      const { assessmentId } = await createRequiredAssessment('Validation Check');
      const attemptId = await startAttempt(candidateToken, assessmentId);
      await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED');

      const decisionPath = `/api/v1/admin/integrity-reviews/${attemptId}/decision/`;
      const initialAuditCount = getIntegrityReviewAuditLogsForAttempt(attemptId).length;
      expect(initialAuditCount).toBe(1); // REVIEW_CREATED only

      // Missing or non-object body
      const emptyBody = await api(decisionPath, { method: 'POST', token: adminToken });
      expect(emptyBody.status).toBe(400);

      // Missing status
      const noStatus = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ rationale: 'Valid rationale here.' }),
      });
      expect(noStatus.status).toBe(400);

      // Invalid status (e.g. BOGUS, PENDING)
      const bogusStatus = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'BOGUS', rationale: 'Valid rationale here.' }),
      });
      expect(bogusStatus.status).toBe(400);

      const pendingStatus = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'PENDING', rationale: 'Valid rationale here.' }),
      });
      expect(pendingStatus.status).toBe(400);

      // Missing rationale
      const noRationale = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW' }),
      });
      expect(noRationale.status).toBe(400);

      // Non-string rationale
      const numRationale = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 12345 }),
      });
      expect(numRationale.status).toBe(400);

      // Empty or whitespace-only rationale
      const blankRationale = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: '    ' }),
      });
      expect(blankRationale.status).toBe(400);

      // Too short (< 5 chars)
      const shortRationale = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'ok' }),
      });
      expect(shortRationale.status).toBe(400);

      // Too long (> 2000 chars)
      const longRationale = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'a'.repeat(2001) }),
      });
      expect(longRationale.status).toBe(400);

      // Assert no audit entry created for any failed validation
      expect(getIntegrityReviewAuditLogsForAttempt(attemptId)).toHaveLength(initialAuditCount);
      expect(findIntegrityReviewByAttemptId(attemptId)?.status).toBe('PENDING');
    });

    it('processes valid PENDING -> UNDER_REVIEW -> CLEARED workflow and validates audit log entries', async () => {
      const { assessmentId } = await createRequiredAssessment('Workflow A');
      const attemptId = await startAttempt(candidateToken, assessmentId);
      await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED');

      const decisionPath = `/api/v1/admin/integrity-reviews/${attemptId}/decision/`;
      const adminUser = Array.from(store.users.values()).find((u) => u.email === 'admin@skilltojob.dev')!;

      // 1. PENDING -> UNDER_REVIEW
      const step1Res = await api<{
        status: string;
        review: { status: string; reviewer_id: string; latest_decision_at: string };
        audit_entry: { action: string; previous_status: string; new_status: string; explanation: string; admin_id: string };
      }>(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'Reviewer taking ownership for investigation.' }),
      });

      expect(step1Res.status).toBe(200);
      expect(step1Res.data.status).toBe('UNDER_REVIEW');
      expect(step1Res.data.review.status).toBe('UNDER_REVIEW');
      expect(step1Res.data.review.reviewer_id).toBe(adminUser.id);
      expect(step1Res.data.audit_entry.action).toBe('STATUS_CHANGED');
      expect(step1Res.data.audit_entry.previous_status).toBe('PENDING');
      expect(step1Res.data.audit_entry.new_status).toBe('UNDER_REVIEW');
      expect(step1Res.data.audit_entry.explanation).toBe('Reviewer taking ownership for investigation.');
      expect(step1Res.data.audit_entry.admin_id).toBe(adminUser.id);

      const logsStep1 = getIntegrityReviewAuditLogsForAttempt(attemptId);
      expect(logsStep1).toHaveLength(2); // REVIEW_CREATED + STATUS_CHANGED
      expect(logsStep1[1].action).toBe('STATUS_CHANGED');
      expect(logsStep1[1].new_status).toBe('UNDER_REVIEW');

      // 2. UNDER_REVIEW -> CLEARED
      const step2Res = await api<{
        status: string;
        review: { status: string; reviewer_id: string; latest_decision_at: string };
        audit_entry: { action: string; previous_status: string; new_status: string; explanation: string; admin_id: string };
      }>(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'CLEARED', rationale: 'Brief peripheral disconnection verified as benign.' }),
      });

      expect(step2Res.status).toBe(200);
      expect(step2Res.data.status).toBe('CLEARED');
      expect(step2Res.data.review.status).toBe('CLEARED');
      expect(step2Res.data.review.reviewer_id).toBe(adminUser.id);
      expect(step2Res.data.audit_entry.action).toBe('DECISION_RECORDED');
      expect(step2Res.data.audit_entry.previous_status).toBe('UNDER_REVIEW');
      expect(step2Res.data.audit_entry.new_status).toBe('CLEARED');
      expect(step2Res.data.audit_entry.explanation).toBe('Brief peripheral disconnection verified as benign.');

      const logsStep2 = getIntegrityReviewAuditLogsForAttempt(attemptId);
      expect(logsStep2).toHaveLength(3); // REVIEW_CREATED + STATUS_CHANGED + DECISION_RECORDED
    });

    it('supports direct transitions from PENDING to WARNING_ISSUED and VIOLATION_CONFIRMED', async () => {
      // Direct PENDING -> WARNING_ISSUED
      const { assessmentId: assessWarn } = await createRequiredAssessment('Direct Warn Assessment');
      const attemptWarn = await startAttempt(candidateToken, assessWarn);
      await postIntegrityEvent(candidateToken, attemptWarn, 'CAMERA_DISCONNECTED');

      const warnRes = await api<{ status: string }>(
        `/api/v1/admin/integrity-reviews/${attemptWarn}/decision/`,
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ status: 'WARNING_ISSUED', rationale: 'Direct warning issued for window blur.' }),
        },
      );
      expect(warnRes.status).toBe(200);
      expect(warnRes.data.status).toBe('WARNING_ISSUED');

      const warnAudit = getIntegrityReviewAuditLogsForAttempt(attemptWarn);
      expect(warnAudit).toHaveLength(2);
      expect(warnAudit[1].previous_status).toBe('PENDING');
      expect(warnAudit[1].new_status).toBe('WARNING_ISSUED');
      expect(warnAudit[1].action).toBe('DECISION_RECORDED');

      // Direct PENDING -> VIOLATION_CONFIRMED
      const { assessmentId: assessViol } = await createRequiredAssessment('Direct Viol Assessment');
      const attemptViol = await startAttempt(candidateToken, assessViol);
      await postIntegrityEvent(candidateToken, attemptViol, 'CAMERA_DISCONNECTED');

      const violRes = await api<{ status: string }>(
        `/api/v1/admin/integrity-reviews/${attemptViol}/decision/`,
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ status: 'VIOLATION_CONFIRMED', rationale: 'Repeated prolonged disconnections confirmed.' }),
        },
      );
      expect(violRes.status).toBe(200);
      expect(violRes.data.status).toBe('VIOLATION_CONFIRMED');

      const violAudit = getIntegrityReviewAuditLogsForAttempt(attemptViol);
      expect(violAudit).toHaveLength(2);
      expect(violAudit[1].previous_status).toBe('PENDING');
      expect(violAudit[1].new_status).toBe('VIOLATION_CONFIRMED');
      expect(violAudit[1].action).toBe('DECISION_RECORDED');
    });

    it('rejects invalid transitions and prevents changes once in final statuses (CLEARED, WARNING_ISSUED, VIOLATION_CONFIRMED)', async () => {
      const { assessmentId } = await createRequiredAssessment('Transition Guard Assessment');
      const attemptId = await startAttempt(candidateToken, assessmentId);
      await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED');

      const decisionPath = `/api/v1/admin/integrity-reviews/${attemptId}/decision/`;

      // In PENDING: transition to PENDING is invalid
      const pendingToPending = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'PENDING', rationale: 'Cannot transition to same status.' }),
      });
      expect(pendingToPending.status).toBe(400);

      // Move to UNDER_REVIEW
      await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'Entering under review.' }),
      });

      // In UNDER_REVIEW: cannot transition back to PENDING or UNDER_REVIEW
      const underToPending = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'PENDING', rationale: 'Cannot move backward to PENDING.' }),
      });
      expect(underToPending.status).toBe(400);

      const underToUnder = await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'Already under review.' }),
      });
      expect(underToUnder.status).toBe(400);

      // Move to CLEARED (final status)
      await api(decisionPath, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ status: 'CLEARED', rationale: 'Clearing attempt.' }),
      });

      // Once CLEARED: cannot change to any other status
      for (const next of ['PENDING', 'UNDER_REVIEW', 'WARNING_ISSUED', 'VIOLATION_CONFIRMED']) {
        const res = await api(decisionPath, {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ status: next, rationale: `Attempting transition to ${next}.` }),
        });
        expect(res.status).toBe(400);
        expect(res.data.detail).toContain('Cannot change review status once a final decision');
      }

      // Review remains CLEARED with exactly 3 audit entries (CREATED, UNDER_REVIEW, CLEARED)
      expect(findIntegrityReviewByAttemptId(attemptId)?.status).toBe('CLEARED');
      expect(getIntegrityReviewAuditLogsForAttempt(attemptId)).toHaveLength(3);
    });

    it('enforces server-side administrator identity and timestamps ignoring spoofed payload fields', async () => {
      const { assessmentId } = await createRequiredAssessment('Spoofing Protection Assessment');
      const attemptId = await startAttempt(candidateToken, assessmentId);
      await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED');

      const adminUser = Array.from(store.users.values()).find((u) => u.email === 'admin@skilltojob.dev')!;
      const beforeTime = new Date(Date.now() - 1000).toISOString();

      const spoofRes = await api<{
        review: { reviewer_id: string; latest_decision_at: string };
        audit_entry: { id: string; admin_id: string; created_at: string };
      }>(`/api/v1/admin/integrity-reviews/${attemptId}/decision/`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          status: 'CLEARED',
          rationale: 'Legitimate explanation provided by admin.',
          admin_id: 'spoofed-admin-uuid-9999',
          reviewer_id: 'spoofed-reviewer-uuid-8888',
          id: 'spoofed-audit-entry-id',
          created_at: '1999-01-01T00:00:00Z',
          timestamp: '1999-01-01T00:00:00Z',
        }),
      });

      expect(spoofRes.status).toBe(200);

      // Reviewer ID and audit admin_id come from authenticated server identity
      expect(spoofRes.data.review.reviewer_id).toBe(adminUser.id);
      expect(spoofRes.data.review.reviewer_id).not.toBe('spoofed-reviewer-uuid-8888');
      expect(spoofRes.data.audit_entry.admin_id).toBe(adminUser.id);
      expect(spoofRes.data.audit_entry.admin_id).not.toBe('spoofed-admin-uuid-9999');

      // Audit ID is freshly generated
      expect(spoofRes.data.audit_entry.id).not.toBe('spoofed-audit-entry-id');

      // Server timestamps are used
      expect(spoofRes.data.audit_entry.created_at).not.toBe('1999-01-01T00:00:00Z');
      expect(Date.parse(spoofRes.data.audit_entry.created_at)).toBeGreaterThanOrEqual(Date.parse(beforeTime));
      expect(Date.parse(spoofRes.data.review.latest_decision_at)).toBeGreaterThanOrEqual(Date.parse(beforeTime));
    });

    it('does not mutate assessment scores, submissions, or candidate Skill Passport evidence and isolates employers', async () => {
      const { assessmentId, mcqTaskId, shortTaskId, correctOptionId } =
        await createRequiredAssessment('Score & Passport Isolation Assessment');
      const attemptId = await startAttempt(candidateToken, assessmentId);

      await api(`/api/v1/attempts/${attemptId}/responses/`, {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ task_id: mcqTaskId, selected_option_id: correctOptionId }),
      });
      await api(`/api/v1/attempts/${attemptId}/responses/`, {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ task_id: shortTaskId, response_text: 'Well-crafted answer.' }),
      });

      await postIntegrityEvent(candidateToken, attemptId, 'CAMERA_DISCONNECTED');

      // Submit attempt
      const submitRes = await api<{ id: string; status: string }>(
        `/api/v1/attempts/${attemptId}/submit/`,
        { method: 'POST', token: candidateToken },
      );
      expect(submitRes.status).toBe(201);
      const submissionId = submitRes.data.id;

      // Evaluate and pass submission
      const evalRes = await api<{ status: string; passed: boolean; final_score: number }>(
        `/api/v1/admin/submissions/${submissionId}/evaluate/`,
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({
            overall_feedback: 'Evaluator assessment comments.',
            direct_task_scores: [{ task_id: shortTaskId, score: 10 }],
          }),
        },
      );
      expect(evalRes.status).toBe(200);
      expect(evalRes.data.passed).toBe(true);

      const candidateUser = Array.from(store.users.values()).find((u) => u.email === 'candidate@skilltojob.dev')!;
      const initialEvidenceCount = Array.from(store.skillEvidence.values()).filter(
        (e) => e.candidate_id === candidateUser.id,
      ).length;
      expect(initialEvidenceCount).toBeGreaterThan(0);

      // Now record a VIOLATION_CONFIRMED review decision
      const decisionRes = await api(
        `/api/v1/admin/integrity-reviews/${attemptId}/decision/`,
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({
            status: 'VIOLATION_CONFIRMED',
            rationale: 'Review decision confirmed policy breach after verification.',
          }),
        },
      );
      expect(decisionRes.status).toBe(200);

      // Submission status, score, and passed status remain UNCHANGED
      const submissionAfter = store.submissions.get(submissionId)!;
      expect(submissionAfter.status).toBe('EVALUATED');
      expect(submissionAfter.passed).toBe(true);
      expect(submissionAfter.final_score).toBe(20);

      // Skill Passport evidence is NOT revoked or modified
      const evidenceAfter = Array.from(store.skillEvidence.values()).filter(
        (e) => e.candidate_id === candidateUser.id,
      ).length;
      expect(evidenceAfter).toBe(initialEvidenceCount);

      // Detail endpoint still strictly excludes candidate answer and evaluator feedback leakage
      const detailRes = await api<{ review_status: string }>(
        `/api/v1/admin/attempts/${attemptId}/integrity/`,
        { token: adminToken },
      );
      expect(detailRes.status).toBe(200);
      expect(detailRes.data.review_status).toBe('VIOLATION_CONFIRMED');
      expect(detailRes.rawText).not.toContain('Well-crafted answer.');
      expect(detailRes.rawText).not.toContain('Evaluator assessment comments.');

      // Employer endpoints remain completely isolated
      const empDiscovery = await api(`/api/v1/employer/candidates/`, { token: employerToken });
      expect(empDiscovery.status).toBe(200);
      expect(empDiscovery.rawText).not.toContain('VIOLATION_CONFIRMED');
      expect(empDiscovery.rawText).not.toContain('Review decision confirmed policy breach');

      const empPassport = await api(`/api/v1/employer/candidates/${candidateUser.id}/passport/`, {
        token: employerToken,
      });
      expect(empPassport.status).toBe(200);
      expect(empPassport.rawText).not.toContain('VIOLATION_CONFIRMED');
      expect(empPassport.rawText).not.toContain('Review decision confirmed policy breach');
    });
  });
});
