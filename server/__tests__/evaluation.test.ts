import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store } from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface AdminSubmissionSummary {
  id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  candidate: { id: string; full_name: string; email: string };
  status: string;
  objective_score: number;
  objective_max_points: number;
  pending_manual_tasks: number;
  manual_score: number | null;
  final_score: number | null;
  final_percentage: number | null;
  passed: boolean | null;
}

interface AdminSubmissionDetail extends AdminSubmissionSummary {
  overall_feedback: string | null;
  evaluation: {
    id: string;
    reviewer_id: string;
    reviewed_at: string;
    overall_feedback: string;
    total_manual_score: number;
    final_score: number;
    final_percentage: number;
    passed: boolean;
    task_evaluations: Array<{
      task_id: string;
      raw_criterion_score: number;
      task_score: number;
      capped_at_max_points: boolean;
      criterion_scores: Array<{ criterion_id: string; score: number; max_points: number }>;
    }>;
    verified_skill_ids: string[];
    unmatched_assessment_skill_ids: string[];
  } | null;
  verified_skills: Array<{ id: string; name: string }>;
  unmatched_assessment_skills: Array<{ id: string; name: string }>;
  responses_snapshot: Array<{
    task_id: string;
    response_text: string;
    selected_option_id: string;
    score: number | null;
  }>;
  tasks: Array<{
    task_id: string;
    task_title: string;
    task_type: string;
    max_points: number;
    response_text: string;
    criteria: Array<{ id: string; title: string; max_points: number }>;
  }>;
}

describe('Admin Evaluation & Skill Verification API', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let candidateToken = '';
  let employerToken = '';

  const ASSESSMENT_1_ID = '44444444-4444-4444-8444-444444444401';
  const ASSESSMENT_2_ID = '44444444-4444-4444-8444-444444444402';
  const TASK_1_MCQ = '55555555-5555-4555-8555-555555555501';
  const TASK_2_SHORT = '55555555-5555-4555-8555-555555555502';
  const TASK_3_PRACTICAL = '55555555-5555-4555-8555-555555555503';
  const TASK_4_PRACTICAL = '55555555-5555-4555-8555-555555555504';

  const CRIT_T2_1 = '66666666-6666-4666-8666-666666666602';
  const CRIT_T2_2 = '66666666-6666-4666-8666-666666666603';
  const CRIT_T3_1 = '66666666-6666-4666-8666-666666666604';
  const CRIT_T3_2 = '66666666-6666-4666-8666-666666666605';
  const CRIT_T4_1 = '66666666-6666-4666-8666-666666666606';
  const CRIT_MCQ_1 = '66666666-6666-4666-8666-666666666601';

  const SKILL_TYPESCRIPT = '11111111-1111-4111-8111-111111111101';
  const SKILL_REACT = '11111111-1111-4111-8111-111111111102';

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
    const res = await api<AuthPayload>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function registerCandidate(email: string): Promise<{ token: string; userId: string }> {
    const res = await api<AuthPayload>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: 'StrongPassword99!',
        first_name: 'Eval',
        last_name: 'Tester',
        role: 'CANDIDATE',
      }),
    });
    expect(res.status).toBe(201);
    return { token: res.data.tokens.access, userId: res.data.user.id };
  }

  async function createAndSubmitAssessment1(token: string, mcqOption: string): Promise<string> {
    const startRes = await api<{ id: string }>(`/api/v1/assessments/${ASSESSMENT_1_ID}/start/`, {
      method: 'POST',
      token,
    });
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: TASK_1_MCQ, selected_option_id: mcqOption }),
    });
    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        task_id: TASK_2_SHORT,
        response_text: 'Use SELECT FOR UPDATE when write contention is high.',
      }),
    });
    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        task_id: TASK_3_PRACTICAL,
        response_text: 'Enforce unique idempotency keys with payload hash checks.',
      }),
    });

    const submitRes = await api<{ id: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token,
    });
    expect(submitRes.status).toBe(201);
    return submitRes.data.id;
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    adminToken = await login('admin@skilltojob.dev');
    candidateToken = await login('candidate@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('enforces auth and ADMIN RBAC on submission review and evaluation endpoints, and rejects candidate self-verification', async () => {
    const { token } = await registerCandidate('rbac-eval@skilltojob.dev');
    const submissionId = await createAndSubmitAssessment1(token, 'opt-1');

    // Unauthenticated
    const unauthList = await api('/api/v1/admin/submissions/');
    expect(unauthList.status).toBe(401);
    const unauthDetail = await api(`/api/v1/admin/submissions/${submissionId}/`);
    expect(unauthDetail.status).toBe(401);
    const unauthEval = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      body: JSON.stringify({ criterion_scores: [], overall_feedback: '' }),
    });
    expect(unauthEval.status).toBe(401);

    // Candidate & Employer blocked (403)
    for (const nonAdminToken of [candidateToken, employerToken]) {
      expect((await api('/api/v1/admin/submissions/', { token: nonAdminToken })).status).toBe(403);
      expect(
        (await api(`/api/v1/admin/submissions/${submissionId}/`, { token: nonAdminToken })).status,
      ).toBe(403);
      expect(
        (
          await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
            method: 'POST',
            token: nonAdminToken,
            body: JSON.stringify({ criterion_scores: [], overall_feedback: '' }),
          })
        ).status,
      ).toBe(403);
    }

    // Candidate cannot self-verify skill on profile
    const selfVerify = await api<{ is_verified?: string[] }>('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({
        skill_id: SKILL_TYPESCRIPT,
        proficiency_level: 'EXPERT',
        is_verified: true,
      }),
    });
    expect(selfVerify.status).toBe(400);
    expect(selfVerify.data.is_verified?.[0]).toMatch(/cannot be self-assigned/i);
  });

  it('allows admin to list/filter submissions and view immutable snapshot detail without answer keys, and returns 404 for nonexistent submission', async () => {
    const { token } = await registerCandidate('queue-viewer@skilltojob.dev');
    const submissionId = await createAndSubmitAssessment1(token, 'opt-1');

    const listRes = await api<{ results: AdminSubmissionSummary[] }>(
      '/api/v1/admin/submissions/?status=PENDING_EVALUATION',
      { token: adminToken },
    );
    expect(listRes.status).toBe(200);
    const found = listRes.data.results.find((s) => s.id === submissionId);
    expect(found).toBeDefined();
    expect(found?.candidate.email).toBe('queue-viewer@skilltojob.dev');
    expect(found?.pending_manual_tasks).toBe(2);

    const detailRes = await api<AdminSubmissionDetail>(
      `/api/v1/admin/submissions/${submissionId}/`,
      { token: adminToken },
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.data.tasks.length).toBe(3);
    expect(JSON.stringify(detailRes.data)).not.toContain('correct_option');

    const missingDetail = await api('/api/v1/admin/submissions/nonexistent-id/', {
      token: adminToken,
    });
    expect(missingDetail.status).toBe(404);

    const missingEval = await api('/api/v1/admin/submissions/nonexistent-id/evaluate/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ criterion_scores: [], overall_feedback: '' }),
    });
    expect(missingEval.status).toBe(404);
  });

  it('rejects invalid criterion IDs, negative scores, scores above max, and missing manual evaluations', async () => {
    const { token } = await registerCandidate('validation-eval@skilltojob.dev');
    const submissionId = await createAndSubmitAssessment1(token, 'opt-1');

    // Invalid/unknown criterion ID
    const unknownCrit = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [{ criterion_id: 'fake-crit', score: 5 }],
        overall_feedback: 'Test',
      }),
    });
    expect(unknownCrit.status).toBe(400);

    // Criterion belonging to MCQ task (not manual) or another assessment's criterion (CRIT_T4_1)
    const foreignCrit = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [{ criterion_id: CRIT_T4_1, score: 10 }],
        overall_feedback: 'Test',
      }),
    });
    expect(foreignCrit.status).toBe(400);

    const mcqCrit = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [{ criterion_id: CRIT_MCQ_1, score: 10 }],
        overall_feedback: 'Test',
      }),
    });
    expect(mcqCrit.status).toBe(400);

    // Negative score rejected
    const negativeScore = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [
          { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_1, score: -1 },
          { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_2, score: 10 },
          { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_1, score: 20 },
          { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_2, score: 20 },
        ],
        overall_feedback: 'Negative',
      }),
    });
    expect(negativeScore.status).toBe(400);

    // Score above max_points rejected
    const aboveMax = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [
          { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_1, score: 16 },
          { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_2, score: 10 },
          { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_1, score: 20 },
          { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_2, score: 20 },
        ],
        overall_feedback: 'Too high',
      }),
    });
    expect(aboveMax.status).toBe(400);

    // Missing manual criterion score prevents finalization
    const missingManual = await api(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [
          { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_1, score: 12 },
          { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_2, score: 12 },
          { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_1, score: 20 },
        ],
        overall_feedback: 'Incomplete',
      }),
    });
    expect(missingManual.status).toBe(400);
  });

  it('computes final score & percentage accurately, verifies matching skills only on pass, blocks duplicates, and keeps snapshot immutable', async () => {
    // Use seeded candidate Ada Lovelace (already has TypeScript candidate skill, NOT React)
    const start2 = await api<{ id: string }>(`/api/v1/assessments/${ASSESSMENT_2_ID}/start/`, {
      method: 'POST',
      token: candidateToken,
    });
    expect(start2.status).toBe(201);
    const attempt2Id = start2.data.id;

    await api(`/api/v1/attempts/${attempt2Id}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({
        task_id: TASK_4_PRACTICAL,
        response_text: 'type AsyncState<T> = { status: "idle" } | { status: "success"; data: T }',
      }),
    });

    const submit2 = await api<{ id: string; responses_snapshot: unknown[] }>(
      `/api/v1/attempts/${attempt2Id}/submit/`,
      {
        method: 'POST',
        token: candidateToken,
      },
    );
    expect(submit2.status).toBe(201);
    const submissionId = submit2.data.id;
    const preEvalAdminDetail = await api<AdminSubmissionDetail>(
      `/api/v1/admin/submissions/${submissionId}/`,
      { method: 'GET', token: adminToken },
    );
    expect(preEvalAdminDetail.status).toBe(200);
    const originalSnapshotJson = JSON.stringify(preEvalAdminDetail.data.responses_snapshot);

    // Verify TypeScript skill starts unverified
    const skillsBefore = await api<Array<{ skill: { id: string }; is_verified: boolean }>>(
      '/api/v1/candidate/skills/',
      { token: candidateToken },
    );
    expect(skillsBefore.data.find((s) => s.skill.id === SKILL_TYPESCRIPT)?.is_verified).toBe(
      false,
    );

    // Evaluate with passing score (42 / 50 = 84% >= 75%) while 2 retakes still remain
    const evalRes = await api<AdminSubmissionDetail>(
      `/api/v1/admin/submissions/${submissionId}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          criterion_scores: [{ task_id: TASK_4_PRACTICAL, criterion_id: CRIT_T4_1, score: 42 }],
          overall_feedback: 'Strong discriminated union modeling.',
        }),
      },
    );
    expect(evalRes.status).toBe(200);
    expect(evalRes.data.status).toBe('EVALUATED');
    expect(evalRes.data.manual_score).toBe(42);
    expect(evalRes.data.final_score).toBe(42);
    expect(evalRes.data.final_percentage).toBe(84);
    expect(evalRes.data.passed).toBe(true);
    expect(evalRes.data.evaluation?.overall_feedback).toBe('Strong discriminated union modeling.');
    expect(evalRes.data.evaluation?.reviewer_id).toBe('22222222-2222-4222-8222-222222222203');
    // Retake window is still open (1/3 attempts), so skill verification is deferred
    expect(evalRes.data.verified_skills).toEqual([]);
    expect(evalRes.data.unmatched_assessment_skills).toEqual([]);

    // Submitted snapshot remained identical
    expect(JSON.stringify(evalRes.data.responses_snapshot)).toBe(originalSnapshotJson);

    // Candidate profile skill stays unverified while retakes remain open
    const skillsWhileRetakesOpen = await api<Array<{ skill: { id: string }; is_verified: boolean }>>(
      '/api/v1/candidate/skills/',
      { token: candidateToken },
    );
    expect(
      skillsWhileRetakesOpen.data.find((s) => s.skill.id === SKILL_TYPESCRIPT)?.is_verified,
    ).toBe(false);

    // Exhaust the remaining 2 attempts so retake window closes
    for (let i = 0; i < 2; i += 1) {
      const nextAttempt = await api<{ id: string }>(`/api/v1/assessments/${ASSESSMENT_2_ID}/start/`, {
        method: 'POST',
        token: candidateToken,
      });
      expect(nextAttempt.status).toBe(201);
      await api(`/api/v1/attempts/${nextAttempt.data.id}/submit/`, {
        method: 'POST',
        token: candidateToken,
      });
    }

    // Candidate profile skill TypeScript is now verified; React was NOT fabricated
    const skillsAfter = await api<Array<{ skill: { id: string }; is_verified: boolean }>>(
      '/api/v1/candidate/skills/',
      { token: candidateToken },
    );
    expect(skillsAfter.data.find((s) => s.skill.id === SKILL_TYPESCRIPT)?.is_verified).toBe(true);
    expect(skillsAfter.data.find((s) => s.skill.id === SKILL_REACT)).toBeUndefined();

    // Duplicate evaluation rejected
    const dupEval = await api<{ detail: string }>(
      `/api/v1/admin/submissions/${submissionId}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          criterion_scores: [{ task_id: TASK_4_PRACTICAL, criterion_id: CRIT_T4_1, score: 30 }],
          overall_feedback: 'Re-score attempt',
        }),
      },
    );
    expect(dupEval.status).toBe(400);
    expect(dupEval.data.detail).toMatch(/already been finalized/i);

    // Appears under EVALUATED queue filter and not PENDING_EVALUATION
    const evalQueue = await api<{ results: AdminSubmissionSummary[] }>(
      '/api/v1/admin/submissions/?status=EVALUATED',
      { token: adminToken },
    );
    expect(evalQueue.data.results.some((s) => s.id === submissionId)).toBe(true);
  });

  it('does not verify candidate skills on a failing evaluation and handles combined MCQ + manual scoring', async () => {
    const { token } = await registerCandidate('failing-eval@skilltojob.dev');

    // Add TypeScript to this candidate's profile and verify it stays unverified on fail
    await api('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({ skill_id: SKILL_TYPESCRIPT, proficiency_level: 'INTERMEDIATE' }),
    });

    const start = await api<{ id: string }>(`/api/v1/assessments/${ASSESSMENT_2_ID}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${start.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        task_id: TASK_4_PRACTICAL,
        response_text: 'Minimal answer.',
      }),
    });
    const submit = await api<{ id: string }>(`/api/v1/attempts/${start.data.id}/submit/`, {
      method: 'POST',
      token,
    });

    const evalFail = await api<AdminSubmissionDetail>(
      `/api/v1/admin/submissions/${submit.data.id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          criterion_scores: [{ task_id: TASK_4_PRACTICAL, criterion_id: CRIT_T4_1, score: 25 }],
          overall_feedback: 'Incomplete type narrowing.',
        }),
      },
    );
    expect(evalFail.status).toBe(200);
    expect(evalFail.data.final_score).toBe(25);
    expect(evalFail.data.final_percentage).toBe(50);
    expect(evalFail.data.passed).toBe(false);
    expect(evalFail.data.verified_skills).toEqual([]);

    const skills = await api<Array<{ skill: { id: string }; is_verified: boolean }>>(
      '/api/v1/candidate/skills/',
      { token },
    );
    expect(skills.data.find((s) => s.skill.id === SKILL_TYPESCRIPT)?.is_verified).toBe(false);

    // Combined MCQ (20/20) + Manual (30/30 + 25/50) = 75/100 (75% >= 70% pass)
    const sub1Id = await createAndSubmitAssessment1(token, 'opt-1');
    const evalCombined = await api<AdminSubmissionDetail>(
      `/api/v1/admin/submissions/${sub1Id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          criterion_scores: [
            { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_1, score: 15 },
            { task_id: TASK_2_SHORT, criterion_id: CRIT_T2_2, score: 15 },
            { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_1, score: 15 },
            { task_id: TASK_3_PRACTICAL, criterion_id: CRIT_T3_2, score: 10 },
          ],
          overall_feedback: 'Good API reasoning.',
        }),
      },
    );
    expect(evalCombined.status).toBe(200);
    expect(evalCombined.data.objective_score).toBe(20);
    expect(evalCombined.data.manual_score).toBe(55);
    expect(evalCombined.data.final_score).toBe(75);
    expect(evalCombined.data.final_percentage).toBe(75);
    expect(evalCombined.data.passed).toBe(true);
  });

  it('caps task manual score at task.points when rubric criteria exceed task.points without altering assessment definitions', async () => {
    const createRes = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Rubric Cap Edge Case',
        description: 'Tests criterion sum exceeding task points.',
        instructions: 'Answer clearly.',
        difficulty: 'BEGINNER',
        duration_minutes: 20,
        max_attempts: 2,
        passing_score: 70,
      }),
    });
    const assessmentId = createRes.data.id;

    const taskRes = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Short Design Task',
        prompt: 'Explain idempotency.',
        task_type: 'SHORT_ANSWER',
        order: 1,
        points: 20,
        config: {},
      }),
    });
    const taskId = taskRes.data.id;

    const c1 = await api<{ id: string }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${taskId}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ title: 'Clarity', description: '', max_points: 15, order: 1 }),
      },
    );
    const c2 = await api<{ id: string }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${taskId}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ title: 'Depth', description: '', max_points: 15, order: 2 }),
      },
    );

    await api(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    const { token } = await registerCandidate('cap-edge@skilltojob.dev');
    const start = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${start.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: taskId, response_text: 'Idempotency key prevents duplicates.' }),
    });
    const submit = await api<{ id: string }>(`/api/v1/attempts/${start.data.id}/submit/`, {
      method: 'POST',
      token,
    });

    const evalCap = await api<AdminSubmissionDetail>(
      `/api/v1/admin/submissions/${submit.data.id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          criterion_scores: [
            { task_id: taskId, criterion_id: c1.data.id, score: 15 },
            { task_id: taskId, criterion_id: c2.data.id, score: 15 },
          ],
          overall_feedback: 'Full marks capped at task max.',
        }),
      },
    );
    expect(evalCap.status).toBe(200);
    expect(evalCap.data.manual_score).toBe(20);
    expect(evalCap.data.final_score).toBe(20);
    expect(evalCap.data.final_percentage).toBe(100);
    expect(evalCap.data.evaluation?.task_evaluations[0]?.raw_criterion_score).toBe(30);
    expect(evalCap.data.evaluation?.task_evaluations[0]?.task_score).toBe(20);
    expect(evalCap.data.evaluation?.task_evaluations[0]?.capped_at_max_points).toBe(true);
    // Original criteria remain intact
    expect(store.criteria.get(c1.data.id)?.max_points).toBe(15);
    expect(store.tasks.get(taskId)?.points).toBe(20);
  });

  it('auto-grades MCQ-only submissions and automatically verifies matching existing skills only on pass without creating missing skills', async () => {
    const createRes = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'MCQ-Only TypeScript & React Check',
        description: 'Pure objective skill verification check.',
        instructions: 'Select the best option for each task.',
        difficulty: 'INTERMEDIATE',
        duration_minutes: 15,
        max_attempts: 3,
        passing_score: 70,
        skill_ids: [SKILL_TYPESCRIPT, SKILL_REACT],
      }),
    });
    expect(createRes.status).toBe(201);
    const assessmentId = createRes.data.id;

    const task1Res = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Strict Null Checks',
        prompt: 'What does strictNullChecks enforce?',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 10,
        config: {
          options: [
            { id: 'a', text: 'Separate null and undefined types' },
            { id: 'b', text: 'Disable all type inference' },
          ],
          correct_option_id: 'a',
        },
      }),
    });
    expect(task1Res.status).toBe(201);
    const mcqTask1 = task1Res.data.id;

    const task2Res = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Discriminated Unions',
        prompt: 'Which field enables exhaustive narrowing?',
        task_type: 'MULTIPLE_CHOICE',
        order: 2,
        points: 10,
        config: {
          options: [
            { id: 'x', text: 'A shared literal discriminant property' },
            { id: 'y', text: 'Using any on every branch' },
          ],
          correct_option_id: 'x',
        },
      }),
    });
    expect(task2Res.status).toBe(201);
    const mcqTask2 = task2Res.data.id;

    const publishRes = await api(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(publishRes.status).toBe(200);

    const { token } = await registerCandidate('mcq-auto-verify@skilltojob.dev');

    // Add only TypeScript (unverified); omit React so we verify missing skills are never created
    const addSkillRes = await api<{ id: string; is_verified: boolean; updated_at: string }>(
      '/api/v1/candidate/skills/',
      {
        method: 'POST',
        token,
        body: JSON.stringify({ skill_id: SKILL_TYPESCRIPT, proficiency_level: 'INTERMEDIATE' }),
      },
    );
    expect(addSkillRes.status).toBe(201);
    expect(addSkillRes.data.is_verified).toBe(false);
    const initialUpdatedAt = addSkillRes.data.updated_at;

    // 1. Failing MCQ-only submission (10 / 20 = 50% < 70%)
    const failStart = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    expect(failStart.status).toBe(201);

    await api(`/api/v1/attempts/${failStart.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask1, selected_option_id: 'a' }),
    });
    await api(`/api/v1/attempts/${failStart.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask2, selected_option_id: 'y' }),
    });

    const failSubmit = await api<{
      id: string;
      status: string;
      results_disclosed?: boolean;
      disclosure_status?: string;
      requires_manual_evaluation: boolean;
      objective_score: number | null;
      manual_score: number | null;
      final_score: number | null;
      final_percentage: number | null;
      passed: boolean | null;
      responses_snapshot: unknown[];
    }>(`/api/v1/attempts/${failStart.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(failSubmit.status).toBe(201);
    expect(failSubmit.data.status).toBe('AUTO_GRADED');
    expect(failSubmit.data.results_disclosed).toBe(false);
    expect(failSubmit.data.disclosure_status).toBe('WITHHELD_RETAKES_OPEN');
    expect(failSubmit.data.requires_manual_evaluation).toBe(false);
    expect(failSubmit.data.objective_score).toBeNull();
    expect(failSubmit.data.manual_score).toBeNull();
    expect(failSubmit.data.final_score).toBeNull();
    expect(failSubmit.data.final_percentage).toBeNull();
    expect(failSubmit.data.passed).toBeNull();
    expect(JSON.stringify(failSubmit.data.responses_snapshot)).not.toContain('correct_option');

    const skillsAfterFail = await api<
      Array<{ skill: { id: string }; is_verified: boolean; updated_at: string }>
    >('/api/v1/candidate/skills/', { token });
    expect(skillsAfterFail.status).toBe(200);
    const tsAfterFail = skillsAfterFail.data.find((s) => s.skill.id === SKILL_TYPESCRIPT);
    expect(tsAfterFail?.is_verified).toBe(false);
    expect(tsAfterFail?.updated_at).toBe(initialUpdatedAt);
    expect(skillsAfterFail.data.find((s) => s.skill.id === SKILL_REACT)).toBeUndefined();

    // 2. Passing MCQ-only submission (20 / 20 = 100% >= 70%), 1 retake still remaining -> withheld
    const passStart = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    expect(passStart.status).toBe(201);

    await api(`/api/v1/attempts/${passStart.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask1, selected_option_id: 'a' }),
    });
    await api(`/api/v1/attempts/${passStart.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask2, selected_option_id: 'x' }),
    });

    const passSubmit = await api<{
      id: string;
      status: string;
      results_disclosed?: boolean;
      requires_manual_evaluation: boolean;
      objective_score: number | null;
      manual_score: number | null;
      final_score: number | null;
      final_percentage: number | null;
      passed: boolean | null;
      responses_snapshot: unknown[];
    }>(`/api/v1/attempts/${passStart.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(passSubmit.status).toBe(201);
    expect(passSubmit.data.status).toBe('AUTO_GRADED');
    expect(passSubmit.data.results_disclosed).toBe(false);
    expect(passSubmit.data.objective_score).toBeNull();
    expect(passSubmit.data.final_score).toBeNull();
    expect(passSubmit.data.passed).toBeNull();
    expect(JSON.stringify(passSubmit.data.responses_snapshot)).not.toContain('correct_option');

    const skillsWhileRetakesOpen = await api<
      Array<{ skill: { id: string }; proficiency_level: string; is_verified: boolean; updated_at: string }>
    >('/api/v1/candidate/skills/', { token });
    expect(skillsWhileRetakesOpen.data.find((s) => s.skill.id === SKILL_TYPESCRIPT)?.is_verified).toBe(
      false,
    );

    // Duplicate submit is rejected and manual evaluation endpoint rejects AUTO_GRADED submissions
    const dupSubmit = await api(`/api/v1/attempts/${passStart.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(dupSubmit.status).toBe(400);

    const manualEvalAttempt = await api(
      `/api/v1/admin/submissions/${passSubmit.data.id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ criterion_scores: [], overall_feedback: 'Auto graded' }),
      },
    );
    expect(manualEvalAttempt.status).toBe(400);

    // 3. Final attempt (3/3): retake window closes -> disclosed and TypeScript verified, React NOT fabricated
    const repeatStart = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    expect(repeatStart.status).toBe(201);
    await api(`/api/v1/attempts/${repeatStart.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask1, selected_option_id: 'a' }),
    });
    await api(`/api/v1/attempts/${repeatStart.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask2, selected_option_id: 'x' }),
    });
    const repeatSubmit = await api<{
      id: string;
      results_disclosed?: boolean;
      objective_score: number | null;
      manual_score: number | null;
      final_score: number | null;
      final_percentage: number | null;
      passed: boolean | null;
    }>(`/api/v1/attempts/${repeatStart.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(repeatSubmit.status).toBe(201);
    expect(repeatSubmit.data.results_disclosed).toBe(true);
    expect(repeatSubmit.data.objective_score).toBe(20);
    expect(repeatSubmit.data.manual_score).toBe(0);
    expect(repeatSubmit.data.final_score).toBe(20);
    expect(repeatSubmit.data.final_percentage).toBe(100);
    expect(repeatSubmit.data.passed).toBe(true);

    const skillsAfterPass = await api<
      Array<{ skill: { id: string }; proficiency_level: string; is_verified: boolean; updated_at: string }>
    >('/api/v1/candidate/skills/', { token });
    const tsAfterPass = skillsAfterPass.data.find((s) => s.skill.id === SKILL_TYPESCRIPT);
    expect(tsAfterPass?.is_verified).toBe(true);
    expect(tsAfterPass?.proficiency_level).toBe('INTERMEDIATE');
    const verifiedAt = tsAfterPass?.updated_at;
    expect(skillsAfterPass.data.find((s) => s.skill.id === SKILL_REACT)).toBeUndefined();

    // Repeated reads do not churn already-verified skill timestamps
    const skillsAfterRepeat = await api<
      Array<{ skill: { id: string }; is_verified: boolean; updated_at: string }>
    >('/api/v1/candidate/skills/', { token });
    const tsAfterRepeat = skillsAfterRepeat.data.find((s) => s.skill.id === SKILL_TYPESCRIPT);
    expect(tsAfterRepeat?.is_verified).toBe(true);
    expect(tsAfterRepeat?.updated_at).toBe(verifiedAt);
    expect(skillsAfterRepeat.data.find((s) => s.skill.id === SKILL_REACT)).toBeUndefined();
  });
});

