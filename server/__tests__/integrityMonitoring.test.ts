import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import { clearStore, seedInitialData, store } from '../store.ts';

interface AuthResponse {
  user: { id: string; email: string; role: string };
  tokens: { access: string; refresh: string };
}

interface IntegrityEventDto {
  id: string;
  attempt_id: string;
  category: 'BROWSER' | 'CAMERA';
  event_type: string;
  recorded_at: string;
  metadata: Record<string, unknown>;
  trust_level: string;
}

describe('Phase 1 — Assessment Integrity Monitoring API', () => {
  let server: Server;
  let baseUrl = '';
  let candidateToken = '';
  let otherCandidateToken = '';
  let adminToken = '';
  let employerToken = '';

  const SEEDED_ASSESSMENT_ID = '44444444-4444-4444-8444-444444444401';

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

    const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const text = await res.text();
    return {
      status: res.status,
      data: (text ? JSON.parse(text) : null) as T,
    };
  }

  async function login(email: string): Promise<string> {
    const res = await api<AuthResponse>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function startAttempt(token: string, assessmentId = SEEDED_ASSESSMENT_ID): Promise<string> {
    const res = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token,
    });
    expect(res.status).toBe(201);
    return res.data.id;
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(async () => {
    clearStore();
    seedInitialData({ NODE_ENV: 'test', SEED_DEMO_DATA: 'true' });

    candidateToken = await login('candidate@skilltojob.dev');
    employerToken = await login('employer@skilltojob.dev');
    adminToken = await login('admin@skilltojob.dev');

    const registered = await api<AuthResponse>('/api/v1/auth/register/', {
      method: 'POST',
      body: JSON.stringify({
        email: 'second.candidate@skilltojob.dev',
        password: 'StrongPassword99!',
        first_name: 'Second',
        last_name: 'Candidate',
        role: 'CANDIDATE',
      }),
    });
    expect(registered.status).toBe(201);
    otherCandidateToken = registered.data.tokens.access;
  });

  it('requires authentication and candidate ownership of the target attempt', async () => {
    const attemptId = await startAttempt(candidateToken);

    const unauth = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        body: JSON.stringify({ event_type: 'TAB_HIDDEN' }),
      },
    );
    expect(unauth.status).toBe(401);

    const employerRes = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: employerToken,
        body: JSON.stringify({ event_type: 'TAB_HIDDEN' }),
      },
    );
    expect(employerRes.status).toBe(403);

    const adminRes = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ event_type: 'TAB_HIDDEN' }),
      },
    );
    expect(adminRes.status).toBe(403);

    const otherCandidateRes = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: otherCandidateToken,
        body: JSON.stringify({ event_type: 'TAB_HIDDEN' }),
      },
    );
    expect(otherCandidateRes.status).toBe(404);
    expect(store.integrityEvents.size).toBe(0);
  });

  it('records valid browser and camera events with authoritative server timestamps and observation trust level', async () => {
    const attemptId = await startAttempt(candidateToken);

    const beforeMs = Date.now();
    const browserRes = await api<IntegrityEventDto>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          event_type: 'TAB_VISIBLE',
          category: 'BROWSER',
          metadata: { duration_ms: 4250 },
        }),
      },
    );
    const afterMs = Date.now();

    expect(browserRes.status).toBe(201);
    expect(browserRes.data.attempt_id).toBe(attemptId);
    expect(browserRes.data.category).toBe('BROWSER');
    expect(browserRes.data.event_type).toBe('TAB_VISIBLE');
    expect(browserRes.data.metadata).toEqual({ duration_ms: 4250 });
    expect(browserRes.data.trust_level).toBe('CLIENT_OBSERVATION');

    const recordedMs = Date.parse(browserRes.data.recorded_at);
    expect(recordedMs).toBeGreaterThanOrEqual(beforeMs - 1000);
    expect(recordedMs).toBeLessThanOrEqual(afterMs + 1000);

    const cameraRes = await api<IntegrityEventDto>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          event_type: 'MULTIPLE_FACES_DETECTED',
          metadata: {
            face_count: 2,
            confidence: 0.9123,
            detector_backend: 'mediapipe',
          },
        }),
      },
    );

    expect(cameraRes.status).toBe(201);
    expect(cameraRes.data.category).toBe('CAMERA');
    expect(cameraRes.data.metadata).toEqual({
      face_count: 2,
      confidence: 0.9123,
      detector_backend: 'mediapipe',
    });
    expect(store.integrityEvents.size).toBe(2);
  });

  it('rejects invalid event types, category mismatches, image/disallowed metadata, and oversized payloads', async () => {
    const attemptId = await startAttempt(candidateToken);

    const invalidType = await api<{ event_type: string[] }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ event_type: 'SCREENSHOT_TAKEN' }),
      },
    );
    expect(invalidType.status).toBe(400);

    const categoryMismatch = await api<{ category: string[] }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ event_type: 'TAB_HIDDEN', category: 'CAMERA' }),
      },
    );
    expect(categoryMismatch.status).toBe(400);

    const unknownMetadataKey = await api<{ metadata: string[] }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          event_type: 'FACE_DETECTED',
          metadata: { frame_data: 'abc' },
        }),
      },
    );
    expect(unknownMetadataKey.status).toBe(400);

    const base64ImageReason = await api<{ metadata: string[] }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          event_type: 'CAMERA_DISCONNECTED',
          metadata: { reason: 'data:image/png;base64,iVBORw0KGgo=' },
        }),
      },
    );
    expect(base64ImageReason.status).toBe(400);

    const invalidConfidence = await api<{ metadata: string[] }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          event_type: 'FACE_DETECTED',
          metadata: { confidence: 1.5 },
        }),
      },
    );
    expect(invalidConfidence.status).toBe(400);

    const oversized = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({
          event_type: 'TAB_HIDDEN',
          metadata: { reason: 'x'.repeat(5000) },
        }),
      },
    );
    expect(oversized.status).toBe(413);
    expect(store.integrityEvents.size).toBe(0);
  });

  it('blocks integrity events after an attempt has been submitted or has expired', async () => {
    const attemptId = await startAttempt(candidateToken);

    const submitRes = await api(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: candidateToken,
    });
    expect(submitRes.status).toBe(201);

    const postSubmitEvent = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ event_type: 'TAB_HIDDEN' }),
      },
    );
    expect(postSubmitEvent.status).toBe(400);
    expect(postSubmitEvent.data.detail).toContain('submitted');

    const secondAttemptId = await startAttempt(candidateToken);
    const attemptRecord = store.attempts.get(secondAttemptId)!;
    attemptRecord.expires_at = new Date(Date.now() - 5000).toISOString();

    const expiredEvent = await api<{ detail: string }>(
      `/api/v1/attempts/${secondAttemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ event_type: 'WINDOW_BLUR' }),
      },
    );
    expect(expiredEvent.status).toBe(400);
    expect(expiredEvent.data.detail).toContain('expired');
  });

  it('enforces per-attempt event frequency rate limits', async () => {
    const attemptId = await startAttempt(candidateToken);

    for (let i = 0; i < 30; i += 1) {
      const res = await api<IntegrityEventDto>(
        `/api/v1/attempts/${attemptId}/integrity-events/`,
        {
          method: 'POST',
          token: candidateToken,
          body: JSON.stringify({ event_type: i % 2 === 0 ? 'TAB_HIDDEN' : 'TAB_VISIBLE' }),
        },
      );
      expect(res.status).toBe(201);
    }

    const rateLimited = await api<{ detail: string }>(
      `/api/v1/attempts/${attemptId}/integrity-events/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ event_type: 'TAB_HIDDEN' }),
      },
    );
    expect(rateLimited.status).toBe(429);
    expect(store.integrityEvents.size).toBe(30);
  });
});

describe('Phase 2 — Assessment Camera Policy Enforcement API', () => {
  let server: Server;
  let baseUrl = '';
  let candidateToken = '';
  let adminToken = '';

  const SEEDED_ASSESSMENT_ID = '44444444-4444-4444-8444-444444444401';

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

    const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const text = await res.text();
    return {
      status: res.status,
      data: (text ? JSON.parse(text) : null) as T,
    };
  }

  async function login(email: string): Promise<string> {
    const res = await api<{ tokens: { access: string } }>('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    expect(res.status).toBe(200);
    return res.data.tokens.access;
  }

  async function createRequiredAssessment(): Promise<{ assessmentId: string; taskId: string }> {
    const skillId = Array.from(store.skills.values())[0].id;
    const createRes = await api<{ id: string; camera_policy: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Proctored Systems Check',
        description: 'Requires browser camera monitoring before attempt start.',
        skill_ids: [skillId],
        difficulty: 'INTERMEDIATE',
        duration_minutes: 30,
        max_attempts: 2,
        passing_score: 70,
        camera_policy: 'REQUIRED',
      }),
    });
    expect(createRes.status).toBe(201);
    expect(createRes.data.camera_policy).toBe('REQUIRED');

    const taskRes = await api<{ id: string }>(
      `/api/v1/admin/assessments/${createRes.data.id}/tasks/`,
      {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          title: 'Architecture Rationale',
          prompt: 'Describe an idempotent API design.',
          task_type: 'SHORT_ANSWER',
          order: 1,
          points: 20,
        }),
      },
    );
    expect(taskRes.status).toBe(201);

    const pubRes = await api<{ status: string }>(
      `/api/v1/admin/assessments/${createRes.data.id}/publish/`,
      {
        method: 'POST',
        token: adminToken,
      },
    );
    expect(pubRes.status).toBe(200);

    return { assessmentId: createRes.data.id, taskId: taskRes.data.id };
  }

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(async () => {
    clearStore();
    seedInitialData({ NODE_ENV: 'test', SEED_DEMO_DATA: 'true' });
    candidateToken = await login('candidate@skilltojob.dev');
    adminToken = await login('admin@skilltojob.dev');
  });

  it('defaults seeded and legacy missing-policy assessments safely to OPTIONAL', async () => {
    const seeded = store.assessments.get(SEEDED_ASSESSMENT_ID)!;
    // Simulate a legacy stored record created before camera_policy existed
    delete seeded.camera_policy;

    const candidateDetail = await api<{ camera_policy: string }>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/`,
      { method: 'GET', token: candidateToken },
    );
    expect(candidateDetail.status).toBe(200);
    expect(candidateDetail.data.camera_policy).toBe('OPTIONAL');

    const startRes = await api<{ id: string; assessment_camera_policy: string }>(
      `/api/v1/assessments/${SEEDED_ASSESSMENT_ID}/start/`,
      { method: 'POST', token: candidateToken },
    );
    expect(startRes.status).toBe(201);
    expect(startRes.data.assessment_camera_policy).toBe('OPTIONAL');
  });

  it('validates admin camera_policy authoring and locks changes once attempts exist', async () => {
    const skillId = Array.from(store.skills.values())[0].id;

    const invalidCreate = await api<{ camera_policy: string[] }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Invalid Policy Draft',
        description: 'Should reject unknown camera policy.',
        skill_ids: [skillId],
        camera_policy: 'STRICT_PROCTOR',
      }),
    });
    expect(invalidCreate.status).toBe(400);
    expect(invalidCreate.data.camera_policy[0]).toMatch(/OPTIONAL or REQUIRED/);

    const draftRes = await api<{ id: string; camera_policy: string }>('/api/v1/admin/assessments/', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Configurable Policy Draft',
        description: 'Starts OPTIONAL then updates to REQUIRED.',
        skill_ids: [skillId],
      }),
    });
    expect(draftRes.status).toBe(201);
    expect(draftRes.data.camera_policy).toBe('OPTIONAL');

    const patchRes = await api<{ camera_policy: string }>(
      `/api/v1/admin/assessments/${draftRes.data.id}/`,
      {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ camera_policy: 'REQUIRED' }),
      },
    );
    expect(patchRes.status).toBe(200);
    expect(patchRes.data.camera_policy).toBe('REQUIRED');

    await api(`/api/v1/admin/assessments/${draftRes.data.id}/tasks/`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        title: 'Task 1',
        prompt: 'Explain idempotency.',
        task_type: 'SHORT_ANSWER',
        order: 1,
        points: 10,
      }),
    });
    await api(`/api/v1/admin/assessments/${draftRes.data.id}/publish/`, {
      method: 'POST',
      token: adminToken,
    });

    const started = await api<{ id: string }>(
      `/api/v1/assessments/${draftRes.data.id}/start/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ camera_ready: true }),
      },
    );
    expect(started.status).toBe(201);

    const lockedPatch = await api<{ detail: string }>(
      `/api/v1/admin/assessments/${draftRes.data.id}/`,
      {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ camera_policy: 'OPTIONAL' }),
      },
    );
    expect(lockedPatch.status).toBe(400);
    expect(lockedPatch.data.detail).toMatch(/once candidate attempts exist/i);
  });

  it('requires camera_ready confirmation when starting a REQUIRED camera assessment', async () => {
    const { assessmentId } = await createRequiredAssessment();

    const blockedEmpty = await api<{ detail: string; camera_policy: string }>(
      `/api/v1/assessments/${assessmentId}/start/`,
      {
        method: 'POST',
        token: candidateToken,
      },
    );
    expect(blockedEmpty.status).toBe(400);
    expect(blockedEmpty.data.camera_policy).toBe('REQUIRED');
    expect(blockedEmpty.data.detail).toMatch(/Camera monitoring must be enabled/i);

    const blockedFalse = await api<{ detail: string }>(
      `/api/v1/assessments/${assessmentId}/start/`,
      {
        method: 'POST',
        token: candidateToken,
        body: JSON.stringify({ camera_ready: false }),
      },
    );
    expect(blockedFalse.status).toBe(400);
    expect(store.attempts.size).toBe(0);

    const allowed = await api<{
      id: string;
      assessment_camera_policy: string;
      integrity_review_required: boolean;
    }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({ camera_ready: true }),
    });
    expect(allowed.status).toBe(201);
    expect(allowed.data.assessment_camera_policy).toBe('REQUIRED');
    expect(allowed.data.integrity_review_required).toBe(false);
  });

  it('flags unexpected CAMERA_DISCONNECTED on REQUIRED attempts for review without auto-failing or blocking submission', async () => {
    const { assessmentId, taskId } = await createRequiredAssessment();

    const started = await api<{ id: string }>(`/api/v1/assessments/${assessmentId}/start/`, {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({ camera_ready: true }),
    });
    expect(started.status).toBe(201);
    const attemptId = started.data.id;

    const disconnectRes = await api<{
      id: string;
      event_type: string;
      integrity_review_required: boolean;
    }>(`/api/v1/attempts/${attemptId}/integrity-events/`, {
      method: 'POST',
      token: candidateToken,
      body: JSON.stringify({
        event_type: 'CAMERA_DISCONNECTED',
        category: 'CAMERA',
        metadata: { reason: 'Camera track ended unexpectedly.' },
      }),
    });
    expect(disconnectRes.status).toBe(201);
    expect(disconnectRes.data.integrity_review_required).toBe(true);

    const fetchedAttempt = await api<{
      status: string;
      integrity_review_required: boolean;
      camera_interrupted_at: string | null;
    }>(`/api/v1/attempts/${attemptId}/`, {
      method: 'GET',
      token: candidateToken,
    });
    expect(fetchedAttempt.status).toBe(200);
    expect(fetchedAttempt.data.status).toBe('IN_PROGRESS');
    expect(fetchedAttempt.data.integrity_review_required).toBe(true);
    expect(fetchedAttempt.data.camera_interrupted_at).not.toBeNull();

    // Candidate can still save response and submit normally
    const saveRes = await api(`/api/v1/attempts/${attemptId}/responses/`, {
      method: 'PUT',
      token: candidateToken,
      body: JSON.stringify({
        task_id: taskId,
        response_text: 'Use an idempotency key stored transactionally.',
      }),
    });
    expect(saveRes.status).toBe(200);

    const submitRes = await api<{ status: string }>(`/api/v1/attempts/${attemptId}/submit/`, {
      method: 'POST',
      token: candidateToken,
    });
    expect(submitRes.status).toBe(201);
    expect(submitRes.data.status).toBe('PENDING_EVALUATION');
  });
});
