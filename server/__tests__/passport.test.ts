import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { recordVerifiedSkillEvidence, store } from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface PassportEvidenceItem {
  id: string;
  skill_id: string;
  assessment_id: string;
  assessment_title: string;
  assessment_difficulty: string;
  submission_id: string;
  attempt_id: string;
  attempt_number: number;
  verification_source: 'AUTO_GRADED' | 'ADMIN_EVALUATED';
  final_score: number;
  total_max_points: number;
  final_percentage: number;
  passing_score: number;
  submitted_at: string;
  verified_at: string;
}

interface PassportVerifiedSkill {
  skill: { id: string; name: string; category: string; description: string };
  verification_status: 'VERIFIED';
  self_reported: {
    candidate_skill_id: string;
    proficiency_level: string;
    years_of_experience: string | null;
  } | null;
  evidence_count: number;
  latest_verified_at: string;
  best_percentage: number;
  evidence: PassportEvidenceItem[];
}

interface PassportSelfReportedSkill {
  id: string;
  skill: { id: string; name: string; category: string; description: string };
  verification_status: 'SELF_REPORTED';
  proficiency_level: string;
  years_of_experience: string | null;
}

interface PassportHistoryItem {
  submission_id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  attempt_number: number;
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
  final_score: number | null;
  total_max_points: number;
  final_percentage: number | null;
  passing_score: number;
  passed: boolean | null;
  skills: Array<{ id: string; name: string; category: string }>;
}

interface CandidatePassportResponse {
  profile: {
    id: string;
    first_name: string;
    last_name: string;
    headline: string;
    bio: string;
    location: string;
    visibility: string;
    availability_status: string;
    years_of_experience: number | null;
    github_url: string;
    linkedin_url: string;
    portfolio_url: string;
  };
  summary: {
    total_skills: number;
    verified_skills_count: number;
    self_reported_only_count: number;
    total_evidence_count: number;
    passed_assessments_count: number;
    pending_evaluations_count: number;
  };
  verified_skills: PassportVerifiedSkill[];
  self_reported_skills: PassportSelfReportedSkill[];
  assessment_history: PassportHistoryItem[];
}

describe('Candidate Skill Evidence & Passport API', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let employerToken = '';

  const SKILL_TYPESCRIPT = '11111111-1111-4111-8111-111111111101';
  const SKILL_REACT = '11111111-1111-4111-8111-111111111102';
  const SKILL_PYTHON = '11111111-1111-4111-8111-111111111105';
  const SKILL_SYSTEMS = '11111111-1111-4111-8111-111111111106';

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

  async function registerCandidate(
    email: string,
    firstName = 'Passport',
    lastName = 'Candidate',
  ): Promise<{ token: string; userId: string }> {
    const res = await api<AuthPayload>('/api/v1/auth/register/', {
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
    passingScore?: number;
    difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
    maxAttempts?: number;
  }): Promise<{ assessmentId: string; taskId: string }> {
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: params.title,
        description: `${params.title} description.`,
        instructions: 'Select the accurate option.',
        difficulty: params.difficulty ?? 'INTERMEDIATE',
        duration_minutes: 20,
        max_attempts: params.maxAttempts ?? 5,
        passing_score: params.passingScore ?? 70,
        skill_ids: params.skillIds,
      }),
    });
    expect(created.status).toBe(201);

    const taskRes = await api<{ id: string }>(
      `/api/v1/admin/assessments/${created.data.id}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Core Concept Check',
          prompt: 'Which choice is correct?',
          task_type: 'MULTIPLE_CHOICE',
          order: 1,
          points: 20,
          config: {
            options: [
              { id: 'correct', text: 'Correct choice' },
              { id: 'wrong', text: 'Incorrect choice' },
            ],
            correct_option_id: 'correct',
          },
        }),
      },
    );
    expect(taskRes.status).toBe(201);

    const pub = await api(`/api/v1/admin/assessments/${created.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pub.status).toBe(200);

    return { assessmentId: created.data.id, taskId: taskRes.data.id };
  }

  async function createManualAssessment(params: {
    title: string;
    skillIds: string[];
    passingScore?: number;
    difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
    maxAttempts?: number;
  }): Promise<{ assessmentId: string; taskId: string; criterionId: string }> {
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: params.title,
        description: `${params.title} description.`,
        instructions: 'Write a detailed technical explanation.',
        difficulty: params.difficulty ?? 'ADVANCED',
        duration_minutes: 30,
        max_attempts: params.maxAttempts ?? 2,
        passing_score: params.passingScore ?? 70,
        skill_ids: params.skillIds,
      }),
    });
    expect(created.status).toBe(201);

    const taskRes = await api<{ id: string }>(
      `/api/v1/admin/assessments/${created.data.id}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Architecture Tradeoff Analysis',
          prompt: 'Describe fault tolerance trade-offs.',
          task_type: 'PRACTICAL_TEXT',
          order: 1,
          points: 50,
          config: {},
        }),
      },
    );
    expect(taskRes.status).toBe(201);

    const critRes = await api<{ id: string }>(
      `/api/v1/admin/assessments/${created.data.id}/tasks/${taskRes.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Depth of reasoning',
          description: 'Evaluates clarity and resilience guarantees.',
          max_points: 50,
          order: 1,
        }),
      },
    );
    expect(critRes.status).toBe(201);

    const pub = await api(`/api/v1/admin/assessments/${created.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pub.status).toBe(200);

    return {
      assessmentId: created.data.id,
      taskId: taskRes.data.id,
      criterionId: critRes.data.id,
    };
  }

  async function takeAndSubmitMcq(
    token: string,
    assessmentId: string,
    taskId: string,
    optionId: 'correct' | 'wrong',
  ): Promise<{ id: string; submitted_at: string }> {
    const start = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    expect(start.status).toBe(201);

    await api(`/api/v1/attempts/${start.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ task_id: taskId, selected_option_id: optionId }),
    });

    const submit = await api<{ id: string; submitted_at: string }>(
      `/api/v1/attempts/${start.data.id}/submit/`,
      { method: 'POST', token },
    );
    expect(submit.status).toBe(201);
    return submit.data;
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

  it('1 & 13: enforces auth, CANDIDATE RBAC, and candidate isolation on GET /api/v1/candidate/passport/', async () => {
    expect((await api('/api/v1/candidate/passport/')).status).toBe(401);
    expect((await api('/api/v1/candidate/passport/', { token: employerToken })).status).toBe(403);
    expect((await api('/api/v1/candidate/passport/', { token: adminToken })).status).toBe(403);

    const candA = await registerCandidate('passport-a@skilltojob.dev', 'Alice', 'Alpha');
    const candB = await registerCandidate('passport-b@skilltojob.dev', 'Bob', 'Beta');

    const mcq = await createMcqAssessment({
      title: 'Isolation MCQ Check',
      skillIds: [SKILL_PYTHON],
      maxAttempts: 1,
    });
    await takeAndSubmitMcq(candB.token, mcq.assessmentId, mcq.taskId, 'correct');

    // Candidate A passes candidate B's userId via query param; server ignores it and returns only A's passport
    const passportA = await api<CandidatePassportResponse>(
      `/api/v1/candidate/passport/?candidate_id=${candB.userId}`,
      { token: candA.token },
    );
    expect(passportA.status).toBe(200);
    expect(passportA.data.profile.first_name).toBe('Alice');
    expect(passportA.data.profile.visibility).toBe('PUBLIC');
    expect(passportA.data.verified_skills).toEqual([]);
    expect(passportA.data.assessment_history).toEqual([]);
    expect(passportA.data.summary.total_evidence_count).toBe(0);

    const passportB = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token: candB.token,
    });
    expect(passportB.status).toBe(200);
    expect(passportB.data.profile.first_name).toBe('Bob');
    expect(passportB.data.verified_skills.length).toBe(1);
    expect(passportB.data.verified_skills[0]?.skill.id).toBe(SKILL_PYTHON);
  });

  it('2, 4, 6: creates evidence on passing MCQ-only (even without self-reported skill), creates none on fail, and never fabricates proficiency', async () => {
    const { token, userId } = await registerCandidate('passport-mcq@skilltojob.dev');
    const mcq = await createMcqAssessment({
      title: 'MCQ Passport Verification',
      skillIds: [SKILL_TYPESCRIPT, SKILL_REACT],
      passingScore: 70,
      difficulty: 'BEGINNER',
      maxAttempts: 2,
    });

    // Candidate only self-reports TypeScript; omits React
    await api('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({
        skill_id: SKILL_TYPESCRIPT,
        proficiency_level: 'ADVANCED',
        years_of_experience: 3,
      }),
    });

    // Attempt 1 (1/2, fail) creates zero evidence and withholds pass/fail while retakes remain
    const failSub = await takeAndSubmitMcq(token, mcq.assessmentId, mcq.taskId, 'wrong');
    const afterFail = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(afterFail.status).toBe(200);
    expect(afterFail.data.verified_skills).toEqual([]);
    expect(afterFail.data.self_reported_skills.map((s) => s.skill.id)).toEqual([SKILL_TYPESCRIPT]);
    expect(afterFail.data.summary.total_evidence_count).toBe(0);
    expect(afterFail.data.summary.passed_assessments_count).toBe(0);
    expect(afterFail.data.assessment_history.length).toBe(1);
    expect(afterFail.data.assessment_history[0]?.submission_id).toBe(failSub.id);
    expect(afterFail.data.assessment_history[0]?.passed).toBeNull();

    // Attempt 2 (2/2, pass) closes retake window and creates evidence for BOTH TypeScript and React
    const passSub = await takeAndSubmitMcq(token, mcq.assessmentId, mcq.taskId, 'correct');
    const afterPass = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(afterPass.status).toBe(200);
    expect(afterPass.data.summary).toEqual({
      total_skills: 2,
      verified_skills_count: 2,
      self_reported_only_count: 0,
      total_evidence_count: 2,
      passed_assessments_count: 1,
      pending_evaluations_count: 0,
    });
    expect(afterPass.data.self_reported_skills).toEqual([]);

    const tsEntry = afterPass.data.verified_skills.find((s) => s.skill.id === SKILL_TYPESCRIPT);
    expect(tsEntry?.verification_status).toBe('VERIFIED');
    expect(tsEntry?.self_reported).toMatchObject({
      proficiency_level: 'ADVANCED',
      years_of_experience: '3.0',
    });
    expect(tsEntry?.evidence_count).toBe(1);
    expect(tsEntry?.best_percentage).toBe(100);
    expect(tsEntry?.latest_verified_at).toBe(passSub.submitted_at);
    expect(tsEntry?.evidence[0]?.verification_source).toBe('AUTO_GRADED');
    expect(tsEntry?.evidence[0]?.verified_at).toBe(passSub.submitted_at);
    expect(tsEntry?.evidence[0]?.assessment_difficulty).toBe('BEGINNER');

    const reactEntry = afterPass.data.verified_skills.find((s) => s.skill.id === SKILL_REACT);
    expect(reactEntry?.verification_status).toBe('VERIFIED');
    expect(reactEntry?.self_reported).toBeNull();
    expect(reactEntry?.evidence_count).toBe(1);

    // Confirm no fake CandidateSkillRecord was created for React
    const candSkills = await api<Array<{ skill: { id: string } }>>('/api/v1/candidate/skills/', {
      token,
    });
    expect(candSkills.data.map((s) => s.skill.id)).toEqual([SKILL_TYPESCRIPT]);
    const evidenceForReact = Array.from(store.skillEvidence.values()).find(
      (e) => e.candidate_id === userId && e.skill_id === SKILL_REACT,
    );
    expect(evidenceForReact).toBeDefined();
    expect('proficiency_level' in (evidenceForReact as object)).toBe(false);
  });

  it('3, 4, 5, 12: handles pending and manually evaluated submissions, keeps failures unverified, and redacts sensitive fields', async () => {
    const { token } = await registerCandidate('passport-manual@skilltojob.dev');
    const manual = await createManualAssessment({
      title: 'Manual Architecture Review',
      skillIds: [SKILL_SYSTEMS],
      passingScore: 70,
    });

    // Pending submission
    const start1 = await api<{ id: string }>(`/api/v1/assessments/${manual.assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${start1.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        task_id: manual.taskId,
        response_text: 'Use circuit breakers and dead-letter queues.',
      }),
    });
    const sub1 = await api<{ id: string }>(`/api/v1/attempts/${start1.data.id}/submit/`, {
      method: 'POST',
      token,
    });
    expect(sub1.status).toBe(201);

    // While pending: 0 verified evidence, 1 pending evaluation
    const pendingPassport = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(pendingPassport.data.verified_skills).toEqual([]);
    expect(pendingPassport.data.summary.pending_evaluations_count).toBe(1);
    expect(pendingPassport.data.assessment_history[0]?.status).toBe('PENDING_EVALUATION');
    expect(pendingPassport.data.assessment_history[0]?.passed).toBeNull();

    // Failing manual evaluation (20 / 50 = 40% < 70%) creates NO evidence (and stays withheld while retake 2/2 remains)
    const failEval = await api(`/api/v1/admin/submissions/${sub1.data.id}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [{ task_id: manual.taskId, criterion_id: manual.criterionId, score: 20 }],
        overall_feedback: 'Needs deeper analysis.',
      }),
    });
    expect(failEval.status).toBe(200);

    const failedPassport = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(failedPassport.data.verified_skills).toEqual([]);
    expect(failedPassport.data.summary.pending_evaluations_count).toBe(0);
    expect(failedPassport.data.summary.passed_assessments_count).toBe(0);
    expect(failedPassport.data.assessment_history[0]?.passed).toBeNull();

    // Passing manual evaluation (45 / 50 = 90% >= 70%) creates ADMIN_EVALUATED evidence
    const start2 = await api<{ id: string }>(`/api/v1/assessments/${manual.assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${start2.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        task_id: manual.taskId,
        response_text: 'Full bulkhead isolation, exponential backoff with jitter, and DLQ replay.',
      }),
    });
    const sub2 = await api<{ id: string }>(`/api/v1/attempts/${start2.data.id}/submit/`, {
      method: 'POST',
      token,
    });

    const passEval = await api<{ reviewed_at: string }>(
      `/api/v1/admin/submissions/${sub2.data.id}/evaluate/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          criterion_scores: [
            { task_id: manual.taskId, criterion_id: manual.criterionId, score: 45 },
          ],
          overall_feedback: 'Strong systems engineering response.',
        }),
      },
    );
    expect(passEval.status).toBe(200);

    const passedPassport = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(passedPassport.data.summary.verified_skills_count).toBe(1);
    expect(passedPassport.data.summary.passed_assessments_count).toBe(1);
    const sysSkill = passedPassport.data.verified_skills[0];
    expect(sysSkill?.skill.id).toBe(SKILL_SYSTEMS);
    expect(sysSkill?.evidence[0]?.verification_source).toBe('ADMIN_EVALUATED');
    expect(sysSkill?.evidence[0]?.verified_at).toBe(passEval.data.reviewed_at);
    expect(sysSkill?.evidence[0]?.final_score).toBe(45);
    expect(sysSkill?.evidence[0]?.total_max_points).toBe(50);
    expect(sysSkill?.evidence[0]?.final_percentage).toBe(90);

    // Redaction check: never expose answer keys, responses_snapshot, criteria, or reviewer internals
    const rawJson = JSON.stringify(passedPassport.data);
    expect(rawJson).not.toContain('correct_option');
    expect(rawJson).not.toContain('responses_snapshot');
    expect(rawJson).not.toContain('reviewer_id');
    expect(rawJson).not.toContain('reviewer_email');
    expect(rawJson).not.toContain('reviewer_name');
    expect(rawJson).not.toContain('task_evaluations');
    expect(rawJson).not.toContain('admin@skilltojob.dev');
  });

  it('7, 8, 11: creates multiple evidence records for same skill, blocks duplicate helper writes, and preserves evidence on failed retake', async () => {
    const { token } = await registerCandidate('passport-multi@skilltojob.dev');
    const a1 = await createMcqAssessment({
      title: 'TypeScript Basics MCQ',
      skillIds: [SKILL_TYPESCRIPT],
      passingScore: 70,
      difficulty: 'BEGINNER',
      maxAttempts: 1,
    });
    const a2 = await createMcqAssessment({
      title: 'TypeScript Advanced MCQ',
      skillIds: [SKILL_TYPESCRIPT],
      passingScore: 70,
      difficulty: 'ADVANCED',
      maxAttempts: 2,
    });

    const sub1 = await takeAndSubmitMcq(token, a1.assessmentId, a1.taskId, 'correct');
    // Slight delay ensures distinct ISO timestamps for deterministic newest-first ordering
    await new Promise((resolve) => setTimeout(resolve, 10));
    const sub2 = await takeAndSubmitMcq(token, a2.assessmentId, a2.taskId, 'correct');

    // Failed retake on a2 closes retake window without removing prior passing evidence (sub2)
    await new Promise((resolve) => setTimeout(resolve, 10));
    const failedRetake = await takeAndSubmitMcq(token, a2.assessmentId, a2.taskId, 'wrong');

    // Repeated helper calls must not create duplicate evidence
    const storedSub2 = store.submissions.get(sub2.id)!;
    const storedAssess2 = store.assessments.get(a2.assessmentId);
    const dupResult1 = recordVerifiedSkillEvidence(
      storedSub2,
      storedAssess2,
      'AUTO_GRADED',
      storedSub2.submitted_at,
    );
    const dupResult2 = recordVerifiedSkillEvidence(
      storedSub2,
      storedAssess2,
      'AUTO_GRADED',
      storedSub2.submitted_at,
    );
    expect(dupResult1).toEqual([]);
    expect(dupResult2).toEqual([]);

    const passport = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', { token });
    expect(passport.status).toBe(200);
    expect(passport.data.verified_skills.length).toBe(1);
    const tsSkill = passport.data.verified_skills[0]!;
    expect(tsSkill.evidence_count).toBe(2);
    expect(tsSkill.evidence.map((e) => e.submission_id)).toEqual([sub2.id, sub1.id]);
    expect(tsSkill.latest_verified_at).toBe(sub2.submitted_at);
    expect(tsSkill.best_percentage).toBe(100);

    expect(passport.data.assessment_history.length).toBe(3);
    expect(passport.data.assessment_history[0]?.submission_id).toBe(failedRetake.id);
    expect(passport.data.assessment_history[0]?.passed).toBe(false);
  });

  it('9: preserves verified status when self-reported skill is deleted and later re-added without inferring proficiency', async () => {
    const { token } = await registerCandidate('passport-readd@skilltojob.dev');
    const mcq = await createMcqAssessment({
      title: 'Python Verification Check',
      skillIds: [SKILL_PYTHON],
      maxAttempts: 1,
    });

    // Add Python initially as BEGINNER
    const created1 = await api<{ id: string; is_verified: boolean }>('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({
        skill_id: SKILL_PYTHON,
        proficiency_level: 'BEGINNER',
        years_of_experience: 1,
      }),
    });
    expect(created1.status).toBe(201);
    expect(created1.data.is_verified).toBe(false);

    // Pass assessment -> verified
    await takeAndSubmitMcq(token, mcq.assessmentId, mcq.taskId, 'correct');

    // Delete self-reported CandidateSkillRecord
    const delRes = await api(`/api/v1/candidate/skills/${created1.data.id}/`, {
      method: 'DELETE',
      token,
    });
    expect(delRes.status).toBe(204);

    // Evidence & verified skill remain intact on Passport (with self_reported: null)
    const afterDelete = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(afterDelete.data.verified_skills.length).toBe(1);
    expect(afterDelete.data.verified_skills[0]?.skill.id).toBe(SKILL_PYTHON);
    expect(afterDelete.data.verified_skills[0]?.self_reported).toBeNull();

    // Candidate cannot supply is_verified when re-adding
    const blockedReadd = await api('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({
        skill_id: SKILL_PYTHON,
        proficiency_level: 'EXPERT',
        is_verified: true,
      }),
    });
    expect(blockedReadd.status).toBe(400);

    // Re-add Python as INTERMEDIATE with 2.5 yrs -> backend auto-marks is_verified = true and preserves candidate-provided proficiency
    const readd = await api<{
      id: string;
      proficiency_level: string;
      years_of_experience: string | null;
      is_verified: boolean;
    }>('/api/v1/candidate/skills/', {
      method: 'POST',
      token,
      body: JSON.stringify({
        skill_id: SKILL_PYTHON,
        proficiency_level: 'INTERMEDIATE',
        years_of_experience: 2.5,
      }),
    });
    expect(readd.status).toBe(201);
    expect(readd.data.is_verified).toBe(true);
    expect(readd.data.proficiency_level).toBe('INTERMEDIATE');
    expect(readd.data.years_of_experience).toBe('2.5');

    const afterReadd = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', {
      token,
    });
    expect(afterReadd.data.verified_skills[0]?.self_reported).toEqual({
      candidate_skill_id: readd.data.id,
      proficiency_level: 'INTERMEDIATE',
      years_of_experience: '2.5',
    });
  });

  it('10: preserves historical assessment skill associations if assessment is archived or modified after submission', async () => {
    const { token } = await registerCandidate('passport-history@skilltojob.dev');
    const manual = await createManualAssessment({
      title: 'Original Historical Assessment',
      skillIds: [SKILL_REACT, SKILL_TYPESCRIPT],
    });

    const start = await api<{ id: string }>(`/api/v1/assessments/${manual.assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    await api(`/api/v1/attempts/${start.data.id}/responses/`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        task_id: manual.taskId,
        response_text: 'Clean component boundaries.',
      }),
    });
    const sub = await api<{ id: string }>(`/api/v1/attempts/${start.data.id}/submit/`, {
      method: 'POST',
      token,
    });

    // Archive and simulate post-submission mutation of mutable assessment definition
    await api(`/api/v1/admin/assessments/${manual.assessmentId}/archive/`, {
      method: 'POST',
      token: adminToken,
    });
    const storedAssessment = store.assessments.get(manual.assessmentId)!;
    storedAssessment.skillIds = [SKILL_PYTHON];
    storedAssessment.title = 'Mutated Later Title';

    // Finalize evaluation after archive/mutation -> uses captured submission.assessment_skill_ids & title
    const evalRes = await api(`/api/v1/admin/submissions/${sub.data.id}/evaluate/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        criterion_scores: [
          { task_id: manual.taskId, criterion_id: manual.criterionId, score: 45 },
        ],
        overall_feedback: 'Solid answer.',
      }),
    });
    expect(evalRes.status).toBe(200);

    const passport = await api<CandidatePassportResponse>('/api/v1/candidate/passport/', { token });
    expect(passport.status).toBe(200);
    const verifiedIds = passport.data.verified_skills.map((v) => v.skill.id).sort();
    expect(verifiedIds).toEqual([SKILL_TYPESCRIPT, SKILL_REACT].sort());
    expect(passport.data.verified_skills.every((v) => v.evidence[0]?.assessment_title === 'Original Historical Assessment')).toBe(true);
    expect(passport.data.assessment_history[0]?.assessment_title).toBe('Original Historical Assessment');
    expect(passport.data.assessment_history[0]?.skills.map((s) => s.id).sort()).toEqual(
      [SKILL_TYPESCRIPT, SKILL_REACT].sort(),
    );
  });
});
