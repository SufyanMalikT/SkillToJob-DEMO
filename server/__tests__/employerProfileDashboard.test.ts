import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  findEmployerProfileByEmployerId,
  seedInitialData,
  store,
} from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface EmployerProfileResponse {
  id: string | null;
  employer_id: string;
  company_name: string;
  website_url: string;
  industry: string;
  company_size: string;
  location: string;
  description: string;
  created_at: string | null;
  updated_at: string | null;
  has_profile: boolean;
  company_profile_completed: boolean;
  company_profile_completion_percentage: number;
}

interface EmployerDashboardResponse {
  company_profile_completed: boolean;
  company_profile_completion_percentage: number;
  has_company_profile: boolean;
  company_name: string;
  shortlist_count: number;
  available_verified_candidate_count: number;
}

interface CandidateSearchResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: Array<{
    id: string;
    first_name: string;
    last_name: string;
    years_of_experience: number | null;
    verified_skills_count: number;
    total_evidence_count: number;
    verified_skills: Array<{
      id: string;
      name: string;
      best_percentage: number;
      latest_verified_at: string;
    }>;
    is_shortlisted?: boolean;
    latest_verified_at?: string;
    best_verified_percentage?: number | null;
  }>;
}

interface EmployerPassportResponse {
  profile: { candidate_id: string };
  summary: { verified_skills_count: number };
  is_shortlisted: boolean;
}

describe('Milestone E1: Employer Company Profile, Dashboard, Discovery Sort/Verified & Passport Shortlist', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let demoEmployerToken = '';
  let demoCandidateToken = '';

  const SKILL_TYPESCRIPT = '11111111-1111-4111-8111-111111111101';
  const SKILL_REACT = '11111111-1111-4111-8111-111111111102';
  const SKILL_PYTHON = '11111111-1111-4111-8111-111111111105';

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

  async function registerUser(
    role: 'EMPLOYER' | 'CANDIDATE',
    email: string,
    firstName: string,
    lastName: string,
  ): Promise<{ token: string; userId: string }> {
    const res = await api<AuthPayload>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: 'StrongPassword99!',
        first_name: firstName,
        last_name: lastName,
        role,
      }),
    });
    expect(res.status).toBe(201);
    return { token: res.data.tokens.access, userId: res.data.user.id };
  }

  async function createMcqAssessment(params: {
    title: string;
    skillIds: string[];
    passingScore?: number;
  }): Promise<{ assessmentId: string; taskId: string }> {
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: params.title,
        description: `${params.title} description.`,
        instructions: 'Choose the right answer.',
        skill_ids: params.skillIds,
        difficulty: 'INTERMEDIATE',
        duration_minutes: 20,
        max_attempts: 1,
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
          prompt: 'Select option.',
          task_type: 'MULTIPLE_CHOICE',
          order: 1,
          points: 100,
          config: {
            options: [
              { id: 'opt-a', text: 'Part A' },
              { id: 'opt-b', text: 'Part B' },
            ],
            correct_option_id: 'opt-a',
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

  async function createWeightedAssessment(params: {
    title: string;
    skillIds: string[];
  }): Promise<{ assessmentId: string; t1Id: string; t2Id: string }> {
    const created = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: params.title,
        description: `${params.title} description.`,
        instructions: 'Choose options.',
        skill_ids: params.skillIds,
        difficulty: 'ADVANCED',
        duration_minutes: 25,
        max_attempts: 1,
        passing_score: 50,
      }),
    });
    expect(created.status).toBe(201);
    const assessmentId = created.data.id;

    const t1 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task 1',
        prompt: '80 pts task.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 80,
        config: {
          options: [
            { id: 'ok', text: 'Correct' },
            { id: 'bad', text: 'Wrong' },
          ],
          correct_option_id: 'ok',
        },
      }),
    });
    expect(t1.status).toBe(201);

    const t2 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task 2',
        prompt: '20 pts task.',
        task_type: 'MULTIPLE_CHOICE',
        order: 2,
        points: 20,
        config: {
          options: [
            { id: 'ok', text: 'Correct' },
            { id: 'bad', text: 'Wrong' },
          ],
          correct_option_id: 'ok',
        },
      }),
    });
    expect(t2.status).toBe(201);

    const pub = await api(`/api/v1/admin/assessments/${assessmentId}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    expect(pub.status).toBe(200);

    return { assessmentId, t1Id: t1.data.id, t2Id: t2.data.id };
  }

  async function takeMcqAssessment(params: {
    assessmentId: string;
    candidateToken: string;
    responses: Array<{ taskId: string; optionId: string }>;
  }) {
    const startRes = await api<{ id: string }>(
      `/api/v1/assessments/${params.assessmentId}/start/`,
      {
        method: 'POST',
        token: params.candidateToken,
      },
    );
    expect(startRes.status).toBe(201);
    const attemptId = startRes.data.id;

    for (const r of params.responses) {
      await api(`/api/v1/attempts/${attemptId}/responses/`, {
        method: 'PUT',
        token: params.candidateToken,
        body: JSON.stringify({
          task_id: r.taskId,
          selected_option_id: r.optionId,
          response_text: '',
        }),
      });
    }

    const sub = await api<{ id: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: params.candidateToken,
    });
    expect(sub.status).toBe(201);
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
    demoEmployerToken = await login('employer@skilltojob.dev');
    demoCandidateToken = await login('candidate@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  describe('Company Profile & Demo Seeding', () => {
    it('seeds demo employer company profile idempotently without duplicates', async () => {
      const demoEmployerId = '22222222-2222-4222-8222-222222222202';
      const seededProfile = findEmployerProfileByEmployerId(demoEmployerId);
      expect(seededProfile).toBeDefined();
      expect(seededProfile?.id).toBe('77777777-7777-4777-8777-777777777701');
      expect(seededProfile?.company_name).toBe('Compiler Systems Labs');

      // Calling seedInitialData repeatedly must create zero duplicates
      const countBefore = store.employerProfiles.size;
      const inserted = seedInitialData();
      expect(inserted).toBe(false);
      expect(store.employerProfiles.size).toBe(countBefore);

      const res = await api<EmployerProfileResponse>('/api/v1/employer/profile/', {
        token: demoEmployerToken,
      });
      expect(res.status).toBe(200);
      expect(res.data.has_profile).toBe(true);
      expect(res.data.company_name).toBe('Compiler Systems Labs');
      expect(res.data.company_profile_completed).toBe(false);
      expect(res.data.company_profile_completion_percentage).toBe(83);
    });

    it('supports empty defaults, creation, editing, ownership isolation, and full field validation', async () => {
      const tag = Date.now();
      const empA = await registerUser('EMPLOYER', `emp_prof_a_${tag}@skilltojob.test`, 'Ada', 'Recruiter');
      const empB = await registerUser('EMPLOYER', `emp_prof_b_${tag}@skilltojob.test`, 'Ben', 'Recruiter');

      // Unauthenticated -> 401
      const unauthGet = await api('/api/v1/employer/profile/');
      expect(unauthGet.status).toBe(401);
      const unauthPut = await api('/api/v1/employer/profile/', {
        method: 'PUT',
        body: JSON.stringify({ company_name: 'Unauth Co' }),
      });
      expect(unauthPut.status).toBe(401);

      // CANDIDATE & ADMIN receive 403 on employer company profile endpoints
      for (const forbiddenToken of [demoCandidateToken, adminToken]) {
        const g = await api('/api/v1/employer/profile/', { token: forbiddenToken });
        expect(g.status).toBe(403);
        const p = await api('/api/v1/employer/profile/', {
          method: 'PUT',
          token: forbiddenToken,
          body: JSON.stringify({ company_name: 'Forbidden Co' }),
        });
        expect(p.status).toBe(403);
      }

      // Initial GET returns empty defaults & has_profile=false
      const initial = await api<EmployerProfileResponse>('/api/v1/employer/profile/', {
        token: empA.token,
      });
      expect(initial.status).toBe(200);
      expect(initial.data).toMatchObject({
        id: null,
        employer_id: empA.userId,
        company_name: '',
        has_profile: false,
        company_profile_completed: false,
        company_profile_completion_percentage: 0,
      });

      // Validation checks on PUT
      const badJsonBody = await api<{ detail: string }>('/api/v1/employer/profile/', {
        method: 'PUT',
        token: empA.token,
        body: JSON.stringify(['not-an-object']),
      });
      expect(badJsonBody.status).toBe(400);

      const blankName = await api<{ company_name?: string[] }>('/api/v1/employer/profile/', {
        method: 'PUT',
        token: empA.token,
        body: JSON.stringify({ company_name: '   ' }),
      });
      expect(blankName.status).toBe(400);
      expect(blankName.data.company_name).toBeDefined();

      const nonString = await api<{ company_name?: string[]; website_url?: string[] }>(
        '/api/v1/employer/profile/',
        {
          method: 'PUT',
          token: empA.token,
          body: JSON.stringify({ company_name: 123, website_url: false }),
        },
      );
      expect(nonString.status).toBe(400);
      expect(nonString.data.company_name).toBeDefined();
      expect(nonString.data.website_url).toBeDefined();

      for (const badUrl of ['ftp://example.com', 'javascript:alert(1)', 'not-a-url', 'https://bad host.com']) {
        const badUrlRes = await api<{ website_url?: string[] }>('/api/v1/employer/profile/', {
          method: 'PUT',
          token: empA.token,
          body: JSON.stringify({ company_name: 'Valid Co', website_url: badUrl }),
        });
        expect(badUrlRes.status).toBe(400);
        expect(badUrlRes.data.website_url).toBeDefined();
      }

      const tooLong = await api<{
        company_name?: string[];
        website_url?: string[];
        industry?: string[];
        company_size?: string[];
        location?: string[];
        description?: string[];
      }>('/api/v1/employer/profile/', {
        method: 'PUT',
        token: empA.token,
        body: JSON.stringify({
          company_name: 'A'.repeat(121),
          website_url: `https://example.com/${'x'.repeat(240)}`,
          industry: 'I'.repeat(101),
          company_size: 'S'.repeat(61),
          location: 'L'.repeat(121),
          description: 'D'.repeat(2001),
        }),
      });
      expect(tooLong.status).toBe(400);
      expect(tooLong.data.company_name).toBeDefined();
      expect(tooLong.data.website_url).toBeDefined();
      expect(tooLong.data.industry).toBeDefined();
      expect(tooLong.data.company_size).toBeDefined();
      expect(tooLong.data.location).toBeDefined();
      expect(tooLong.data.description).toBeDefined();

      // Create profile (201) ignoring spoofed employer_id/id
      const createRes = await api<EmployerProfileResponse>('/api/v1/employer/profile/', {
        method: 'PUT',
        token: empA.token,
        body: JSON.stringify({
          id: 'spoofed-profile-id',
          employer_id: empB.userId,
          company_name: '  Acme Cloud Systems  ',
          website_url: '  http://acme-cloud.example.com  ',
          industry: '',
          company_size: '11-50',
          location: 'Toronto, Canada',
          description: '',
        }),
      });
      expect(createRes.status).toBe(201);
      expect(createRes.data.id).not.toBe('spoofed-profile-id');
      expect(createRes.data.employer_id).toBe(empA.userId);
      expect(createRes.data.company_name).toBe('Acme Cloud Systems');
      expect(createRes.data.website_url).toBe('http://acme-cloud.example.com');
      expect(createRes.data.has_profile).toBe(true);
      expect(createRes.data.company_profile_completed).toBe(false);
      // 4/6 fields filled => 67%
      expect(createRes.data.company_profile_completion_percentage).toBe(67);

      // Employer B still has no profile (strict isolation)
      const empBGet = await api<EmployerProfileResponse>('/api/v1/employer/profile/', {
        token: empB.token,
      });
      expect(empBGet.status).toBe(200);
      expect(empBGet.data.has_profile).toBe(false);

      // Update profile (200) to 100% complete
      const updateRes = await api<EmployerProfileResponse>('/api/v1/employer/profile/', {
        method: 'PUT',
        token: empA.token,
        body: JSON.stringify({
          company_name: 'Acme Cloud Systems Inc.',
          website_url: 'https://acme-cloud.example.com',
          industry: 'Distributed Systems',
          company_size: '51-200',
          location: 'Toronto, ON',
          description: 'Building verifiable cloud developer infrastructure.',
        }),
      });
      expect(updateRes.status).toBe(200);
      expect(updateRes.data.id).toBe(createRes.data.id);
      expect(updateRes.data.company_profile_completed).toBe(true);
      expect(updateRes.data.company_profile_completion_percentage).toBe(100);
    });
  });

  describe('Live Employer Dashboard Endpoint', () => {
    it('returns live employer-isolated metrics excluding private/inactive/unverified candidates', async () => {
      const tag = Date.now();
      const emp1 = await registerUser('EMPLOYER', `dash_emp1_${tag}@skilltojob.test`, 'Dash1', 'Employer');
      const emp2 = await registerUser('EMPLOYER', `dash_emp2_${tag}@skilltojob.test`, 'Dash2', 'Employer');

      // RBAC checks
      expect((await api('/api/v1/employer/dashboard/')).status).toBe(401);
      expect((await api('/api/v1/employer/dashboard/', { token: demoCandidateToken })).status).toBe(403);
      expect((await api('/api/v1/employer/dashboard/', { token: adminToken })).status).toBe(403);

      // Initial dashboard before profile or shortlists
      const dashBefore = await api<EmployerDashboardResponse>('/api/v1/employer/dashboard/', {
        token: emp1.token,
      });
      expect(dashBefore.status).toBe(200);
      expect(dashBefore.data.has_company_profile).toBe(false);
      expect(dashBefore.data.company_profile_completed).toBe(false);
      expect(dashBefore.data.company_profile_completion_percentage).toBe(0);
      expect(dashBefore.data.shortlist_count).toBe(0);

      const initialPoolCount = dashBefore.data.available_verified_candidate_count;

      // Register 3 candidates: verified public, self-reported only public, verified private
      const candVerified = await registerUser('CANDIDATE', `dash_v_${tag}@skilltojob.test`, 'Verified', 'Cand');
      const candSelfOnly = await registerUser('CANDIDATE', `dash_s_${tag}@skilltojob.test`, 'Self', 'Only');
      const candPrivateVerified = await registerUser('CANDIDATE', `dash_p_${tag}@skilltojob.test`, 'Private', 'Verified');

      const assm = await createMcqAssessment({
        title: `Dashboard Verified ${tag}`,
        skillIds: [SKILL_TYPESCRIPT],
      });

      await takeMcqAssessment({
        assessmentId: assm.assessmentId,
        candidateToken: candVerified.token,
        responses: [{ taskId: assm.taskId, optionId: 'opt-a' }],
      });
      await takeMcqAssessment({
        assessmentId: assm.assessmentId,
        candidateToken: candPrivateVerified.token,
        responses: [{ taskId: assm.taskId, optionId: 'opt-a' }],
      });

      // Self-reported only skill on candSelfOnly must NOT count as verified talent
      await api('/api/v1/candidate/skills/', {
        method: 'POST',
        token: candSelfOnly.token,
        body: JSON.stringify({
          skill_id: SKILL_PYTHON,
          proficiency_level: 'EXPERT',
          years_of_experience: 4,
        }),
      });

      // Mark candPrivateVerified as PRIVATE
      await api('/api/v1/candidate/profile/', {
        method: 'PATCH',
        token: candPrivateVerified.token,
        body: JSON.stringify({ visibility: 'PRIVATE' }),
      });

      // Shortlist both candVerified and candSelfOnly for emp1
      await api(`/api/v1/employer/shortlist/${candVerified.userId}/`, {
        method: 'POST',
        token: emp1.token,
      });
      await api(`/api/v1/employer/shortlist/${candSelfOnly.userId}/`, {
        method: 'POST',
        token: emp1.token,
      });

      // Save partial company profile for emp1
      await api('/api/v1/employer/profile/', {
        method: 'PUT',
        token: emp1.token,
        body: JSON.stringify({
          company_name: 'Dash Works',
          industry: 'AI Tooling',
          location: 'Austin, TX',
        }),
      });

      const dashAfter = await api<EmployerDashboardResponse>('/api/v1/employer/dashboard/', {
        token: emp1.token,
      });
      expect(dashAfter.status).toBe(200);
      expect(dashAfter.data.has_company_profile).toBe(true);
      expect(dashAfter.data.company_name).toBe('Dash Works');
      expect(dashAfter.data.company_profile_completed).toBe(false);
      expect(dashAfter.data.company_profile_completion_percentage).toBe(50);
      expect(dashAfter.data.shortlist_count).toBe(2);
      // Only +1 because candVerified is discoverable verified, while self-reported and private are excluded
      expect(dashAfter.data.available_verified_candidate_count).toBe(initialPoolCount + 1);

      // Hide candSelfOnly -> shortlist_count drops from 2 to 1 automatically
      await api('/api/v1/candidate/profile/', {
        method: 'PATCH',
        token: candSelfOnly.token,
        body: JSON.stringify({ visibility: 'PRIVATE' }),
      });

      const dashAfterPrivate = await api<EmployerDashboardResponse>('/api/v1/employer/dashboard/', {
        token: emp1.token,
      });
      expect(dashAfterPrivate.data.shortlist_count).toBe(1);

      // Isolation: emp2 shortlist count remains 0
      const emp2Dash = await api<EmployerDashboardResponse>('/api/v1/employer/dashboard/', {
        token: emp2.token,
      });
      expect(emp2Dash.data.shortlist_count).toBe(0);
      expect(emp2Dash.data.has_company_profile).toBe(false);
    });
  });

  describe('Discovery verified_only, Sorting & Passport is_shortlisted', () => {
    it('supports verified_only=true|false, all 5 deterministic sort modes, 400 validation errors, and passport is_shortlisted scoping', async () => {
      const tag = `E1Sort${Date.now()}`;
      const empPrimary = await registerUser('EMPLOYER', `sort_emp1_${tag}@skilltojob.test`, 'Primary', 'Employer');
      const empOther = await registerUser('EMPLOYER', `sort_emp2_${tag}@skilltojob.test`, 'Other', 'Employer');

      // Candidate 1: 2 verified skills (TS+React), 2 evidence items (100% score), 3 years experience
      const candTwoSkills = await registerUser('CANDIDATE', `s_c1_${tag}@skilltojob.test`, tag, 'TwoSkills');
      await api('/api/v1/candidate/profile/', {
        method: 'PATCH',
        token: candTwoSkills.token,
        body: JSON.stringify({ years_of_experience: 3 }),
      });

      // Candidate 2: 1 verified skill (TS), 2 evidence items, 10 years experience, 80% best score
      const candSenior = await registerUser('CANDIDATE', `s_c2_${tag}@skilltojob.test`, tag, 'Senior');
      await api('/api/v1/candidate/profile/', {
        method: 'PATCH',
        token: candSenior.token,
        body: JSON.stringify({ years_of_experience: 10 }),
      });

      // Candidate 3: Unverified (self-reported only), 12 years experience
      const candUnverified = await registerUser('CANDIDATE', `s_c3_${tag}@skilltojob.test`, tag, 'Unverified');
      await api('/api/v1/candidate/profile/', {
        method: 'PATCH',
        token: candUnverified.token,
        body: JSON.stringify({ years_of_experience: 12 }),
      });
      await api('/api/v1/candidate/skills/', {
        method: 'POST',
        token: candUnverified.token,
        body: JSON.stringify({
          skill_id: SKILL_TYPESCRIPT,
          proficiency_level: 'EXPERT',
          years_of_experience: 8,
        }),
      });

      // Failed attempt for candUnverified must NEVER affect verified_only or best_score
      const strictAssm = await createMcqAssessment({
        title: `Strict Pass ${tag}`,
        skillIds: [SKILL_TYPESCRIPT],
        passingScore: 70,
      });
      await takeMcqAssessment({
        assessmentId: strictAssm.assessmentId,
        candidateToken: candUnverified.token,
        responses: [{ taskId: strictAssm.taskId, optionId: 'opt-b' }],
      });

      // Give candTwoSkills 1 assessment covering TS + React -> 2 verified skills, 2 evidence rows, 100% score
      const dualAssm = await createMcqAssessment({
        title: `Dual Skill ${tag}`,
        skillIds: [SKILL_TYPESCRIPT, SKILL_REACT],
      });
      await takeMcqAssessment({
        assessmentId: dualAssm.assessmentId,
        candidateToken: candTwoSkills.token,
        responses: [{ taskId: dualAssm.taskId, optionId: 'opt-a' }],
      });

      // Give candSenior an 80% pass on TS, verified AFTER candTwoSkills so candSenior is more recent
      const weightedTs = await createWeightedAssessment({
        title: `Weighted TS ${tag}`,
        skillIds: [SKILL_TYPESCRIPT],
      });
      await takeMcqAssessment({
        assessmentId: weightedTs.assessmentId,
        candidateToken: candSenior.token,
        responses: [
          { taskId: weightedTs.t1Id, optionId: 'ok' },
          { taskId: weightedTs.t2Id, optionId: 'bad' },
        ],
      });

      // Make sure candSenior's evidence timestamp is strictly newer than candTwoSkills'
      for (const ev of store.skillEvidence.values()) {
        if (ev.candidate_id === candTwoSkills.userId) {
          ev.verified_at = '2026-12-01T10:00:00.000Z';
        } else if (ev.candidate_id === candSenior.userId) {
          ev.verified_at = '2026-12-10T10:00:00.000Z';
        }
      }

      // 1. verified_only=true excludes candUnverified; verified_only=false includes candUnverified
      const verifiedOnlyTrue = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&verified_only=true`,
        { token: empPrimary.token },
      );
      expect(verifiedOnlyTrue.status).toBe(200);
      expect(verifiedOnlyTrue.data.results.map((r) => r.id)).toEqual([
        candTwoSkills.userId,
        candSenior.userId,
      ]);

      const verifiedOnlyFalse = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&verified_only=false`,
        { token: empPrimary.token },
      );
      expect(verifiedOnlyFalse.status).toBe(200);
      expect(verifiedOnlyFalse.data.results.map((r) => r.id)).toContain(candUnverified.userId);

      // 2. Give candSenior a second TS evidence record so total_evidence_count (2) beats candTwoSkills? Wait:
      // candTwoSkills has 2 evidence rows (1 per skill) and candSenior has 1 right now. Let's give candSenior 2 more TS evidence rows -> 3 total evidence rows.
      const extraTs1 = await createMcqAssessment({
        title: `Extra TS 1 ${tag}`,
        skillIds: [SKILL_TYPESCRIPT],
      });
      await takeMcqAssessment({
        assessmentId: extraTs1.assessmentId,
        candidateToken: candSenior.token,
        responses: [{ taskId: extraTs1.taskId, optionId: 'opt-a' }],
      });
      // Adjust extraTs1 verified_at older than weightedTs so latest_verified_at stays controlled, and score to 75% so best_score stays 80%
      for (const ev of store.skillEvidence.values()) {
        if (ev.candidate_id === candSenior.userId && ev.assessment_id === extraTs1.assessmentId) {
          ev.verified_at = '2026-12-09T10:00:00.000Z';
          ev.final_percentage = 75;
        }
      }

      // Now compare all 5 sorts:
      // - verified_skills: TwoSkills (2) > Senior (1) > Unverified (0)
      const sortVerified = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&sort=verified_skills`,
        { token: empPrimary.token },
      );
      expect(sortVerified.data.results.map((r) => r.id)).toEqual([
        candTwoSkills.userId,
        candSenior.userId,
        candUnverified.userId,
      ]);

      // - evidence_count: Senior (2 evidence) == TwoSkills (2 evidence) -> tie breaks on verified_skills_count!
      // Let's add 1 more TS assessment for candSenior so evidence_count = 3 > TwoSkills (2).
      const extraTs2 = await createMcqAssessment({
        title: `Extra TS 2 ${tag}`,
        skillIds: [SKILL_TYPESCRIPT],
      });
      await takeMcqAssessment({
        assessmentId: extraTs2.assessmentId,
        candidateToken: candSenior.token,
        responses: [{ taskId: extraTs2.taskId, optionId: 'opt-a' }],
      });
      for (const ev of store.skillEvidence.values()) {
        if (ev.candidate_id === candSenior.userId && ev.assessment_id === extraTs2.assessmentId) {
          ev.verified_at = '2026-12-09T11:00:00.000Z';
          ev.final_percentage = 78;
        }
      }

      const sortEvidence = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&sort=evidence_count`,
        { token: empPrimary.token },
      );
      expect(sortEvidence.data.results.map((r) => r.id)).toEqual([
        candSenior.userId,
        candTwoSkills.userId,
        candUnverified.userId,
      ]);

      // - recent_verified: Senior (Dec 10) > TwoSkills (Dec 1) > Unverified (none)
      const sortRecent = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&sort=recent_verified`,
        { token: empPrimary.token },
      );
      expect(sortRecent.data.results.map((r) => r.id)).toEqual([
        candSenior.userId,
        candTwoSkills.userId,
        candUnverified.userId,
      ]);

      // - experience: Unverified (12) > Senior (10) > TwoSkills (3), plus null experience sorts last
      const candNullExp = await registerUser('CANDIDATE', `s_c4_${tag}@skilltojob.test`, tag, 'NullExp');
      const sortExperience = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&sort=experience`,
        { token: empPrimary.token },
      );
      expect(sortExperience.data.results.map((r) => r.id)).toEqual([
        candUnverified.userId,
        candSenior.userId,
        candTwoSkills.userId,
        candNullExp.userId,
      ]);

      // - best_score: TwoSkills (100) > Senior (80) > Unverified (null)
      const sortBestScore = await api<CandidateSearchResponse>(
        `/api/v1/employer/candidates/?q=${tag}&sort=best_score`,
        { token: empPrimary.token },
      );
      expect(sortBestScore.data.results[0].id).toBe(candTwoSkills.userId);
      expect(sortBestScore.data.results[1].id).toBe(candSenior.userId);

      // Internal sort fields must never leak at the top level of API candidate results
      for (const item of sortBestScore.data.results) {
        expect('best_verified_percentage' in item).toBe(false);
        expect('latest_verified_at' in item).toBe(false);
      }

      // Invalid verified_only and sort -> 400
      const badVerifiedOnly = await api<{ verified_only?: string[] }>(
        '/api/v1/employer/candidates/?verified_only=maybe',
        { token: empPrimary.token },
      );
      expect(badVerifiedOnly.status).toBe(400);
      expect(badVerifiedOnly.data.verified_only).toBeDefined();

      const badSort = await api<{ sort?: string[] }>(
        '/api/v1/employer/candidates/?sort=salary_desc',
        { token: empPrimary.token },
      );
      expect(badSort.status).toBe(400);
      expect(badSort.data.sort).toBeDefined();

      // 3. Passport is_shortlisted flag: false initially -> true after shortlist -> isolated from other employer and ADMIN
      const passBefore = await api<EmployerPassportResponse>(
        `/api/v1/employer/candidates/${candTwoSkills.userId}/passport/`,
        { token: empPrimary.token },
      );
      expect(passBefore.status).toBe(200);
      expect(passBefore.data.is_shortlisted).toBe(false);

      const addRes = await api(`/api/v1/employer/shortlist/${candTwoSkills.userId}/`, {
        method: 'POST',
        token: empPrimary.token,
      });
      expect(addRes.status).toBe(201);

      const passAfter = await api<EmployerPassportResponse>(
        `/api/v1/employer/candidates/${candTwoSkills.userId}/passport/`,
        { token: empPrimary.token },
      );
      expect(passAfter.status).toBe(200);
      expect(passAfter.data.is_shortlisted).toBe(true);

      const passOtherEmployer = await api<EmployerPassportResponse>(
        `/api/v1/employer/candidates/${candTwoSkills.userId}/passport/`,
        { token: empOther.token },
      );
      expect(passOtherEmployer.status).toBe(200);
      expect(passOtherEmployer.data.is_shortlisted).toBe(false);

      const passAdmin = await api<EmployerPassportResponse>(
        `/api/v1/employer/candidates/${candTwoSkills.userId}/passport/`,
        { token: adminToken },
      );
      expect(passAdmin.status).toBe(200);
      expect(passAdmin.data.is_shortlisted).toBe(false);

      const delRes = await api(`/api/v1/employer/shortlist/${candTwoSkills.userId}/`, {
        method: 'DELETE',
        token: empPrimary.token,
      });
      expect(delRes.status).toBe(204);

      const passRemoved = await api<EmployerPassportResponse>(
        `/api/v1/employer/candidates/${candTwoSkills.userId}/passport/`,
        { token: empPrimary.token },
      );
      expect(passRemoved.status).toBe(200);
      expect(passRemoved.data.is_shortlisted).toBe(false);
    });
  });
});
