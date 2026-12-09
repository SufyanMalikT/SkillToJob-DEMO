import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { CANDIDATE_INTEGRITY_REVIEW_EXPLANATIONS } from '../integrityReview.ts';
import {
  clearStore,
  ensureIntegrityReviewForAttempt,
  recordIntegrityEvent,
  seedInitialData,
  store,
  type IntegrityReviewStatus,
} from '../store.ts';

interface AuthResponse {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface CandidateIntegrityReviewResponse {
  attempt_id: string;
  attempt_number: number;
  assessment_id: string;
  assessment_title: string;
  has_review: boolean;
  status: IntegrityReviewStatus | null;
  is_pending: boolean;
  created_at: string | null;
  latest_decision_at: string | null;
  outcome_explanation: string | null;
}

describe('Candidate Integrity Review Visibility — Milestone 5A Backend', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let adminUserId = '';
  let candidateToken = '';
  let candidateUserId = '';
  let otherCandidateToken = '';
  let employerToken = '';

  const apiFetch = async <T,>(
    urlPath: string,
    options: RequestInit & { token?: string } = {},
  ): Promise<{ status: number; body: T; rawText: string }> => {
    const { token, headers, ...rest } = options;
    const response = await fetch(`${baseUrl}${urlPath}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
    const rawText = await response.text();
    const body = rawText ? (JSON.parse(rawText) as T) : (null as T);
    return { status: response.status, body, rawText };
  };

  beforeAll(async () => {
    const app = createApiApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });

  beforeEach(async () => {
    clearStore();
    seedInitialData({ NODE_ENV: 'test', SEED_DEMO_DATA: 'true' });

    const adminLogin = await apiFetch<AuthResponse>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@skilltojob.dev',
        password: 'Password123!',
      }),
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.tokens.access;
    adminUserId = adminLogin.body.user.id;

    const candidateReg = await apiFetch<AuthResponse>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'candidate.integrity.5a@skilltojob.dev',
        password: 'CandidatePassword123!',
        first_name: 'Nadia',
        last_name: 'Okafor',
        role: 'CANDIDATE',
      }),
    });
    expect(candidateReg.status).toBe(201);
    candidateToken = candidateReg.body.tokens.access;
    candidateUserId = candidateReg.body.user.id;

    const otherCandidateReg = await apiFetch<AuthResponse>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'other.candidate.5a@skilltojob.dev',
        password: 'CandidatePassword123!',
        first_name: 'Liam',
        last_name: 'Patel',
        role: 'CANDIDATE',
      }),
    });
    expect(otherCandidateReg.status).toBe(201);
    otherCandidateToken = otherCandidateReg.body.tokens.access;

    const employerLogin = await apiFetch<AuthResponse>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'employer@skilltojob.dev',
        password: 'Password123!',
      }),
    });
    expect(employerLogin.status).toBe(200);
    employerToken = employerLogin.body.tokens.access;
  });

  async function createCandidateAttemptWithSubmission(options?: {
    passedSubmission?: boolean;
    withSensitiveEvents?: boolean;
  }) {
    const assessmentRes = await apiFetch<{ id: string; title: string }>(
      '/api/v1/admin/assessments/',
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Distributed Systems Integrity Assessment',
          description: 'Practical distributed systems reliability verification.',
          instructions: 'Complete all tasks.',
          skill_ids: Array.from(store.skills.keys()).slice(0, 1),
          difficulty: 'ADVANCED',
          duration_minutes: 45,
          max_attempts: 1,
          passing_score: 70,
          camera_policy: 'REQUIRED',
        }),
      },
    );
    const assessmentId = assessmentRes.body.id;

    const taskRes = await apiFetch<{ id: string }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Idempotent Retry Strategy',
          prompt: 'Select the safest retry pattern.',
          task_type: 'MULTIPLE_CHOICE',
          order: 1,
          points: 20,
          config: {
            options: [
              { id: 'opt-wrong', text: 'Immediate tight loop retry' },
              { id: 'opt-right', text: 'Exponential backoff with idempotency keys' },
            ],
            correct_option_id: 'opt-right',
          },
        }),
      },
    );
    const taskId = taskRes.body.id;

    await apiFetch(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    const startRes = await apiFetch<{ id: string }>(
      `/api/v1/assessments/${assessmentId}/start/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ camera_ready: true }),
      },
    );
    const attemptId = startRes.body.id;

    const chosenOption =
      options?.passedSubmission === false ? 'opt-wrong' : 'opt-right';

    const putRes = await apiFetch(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({
        task_id: taskId,
        selected_option_id: chosenOption,
      }),
    });
    expect(putRes.status).toBe(200);

    if (options?.withSensitiveEvents) {
      const attemptRecord = store.attempts.get(attemptId)!;
      attemptRecord.integrity_review_required = true;
      recordIntegrityEvent({
        attemptId,
        candidateId: candidateUserId,
        category: 'BROWSER',
        eventType: 'TAB_HIDDEN',
        metadata: { duration_ms: 4200, reason: 'INTERNAL_BROWSER_TRIGGER_SECRET' },
      });
      recordIntegrityEvent({
        attemptId,
        candidateId: candidateUserId,
        category: 'CAMERA',
        eventType: 'MULTIPLE_FACES_DETECTED',
        metadata: {
          confidence: 0.9412,
          face_count: 2,
          detector_backend: 'mediapipe',
          reason: 'CAMERA_MULTI_FACE_INTERNAL_SECRET',
        },
      });
      recordIntegrityEvent({
        attemptId,
        candidateId: candidateUserId,
        category: 'CAMERA',
        eventType: 'CAMERA_DISCONNECTED',
        metadata: { reason: 'HARDWARE_DISCONNECT_SECRET' },
      });
      ensureIntegrityReviewForAttempt(attemptRecord, {
        triggerReason: 'INTERNAL_TRIGGER_REASON_SECRET',
      });
    }

    const submitRes = await apiFetch<{ id: string; final_score: number; passed: boolean }>(
      `/api/v1/attempts/${attemptId}/submit/`,
      {
        method: 'POST',
        token: candidateToken,
      },
    );
    expect(submitRes.status).toBe(201);

    return {
      assessmentId,
      assessmentTitle: assessmentRes.body.title,
      attemptId,
      submissionId: submitRes.body.id,
    };
  }

  function flagAttemptForReview(attemptId: string, triggerReason: string) {
    const attemptRecord = store.attempts.get(attemptId)!;
    attemptRecord.integrity_review_required = true;
    const created = ensureIntegrityReviewForAttempt(attemptRecord, { triggerReason });
    expect(created).not.toBeNull();
    return created!;
  }

  it('enforces authentication, CANDIDATE role policy, and strict 404 ownership checks', async () => {
    const { attemptId } = await createCandidateAttemptWithSubmission();
    flagAttemptForReview(attemptId, 'TRIGGERED_BY_TEST');

    const unauth = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
    );
    expect(unauth.status).toBe(401);

    const employerRes = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: employerToken },
    );
    expect(employerRes.status).toBe(403);

    // Enforces the same CANDIDATE-only policy as /api/v1/attempts/:id/ and /api/v1/candidate/passport/.
    // Admins use /api/v1/admin/attempts/:id/integrity/ and /api/v1/admin/integrity-reviews/.
    const adminRes = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: adminToken },
    );
    expect(adminRes.status).toBe(403);

    const otherCandidateRes = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: otherCandidateToken },
    );
    expect(otherCandidateRes.status).toBe(404);
    expect(otherCandidateRes.body.detail).toBe('Assessment attempt not found.');

    const nonexistentRes = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/nonexistent-attempt-id/integrity-review/`,
      { token: candidateToken },
    );
    expect(nonexistentRes.status).toBe(404);
    expect(nonexistentRes.body.detail).toBe('Assessment attempt not found.');
  });

  it('returns a safe no-review payload when no integrity review exists for the candidate attempt', async () => {
    const { assessmentId, assessmentTitle, attemptId } =
      await createCandidateAttemptWithSubmission();

    const res = await apiFetch<CandidateIntegrityReviewResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: candidateToken },
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      attempt_id: attemptId,
      attempt_number: 1,
      assessment_id: assessmentId,
      assessment_title: assessmentTitle,
      has_review: false,
      status: null,
      is_pending: false,
      created_at: null,
      latest_decision_at: null,
      outcome_explanation: null,
    });
  });

  it('returns controlled explanations and pending/final states for all 5 integrity review statuses', async () => {
    const statuses: Array<{ status: IntegrityReviewStatus; isPending: boolean }> = [
      { status: 'PENDING', isPending: true },
      { status: 'UNDER_REVIEW', isPending: true },
      { status: 'CLEARED', isPending: false },
      { status: 'WARNING_ISSUED', isPending: false },
      { status: 'VIOLATION_CONFIRMED', isPending: false },
    ];

    for (const item of statuses) {
      const { assessmentId, assessmentTitle, attemptId } =
        await createCandidateAttemptWithSubmission();
      flagAttemptForReview(attemptId, 'INTERNAL_TRIGGER_SHOULD_NOT_LEAK');

      if (item.status !== 'PENDING') {
        const decisionRes = await apiFetch(
          `/api/v1/admin/integrity-reviews/${attemptId}/decision/`,
          {
            method: 'POST',
            token: adminToken,
            body: JSON.stringify({
              status: item.status,
              rationale: `PRIVATE_ADMIN_RATIONALE_FOR_${item.status}`,
            }),
          },
        );
        expect(decisionRes.status).toBe(200);
      }

      const candidateRes = await apiFetch<CandidateIntegrityReviewResponse>(
        `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
        { token: candidateToken },
      );

      expect(candidateRes.status).toBe(200);
      expect(candidateRes.body.attempt_id).toBe(attemptId);
      expect(candidateRes.body.attempt_number).toBe(1);
      expect(candidateRes.body.assessment_id).toBe(assessmentId);
      expect(candidateRes.body.assessment_title).toBe(assessmentTitle);
      expect(candidateRes.body.has_review).toBe(true);
      expect(candidateRes.body.status).toBe(item.status);
      expect(candidateRes.body.is_pending).toBe(item.isPending);
      expect(candidateRes.body.created_at).toBeTruthy();
      expect(candidateRes.body.outcome_explanation).toBe(
        CANDIDATE_INTEGRITY_REVIEW_EXPLANATIONS[item.status],
      );

      if (item.status === 'PENDING') {
        expect(candidateRes.body.latest_decision_at).toBeNull();
      } else {
        expect(candidateRes.body.latest_decision_at).toBeTruthy();
      }
    }
  });

  it('strictly excludes raw telemetry, admin rationale, reviewer identity, audit history, and answer/scoring secrets', async () => {
    const { attemptId, submissionId } = await createCandidateAttemptWithSubmission({
      withSensitiveEvents: true,
    });

    const submission = store.submissions.get(submissionId)!;
    submission.overall_feedback = 'SECRET_EVALUATOR_OVERALL_FEEDBACK';

    await apiFetch(`/api/v1/admin/integrity-reviews/${attemptId}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        status: 'UNDER_REVIEW',
        rationale: 'CONFIDENTIAL_INTERMEDIATE_ADMIN_RATIONALE',
      }),
    });

    await apiFetch(`/api/v1/admin/integrity-reviews/${attemptId}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        status: 'WARNING_ISSUED',
        rationale: 'CONFIDENTIAL_FINAL_ADMIN_RATIONALE_TEXT',
      }),
    });

    const candidateRes = await apiFetch<CandidateIntegrityReviewResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: candidateToken },
    );

    expect(candidateRes.status).toBe(200);

    // Explicit allowlist check — no extra keys allowed
    expect(Object.keys(candidateRes.body).sort()).toEqual([
      'assessment_id',
      'assessment_title',
      'attempt_id',
      'attempt_number',
      'created_at',
      'has_review',
      'is_pending',
      'latest_decision_at',
      'outcome_explanation',
      'status',
    ]);

    const forbiddenFragments = [
      'CONFIDENTIAL_INTERMEDIATE_ADMIN_RATIONALE',
      'CONFIDENTIAL_FINAL_ADMIN_RATIONALE_TEXT',
      adminUserId,
      'reviewer_id',
      'admin_id',
      'audit_history',
      'DECISION_RECORDED',
      'STATUS_CHANGED',
      'TAB_HIDDEN',
      'MULTIPLE_FACES_DETECTED',
      'CAMERA_DISCONNECTED',
      'INTERNAL_BROWSER_TRIGGER_SECRET',
      'CAMERA_MULTI_FACE_INTERNAL_SECRET',
      'HARDWARE_DISCONNECT_SECRET',
      'INTERNAL_TRIGGER_REASON_SECRET',
      '0.9412',
      'face_count',
      'detector_backend',
      'mediapipe',
      'trigger_reason',
      'event_counts',
      'summary',
      'opt-right',
      'Exponential backoff with idempotency keys',
      'correct_option_id',
      'SECRET_EVALUATOR_OVERALL_FEEDBACK',
    ];

    for (const fragment of forbiddenFragments) {
      expect(candidateRes.rawText).not.toContain(fragment);
    }
  });

  it('keeps assessment scores, pass/fail status, Skill Passport evidence, and employer discovery separated from integrity review outcomes', async () => {
    const { attemptId, submissionId } = await createCandidateAttemptWithSubmission({
      passedSubmission: true,
      withSensitiveEvents: true,
    });

    const submissionBefore = { ...store.submissions.get(submissionId)! };
    const passportBefore = await apiFetch<{
      summary: { verified_skills_count: number; total_evidence_count: number };
      verified_skills: Array<{ skill: { id: string }; evidence_count: number }>;
    }>('/api/v1/candidate/passport/', { token: candidateToken });

    expect(submissionBefore.passed).toBe(true);
    expect(submissionBefore.final_percentage).toBe(100);
    expect(passportBefore.body.summary.verified_skills_count).toBe(1);

    const decisionRes = await apiFetch(
      `/api/v1/admin/integrity-reviews/${attemptId}/decision/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          status: 'VIOLATION_CONFIRMED',
          rationale: 'Confirmed second individual visible during assessment.',
        }),
      },
    );
    expect(decisionRes.status).toBe(200);

    const candidateReviewRes = await apiFetch<CandidateIntegrityReviewResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/`,
      { token: candidateToken },
    );
    expect(candidateReviewRes.status).toBe(200);
    expect(candidateReviewRes.body.status).toBe('VIOLATION_CONFIRMED');

    const submissionAfter = store.submissions.get(submissionId)!;
    expect(submissionAfter.final_score).toBe(submissionBefore.final_score);
    expect(submissionAfter.final_percentage).toBe(submissionBefore.final_percentage);
    expect(submissionAfter.passed).toBe(true);
    expect(submissionAfter.status).toBe(submissionBefore.status);

    const passportAfter = await apiFetch<{
      summary: { verified_skills_count: number; total_evidence_count: number };
      verified_skills: Array<{ skill: { id: string }; evidence_count: number }>;
    }>('/api/v1/candidate/passport/', { token: candidateToken });
    expect(passportAfter.status).toBe(200);
    expect(passportAfter.body.summary.verified_skills_count).toBe(
      passportBefore.body.summary.verified_skills_count,
    );
    expect(passportAfter.body.summary.total_evidence_count).toBe(
      passportBefore.body.summary.total_evidence_count,
    );

    const employerPassportRes = await apiFetch<Record<string, unknown>>(
      `/api/v1/employer/candidates/${candidateUserId}/passport/`,
      { token: employerToken },
    );
    expect(employerPassportRes.status).toBe(200);
    expect(employerPassportRes.rawText).not.toContain('VIOLATION_CONFIRMED');
    expect(employerPassportRes.rawText).not.toContain('integrity_review');
  });
});
