import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store } from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface AdminSkill {
  id: string;
  name: string;
  category: string;
  description: string;
  usage: {
    assessment_count: number;
    candidate_skill_count: number;
    evidence_count: number;
    submission_count: number;
    total_references: number;
    can_delete: boolean;
  };
}

interface AdminSkillList {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  results: AdminSkill[];
}

describe('Phase 4.6.2 — Canonical Skill Governance & Assessment Validation Hardening', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let candidateToken = '';
  let employerToken = '';

  const SEEDED_TYPESCRIPT_ID = '11111111-1111-4111-8111-111111111101';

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

  beforeAll(async () => {
    const app = createApiApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    adminToken = await login('admin@skilltojob.dev');
    candidateToken = await login('candidate@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('prevents candidates and employers from creating canonical skills on /api/v1/skills/ while preserving candidate self-reported skills', async () => {
    const candPost = await api<{ detail: string }>('/api/v1/skills/', {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({ name: 'ArbitrarySkill', category: 'Misc' }),
    });
    expect(candPost.status).toBe(403);

    const empPost = await api<{ detail: string }>('/api/v1/skills/', {
      method: 'POST',
      token: employerToken,
      body: JSON.stringify({ name: 'ArbitrarySkill2', category: 'Misc' }),
    });
    expect(empPost.status).toBe(403);

    // Canonical read catalog remains available to authenticated users
    const readRes = await api<Array<{ id: string; name: string }>>('/api/v1/skills/', {
      token: candidateToken,
    });
    expect(readRes.status).toBe(200);
    expect(readRes.data.some((s) => s.id === SEEDED_TYPESCRIPT_ID)).toBe(true);

    // Candidate self-reported skills still work using canonical skill IDs
    const reg = await api<AuthPayload>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email: `skill-cand-${Date.now()}@example.com`,
        password: 'StrongPassword99!',
        first_name: 'Self',
        last_name: 'Reporter',
        role: 'CANDIDATE',
      }),
    });
    expect(reg.status).toBe(201);
    const freshToken = reg.data.tokens.access;

    const addSelfSkill = await api<{ id: string; is_verified: boolean; skill: { id: string } }>(
      '/api/v1/candidate/skills/',
      {
        method: 'POST',
        token: freshToken,
        body: JSON.stringify({
          skill_id: SEEDED_TYPESCRIPT_ID,
          proficiency_level: 'ADVANCED',
          years_of_experience: 4,
        }),
      },
    );
    expect(addSelfSkill.status).toBe(201);
    expect(addSelfSkill.data.is_verified).toBe(false);
    expect(addSelfSkill.data.skill.id).toBe(SEEDED_TYPESCRIPT_ID);
  });

  it('enforces auth and ADMIN RBAC on all /api/v1/admin/skills/ endpoints', async () => {
    expect((await api('/api/v1/admin/skills/')).status).toBe(401);
    expect((await api('/api/v1/admin/skills/', { token: candidateToken })).status).toBe(403);
    expect((await api('/api/v1/admin/skills/', { token: employerToken })).status).toBe(403);
    expect(
      (
        await api('/api/v1/admin/skills/', {
          method: 'POST',
          token: candidateToken,
          body: JSON.stringify({ name: 'Rust', category: 'Systems' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(`/api/v1/admin/skills/${SEEDED_TYPESCRIPT_ID}/`, {
          method: 'PATCH',
          token: employerToken,
          body: JSON.stringify({ name: 'TS' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(`/api/v1/admin/skills/${SEEDED_TYPESCRIPT_ID}/`, {
          method: 'DELETE',
          token: candidateToken,
        })
      ).status,
    ).toBe(403);
  });

  it('supports admin skill list, validation, duplicate prevention, rename propagation, and reference-safe deletion', async () => {
    // List seeded skills with reference metadata
    const listRes = await api<AdminSkillList>('/api/v1/admin/skills/', { token: adminToken });
    expect(listRes.status).toBe(200);
    expect(listRes.data.count).toBeGreaterThanOrEqual(6);
    const tsItem = listRes.data.results.find((s) => s.id === SEEDED_TYPESCRIPT_ID);
    expect(tsItem?.usage.assessment_count).toBeGreaterThan(0);
    expect(tsItem?.usage.can_delete).toBe(false);

    // Reject blank name / category
    const blankRes = await api<{ name?: string[]; category?: string[] }>('/api/v1/admin/skills/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ name: '   ', category: '' }),
    });
    expect(blankRes.status).toBe(400);
    expect(blankRes.data.name).toBeDefined();
    expect(blankRes.data.category).toBeDefined();

    // Prevent case-insensitive / whitespace duplicate of seeded skill
    const dupSeeded = await api<{ name?: string[] }>('/api/v1/admin/skills/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ name: '  typescript  ', category: 'Programming Languages' }),
    });
    expect(dupSeeded.status).toBe(400);
    expect(dupSeeded.data.name).toBeDefined();

    // Create canonical skill
    const uniqueName = `GraphQL ${Date.now()}`;
    const createRes = await api<AdminSkill>('/api/v1/admin/skills/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        name: `  ${uniqueName.replace(' ', '   ')}  `,
        category: '  Backend Architecture ',
        description: 'Schema design and resolvers.',
      }),
    });
    expect(createRes.status).toBe(201);
    expect(createRes.data.name).toBe(uniqueName);
    expect(createRes.data.category).toBe('Backend Architecture');
    expect(createRes.data.usage.can_delete).toBe(true);
    const createdId = createRes.data.id;

    // Prevent rename to existing canonical skill name
    const dupRename = await api<{ name?: string[] }>(`/api/v1/admin/skills/${createdId}/`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({ name: 'REACT' }),
    });
    expect(dupRename.status).toBe(400);
    expect(dupRename.data.name).toBeDefined();

    // Rename canonical skill and verify update
    const renamed = `${uniqueName} Core`;
    const patchRes = await api<AdminSkill>(`/api/v1/admin/skills/${createdId}/`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({ name: renamed, category: 'API Engineering' }),
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.data.name).toBe(renamed);
    expect(patchRes.data.category).toBe('API Engineering');

    // Attach to a draft assessment -> deletion must now be blocked
    const draftAssessment = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'GraphQL Governance Test',
        description: 'Verifies skill reference delete guard.',
        skill_ids: [createdId],
      }),
    });
    expect(draftAssessment.status).toBe(201);

    const blockedDelete = await api<{
      detail: string;
      references: { assessment_count: number; can_delete: boolean };
    }>(`/api/v1/admin/skills/${createdId}/`, {
      method: 'DELETE',
      token: adminToken,
    });
    expect(blockedDelete.status).toBe(400);
    expect(blockedDelete.data.references.assessment_count).toBe(1);
    expect(blockedDelete.data.references.can_delete).toBe(false);
    expect(store.skills.has(createdId)).toBe(true);

    // Delete the draft assessment -> skill becomes unreferenced and safe to delete
    const delAssessment = await api(`/api/v1/admin/assessments/${draftAssessment.data.id}/`, {
      method: 'DELETE',
      token: adminToken,
    });
    expect(delAssessment.status).toBe(204);

    // Candidate profile reference also blocks deletion
    const candLink = await api<{ id: string }>('/api/v1/candidate/skills/', {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({
        skill_id: createdId,
        proficiency_level: 'INTERMEDIATE',
      }),
    });
    expect(candLink.status).toBe(201);

    const blockedByCand = await api<{ references: { candidate_skill_count: number } }>(
      `/api/v1/admin/skills/${createdId}/`,
      {
        method: 'DELETE',
        token: adminToken,
      },
    );
    expect(blockedByCand.status).toBe(400);
    expect(blockedByCand.data.references.candidate_skill_count).toBe(1);

    // Remove candidate link -> safe delete succeeds
    const delCandSkill = await api(`/api/v1/candidate/skills/${candLink.data.id}/`, {
      method: 'DELETE',
      token: candidateToken,
    });
    expect(delCandSkill.status).toBe(204);

    const safeDelete = await api(`/api/v1/admin/skills/${createdId}/`, {
      method: 'DELETE',
      token: adminToken,
    });
    expect(safeDelete.status).toBe(204);
    expect(store.skills.has(createdId)).toBe(false);
  });

  it('enforces validation on assessment, task, and criterion POST and PATCH endpoints without dirty partial writes', async () => {
    // Reject invalid difficulty and non-existent skill_id on POST
    const badCreate = await api<{ difficulty?: string[]; skill_ids?: string[] }>(
      '/api/v1/admin/assessments/',
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Invalid Assessment',
          description: 'Validation check',
          difficulty: 'IMPOSSIBLE',
          skill_ids: ['non-existent-skill-id'],
        }),
      },
    );
    expect(badCreate.status).toBe(400);
    expect(badCreate.data.difficulty).toBeDefined();
    expect(badCreate.data.skill_ids).toBeDefined();

    // Create valid draft
    const created = await api<{ id: string; duration_minutes: number; passing_score: number }>(
      '/api/v1/admin/assessments/',
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Validation Hardening Target',
          description: 'Original description',
          difficulty: 'INTERMEDIATE',
          duration_minutes: 45,
          max_attempts: 2,
          passing_score: 75,
          skill_ids: [SEEDED_TYPESCRIPT_ID],
        }),
      },
    );
    expect(created.status).toBe(201);
    const assessmentId = created.data.id;

    // PATCH with invalid fields must fail atomically without mutating valid fields sent alongside
    const badPatch = await api<{
      difficulty?: string[];
      duration_minutes?: string[];
      passing_score?: string[];
    }>(`/api/v1/admin/assessments/${assessmentId}/`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({
        title: 'Mutated Title Should Not Persist',
        difficulty: 'BOGUS',
        duration_minutes: 0,
        passing_score: 120,
      }),
    });
    expect(badPatch.status).toBe(400);
    expect(badPatch.data.difficulty).toBeDefined();
    expect(badPatch.data.duration_minutes).toBeDefined();
    expect(badPatch.data.passing_score).toBeDefined();
    expect(store.assessments.get(assessmentId)?.title).toBe('Validation Hardening Target');
    expect(store.assessments.get(assessmentId)?.duration_minutes).toBe(45);

    // Task POST validation (negative points, invalid task_type)
    const badTask = await api<{ task_type?: string[]; points?: string[]; order?: string[] }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Bad Task',
          prompt: 'Prompt',
          task_type: 'ESSAY_BOGUS',
          order: 0,
          points: -10,
        }),
      },
    );
    expect(badTask.status).toBe(400);
    expect(badTask.data.task_type).toBeDefined();
    expect(badTask.data.points).toBeDefined();
    expect(badTask.data.order).toBeDefined();

    // Create two valid tasks and test PATCH validation
    const t1 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task One',
        prompt: 'First prompt',
        task_type: 'PRACTICAL_TEXT',
        order: 1,
        points: 30,
      }),
    });
    expect(t1.status).toBe(201);

    const t2 = await api<{ id: string }>(`/api/v1/admin/assessments/${assessmentId}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task Two',
        prompt: 'Second prompt',
        task_type: 'SHORT_ANSWER',
        order: 2,
        points: 20,
      }),
    });
    expect(t2.status).toBe(201);

    // Task PATCH rejects duplicate order, invalid points, or broken MCQ config
    const badTaskPatch = await api<{ order?: string[]; points?: string[]; config?: string[] }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${t2.data.id}/`,
      {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({
          task_type: 'MULTIPLE_CHOICE',
          order: 1,
          points: 0,
          config: { options: [{ id: 'a', text: 'Only one' }], correct_option_id: 'a' },
        }),
      },
    );
    expect(badTaskPatch.status).toBe(400);
    expect(badTaskPatch.data.order).toBeDefined();
    expect(badTaskPatch.data.points).toBeDefined();
    expect(badTaskPatch.data.config).toBeDefined();
    expect(store.tasks.get(t2.data.id)?.points).toBe(20);

    // Valid task PATCH succeeds
    const goodTaskPatch = await api<{ title: string; points: number }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${t2.data.id}/`,
      {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({
          title: 'Task Two Updated',
          points: 25,
        }),
      },
    );
    expect(goodTaskPatch.status).toBe(200);
    expect(goodTaskPatch.data.title).toBe('Task Two Updated');
    expect(goodTaskPatch.data.points).toBe(25);

    // Criterion POST & PATCH validation
    const badCrit = await api<{ max_points?: string[]; order?: string[] }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${t1.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Clarity',
          description: '',
          max_points: 0,
          order: 0,
        }),
      },
    );
    expect(badCrit.status).toBe(400);
    expect(badCrit.data.max_points).toBeDefined();
    expect(badCrit.data.order).toBeDefined();

    const goodCrit = await api<{ id: string; max_points: number }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${t1.data.id}/criteria/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Clarity',
          description: 'Clear reasoning',
          max_points: 15,
          order: 1,
        }),
      },
    );
    expect(goodCrit.status).toBe(201);

    const patchCrit = await api<{ title: string; max_points: number }>(
      `/api/v1/admin/assessments/${assessmentId}/tasks/${t1.data.id}/criteria/${goodCrit.data.id}/`,
      {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({
          title: 'Clarity & Structure',
          max_points: 20,
        }),
      },
    );
    expect(patchCrit.status).toBe(200);
    expect(patchCrit.data.title).toBe('Clarity & Structure');
    expect(patchCrit.data.max_points).toBe(20);
  });
});
