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

describe('Phase 4.7.2 — Assessment Delivery & Scoring Confidentiality Hardening', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let employerToken = '';
  let seededCandidateToken = '';

  const SEEDED_ASSESSMENT_ID = '44444444-4444-4444-8444-444444444401';
  const SKILL_TS_ID = '11111111-1111-4111-8111-111111111101';
  const SKILL_REST_ID = '11111111-1111-4111-8111-111111111103';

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

  async function registerCandidate(
    email: string,
    firstName = 'Security',
    lastName = 'Candidate',
  ): Promise<{ token: string; userId: string }> {
    const res = await api<LoginPayload>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: 'StrongPassword99!',
        first_name: firstName,
        last_name: lastName,
        role: 'CANDIDATE',
      }),
    });
    expect(res.status).toBe(201);
    return { token: res.data.tokens.access, userId: res.data.user.id };
  }

  async function createMcqAssessment(params: {
    title: string;
    skillIds: string[];
    passingScore: number;
    maxAttempts?: number;
    pointsA?: number;
    pointsB?: number;
  }): Promise<{ assessmentId: string; taskAId: string; taskBId: string }> {
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: params.title,
        description: 'Hardened MCQ evaluation assessment.',
        instructions: 'Select the accurate technical answer.',
        skill_ids: params.skillIds,
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: params.maxAttempts ?? 5,
        passing_score: params.passingScore,
      }),
    });
    expect(created.status).toBe(201);
    const assessmentId = created.data.id;

    const tA = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task Alpha',
        prompt: 'Choose correct answer A1.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: params.pointsA ?? 139,
        config: {
          options: [
            { id: 'a1', text: 'Choice A1' },
            { id: 'a2', text: 'Choice A2' },
          ],
          correct_option_id: 'a1',
        },
      }),
    });
    expect(tA.status).toBe(201);

    const tB = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task Beta',
        prompt: 'Choose correct answer B1.',
        task_type: 'MULTIPLE_CHOICE',
        order: 2,
        points: params.pointsB ?? 61,
        config: {
          options: [
            { id: 'b1', text: 'Choice B1' },
            { id: 'b2', text: 'Choice B2' },
          ],
          correct_option_id: 'b1',
        },
      }),
    });
    expect(tB.status).toBe(201);

    const pub = await api(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pub.status).toBe(200);

    return { assessmentId, taskAId: tA.data.id, taskBId: tB.data.id };
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    adminToken = await login('admin@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
    seededCandidateToken = await login('candidate@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('H-1: pre-start assessment detail never exposes prompts, MCQ options, criteria, or correct_option_id', async () => {
    const { token } = await registerCandidate('h1-prestart@skilltojob.dev');

    const detailRes = await api<Record<string, unknown>>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/`,
      { method: 'GET', token },
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.data.title).toBe('Backend REST API Architecture & Idempotency');
    expect(detailRes.data.task_count).toBe(3);
    expect(detailRes.data.tasks).toBeUndefined();

    const raw = JSON.stringify(detailRes.data);
    expect(raw).not.toContain('Which HTTP status code');
    expect(raw).not.toContain('409 Conflict');
    expect(raw).not.toContain('correct_option');
    expect(raw).not.toContain('Accurate HTTP semantics');
    expect(raw).not.toContain('SELECT FOR UPDATE');
  });

  it('H-1: only the owning candidate with an active IN_PROGRESS attempt on a PUBLISHED assessment can fetch /attempts/:id/tasks/', async () => {
    const owner = await registerCandidate('h1-owner@skilltojob.dev');
    const other = await registerCandidate('h1-other@skilltojob.dev');

    const startRes = await api<{ id: string }>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      { method: 'POST', token: owner.token },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    // Cross-candidate attempt task fetch returns 404
    const crossRes = await api(`/api/v1/attempts/${attemptId}/tasks/`, {
      method: 'GET',
      token: other.token,
    });
    expect(crossRes.status).toBe(404);

    // Employer, Admin, and unauthenticated rejected
    expect((await api(`/api/v1/attempts/${attemptId}/tasks/`, { method: 'GET' })).status).toBe(401);
    expect(
      (await api(`/api/v1/attempts/${attemptId}/tasks/`, { method: 'GET', token: employerToken }))
        .status,
    ).toBe(403);
    expect(
      (await api(`/api/v1/attempts/${attemptId}/tasks/`, { method: 'GET', token: adminToken }))
        .status,
    ).toBe(403);

    // Owner with active IN_PROGRESS attempt succeeds and receives tasks without correct_option_id
    const tasksRes = await api<Array<{ id: string; prompt: string; options: unknown[] }>>(
      `/api/v1/attempts/${attemptId}/tasks/`,
      { method: 'GET', token: owner.token },
    );
    expect(tasksRes.status).toBe(200);
    expect(tasksRes.data).toHaveLength(3);
    expect(tasksRes.data[0].prompt).toContain('HTTP status code');
    expect(tasksRes.data[0].options).toHaveLength(4);
    expect(JSON.stringify(tasksRes.data)).not.toContain('correct_option');

    // Once submitted, protected /tasks/ endpoint denies access
    const submitRes = await api(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: owner.token,
    });
    expect(submitRes.status).toBe(201);

    const postSubmitTasks = await api(`/api/v1/attempts/${attemptId}/tasks/`, {
      method: 'GET',
      token: owner.token,
    });
    expect(postSubmitTasks.status).toBe(403);

    // Expired attempt also cannot fetch tasks
    const start2 = await api<{ id: string }>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      { method: 'POST', token: owner.token },
    );
    expect(start2.status).toBe(201);
    store.attempts.get(start2.data.id)!.expires_at = new Date(Date.now() - 10_000).toISOString();

    const expiredTasks = await api(`/api/v1/attempts/${start2.data.id}/tasks/`, {
      method: 'GET',
      token: owner.token,
    });
    expect(expiredTasks.status).toBe(403);
    expect(store.attempts.get(start2.data.id)?.status).toBe('EXPIRED');
  });

  it('H-2 & M-7: candidate submission & attempt endpoints omit per-question correctness/scores, answer keys, and reviewer PII while admin endpoints retain them', async () => {
    const { token } = await registerCandidate('h2-m7-cand@skilltojob.dev');

    // Create assessment with 1 MCQ + 1 manual task so evaluation happens via admin
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'H2 M7 Confidentiality Assessment',
        description: 'Mixed assessment for oracle and PII removal.',
        instructions: 'Answer carefully.',
        skill_ids: [SKILL_TS_ID],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 2,
        passing_score: 70,
      }),
    });
    const assessmentId = created.data.id;

    const mcq = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'MCQ Oracle Check',
        prompt: 'Pick true.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 't', text: 'True' },
            { id: 'f', text: 'False' },
          ],
          correct_option_id: 't',
        },
      }),
    });
    const manual = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Manual Design Check',
        prompt: 'Explain design.',
        task_type: 'PRACTICAL_TEXT',
        order: 2,
        points: 30,
        config: {},
      }),
    });
    await api(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${manual.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Clarity',
          description: 'Clear answer',
          max_points: 30,
          order: 1,
        }),
      },
    );
    const pub = await api(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pub.status).toBe(200);

    // Candidate starts, saves answers, submits
    const start = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    const attemptId = start.data.id;
    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcq.data.id, selected_option_id: 'f' }),
    });
    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: manual.data.id, response_text: 'Detailed design.' }),
    });
    const submitRes = await api<{ id: string; responses_snapshot: Array<Record<string, unknown>> }>(
      `/api/v1/attempts/${attemptId}/submit/`,
      { method: 'POST', token },
    );
    expect(submitRes.status).toBe(201);
    const submissionId = submitRes.data.id;

    // Even before evaluation: no is_correct, no per-question score, no correct_option_id
    for (const snap of submitRes.data.responses_snapshot) {
      expect('is_correct' in snap).toBe(false);
      expect('score' in snap).toBe(false);
    }

    // Admin evaluates submission
    const adminDetailBefore = await api<{
      tasks: Array<{ criteria: Array<{ id: string }> }>;
    }>(`/api/v1/admin/submissions/${submissionId}/`, {
      method: 'GET',
      token: adminToken,
    });
    const critId = adminDetailBefore.data.tasks[1].criteria[0].id;

    const evalRes = await api<{
      reviewer_id: string | null;
      evaluation: { reviewer_id: string; reviewer_email: string; reviewer_name: string } | null;
      tasks: Array<{ task_id: string; score: number | null; is_correct: boolean | null }>;
    }>(`/api/v1/admin/submissions/${submissionId}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        overall_feedback: 'Good practical section.',
        criterion_scores: [{ criterion_id: critId, score: 25 }],
      }),
    });
    expect(evalRes.status).toBe(200);
    // Admin retains legitimate review information and per-task scoring
    expect(evalRes.data.reviewer_id).toBe('22222222-2222-4222-8222-222222222203');
    expect(evalRes.data.evaluation?.reviewer_email).toBe('admin@skilltojob.dev');
    expect(evalRes.data.tasks[0].is_correct).toBe(false);
    expect(evalRes.data.tasks[0].score).toBe(0);

    // While retakes remain open (1/2), candidate attempt endpoint withholds scores, passed, and overall_feedback
    // AND strips reviewer PII, evaluation breakdown, is_correct, and per-task scores
    const candAttemptWhileOpen = await api<Record<string, unknown>>(
      `/api/v1/attempts/${attemptId}/`,
      {
        method: 'GET',
        token,
      },
    );
    expect(candAttemptWhileOpen.status).toBe(200);
    const candOpenJson = JSON.stringify(candAttemptWhileOpen.data);
    expect(candOpenJson).not.toContain('reviewer_id');
    expect(candOpenJson).not.toContain('reviewer_email');
    expect(candOpenJson).not.toContain('reviewer_name');
    expect(candOpenJson).not.toContain('admin@skilltojob.dev');
    expect(candOpenJson).not.toContain('is_correct');
    expect(candOpenJson).not.toContain('task_evaluations');
    expect(candOpenJson).not.toContain('correct_option');
    expect(candOpenJson).not.toContain('Good practical section.');

    const candSubOpen = candAttemptWhileOpen.data.submission as Record<string, unknown>;
    expect(candSubOpen.results_disclosed).toBe(false);
    expect(candSubOpen.disclosure_status).toBe('WITHHELD_RETAKES_OPEN');
    expect(candSubOpen.passed).toBeNull();
    expect(candSubOpen.final_score).toBeNull();
    expect(candSubOpen.objective_score).toBeNull();
    expect(candSubOpen.overall_feedback).toBeNull();
    expect(candSubOpen.reviewed_at).toBeNull();

    // Candidate exhausts attempt #2 -> retake window closes, Attempt #1 discloses overall_feedback and final result
    // while strictly stripping reviewer PII, evaluation breakdown, is_correct, and per-task scores
    const start2 = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${start2.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcq.data.id, selected_option_id: 'f' }),
    });
    const sub2 = await api(`/api/v1/attempts/${start2.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(JSON.stringify(sub2.data)).not.toContain('is_correct');
    expect(JSON.stringify(sub2.data)).not.toContain('correct_option');

    const candAttempt = await api<Record<string, unknown>>(`/api/v1/attempts/${attemptId}/`, {
      method: 'GET',
      token,
    });
    expect(candAttempt.status).toBe(200);
    const candJson = JSON.stringify(candAttempt.data);
    expect(candJson).not.toContain('reviewer_id');
    expect(candJson).not.toContain('reviewer_email');
    expect(candJson).not.toContain('reviewer_name');
    expect(candJson).not.toContain('admin@skilltojob.dev');
    expect(candJson).not.toContain('is_correct');
    expect(candJson).not.toContain('task_evaluations');
    expect(candJson).not.toContain('correct_option');
    expect(candJson).toContain('Good practical section.');

    const candSub = candAttempt.data.submission as Record<string, unknown>;
    expect(candSub.results_disclosed).toBe(true);
    expect(candSub.passed).toBe(false);
    expect(candSub.final_score).toBe(25);
    expect(candSub.evaluation).toBeUndefined();
    for (const snap of candSub.responses_snapshot as Array<Record<string, unknown>>) {
      expect('is_correct' in snap).toBe(false);
      expect('score' in snap).toBe(false);
    }
  });

  it('M-1: auto-grading and manual evaluation both enforce unrounded passing thresholds (69.5% fails 70%)', async () => {
    const { token } = await registerCandidate('m1-boundary@skilltojob.dev');

    // Auto-graded assessment: 139 + 61 = 200 max points, 70% threshold -> 139/200 = 69.5% MUST FAIL
    const auto = await createMcqAssessment({
      title: 'M1 Auto Boundary Test',
      skillIds: [SKILL_TS_ID],
      passingScore: 70,
      maxAttempts: 1,
      pointsA: 139,
      pointsB: 61,
    });

    const a1 = await api<{ id: string }>(`/api/v1/assessments/${auto.assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${a1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: auto.taskAId, selected_option_id: 'a1' }),
    });
    await api(`/api/v1/attempts/${a1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: auto.taskBId, selected_option_id: 'b2' }),
    });
    const subAuto = await api<{
      objective_score: number;
      objective_percentage: number;
      passed: boolean;
    }>(`/api/v1/attempts/${a1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(subAuto.status).toBe(201);
    expect(subAuto.data.objective_score).toBe(139);
    expect(subAuto.data.objective_percentage).toBe(69.5);
    expect(subAuto.data.passed).toBe(false);

    // Manual-evaluation assessment: 200 max points, 70% threshold -> 139/200 = 69.5% MUST ALSO FAIL
    const manCreated = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'M1 Manual Boundary Test',
        description: 'Manual boundary verification.',
        instructions: 'Write clearly.',
        skill_ids: [SKILL_TS_ID],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 3,
        passing_score: 70,
      }),
    });
    const manTask = await api<{ id: string }>(
      `/api/v1/admin/assessments/${manCreated.data.id}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Boundary Essay',
          prompt: 'Explain boundary conditions.',
          task_type: 'PRACTICAL_TEXT',
          order: 1,
          points: 200,
          config: {},
        }),
      },
    );
    await api(`/api/v1/admin/assessments/${manCreated.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    const aMan1 = await api<{ id: string }>(
      `/api/v1/assessments/${manCreated.data.id}/start/`,
      { method: 'POST', token },
    );
    await api(`/api/v1/attempts/${aMan1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: manTask.data.id, response_text: 'Answer.' }),
    });
    const subMan1 = await api<{ id: string }>(`/api/v1/attempts/${aMan1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    const evalFail = await api<{ final_percentage: number; passed: boolean }>(
      `/api/v1/admin/submissions/${subMan1.data.id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          direct_task_scores: [{ task_id: manTask.data.id, score: 139 }],
        }),
      },
    );
    expect(evalFail.status).toBe(200);
    expect(evalFail.data.final_percentage).toBe(69.5);
    expect(evalFail.data.passed).toBe(false);

    // Exact 140/200 = 70% passes in manual path
    const aMan2 = await api<{ id: string }>(
      `/api/v1/assessments/${manCreated.data.id}/start/`,
      { method: 'POST', token },
    );
    await api(`/api/v1/attempts/${aMan2.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: manTask.data.id, response_text: 'Better answer.' }),
    });
    const subMan2 = await api<{ id: string }>(`/api/v1/attempts/${aMan2.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    const evalPass = await api<{ final_percentage: number; passed: boolean }>(
      `/api/v1/admin/submissions/${subMan2.data.id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          direct_task_scores: [{ task_id: manTask.data.id, score: 140 }],
        }),
      },
    );
    expect(evalPass.status).toBe(200);
    expect(evalPass.data.final_percentage).toBe(70);
    expect(evalPass.data.passed).toBe(true);
  });

  it('M-2: repeated passes of the same assessment deduplicate evidence and preserve the highest score while different assessments add distinct evidence', async () => {
    const repeater = await registerCandidate('m2-repeater@skilltojob.dev', 'Repeat', 'Grinder');
    const singlePasser = await registerCandidate('m2-single@skilltojob.dev', 'Single', 'Passer');

    const a1 = await createMcqAssessment({
      title: 'M2 Assessment One',
      skillIds: [SKILL_REST_ID],
      passingScore: 60,
      maxAttempts: 4,
      pointsA: 80,
      pointsB: 20,
    });
    const a2 = await createMcqAssessment({
      title: 'M2 Assessment Two',
      skillIds: [SKILL_REST_ID],
      passingScore: 60,
      maxAttempts: 1,
      pointsA: 80,
      pointsB: 20,
    });

    // Repeater fails attempt 1 (20%) -> must not create evidence
    const rFail = await api<{ id: string }>(`/api/v1/assessments/${a1.assessmentId}/start/`, {
      method: 'POST',
      token: repeater.token,
    });
    await api(`/api/v1/attempts/${rFail.data.id}/responses/`, {
      method: 'PUT',
      token: repeater.token,
      body: JSON.stringify({ task_id: a1.taskAId, selected_option_id: 'a2' }),
    });
    await api(`/api/v1/attempts/${rFail.data.id}/responses/`, {
      method: 'PUT',
      token: repeater.token,
      body: JSON.stringify({ task_id: a1.taskBId, selected_option_id: 'b1' }),
    });
    const subFail = await api<{ passed: boolean | null; results_disclosed?: boolean }>(
      `/api/v1/attempts/${rFail.data.id}/submit/`,
      {
        method: 'POST',
        token: repeater.token,
      },
    );
    expect(subFail.data.results_disclosed).toBe(false);
    expect(subFail.data.passed).toBeNull();

    // Repeater passes a1 attempt 2 with 80%, attempt 3 with 100%, then attempt 4 (final) with 80%
    const submitA1Attempt = async (correctB: boolean, expectDisclosed: boolean) => {
      const att = await api<{ id: string }>(`/api/v1/assessments/${a1.assessmentId}/start/`, {
        method: 'POST',
        token: repeater.token,
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token: repeater.token,
        body: JSON.stringify({ task_id: a1.taskAId, selected_option_id: 'a1' }),
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token: repeater.token,
        body: JSON.stringify({ task_id: a1.taskBId, selected_option_id: correctB ? 'b1' : 'b2' }),
      });
      const sub = await api<{ id: string; passed: boolean | null; results_disclosed?: boolean }>(
        `/api/v1/attempts/${att.data.id}/submit/`,
        { method: 'POST', token: repeater.token },
      );
      expect(sub.data.results_disclosed).toBe(expectDisclosed);
      if (expectDisclosed) {
        expect(sub.data.passed).toBe(true);
      } else {
        expect(sub.data.passed).toBeNull();
      }
      return sub.data.id;
    };

    await submitA1Attempt(false, false); // 80% (withheld)
    const bestSubId = await submitA1Attempt(true, false); // 100% (withheld)
    await submitA1Attempt(false, true); // 80% (final attempt 4/4 -> closes window, best 100% wins!)

    // Check passport: still 1 evidence record for a1, retaining the 100% submission
    const passportRepeater = await api<{
      summary: { total_evidence_count: number; verified_skills_count: number };
      verified_skills: Array<{
        skill: { id: string };
        evidence_count: number;
        best_percentage: number;
        evidence: Array<{ submission_id: string; final_percentage: number }>;
      }>;
    }>('/api/v1/candidate/passport/', { method: 'GET', token: repeater.token });
    expect(passportRepeater.status).toBe(200);
    expect(passportRepeater.data.summary.total_evidence_count).toBe(1);
    expect(passportRepeater.data.verified_skills[0].evidence_count).toBe(1);
    expect(passportRepeater.data.verified_skills[0].best_percentage).toBe(100);
    expect(passportRepeater.data.verified_skills[0].evidence[0].submission_id).toBe(bestSubId);

    // Single passer passes BOTH a1 and a2 -> gets 2 evidence records (2 distinct assessments)
    for (const assess of [a1, a2]) {
      const att = await api<{ id: string }>(`/api/v1/assessments/${assess.assessmentId}/start/`, {
        method: 'POST',
        token: singlePasser.token,
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token: singlePasser.token,
        body: JSON.stringify({ task_id: assess.taskAId, selected_option_id: 'a1' }),
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token: singlePasser.token,
        body: JSON.stringify({ task_id: assess.taskBId, selected_option_id: 'b1' }),
      });
      await api(`/api/v1/attempts/${att.data.id}/submit/`, {
        method: 'POST',
        token: singlePasser.token,
      });
    }
    // Archive a1 so singlePasser's retake window on a1 closes cleanly with 1 pass
    const archiveA1 = await api(`/api/v1/admin/assessments/${a1.assessmentId}/archive/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(archiveA1.status).toBe(200);

    // Employer discovery: singlePasser (2 distinct assessments) outranks repeater (3 passes of same 1 assessment)
    const discoveryRes = await api<{
      results: Array<{
        id: string;
        verified_skills_count: number;
        total_evidence_count: number;
      }>;
    }>(`/api/v1/employer/candidates/?skills=${SKILL_REST_ID}&page_size=20`, {
      method: 'GET',
      token: employerToken,
    });
    expect(discoveryRes.status).toBe(200);
    const repeaterRow = discoveryRes.data.results.find((c) => c.id === repeater.userId)!;
    const singleRow = discoveryRes.data.results.find((c) => c.id === singlePasser.userId)!;
    expect(repeaterRow.total_evidence_count).toBe(1);
    expect(singleRow.total_evidence_count).toBe(2);
    const singleIdx = discoveryRes.data.results.findIndex((c) => c.id === singlePasser.userId);
    const repeaterIdx = discoveryRes.data.results.findIndex((c) => c.id === repeater.userId);
    expect(singleIdx).toBeLessThan(repeaterIdx);
  });

  it('M-3: archiving an assessment transitions active attempts to EXPIRED and blocks task fetches, response saves, and submissions', async () => {
    const { token } = await registerCandidate('m3-archival@skilltojob.dev');
    const assess = await createMcqAssessment({
      title: 'M3 Archival Enforcement',
      skillIds: [SKILL_TS_ID],
      passingScore: 70,
      pointsA: 50,
      pointsB: 50,
    });

    const start = await api<{ id: string }>(`/api/v1/assessments/${assess.assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    expect(start.status).toBe(201);
    const attemptId = start.data.id;

    // Save 1 response while PUBLISHED
    const saveBefore = await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: assess.taskAId, selected_option_id: 'a1' }),
    });
    expect(saveBefore.status).toBe(200);

    // Admin archives the assessment while attempt is IN_PROGRESS
    const archiveRes = await api<{ status: string }>(
      `/api/v1/admin/assessments/${assess.assessmentId}/archive/`,
      { method: 'POST', token: adminToken },
    );
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.data.status).toBe('ARCHIVED');

    // Attempt status immediately transitioned to EXPIRED in both candidate and admin views
    const candAttempt = await api<{ status: string }>(`/api/v1/attempts/${attemptId}/`, {
      method: 'GET',
      token,
    });
    expect(candAttempt.data.status).toBe('EXPIRED');

    const adminAttempt = await api<{ status: string }>(`/api/v1/admin/attempts/${attemptId}/`, {
      method: 'GET',
      token: adminToken,
    });
    expect(adminAttempt.data.status).toBe('EXPIRED');

    // Subsequent task fetch, response upsert, and submission all rejected
    expect((await api(`/api/v1/attempts/${attemptId}/tasks/`, { method: 'GET', token })).status).toBe(
      403,
    );
    const saveAfter = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: assess.taskBId, selected_option_id: 'b1' }),
    });
    expect(saveAfter.status).toBe(400);
    expect(saveAfter.data.detail).toMatch(/archived/i);

    const submitAfter = await api<{ detail: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token,
    });
    expect(submitAfter.status).toBe(400);
    expect(submitAfter.data.detail).toMatch(/archived/i);

    // Confirm no evidence was recorded
    expect(
      Array.from(store.skillEvidence.values()).some((ev) => ev.attempt_id === attemptId),
    ).toBe(false);
  });

  it('M-9: publish validates rubric point totals and malformed criteria while allowing MCQ-only and mixed assessments with sufficient rubrics', async () => {
    const createDraft = async (title: string) => {
      const res = await api<{ id: string }>('/api/v1/admin/assessments/', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title,
          description: 'Rubric publish validation.',
          instructions: 'Complete tasks.',
          skill_ids: [SKILL_TS_ID],
          difficulty: 'BEGINNER',
          duration_minutes: 20,
          max_attempts: 2,
          passing_score: 70,
        }),
      });
      expect(res.status).toBe(201);
      return res.data.id;
    };

    // 1. Insufficient rubric total (< task.points) must fail publishing
    const insufficientId = await createDraft('M9 Insufficient Rubric');
    const tInsuff = await api<{ id: string }>(
      `/api/v1/admin/assessments/${insufficientId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Practical Design',
          prompt: 'Design an API.',
          task_type: 'PRACTICAL_TEXT',
          order: 1,
          points: 50,
          config: {},
        }),
      },
    );
    await api(
      `/api/v1/admin/assessments/${insufficientId}/tasks/${tInsuff.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Schema',
          description: 'Only 20 pts out of 50',
          max_points: 20,
          order: 1,
        }),
      },
    );
    const pubInsuff = await api<{ detail: string; tasks?: string[] }>(
      `/api/v1/admin/assessments/${insufficientId}/publish/`,
      { method: 'POST', token: adminToken },
    );
    expect(pubInsuff.status).toBe(400);
    expect(pubInsuff.data.detail).toMatch(/20 pts.*50 maximum points/i);

    // Adding a second criterion bringing total to 50 allows publishing
    await api(
      `/api/v1/admin/assessments/${insufficientId}/tasks/${tInsuff.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Error Handling',
          description: 'Remaining 30 pts',
          max_points: 30,
          order: 2,
        }),
      },
    );
    const pubValid = await api(`/api/v1/admin/assessments/${insufficientId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pubValid.status).toBe(200);

    // 2. Malformed criterion rejects publishing
    const malformedId = await createDraft('M9 Malformed Criterion');
    const tMalformed = await api<{ id: string }>(
      `/api/v1/admin/assessments/${malformedId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Malformed Task',
          prompt: 'Explain testing.',
          task_type: 'SHORT_ANSWER',
          order: 1,
          points: 20,
          config: {},
        }),
      },
    );
    const invalidCritCreate = await api(
      `/api/v1/admin/assessments/${malformedId}/tasks/${tMalformed.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: '',
          description: 'Empty title',
          max_points: 0,
          order: 1,
        }),
      },
    );
    expect(invalidCritCreate.status).toBe(400);

    // Simulate a malformed stored criterion record as defense-in-depth
    store.criteria.set('crit-malformed-1', {
      id: 'crit-malformed-1',
      taskId: tMalformed.data.id,
      title: '   ',
      description: 'Broken',
      max_points: 0,
      order: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    const pubMalformed = await api<{ detail: string }>(
      `/api/v1/admin/assessments/${malformedId}/publish/`,
      { method: 'POST', token: adminToken },
    );
    expect(pubMalformed.status).toBe(400);
    expect(pubMalformed.data.detail).toMatch(/malformed evaluation criteria/i);

    // 3. Mixed MCQ (no criteria) + Manual task (sufficient rubric) publishes cleanly
    const mixedId = await createDraft('M9 Mixed MCQ And Manual');
    await api(`/api/v1/admin/assessments/${mixedId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'MCQ Step',
        prompt: 'Pick A.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
          ],
          correct_option_id: 'a',
        },
      }),
    });
    const manMixed = await api<{ id: string }>(
      `/api/v1/admin/assessments/${mixedId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Manual Step',
          prompt: 'Describe.',
          task_type: 'PRACTICAL_TEXT',
          order: 2,
          points: 30,
          config: {},
        }),
      },
    );
    await api(`/api/v1/admin/assessments/${mixedId}/tasks/${manMixed.data.id}/criteria/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Completeness',
        description: 'Covers all points',
        max_points: 30,
        order: 1,
      }),
    });
    const pubMixed = await api(`/api/v1/admin/assessments/${mixedId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pubMixed.status).toBe(200);

    // Keep unused seededCandidateToken referenced to verify seeded candidate pre-start overview
    const seededOverview = await api<Record<string, unknown>>(
      `/api/v1/assessments/${mixedId}/`,
      { method: 'GET', token: seededCandidateToken },
    );
    expect(seededOverview.status).toBe(200);
    expect(seededOverview.data.tasks).toBeUndefined();
  });
});

describe('Phase 4.7.2 — Retake-Aware Result Disclosure & Evidence Integrity', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let employerToken = '';

  const SKILL_TS_ID = '11111111-1111-4111-8111-111111111101';
  const SKILL_SQL_ID = '11111111-1111-4111-8111-111111111102';

  interface AuthTokens {
    access: string;
    refresh: string;
  }

  interface LoginPayload {
    user: { id: string; email: string; role: string };
    tokens: AuthTokens;
  }

  interface SubmissionPayload {
    id: string;
    attempt_id: string;
    status: string;
    results_disclosed: boolean;
    disclosure_status: string;
    attempts_used: number;
    max_attempts: number;
    attempts_remaining: number;
    retake_window_closed: boolean;
    assessment_status: string;
    objective_score: number | null;
    objective_percentage: number | null;
    manual_score?: number | null;
    final_score: number | null;
    final_percentage: number | null;
    passed: boolean | null;
    reviewed_at: string | null;
    overall_feedback: string | null;
    responses_snapshot?: Array<Record<string, unknown>>;
  }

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

    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });
    const rawText = await res.text();
    const data = (rawText ? JSON.parse(rawText) : null) as T;
    return { status: res.status, data, rawText };
  }

  async function login(email: string): Promise<string> {
    const res = await api<LoginPayload>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function registerCandidate(
    email: string,
    firstName = 'Retake',
    lastName = 'Candidate',
  ): Promise<{ token: string; userId: string }> {
    const res = await api<LoginPayload>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: 'StrongPassword99!',
        first_name: firstName,
        last_name: lastName,
        role: 'CANDIDATE',
      }),
    });
    expect(res.status).toBe(201);
    return { token: res.data.tokens.access, userId: res.data.user.id };
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    adminToken = await login('admin@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('1. single-MCQ assessment with multiple attempts withholds all aggregate scores, passed, and passport pass counts until retake window closes (no answer oracle)', async () => {
    const { token, userId } = await registerCandidate('oracle-single-mcq@skilltojob.dev');

    const assess = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Single MCQ Oracle Check',
        description: 'Single question quiz.',
        instructions: 'Select one option.',
        skill_ids: [SKILL_TS_ID],
        difficulty: 'BEGINNER',
        duration_minutes: 15,
        max_attempts: 2,
        passing_score: 70,
      }),
    });
    const task = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Single Question',
        prompt: 'Pick the right option.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 'opt-right', text: 'Right Answer' },
            { id: 'opt-wrong', text: 'Wrong Answer' },
          ],
          correct_option_id: 'opt-right',
        },
      }),
    });
    await api(`/api/v1/admin/assessments/${assess.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    // Attempt 1 (correct) -> still has 1 retake left -> MUST withhold score & passed everywhere
    const att1 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${att1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: task.data.id, selected_option_id: 'opt-right' }),
    });
    const sub1 = await api<SubmissionPayload>(`/api/v1/attempts/${att1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(sub1.status).toBe(201);
    expect(sub1.data.results_disclosed).toBe(false);
    expect(sub1.data.disclosure_status).toBe('WITHHELD_RETAKES_OPEN');
    expect(sub1.data.retake_window_closed).toBe(false);
    expect(sub1.data.attempts_used).toBe(1);
    expect(sub1.data.max_attempts).toBe(2);
    expect(sub1.data.attempts_remaining).toBe(1);
    expect(sub1.data.objective_score).toBeNull();
    expect(sub1.data.objective_percentage).toBeNull();
    expect(sub1.data.final_score).toBeNull();
    expect(sub1.data.final_percentage).toBeNull();
    expect(sub1.data.passed).toBeNull();

    // GET /attempts/ and GET /attempts/:id/ also withhold Attempt 1
    const list1 = await api<Array<{ id: string; submission: SubmissionPayload | null }>>(
      '/api/v1/attempts/',
      { method: 'GET', token },
    );
    const listed1 = list1.data.find((a) => a.id === att1.data.id)!;
    expect(listed1.submission?.results_disclosed).toBe(false);
    expect(listed1.submission?.objective_score).toBeNull();
    expect(listed1.submission?.final_score).toBeNull();
    expect(listed1.submission?.passed).toBeNull();

    const detail1 = await api<{ submission: SubmissionPayload }>(`/api/v1/attempts/${att1.data.id}/`, {
      method: 'GET',
      token,
    });
    expect(detail1.data.submission.results_disclosed).toBe(false);
    expect(detail1.data.submission.objective_percentage).toBeNull();
    expect(detail1.data.submission.passed).toBeNull();

    // Passport hides scores/pass status and keeps passed_assessments_count at 0
    const passport1 = await api<{
      summary: { verified_skills_count: number; passed_assessments_count: number; total_evidence_count: number };
      assessment_history: Array<{
        submission_id: string;
        results_disclosed: boolean;
        disclosure_status: string;
        final_score: number | null;
        final_percentage: number | null;
        passed: boolean | null;
      }>;
    }>('/api/v1/candidate/passport/', { method: 'GET', token });
    expect(passport1.status).toBe(200);
    expect(passport1.data.summary.verified_skills_count).toBe(0);
    expect(passport1.data.summary.passed_assessments_count).toBe(0);
    expect(passport1.data.summary.total_evidence_count).toBe(0);
    expect(passport1.data.assessment_history[0].results_disclosed).toBe(false);
    expect(passport1.data.assessment_history[0].disclosure_status).toBe('WITHHELD_RETAKES_OPEN');
    expect(passport1.data.assessment_history[0].final_score).toBeNull();
    expect(passport1.data.assessment_history[0].final_percentage).toBeNull();
    expect(passport1.data.assessment_history[0].passed).toBeNull();

    // Attempt 2 (wrong) exhausts max_attempts -> closes window -> Attempt 1 & Attempt 2 BOTH disclose, best pass (Attempt 1) verifies skill
    const att2 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${att2.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: task.data.id, selected_option_id: 'opt-wrong' }),
    });
    const sub2 = await api<SubmissionPayload>(`/api/v1/attempts/${att2.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(sub2.data.results_disclosed).toBe(true);
    expect(sub2.data.disclosure_status).toBe('DISCLOSED');
    expect(sub2.data.retake_window_closed).toBe(true);
    expect(sub2.data.attempts_remaining).toBe(0);
    expect(sub2.data.final_score).toBe(0);
    expect(sub2.data.passed).toBe(false);

    // Prior Attempt 1 now discloses when inspected
    const detail1After = await api<{ submission: SubmissionPayload }>(
      `/api/v1/attempts/${att1.data.id}/`,
      { method: 'GET', token },
    );
    expect(detail1After.data.submission.results_disclosed).toBe(true);
    expect(detail1After.data.submission.final_score).toBe(20);
    expect(detail1After.data.submission.final_percentage).toBe(100);
    expect(detail1After.data.submission.passed).toBe(true);

    // Evidence now exists from Attempt 1
    expect(
      Array.from(store.skillEvidence.values()).filter(
        (ev) => ev.candidate_id === userId && ev.assessment_id === assess.data.id,
      ),
    ).toHaveLength(1);
  });

  it('2. active IN_PROGRESS retake blocks disclosure even at max_attempts until it finishes or expires, and passive expiration reconciles evidence across routes', async () => {
    const { token, userId } = await registerCandidate('active-retake-expire@skilltojob.dev');

    // Declare self-reported skill to verify is_verified only flips after window closes
    await api('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({ skill_id: SKILL_SQL_ID, proficiency_level: 'INTERMEDIATE', years_of_experience: 2 }),
    });

    const assess = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Active Retake Expiration Check',
        description: 'Tests active attempt blocking and passive expiration.',
        instructions: 'Answer MCQ.',
        skill_ids: [SKILL_SQL_ID],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 2,
        passing_score: 70,
      }),
    });
    const task = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'SQL Check',
        prompt: 'Pick SELECT.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 's1', text: 'SELECT' },
            { id: 's2', text: 'DROP' },
          ],
          correct_option_id: 's1',
        },
      }),
    });
    await api(`/api/v1/admin/assessments/${assess.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    // Submit passing Attempt 1
    const att1 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${att1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: task.data.id, selected_option_id: 's1' }),
    });
    await api(`/api/v1/attempts/${att1.data.id}/submit/`, { method: 'POST', token });

    // Start Attempt 2 (attemptsUsed is now 2 == max_attempts, but Attempt 2 is IN_PROGRESS!)
    const att2 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    expect(att2.status).toBe(201);

    // While Attempt 2 is still active IN_PROGRESS, Attempt 1 MUST stay withheld & unverified
    const att1WhileOpen = await api<{ submission: SubmissionPayload }>(
      `/api/v1/attempts/${att1.data.id}/`,
      { method: 'GET', token },
    );
    expect(att1WhileOpen.data.submission.attempts_used).toBe(2);
    expect(att1WhileOpen.data.submission.attempts_remaining).toBe(0);
    expect(att1WhileOpen.data.submission.retake_window_closed).toBe(false);
    expect(att1WhileOpen.data.submission.results_disclosed).toBe(false);
    expect(att1WhileOpen.data.submission.passed).toBeNull();
    expect(att1WhileOpen.data.submission.final_score).toBeNull();

    // Force Attempt 2's expires_at into the past, then call GET /api/v1/employer/candidates/:id/passport/
    // to confirm passive expiration triggers evidence reconciliation!
    const storedAtt2 = store.attempts.get(att2.data.id)!;
    storedAtt2.expires_at = new Date(Date.now() - 60_000).toISOString();

    const empPassport = await api<{
      verified_skills: Array<{ skill: { id: string }; best_percentage: number }>;
    }>(`/api/v1/employer/candidates/${userId}/passport/`, {
      method: 'GET',
      token: employerToken,
    });
    expect(empPassport.status).toBe(200);
    expect(empPassport.data.verified_skills.some((vs) => vs.skill.id === SKILL_SQL_ID)).toBe(true);
    expect(store.attempts.get(att2.data.id)?.status).toBe('EXPIRED');

    // Attempt 1 is now disclosed
    const att1AfterExpire = await api<{ submission: SubmissionPayload }>(
      `/api/v1/attempts/${att1.data.id}/`,
      { method: 'GET', token },
    );
    expect(att1AfterExpire.data.submission.results_disclosed).toBe(true);
    expect(att1AfterExpire.data.submission.retake_window_closed).toBe(true);
    expect(att1AfterExpire.data.submission.passed).toBe(true);
  });

  it('3. mixed & manual assessments withhold evaluated results, overall_feedback, and verified evidence while retakes remain, and disclose once retakes exhaust', async () => {
    const { token, userId } = await registerCandidate('manual-retakes@skilltojob.dev');

    const skillCreate = await api<{ id: string }>('/api/v1/admin/skills/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ name: 'Distributed Tracing', category: 'Observability' }),
    });
    const uniqueSkillId = skillCreate.data.id;

    await api('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({ skill_id: uniqueSkillId, proficiency_level: 'ADVANCED', years_of_experience: 4 }),
    });

    const assess = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Mixed Evaluation Retake Window',
        description: 'MCQ + Manual practical task.',
        instructions: 'Complete both parts.',
        skill_ids: [uniqueSkillId],
        difficulty: 'ADVANCED',
        duration_minutes: 45,
        max_attempts: 2,
        passing_score: 70,
      }),
    });
    const mcqTask = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Trace Header',
        prompt: 'Pick standard header.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 't1', text: 'traceparent' },
            { id: 't2', text: 'x-none' },
          ],
          correct_option_id: 't1',
        },
      }),
    });
    const manTask = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Span Propagation',
        prompt: 'Explain context propagation.',
        task_type: 'PRACTICAL_TEXT',
        order: 2,
        points: 30,
      }),
    });
    const crit = await api<{ id: string }>(
      `/api/v1/admin/assessments/${assess.data.id}/tasks/${manTask.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Accuracy',
          description: 'Explains W3C trace context.',
          max_points: 30,
          order: 1,
        }),
      },
    );
    await api(`/api/v1/admin/assessments/${assess.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    // Submit Attempt 1
    const att1 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${att1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask.data.id, selected_option_id: 't1' }),
    });
    await api(`/api/v1/attempts/${att1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: manTask.data.id, response_text: 'Use W3C traceparent.' }),
    });
    const sub1 = await api<SubmissionPayload>(`/api/v1/attempts/${att1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(sub1.data.disclosure_status).toBe('PENDING_EVALUATION');
    expect(sub1.data.objective_score).toBeNull();

    // Admin evaluates Attempt 1 as passing (50/50 = 100%)
    const eval1 = await api<{
      passed: boolean;
      final_percentage: number;
      verified_skills: unknown[];
      evaluation: { verified_skill_ids: string[] };
    }>(`/api/v1/admin/submissions/${sub1.data.id}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        overall_feedback: 'Excellent trace propagation design.',
        criterion_scores: [{ criterion_id: crit.data.id, score: 30 }],
      }),
    });
    expect(eval1.status).toBe(200);
    expect(eval1.data.passed).toBe(true);
    expect(eval1.data.final_percentage).toBe(100);
    // Evidence must NOT finalize yet while 1 retake remains
    expect(eval1.data.verified_skills).toEqual([]);
    expect(eval1.data.evaluation.verified_skill_ids).toEqual([]);

    // Candidate views Attempt 1: evaluated, yet withheld while retake remains
    const candAtt1 = await api<{ submission: SubmissionPayload }>(`/api/v1/attempts/${att1.data.id}/`, {
      method: 'GET',
      token,
    });
    expect(candAtt1.data.submission.status).toBe('EVALUATED');
    expect(candAtt1.data.submission.results_disclosed).toBe(false);
    expect(candAtt1.data.submission.disclosure_status).toBe('WITHHELD_RETAKES_OPEN');
    expect(candAtt1.data.submission.objective_score).toBeNull();
    expect(candAtt1.data.submission.manual_score).toBeNull();
    expect(candAtt1.data.submission.final_score).toBeNull();
    expect(candAtt1.data.submission.passed).toBeNull();
    expect(candAtt1.data.submission.reviewed_at).toBeNull();
    expect(candAtt1.data.submission.overall_feedback).toBeNull();

    // Employer discovery MUST NOT return candidate for uniqueSkillId yet
    const discoveryWhileOpen = await api<{ results: Array<{ id: string }> }>(
      `/api/v1/employer/candidates/?skills=${uniqueSkillId}`,
      { method: 'GET', token: employerToken },
    );
    expect(discoveryWhileOpen.data.results.some((c) => c.id === userId)).toBe(false);

    // Attempt 2 submitted & left PENDING_EVALUATION (exhausts max_attempts = 2, Attempt 2 itself stays PENDING_EVALUATION)
    const att2 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${att2.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: mcqTask.data.id, selected_option_id: 't2' }),
    });
    await api(`/api/v1/attempts/${att2.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: manTask.data.id, response_text: 'Retry.' }),
    });
    const sub2 = await api<SubmissionPayload>(`/api/v1/attempts/${att2.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    // Attempt 2 is still PENDING_EVALUATION so it NEVER discloses its scores!
    expect(sub2.data.results_disclosed).toBe(false);
    expect(sub2.data.disclosure_status).toBe('PENDING_EVALUATION');
    expect(sub2.data.objective_score).toBeNull();
    expect(sub2.data.passed).toBeNull();

    // Meanwhile Attempt 1 (already EVALUATED) IS now disclosed and evidence from Attempt 1 IS finalized!
    const candAtt1After = await api<{ submission: SubmissionPayload }>(
      `/api/v1/attempts/${att1.data.id}/`,
      { method: 'GET', token },
    );
    expect(candAtt1After.data.submission.results_disclosed).toBe(true);
    expect(candAtt1After.data.submission.disclosure_status).toBe('DISCLOSED');
    expect(candAtt1After.data.submission.final_percentage).toBe(100);
    expect(candAtt1After.data.submission.passed).toBe(true);
    expect(candAtt1After.data.submission.overall_feedback).toBe(
      'Excellent trace propagation design.',
    );

    const discoveryAfter = await api<{ results: Array<{ id: string }> }>(
      `/api/v1/employer/candidates/?skills=${uniqueSkillId}`,
      { method: 'GET', token: employerToken },
    );
    expect(discoveryAfter.data.results.some((c) => c.id === userId)).toBe(true);
  });

  it('4. max_attempts: 1 discloses immediately and verifies skills upon completion; archival closes retake windows cleanly', async () => {
    const { token, userId } = await registerCandidate('max1-and-archive@skilltojob.dev');

    // A) max_attempts = 1 auto-graded discloses immediately
    const assessMax1 = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Single Attempt Immediate',
        description: 'No retakes allowed.',
        instructions: 'One shot.',
        skill_ids: [SKILL_TS_ID],
        difficulty: 'BEGINNER',
        duration_minutes: 15,
        max_attempts: 1,
        passing_score: 70,
      }),
    });
    const tMax1 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessMax1.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'TS Pick',
        prompt: 'Pick TS.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 20,
        config: {
          options: [
            { id: 'm1', text: 'TS' },
            { id: 'm2', text: 'JS' },
          ],
          correct_option_id: 'm1',
        },
      }),
    });
    await api(`/api/v1/admin/assessments/${assessMax1.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    const aMax1 = await api<{ id: string }>(`/api/v1/assessments/${assessMax1.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${aMax1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: tMax1.data.id, selected_option_id: 'm1' }),
    });
    const sMax1 = await api<SubmissionPayload>(`/api/v1/attempts/${aMax1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(sMax1.data.results_disclosed).toBe(true);
    expect(sMax1.data.passed).toBe(true);
    expect(sMax1.data.final_score).toBe(20);

    // B) Archiving an assessment closes open retake windows and keeps PENDING_EVALUATION withheld until evaluated
    const assessArch = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Archive Pending Eval Check',
        description: 'Manual pending then archive then grade.',
        instructions: 'Write answer.',
        skill_ids: [SKILL_SQL_ID],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 20,
        max_attempts: 3,
        passing_score: 70,
      }),
    });
    const tArch = await api<{ id: string }>(`/api/v1/admin/assessments/${assessArch.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Explain Indexes',
        prompt: 'Explain B-Tree.',
        task_type: 'PRACTICAL_TEXT',
        order: 1,
        points: 40,
      }),
    });
    await api(`/api/v1/admin/assessments/${assessArch.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    const aArch1 = await api<{ id: string }>(`/api/v1/assessments/${assessArch.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${aArch1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: tArch.data.id, response_text: 'Balanced tree.' }),
    });
    const sArch1 = await api<SubmissionPayload>(`/api/v1/attempts/${aArch1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(sArch1.data.disclosure_status).toBe('PENDING_EVALUATION');

    // Admin archives before grading
    await api(`/api/v1/admin/assessments/${assessArch.data.id}/archive/`, {
      method: 'POST',
      token: adminToken,
    });

    // Still PENDING_EVALUATION -> MUST remain withheld even though assessment is ARCHIVED
    const pendingArchived = await api<{ submission: SubmissionPayload }>(
      `/api/v1/attempts/${aArch1.data.id}/`,
      { method: 'GET', token },
    );
    expect(pendingArchived.data.submission.assessment_status).toBe('ARCHIVED');
    expect(pendingArchived.data.submission.retake_window_closed).toBe(true);
    expect(pendingArchived.data.submission.results_disclosed).toBe(false);
    expect(pendingArchived.data.submission.disclosure_status).toBe('PENDING_EVALUATION');
    expect(pendingArchived.data.submission.passed).toBeNull();

    // Admin evaluates -> immediately discloses and creates evidence
    await api(`/api/v1/admin/submissions/${sArch1.data.id}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        overall_feedback: 'Clear explanation.',
        direct_task_scores: [{ task_id: tArch.data.id, score: 36 }],
      }),
    });
    const afterGradeArchived = await api<{ submission: SubmissionPayload }>(
      `/api/v1/attempts/${aArch1.data.id}/`,
      { method: 'GET', token },
    );
    expect(afterGradeArchived.data.submission.results_disclosed).toBe(true);
    expect(afterGradeArchived.data.submission.final_percentage).toBe(90);
    expect(afterGradeArchived.data.submission.passed).toBe(true);
    expect(afterGradeArchived.data.submission.overall_feedback).toBe('Clear explanation.');
    expect(
      Array.from(store.skillEvidence.values()).some(
        (ev) => ev.candidate_id === userId && ev.assessment_id === assessArch.data.id,
      ),
    ).toBe(true);
  });

  it('5. best-attempt evidence selection picks the highest passing score across retakes regardless of order and never leaks answer keys or reviewer PII after disclosure', async () => {
    const { token } = await registerCandidate('best-attempt-order@skilltojob.dev');

    const assess = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Best Passing Selection',
        description: 'Checks 95% vs 75% ordering.',
        instructions: 'Answer.',
        skill_ids: [SKILL_TS_ID],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 20,
        max_attempts: 3,
        passing_score: 70,
      }),
    });
    const tA = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Part 1',
        prompt: 'Pick A.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 75,
        config: {
          options: [
            { id: 'a1', text: 'A1' },
            { id: 'a2', text: 'A2' },
          ],
          correct_option_id: 'a1',
        },
      }),
    });
    const tB = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Part 2',
        prompt: 'Pick B.',
        task_type: 'MULTIPLE_CHOICE',
        order: 2,
        points: 20,
        config: {
          options: [
            { id: 'b1', text: 'B1' },
            { id: 'b2', text: 'B2' },
          ],
          correct_option_id: 'b1',
        },
      }),
    });
    const tC = await api<{ id: string }>(`/api/v1/admin/assessments/${assess.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Part 3',
        prompt: 'Explain edge cases.',
        task_type: 'PRACTICAL_TEXT',
        order: 3,
        points: 5,
      }),
    });
    await api(`/api/v1/admin/assessments/${assess.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    const submitAttempt = async (bCorrect: boolean, manualScore: number) => {
      const att = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
        method: 'POST',
        token,
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ task_id: tA.data.id, selected_option_id: 'a1' }),
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ task_id: tB.data.id, selected_option_id: bCorrect ? 'b1' : 'b2' }),
      });
      await api(`/api/v1/attempts/${att.data.id}/responses/`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ task_id: tC.data.id, response_text: 'Edge cases covered.' }),
      });
      const sub = await api<SubmissionPayload>(`/api/v1/attempts/${att.data.id}/submit/`, {
        method: 'POST',
        token,
      });
      await api(`/api/v1/admin/submissions/${sub.data.id}/evaluate/`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          overall_feedback: 'Reviewed.',
          direct_task_scores: [{ task_id: tC.data.id, score: manualScore }],
        }),
      });
      return { attemptId: att.data.id, submissionId: sub.data.id };
    };

    // Attempt 1: 75 + 20 + 0 = 95% (highest!)
    const firstBest = await submitAttempt(true, 0);
    // Attempt 2: 75 + 0 + 0 = 75% (lower pass)
    await submitAttempt(false, 0);
    // Attempt 3: fail (let's make tA wrong so 0% fail)
    const att3 = await api<{ id: string }>(`/api/v1/assessments/${assess.data.id}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${att3.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: tA.data.id, selected_option_id: 'a2' }),
    });
    await api(`/api/v1/attempts/${att3.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: tB.data.id, selected_option_id: 'b2' }),
    });
    await api(`/api/v1/attempts/${att3.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: tC.data.id, response_text: 'Empty' }),
    });
    const sub3 = await api<SubmissionPayload>(`/api/v1/attempts/${att3.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/admin/submissions/${sub3.data.id}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        overall_feedback: 'Needs work.',
        direct_task_scores: [{ task_id: tC.data.id, score: 0 }],
      }),
    });

    // Passport & Employer Passport reflect the 95% Attempt 1 pass
    const passportRes = await api<{
      verified_skills: Array<{
        best_percentage: number;
        evidence: Array<{ submission_id: string; final_percentage: number; attempt_number: number }>;
      }>;
    }>('/api/v1/candidate/passport/', { method: 'GET', token });
    expect(passportRes.data.verified_skills[0].best_percentage).toBe(95);
    expect(passportRes.data.verified_skills[0].evidence[0].submission_id).toBe(
      firstBest.submissionId,
    );
    expect(passportRes.data.verified_skills[0].evidence[0].attempt_number).toBe(1);

    // Regression check: even after disclosure, candidate attempt detail must NOT expose answer keys, per-question correctness/scores, or reviewer PII
    const disclosedDetail = await api<Record<string, unknown>>(
      `/api/v1/attempts/${firstBest.attemptId}/`,
      { method: 'GET', token },
    );
    expect(disclosedDetail.rawText).not.toContain('correct_option_id');
    expect(disclosedDetail.rawText).not.toContain('is_correct');
    expect(disclosedDetail.rawText).not.toContain('task_evaluations');
    expect(disclosedDetail.rawText).not.toContain('reviewer_id');
    expect(disclosedDetail.rawText).not.toContain('reviewer_email');
    expect(disclosedDetail.rawText).not.toContain('reviewer_name');
    expect(disclosedDetail.rawText).not.toContain('admin@skilltojob.dev');
  });
});

