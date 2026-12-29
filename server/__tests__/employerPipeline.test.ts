import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { store, type HiringStage } from '../store.ts';

interface AuthPayload {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface PipelineRecordItem {
  id: string;
  employer_id: string;
  candidate_id: string;
  stage: HiringStage;
  decision: string | null;
  decision_reason: string | null;
  decision_at: string | null;
  is_shortlisted?: boolean;
  notes_count?: number;
  candidate_summary?: {
    id: string;
    first_name: string;
    last_name: string;
  };
}

interface PaginatedPipelineResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: PipelineRecordItem[];
}

interface RecruiterNoteRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface AuditRecord {
  id: string;
  pipeline_id: string;
  from_stage: HiringStage | null;
  to_stage: HiringStage;
  decision: string | null;
  decision_reason: string | null;
  recorded_at: string;
}

describe('Employer Hiring Pipeline & Recruiter Notes API (E2 + E2.1 Integrity)', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let adminId = '';
  let employerAToken = '';
  let employerAId = '';
  let employerBToken = '';
  let employerBId = '';
  let candidateToken = '';
  let candidateId = '';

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

  async function createShortlistedCandidate(firstName: string, lastName: string, empToken = employerAToken) {
    const cand = await registerUser(
      `cand_${firstName.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@skilltojob.test`,
      'CANDIDATE',
      firstName,
      lastName,
    );
    const shortRes = await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'POST',
      token: empToken,
    });
    expect(shortRes.status).toBe(201);
    return cand;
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
    adminId = adminAuth.userId;

    const empAAuth = await login('employer@skilltojob.dev');
    employerAToken = empAAuth.token;
    employerAId = empAAuth.userId;

    const empBAuth = await registerUser(
      `employer_b_pipe_${Date.now()}@skilltojob.test`,
      'EMPLOYER',
      'Ada',
      'Lovelace',
    );
    employerBToken = empBAuth.token;
    employerBId = empBAuth.userId;

    const candAuth = await registerUser(
      `candidate_pipe_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'Grace',
      'Hopper',
    );
    candidateToken = candAuth.token;
    candidateId = candAuth.userId;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('1. enforces shortlist-only pipeline creation: GET detail, PATCH stage, and POST/GET notes/history return 404 and never create pipeline records', async () => {
    const unshortlisted = await registerUser(
      `unshortlisted_${Date.now()}@skilltojob.test`,
      'CANDIDATE',
      'NoPipeline',
      'Candidate',
    );

    const initialCount = store.employerPipelines.size;

    // GET detail must return 404 and never create
    const getDetail = await api(`/api/v1/employer/pipeline/${unshortlisted.userId}/`, {
      token: employerAToken,
    });
    expect(getDetail.status).toBe(404);
    expect(store.employerPipelines.size).toBe(initialCount);

    // PATCH stage must return 404 and never create
    const patchStage = await api(`/api/v1/employer/pipeline/${unshortlisted.userId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'SCREENING' }),
    });
    expect(patchStage.status).toBe(404);
    expect(store.employerPipelines.size).toBe(initialCount);

    // POST note must return 404 and never create
    const postNote = await api(`/api/v1/employer/pipeline/${unshortlisted.userId}/notes/`, {
      method: 'POST',
      token: employerAToken,
      body: JSON.stringify({ content: 'Should not create pipeline' }),
    });
    expect(postNote.status).toBe(404);
    expect(store.employerPipelines.size).toBe(initialCount);

    // GET notes & GET history must also return 404
    const getNotes = await api(`/api/v1/employer/pipeline/${unshortlisted.userId}/notes/`, {
      token: employerAToken,
    });
    expect(getNotes.status).toBe(404);

    const getHistory = await api(`/api/v1/employer/pipeline/${unshortlisted.userId}/history/`, {
      token: employerAToken,
    });
    expect(getHistory.status).toBe(404);
    expect(store.employerPipelines.size).toBe(initialCount);
  });

  it('2. automatically creates a pipeline record in SHORTLISTED stage on shortlist and supports filtering', async () => {
    const shortRes = await api(`/api/v1/employer/shortlist/${candidateId}/`, {
      method: 'POST',
      token: employerAToken,
    });
    expect(shortRes.status).toBe(201);

    const pipeRes = await api<PaginatedPipelineResponse>(
      '/api/v1/employer/pipeline/?stage=SHORTLISTED&q=Grace',
      { token: employerAToken },
    );
    expect(pipeRes.status).toBe(200);
    const item = pipeRes.data.results.find((r) => r.candidate_id === candidateId);
    expect(item).toBeDefined();
    expect(item?.stage).toBe('SHORTLISTED');
    expect(item?.employer_id).toBe(employerAId);
    expect(item?.is_shortlisted).toBe(true);
  });

  it('3. enforces all valid stage transitions (full HIRED path and REJECTED branches) and records audit history', async () => {
    // Path 1: SHORTLISTED -> SCREENING -> INTERVIEW -> OFFER -> HIRED
    const s1 = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({
        stage: 'SCREENING',
        decision_reason: 'Passed initial review',
      }),
    });
    expect(s1.status).toBe(200);
    expect(s1.data.stage).toBe('SCREENING');

    // Duplicate same-stage request on non-terminal stage does not create duplicate audit event
    const dupRes = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'SCREENING' }),
    });
    expect(dupRes.status).toBe(200);

    const s2 = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'INTERVIEW', decision_reason: 'Panel scheduled' }),
    });
    expect(s2.status).toBe(200);
    expect(s2.data.stage).toBe('INTERVIEW');

    const s3 = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'OFFER', decision_reason: 'Extending formal offer' }),
    });
    expect(s3.status).toBe(200);
    expect(s3.data.stage).toBe('OFFER');

    const s4 = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({
        stage: 'HIRED',
        decision: 'HIRED',
        decision_reason: 'Offer accepted!',
      }),
    });
    expect(s4.status).toBe(200);
    expect(s4.data.stage).toBe('HIRED');
    expect(s4.data.decision).toBe('HIRED');
    expect(s4.data.decision_at).toBeTruthy();

    const historyRes = await api<{ count: number; results: AuditRecord[] }>(
      `/api/v1/employer/pipeline/${candidateId}/history/`,
      { token: employerAToken },
    );
    expect(historyRes.status).toBe(200);
    // Exact 5 transitions: null->SHORTLISTED, SHORTLISTED->SCREENING, SCREENING->INTERVIEW, INTERVIEW->OFFER, OFFER->HIRED (no duplicate from SCREENING->SCREENING)
    expect(historyRes.data.count).toBe(5);
    expect(historyRes.data.results.map((a) => `${a.from_stage ?? 'INIT'}->${a.to_stage}`)).toEqual([
      'OFFER->HIRED',
      'INTERVIEW->OFFER',
      'SCREENING->INTERVIEW',
      'SHORTLISTED->SCREENING',
      'INIT->SHORTLISTED',
    ]);

    // Path 2: REJECTED from each non-terminal stage
    for (const startStage of ['SHORTLISTED', 'SCREENING', 'INTERVIEW', 'OFFER'] as const) {
      const c = await createShortlistedCandidate('RejectTest', startStage);
      const steps: HiringStage[] = [];
      if (startStage === 'SCREENING') steps.push('SCREENING');
      if (startStage === 'INTERVIEW') steps.push('SCREENING', 'INTERVIEW');
      if (startStage === 'OFFER') steps.push('SCREENING', 'INTERVIEW', 'OFFER');

      for (const st of steps) {
        const res = await api(`/api/v1/employer/pipeline/${c.userId}/stage/`, {
          method: 'PATCH',
          token: employerAToken,
          body: JSON.stringify({ stage: st }),
        });
        expect(res.status).toBe(200);
      }

      const rej = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${c.userId}/stage/`, {
        method: 'PATCH',
        token: employerAToken,
        body: JSON.stringify({ stage: 'REJECTED', decision: 'REJECTED', decision_reason: `Rejected at ${startStage}` }),
      });
      expect(rej.status).toBe(200);
      expect(rej.data.stage).toBe('REJECTED');
      expect(rej.data.decision).toBe('REJECTED');
    }
  });

  it('4. rejects all invalid stage transitions, direct SHORTLISTED->HIRED, contradictory decisions, and terminal-state mutations', async () => {
    // Test invalid transitions from every non-terminal stage
    const invalidMatrix: Array<{
      setupSteps: HiringStage[];
      current: HiringStage;
      disallowed: HiringStage[];
    }> = [
      {
        setupSteps: [],
        current: 'SHORTLISTED',
        disallowed: ['INTERVIEW', 'OFFER', 'HIRED'],
      },
      {
        setupSteps: ['SCREENING'],
        current: 'SCREENING',
        disallowed: ['SHORTLISTED', 'OFFER', 'HIRED'],
      },
      {
        setupSteps: ['SCREENING', 'INTERVIEW'],
        current: 'INTERVIEW',
        disallowed: ['SHORTLISTED', 'SCREENING', 'HIRED'],
      },
      {
        setupSteps: ['SCREENING', 'INTERVIEW', 'OFFER'],
        current: 'OFFER',
        disallowed: ['SHORTLISTED', 'SCREENING', 'INTERVIEW'],
      },
    ];

    for (const row of invalidMatrix) {
      const cand = await createShortlistedCandidate('InvalidTrans', row.current);
      for (const step of row.setupSteps) {
        expect(
          (
            await api(`/api/v1/employer/pipeline/${cand.userId}/stage/`, {
              method: 'PATCH',
              token: employerAToken,
              body: JSON.stringify({ stage: step }),
            })
          ).status,
        ).toBe(200);
      }

      for (const badTarget of row.disallowed) {
        const res = await api(`/api/v1/employer/pipeline/${cand.userId}/stage/`, {
          method: 'PATCH',
          token: employerAToken,
          body: JSON.stringify({ stage: badTarget }),
        });
        expect(res.status).toBe(400);
      }

      // Verify state & audit history unchanged
      const detail = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${cand.userId}/`, {
        token: employerAToken,
      });
      expect(detail.data.stage).toBe(row.current);
      expect(detail.data.decision).toBeNull();
    }

    // Contradictory decision checks
    const contraCand = await createShortlistedCandidate('Contra', 'Check');
    await api(`/api/v1/employer/pipeline/${contraCand.userId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'SCREENING' }),
    });
    expect(
      (
        await api(`/api/v1/employer/pipeline/${contraCand.userId}/stage/`, {
          method: 'PATCH',
          token: employerAToken,
          body: JSON.stringify({ stage: 'INTERVIEW', decision: 'HIRED' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${contraCand.userId}/stage/`, {
          method: 'PATCH',
          token: employerAToken,
          body: JSON.stringify({ stage: 'REJECTED', decision: 'HIRED' }),
        })
      ).status,
    ).toBe(400);
    await api(`/api/v1/employer/pipeline/${contraCand.userId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'INTERVIEW' }),
    });
    await api(`/api/v1/employer/pipeline/${contraCand.userId}/stage/`, {
      method: 'PATCH',
      token: employerAToken,
      body: JSON.stringify({ stage: 'OFFER' }),
    });
    expect(
      (
        await api(`/api/v1/employer/pipeline/${contraCand.userId}/stage/`, {
          method: 'PATCH',
          token: employerAToken,
          body: JSON.stringify({ stage: 'HIRED', decision: 'REJECTED' }),
        })
      ).status,
    ).toBe(400);

    // Terminal state enforcement (both HIRED and REJECTED)
    const hiredBefore = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/`, {
      token: employerAToken,
    });
    const historyBefore = await api<{ count: number; results: AuditRecord[] }>(
      `/api/v1/employer/pipeline/${candidateId}/history/`,
      { token: employerAToken },
    );
    for (const target of ['SHORTLISTED', 'SCREENING', 'INTERVIEW', 'OFFER', 'REJECTED', 'HIRED'] as const) {
      const failRes = await api<{ detail: string }>(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
        method: 'PATCH',
        token: employerAToken,
        body: JSON.stringify({ stage: target, decision_reason: 'Attempt overwrite' }),
      });
      expect(failRes.status).toBe(400);
      expect(failRes.data.detail).toContain('terminal decision');
    }
    const hiredAfter = await api<PipelineRecordItem>(`/api/v1/employer/pipeline/${candidateId}/`, {
      token: employerAToken,
    });
    const historyAfter = await api<{ count: number; results: AuditRecord[] }>(
      `/api/v1/employer/pipeline/${candidateId}/history/`,
      { token: employerAToken },
    );
    expect(hiredAfter.data.stage).toBe(hiredBefore.data.stage);
    expect(hiredAfter.data.decision).toBe(hiredBefore.data.decision);
    expect(hiredAfter.data.decision_reason).toBe(hiredBefore.data.decision_reason);
    expect(historyAfter.data.count).toBe(historyBefore.data.count);
  });

  it('5. enforces strict employer isolation and note ownership + candidate ID matching for notes CRUD', async () => {
    const cand1 = await createShortlistedCandidate('NoteCandOne', 'Owner');
    const cand2 = await createShortlistedCandidate('NoteCandTwo', 'Other');

    // Employer A creates a note on cand1
    const createNoteRes = await api<RecruiterNoteRecord>(
      `/api/v1/employer/pipeline/${cand1.userId}/notes/`,
      {
        method: 'POST',
        token: employerAToken,
        body: JSON.stringify({ content: 'Private note on candidate 1' }),
      },
    );
    expect(createNoteRes.status).toBe(201);
    const noteId = createNoteRes.data.id;

    // Employer A cannot PATCH or DELETE cand1's note using cand2's ID in route -> 404
    const mismatchPatch = await api(
      `/api/v1/employer/pipeline/${cand2.userId}/notes/${noteId}/`,
      {
        method: 'PATCH',
        token: employerAToken,
        body: JSON.stringify({ content: 'Tampered via wrong candidate' }),
      },
    );
    expect(mismatchPatch.status).toBe(404);

    const mismatchDelete = await api(
      `/api/v1/employer/pipeline/${cand2.userId}/notes/${noteId}/`,
      {
        method: 'DELETE',
        token: employerAToken,
      },
    );
    expect(mismatchDelete.status).toBe(404);

    // Employer B has not shortlisted cand1 -> cannot access pipeline, stage, history, or notes -> 404
    expect((await api(`/api/v1/employer/pipeline/${cand1.userId}/`, { token: employerBToken })).status).toBe(404);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${cand1.userId}/stage/`, {
          method: 'PATCH',
          token: employerBToken,
          body: JSON.stringify({ stage: 'SCREENING' }),
        })
      ).status,
    ).toBe(404);
    expect(
      (await api(`/api/v1/employer/pipeline/${cand1.userId}/history/`, { token: employerBToken })).status,
    ).toBe(404);
    expect(
      (await api(`/api/v1/employer/pipeline/${cand1.userId}/notes/`, { token: employerBToken })).status,
    ).toBe(404);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${cand1.userId}/notes/${noteId}/`, {
          method: 'PATCH',
          token: employerBToken,
          body: JSON.stringify({ content: 'Employer B hijack' }),
        })
      ).status,
    ).toBe(404);

    // Even if Employer B ALSO shortlists cand1, Employer B still cannot see, modify, or delete Employer A's note
    expect(
      (
        await api(`/api/v1/employer/shortlist/${cand1.userId}/`, {
          method: 'POST',
          token: employerBToken,
        })
      ).status,
    ).toBe(201);

    const notesB = await api<{ count: number; results: RecruiterNoteRecord[] }>(
      `/api/v1/employer/pipeline/${cand1.userId}/notes/`,
      { token: employerBToken },
    );
    expect(notesB.status).toBe(200);
    expect(notesB.data.count).toBe(0);

    expect(
      (
        await api(`/api/v1/employer/pipeline/${cand1.userId}/notes/${noteId}/`, {
          method: 'PATCH',
          token: employerBToken,
          body: JSON.stringify({ content: 'Cross-employer edit' }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${cand1.userId}/notes/${noteId}/`, {
          method: 'DELETE',
          token: employerBToken,
        })
      ).status,
    ).toBe(404);

    // Employer A can still list, update, and delete their own note with matching candidate ID
    const listA = await api<{ count: number; results: RecruiterNoteRecord[] }>(
      `/api/v1/employer/pipeline/${cand1.userId}/notes/`,
      { token: employerAToken },
    );
    expect(listA.status).toBe(200);
    expect(listA.data.results[0].content).toBe('Private note on candidate 1');

    const updateA = await api<RecruiterNoteRecord>(
      `/api/v1/employer/pipeline/${cand1.userId}/notes/${noteId}/`,
      {
        method: 'PATCH',
        token: employerAToken,
        body: JSON.stringify({ content: 'Updated private note' }),
      },
    );
    expect(updateA.status).toBe(200);
    expect(updateA.data.content).toBe('Updated private note');

    const delA = await api(
      `/api/v1/employer/pipeline/${cand1.userId}/notes/${noteId}/`,
      {
        method: 'DELETE',
        token: employerAToken,
      },
    );
    expect(delA.status).toBe(204);
  });

  it('6. preserves historical pipeline, notes, and audit trail after shortlist removal and preserves them on re-shortlist', async () => {
    const cand = await createShortlistedCandidate('HistoryPreserved', 'Candidate');

    // Move to SCREENING and add a note
    expect(
      (
        await api(`/api/v1/employer/pipeline/${cand.userId}/stage/`, {
          method: 'PATCH',
          token: employerAToken,
          body: JSON.stringify({ stage: 'SCREENING', decision_reason: 'Initial screen passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${cand.userId}/notes/`, {
          method: 'POST',
          token: employerAToken,
          body: JSON.stringify({ content: 'Keep this note across unshortlist' }),
        })
      ).status,
    ).toBe(201);

    // Remove from shortlist
    const delShort = await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'DELETE',
      token: employerAToken,
    });
    expect(delShort.status).toBe(204);

    // Pipeline detail, history, and notes remain preserved with is_shortlisted=false
    const detailAfterRemove = await api<PipelineRecordItem>(
      `/api/v1/employer/pipeline/${cand.userId}/`,
      { token: employerAToken },
    );
    expect(detailAfterRemove.status).toBe(200);
    expect(detailAfterRemove.data.stage).toBe('SCREENING');
    expect(detailAfterRemove.data.is_shortlisted).toBe(false);
    expect(detailAfterRemove.data.notes_count).toBe(1);

    const historyAfterRemove = await api<{ count: number; results: AuditRecord[] }>(
      `/api/v1/employer/pipeline/${cand.userId}/history/`,
      { token: employerAToken },
    );
    expect(historyAfterRemove.status).toBe(200);
    expect(historyAfterRemove.data.count).toBe(2);

    // Re-shortlist candidate: reuses historical pipeline record without resetting stage or duplicating audits
    const reshortlist = await api(`/api/v1/employer/shortlist/${cand.userId}/`, {
      method: 'POST',
      token: employerAToken,
    });
    expect(reshortlist.status).toBe(201);

    const detailAfterReshortlist = await api<PipelineRecordItem>(
      `/api/v1/employer/pipeline/${cand.userId}/`,
      { token: employerAToken },
    );
    expect(detailAfterReshortlist.status).toBe(200);
    expect(detailAfterReshortlist.data.id).toBe(detailAfterRemove.data.id);
    expect(detailAfterReshortlist.data.stage).toBe('SCREENING');
    expect(detailAfterReshortlist.data.is_shortlisted).toBe(true);
    expect(detailAfterReshortlist.data.notes_count).toBe(1);

    const historyAfterReshortlist = await api<{ count: number; results: AuditRecord[] }>(
      `/api/v1/employer/pipeline/${cand.userId}/history/`,
      { token: employerAToken },
    );
    expect(historyAfterReshortlist.data.count).toBe(2);
  });

  it('7. hides inactive, non-candidate, nonexistent, and PRIVATE candidate profiles across all pipeline & note endpoints without leaking PII', async () => {
    const privCand = await createShortlistedCandidate('Priv', 'Profile');
    const inactCand = await createShortlistedCandidate('Inact', 'Account');

    // Make privCand PRIVATE and inactCand inactive
    await api('/api/v1/candidate/profile/', {
      method: 'PATCH',
      token: privCand.token,
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    store.users.get(inactCand.userId)!.is_active = false;

    const ineligibleTargets = [
      privCand.userId,
      inactCand.userId,
      employerBId, // non-candidate (EMPLOYER)
      adminId, // non-candidate (ADMIN)
      'nonexistent-candidate-id',
    ];

    for (const targetId of ineligibleTargets) {
      expect(
        (await api(`/api/v1/employer/pipeline/${targetId}/`, { token: employerAToken })).status,
      ).toBe(404);
      expect(
        (
          await api(`/api/v1/employer/pipeline/${targetId}/stage/`, {
            method: 'PATCH',
            token: employerAToken,
            body: JSON.stringify({ stage: 'SCREENING' }),
          })
        ).status,
      ).toBe(404);
      expect(
        (await api(`/api/v1/employer/pipeline/${targetId}/history/`, { token: employerAToken }))
          .status,
      ).toBe(404);
      expect(
        (await api(`/api/v1/employer/pipeline/${targetId}/notes/`, { token: employerAToken }))
          .status,
      ).toBe(404);
      expect(
        (
          await api(`/api/v1/employer/pipeline/${targetId}/notes/`, {
            method: 'POST',
            token: employerAToken,
            body: JSON.stringify({ content: 'Blocked note' }),
          })
        ).status,
      ).toBe(404);
    }

    // Pipeline list must exclude PRIVATE & inactive candidates and never leak email/password
    const listRes = await api<PaginatedPipelineResponse>(
      '/api/v1/employer/pipeline/?page=1&page_size=50',
      { token: employerAToken },
    );
    expect(listRes.status).toBe(200);
    const listedIds = listRes.data.results.map((r) => r.candidate_id);
    expect(listedIds).not.toContain(privCand.userId);
    expect(listedIds).not.toContain(inactCand.userId);

    const serialized = JSON.stringify(listRes.data);
    expect(serialized).not.toContain('email');
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('Priv');
    expect(serialized).not.toContain('Inact');
  });

  it('8. rejects unauthenticated (401) and CANDIDATE/ADMIN (403) requests across pipeline endpoints', async () => {
    expect((await api('/api/v1/employer/pipeline/')).status).toBe(401);
    expect((await api(`/api/v1/employer/pipeline/${candidateId}/`)).status).toBe(401);
    expect((await api('/api/v1/employer/pipeline/', { token: candidateToken })).status).toBe(403);
    expect((await api('/api/v1/employer/pipeline/', { token: adminToken })).status).toBe(403);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${candidateId}/stage/`, {
          method: 'PATCH',
          token: candidateToken,
          body: JSON.stringify({ stage: 'SCREENING' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(`/api/v1/employer/pipeline/${candidateId}/notes/`, {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({ content: 'Admin blocked' }),
        })
      ).status,
    ).toBe(403);
  });
});
