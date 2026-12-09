import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store, type UserRecord } from '../store.ts';

interface AuthTokens {
  access: string;
  refresh: string;
}

interface AuthPayload {
  user: {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    role: 'CANDIDATE' | 'EMPLOYER' | 'ADMIN';
    is_active: boolean;
    date_joined: string;
  };
  tokens: AuthTokens;
}

interface AdminOverviewResponse {
  generated_at: string;
  users: {
    total: number;
    active: number;
    inactive: number;
    by_role: Record<'CANDIDATE' | 'EMPLOYER' | 'ADMIN', { total: number; active: number; inactive: number }>;
    candidates_with_verified_skills: number;
    profile_visibility: Record<'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE', number>;
  };
  assessments: {
    total: number;
    by_status: Record<'DRAFT' | 'PUBLISHED' | 'ARCHIVED', number>;
    by_difficulty: Record<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT', number>;
    canonical_skills_count: number;
    total_tasks_count: number;
    total_attempts: number;
    attempts_by_status: Record<'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED', number>;
  };
  submissions: {
    total: number;
    pending_evaluation: number;
    pending_manual_tasks: number;
    auto_graded: number;
    evaluated: number;
    finalized_passed: number;
    finalized_failed: number;
    pass_rate_percentage: number | null;
    verified_evidence_count: number;
  };
  recent_activity: Array<{
    id: string;
    type: 'USER_REGISTERED' | 'ASSESSMENT_PUBLISHED' | 'SUBMISSION_RECEIVED' | 'EVALUATION_COMPLETED';
    timestamp: string;
    title: string;
    description: string;
    target_path: string | null;
  }>;
}

interface AdminUserSummary {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: 'CANDIDATE' | 'EMPLOYER' | 'ADMIN';
  is_active: boolean;
  date_joined: string;
  updated_at: string;
}

interface AdminUserDetail extends AdminUserSummary {
  activity_summary: {
    candidate_summary: {
      profile_id: string | null;
      headline: string;
      visibility: string | null;
      availability_status: string | null;
      verified_skills_count: number;
      self_reported_skills_count: number;
      attempts_count: number;
      submissions_count: number;
    } | null;
    employer_summary: {
      shortlist_count: number;
    } | null;
    admin_summary: {
      assessments_created_count: number;
      evaluations_completed_count: number;
    } | null;
  };
}

interface AdminUserListResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: {
    total: number;
    active: number;
    inactive: number;
  };
  results: AdminUserSummary[];
}

function snapshotStore() {
  return {
    users: new Map(store.users),
    profiles: new Map(store.profiles),
    educations: new Map(store.educations),
    experiences: new Map(store.experiences),
    skills: new Map(store.skills),
    candidateSkills: new Map(store.candidateSkills),
    certifications: new Map(store.certifications),
    assessments: new Map(store.assessments),
    tasks: new Map(store.tasks),
    criteria: new Map(store.criteria),
    attempts: new Map(store.attempts),
    attemptResponses: new Map(store.attemptResponses),
    submissions: new Map(store.submissions),
    evaluations: new Map(store.evaluations),
    skillEvidence: new Map(store.skillEvidence),
    shortlists: new Map(store.shortlists),
    revokedTokenJtis: new Map(store.revokedTokenJtis),
    tokenFamilies: new Map(store.tokenFamilies),
  };
}

function restoreStore(snap: ReturnType<typeof snapshotStore>) {
  store.users.clear();
  snap.users.forEach((v, k) => store.users.set(k, v));
  store.profiles.clear();
  snap.profiles.forEach((v, k) => store.profiles.set(k, v));
  store.educations.clear();
  snap.educations.forEach((v, k) => store.educations.set(k, v));
  store.experiences.clear();
  snap.experiences.forEach((v, k) => store.experiences.set(k, v));
  store.skills.clear();
  snap.skills.forEach((v, k) => store.skills.set(k, v));
  store.candidateSkills.clear();
  snap.candidateSkills.forEach((v, k) => store.candidateSkills.set(k, v));
  store.certifications.clear();
  snap.certifications.forEach((v, k) => store.certifications.set(k, v));
  store.assessments.clear();
  snap.assessments.forEach((v, k) => store.assessments.set(k, v));
  store.tasks.clear();
  snap.tasks.forEach((v, k) => store.tasks.set(k, v));
  store.criteria.clear();
  snap.criteria.forEach((v, k) => store.criteria.set(k, v));
  store.attempts.clear();
  snap.attempts.forEach((v, k) => store.attempts.set(k, v));
  store.attemptResponses.clear();
  snap.attemptResponses.forEach((v, k) => store.attemptResponses.set(k, v));
  store.submissions.clear();
  snap.submissions.forEach((v, k) => store.submissions.set(k, v));
  store.evaluations.clear();
  snap.evaluations.forEach((v, k) => store.evaluations.set(k, v));
  store.skillEvidence.clear();
  snap.skillEvidence.forEach((v, k) => store.skillEvidence.set(k, v));
  store.shortlists.clear();
  snap.shortlists.forEach((v, k) => store.shortlists.set(k, v));
  store.revokedTokenJtis.clear();
  snap.revokedTokenJtis.forEach((v, k) => store.revokedTokenJtis.set(k, v));
  store.tokenFamilies.clear();
  snap.tokenFamilies.forEach((v, k) => store.tokenFamilies.set(k, v));
}

function clearStoreAll() {
  store.users.clear();
  store.profiles.clear();
  store.educations.clear();
  store.experiences.clear();
  store.skills.clear();
  store.candidateSkills.clear();
  store.certifications.clear();
  store.assessments.clear();
  store.tasks.clear();
  store.criteria.clear();
  store.attempts.clear();
  store.attemptResponses.clear();
  store.submissions.clear();
  store.evaluations.clear();
  store.skillEvidence.clear();
  store.shortlists.clear();
  store.revokedTokenJtis.clear();
  store.tokenFamilies.clear();
}

describe('Phase 4.6.3.2 — Admin Overview, User Governance & Token Security', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let candidateToken = '';
  let employerToken = '';

  const SEEDED_ADMIN_ID = '22222222-2222-4222-8222-222222222203';
  const SEEDED_CANDIDATE_ID = '22222222-2222-4222-8222-222222222201';
  const SEEDED_EMPLOYER_ID = '22222222-2222-4222-8222-222222222202';
  const SEEDED_SKILL_TS = '11111111-1111-4111-8111-111111111101';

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

  async function login(email: string, password = 'Password123!'): Promise<AuthPayload> {
    const res = await api<AuthPayload>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    expect(res.status).toBe(200);
    return res.data;
  }

  async function registerUser(
    email: string,
    firstName: string,
    lastName: string,
    role: 'CANDIDATE' | 'EMPLOYER',
  ): Promise<AuthPayload> {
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
    return res.data;
  }

  function createDirectAdmin(email: string, firstName: string, lastName: string): UserRecord {
    const ts = new Date().toISOString();
    const admin: UserRecord = {
      id: randomUUID(),
      email,
      passwordHash: bcrypt.hashSync('Password123!', 10),
      first_name: firstName,
      last_name: lastName,
      role: 'ADMIN',
      is_active: true,
      token_version: 0,
      date_joined: ts,
      updated_at: ts,
    };
    store.users.set(admin.id, admin);
    return admin;
  }

  beforeAll(async () => {
    const app = createApiApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    adminToken = (await login('admin@skilltojob.dev')).tokens.access;
    candidateToken = (await login('candidate@skilltojob.dev')).tokens.access;
    employerToken = (await login('employer@skilltojob.dev')).tokens.access;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('enforces 401/403/200 authorization across all admin overview and user endpoints', async () => {
    const endpoints = [
      { path: '/api/v1/admin/overview/', method: 'GET' },
      { path: '/api/v1/admin/users/', method: 'GET' },
      { path: `/api/v1/admin/users/${SEEDED_CANDIDATE_ID}/`, method: 'GET' },
      {
        path: `/api/v1/admin/users/${SEEDED_CANDIDATE_ID}/`,
        method: 'PATCH',
        body: JSON.stringify({ is_active: true }),
      },
    ];

    for (const ep of endpoints) {
      expect((await api(ep.path, { method: ep.method, body: ep.body })).status).toBe(401);
      expect(
        (await api(ep.path, { method: ep.method, body: ep.body, token: candidateToken })).status,
      ).toBe(403);
      expect(
        (await api(ep.path, { method: ep.method, body: ep.body, token: employerToken })).status,
      ).toBe(403);
      expect(
        (await api(ep.path, { method: ep.method, body: ep.body, token: adminToken })).status,
      ).toBe(200);
    }
  });

  it('computes accurate overview metrics, null pass rate with no finalized submissions, and empty-store behavior', async () => {
    const snap = snapshotStore();
    try {
      clearStoreAll();

      // Empty store with a single active admin to authorize request
      const soloAdmin = createDirectAdmin('solo@skilltojob.dev', 'Solo', 'Admin');
      const soloTokens = await login('solo@skilltojob.dev');

      const emptyRes = await api<AdminOverviewResponse>('/api/v1/admin/overview/', {
        token: soloTokens.tokens.access,
      });
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.data.users.total).toBe(1);
      expect(emptyRes.data.users.by_role.CANDIDATE.total).toBe(0);
      expect(emptyRes.data.users.by_role.EMPLOYER.total).toBe(0);
      expect(emptyRes.data.users.by_role.ADMIN.total).toBe(1);
      expect(emptyRes.data.assessments.total).toBe(0);
      expect(emptyRes.data.submissions.total).toBe(0);
      expect(emptyRes.data.submissions.pass_rate_percentage).toBeNull();
      expect(emptyRes.data.recent_activity).toHaveLength(1);
      expect(emptyRes.data.recent_activity[0].type).toBe('USER_REGISTERED');

      // Completely empty store check via direct call after removing admin? No, keep empty submissions/assessments check:
      store.users.delete(soloAdmin.id);
      // Re-create clean users/assessments/submissions scenario
      clearStoreAll();
      const admin = createDirectAdmin('overview-admin@skilltojob.dev', 'Ada', 'Admin');
      admin.date_joined = '2026-12-01T10:00:00.000Z';
      const adminLogin = await login('overview-admin@skilltojob.dev');
      const tok = adminLogin.tokens.access;

      // Register 2 candidates and 1 employer
      const c1 = await registerUser('c1@example.com', 'Alice', 'One', 'CANDIDATE');
      const c2 = await registerUser('c2@example.com', 'Bob', 'Two', 'CANDIDATE');
      await registerUser('e1@example.com', 'Eva', 'Employer', 'EMPLOYER');

      // Set distinct joined dates & profile visibilities
      store.users.get(c1.user.id)!.date_joined = '2026-12-02T10:00:00.000Z';
      store.users.get(c2.user.id)!.date_joined = '2026-12-03T10:00:00.000Z';
      for (const p of store.profiles.values()) {
        if (p.userId === c2.user.id) p.visibility = 'PRIVATE';
      }

      // Create canonical skill + 2 assessments (1 pending manual, 1 auto-graded)
      const skillRes = await api<{ id: string }>('/api/v1/admin/skills/', {
        method: 'POST',
        token: tok,
        body: JSON.stringify({ name: 'Go', category: 'Backend' }),
      });
      expect(skillRes.status).toBe(201);

      const manualAssess = await api<{ id: string }>('/api/v1/admin/assessments/', {
        method: 'POST',
        token: tok,
        body: JSON.stringify({
          title: 'Manual Review Check',
          description: 'Has practical task',
          difficulty: 'ADVANCED',
          max_attempts: 1,
          passing_score: 70,
          skill_ids: [skillRes.data.id],
        }),
      });
      const manualTask = await api<{ id: string }>(
        `/api/v1/admin/assessments/${manualAssess.data.id}/tasks/`,
        {
          method: 'POST',
          token: tok,
          body: JSON.stringify({
            title: 'Architecture Essay',
            prompt: 'Explain idempotency.',
            task_type: 'PRACTICAL_TEXT',
            order: 1,
            points: 50,
          }),
        },
      );
      expect(manualTask.status).toBe(201);
      await api(`/api/v1/admin/assessments/${manualAssess.data.id}/publish/`, {
        method: 'POST',
        token: tok,
      });

      // Candidate 1 starts & submits manual assessment -> PENDING_EVALUATION
      const att1 = await api<{ id: string }>(
        `/api/v1/assessments/${manualAssess.data.id}/start/`,
        { method: 'POST', token: c1.tokens.access },
      );
      await api(`/api/v1/attempts/${att1.data.id}/responses/`, {
        method: 'PUT',
        token: c1.tokens.access,
        body: JSON.stringify({ task_id: manualTask.data.id, response_text: 'Use unique keys.' }),
      });
      const sub1 = await api<{ id: string }>(`/api/v1/attempts/${att1.data.id}/submit/`, {
        method: 'POST',
        token: c1.tokens.access,
      });
      expect(sub1.status).toBe(201);

      // While only PENDING_EVALUATION exists, pass_rate_percentage MUST be null
      const pendingOverview = await api<AdminOverviewResponse>('/api/v1/admin/overview/', {
        token: tok,
      });
      expect(pendingOverview.status).toBe(200);
      expect(pendingOverview.data.submissions.total).toBe(1);
      expect(pendingOverview.data.submissions.pending_evaluation).toBe(1);
      expect(pendingOverview.data.submissions.pending_manual_tasks).toBe(1);
      expect(pendingOverview.data.submissions.finalized_passed).toBe(0);
      expect(pendingOverview.data.submissions.finalized_failed).toBe(0);
      expect(pendingOverview.data.submissions.pass_rate_percentage).toBeNull();

      // Create MCQ-only assessment and submit 1 pass + 1 fail
      const mcqAssess = await api<{ id: string }>('/api/v1/admin/assessments/', {
        method: 'POST',
        token: tok,
        body: JSON.stringify({
          title: 'Auto Graded Check',
          description: 'MCQ only',
          difficulty: 'BEGINNER',
          max_attempts: 1,
          passing_score: 70,
          skill_ids: [skillRes.data.id],
        }),
      });
      const mcqTask = await api<{ id: string }>(
        `/api/v1/admin/assessments/${mcqAssess.data.id}/tasks/`,
        {
          method: 'POST',
          token: tok,
          body: JSON.stringify({
            title: 'Select 200',
            prompt: 'Which code is OK?',
            task_type: 'MULTIPLE_CHOICE',
            order: 1,
            points: 20,
            config: {
              options: [
                { id: 'a', text: '200' },
                { id: 'b', text: '500' },
              ],
              correct_option_id: 'a',
            },
          }),
        },
      );
      expect(mcqTask.status).toBe(201);
      await api(`/api/v1/admin/assessments/${mcqAssess.data.id}/publish/`, {
        method: 'POST',
        token: tok,
      });

      // Draft assessment to verify status breakdown
      await api('/api/v1/admin/assessments/', {
        method: 'POST',
        token: tok,
        body: JSON.stringify({
          title: 'Unpublished Draft',
          description: 'Draft only',
          difficulty: 'EXPERT',
        }),
      });

      // Candidate 1 passes MCQ
      const attPass = await api<{ id: string }>(
        `/api/v1/assessments/${mcqAssess.data.id}/start/`,
        { method: 'POST', token: c1.tokens.access },
      );
      await api(`/api/v1/attempts/${attPass.data.id}/responses/`, {
        method: 'PUT',
        token: c1.tokens.access,
        body: JSON.stringify({ task_id: mcqTask.data.id, selected_option_id: 'a' }),
      });
      await api(`/api/v1/attempts/${attPass.data.id}/submit/`, {
        method: 'POST',
        token: c1.tokens.access,
      });

      // Candidate 2 fails MCQ
      const attFail = await api<{ id: string }>(
        `/api/v1/assessments/${mcqAssess.data.id}/start/`,
        { method: 'POST', token: c2.tokens.access },
      );
      await api(`/api/v1/attempts/${attFail.data.id}/responses/`, {
        method: 'PUT',
        token: c2.tokens.access,
        body: JSON.stringify({ task_id: mcqTask.data.id, selected_option_id: 'b' }),
      });
      await api(`/api/v1/attempts/${attFail.data.id}/submit/`, {
        method: 'POST',
        token: c2.tokens.access,
      });

      // Evaluate manual submission as passing
      const evalRes = await api(`/api/v1/admin/submissions/${sub1.data.id}/evaluate/`, {
        method: 'POST',
        token: tok,
        body: JSON.stringify({
          overall_feedback: 'Solid explanation.',
          direct_task_scores: [{ task_id: manualTask.data.id, score: 45 }],
        }),
      });
      expect(evalRes.status).toBe(200);

      // Update a user's profile name — must NOT fabricate an activity event
      await api('/api/v1/auth/me/', {
        method: 'PATCH',
        token: c1.tokens.access,
        body: JSON.stringify({ first_name: 'Alicia' }),
      });

      const fullRes = await api<AdminOverviewResponse>('/api/v1/admin/overview/', {
        token: tok,
      });
      expect(fullRes.status).toBe(200);
      expect(fullRes.data.users.total).toBe(4);
      expect(fullRes.data.users.by_role.CANDIDATE.total).toBe(2);
      expect(fullRes.data.users.by_role.EMPLOYER.total).toBe(1);
      expect(fullRes.data.users.by_role.ADMIN.total).toBe(1);
      expect(fullRes.data.users.candidates_with_verified_skills).toBe(1);
      expect(fullRes.data.users.profile_visibility.PUBLIC).toBe(1);
      expect(fullRes.data.users.profile_visibility.PRIVATE).toBe(1);

      expect(fullRes.data.assessments.total).toBe(3);
      expect(fullRes.data.assessments.by_status.PUBLISHED).toBe(2);
      expect(fullRes.data.assessments.by_status.DRAFT).toBe(1);
      expect(fullRes.data.assessments.by_difficulty.BEGINNER).toBe(1);
      expect(fullRes.data.assessments.by_difficulty.ADVANCED).toBe(1);
      expect(fullRes.data.assessments.by_difficulty.EXPERT).toBe(1);
      expect(fullRes.data.assessments.canonical_skills_count).toBe(1);
      expect(fullRes.data.assessments.total_tasks_count).toBe(2);
      expect(fullRes.data.assessments.total_attempts).toBe(3);
      expect(fullRes.data.assessments.attempts_by_status.SUBMITTED).toBe(3);

      expect(fullRes.data.submissions.total).toBe(3);
      expect(fullRes.data.submissions.pending_evaluation).toBe(0);
      expect(fullRes.data.submissions.pending_manual_tasks).toBe(0);
      expect(fullRes.data.submissions.auto_graded).toBe(2);
      expect(fullRes.data.submissions.evaluated).toBe(1);
      expect(fullRes.data.submissions.finalized_passed).toBe(2);
      expect(fullRes.data.submissions.finalized_failed).toBe(1);
      expect(fullRes.data.submissions.pass_rate_percentage).toBe(66.7);
      expect(fullRes.data.submissions.verified_evidence_count).toBe(2);

      // Recent activity: capped at 10, descending order, no passwordHash
      expect(fullRes.data.recent_activity.length).toBeGreaterThan(0);
      expect(fullRes.data.recent_activity.length).toBeLessThanOrEqual(10);
      for (let i = 1; i < fullRes.data.recent_activity.length; i += 1) {
        const prevTs = Date.parse(fullRes.data.recent_activity[i - 1].timestamp);
        const currTs = Date.parse(fullRes.data.recent_activity[i].timestamp);
        expect(prevTs).toBeGreaterThanOrEqual(currTs);
      }
      expect(fullRes.rawText).not.toContain('passwordHash');
    } finally {
      restoreStore(snap);
    }
  });

  it('lists, searches, filters, and paginates users with strict validation and no credential leaks', async () => {
    const snap = snapshotStore();
    try {
      const cA = await registerUser('zoe.alpha@example.com', 'Zoe', 'Alpha', 'CANDIDATE');
      const cB = await registerUser('liam.beta@example.com', 'Liam', 'Beta', 'CANDIDATE');
      const eA = await registerUser('maya.gamma@example.com', 'Maya', 'Gamma', 'EMPLOYER');

      store.users.get(cA.user.id)!.date_joined = '2026-12-08T12:00:00.000Z';
      store.users.get(cB.user.id)!.date_joined = '2026-12-08T11:00:00.000Z';
      store.users.get(eA.user.id)!.date_joined = '2026-12-08T10:00:00.000Z';
      store.users.get(cB.user.id)!.is_active = false;

      // Search by first name, full name, and email
      const byFirst = await api<AdminUserListResponse>('/api/v1/admin/users/?search=zoe', {
        token: adminToken,
      });
      expect(byFirst.status).toBe(200);
      expect(byFirst.data.results.map((u) => u.email)).toEqual(['zoe.alpha@example.com']);
      expect(byFirst.rawText).not.toContain('passwordHash');
      expect(byFirst.rawText).not.toContain('token_version');

      const byFull = await api<AdminUserListResponse>(
        '/api/v1/admin/users/?search=Maya%20Gamma',
        { token: adminToken },
      );
      expect(byFull.status).toBe(200);
      expect(byFull.data.results.map((u) => u.id)).toEqual([eA.user.id]);

      const byEmail = await api<AdminUserListResponse>(
        '/api/v1/admin/users/?search=liam.beta@EXAMPLE.com',
        { token: adminToken },
      );
      expect(byEmail.status).toBe(200);
      expect(byEmail.data.results.map((u) => u.id)).toEqual([cB.user.id]);

      // Role & is_active filtering + summary counts
      const inactiveCandidates = await api<AdminUserListResponse>(
        '/api/v1/admin/users/?role=CANDIDATE&is_active=false',
        { token: adminToken },
      );
      expect(inactiveCandidates.status).toBe(200);
      expect(inactiveCandidates.data.count).toBe(1);
      expect(inactiveCandidates.data.results[0].id).toBe(cB.user.id);
      expect(inactiveCandidates.data.summary.total).toBe(store.users.size);
      expect(inactiveCandidates.data.summary.inactive).toBe(1);

      // Pagination & boundaries
      const page1 = await api<AdminUserListResponse>('/api/v1/admin/users/?page=1&page_size=2', {
        token: adminToken,
      });
      expect(page1.status).toBe(200);
      expect(page1.data.results).toHaveLength(2);
      expect(page1.data.total_pages).toBe(Math.ceil(store.users.size / 2));
      expect(page1.data.next).toContain('page=2');
      expect(page1.data.previous).toBeNull();

      const page2 = await api<AdminUserListResponse>('/api/v1/admin/users/?page=2&page_size=2', {
        token: adminToken,
      });
      expect(page2.status).toBe(200);
      expect(page2.data.previous).toContain('page=1');

      const outOfRange = await api<AdminUserListResponse>(
        '/api/v1/admin/users/?page=99&page_size=2',
        { token: adminToken },
      );
      expect(outOfRange.status).toBe(200);
      expect(outOfRange.data.results).toEqual([]);

      // Invalid query params return 400
      expect((await api('/api/v1/admin/users/?role=OWNER', { token: adminToken })).status).toBe(400);
      expect(
        (await api('/api/v1/admin/users/?is_active=yes', { token: adminToken })).status,
      ).toBe(400);
      expect((await api('/api/v1/admin/users/?page=0', { token: adminToken })).status).toBe(400);
      expect((await api('/api/v1/admin/users/?page=abc', { token: adminToken })).status).toBe(400);
      expect((await api('/api/v1/admin/users/?page_size=0', { token: adminToken })).status).toBe(
        400,
      );
      expect((await api('/api/v1/admin/users/?page_size=500', { token: adminToken })).status).toBe(
        400,
      );
    } finally {
      restoreStore(snap);
    }
  });

  it('returns role-appropriate user details and 404 for unknown IDs without sensitive fields', async () => {
    const unknownRes = await api('/api/v1/admin/users/nonexistent-user-id/', {
      token: adminToken,
    });
    expect(unknownRes.status).toBe(404);

    const candDetail = await api<AdminUserDetail>(`/api/v1/admin/users/${SEEDED_CANDIDATE_ID}/`, {
      token: adminToken,
    });
    expect(candDetail.status).toBe(200);
    expect(candDetail.data.role).toBe('CANDIDATE');
    expect(candDetail.data.activity_summary.candidate_summary).not.toBeNull();
    expect(candDetail.data.activity_summary.candidate_summary?.self_reported_skills_count).toBe(1);
    expect(candDetail.data.activity_summary.employer_summary).toBeNull();
    expect(candDetail.data.activity_summary.admin_summary).toBeNull();
    expect(candDetail.rawText).not.toContain('passwordHash');
    expect(candDetail.rawText).not.toContain('token_version');

    const empDetail = await api<AdminUserDetail>(`/api/v1/admin/users/${SEEDED_EMPLOYER_ID}/`, {
      token: adminToken,
    });
    expect(empDetail.status).toBe(200);
    expect(empDetail.data.activity_summary.employer_summary).toEqual({ shortlist_count: 0 });
    expect(empDetail.data.activity_summary.candidate_summary).toBeNull();

    const adminDetail = await api<AdminUserDetail>(`/api/v1/admin/users/${SEEDED_ADMIN_ID}/`, {
      token: adminToken,
    });
    expect(adminDetail.status).toBe(200);
    expect(
      adminDetail.data.activity_summary.admin_summary?.assessments_created_count,
    ).toBeGreaterThanOrEqual(3);
  });

  it('enforces account governance safeguards, preserves related records, and invalidates tokens across deactivation/reactivation', async () => {
    const snap = snapshotStore();
    try {
      const freshCand = await registerUser(
        'gov-cand@example.com',
        'Gov',
        'Candidate',
        'CANDIDATE',
      );
      const freshEmp = await registerUser(
        'gov-emp@example.com',
        'Gov',
        'Employer',
        'EMPLOYER',
      );

      // Attach a self-reported skill and shortlist entry to verify related records persist
      const candSkill = await api<{ id: string }>('/api/v1/candidate/skills/', {
        method: 'POST',
        token: freshCand.tokens.access,
        body: JSON.stringify({ skill_id: SEEDED_SKILL_TS, proficiency_level: 'ADVANCED' }),
      });
      expect(candSkill.status).toBe(201);

      const shortlistRes = await api(`/api/v1/employer/shortlist/${freshCand.user.id}/`, {
        method: 'POST',
        token: freshEmp.tokens.access,
      });
      expect(shortlistRes.status).toBe(201);

      // Normal profile update must NOT invalidate existing tokens
      const profileUpdate = await api('/api/v1/auth/me/', {
        method: 'PATCH',
        token: freshCand.tokens.access,
        body: JSON.stringify({ first_name: 'Governess' }),
      });
      expect(profileUpdate.status).toBe(200);
      expect(
        (await api('/api/v1/auth/me/', { token: freshCand.tokens.access })).status,
      ).toBe(200);

      // Reject unsupported PATCH fields and invalid is_active types
      expect(
        (
          await api(`/api/v1/admin/users/${freshCand.user.id}/`, {
            method: 'PATCH',
            token: adminToken,
            body: JSON.stringify({ is_active: 'false' }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await api(`/api/v1/admin/users/${freshCand.user.id}/`, {
            method: 'PATCH',
            token: adminToken,
            body: JSON.stringify({ is_active: false, role: 'ADMIN' }),
          })
        ).status,
      ).toBe(400);
      expect(store.users.get(freshCand.user.id)?.role).toBe('CANDIDATE');
      expect(store.users.get(freshCand.user.id)?.is_active).toBe(true);

      // Self-deactivation blocked
      const selfDeactivate = await api<{ detail: string }>(
        `/api/v1/admin/users/${SEEDED_ADMIN_ID}/`,
        {
          method: 'PATCH',
          token: adminToken,
          body: JSON.stringify({ is_active: false }),
        },
      );
      expect(selfDeactivate.status).toBe(400);
      expect(store.users.get(SEEDED_ADMIN_ID)?.is_active).toBe(true);

      // Second admin can be deactivated when seeded admin remains active,
      // while self-deactivation remains blocked even with multiple active admins
      const secondAdmin = createDirectAdmin('admin2@skilltojob.dev', 'Second', 'Admin');
      const selfWhileTwoAdmins = await api<{ detail: string }>(
        `/api/v1/admin/users/${SEEDED_ADMIN_ID}/`,
        {
          method: 'PATCH',
          token: adminToken,
          body: JSON.stringify({ is_active: false }),
        },
      );
      expect(selfWhileTwoAdmins.status).toBe(400);
      expect(store.users.get(SEEDED_ADMIN_ID)?.is_active).toBe(true);

      const deactivateSecondAdmin = await api<AdminUserDetail>(
        `/api/v1/admin/users/${secondAdmin.id}/`,
        {
          method: 'PATCH',
          token: adminToken,
          body: JSON.stringify({ is_active: false }),
        },
      );
      expect(deactivateSecondAdmin.status).toBe(200);
      expect(deactivateSecondAdmin.data.is_active).toBe(false);
      expect(secondAdmin.token_version).toBe(1);

      // Deactivating an already-inactive user must NOT increment token_version repeatedly
      const repeatDeactivate = await api<AdminUserDetail>(
        `/api/v1/admin/users/${secondAdmin.id}/`,
        {
          method: 'PATCH',
          token: adminToken,
          body: JSON.stringify({ is_active: false }),
        },
      );
      expect(repeatDeactivate.status).toBe(200);
      expect(secondAdmin.token_version).toBe(1);

      // Save candidate's pre-deactivation tokens before deactivation
      const preDeactivationAccess = freshCand.tokens.access;
      const preDeactivationRefresh = freshCand.tokens.refresh;

      // Deactivate candidate
      const deactivateCand = await api<AdminUserDetail>(
        `/api/v1/admin/users/${freshCand.user.id}/`,
        {
          method: 'PATCH',
          token: adminToken,
          body: JSON.stringify({ is_active: false }),
        },
      );
      expect(deactivateCand.status).toBe(200);
      expect(deactivateCand.data.is_active).toBe(false);
      expect(store.users.get(freshCand.user.id)?.token_version).toBe(1);

      // Related records remain intact
      expect(store.candidateSkills.has(candSkill.data.id)).toBe(true);
      expect(
        Array.from(store.shortlists.values()).some((s) => s.candidate_id === freshCand.user.id),
      ).toBe(true);

      // Inactive user cannot log in, use existing access token, or refresh
      const inactiveLogin = await api<{ detail: string }>('/api/v1/auth/login/', {
        method: 'POST',
        body: JSON.stringify({ email: 'gov-cand@example.com', password: 'StrongPassword99!' }),
      });
      expect(inactiveLogin.status).toBe(401);
      expect(inactiveLogin.data.detail).toBe('This account is inactive.');

      expect((await api('/api/v1/auth/me/', { token: preDeactivationAccess })).status).toBe(401);
      expect(
        (
          await api('/api/v1/auth/refresh/', {
            method: 'POST',
            body: JSON.stringify({ refresh: preDeactivationRefresh }),
          })
        ).status,
      ).toBe(401);

      // Reactivate candidate
      const reactivateCand = await api<AdminUserDetail>(
        `/api/v1/admin/users/${freshCand.user.id}/`,
        {
          method: 'PATCH',
          token: adminToken,
          body: JSON.stringify({ is_active: true }),
        },
      );
      expect(reactivateCand.status).toBe(200);
      expect(reactivateCand.data.is_active).toBe(true);

      // CRITICAL: pre-deactivation access AND refresh tokens MUST remain invalid after reactivation
      expect((await api('/api/v1/auth/me/', { token: preDeactivationAccess })).status).toBe(401);
      expect(
        (
          await api('/api/v1/auth/refresh/', {
            method: 'POST',
            body: JSON.stringify({ refresh: preDeactivationRefresh }),
          })
        ).status,
      ).toBe(401);

      // Newly issued tokens after reactivation work normally
      const reactivatedLogin = await login('gov-cand@example.com', 'StrongPassword99!');
      expect(
        (await api('/api/v1/auth/me/', { token: reactivatedLogin.tokens.access })).status,
      ).toBe(200);
      const refreshNew = await api<AuthTokens>('/api/v1/auth/refresh/', {
        method: 'POST',
        body: JSON.stringify({ refresh: reactivatedLogin.tokens.refresh }),
      });
      expect(refreshNew.status).toBe(200);
      expect((await api('/api/v1/auth/me/', { token: refreshNew.data.access })).status).toBe(200);

      // Missing token_version claim is safely rejected
      const legacyToken = jwt.sign(
        { user_id: freshCand.user.id, token_type: 'access', jti: randomUUID() },
        'wrong-or-any-secret',
      );
      expect((await api('/api/v1/auth/me/', { token: legacyToken })).status).toBe(401);

      // Employer deactivation/reactivation works too
      const deactEmp = await api<AdminUserDetail>(`/api/v1/admin/users/${freshEmp.user.id}/`, {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ is_active: false }),
      });
      expect(deactEmp.status).toBe(200);
      expect((await api('/api/v1/auth/me/', { token: freshEmp.tokens.access })).status).toBe(401);
    } finally {
      restoreStore(snap);
    }
  });
});
