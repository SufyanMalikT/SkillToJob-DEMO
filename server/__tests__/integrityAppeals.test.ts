import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { CANDIDATE_APPEAL_STATUS_EXPLANATIONS } from '../integrityAppeals.ts';
import {
  clearStore,
  ensureIntegrityReviewForAttempt,
  getIntegrityAppealAuditLogsForAppeal,
  getIntegrityReviewAuditLogsForAttempt,
  recordIntegrityEvent,
  seedInitialData,
  store,
  type IntegrityAppealStatus,
  type IntegrityReviewStatus,
} from '../store.ts';

interface AuthResponse {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface CandidateAppealResponse {
  attempt_id: string;
  attempt_number: number;
  assessment_id: string;
  assessment_title: string;
  review_status: IntegrityReviewStatus | null;
  has_appeal: boolean;
  is_eligible: boolean;
  ineligible_reason: string | null;
  appeal: {
    id: string;
    attempt_id: string;
    review_id: string;
    original_decision_status: IntegrityReviewStatus;
    status: IntegrityAppealStatus;
    is_pending: boolean;
    explanation: string;
    outcome_explanation: string;
    created_at: string;
    updated_at: string;
    final_decision_at: string | null;
  } | null;
}

describe('Candidate Appeals & Admin Appeal Decisions — Milestone 5B Backend', () => {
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
        email: 'candidate.appeal.5b@skilltojob.dev',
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
        email: 'other.appeal.5b@skilltojob.dev',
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

  async function createAttemptWithReviewStatus(
    targetReviewStatus: IntegrityReviewStatus | null,
    options?: { withSensitiveEvents?: boolean; passedSubmission?: boolean },
  ) {
    const assessmentRes = await apiFetch<{ id: string; title: string }>(
      '/api/v1/admin/assessments/',
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: `Appeal Assessment (${targetReviewStatus ?? 'NO_REVIEW'})`,
          description: 'Practical distributed systems verification.',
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

    const chosenOption = options?.passedSubmission === false ? 'opt-wrong' : 'opt-right';
    await apiFetch(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({ task_id: taskId, selected_option_id: chosenOption }),
    });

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
        eventType: 'CAMERA_DISCONNECTED',
        metadata: { reason: 'HARDWARE_DISCONNECT_SECRET' },
      });
      recordIntegrityEvent({
        attemptId,
        candidateId: candidateUserId,
        category: 'CAMERA',
        eventType: 'MULTIPLE_FACES_DETECTED',
        metadata: { confidence: 0.96, face_count: 2, detector_backend: 'mediapipe' },
      });
    }

    const submitRes = await apiFetch<{ id: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: candidateToken,
    });
    expect(submitRes.status).toBe(201);
    const submissionId = submitRes.body.id;

    let reviewId: string | null = null;
    if (targetReviewStatus !== null) {
      const attemptRecord = store.attempts.get(attemptId)!;
      attemptRecord.integrity_review_required = true;
      const review = ensureIntegrityReviewForAttempt(attemptRecord, {
        triggerReason: 'SECRET_TRIGGER_REASON_FOR_TEST',
      })!;
      reviewId = review.id;

      if (targetReviewStatus !== 'PENDING') {
        const decisionRes = await apiFetch(
          `/api/v1/admin/integrity-reviews/${attemptId}/decision/`,
          {
            method: 'POST',
            token: adminToken,
            body: JSON.stringify({
              status: targetReviewStatus,
              rationale: `ORIGINAL_REVIEW_RATIONALE_${targetReviewStatus}`,
            }),
          },
        );
        expect(decisionRes.status).toBe(200);
      }
    }

    return { assessmentId, assessmentTitle: assessmentRes.body.title, attemptId, submissionId, reviewId };
  }

  it('enforces authentication, role restrictions, and strict 404 ownership across candidate & admin appeal endpoints', async () => {
    const { attemptId } = await createAttemptWithReviewStatus('WARNING_ISSUED');

    // Candidate endpoints: 401 when unauthenticated
    expect(
      (await apiFetch(`/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`)).status,
    ).toBe(401);
    expect(
      (
        await apiFetch(`/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`, {
          method: 'POST',
          body: JSON.stringify({ explanation: 'Valid candidate explanation exceeding twenty chars.' }),
        })
      ).status,
    ).toBe(401);

    // Candidate endpoints: 403 for EMPLOYER and ADMIN
    expect(
      (
        await apiFetch(`/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`, {
          token: employerToken,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await apiFetch(`/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`, {
          token: adminToken,
        })
      ).status,
    ).toBe(403);

    // Candidate endpoints: 404 when owned by another candidate or missing attempt
    const otherGet = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      { token: otherCandidateToken },
    );
    expect(otherGet.status).toBe(404);
    expect(otherGet.body.detail).toBe('Assessment attempt not found.');

    const otherPost = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: otherCandidateToken,
        body: JSON.stringify({ explanation: 'Unauthorized attempt to appeal someone else record.' }),
      },
    );
    expect(otherPost.status).toBe(404);

    // Submit valid appeal as owner
    const createRes = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'My external webcam USB hub reset briefly before reconnecting cleanly.',
        }),
      },
    );
    expect(createRes.status).toBe(201);
    const appealId = createRes.body.appeal!.id;

    // Admin endpoints: 401 unauth, 403 CANDIDATE & EMPLOYER
    expect((await apiFetch('/api/v1/admin/integrity-appeals/')).status).toBe(401);
    expect(
      (await apiFetch('/api/v1/admin/integrity-appeals/', { token: candidateToken })).status,
    ).toBe(403);
    expect(
      (await apiFetch('/api/v1/admin/integrity-appeals/', { token: employerToken })).status,
    ).toBe(403);
    expect(
      (await apiFetch(`/api/v1/admin/integrity-appeals/${appealId}/`, { token: candidateToken }))
        .status,
    ).toBe(403);
    expect(
      (
        await apiFetch(`/api/v1/admin/integrity-appeals/${appealId}/decision/`, {
          method: 'POST',
          token: candidateToken,
          body: JSON.stringify({ status: 'OVERTURNED', rationale: 'Not allowed for candidate' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await apiFetch(`/api/v1/admin/integrity-appeals/${appealId}/decision/`, {
          method: 'POST',
          token: employerToken,
          body: JSON.stringify({ status: 'OVERTURNED', rationale: 'Not allowed for employer' }),
        })
      ).status,
    ).toBe(403);
  });

  it('allows appeals ONLY for WARNING_ISSUED and VIOLATION_CONFIRMED and rejects PENDING, UNDER_REVIEW, CLEARED, and unflagged attempts', async () => {
    const ineligibleStatuses: Array<IntegrityReviewStatus | null> = [
      null,
      'PENDING',
      'UNDER_REVIEW',
      'CLEARED',
    ];

    for (const status of ineligibleStatuses) {
      const { attemptId } = await createAttemptWithReviewStatus(status);

      const getRes = await apiFetch<CandidateAppealResponse>(
        `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
        { token: candidateToken },
      );
      expect(getRes.status).toBe(200);
      expect(getRes.body.is_eligible).toBe(false);
      expect(getRes.body.has_appeal).toBe(false);
      expect(getRes.body.appeal).toBeNull();
      expect(getRes.body.ineligible_reason).toBeTruthy();

      const postRes = await apiFetch<{ detail: string }>(
        `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
        {
          method: 'POST',
          token: candidateToken,
          body: JSON.stringify({
            explanation: 'Providing at least twenty characters for ineligible check.',
          }),
        },
      );
      expect(postRes.status).toBe(400);
      expect(postRes.body.detail).toBeTruthy();
    }

    const eligibleStatuses: IntegrityReviewStatus[] = ['WARNING_ISSUED', 'VIOLATION_CONFIRMED'];
    for (const status of eligibleStatuses) {
      const { attemptId, reviewId } = await createAttemptWithReviewStatus(status);

      const getRes = await apiFetch<CandidateAppealResponse>(
        `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
        { token: candidateToken },
      );
      expect(getRes.status).toBe(200);
      expect(getRes.body.is_eligible).toBe(true);
      expect(getRes.body.has_appeal).toBe(false);

      const postRes = await apiFetch<CandidateAppealResponse>(
        `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
        {
          method: 'POST',
          token: candidateToken,
          body: JSON.stringify({
            explanation: '  Network interruption caused temporary frame drop during question 1.  ',
            // Attempted privilege/status escalation fields must be ignored
            status: 'OVERTURNED',
            reviewer_id: 'attacker-id',
          }),
        },
      );
      expect(postRes.status).toBe(201);
      expect(postRes.body.has_appeal).toBe(true);
      expect(postRes.body.is_eligible).toBe(false);
      expect(postRes.body.appeal?.status).toBe('SUBMITTED');
      expect(postRes.body.appeal?.original_decision_status).toBe(status);
      expect(postRes.body.appeal?.review_id).toBe(reviewId);
      expect(postRes.body.appeal?.explanation).toBe(
        'Network interruption caused temporary frame drop during question 1.',
      );
      expect(postRes.body.appeal?.outcome_explanation).toBe(
        CANDIDATE_APPEAL_STATUS_EXPLANATIONS.SUBMITTED,
      );
    }
  });

  it('validates candidate explanation length and prevents duplicate appeals with 409 Conflict', async () => {
    const { attemptId } = await createAttemptWithReviewStatus('WARNING_ISSUED');

    // Too short / blank / non-string / too long
    for (const payload of [
      {},
      { explanation: '     ' },
      { explanation: 12345 },
      { explanation: 'Short explanation' },
      { explanation: 'x'.repeat(3001) },
    ]) {
      const invalidRes = await apiFetch<{ explanation?: string[]; detail?: string }>(
        `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
        {
          method: 'POST',
          token: candidateToken,
          body: JSON.stringify(payload),
        },
      );
      expect(invalidRes.status).toBe(400);
    }

    const first = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'Webcam cable loosened briefly and was plugged right back in.',
        }),
      },
    );
    expect(first.status).toBe(201);

    // Duplicate appeal submission rejected
    const duplicate = await apiFetch<{ detail: string }>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'Trying to submit a second explanation for the same decision.',
        }),
      },
    );
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.detail).toContain('already been submitted');
  });

  it('supports admin queue search, status & original decision filters, pagination, and detail payload exclusion of raw telemetry/answers', async () => {
    const warningCase = await createAttemptWithReviewStatus('WARNING_ISSUED', {
      withSensitiveEvents: true,
    });
    const violationCase = await createAttemptWithReviewStatus('VIOLATION_CONFIRMED', {
      withSensitiveEvents: true,
    });

    const appeal1Res = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${warningCase.attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'Power fluctuation unplugged external monitor and USB webcam momentarily.',
        }),
      },
    );
    const appeal2Res = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${violationCase.attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'Roommate walked behind my desk briefly while retrieving textbooks.',
        }),
      },
    );

    const appeal1Id = appeal1Res.body.appeal!.id;
    const appeal2Id = appeal2Res.body.appeal!.id;

    // Move appeal2 to OVERTURNED so queue filters cover different statuses
    await apiFetch(`/api/v1/admin/integrity-appeals/${appeal2Id}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        status: 'OVERTURNED',
        rationale: 'Verified brief background pass-through without collaboration.',
      }),
    });

    const listAll = await apiFetch<{
      count: number;
      summary: { total: number; submitted: number; under_review: number; upheld: number; overturned: number };
      results: Array<{ id: string; status: string; original_decision_status: string }>;
    }>('/api/v1/admin/integrity-appeals/', { token: adminToken });

    expect(listAll.status).toBe(200);
    expect(listAll.body.count).toBe(2);
    expect(listAll.body.summary.total).toBe(2);
    expect(listAll.body.summary.submitted).toBe(1);
    expect(listAll.body.summary.overturned).toBe(1);

    const filterStatus = await apiFetch<{ count: number; results: Array<{ id: string }> }>(
      '/api/v1/admin/integrity-appeals/?status=SUBMITTED',
      { token: adminToken },
    );
    expect(filterStatus.body.count).toBe(1);
    expect(filterStatus.body.results[0].id).toBe(appeal1Id);

    const filterOrig = await apiFetch<{ count: number; results: Array<{ id: string }> }>(
      '/api/v1/admin/integrity-appeals/?original_decision_status=VIOLATION_CONFIRMED',
      { token: adminToken },
    );
    expect(filterOrig.body.count).toBe(1);
    expect(filterOrig.body.results[0].id).toBe(appeal2Id);

    const searchByAttempt = await apiFetch<{ count: number; results: Array<{ id: string }> }>(
      `/api/v1/admin/integrity-appeals/?search=${encodeURIComponent(warningCase.attemptId)}`,
      { token: adminToken },
    );
    expect(searchByAttempt.body.count).toBe(1);
    expect(searchByAttempt.body.results[0].id).toBe(appeal1Id);

    // Pagination page_size=1
    const page1 = await apiFetch<{
      count: number;
      page: number;
      total_pages: number;
      next: string | null;
      previous: string | null;
      results: Array<{ id: string }>;
    }>('/api/v1/admin/integrity-appeals/?page=1&page_size=1', { token: adminToken });
    expect(page1.status).toBe(200);
    expect(page1.body.count).toBe(2);
    expect(page1.body.total_pages).toBe(2);
    expect(page1.body.next).toContain('page=2');
    expect(page1.body.previous).toBeNull();
    expect(page1.body.results).toHaveLength(1);

    // Invalid status query -> 400
    expect(
      (await apiFetch('/api/v1/admin/integrity-appeals/?status=INVALID', { token: adminToken }))
        .status,
    ).toBe(400);

    // Admin detail omits raw telemetry and assessment answers
    const detailRes = await apiFetch<{
      appeal: { id: string; explanation: string };
      original_review: { id: string; status: string };
      audit_history: Array<{ action: string; new_status: string }>;
    }>(`/api/v1/admin/integrity-appeals/${appeal1Id}/`, { token: adminToken });

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.appeal.id).toBe(appeal1Id);
    expect(detailRes.body.original_review.status).toBe('WARNING_ISSUED');
    expect(detailRes.body.audit_history).toHaveLength(1);
    expect(detailRes.rawText).not.toContain('TAB_HIDDEN');
    expect(detailRes.rawText).not.toContain('CAMERA_DISCONNECTED');
    expect(detailRes.rawText).not.toContain('MULTIPLE_FACES_DETECTED');
    expect(detailRes.rawText).not.toContain('INTERNAL_BROWSER_TRIGGER_SECRET');
    expect(detailRes.rawText).not.toContain('correct_option_id');
    expect(detailRes.rawText).not.toContain('opt-right');

    // Nonexistent appeal detail -> 404
    expect(
      (await apiFetch('/api/v1/admin/integrity-appeals/missing-id/', { token: adminToken })).status,
    ).toBe(404);
  });

  it('enforces valid admin decision transitions, immutability once finalized, append-only audit trail, and strict privacy on candidate views', async () => {
    const { attemptId, reviewId } = await createAttemptWithReviewStatus('VIOLATION_CONFIRMED', {
      withSensitiveEvents: true,
    });

    const originalReviewBefore = { ...store.integrityReviews.get(reviewId!)! };
    const originalAuditCountBefore = getIntegrityReviewAuditLogsForAttempt(attemptId).length;

    const createRes = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'Fire alarm brief evacuation triggered browser inactivity and camera disconnect.',
        }),
      },
    );
    const appealId = createRes.body.appeal!.id;

    // Invalid rationale -> 400
    expect(
      (
        await apiFetch(`/api/v1/admin/integrity-appeals/${appealId}/decision/`, {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'ab' }),
        })
      ).status,
    ).toBe(400);

    // SUBMITTED -> UNDER_REVIEW
    const underReviewRes = await apiFetch<{
      appeal: { status: string; reviewer_id: string | null };
      audit_entry: { action: string; previous_status: string | null; new_status: string };
    }>(`/api/v1/admin/integrity-appeals/${appealId}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        status: 'UNDER_REVIEW',
        rationale: 'PRIVATE_APPEAL_RATIONALE_STEP_1: Checking facility incident timestamps.',
      }),
    });
    expect(underReviewRes.status).toBe(200);
    expect(underReviewRes.body.appeal.status).toBe('UNDER_REVIEW');
    expect(underReviewRes.body.appeal.reviewer_id).toBe(adminUserId);
    expect(underReviewRes.body.audit_entry.action).toBe('STATUS_CHANGED');

    // UNDER_REVIEW -> UNDER_REVIEW invalid
    expect(
      (
        await apiFetch(`/api/v1/admin/integrity-appeals/${appealId}/decision/`, {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ status: 'UNDER_REVIEW', rationale: 'Duplicate transition attempt.' }),
        })
      ).status,
    ).toBe(400);

    // UNDER_REVIEW -> UPHELD (final)
    const upheldRes = await apiFetch<{
      appeal: { status: string; final_decision_at: string | null };
      audit_entry: { action: string; previous_status: string | null; new_status: string };
    }>(`/api/v1/admin/integrity-appeals/${appealId}/decision/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        status: 'UPHELD',
        rationale: 'PRIVATE_APPEAL_RATIONALE_FINAL: No campus alert recorded during exam window.',
      }),
    });
    expect(upheldRes.status).toBe(200);
    expect(upheldRes.body.appeal.status).toBe('UPHELD');
    expect(upheldRes.body.appeal.final_decision_at).toBeTruthy();
    expect(upheldRes.body.audit_entry.action).toBe('DECISION_RECORDED');

    // Finalized UPHELD appeal cannot be changed to OVERTURNED or anything else
    const mutateFinalRes = await apiFetch<{ detail: string }>(
      `/api/v1/admin/integrity-appeals/${appealId}/decision/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          status: 'OVERTURNED',
          rationale: 'Attempting post-finalization reversal.',
        }),
      },
    );
    expect(mutateFinalRes.status).toBe(400);
    expect(mutateFinalRes.body.detail).toContain('Cannot change appeal status once a final decision');

    // Append-only appeal audit logs have all 3 transitions
    const appealLogs = getIntegrityAppealAuditLogsForAppeal(appealId);
    expect(appealLogs.map((entry) => entry.action)).toEqual([
      'APPEAL_SUBMITTED',
      'STATUS_CHANGED',
      'DECISION_RECORDED',
    ]);

    // Original integrity review & its audit logs are completely untouched
    const originalReviewAfter = store.integrityReviews.get(reviewId!)!;
    expect(originalReviewAfter).toEqual(originalReviewBefore);
    expect(getIntegrityReviewAuditLogsForAttempt(attemptId)).toHaveLength(originalAuditCountBefore);

    // Candidate GET response strictly omits admin rationale, reviewer_id, and audit history
    const candidateGetAfter = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      { token: candidateToken },
    );
    expect(candidateGetAfter.status).toBe(200);
    expect(candidateGetAfter.body.appeal?.status).toBe('UPHELD');
    expect(candidateGetAfter.body.appeal?.outcome_explanation).toBe(
      CANDIDATE_APPEAL_STATUS_EXPLANATIONS.UPHELD,
    );
    expect(candidateGetAfter.rawText).not.toContain('PRIVATE_APPEAL_RATIONALE_STEP_1');
    expect(candidateGetAfter.rawText).not.toContain('PRIVATE_APPEAL_RATIONALE_FINAL');
    expect(candidateGetAfter.rawText).not.toContain('ORIGINAL_REVIEW_RATIONALE');
    expect(candidateGetAfter.rawText).not.toContain(adminUserId);
    expect(candidateGetAfter.rawText).not.toContain('reviewer_id');
    expect(candidateGetAfter.rawText).not.toContain('admin_rationale');
    expect(candidateGetAfter.rawText).not.toContain('audit_history');
  });

  it('guarantees overturning an appeal leaves assessment scores, pass/fail, Skill Passport evidence, and employer discovery unchanged', async () => {
    const { attemptId, submissionId, reviewId } = await createAttemptWithReviewStatus(
      'VIOLATION_CONFIRMED',
      { passedSubmission: true, withSensitiveEvents: true },
    );

    const submissionBefore = { ...store.submissions.get(submissionId)! };
    const passportBefore = await apiFetch<{
      summary: { verified_skills_count: number; total_evidence_count: number };
    }>('/api/v1/candidate/passport/', { token: candidateToken });

    const submitAppeal = await apiFetch<CandidateAppealResponse>(
      `/api/v1/candidate/attempts/${attemptId}/integrity-review/appeal/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          explanation: 'Verified external webcam hardware failure documented with IT support.',
        }),
      },
    );
    expect(submitAppeal.status).toBe(201);
    const appealId = submitAppeal.body.appeal!.id;

    // Directly overturn from SUBMITTED -> OVERTURNED
    const overturnRes = await apiFetch<{ appeal: { status: string } }>(
      `/api/v1/admin/integrity-appeals/${appealId}/decision/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          status: 'OVERTURNED',
          rationale: 'Documented webcam hardware driver crash.',
        }),
      },
    );
    expect(overturnRes.status).toBe(200);
    expect(overturnRes.body.appeal.status).toBe('OVERTURNED');

    // Original review record stays preserved at VIOLATION_CONFIRMED
    expect(store.integrityReviews.get(reviewId!)?.status).toBe('VIOLATION_CONFIRMED');

    // Submission score, percentage, pass/fail, and status remain identical
    const submissionAfter = store.submissions.get(submissionId)!;
    expect(submissionAfter.final_score).toBe(submissionBefore.final_score);
    expect(submissionAfter.final_percentage).toBe(submissionBefore.final_percentage);
    expect(submissionAfter.passed).toBe(true);
    expect(submissionAfter.status).toBe(submissionBefore.status);

    // Skill Passport evidence remains identical
    const passportAfter = await apiFetch<{
      summary: { verified_skills_count: number; total_evidence_count: number };
    }>('/api/v1/candidate/passport/', { token: candidateToken });
    expect(passportAfter.body.summary.verified_skills_count).toBe(
      passportBefore.body.summary.verified_skills_count,
    );
    expect(passportAfter.body.summary.total_evidence_count).toBe(
      passportBefore.body.summary.total_evidence_count,
    );

    // Employer candidate passport never exposes appeal or integrity review data
    const employerPassport = await apiFetch<Record<string, unknown>>(
      `/api/v1/employer/candidates/${candidateUserId}/passport/`,
      { token: employerToken },
    );
    expect(employerPassport.status).toBe(200);
    expect(employerPassport.rawText).not.toContain('OVERTURNED');
    expect(employerPassport.rawText).not.toContain('appeal');
    expect(employerPassport.rawText).not.toContain('integrity_review');
  });
});
