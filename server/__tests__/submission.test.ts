import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store } from '../store.ts';

interface AuthTokens {
  access: string;
  refresh: string;
}

interface LoginPayload {
  user: { id: string; email: string; role: string };
  tokens: AuthTokens;
}

interface SubmissionSnapshot {
  task_id: string;
  task_title: string;
  task_type: string;
  order: number;
  max_points: number;
  response_text: string;
  selected_option_id: string;
  selected_option_text: string | null;
  is_answered: boolean;
  evaluation_status: 'AUTO_SCORED' | 'PENDING_EVALUATION';
}

interface SubmissionPayload {
  id: string;
  attempt_id: string;
  assessment_id: string;
  status: 'PENDING_EVALUATION' | 'AUTO_GRADED' | 'EVALUATED';
  submitted_at: string;
  passing_score: number;
  results_disclosed?: boolean;
  disclosure_status?: 'PENDING_EVALUATION' | 'WITHHELD_RETAKES_OPEN' | 'DISCLOSED';
  attempts_remaining?: number;
  retake_window_closed?: boolean;
  objective_score: number | null;
  objective_max_points: number;
  objective_percentage: number | null;
  manual_max_points: number;
  total_max_points: number;
  requires_manual_evaluation: boolean;
  pending_manual_tasks: number;
  answered_tasks: number;
  total_tasks: number;
  passed: boolean | null;
  responses_snapshot: SubmissionSnapshot[];
}

interface AttemptPayload {
  id: string;
  assessment: string;
  status: string;
  expires_at: string;
  submission?: SubmissionPayload | null;
}

describe('Candidate Assessment Submission API', () => {
  let server: Server;
  let baseUrl = '';
  let candidateToken = '';
  let otherCandidateToken = '';
  let employerToken = '';
  let adminToken = '';

  const SEEDED_ASSESSMENT_ID = '44444444-4444-4444-8444-444444444401';
  const TASK_1_MCQ_ID = '55555555-5555-4555-8555-555555555501';
  const TASK_2_SHORT_ID = '55555555-5555-4555-8555-555555555502';
  const TASK_3_PRACTICAL_ID = '55555555-5555-4555-8555-555555555503';

  async function api<T>(
    path: string,
    options: RequestInit & { token?: string } = {},
  ): Promise<{ status: number; data: T }> {
    const headers = new Headers(options.headers);
    if (options.token) {
      headers.set('Authorization', `Bearer ${options.token}`);
    }
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });
    const text = await res.text();
    const data = (text ? JSON.parse(text) : null) as T;
    return { status: res.status, data };
  }

  async function login(email: string): Promise<string> {
    const res = await api<LoginPayload>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function registerCandidate(email: string): Promise<string> {
    const res = await api<LoginPayload>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: 'StrongPassword99!',
        first_name: 'Test',
        last_name: 'Candidate',
        role: 'CANDIDATE',
      }),
    });
    expect(res.status).toBe(201);
    return res.data.tokens.access;
  }

  async function createMcqOnlyAssessment(
    title: string,
    passingScore: number,
    maxAttempts = 2,
  ): Promise<{ assessmentId: string; task1Id: string; task2Id: string }> {
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title,
        description: 'Automated MCQ scoring test assessment.',
        instructions: 'Answer all multiple choice questions.',
        difficulty: 'BEGINNER',
        duration_minutes: 30,
        max_attempts: maxAttempts,
        passing_score: passingScore,
      }),
    });
    expect(created.status).toBe(201);
    const assessmentId = created.data.id;

    const t1 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Question One',
        prompt: 'Select option A.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 'a', text: 'Option A' },
            { id: 'b', text: 'Option B' },
          ],
          correct_option_id: 'a',
        },
      }),
    });
    expect(t1.status).toBe(201);

    const t2 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Question Two',
        prompt: 'Select option Y.',
        task_type: 'MULTIPLE_CHOICE',
        order: 2,
        points: 30,
        config: {
          options: [
            { id: 'x', text: 'Option X' },
            { id: 'y', text: 'Option Y' },
          ],
          correct_option_id: 'y',
        },
      }),
    });
    expect(t2.status).toBe(201);

    const published = await api(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(published.status).toBe(200);

    return { assessmentId, task1Id: t1.data.id, task2Id: t2.data.id };
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    candidateToken = await login('candidate@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
    adminToken = await login('admin@skilltojob.dev');
    otherCandidateToken = await registerCandidate('second-candidate@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('1, 7, 8: submits an attempt, creates an immutable snapshot, keeps manual tasks pending, and never exposes answer keys', async () => {
    const startRes = await api<AttemptPayload>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      {
        method: 'POST',
        token: candidateToken,
      },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    // Save correct MCQ answer + short answer + practical answer
    const r1 = await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({ task_id: TASK_1_MCQ_ID, selected_option_id: 'opt-1' }),
    });
    expect(r1.status).toBe(200);

    const r2 = await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({
        task_id: TASK_2_SHORT_ID,
        response_text: 'Use SELECT FOR UPDATE under high write contention.',
      }),
    });
    expect(r2.status).toBe(200);

    const r3 = await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({
        task_id: TASK_3_PRACTICAL_ID,
        response_text: 'Store a unique idempotency_key + payload hash in PostgreSQL.',
      }),
    });
    expect(r3.status).toBe(200);

    const submitRes = await api<SubmissionPayload>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: candidateToken,
    });
    expect(submitRes.status).toBe(201);

    const sub = submitRes.data;
    expect(sub.attempt_id).toBe(attemptId);
    expect(sub.status).toBe('PENDING_EVALUATION');
    expect(sub.results_disclosed).toBe(false);
    expect(sub.disclosure_status).toBe('PENDING_EVALUATION');
    // Objective score and pass/fail remain withheld while pending evaluation / retakes open
    expect(sub.objective_score).toBeNull();
    expect(sub.objective_max_points).toBe(20);
    expect(sub.objective_percentage).toBeNull();
    expect(sub.manual_max_points).toBe(80);
    expect(sub.total_max_points).toBe(100);
    expect(sub.requires_manual_evaluation).toBe(true);
    expect(sub.pending_manual_tasks).toBe(2);
    expect(sub.answered_tasks).toBe(3);
    expect(sub.total_tasks).toBe(3);
    expect(sub.passed).toBeNull();

    const mcqSnap = sub.responses_snapshot.find((s) => s.task_id === TASK_1_MCQ_ID);
    expect(mcqSnap?.evaluation_status).toBe('AUTO_SCORED');
    expect(mcqSnap?.selected_option_text).toBe('409 Conflict');
    expect(Object.prototype.hasOwnProperty.call(mcqSnap, 'score')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(mcqSnap, 'is_correct')).toBe(false);

    const shortSnap = sub.responses_snapshot.find((s) => s.task_id === TASK_2_SHORT_ID);
    expect(shortSnap?.evaluation_status).toBe('PENDING_EVALUATION');
    expect(Object.prototype.hasOwnProperty.call(shortSnap, 'score')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(shortSnap, 'is_correct')).toBe(false);

    const practicalSnap = sub.responses_snapshot.find((s) => s.task_id === TASK_3_PRACTICAL_ID);
    expect(practicalSnap?.evaluation_status).toBe('PENDING_EVALUATION');
    expect(Object.prototype.hasOwnProperty.call(practicalSnap, 'score')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(practicalSnap, 'is_correct')).toBe(false);

    // Never expose correct_option_id, answer keys, per-question correctness, or reviewer PII in candidate payloads
    const serializedSub = JSON.stringify(sub);
    expect(serializedSub).not.toContain('correct_option');
    expect(serializedSub).not.toContain('is_correct');
    expect(serializedSub).not.toContain('reviewer_id');
    expect(serializedSub).not.toContain('reviewer_email');

    const attemptGet = await api<AttemptPayload>(`/api/v1/attempts/${attemptId}/`, {
      method: 'GET',
      token: candidateToken,
    });
    expect(attemptGet.status).toBe(200);
    expect(attemptGet.data.status).toBe('SUBMITTED');
    expect(attemptGet.data.submission?.id).toBe(sub.id);
    const serializedAttempt = JSON.stringify(attemptGet.data);
    expect(serializedAttempt).not.toContain('correct_option');
    expect(serializedAttempt).not.toContain('is_correct');
    expect(serializedAttempt).not.toContain('reviewer_id');
    expect(serializedAttempt).not.toContain('reviewer_email');
  });

  it('2 & 5: rejects duplicate and concurrent submissions and blocks post-submission response mutations', async () => {
    const freshToken = await registerCandidate('dup-check@skilltojob.dev');
    const startRes = await api<AttemptPayload>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      {
        method: 'POST',
        token: freshToken,
      },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: freshToken,
      body: JSON.stringify({ task_id: TASK_1_MCQ_ID, selected_option_id: 'opt-2' }),
    });

    // Concurrent submissions
    const [resA, resB] = await Promise.all([
      api<{ detail?: string; id?: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
        method: 'POST',
        token: freshToken,
      }),
      api<{ detail?: string; id?: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
        method: 'POST',
        token: freshToken,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 400]);

    // Sequential duplicate submission also rejected
    const thirdRes = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: freshToken,
    });
    expect(thirdRes.status).toBe(400);
    expect(thirdRes.data.detail).toMatch(/already been submitted/i);

    // Response edits via PUT or POST are permanently blocked
    const putBlocked = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: freshToken,
      body: JSON.stringify({ task_id: TASK_1_MCQ_ID, selected_option_id: 'opt-1' }),
    });
    expect(putBlocked.status).toBe(400);
    expect(putBlocked.data.detail).toMatch(/already been submitted/i);

    const postBlocked = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'POST',
      token: freshToken,
      body: JSON.stringify({ task_id: TASK_2_SHORT_ID, response_text: 'Late edit attempt' }),
    });
    expect(postBlocked.status).toBe(400);
    expect(postBlocked.data.detail).toMatch(/already been submitted/i);

    // Snapshot remains immutable
    const attemptAfter = await api<AttemptPayload>(`/api/v1/attempts/${attemptId}/`, {
      method: 'GET',
      token: freshToken,
    });
    const mcqSnap = attemptAfter.data.submission?.responses_snapshot.find(
      (s) => s.task_id === TASK_1_MCQ_ID,
    );
    expect(mcqSnap?.selected_option_id).toBe('opt-2');
    expect(Object.prototype.hasOwnProperty.call(mcqSnap, 'is_correct')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(mcqSnap, 'score')).toBe(false);
  });

  it('3: rejects submitting an expired attempt and transitions status to EXPIRED', async () => {
    const expiredUserToken = await registerCandidate('expired-submit@skilltojob.dev');
    const startRes = await api<AttemptPayload>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      {
        method: 'POST',
        token: expiredUserToken,
      },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    // Backdate expiration in store
    const storedAttempt = store.attempts.get(attemptId)!;
    storedAttempt.expires_at = new Date(Date.now() - 60_000).toISOString();

    const submitRes = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: expiredUserToken,
    });
    expect(submitRes.status).toBe(400);
    expect(submitRes.data.detail).toMatch(/expired/i);
    expect(store.attempts.get(attemptId)?.status).toBe('EXPIRED');
  });

  it('4: enforces attempt ownership and CANDIDATE role on submit endpoint', async () => {
    const startRes = await api<AttemptPayload>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      {
        method: 'POST',
        token: otherCandidateToken,
      },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    // Unauthenticated
    const unauth = await api(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
    });
    expect(unauth.status).toBe(401);

    // Employer & Admin forbidden
    const emp = await api(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: employerToken,
    });
    expect(emp.status).toBe(403);

    const adm = await api(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(adm.status).toBe(403);

    // Different candidate receives 404
    const cross = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: candidateToken,
    });
    expect(cross.status).toBe(404);
    expect(store.attempts.get(attemptId)?.status).toBe('IN_PROGRESS');
  });

  it('6: accurately auto-grades MCQ-only assessments and discloses scores/passed only after retake window closes', async () => {
    const { assessmentId, task1Id, task2Id } = await createMcqOnlyAssessment(
      'MCQ Auto Grade Verification',
      60,
      2,
    );
    const candToken = await registerCandidate('mcq-scorer@skilltojob.dev');

    // Attempt 1 (1/2): 20/50 = 40% (< 60%), withheld while retakes remain
    const a1 = await api<AttemptPayload>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token: candToken,
    });
    await api(`/api/v1/attempts/${a1.data.id}/responses/`, {
      method: 'PUT',
      token: candToken,
      body: JSON.stringify({ task_id: task1Id, selected_option_id: 'a' }),
    });
    await api(`/api/v1/attempts/${a1.data.id}/responses/`, {
      method: 'PUT',
      token: candToken,
      body: JSON.stringify({ task_id: task2Id, selected_option_id: 'x' }),
    });

    const subFail = await api<SubmissionPayload>(`/api/v1/attempts/${a1.data.id}/submit/`, {
      method: 'POST',
      token: candToken,
    });
    expect(subFail.status).toBe(201);
    expect(subFail.data.status).toBe('AUTO_GRADED');
    expect(subFail.data.results_disclosed).toBe(false);
    expect(subFail.data.disclosure_status).toBe('WITHHELD_RETAKES_OPEN');
    expect(subFail.data.objective_score).toBeNull();
    expect(subFail.data.objective_max_points).toBe(50);
    expect(subFail.data.objective_percentage).toBeNull();
    expect(subFail.data.requires_manual_evaluation).toBe(false);
    expect(subFail.data.passed).toBeNull();

    // Attempt 2 (2/2): 50/50 = 100% (>= 60%) -> retake window closed, both attempts disclosed
    const a2 = await api<AttemptPayload>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token: candToken,
    });
    await api(`/api/v1/attempts/${a2.data.id}/responses/`, {
      method: 'PUT',
      token: candToken,
      body: JSON.stringify({ task_id: task1Id, selected_option_id: 'a' }),
    });
    await api(`/api/v1/attempts/${a2.data.id}/responses/`, {
      method: 'PUT',
      token: candToken,
      body: JSON.stringify({ task_id: task2Id, selected_option_id: 'y' }),
    });

    const subPass = await api<SubmissionPayload>(`/api/v1/attempts/${a2.data.id}/submit/`, {
      method: 'POST',
      token: candToken,
    });
    expect(subPass.status).toBe(201);
    expect(subPass.data.status).toBe('AUTO_GRADED');
    expect(subPass.data.results_disclosed).toBe(true);
    expect(subPass.data.disclosure_status).toBe('DISCLOSED');
    expect(subPass.data.objective_score).toBe(50);
    expect(subPass.data.objective_percentage).toBe(100);
    expect(subPass.data.passed).toBe(true);
    expect(JSON.stringify(subPass.data)).not.toContain('correct_option');

    const attempt1AfterClose = await api<AttemptPayload>(`/api/v1/attempts/${a1.data.id}/`, {
      method: 'GET',
      token: candToken,
    });
    expect(attempt1AfterClose.data.submission?.results_disclosed).toBe(true);
    expect(attempt1AfterClose.data.submission?.objective_score).toBe(20);
    expect(attempt1AfterClose.data.submission?.objective_percentage).toBe(40);
    expect(attempt1AfterClose.data.submission?.passed).toBe(false);
  });

  it('9: handles missing responses and empty attempts cleanly', async () => {
    const emptyUserToken = await registerCandidate('empty-attempt@skilltojob.dev');

    // Empty attempt on seeded 3-task assessment (0 saved responses)
    const a1 = await api<AttemptPayload>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      {
        method: 'POST',
        token: emptyUserToken,
      },
    );
    expect(a1.status).toBe(201);

    const emptySubmit = await api<SubmissionPayload>(`/api/v1/attempts/${a1.data.id}/submit/`, {
      method: 'POST',
      token: emptyUserToken,
    });
    expect(emptySubmit.status).toBe(201);
    expect(emptySubmit.data.answered_tasks).toBe(0);
    expect(emptySubmit.data.total_tasks).toBe(3);
    expect(emptySubmit.data.objective_score).toBeNull();
    expect(emptySubmit.data.objective_max_points).toBe(20);
    expect(emptySubmit.data.pending_manual_tasks).toBe(2);
    expect(emptySubmit.data.passed).toBeNull();
    expect(emptySubmit.data.responses_snapshot.every((t) => !t.is_answered)).toBe(true);

    // Partial responses (1 of 3 tasks answered)
    const a2 = await api<AttemptPayload>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      {
        method: 'POST',
        token: emptyUserToken,
      },
    );
    await api(`/api/v1/attempts/${a2.data.id}/responses/`, {
      method: 'PUT',
      token: emptyUserToken,
      body: JSON.stringify({ task_id: TASK_1_MCQ_ID, selected_option_id: 'opt-1' }),
    });

    const partialSubmit = await api<SubmissionPayload>(`/api/v1/attempts/${a2.data.id}/submit/`, {
      method: 'POST',
      token: emptyUserToken,
    });
    expect(partialSubmit.status).toBe(201);
    expect(partialSubmit.data.answered_tasks).toBe(1);
    expect(partialSubmit.data.objective_score).toBeNull();
    expect(partialSubmit.data.passed).toBeNull();

    // Zero-task assessment edge case
    const zeroAssessId = '44444444-4444-4444-8444-444444444499';
    const ts = new Date().toISOString();
    store.assessments.set(zeroAssessId, {
      id: zeroAssessId,
      title: 'Zero Task Edge Case',
      slug: 'zero-task-edge-case',
      description: 'Edge case test assessment with zero tasks.',
      instructions: '',
      skillIds: [],
      difficulty: 'BEGINNER',
      duration_minutes: 15,
      max_attempts: 1,
      passing_score: 70,
      status: 'PUBLISHED',
      created_by: null,
      published_at: ts,
      archived_at: null,
      created_at: ts,
      updated_at: ts,
    });

    const aZero = await api<AttemptPayload>(`/api/v1/assessments/${zeroAssessId}/start/`, {
      method: 'POST',
      token: emptyUserToken,
    });
    expect(aZero.status).toBe(201);

    const zeroSubmit = await api<SubmissionPayload>(`/api/v1/attempts/${aZero.data.id}/submit/`, {
      method: 'POST',
      token: emptyUserToken,
    });
    expect(zeroSubmit.status).toBe(201);
    expect(zeroSubmit.data.total_tasks).toBe(0);
    expect(zeroSubmit.data.answered_tasks).toBe(0);
    expect(zeroSubmit.data.objective_percentage).toBeNull();
    expect(zeroSubmit.data.passed).toBeNull();
    expect(zeroSubmit.data.responses_snapshot).toEqual([]);
  });
});
