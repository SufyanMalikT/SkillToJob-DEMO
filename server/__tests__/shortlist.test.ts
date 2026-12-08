import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store } from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface ShortlistCreateResponse {
  id: string;
  candidate_id: string;
  profile_id: string;
  created_at: string;
}

interface ShortlistCandidateItem {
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
  is_shortlisted: boolean;
  shortlisted_at?: string;
}

interface PaginatedShortlistResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: ShortlistCandidateItem[];
}

describe('Employer Shortlisting API', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let employerAToken = '';
  let employerAId = '';
  let employerBToken = '';
  let employerBId = '';
  let candidateToken = '';

  const SKILL_TYPESCRIPT = '11111111-1111-4111-8111-111111111101';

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

  async function login(email: string): Promise<{ token: string; userId: string }> {
    const res = await api<AuthPayload>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return { token: res.data.tokens.access, userId: res.data.user.id };
  }

  async function registerUser(
    email: string,
    role: 'CANDIDATE' | 'EMPLOYER',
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

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const adminAuth = await login('admin@skilltojob.dev');
    adminToken = adminAuth.token;

    const empAAuth = await login('employer@skilltojob.dev');
    employerAToken = empAAuth.token;
    employerAId = empAAuth.userId;

    const empBAuth = await registerUser(
      `employer_b_${Date.now()}@skilltojob.test`,
      'EMPLOYER',
      'Barbara',
      'Liskov',
    );
    employerBToken = empBAuth.token;
    employerBId = empBAuth.userId;

    const candAuth = await login('candidate@skilltojob.dev');
    candidateToken = candAuth.token;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('1, 2, 3 & 4: allows EMPLOYER to create, list, and delete their own shortlist entry and prevents duplicates with 400', async () => {
    const cand = await registerUser(
      `shortlist_cand_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Margaret',
      'Hamilton',
    );

    // 1. Create shortlist entry (supplying spoofed employer_id in body must be ignored)
    const createRes = await api<ShortlistCreateResponse>(
      `/api/v1/employer/shortlist/${cand.userId}/`,
      {
        method: 'POST',
        token: employerAToken,
        body: JSON.stringify({ employer_id: employerBId }),
      },
    );
    expect(createRes.status).toBe(201);
    expect(createRes.data.id).toBeTruthy();
    expect(createRes.data.candidate_id).toBe(cand.userId);
    expect(createRes.data.profile_id).toBeTruthy();
    expect(createRes.data.created_at).toBeTruthy();
    expect(store.shortlists.get(createRes.data.id)?.employer_id).toBe(employerAId);

    // 4. Duplicate creation returns 400
    const dupRes = await api<{ detail: string }>(
      `/api/v1/employer/shortlist/${cand.userId}/`,
      {
        method: 'POST',
        token: employerAToken,
      },
    );
    expect(dupRes.status).toBe(400);
    expect(dupRes.data.detail).toBe('Candidate is already in your shortlist.');

    // 2. List shortlist entries
    const listRes = await api<PaginatedShortlistResponse>('/api/v1/employer/shortlist/', {
      token: employerAToken,
    });
    expect(listRes.status).toBe(200);
    const listed = listRes.data.results.find((item) => item.id === cand.userId);
    expect(listed).toBeDefined();
    expect(listed?.is_shortlisted).toBe(true);
    expect(listed?.shortlisted_at).toBe(createRes.data.created_at);

    // 3. Remove own shortlist entry -> 204, second remove -> 404
    const delRes = await api<null>(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'DELETE',
      token: employerAToken,
    });
    expect(delRes.status).toBe(204);

    const listAfterDel = await api<PaginatedShortlistResponse>('/api/v1/employer/shortlist/', {
      token: employerAToken,
    });
    expect(listAfterDel.data.results.map((r) => r.id)).not.toContain(cand.userId);

    const delAgainRes = await api<{ detail: string }>(
      `/api/v1/employer/shortlist/${cand.userId}/`,
      {
        method: 'DELETE',
        token: employerAToken,
      },
    );
    expect(delAgainRes.status).toBe(404);
  });

  it('5 & 6: isolates shortlist entries strictly per employer (Employer A cannot view or delete Employer B entries)', async () => {
    const cand = await registerUser(
      `shortlist_iso_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Frances',
      'Allen',
    );

    const createB = await api<ShortlistCreateResponse>(
      `/api/v1/employer/shortlist/${cand.userId}/`,
      {
        method: 'POST',
        token: employerBToken,
      },
    );
    expect(createB.status).toBe(201);

    // Employer A does not see Employer B's entry in listing
    const listA = await api<PaginatedShortlistResponse>('/api/v1/employer/shortlist/', {
      token: employerAToken,
    });
    expect(listA.status).toBe(200);
    expect(listA.data.results.map((r) => r.id)).not.toContain(cand.userId);

    // Employer A cannot delete Employer B's entry -> 404
    const delAbyB = await api<{ detail: string }>(
      `/api/v1/employer/shortlist/${cand.userId}/`,
      {
        method: 'DELETE',
        token: employerAToken,
      },
    );
    expect(delAbyB.status).toBe(404);

    // Employer B's entry remains intact
    const listB = await api<PaginatedShortlistResponse>('/api/v1/employer/shortlist/', {
      token: employerBToken,
    });
    expect(listB.data.results.map((r) => r.id)).toContain(cand.userId);

    // Cleanup Employer B's entry
    const delB = await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'DELETE',
      token: employerBToken,
    });
    expect(delB.status).toBe(204);
  });

  it('7 & 8: rejects unauthenticated (401), CANDIDATE (403), and ADMIN (403) requests on all shortlist endpoints', async () => {
    const targetCandidateId = '22222222-2222-4222-8222-222222222201';

    // Unauthenticated -> 401
    expect((await api('/api/v1/employer/shortlist/')).status).toBe(401);
    expect(
      (await api(`/api/v1/employer/shortlist/${targetCandidateId}/`, { method: 'POST' })).status,
    ).toBe(401);
    expect(
      (await api(`/api/v1/employer/shortlist/${targetCandidateId}/`, { method: 'DELETE' })).status,
    ).toBe(401);

    // Candidate -> 403
    expect((await api('/api/v1/employer/shortlist/', { token: candidateToken })).status).toBe(403);
    expect(
      (
        await api(`/api/v1/employer/shortlist/${targetCandidateId}/`, {
          method: 'POST',
          token: candidateToken,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(`/api/v1/employer/shortlist/${targetCandidateId}/`, {
          method: 'DELETE',
          token: candidateToken,
        })
      ).status,
    ).toBe(403);

    // Admin -> 403 for shortlist operations (while discovery remains 200)
    expect((await api('/api/v1/employer/shortlist/', { token: adminToken })).status).toBe(403);
    expect(
      (
        await api(`/api/v1/employer/shortlist/${targetCandidateId}/`, {
          method: 'POST',
          token: adminToken,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(`/api/v1/employer/shortlist/${targetCandidateId}/`, {
          method: 'DELETE',
          token: adminToken,
        })
      ).status,
    ).toBe(403);
  });

  it('9: rejects invalid, nonexistent, non-candidate, inactive, and PRIVATE candidates with 404', async () => {
    // Nonexistent / invalid ID
    const missingRes = await api('/api/v1/employer/shortlist/not-a-valid-candidate/', {
      method: 'POST',
      token: employerAToken,
    });
    expect(missingRes.status).toBe(404);

    // Non-candidate (EMPLOYER user ID)
    const nonCandRes = await api(`/api/v1/employer/shortlist/${employerBId}/`, {
      method: 'POST',
      token: employerAToken,
    });
    expect(nonCandRes.status).toBe(404);

    // PRIVATE candidate
    const privCand = await registerUser(
      `shortlist_priv_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Private',
      'Person',
    );
    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: privCand.token,
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    const privRes = await api(`/api/v1/employer/shortlist/${privCand.userId}/`, {
      method: 'POST',
      token: employerAToken,
    });
    expect(privRes.status).toBe(404);

    // Inactive candidate
    const inactiveCand = await registerUser(
      `shortlist_inact_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Inactive',
      'Person',
    );
    store.users.get(inactiveCand.userId)!.is_active = false;
    const inactRes = await api(`/api/v1/employer/shortlist/${inactiveCand.userId}/`, {
      method: 'POST',
      token: employerAToken,
    });
    expect(inactRes.status).toBe(404);
  });

  it('10: resolves profile ID and user ID to the same canonical candidate identity', async () => {
    const cand = await registerUser(
      `shortlist_canon_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Radia',
      'Perlman',
    );
    const profileRes = await api<{ id: string }>('/api/v1/candidate/profile/', {
      token: cand.token,
    });
    expect(profileRes.status).toBe(200);
    const profileId = profileRes.data.id;

    // Create using profileId
    const createByProfile = await api<ShortlistCreateResponse>(
      `/api/v1/employer/shortlist/${profileId}/`,
      {
        method: 'POST',
        token: employerAToken,
      },
    );
    expect(createByProfile.status).toBe(201);
    expect(createByProfile.data.candidate_id).toBe(cand.userId);
    expect(createByProfile.data.profile_id).toBe(profileId);

    // Duplicate create using userId must fail with 400
    const dupByUser = await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'POST',
      token: employerAToken,
    });
    expect(dupByUser.status).toBe(400);

    // Delete using profileId succeeds
    const delByProfile = await api(`/api/v1/employer/shortlist/${profileId}/`, {
      method: 'DELETE',
      token: employerAToken,
    });
    expect(delByProfile.status).toBe(204);
  });

  it('11: excludes candidates who later become PRIVATE or inactive from listing while still allowing removal', async () => {
    const privLater = await registerUser(
      `shortlist_later_priv_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Later',
      'Private',
    );
    const inactLater = await registerUser(
      `shortlist_later_inact_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Later',
      'Inactive',
    );

    expect(
      (
        await api(`/api/v1/employer/shortlist/${privLater.userId}/`, {
          method: 'POST',
          token: employerAToken,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await api(`/api/v1/employer/shortlist/${inactLater.userId}/`, {
          method: 'POST',
          token: employerAToken,
        })
      ).status,
    ).toBe(201);

    // Transition to PRIVATE and inactive
    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: privLater.token,
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    store.users.get(inactLater.userId)!.is_active = false;

    const listRes = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/shortlist/?page=1&page_size=50',
      { token: employerAToken },
    );
    expect(listRes.status).toBe(200);
    const listedIds = listRes.data.results.map((r) => r.id);
    expect(listedIds).not.toContain(privLater.userId);
    expect(listedIds).not.toContain(inactLater.userId);

    // Both can still be removed cleanly
    expect(
      (
        await api(`/api/v1/employer/shortlist/${privLater.userId}/`, {
          method: 'DELETE',
          token: employerAToken,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await api(`/api/v1/employer/shortlist/${inactLater.userId}/`, {
          method: 'DELETE',
          token: employerAToken,
        })
      ).status,
    ).toBe(204);
  });

  it('12: returns accurate per-employer is_shortlisted values in discovery and false for ADMIN', async () => {
    const cand = await registerUser(
      `shortlist_disc_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'DiscoveryFlag',
      'Candidate',
    );

    // Initially false for Employer A, Employer B, and Admin
    const beforeA = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/candidates/?q=DiscoveryFlag',
      { token: employerAToken },
    );
    expect(beforeA.data.results.find((r) => r.id === cand.userId)?.is_shortlisted).toBe(false);

    // Employer A shortlists candidate
    await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'POST',
      token: employerAToken,
    });

    const afterA = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/candidates/?q=DiscoveryFlag',
      { token: employerAToken },
    );
    expect(afterA.data.results.find((r) => r.id === cand.userId)?.is_shortlisted).toBe(true);

    const afterB = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/candidates/?q=DiscoveryFlag',
      { token: employerBToken },
    );
    expect(afterB.data.results.find((r) => r.id === cand.userId)?.is_shortlisted).toBe(false);

    const afterAdmin = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/candidates/?q=DiscoveryFlag',
      { token: adminToken },
    );
    expect(afterAdmin.data.results.find((r) => r.id === cand.userId)?.is_shortlisted).toBe(false);

    // Cleanup
    await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'DELETE',
      token: employerAToken,
    });
  });

  it('13 & 14: paginates newest-first, validates pagination params, and never leaks PII or sensitive data', async () => {
    const freshEmployer = await registerUser(
      `emp_pag_${Date.now()}@skilltojob.test`,
      'EMPLOYER',
      'Paginated',
      'Employer',
    );

    const c1 = await registerUser(
      `shortlist_p1_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'FirstAdded',
      'LeakCheck',
    );
    const c2 = await registerUser(
      `shortlist_p2_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'SecondAdded',
      'LeakCheck',
    );
    const c3 = await registerUser(
      `shortlist_p3_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'ThirdAdded',
      'LeakCheck',
    );

    // Give c3 a passing assessment to verify evidence projection doesn't leak reviewer/answer keys
    const assm = await api<{ id: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: `Shortlist Evidence Check ${Date.now()}`,
        description: 'Check shortlist sanitization.',
        instructions: 'Select answer.',
        skill_ids: [SKILL_TYPESCRIPT],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 15,
        max_attempts: 2,
        passing_score: 70,
      }),
    });
    const task = await api<{ id: string }>(`/api/v1/admin/assessments/${assm.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task 1',
        prompt: 'Pick one.',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        points: 100,
        config: {
          options: [
            { id: 'ok', text: 'OK' },
            { id: 'no', text: 'No' },
          ],
          correct_option_id: 'ok',
        },
      }),
    });
    await api(`/api/v1/admin/assessments/${assm.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });
    const attempt = await api<{ id: string }>(`/api/v1/assessments/${assm.data.id}/start/`, {
      method: 'POST',
      token: c3.token,
    });
    await api(`/api/v1/attempts/${attempt.data.id}/responses/`, {
      method: 'PUT',
      token: c3.token,
      body: JSON.stringify({
        task_id: task.data.id,
        selected_option_id: 'ok',
        response_text: '',
      }),
    });
    await api(`/api/v1/attempts/${attempt.data.id}/submit/`, {
      method: 'POST',
      token: c3.token,
    });

    // Shortlist c1 -> c2 -> c3
    await api(`/api/v1/employer/shortlist/${c1.userId}/`, {
      method: 'POST',
      token: freshEmployer.token,
    });
    await api(`/api/v1/employer/shortlist/${c2.userId}/`, {
      method: 'POST',
      token: freshEmployer.token,
    });
    await api(`/api/v1/employer/shortlist/${c3.userId}/`, {
      method: 'POST',
      token: freshEmployer.token,
    });

    // Page 1 (size 2) -> newest first: c3, c2
    const p1 = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/shortlist/?page=1&page_size=2',
      { token: freshEmployer.token },
    );
    expect(p1.status).toBe(200);
    expect(p1.data.count).toBe(3);
    expect(p1.data.page).toBe(1);
    expect(p1.data.page_size).toBe(2);
    expect(p1.data.total_pages).toBe(2);
    expect(p1.data.results.map((r) => r.id)).toEqual([c3.userId, c2.userId]);
    expect(p1.data.results[0].verified_skills_count).toBe(1);

    // Page 2 (size 2) -> c1
    const p2 = await api<PaginatedShortlistResponse>(
      '/api/v1/employer/shortlist/?page=2&page_size=2',
      { token: freshEmployer.token },
    );
    expect(p2.status).toBe(200);
    expect(p2.data.results.map((r) => r.id)).toEqual([c1.userId]);

    // Invalid pagination params -> 400
    expect(
      (await api('/api/v1/employer/shortlist/?page=0', { token: freshEmployer.token })).status,
    ).toBe(400);
    expect(
      (await api('/api/v1/employer/shortlist/?page_size=51', { token: freshEmployer.token }))
        .status,
    ).toBe(400);

    // Privacy check: no email, passwordHash, answers, or reviewer info
    const serialized = JSON.stringify([p1.data, p2.data]);
    expect(serialized).not.toContain('email');
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('shortlist_p1_');
    expect(serialized).not.toContain('shortlist_p3_');
    expect(serialized).not.toContain('responses_snapshot');
    expect(serialized).not.toContain('correct_option_id');
    expect(serialized).not.toContain('reviewer_id');
    expect(serialized).not.toContain('reviewer_name');
    expect(serialized).not.toContain('reviewer_email');
  });
});
