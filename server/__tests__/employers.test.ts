import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store } from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface CandidateSearchResult {
  id: string;
  profile_id: string;
  first_name: string;
  last_name: string;
  headline: string;
  location: string;
  availability_status: string;
  years_of_experience: number | null;
  verified_skills_count: number;
  total_evidence_count: number;
  verified_skills: Array<{
    id: string;
    name: string;
    category: string;
    evidence_count: number;
    best_percentage: number;
    latest_verified_at: string;
  }>;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
}

interface CandidateSearchResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: CandidateSearchResult[];
}

interface EmployerPassportResponse {
  profile: {
    id: string;
    candidate_id: string;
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
  };
  verified_skills: Array<{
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
    evidence: Array<{
      id: string;
      skill_id: string;
      assessment_id: string;
      assessment_title: string;
      assessment_difficulty: string;
      verification_source: string;
      final_score: number;
      total_max_points: number;
      final_percentage: number;
      passing_score: number;
      submitted_at: string;
      verified_at: string;
    }>;
  }>;
  self_reported_skills: Array<{
    id: string;
    skill: { id: string; name: string; category: string; description: string };
    verification_status: 'SELF_REPORTED';
    proficiency_level: string;
    years_of_experience: string | null;
  }>;
  educations: Array<{
    id: string;
    institution: string;
    degree: string;
    field_of_study: string;
  }>;
  experiences: Array<{
    id: string;
    company: string;
    position: string;
  }>;
  certifications: Array<{
    id: string;
    name: string;
    issuing_organization: string;
  }>;
}

describe('Employer Talent Discovery & Candidate Passport API', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let employerToken = '';
  let candidateToken = '';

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
    firstName = 'Talent',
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
        skill_ids: params.skillIds,
        difficulty: params.difficulty ?? 'INTERMEDIATE',
        duration_minutes: 20,
        max_attempts: params.maxAttempts ?? 1,
        passing_score: params.passingScore ?? 70,
      }),
    });
    expect(created.status).toBe(201);
    const assessmentId = created.data.id;

    const taskRes = await api<{ id: string }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: `${params.title} Task 1`,
          prompt: 'Select the standard answer.',
          task_type: 'MULTIPLE_CHOICE',
          order: 1,
          points: 100,
          config: {
            options: [
              { id: 'correct', text: 'Correct Answer' },
              { id: 'wrong', text: 'Wrong Answer' },
            ],
            correct_option_id: 'correct',
          },
        }),
      },
    );
    expect(taskRes.status).toBe(201);

    const publishRes = await api<{ status: string }>(
      `/api/v1/admin/assessments/${assessmentId}/publish/`,
      {
        method: 'POST',
        token: adminToken,
      },
    );
    expect(publishRes.status).toBe(200);

    return { assessmentId, taskId: taskRes.data.id };
  }

  async function passAssessment(params: {
    assessmentId: string;
    taskId: string;
    candidateToken: string;
  }): Promise<void> {
    const startRes = await api<{ id: string }>(
      `/api/v1/assessments/${params.assessmentId}/start/`,
      {
        method: 'POST',
        token: params.candidateToken,
      },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: params.candidateToken,
      body: JSON.stringify({
        task_id: params.taskId,
        selected_option_id: 'correct',
        response_text: '',
      }),
    });

    const subRes = await api<{ id: string }>(
      `/api/v1/attempts/${attemptId}/submit/`,
      {
        method: 'POST',
        token: params.candidateToken,
      },
    );
    expect(subRes.status).toBe(201);
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    adminToken = await login('admin@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
    candidateToken = await login('candidate@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  // 1 & 2 & 3: Authorization & RBAC
  it('1, 2 & 3: allows employers and admins to access discovery, rejects candidates with 403, and unauthenticated requests with 401', async () => {
    // 1. Employer access -> 200
    const empRes = await api<CandidateSearchResponse>('/api/v1/employer/candidates/', {
      token: employerToken,
    });
    expect(empRes.status).toBe(200);
    expect(typeof empRes.data.count).toBe('number');
    expect(Array.isArray(empRes.data.results)).toBe(true);

    // 2. Candidate access -> 403
    const candRes = await api<{ detail: string }>('/api/v1/employer/candidates/', {
      token: candidateToken,
    });
    expect(candRes.status).toBe(403);
    expect(candRes.data.detail).toBe('You do not have permission to perform this action.');

    const candPassRes = await api<{ detail: string }>(
      '/api/v1/employer/candidates/22222222-2222-4222-8222-222222222201/passport/',
      { token: candidateToken },
    );
    expect(candPassRes.status).toBe(403);

    // 3. Unauthenticated -> 401
    const unauthRes = await api<{ detail: string }>('/api/v1/employer/candidates/');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.data.detail).toBe('Authentication credentials were not provided.');

    const unauthPassRes = await api<{ detail: string }>(
      '/api/v1/employer/candidates/22222222-2222-4222-8222-222222222201/passport/',
    );
    expect(unauthPassRes.status).toBe(401);
  });

  // 4 & 5: ALL vs ANY skill matching
  it('4 & 5: correctly implements ALL (AND) vs ANY (OR) verified skill matching', async () => {
    const candA = await registerCandidate(`cand_all_a_${Date.now()}@skilltojob.test`, 'Alice', 'MultiSkill');
    const candB = await registerCandidate(`cand_all_b_${Date.now()}@skilltojob.test`, 'Bob', 'SingleSkill');

    // Assessment 1 verifies TypeScript and React
    const assm1 = await createMcqAssessment({
      title: `FullStack Assm ${Date.now()}`,
      skillIds: [SKILL_TYPESCRIPT, SKILL_REACT],
    });
    // Assessment 2 verifies only TypeScript
    const assm2 = await createMcqAssessment({
      title: `TS Only Assm ${Date.now()}`,
      skillIds: [SKILL_TYPESCRIPT],
    });

    // Alice passes assm1 (has both TS and React)
    await passAssessment({
      assessmentId: assm1.assessmentId,
      taskId: assm1.taskId,
      candidateToken: candA.token,
    });

    // Bob passes assm2 (has only TS)
    await passAssessment({
      assessmentId: assm2.assessmentId,
      taskId: assm2.taskId,
      candidateToken: candB.token,
    });

    // Query with skill_match=all for both TypeScript and React
    const allRes = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?skills=${SKILL_TYPESCRIPT},${SKILL_REACT}&skill_match=all`,
      { token: employerToken },
    );
    expect(allRes.status).toBe(200);
    const allIds = allRes.data.results.map((r) => r.id);
    expect(allIds).toContain(candA.userId);
    expect(allIds).not.toContain(candB.userId);

    // Query with skill_match=any for TypeScript and React
    const anyRes = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?skills=${SKILL_TYPESCRIPT},${SKILL_REACT}&skill_match=any`,
      { token: employerToken },
    );
    expect(anyRes.status).toBe(200);
    const anyIds = anyRes.data.results.map((r) => r.id);
    expect(anyIds).toContain(candA.userId);
    expect(anyIds).toContain(candB.userId);
  });

  // 6: Self-reported skills never satisfy verified-skill filters
  it('6: never satisfies verified-skill filters using self-reported skills alone', async () => {
    const unverifiedCand = await registerCandidate(
      `cand_self_${Date.now()}@skilltojob.test`,
      'Charlie',
      'UnverifiedClaim',
    );

    // Charlie self-reports Python on his profile
    const addSkillRes = await api<{ id: string }>('/api/v1/candidate/skills/', {
      method: 'POST',
      token: unverifiedCand.token,
      body: JSON.stringify({
        skill_id: SKILL_PYTHON,
        proficiency_level: 'EXPERT',
        years_of_experience: 5,
      }),
    });
    expect(addSkillRes.status).toBe(201);

    // Employer searches for Python
    const searchRes = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?skills=${SKILL_PYTHON}`,
      { token: employerToken },
    );
    expect(searchRes.status).toBe(200);
    const foundIds = searchRes.data.results.map((r) => r.id);
    expect(foundIds).not.toContain(unverifiedCand.userId);

    // Inspect Charlie's passport as an employer
    const passRes = await api<EmployerPassportResponse>(
      `/api/v1/employer/candidates/${unverifiedCand.userId}/passport/`,
      { token: employerToken },
    );
    expect(passRes.status).toBe(200);
    expect(passRes.data.verified_skills).toHaveLength(0);
    expect(passRes.data.self_reported_skills).toHaveLength(1);
    expect(passRes.data.self_reported_skills[0].skill.id).toBe(SKILL_PYTHON);
    expect(passRes.data.self_reported_skills[0].verification_status).toBe('SELF_REPORTED');
  });

  // 7: Keyword search
  it('7: performs keyword search matching candidate name, headline, location, and bio', async () => {
    const searchCand = await registerCandidate(
      `cand_kw_${Date.now()}@skilltojob.test`,
      'Galileo',
      'Galilei',
    );

    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: searchCand.token,
      body: JSON.stringify({
        headline: 'Astrophysics & Scientific Computing Engineer',
        location: 'Florence, Italy',
        bio: 'Developing observational tools and mathematical algorithms.',
      }),
    });

    // Match by first name
    const res1 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=galileo', {
      token: employerToken,
    });
    expect(res1.data.results.map((r) => r.id)).toContain(searchCand.userId);

    // Match by last name
    const res2 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=galilei', {
      token: employerToken,
    });
    expect(res2.data.results.map((r) => r.id)).toContain(searchCand.userId);

    // Match by headline keyword
    const res3 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=astrophysics', {
      token: employerToken,
    });
    expect(res3.data.results.map((r) => r.id)).toContain(searchCand.userId);

    // Match by location
    const res4 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=florence', {
      token: employerToken,
    });
    expect(res4.data.results.map((r) => r.id)).toContain(searchCand.userId);

    // Unmatched term
    const res5 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=nonexistentterm12345', {
      token: employerToken,
    });
    expect(res5.data.results).toHaveLength(0);
  });

  // 8: Availability and experience filters
  it('8: accurately filters by availability status and minimum years of experience', async () => {
    const candX = await registerCandidate(`cand_flt_x_${Date.now()}@skilltojob.test`, 'Emmeline', 'Pankhurst');
    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: candX.token,
      body: JSON.stringify({
        availability_status: 'ACTIVELY_LOOKING',
        years_of_experience: 6,
      }),
    });

    // Matches availability
    const resAvail = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=Emmeline&availability=ACTIVELY_LOOKING`,
      { token: employerToken },
    );
    expect(resAvail.data.results.map((r) => r.id)).toContain(candX.userId);

    // Rejects non-matching availability
    const resWrongAvail = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=Emmeline&availability=NOT_AVAILABLE`,
      { token: employerToken },
    );
    expect(resWrongAvail.data.results.map((r) => r.id)).not.toContain(candX.userId);

    // Matches min experience (6 >= 5)
    const resExpOk = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=Emmeline&min_experience=5`,
      { token: employerToken },
    );
    expect(resExpOk.data.results.map((r) => r.id)).toContain(candX.userId);

    // Rejects when min experience is higher (6 < 8)
    const resExpTooHigh = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=Emmeline&min_experience=8`,
      { token: employerToken },
    );
    expect(resExpTooHigh.data.results.map((r) => r.id)).not.toContain(candX.userId);
  });

  // 9: Assessment difficulty evidence filter
  it('9: filters candidates holding verified evidence from assessments of a specific difficulty', async () => {
    const diffCand = await registerCandidate(`cand_diff_${Date.now()}@skilltojob.test`, 'Hypatia', 'Alexandria');

    // Create ADVANCED assessment
    const advAssm = await createMcqAssessment({
      title: `Advanced Architecture ${Date.now()}`,
      skillIds: [SKILL_SYSTEMS],
      difficulty: 'ADVANCED',
    });

    await passAssessment({
      assessmentId: advAssm.assessmentId,
      taskId: advAssm.taskId,
      candidateToken: diffCand.token,
    });

    // Query for ADVANCED difficulty evidence
    const resAdv = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=Hypatia&difficulty=ADVANCED`,
      { token: employerToken },
    );
    expect(resAdv.data.results.map((r) => r.id)).toContain(diffCand.userId);

    // Query for BEGINNER difficulty evidence (Hypatia has no beginner evidence)
    const resBeg = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=Hypatia&difficulty=BEGINNER`,
      { token: employerToken },
    );
    expect(resBeg.data.results.map((r) => r.id)).not.toContain(diffCand.userId);
  });

  // 10: Pagination
  it('10: implements stable pagination and validates page and page_size parameters', async () => {
    const p1 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?page=1&page_size=2', {
      token: employerToken,
    });
    expect(p1.status).toBe(200);
    expect(p1.data.page).toBe(1);
    expect(p1.data.page_size).toBe(2);
    expect(p1.data.results.length).toBeLessThanOrEqual(2);

    if (p1.data.total_pages > 1) {
      const p2 = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?page=2&page_size=2', {
        token: employerToken,
      });
      expect(p2.status).toBe(200);
      expect(p2.data.page).toBe(2);
      // Ensure pages have distinct candidate IDs
      const p1Ids = new Set(p1.data.results.map((r) => r.id));
      for (const r of p2.data.results) {
        expect(p1Ids.has(r.id)).toBe(false);
      }
    }

    // Validation edge cases
    const badPage = await api('/api/v1/employer/candidates/?page=0', { token: employerToken });
    expect(badPage.status).toBe(400);

    const badPageSize = await api('/api/v1/employer/candidates/?page_size=100', { token: employerToken });
    expect(badPageSize.status).toBe(400);
  });

  // 11 & 12: Private profile handling
  it('11 & 12: excludes PRIVATE profiles from candidate discovery and returns 404 for direct passport requests', async () => {
    const privCand = await registerCandidate(`cand_priv_${Date.now()}@skilltojob.test`, 'Secret', 'Agent');

    // Set profile visibility to PRIVATE
    const patchRes = await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: privCand.token,
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    expect(patchRes.status).toBe(200);

    // 11. Search should never return private profile
    const searchRes = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=Secret', {
      token: employerToken,
    });
    expect(searchRes.status).toBe(200);
    expect(searchRes.data.results.map((r) => r.id)).not.toContain(privCand.userId);

    // 12. Direct access to private profile passport returns 404
    const passRes = await api<{ detail: string }>(
      `/api/v1/employer/candidates/${privCand.userId}/passport/`,
      { token: employerToken },
    );
    expect(passRes.status).toBe(404);
    expect(passRes.data.detail).toBe('Candidate not found.');
  });

  // 13: Inactive candidate exclusion
  it('13: excludes inactive candidate accounts from search and direct passport access', async () => {
    const inactCand = await registerCandidate(`cand_inact_${Date.now()}@skilltojob.test`, 'Deactivated', 'User');
    const userRec = store.users.get(inactCand.userId)!;
    userRec.is_active = false;

    // Search excludes inactive user
    const searchRes = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=Deactivated', {
      token: employerToken,
    });
    expect(searchRes.data.results.map((r) => r.id)).not.toContain(inactCand.userId);

    // Direct passport returns 404
    const passRes = await api(
      `/api/v1/employer/candidates/${inactCand.userId}/passport/`,
      { token: employerToken },
    );
    expect(passRes.status).toBe(404);
  });

  // 14 & 15: Privacy protection & sensitive data isolation
  it('14 & 15: never exposes email, auth secrets, raw written answers, reviewer details, or failed attempts', async () => {
    const leakTestCand = await registerCandidate(
      `cand_leaktest_${Date.now()}@skilltojob.test`,
      'Privacy',
      'TestCandidate',
    );

    // Add education, experience, certification
    await api('/api/v1/candidate/educations/', {
      method: 'POST',
      token: leakTestCand.token,
      body: JSON.stringify({
        institution: 'University of Cambridge',
        degree: 'Bachelor of Arts',
        field_of_study: 'Computer Science',
        start_date: '2018-09-01',
        end_date: '2021-06-30',
        description: 'Undergraduate study in algorithms and architecture.',
      }),
    });

    await api('/api/v1/candidate/experiences/', {
      method: 'POST',
      token: leakTestCand.token,
      body: JSON.stringify({
        company: 'Acme Systems',
        position: 'Software Engineer',
        start_date: '2021-07-01',
        is_current: true,
        description: 'Backend platform engineer.',
      }),
    });

    // Pass an assessment
    const passAssm = await createMcqAssessment({
      title: `Privacy Assm ${Date.now()}`,
      skillIds: [SKILL_TYPESCRIPT],
    });
    await passAssessment({
      assessmentId: passAssm.assessmentId,
      taskId: passAssm.taskId,
      candidateToken: leakTestCand.token,
    });

    // 14. Check discovery results payload
    const searchRes = await api<CandidateSearchResponse>('/api/v1/employer/candidates/?q=Privacy', {
      token: employerToken,
    });
    expect(searchRes.status).toBe(200);
    const candResult = searchRes.data.results.find((r) => r.id === leakTestCand.userId)!;
    expect(candResult).toBeDefined();

    const searchJson = JSON.stringify(candResult);
    expect(searchJson).not.toContain('email');
    expect(searchJson).not.toContain('password');
    expect(searchJson).not.toContain('cand_leaktest');

    // 15. Check candidate passport payload
    const passRes = await api<EmployerPassportResponse>(
      `/api/v1/employer/candidates/${leakTestCand.userId}/passport/`,
      { token: employerToken },
    );
    expect(passRes.status).toBe(200);
    const passport = passRes.data;

    // Check candidate profile & summary
    expect(passport.profile.first_name).toBe('Privacy');
    expect(passport.profile.last_name).toBe('TestCandidate');
    expect((passport.profile as Record<string, unknown>).email).toBeUndefined();

    // Check education and experiences exist
    expect(passport.educations).toHaveLength(1);
    expect(passport.educations[0].institution).toBe('University of Cambridge');
    expect(passport.experiences).toHaveLength(1);
    expect(passport.experiences[0].company).toBe('Acme Systems');

    // Stringify entire response to ensure no sensitive tokens/answers/reviewer fields leaked
    const passJson = JSON.stringify(passport);
    expect(passJson).not.toContain('passwordHash');
    expect(passJson).not.toContain('cand_leaktest');
    expect(passJson).not.toContain('responses_snapshot');
    expect(passJson).not.toContain('correct_option_id');
    expect(passJson).not.toContain('reviewer_id');
    expect(passJson).not.toContain('reviewer_name');
    expect(passJson).not.toContain('reviewer_email');
    expect(passJson).not.toContain('pending_evaluations');
    expect(passJson).not.toContain('FAILED');

    // Verified skills should contain public assessment title and score percentage
    expect(passport.verified_skills).toHaveLength(1);
    expect(passport.verified_skills[0].evidence).toHaveLength(1);
    expect(passport.verified_skills[0].evidence[0].final_percentage).toBe(100);
  });

  // 16: ADMIN access
  it('16: allows ADMIN users full access to employer discovery and candidate passport inspection', async () => {
    const adminSearchRes = await api<CandidateSearchResponse>('/api/v1/employer/candidates/', {
      token: adminToken,
    });
    expect(adminSearchRes.status).toBe(200);
    expect(adminSearchRes.data.results.length).toBeGreaterThan(0);

    const firstCandId = adminSearchRes.data.results[0].id;
    const adminPassRes = await api<EmployerPassportResponse>(
      `/api/v1/employer/candidates/${firstCandId}/passport/`,
      { token: adminToken },
    );
    expect(adminPassRes.status).toBe(200);
    expect(adminPassRes.data.profile.candidate_id).toBe(firstCandId);
  });

  // 17: min_experience numeric & non-finite validation
  it('17: validates min_experience using finite non-negative numbers and rejects Infinity, -Infinity, NaN, and negative values', async () => {
    const expCand = await registerCandidate(
      `cand_minexp_${Date.now()}@skilltojob.test`,
      'MinExp',
      'Tester',
    );
    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: expCand.token,
      body: JSON.stringify({ years_of_experience: 3 }),
    });

    // Valid integers (0, 3)
    const zeroRes = await api<CandidateSearchResponse>(
      '/api/v1/employer/candidates/?q=MinExp&min_experience=0',
      { token: employerToken },
    );
    expect(zeroRes.status).toBe(200);
    expect(zeroRes.data.results.map((r) => r.id)).toContain(expCand.userId);

    const exactIntRes = await api<CandidateSearchResponse>(
      '/api/v1/employer/candidates/?q=MinExp&min_experience=3',
      { token: employerToken },
    );
    expect(exactIntRes.status).toBe(200);
    expect(exactIntRes.data.results.map((r) => r.id)).toContain(expCand.userId);

    // Valid decimals (2.5 passes, 3.5 excludes 3 years)
    const decMatchRes = await api<CandidateSearchResponse>(
      '/api/v1/employer/candidates/?q=MinExp&min_experience=2.5',
      { token: employerToken },
    );
    expect(decMatchRes.status).toBe(200);
    expect(decMatchRes.data.results.map((r) => r.id)).toContain(expCand.userId);

    const decHigherRes = await api<CandidateSearchResponse>(
      '/api/v1/employer/candidates/?q=MinExp&min_experience=3.5',
      { token: employerToken },
    );
    expect(decHigherRes.status).toBe(200);
    expect(decHigherRes.data.results.map((r) => r.id)).not.toContain(expCand.userId);

    // Empty and missing values succeed as unfiltered
    const emptyRes = await api<CandidateSearchResponse>(
      '/api/v1/employer/candidates/?q=MinExp&min_experience=',
      { token: employerToken },
    );
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.data.results.map((r) => r.id)).toContain(expCand.userId);

    const missingRes = await api<CandidateSearchResponse>(
      '/api/v1/employer/candidates/?q=MinExp',
      { token: employerToken },
    );
    expect(missingRes.status).toBe(200);
    expect(missingRes.data.results.map((r) => r.id)).toContain(expCand.userId);

    // Invalid inputs -> 400
    for (const invalidValue of ['-1', '-0.5', 'NaN', 'abc', 'Infinity', '-Infinity', '1e309']) {
      const invalidRes = await api<{ min_experience?: string[] }>(
        `/api/v1/employer/candidates/?min_experience=${encodeURIComponent(invalidValue)}`,
        { token: employerToken },
      );
      expect(invalidRes.status).toBe(400);
      expect(invalidRes.data.min_experience).toEqual([
        'min_experience must be a non-negative number.',
      ]);
    }
  });

  // 18: Deterministic sorting tie-breakers
  it('18: produces deterministic ordering when candidates share verified counts and first names', async () => {
    const tag = `SortTie${Date.now()}`;
    const candZeta = await registerCandidate(`sort_z_${Date.now()}@skilltojob.test`, tag, 'Zeta');
    const candAlpha = await registerCandidate(`sort_a_${Date.now()}@skilltojob.test`, tag, 'Alpha');
    const candSame1 = await registerCandidate(`sort_s1_${Date.now()}@skilltojob.test`, tag, 'Mirror');
    const candSame2 = await registerCandidate(`sort_s2_${Date.now()}@skilltojob.test`, tag, 'Mirror');

    const expectedSameOrder = [candSame1.userId, candSame2.userId].sort((a, b) =>
      a.localeCompare(b),
    );

    const res1 = await api<CandidateSearchResponse>(`/api/v1/employer/candidates/?q=${tag}`, {
      token: employerToken,
    });
    const res2 = await api<CandidateSearchResponse>(`/api/v1/employer/candidates/?q=${tag}`, {
      token: employerToken,
    });

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    const ids1 = res1.data.results.map((r) => r.id);
    const ids2 = res2.data.results.map((r) => r.id);

    expect(ids1).toEqual([candAlpha.userId, ...expectedSameOrder, candZeta.userId]);
    expect(ids2).toEqual(ids1);
  });

  // 19: Candidate visibility & passport lookup by user ID vs profile ID
  it('19: enforces PUBLIC vs EMPLOYERS_ONLY vs PRIVATE visibility and supports passport lookup by user ID and profile ID', async () => {
    const uniqueTag = `VisLookup${Date.now()}`;
    const pubCand = await registerCandidate(
      `pub_${Date.now()}@skilltojob.test`,
      uniqueTag,
      'Public',
    );
    const empOnlyCand = await registerCandidate(
      `emponly_${Date.now()}@skilltojob.test`,
      uniqueTag,
      'EmployersOnly',
    );
    const privCand = await registerCandidate(
      `priv_${Date.now()}@skilltojob.test`,
      uniqueTag,
      'Private',
    );
    const inactiveCand = await registerCandidate(
      `inact_${Date.now()}@skilltojob.test`,
      uniqueTag,
      'Inactive',
    );

    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: pubCand.token,
      body: JSON.stringify({ visibility: 'PUBLIC' }),
    });
    const empOnlyPatch = await api<{ id: string }>('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: empOnlyCand.token,
      body: JSON.stringify({ visibility: 'EMPLOYERS_ONLY' }),
    });
    expect(empOnlyPatch.status).toBe(200);
    const empOnlyProfileId = empOnlyPatch.data.id;

    const privPatch = await api<{ id: string }>('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: privCand.token,
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    expect(privPatch.status).toBe(200);
    const privProfileId = privPatch.data.id;

    const inactiveUserRec = store.users.get(inactiveCand.userId)!;
    inactiveUserRec.is_active = false;

    // Discovery returns PUBLIC and EMPLOYERS_ONLY, excludes PRIVATE and inactive
    const discoveryRes = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=${uniqueTag}`,
      { token: employerToken },
    );
    expect(discoveryRes.status).toBe(200);
    const discoveredIds = discoveryRes.data.results.map((r) => r.id);
    expect(discoveredIds).toContain(pubCand.userId);
    expect(discoveredIds).toContain(empOnlyCand.userId);
    expect(discoveredIds).not.toContain(privCand.userId);
    expect(discoveredIds).not.toContain(inactiveCand.userId);

    // Passport lookup by user ID and by profile ID return identical sanitized passport
    const passByUserId = await api<EmployerPassportResponse>(
      `/api/v1/employer/candidates/${empOnlyCand.userId}/passport/`,
      { token: employerToken },
    );
    expect(passByUserId.status).toBe(200);
    expect(passByUserId.data.profile.candidate_id).toBe(empOnlyCand.userId);
    expect(passByUserId.data.profile.visibility).toBe('EMPLOYERS_ONLY');

    const passByProfileId = await api<EmployerPassportResponse>(
      `/api/v1/employer/candidates/${empOnlyProfileId}/passport/`,
      { token: employerToken },
    );
    expect(passByProfileId.status).toBe(200);
    expect(passByProfileId.data).toEqual(passByUserId.data);

    // Non-candidate (employer user ID), nonexistent, private (user/profile ID), and inactive return 404
    const employerUser = Array.from(store.users.values()).find((u) => u.role === 'EMPLOYER')!;
    for (const blockedId of [
      privCand.userId,
      privProfileId,
      inactiveCand.userId,
      employerUser.id,
      'nonexistent-candidate-id',
    ]) {
      const blockedRes = await api<{ detail: string }>(
        `/api/v1/employer/candidates/${blockedId}/passport/`,
        { token: employerToken },
      );
      expect(blockedRes.status).toBe(404);
      expect(blockedRes.data.detail).toBe('Candidate not found.');
    }
  });

  // 20: Combined filters and invalid filter error contracts
  it('20: supports combined discovery filters and returns 400 on invalid filter parameters', async () => {
    const tag = `ComboFilter${Date.now()}`;
    const matchingCand = await registerCandidate(
      `combo_match_${Date.now()}@skilltojob.test`,
      tag,
      'Match',
    );
    const lowerExpCand = await registerCandidate(
      `combo_low_${Date.now()}@skilltojob.test`,
      tag,
      'LowExp',
    );

    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: matchingCand.token,
      body: JSON.stringify({
        availability_status: 'ACTIVELY_LOOKING',
        years_of_experience: 6,
      }),
    });
    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: lowerExpCand.token,
      body: JSON.stringify({
        availability_status: 'ACTIVELY_LOOKING',
        years_of_experience: 1,
      }),
    });

    const expAssm = await createMcqAssessment({
      title: `Combo Expert ${Date.now()}`,
      skillIds: [SKILL_TYPESCRIPT, SKILL_REACT],
      difficulty: 'EXPERT',
    });
    await passAssessment({
      assessmentId: expAssm.assessmentId,
      taskId: expAssm.taskId,
      candidateToken: matchingCand.token,
    });
    await passAssessment({
      assessmentId: expAssm.assessmentId,
      taskId: expAssm.taskId,
      candidateToken: lowerExpCand.token,
    });

    const comboRes = await api<CandidateSearchResponse>(
      `/api/v1/employer/candidates/?q=${tag}&skills=${SKILL_TYPESCRIPT},${SKILL_REACT}&skill_match=all&availability=ACTIVELY_LOOKING&min_experience=4&difficulty=EXPERT`,
      { token: employerToken },
    );
    expect(comboRes.status).toBe(200);
    expect(comboRes.data.results.map((r) => r.id)).toEqual([matchingCand.userId]);

    // Invalid filter values preserve 400 contracts
    const badSkillMatch = await api<{ skill_match?: string[] }>(
      '/api/v1/employer/candidates/?skill_match=xor',
      { token: employerToken },
    );
    expect(badSkillMatch.status).toBe(400);
    expect(badSkillMatch.data.skill_match).toBeDefined();

    const badAvailability = await api<{ availability?: string[] }>(
      '/api/v1/employer/candidates/?availability=FREELANCE',
      { token: employerToken },
    );
    expect(badAvailability.status).toBe(400);
    expect(badAvailability.data.availability).toBeDefined();

    const badDifficulty = await api<{ difficulty?: string[] }>(
      '/api/v1/employer/candidates/?difficulty=IMPOSSIBLE',
      { token: employerToken },
    );
    expect(badDifficulty.status).toBe(400);
    expect(badDifficulty.data.difficulty).toBeDefined();
  });
});
