import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  nowIso,
  store,
  type AssessmentAttemptRecord,
  type AssessmentRecord,
  type AssessmentTaskRecord,
  type CandidateProfileRecord,
  type EmployerShortlistRecord,
  type SkillEvidenceRecord,
  type SubmissionRecord,
} from '../store.ts';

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

interface EmployerShortlistResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  employer: {
    id: string;
    full_name: string;
    email: string;
    is_active: boolean;
    date_joined: string;
  };
  results: Array<{
    candidate_id: string;
    profile_id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    headline: string;
    location: string;
    availability_status: string;
    years_of_experience: number | null;
    verified_skills_count: number;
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
    shortlisted_at: string;
    [key: string]: unknown;
  }>;
}

interface AttemptSummaryItem {
  id: string;
  attempt_number: number;
  max_attempts: number;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
  started_at: string;
  expires_at: string;
  duration_minutes: number;
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
  };
  submission: {
    id: string;
    status: string;
    submitted_at: string;
    passed: boolean | null;
    final_score: number | null;
    final_percentage: number | null;
  } | null;
}

interface AttemptsListResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: {
    total: number;
    in_progress: number;
    submitted: number;
    expired: number;
  };
  results: AttemptSummaryItem[];
}

interface AttemptDetailResponse {
  id: string;
  attempt_number: number;
  max_attempts: number;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
  started_at: string;
  expires_at: string;
  duration_minutes: number;
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
    passing_score: number;
    duration_minutes: number;
    max_attempts: number;
    total_tasks: number;
  };
  progress_summary: {
    answered_tasks_count: number;
    total_tasks_count: number;
  };
  submission: {
    id: string;
    status: string;
    submitted_at: string;
    passed: boolean | null;
    objective_score: number;
    objective_max_points: number;
    objective_percentage: number | null;
    manual_score: number | null;
    manual_max_points: number;
    final_score: number | null;
    total_max_points: number;
    final_percentage: number | null;
    requires_manual_evaluation: boolean;
    pending_manual_tasks: number;
    reviewed_at: string | null;
    reviewer_id?: never;
    overall_feedback?: never;
  } | null;
  [key: string]: unknown;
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

describe('Phase 4.6.4.2 — Admin Backend APIs: Employer Oversight & Attempt Monitoring', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let candidateToken = '';
  let employerToken = '';
  let initialStoreSnapshot: ReturnType<typeof snapshotStore>;

  const SEEDED_ADMIN_ID = '22222222-2222-4222-8222-222222222203';
  const SEEDED_CANDIDATE_ID = '22222222-2222-4222-8222-222222222201';
  const SEEDED_EMPLOYER_ID = '22222222-2222-4222-8222-222222222202';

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
    return res.data;
  }

  beforeAll(async () => {
    initialStoreSnapshot = snapshotStore();
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;

    const adminAuth = await login('admin@skilltojob.dev');
    adminToken = adminAuth.tokens.access;

    const candAuth = await login('candidate@skilltojob.dev');
    candidateToken = candAuth.tokens.access;

    const empAuth = await login('employer@skilltojob.dev');
    employerToken = empAuth.tokens.access;
  });

  afterAll(async () => {
    restoreStore(initialStoreSnapshot);
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  describe('Group 1: Employer Shortlist Oversight (GET /api/v1/admin/employers/:id/shortlist/)', () => {
    let testEmployerId: string;
    let visibleCandidateId1: string;
    let visibleCandidateId2: string;
    let privateCandidateId: string;
    let inactiveCandidateId: string;

    beforeAll(() => {
      // Create dedicated employer
      testEmployerId = randomUUID();
      store.users.set(testEmployerId, {
        id: testEmployerId,
        email: 'oversight.employer@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Margaret',
        last_name: 'Hamilton',
        role: 'EMPLOYER',
        is_active: true,
        token_version: 0,
        date_joined: '2026-01-10T10:00:00.000Z',
        updated_at: '2026-01-10T10:00:00.000Z',
      });

      // Candidate 1: Public, verified skill, active
      visibleCandidateId1 = randomUUID();
      store.users.set(visibleCandidateId1, {
        id: visibleCandidateId1,
        email: 'visible1@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Katherine',
        last_name: 'Johnson',
        role: 'CANDIDATE',
        is_active: true,
        token_version: 0,
        date_joined: '2026-01-11T10:00:00.000Z',
        updated_at: '2026-01-11T10:00:00.000Z',
      });
      const prof1: CandidateProfileRecord = {
        id: randomUUID(),
        userId: visibleCandidateId1,
        headline: 'Lead Orbital Trajectory Specialist',
        bio: 'Calculated flight trajectories for NASA.',
        location: 'Hampton, VA',
        visibility: 'PUBLIC',
        years_of_experience: 10,
        availability_status: 'OPEN_TO_OPPORTUNITIES',
        github_url: 'https://github.com/kjohnson',
        linkedin_url: 'https://linkedin.com/in/kjohnson',
        portfolio_url: 'https://kjohnson.dev',
        created_at: '2026-01-11T10:00:00.000Z',
        updated_at: '2026-01-11T10:00:00.000Z',
      };
      store.profiles.set(prof1.id, prof1);

      // Add verified skill evidence for candidate 1
      const ev1: SkillEvidenceRecord = {
        id: randomUUID(),
        candidate_id: visibleCandidateId1,
        skill_id: '11111111-1111-4111-8111-111111111101', // TypeScript
        submission_id: randomUUID(),
        assessment_id: randomUUID(),
        assessment_title: 'TypeScript Core Competencies',
        difficulty: 'ADVANCED',
        score: 95,
        max_points: 100,
        final_percentage: 95,
        passed: true,
        reviewer_id: SEEDED_ADMIN_ID,
        reviewer_name: 'Alan Turing',
        submitted_at: '2026-01-12T10:00:00.000Z',
        verified_at: '2026-01-12T12:00:00.000Z',
        created_at: '2026-01-12T12:00:00.000Z',
      };
      store.skillEvidence.set(ev1.id, ev1);

      // Candidate 2: Employers-Only (visible to employers/admin), active
      visibleCandidateId2 = randomUUID();
      store.users.set(visibleCandidateId2, {
        id: visibleCandidateId2,
        email: 'visible2@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Dorothy',
        last_name: 'Vaughan',
        role: 'CANDIDATE',
        is_active: true,
        token_version: 0,
        date_joined: '2026-01-12T10:00:00.000Z',
        updated_at: '2026-01-12T10:00:00.000Z',
      });
      const prof2: CandidateProfileRecord = {
        id: randomUUID(),
        userId: visibleCandidateId2,
        headline: 'FORTRAN Computing Pioneer',
        bio: 'Leading computer programming teams.',
        location: 'Newport News, VA',
        visibility: 'EMPLOYERS_ONLY',
        years_of_experience: 12,
        availability_status: 'NOT_LOOKING',
        github_url: 'https://github.com/dvaughan',
        linkedin_url: '',
        portfolio_url: '',
        created_at: '2026-01-12T10:00:00.000Z',
        updated_at: '2026-01-12T10:00:00.000Z',
      };
      store.profiles.set(prof2.id, prof2);

      // Candidate 3: PRIVATE profile
      privateCandidateId = randomUUID();
      store.users.set(privateCandidateId, {
        id: privateCandidateId,
        email: 'private@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Secret',
        last_name: 'Candidate',
        role: 'CANDIDATE',
        is_active: true,
        token_version: 0,
        date_joined: '2026-01-13T10:00:00.000Z',
        updated_at: '2026-01-13T10:00:00.000Z',
      });
      const prof3: CandidateProfileRecord = {
        id: randomUUID(),
        userId: privateCandidateId,
        headline: 'Private Profile',
        bio: 'Private',
        location: 'Stealth',
        visibility: 'PRIVATE',
        years_of_experience: 2,
        availability_status: 'OPEN_TO_OPPORTUNITIES',
        github_url: '',
        linkedin_url: '',
        portfolio_url: '',
        created_at: '2026-01-13T10:00:00.000Z',
        updated_at: '2026-01-13T10:00:00.000Z',
      };
      store.profiles.set(prof3.id, prof3);

      // Candidate 4: Deactivated account
      inactiveCandidateId = randomUUID();
      store.users.set(inactiveCandidateId, {
        id: inactiveCandidateId,
        email: 'inactive@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Inactive',
        last_name: 'Candidate',
        role: 'CANDIDATE',
        is_active: false,
        token_version: 1,
        date_joined: '2026-01-14T10:00:00.000Z',
        updated_at: '2026-01-14T10:00:00.000Z',
      });
      const prof4: CandidateProfileRecord = {
        id: randomUUID(),
        userId: inactiveCandidateId,
        headline: 'Inactive Profile',
        bio: 'Inactive',
        location: 'Nowhere',
        visibility: 'PUBLIC',
        years_of_experience: 1,
        availability_status: 'OPEN_TO_OPPORTUNITIES',
        github_url: '',
        linkedin_url: '',
        portfolio_url: '',
        created_at: '2026-01-14T10:00:00.000Z',
        updated_at: '2026-01-14T10:00:00.000Z',
      };
      store.profiles.set(prof4.id, prof4);

      // Seed shortlist entries for testEmployerId
      // Newest: candidate 2, then candidate 1, then private, then inactive
      const s1: EmployerShortlistRecord = {
        id: randomUUID(),
        employer_id: testEmployerId,
        candidate_id: visibleCandidateId1,
        created_at: '2026-01-15T10:00:00.000Z',
      };
      const s2: EmployerShortlistRecord = {
        id: randomUUID(),
        employer_id: testEmployerId,
        candidate_id: visibleCandidateId2,
        created_at: '2026-01-15T12:00:00.000Z',
      };
      const s3: EmployerShortlistRecord = {
        id: randomUUID(),
        employer_id: testEmployerId,
        candidate_id: privateCandidateId,
        created_at: '2026-01-15T14:00:00.000Z',
      };
      const s4: EmployerShortlistRecord = {
        id: randomUUID(),
        employer_id: testEmployerId,
        candidate_id: inactiveCandidateId,
        created_at: '2026-01-15T16:00:00.000Z',
      };

      store.shortlists.set(s1.id, s1);
      store.shortlists.set(s2.id, s2);
      store.shortlists.set(s3.id, s3);
      store.shortlists.set(s4.id, s4);
    });

    it('1. Admin can fetch employer shortlist with 200, valid pagination and employer metadata', async () => {
      const res = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      expect(res.data.employer).toEqual({
        id: testEmployerId,
        full_name: 'Margaret Hamilton',
        email: 'oversight.employer@example.com',
        is_active: true,
        date_joined: '2026-01-10T10:00:00.000Z',
      });
      // Candidate 3 (private) and Candidate 4 (inactive) are filtered out!
      expect(res.data.count).toBe(2);
      expect(res.data.results).toHaveLength(2);
      expect(res.data.page).toBe(1);
      expect(res.data.total_pages).toBe(1);
    });

    it('2. Non-admin candidate receives 403 Forbidden', async () => {
      const res = await api(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/`,
        { token: candidateToken },
      );
      expect(res.status).toBe(403);
    });

    it('3. Non-admin employer receives 403 Forbidden (even for their own ID)', async () => {
      const res = await api(
        `/api/v1/admin/employers/${SEEDED_EMPLOYER_ID}/shortlist/`,
        { token: employerToken },
      );
      expect(res.status).toBe(403);
    });

    it('4. Unknown user ID returns 404 Employer not found.', async () => {
      const res = await api<{ detail: string }>(
        `/api/v1/admin/employers/00000000-0000-0000-0000-000000000000/shortlist/`,
        { token: adminToken },
      );
      expect(res.status).toBe(404);
      expect(res.data.detail).toBe('Employer not found.');
    });

    it('5. Non-employer user ID (candidate ID) returns 404 Employer not found.', async () => {
      const res = await api<{ detail: string }>(
        `/api/v1/admin/employers/${SEEDED_CANDIDATE_ID}/shortlist/`,
        { token: adminToken },
      );
      expect(res.status).toBe(404);
      expect(res.data.detail).toBe('Employer not found.');
    });

    it('6. Candidate resolution: returns sanitized metadata and verified skills', async () => {
      const res = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      const cand1Item = res.data.results.find((c) => c.candidate_id === visibleCandidateId1);
      expect(cand1Item).toBeDefined();
      expect(cand1Item?.full_name).toBe('Katherine Johnson');
      expect(cand1Item?.headline).toBe('Lead Orbital Trajectory Specialist');
      expect(cand1Item?.location).toBe('Hampton, VA');
      expect(cand1Item?.years_of_experience).toBe(10);
      expect(cand1Item?.verified_skills_count).toBe(1);
      expect(cand1Item?.verified_skills[0].name).toBe('TypeScript');
      expect(cand1Item?.verified_skills[0].best_percentage).toBe(95);
      expect(cand1Item?.shortlisted_at).toBe('2026-01-15T10:00:00.000Z');
    });

    it('7. Candidate privacy: candidate email is NEVER exposed in shortlist results', async () => {
      const res = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      for (const item of res.data.results) {
        expect(item.email).toBeUndefined();
        expect(item.password_hash).toBeUndefined();
        expect(item.passwordHash).toBeUndefined();
        expect(item.token_version).toBeUndefined();
      }
      expect(res.rawText.includes('visible1@example.com')).toBe(false);
      expect(res.rawText.includes('visible2@example.com')).toBe(false);
    });

    it('8. Private and inactive candidates are filtered out before pagination', async () => {
      const res = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      const returnedCandidateIds = res.data.results.map((r) => r.candidate_id);
      expect(returnedCandidateIds).not.toContain(privateCandidateId);
      expect(returnedCandidateIds).not.toContain(inactiveCandidateId);
    });

    it('9. Empty shortlist returns 200 with count: 0, results: [], and employer metadata intact', async () => {
      const emptyEmployerId = randomUUID();
      store.users.set(emptyEmployerId, {
        id: emptyEmployerId,
        email: 'empty.employer@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Empty',
        last_name: 'Employer',
        role: 'EMPLOYER',
        is_active: true,
        token_version: 0,
        date_joined: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      });

      const res = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${emptyEmployerId}/shortlist/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      expect(res.data.count).toBe(0);
      expect(res.data.results).toEqual([]);
      expect(res.data.total_pages).toBe(1);
      expect(res.data.employer.id).toBe(emptyEmployerId);
      expect(res.data.employer.email).toBe('empty.employer@example.com');
    });

    it('10. Pagination and parameter validation (page, page_size, next, previous)', async () => {
      // Test page 1 with page_size=1
      const resPage1 = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/?page=1&page_size=1`,
        { token: adminToken },
      );
      expect(resPage1.status).toBe(200);
      expect(resPage1.data.count).toBe(2);
      expect(resPage1.data.page).toBe(1);
      expect(resPage1.data.page_size).toBe(1);
      expect(resPage1.data.total_pages).toBe(2);
      expect(resPage1.data.results).toHaveLength(1);
      expect(resPage1.data.next).toContain('page=2');
      expect(resPage1.data.previous).toBeNull();

      // Test page 2
      const resPage2 = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/?page=2&page_size=1`,
        { token: adminToken },
      );
      expect(resPage2.status).toBe(200);
      expect(resPage2.data.results).toHaveLength(1);
      expect(resPage2.data.next).toBeNull();
      expect(resPage2.data.previous).toContain('page=1');

      // Test out-of-range page
      const resOutRange = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/?page=99&page_size=1`,
        { token: adminToken },
      );
      expect(resOutRange.status).toBe(200);
      expect(resOutRange.data.results).toEqual([]);
      expect(resOutRange.data.count).toBe(2);

      // Test invalid page (negative or non-integer)
      const resBadPage = await api(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/?page=-1`,
        { token: adminToken },
      );
      expect(resBadPage.status).toBe(400);

      // Test invalid page_size (> 50)
      const resBadSize = await api(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/?page_size=999`,
        { token: adminToken },
      );
      expect(resBadSize.status).toBe(400);
    });

    it('11. Deactivated employer retains shortlist records and returns 200 with is_active: false', async () => {
      // Deactivate testEmployerId
      const empRecord = store.users.get(testEmployerId)!;
      empRecord.is_active = false;
      empRecord.token_version += 1;

      const res = await api<EmployerShortlistResponse>(
        `/api/v1/admin/employers/${testEmployerId}/shortlist/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      expect(res.data.employer.is_active).toBe(false);
      expect(res.data.count).toBe(2);
      expect(res.data.results).toHaveLength(2);

      // Re-activate for clean state
      empRecord.is_active = true;
    });

    it('12. Deactivated employer token invalidation regression check', async () => {
      // Test deactivating SEEDED_EMPLOYER_ID via admin patch
      const patchRes = await api<{ is_active: boolean }>(
        `/api/v1/admin/users/${SEEDED_EMPLOYER_ID}/`,
        {
          method: 'PATCH',
          body: JSON.stringify({ is_active: false }),
          token: adminToken,
        },
      );
      expect(patchRes.status).toBe(200);
      expect(patchRes.data.is_active).toBe(false);

      // Attempt to access employer-only endpoint with old token -> 401
      const checkRes = await api('/api/v1/employer/shortlist/', {
        token: employerToken,
      });
      expect(checkRes.status).toBe(401);

      // Reactivate SEEDED_EMPLOYER_ID and refresh token for subsequent tests
      await api(`/api/v1/admin/users/${SEEDED_EMPLOYER_ID}/`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: true }),
        token: adminToken,
      });
      const reauth = await login('employer@skilltojob.dev');
      employerToken = reauth.tokens.access;
    });
  });

  describe('Group 2: Assessment Attempt Monitoring (GET /api/v1/admin/attempts/)', () => {
    let testAssessment1Id: string;
    let testAssessment2Id: string;
    let testCandidate1Id: string;
    let testCandidate2Id: string;

    let inProgressAttemptId: string;
    let pastDueAttemptId: string; // IN_PROGRESS in store, but expires_at is past
    let submittedAttemptId: string;
    let explicitlyExpiredAttemptId: string;

    beforeAll(() => {
      const ts = nowIso();

      // Assessment 1
      testAssessment1Id = randomUUID();
      const assess1: AssessmentRecord = {
        id: testAssessment1Id,
        title: 'Full-Stack Architecture Mastery',
        slug: 'full-stack-architecture-mastery',
        description: 'Comprehensive systems test',
        instructions: 'Complete all architectural tasks',
        skillIds: ['11111111-1111-4111-8111-111111111101'],
        difficulty: 'ADVANCED',
        duration_minutes: 60,
        max_attempts: 3,
        passing_score: 80,
        status: 'PUBLISHED',
        created_by: SEEDED_ADMIN_ID,
        published_at: ts,
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      };
      store.assessments.set(testAssessment1Id, assess1);

      // Assessment 2
      testAssessment2Id = randomUUID();
      const assess2: AssessmentRecord = {
        id: testAssessment2Id,
        title: 'Database Query Tuning',
        slug: 'database-query-tuning',
        description: 'SQL optimization tasks',
        instructions: 'Tune queries',
        skillIds: ['11111111-1111-4111-8111-111111111104'],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 45,
        max_attempts: 2,
        passing_score: 75,
        status: 'PUBLISHED',
        created_by: SEEDED_ADMIN_ID,
        published_at: ts,
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      };
      store.assessments.set(testAssessment2Id, assess2);

      // Candidate 1
      testCandidate1Id = randomUUID();
      store.users.set(testCandidate1Id, {
        id: testCandidate1Id,
        email: 'monitoring.candidate1@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Radia',
        last_name: 'Perlman',
        role: 'CANDIDATE',
        is_active: true,
        token_version: 0,
        date_joined: ts,
        updated_at: ts,
      });

      // Candidate 2
      testCandidate2Id = randomUUID();
      store.users.set(testCandidate2Id, {
        id: testCandidate2Id,
        email: 'monitoring.candidate2@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Claude',
        last_name: 'Shannon',
        role: 'CANDIDATE',
        is_active: true,
        token_version: 0,
        date_joined: ts,
        updated_at: ts,
      });

      // Attempt 1: Truly IN_PROGRESS (expires 1 hour in the future)
      inProgressAttemptId = randomUUID();
      const att1: AssessmentAttemptRecord = {
        id: inProgressAttemptId,
        assessmentId: testAssessment1Id,
        candidateId: testCandidate1Id,
        attempt_number: 1,
        status: 'IN_PROGRESS',
        started_at: '2026-02-01T10:00:00.000Z',
        expires_at: new Date(Date.now() + 3600000).toISOString(),
        created_at: '2026-02-01T10:00:00.000Z',
        updated_at: '2026-02-01T10:00:00.000Z',
      };
      store.attempts.set(inProgressAttemptId, att1);

      // Attempt 2: Dynamically EXPIRED (status in store is IN_PROGRESS, but expires_at was 2 hours ago)
      pastDueAttemptId = randomUUID();
      const att2: AssessmentAttemptRecord = {
        id: pastDueAttemptId,
        assessmentId: testAssessment1Id,
        candidateId: testCandidate2Id,
        attempt_number: 1,
        status: 'IN_PROGRESS',
        started_at: '2026-02-01T08:00:00.000Z',
        expires_at: new Date(Date.now() - 7200000).toISOString(),
        created_at: '2026-02-01T08:00:00.000Z',
        updated_at: '2026-02-01T08:00:00.000Z',
      };
      store.attempts.set(pastDueAttemptId, att2);

      // Attempt 3: SUBMITTED with submission record
      submittedAttemptId = randomUUID();
      const att3: AssessmentAttemptRecord = {
        id: submittedAttemptId,
        assessmentId: testAssessment2Id,
        candidateId: testCandidate1Id,
        attempt_number: 1,
        status: 'SUBMITTED',
        started_at: '2026-02-01T12:00:00.000Z',
        expires_at: '2026-02-01T12:45:00.000Z',
        created_at: '2026-02-01T12:00:00.000Z',
        updated_at: '2026-02-01T12:40:00.000Z',
      };
      store.attempts.set(submittedAttemptId, att3);

      const subRecord: SubmissionRecord = {
        id: randomUUID(),
        attempt_id: submittedAttemptId,
        assessment_id: testAssessment2Id,
        assessment_title: 'Database Query Tuning',
        assessment_skill_ids: ['11111111-1111-4111-8111-111111111104'],
        candidate_id: testCandidate1Id,
        attempt_number: 1,
        status: 'EVALUATED',
        submitted_at: '2026-02-01T12:40:00.000Z',
        passing_score: 75,
        objective_score: 40,
        objective_max_points: 40,
        objective_percentage: 100,
        manual_max_points: 60,
        total_max_points: 100,
        requires_manual_evaluation: true,
        pending_manual_tasks: 0,
        answered_tasks: 4,
        total_tasks: 4,
        passed: true,
        manual_score: 50,
        final_score: 90,
        final_percentage: 90,
        reviewer_id: SEEDED_ADMIN_ID,
        reviewed_at: '2026-02-01T13:00:00.000Z',
        overall_feedback: 'Outstanding query plan optimization.',
        evaluation: null,
        responses_snapshot: [],
        created_at: '2026-02-01T12:40:00.000Z',
      };
      store.submissions.set(subRecord.id, subRecord);

      // Attempt 4: Explicitly EXPIRED in store
      explicitlyExpiredAttemptId = randomUUID();
      const att4: AssessmentAttemptRecord = {
        id: explicitlyExpiredAttemptId,
        assessmentId: testAssessment2Id,
        candidateId: testCandidate2Id,
        attempt_number: 1,
        status: 'EXPIRED',
        started_at: '2026-02-01T07:00:00.000Z',
        expires_at: '2026-02-01T07:45:00.000Z',
        created_at: '2026-02-01T07:00:00.000Z',
        updated_at: '2026-02-01T07:45:00.000Z',
      };
      store.attempts.set(explicitlyExpiredAttemptId, att4);
    });

    it('1. Admin can access attempt monitoring with 200, summary metrics, and results', async () => {
      const res = await api<AttemptsListResponse>('/api/v1/admin/attempts/', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(res.data.count).toBeGreaterThanOrEqual(4);
      expect(res.data.summary).toBeDefined();
      expect(res.data.summary.total).toBe(res.data.count);
      expect(
        res.data.summary.in_progress + res.data.summary.submitted + res.data.summary.expired,
      ).toBe(res.data.summary.total);
    });

    it('2. Candidate access returns 403 Forbidden', async () => {
      const res = await api('/api/v1/admin/attempts/', { token: candidateToken });
      expect(res.status).toBe(403);
    });

    it('3. Employer access returns 403 Forbidden', async () => {
      const res = await api('/api/v1/admin/attempts/', { token: employerToken });
      expect(res.status).toBe(403);
    });

    it('4. Parameter validation: invalid status and invalid page/page_size return 400', async () => {
      const resBadStatus = await api('/api/v1/admin/attempts/?status=INVALID_STATUS', {
        token: adminToken,
      });
      expect(resBadStatus.status).toBe(400);

      const resBadPage = await api('/api/v1/admin/attempts/?page=0', {
        token: adminToken,
      });
      expect(resBadPage.status).toBe(400);

      const resBadSize = await api('/api/v1/admin/attempts/?page_size=100', {
        token: adminToken,
      });
      expect(resBadSize.status).toBe(400);
    });

    it('5. Status filter correctly filters by resolved status', async () => {
      // Filter by IN_PROGRESS
      const resInProgress = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?status=IN_PROGRESS',
        { token: adminToken },
      );
      expect(resInProgress.status).toBe(200);
      expect(resInProgress.data.results.every((a) => a.status === 'IN_PROGRESS')).toBe(true);
      expect(resInProgress.data.summary.in_progress).toBe(resInProgress.data.count);

      // Filter by SUBMITTED
      const resSubmitted = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?status=SUBMITTED',
        { token: adminToken },
      );
      expect(resSubmitted.status).toBe(200);
      expect(resSubmitted.data.results.every((a) => a.status === 'SUBMITTED')).toBe(true);
      expect(resSubmitted.data.summary.submitted).toBe(resSubmitted.data.count);

      // Filter by EXPIRED
      const resExpired = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?status=EXPIRED',
        { token: adminToken },
      );
      expect(resExpired.status).toBe(200);
      expect(resExpired.data.results.every((a) => a.status === 'EXPIRED')).toBe(true);
      expect(resExpired.data.summary.expired).toBe(resExpired.data.count);
    });

    it('6. Assessment filter: filters attempts by assessment_id', async () => {
      const res = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?assessment_id=${testAssessment1Id}`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.count).toBe(2);
      expect(res.data.results.every((a) => a.assessment.id === testAssessment1Id)).toBe(true);
    });

    it('7. Candidate filter: filters attempts by candidate_id', async () => {
      const res = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?candidate_id=${testCandidate1Id}`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.count).toBe(2);
      expect(res.data.results.every((a) => a.candidate.id === testCandidate1Id)).toBe(true);
    });

    it('8. Search filter: matches against first name, last name, full name, email, and assessment title', async () => {
      // By first name
      const resFirst = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?search=radia',
        { token: adminToken },
      );
      expect(resFirst.status).toBe(200);
      expect(resFirst.data.results.some((a) => a.candidate.first_name === 'Radia')).toBe(true);

      // By last name
      const resLast = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?search=shannon',
        { token: adminToken },
      );
      expect(resLast.status).toBe(200);
      expect(resLast.data.results.some((a) => a.candidate.last_name === 'Shannon')).toBe(true);

      // By email
      const resEmail = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?search=monitoring.candidate1',
        { token: adminToken },
      );
      expect(resEmail.status).toBe(200);
      expect(resEmail.data.results.some((a) => a.candidate.email.includes('candidate1'))).toBe(true);

      // By assessment title
      const resTitle = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?search=database+query',
        { token: adminToken },
      );
      expect(resTitle.status).toBe(200);
      expect(resTitle.data.results.some((a) => a.assessment.title.includes('Database Query'))).toBe(true);
    });

    it('9. Search with no matches returns 200 with count: 0, results: [], and 0 breakdown in summary', async () => {
      const res = await api<AttemptsListResponse>(
        '/api/v1/admin/attempts/?search=nonexistent_xyz_phrase',
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.count).toBe(0);
      expect(res.data.results).toEqual([]);
      expect(res.data.summary).toEqual({
        total: 0,
        in_progress: 0,
        submitted: 0,
        expired: 0,
      });
    });

    it('10. Deterministic sorting: newest attempts first by started_at descending, tie-break by ID', async () => {
      const res = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?assessment_id=${testAssessment1Id}`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.results).toHaveLength(2);
      // att1 started at 10:00, att2 started at 08:00
      expect(res.data.results[0].id).toBe(inProgressAttemptId);
      expect(res.data.results[1].id).toBe(pastDueAttemptId);
    });

    it('11. Dynamic expiration: IN_PROGRESS attempt with past expires_at is resolved as EXPIRED', async () => {
      const res = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?candidate_id=${testCandidate2Id}&assessment_id=${testAssessment1Id}`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.results).toHaveLength(1);
      expect(res.data.results[0].id).toBe(pastDueAttemptId);
      expect(res.data.results[0].status).toBe('EXPIRED');
    });

    it('12. GET does NOT mutate the stored attempt in memory', async () => {
      // Prior to GET, pastDueAttemptId has status === 'IN_PROGRESS' in store
      expect(store.attempts.get(pastDueAttemptId)?.status).toBe('IN_PROGRESS');

      // Make GET request
      await api(`/api/v1/admin/attempts/${pastDueAttemptId}/`, { token: adminToken });

      // After GET, store.attempts still has status === 'IN_PROGRESS'
      expect(store.attempts.get(pastDueAttemptId)?.status).toBe('IN_PROGRESS');
    });

    it('13. Summary metrics reflect the entire filtered result set, not just the page', async () => {
      // Query with page_size=1
      const res = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?assessment_id=${testAssessment1Id}&page=1&page_size=1`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.results).toHaveLength(1); // Page length is 1
      expect(res.data.count).toBe(2); // Total count is 2
      expect(res.data.summary.total).toBe(2); // Summary total is 2, not 1
      expect(res.data.summary.in_progress).toBe(1);
      expect(res.data.summary.expired).toBe(1);
      expect(res.data.summary.submitted).toBe(0);
    });

    it('14. Submission summary present for submitted attempts, null for unsubmitted, with zero reviewer or feedback exposure', async () => {
      const resSub = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?status=SUBMITTED&assessment_id=${testAssessment2Id}`,
        { token: adminToken },
      );
      expect(resSub.status).toBe(200);
      const submittedItem = resSub.data.results.find((a) => a.id === submittedAttemptId);
      expect(submittedItem?.submission).toBeDefined();
      expect(submittedItem?.submission?.passed).toBe(true);
      expect(submittedItem?.submission?.final_score).toBe(90);
      expect(submittedItem?.submission?.final_percentage).toBe(90);
      expect((submittedItem?.submission as Record<string, unknown>)?.reviewer_id).toBeUndefined();
      expect((submittedItem?.submission as Record<string, unknown>)?.overall_feedback).toBeUndefined();
      expect(resSub.rawText.includes(SEEDED_ADMIN_ID)).toBe(false);
      expect(resSub.rawText.includes('Outstanding query plan optimization.')).toBe(false);

      const resInProg = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?status=IN_PROGRESS&assessment_id=${testAssessment1Id}`,
        { token: adminToken },
      );
      const inProgItem = resInProg.data.results.find((a) => a.id === inProgressAttemptId);
      expect(inProgItem?.submission).toBeNull();
    });

    it('15. Resilient relation handling: attempts with missing candidate or assessment render safely', async () => {
      const orphanAttemptId = randomUUID();
      store.attempts.set(orphanAttemptId, {
        id: orphanAttemptId,
        assessmentId: 'nonexistent-assessment-uuid',
        candidateId: 'nonexistent-candidate-uuid',
        attempt_number: 1,
        status: 'IN_PROGRESS',
        started_at: '2026-02-01T15:00:00.000Z',
        expires_at: new Date(Date.now() + 3600000).toISOString(),
        created_at: '2026-02-01T15:00:00.000Z',
        updated_at: '2026-02-01T15:00:00.000Z',
      });

      const res = await api<AttemptsListResponse>(
        `/api/v1/admin/attempts/?candidate_id=nonexistent-candidate-uuid`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.count).toBe(1);
      expect(res.data.results[0].candidate.full_name).toBe('Unknown Candidate');
      expect(res.data.results[0].assessment.title).toBe('Unknown Assessment');
    });
  });

  describe('Group 3: Assessment Attempt Detail (GET /api/v1/admin/attempts/:id/)', () => {
    let detailAssessmentId: string;
    let detailCandidateId: string;
    let detailAttemptId: string;
    let detailSubmittedAttemptId: string;
    let detailTask1Id: string;
    let detailTask2Id: string;

    beforeAll(() => {
      const ts = nowIso();

      detailAssessmentId = randomUUID();
      store.assessments.set(detailAssessmentId, {
        id: detailAssessmentId,
        title: 'Distributed Consensus Engineering',
        slug: 'distributed-consensus-engineering',
        description: 'Implement Raft algorithms',
        instructions: 'Follow the protocol spec',
        skillIds: ['11111111-1111-4111-8111-111111111106'],
        difficulty: 'EXPERT',
        duration_minutes: 90,
        max_attempts: 2,
        passing_score: 85,
        status: 'PUBLISHED',
        created_by: SEEDED_ADMIN_ID,
        published_at: ts,
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      });

      detailTask1Id = randomUUID();
      const task1: AssessmentTaskRecord = {
        id: detailTask1Id,
        assessmentId: detailAssessmentId,
        title: 'Leader Election Protocol',
        prompt: 'Describe Raft leader election invariants.',
        task_type: 'SHORT_ANSWER',
        order: 1,
        points: 50,
        config: {},
        created_at: ts,
        updated_at: ts,
      };
      store.tasks.set(detailTask1Id, task1);

      detailTask2Id = randomUUID();
      const task2: AssessmentTaskRecord = {
        id: detailTask2Id,
        assessmentId: detailAssessmentId,
        title: 'Log Replication Quorum',
        prompt: 'Calculate quorum for a cluster of 5 nodes.',
        task_type: 'MULTIPLE_CHOICE',
        order: 2,
        points: 50,
        config: {
          options: [
            { id: 'opt_a', text: '2 nodes' },
            { id: 'opt_b', text: '3 nodes' },
            { id: 'opt_c', text: '4 nodes' },
          ],
          correct_option_id: 'opt_b',
        },
        created_at: ts,
        updated_at: ts,
      };
      store.tasks.set(detailTask2Id, task2);

      detailCandidateId = randomUUID();
      store.users.set(detailCandidateId, {
        id: detailCandidateId,
        email: 'leslie.lamport@example.com',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        first_name: 'Leslie',
        last_name: 'Lamport',
        role: 'CANDIDATE',
        is_active: true,
        token_version: 0,
        date_joined: ts,
        updated_at: ts,
      });

      detailAttemptId = randomUUID();
      store.attempts.set(detailAttemptId, {
        id: detailAttemptId,
        assessmentId: detailAssessmentId,
        candidateId: detailCandidateId,
        attempt_number: 1,
        status: 'IN_PROGRESS',
        started_at: '2026-02-02T10:00:00.000Z',
        expires_at: new Date(Date.now() + 5400000).toISOString(),
        created_at: '2026-02-02T10:00:00.000Z',
        updated_at: '2026-02-02T10:00:00.000Z',
      });

      // Record 1 answered response in attemptResponses
      const respId = randomUUID();
      store.attemptResponses.set(respId, {
        id: respId,
        attemptId: detailAttemptId,
        taskId: detailTask1Id,
        response_text: 'In Raft, a leader must receive votes from a majority of nodes.',
        selected_option_id: '',
        last_saved_at: '2026-02-02T10:15:00.000Z',
        created_at: '2026-02-02T10:15:00.000Z',
        updated_at: '2026-02-02T10:15:00.000Z',
      });

      // Attempt 2: Submitted attempt with evaluation summary
      detailSubmittedAttemptId = randomUUID();
      store.attempts.set(detailSubmittedAttemptId, {
        id: detailSubmittedAttemptId,
        assessmentId: detailAssessmentId,
        candidateId: detailCandidateId,
        attempt_number: 2,
        status: 'SUBMITTED',
        started_at: '2026-02-02T11:00:00.000Z',
        expires_at: '2026-02-02T12:30:00.000Z',
        created_at: '2026-02-02T11:00:00.000Z',
        updated_at: '2026-02-02T12:15:00.000Z',
      });

      const detailSubRecord: SubmissionRecord = {
        id: randomUUID(),
        attempt_id: detailSubmittedAttemptId,
        assessment_id: detailAssessmentId,
        assessment_title: 'Distributed Consensus Engineering',
        assessment_skill_ids: ['11111111-1111-4111-8111-111111111106'],
        candidate_id: detailCandidateId,
        attempt_number: 2,
        status: 'EVALUATED',
        submitted_at: '2026-02-02T12:15:00.000Z',
        passing_score: 85,
        objective_score: 50,
        objective_max_points: 50,
        objective_percentage: 100,
        manual_max_points: 50,
        total_max_points: 100,
        requires_manual_evaluation: true,
        pending_manual_tasks: 0,
        answered_tasks: 2,
        total_tasks: 2,
        passed: true,
        manual_score: 45,
        final_score: 95,
        final_percentage: 95,
        reviewer_id: SEEDED_ADMIN_ID,
        reviewed_at: '2026-02-02T13:00:00.000Z',
        overall_feedback: 'Superb explanation of Byzantine safety invariants.',
        evaluation: null,
        responses_snapshot: [],
        created_at: '2026-02-02T12:15:00.000Z',
      };
      store.submissions.set(detailSubRecord.id, detailSubRecord);
    });

    it('1. Admin can fetch attempt detail with 200 and complete schema', async () => {
      const res = await api<AttemptDetailResponse>(
        `/api/v1/admin/attempts/${detailAttemptId}/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      expect(res.data.id).toBe(detailAttemptId);
      expect(res.data.attempt_number).toBe(1);
      expect(res.data.max_attempts).toBe(2);
      expect(res.data.status).toBe('IN_PROGRESS');
      expect(res.data.candidate.email).toBe('leslie.lamport@example.com');
      expect(res.data.candidate.full_name).toBe('Leslie Lamport');
      expect(res.data.assessment.title).toBe('Distributed Consensus Engineering');
      expect(res.data.assessment.passing_score).toBe(85);
      expect(res.data.assessment.total_tasks).toBe(2);
      expect(res.data.progress_summary).toEqual({
        answered_tasks_count: 1,
        total_tasks_count: 2,
      });
      expect(res.data.submission).toBeNull();
    });

    it('2. Unknown attempt ID returns 404 Assessment attempt not found.', async () => {
      const res = await api<{ detail: string }>(
        `/api/v1/admin/attempts/00000000-0000-0000-0000-000000000000/`,
        { token: adminToken },
      );
      expect(res.status).toBe(404);
      expect(res.data.detail).toBe('Assessment attempt not found.');
    });

    it('3. Candidate access returns 403 Forbidden', async () => {
      const res = await api(`/api/v1/admin/attempts/${detailAttemptId}/`, {
        token: candidateToken,
      });
      expect(res.status).toBe(403);
    });

    it('4. Employer access returns 403 Forbidden', async () => {
      const res = await api(`/api/v1/admin/attempts/${detailAttemptId}/`, {
        token: employerToken,
      });
      expect(res.status).toBe(403);
    });

    it('5. Dynamic expiration: attempt past expires_at returns status EXPIRED without mutating store', async () => {
      const expiredAttemptId = randomUUID();
      store.attempts.set(expiredAttemptId, {
        id: expiredAttemptId,
        assessmentId: detailAssessmentId,
        candidateId: detailCandidateId,
        attempt_number: 2,
        status: 'IN_PROGRESS',
        started_at: '2026-02-01T10:00:00.000Z',
        expires_at: '2026-02-01T11:30:00.000Z', // In the past
        created_at: '2026-02-01T10:00:00.000Z',
        updated_at: '2026-02-01T10:00:00.000Z',
      });

      const res = await api<AttemptDetailResponse>(
        `/api/v1/admin/attempts/${expiredAttemptId}/`,
        { token: adminToken },
      );
      expect(res.status).toBe(200);
      expect(res.data.status).toBe('EXPIRED');

      // Store remains IN_PROGRESS
      expect(store.attempts.get(expiredAttemptId)?.status).toBe('IN_PROGRESS');
    });

    it('6. Privacy protection: zero leakage of candidate answers, selected options, or correct answer keys', async () => {
      const res = await api<AttemptDetailResponse>(
        `/api/v1/admin/attempts/${detailAttemptId}/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      expect(res.data.attemptResponses).toBeUndefined();
      expect(res.data.response_text).toBeUndefined();
      expect(res.data.selected_option_id).toBeUndefined();
      expect(res.data.correct_option_id).toBeUndefined();
      expect(res.data.responses_snapshot).toBeUndefined();

      // Ensure response body does NOT contain candidate's actual text or answer keys
      expect(res.rawText.includes('majority of nodes')).toBe(false);
      expect(res.rawText.includes('opt_b')).toBe(false);
      expect(res.rawText.includes('correct_option_id')).toBe(false);
    });

    it('7. Operational submission detail retains scores and reviewed_at while strictly excluding reviewer_id and overall_feedback', async () => {
      const res = await api<AttemptDetailResponse>(
        `/api/v1/admin/attempts/${detailSubmittedAttemptId}/`,
        { token: adminToken },
      );

      expect(res.status).toBe(200);
      expect(res.data.submission).toBeDefined();
      expect(res.data.submission?.id).toBeDefined();
      expect(res.data.submission?.status).toBe('EVALUATED');
      expect(res.data.submission?.passed).toBe(true);
      expect(res.data.submission?.objective_score).toBe(50);
      expect(res.data.submission?.manual_score).toBe(45);
      expect(res.data.submission?.final_score).toBe(95);
      expect(res.data.submission?.final_percentage).toBe(95);
      expect(res.data.submission?.reviewed_at).toBe('2026-02-02T13:00:00.000Z');

      // Privacy assertion: reviewer identity and grading commentary MUST NOT be exposed
      expect(res.data.submission?.reviewer_id).toBeUndefined();
      expect(res.data.submission?.overall_feedback).toBeUndefined();
      expect(res.rawText.includes('Superb explanation of Byzantine safety invariants.')).toBe(false);
      expect(res.rawText.includes(SEEDED_ADMIN_ID)).toBe(false);
    });
  });
});
