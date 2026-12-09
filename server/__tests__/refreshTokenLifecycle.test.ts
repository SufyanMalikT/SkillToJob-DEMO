import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  issueTokens,
  requireAuth,
  type AuthenticatedRequest,
  type JwtPayload,
} from '../auth.ts';
import { getAuthConfig, resetAuthConfigForTesting } from '../config.ts';
import {
  clearStore,
  findUserByEmail,
  pruneExpiredRevocations,
  seedInitialData,
  store,
} from '../store.ts';

interface AuthTokens {
  access: string;
  refresh: string;
}

interface LoginResponse {
  user: {
    id: string;
    email: string;
    role: string;
  };
  tokens: AuthTokens;
}

function decodeJwtPayload(token: string): JwtPayload {
  const decoded = jwt.decode(token);
  if (!decoded || typeof decoded !== 'object') {
    throw new Error('Failed to decode JWT payload.');
  }
  return decoded as JwtPayload;
}

describe('Phase 4.7.3.2B.2 — Refresh Token Lifecycle Security', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(() => {
    vi.useRealTimers();
    resetAuthConfigForTesting();
    clearStore();
    seedInitialData({ NODE_ENV: 'test' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function api<T = unknown>(
    path: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
    } = {},
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const raw = await res.text();
    const data = (raw ? JSON.parse(raw) : null) as T;
    return { status: res.status, data };
  }

  async function loginAs(email: string, password = 'Password123!'): Promise<LoginResponse> {
    const res = await api<LoginResponse>('/api/v1/auth/login/', {
      method: 'POST',
      body: { email, password },
    });
    expect(res.status).toBe(200);
    return res.data;
  }

  it('1. Successful login initializes a token family', async () => {
    const login = await loginAs('candidate@skilltojob.dev');
    const accessPayload = decodeJwtPayload(login.tokens.access);
    const refreshPayload = decodeJwtPayload(login.tokens.refresh);

    expect(accessPayload.family_id).toBeDefined();
    expect(refreshPayload.family_id).toBe(accessPayload.family_id);

    const family = store.tokenFamilies.get(accessPayload.family_id);
    expect(family).toBeDefined();
    expect(family!.userId).toBe(login.user.id);
    expect(family!.currentRefreshJti).toBe(refreshPayload.jti);
    expect(family!.isRevoked).toBe(false);
    expect(family!.expiresAt).toBe(refreshPayload.exp);
  });

  it('2 & 3. Successful refresh preserves the family ID and rotates the refresh JTI', async () => {
    const login = await loginAs('candidate@skilltojob.dev');
    const initialRefresh = decodeJwtPayload(login.tokens.refresh);
    const initialAccess = decodeJwtPayload(login.tokens.access);

    const refreshed = await api<AuthTokens>('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: login.tokens.refresh },
    });
    expect(refreshed.status).toBe(200);

    const nextAccess = decodeJwtPayload(refreshed.data.access);
    const nextRefresh = decodeJwtPayload(refreshed.data.refresh);

    expect(nextAccess.family_id).toBe(initialAccess.family_id);
    expect(nextRefresh.family_id).toBe(initialRefresh.family_id);
    expect(nextRefresh.jti).not.toBe(initialRefresh.jti);
    expect(nextAccess.jti).not.toBe(initialAccess.jti);

    const family = store.tokenFamilies.get(initialRefresh.family_id)!;
    expect(family.currentRefreshJti).toBe(nextRefresh.jti);
    expect(family.isRevoked).toBe(false);

    const rotatedEntry = store.revokedTokenJtis.get(initialRefresh.jti);
    expect(rotatedEntry).toBeDefined();
    expect(rotatedEntry!.reason).toBe('ROTATED');
    expect(rotatedEntry!.familyId).toBe(initialRefresh.family_id);
  });

  it('4. Cross-user logout attempt returns 403 and does not revoke the victim token', async () => {
    const victim = await loginAs('candidate@skilltojob.dev');
    const attacker = await loginAs('employer@skilltojob.dev');

    const victimFamilyId = decodeJwtPayload(victim.tokens.refresh).family_id;
    const victimRefreshJti = decodeJwtPayload(victim.tokens.refresh).jti;
    const attackerFamilyId = decodeJwtPayload(attacker.tokens.refresh).family_id;

    const logoutRes = await api<{ detail: string }>('/api/v1/auth/logout/', {
      method: 'POST',
      token: attacker.tokens.access,
      body: { refresh: victim.tokens.refresh },
    });

    expect(logoutRes.status).toBe(403);
    expect(store.tokenFamilies.get(victimFamilyId)?.isRevoked).toBe(false);
    expect(store.revokedTokenJtis.has(victimRefreshJti)).toBe(false);
    expect(store.tokenFamilies.get(attackerFamilyId)?.isRevoked).toBe(false);

    // Victim can still use access and refresh tokens normally
    expect((await api('/api/v1/auth/me/', { token: victim.tokens.access })).status).toBe(200);
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: victim.tokens.refresh },
        })
      ).status,
    ).toBe(200);
  });

  it('5. Same-user, different-family logout attempt is rejected and leaves both sessions valid', async () => {
    const deviceA = await loginAs('candidate@skilltojob.dev');
    const deviceB = await loginAs('candidate@skilltojob.dev');

    const familyA = decodeJwtPayload(deviceA.tokens.access).family_id;
    const familyB = decodeJwtPayload(deviceB.tokens.refresh).family_id;
    expect(familyA).not.toBe(familyB);

    const logoutRes = await api('/api/v1/auth/logout/', {
      method: 'POST',
      token: deviceA.tokens.access,
      body: { refresh: deviceB.tokens.refresh },
    });

    expect(logoutRes.status).toBe(403);
    expect(store.tokenFamilies.get(familyA)?.isRevoked).toBe(false);
    expect(store.tokenFamilies.get(familyB)?.isRevoked).toBe(false);
    expect(store.revokedTokenJtis.size).toBe(0);

    expect((await api('/api/v1/auth/me/', { token: deviceA.tokens.access })).status).toBe(200);
    expect((await api('/api/v1/auth/me/', { token: deviceB.tokens.access })).status).toBe(200);
  });

  it('6. Stale token_version is rejected on both refresh and logout', async () => {
    const session = await loginAs('candidate@skilltojob.dev');
    const user = findUserByEmail('candidate@skilltojob.dev')!;
    const refreshPayload = decodeJwtPayload(session.tokens.refresh);

    // Simulate user token_version increment (e.g. account deactivation/security reset)
    user.token_version += 1;
    const freshSession = issueTokens(user);
    const freshPayload = decodeJwtPayload(freshSession.access);

    // Stale refresh token rejected on /refresh/
    const refreshRes = await api('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: session.tokens.refresh },
    });
    expect(refreshRes.status).toBe(401);

    // Craft a stale token_version refresh token sharing the active fresh family_id
    const config = getAuthConfig();
    const staleRefreshSameFamily = jwt.sign(
      {
        user_id: user.id,
        token_type: 'refresh',
        jti: randomUUID(),
        family_id: freshPayload.family_id,
        token_version: refreshPayload.token_version,
      },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
        subject: user.id,
        expiresIn: '7d',
      },
    );

    const logoutRes = await api('/api/v1/auth/logout/', {
      method: 'POST',
      token: freshSession.access,
      body: { refresh: staleRefreshSameFamily },
    });
    expect(logoutRes.status).toBe(401);
    // Fresh family remains intact
    expect(store.tokenFamilies.get(freshPayload.family_id)?.isRevoked).toBe(false);
  });

  it('7, 8, 9 & 10. Logout revokes refresh, current access, and older same-family access tokens while preserving independent devices', async () => {
    const deviceA = await loginAs('candidate@skilltojob.dev');
    const deviceB = await loginAs('candidate@skilltojob.dev');
    const user = findUserByEmail('candidate@skilltojob.dev')!;
    const initialTokenVersion = user.token_version;

    // Refresh device A once so we have an older access token (A1) and current access/refresh (A2, R2)
    const rotatedA = await api<AuthTokens>('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: deviceA.tokens.refresh },
    });
    expect(rotatedA.status).toBe(200);

    const oldAccessA1 = deviceA.tokens.access;
    const currentAccessA2 = rotatedA.data.access;
    const currentRefreshA2 = rotatedA.data.refresh;

    const logoutRes = await api<{ detail: string }>('/api/v1/auth/logout/', {
      method: 'POST',
      token: currentAccessA2,
      body: { refresh: currentRefreshA2 },
    });
    expect(logoutRes.status).toBe(200);

    // Ordinary logout must NOT increment user.token_version
    expect(user.token_version).toBe(initialTokenVersion);

    const accessA2Jti = decodeJwtPayload(currentAccessA2).jti;
    const refreshA2Jti = decodeJwtPayload(currentRefreshA2).jti;
    const familyAId = decodeJwtPayload(currentRefreshA2).family_id;

    expect(store.revokedTokenJtis.get(refreshA2Jti)?.reason).toBe('LOGOUT');
    expect(store.revokedTokenJtis.get(accessA2Jti)?.reason).toBe('LOGOUT');
    expect(store.tokenFamilies.get(familyAId)?.isRevoked).toBe(true);

    // 7. Refresh token rejected
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: currentRefreshA2 },
        })
      ).status,
    ).toBe(401);

    // 8. Current access token rejected
    expect((await api('/api/v1/auth/me/', { token: currentAccessA2 })).status).toBe(401);

    // 9. Older access token from same family rejected
    expect((await api('/api/v1/auth/me/', { token: oldAccessA1 })).status).toBe(401);

    // 10. Independent device B remains completely valid
    expect((await api('/api/v1/auth/me/', { token: deviceB.tokens.access })).status).toBe(200);
    const refreshB = await api<AuthTokens>('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: deviceB.tokens.refresh },
    });
    expect(refreshB.status).toBe(200);
  });

  it('11, 12 & 19. Replaying a ROTATED refresh token revokes the family, descendant refresh token, and all family access tokens', async () => {
    const deviceA = await loginAs('candidate@skilltojob.dev');
    const deviceB = await loginAs('candidate@skilltojob.dev');
    const user = findUserByEmail('candidate@skilltojob.dev')!;
    const initialTokenVersion = user.token_version;

    const r1 = deviceA.tokens.refresh;
    const a1 = deviceA.tokens.access;

    const rotated = await api<AuthTokens>('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: r1 },
    });
    expect(rotated.status).toBe(200);

    const r2 = rotated.data.refresh;
    const a2 = rotated.data.access;
    const r2Jti = decodeJwtPayload(r2).jti;
    const familyAId = decodeJwtPayload(r2).family_id;

    // Replay the already-rotated R1 token
    const replayRes = await api('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: r1 },
    });
    expect(replayRes.status).toBe(401);

    // Family A is revoked and R2 is marked FAMILY_REVOKED
    expect(store.tokenFamilies.get(familyAId)?.isRevoked).toBe(true);
    expect(store.revokedTokenJtis.get(r2Jti)?.reason).toBe('FAMILY_REVOKED');
    expect(user.token_version).toBe(initialTokenVersion);

    // 12. Legitimate descendant refresh token R2 now fails
    const r2Attempt = await api('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: r2 },
    });
    expect(r2Attempt.status).toBe(401);

    // 19. Access tokens in revoked family fail requireAuth() (both older A1 and descendant A2)
    expect((await api('/api/v1/auth/me/', { token: a1 })).status).toBe(401);
    expect((await api('/api/v1/auth/me/', { token: a2 })).status).toBe(401);

    // Independent device B is unaffected
    expect((await api('/api/v1/auth/me/', { token: deviceB.tokens.access })).status).toBe(200);
  });

  it('13. Replaying a LOGOUT-revoked token returns 401 and does not revoke other sessions', async () => {
    const deviceA = await loginAs('candidate@skilltojob.dev');
    const deviceB = await loginAs('candidate@skilltojob.dev');

    const logoutRes = await api('/api/v1/auth/logout/', {
      method: 'POST',
      token: deviceA.tokens.access,
      body: { refresh: deviceA.tokens.refresh },
    });
    expect(logoutRes.status).toBe(200);

    // Replay the LOGOUT-revoked refresh token
    const replayLogoutRefresh = await api('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: deviceA.tokens.refresh },
    });
    expect(replayLogoutRefresh.status).toBe(401);

    // Device B remains active and unrevoked
    const deviceBFamilyId = decodeJwtPayload(deviceB.tokens.refresh).family_id;
    expect(store.tokenFamilies.get(deviceBFamilyId)?.isRevoked).toBe(false);
    expect((await api('/api/v1/auth/me/', { token: deviceB.tokens.access })).status).toBe(200);
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: deviceB.tokens.refresh },
        })
      ).status,
    ).toBe(200);
  });

  it('14. Unknown, malformed, and expired tokens are rejected safely without mutating unrelated state', async () => {
    const active = await loginAs('candidate@skilltojob.dev');
    const activeFamilyId = decodeJwtPayload(active.tokens.refresh).family_id;
    const config = getAuthConfig();
    const user = findUserByEmail('candidate@skilltojob.dev')!;

    // Unknown / forged / malformed tokens on /refresh/
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: 'not-a-jwt' },
        })
      ).status,
    ).toBe(401);

    // Valid signature but unknown family_id
    const unknownFamilyRefresh = jwt.sign(
      {
        user_id: user.id,
        token_type: 'refresh',
        jti: randomUUID(),
        family_id: randomUUID(),
        token_version: user.token_version,
      },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
        subject: user.id,
        expiresIn: '7d',
      },
    );
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: unknownFamilyRefresh },
        })
      ).status,
    ).toBe(401);

    // Expired refresh token
    const expiredRefresh = jwt.sign(
      {
        user_id: user.id,
        token_type: 'refresh',
        jti: randomUUID(),
        family_id: activeFamilyId,
        token_version: user.token_version,
      },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
        subject: user.id,
        expiresIn: -10,
      },
    );
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: expiredRefresh },
        })
      ).status,
    ).toBe(401);

    // Arbitrary string passed to /logout/ must NOT pollute revokedTokenJtis
    const badLogout = await api('/api/v1/auth/logout/', {
      method: 'POST',
      token: active.tokens.access,
      body: { refresh: 'arbitrary-caller-string' },
    });
    expect(badLogout.status).toBe(400);

    expect(store.revokedTokenJtis.size).toBe(0);
    expect(store.tokenFamilies.get(activeFamilyId)?.isRevoked).toBe(false);
    expect((await api('/api/v1/auth/me/', { token: active.tokens.access })).status).toBe(200);
  });

  it('15. Access token submitted as a refresh token is rejected', async () => {
    const login = await loginAs('candidate@skilltojob.dev');
    const familyId = decodeJwtPayload(login.tokens.access).family_id;

    const res = await api('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: login.tokens.access },
    });
    expect(res.status).toBe(401);
    expect(store.tokenFamilies.get(familyId)?.isRevoked).toBe(false);
    expect(store.revokedTokenJtis.size).toBe(0);
  });

  it('16, 17 & 18. pruneExpiredRevocations removes expired entries/families while keeping unexpired ones', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'));

    const session1 = await loginAs('candidate@skilltojob.dev');
    const session1Refresh = decodeJwtPayload(session1.tokens.refresh);
    const session1Access = decodeJwtPayload(session1.tokens.access);

    // Rotate session1 so session1Refresh.jti is revoked with ROTATED
    const rotated1 = await api<AuthTokens>('/api/v1/auth/refresh/', {
      method: 'POST',
      body: { refresh: session1.tokens.refresh },
    });
    expect(rotated1.status).toBe(200);
    const rotated1Refresh = decodeJwtPayload(rotated1.data.refresh);

    // Create a second independent session 2 days later
    vi.setSystemTime(new Date('2026-12-03T00:00:00.000Z'));
    const session2 = await loginAs('employer@skilltojob.dev');
    const session2Refresh = decodeJwtPayload(session2.tokens.refresh);
    const session2Access = decodeJwtPayload(session2.tokens.access);

    // Logout session2 so both its access and refresh JTIs are revoked (LOGOUT)
    const logout2 = await api('/api/v1/auth/logout/', {
      method: 'POST',
      token: session2.tokens.access,
      body: { refresh: session2.tokens.refresh },
    });
    expect(logout2.status).toBe(200);

    // At 2026-12-04: access token from session2 is expired, refresh tokens from both sessions are NOT expired
    vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'));
    const midPrune = pruneExpiredRevocations();
    expect(midPrune.prunedRevokedTokens).toBe(1); // session2Access only
    expect(midPrune.prunedFamilies).toBe(0);

    expect(store.revokedTokenJtis.has(session2Access.jti)).toBe(false);
    expect(store.revokedTokenJtis.has(session1Refresh.jti)).toBe(true); // unexpired ROTATED
    expect(store.revokedTokenJtis.has(session2Refresh.jti)).toBe(true); // unexpired LOGOUT
    expect(store.tokenFamilies.has(rotated1Refresh.family_id)).toBe(true);
    expect(store.tokenFamilies.has(session2Refresh.family_id)).toBe(true);
    expect(session1Access.exp!).toBeLessThan(session1Refresh.exp!);

    // At 2026-12-08T01:00:00Z (8 days + 1h after Dec 1): session1 expired, session2 (Dec 3 + 7d = Dec 10) still active
    vi.setSystemTime(new Date('2026-12-08T01:00:00.000Z'));
    const partialPrune = pruneExpiredRevocations();
    expect(partialPrune.prunedRevokedTokens).toBe(1); // session1Refresh
    expect(partialPrune.prunedFamilies).toBe(1); // session1 family
    expect(store.revokedTokenJtis.has(session1Refresh.jti)).toBe(false);
    expect(store.tokenFamilies.has(rotated1Refresh.family_id)).toBe(false);
    expect(store.revokedTokenJtis.has(session2Refresh.jti)).toBe(true);
    expect(store.tokenFamilies.has(session2Refresh.family_id)).toBe(true);

    // At 2026-12-11: session2 also expired and pruned
    vi.setSystemTime(new Date('2026-12-11T00:00:00.000Z'));
    const finalPrune = pruneExpiredRevocations();
    expect(finalPrune.prunedRevokedTokens).toBe(1);
    expect(finalPrune.prunedFamilies).toBe(1);
    expect(store.revokedTokenJtis.size).toBe(0);
    expect(store.tokenFamilies.size).toBe(0);
  });

  it('20. Concurrent refresh attempts do not produce inconsistent family state', async () => {
    const login = await loginAs('candidate@skilltojob.dev');
    const r1 = login.tokens.refresh;
    const r1Payload = decodeJwtPayload(r1);

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        api<AuthTokens | { detail: string }>('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: r1 },
        }),
      ),
    );

    const successes = responses.filter((r) => r.status === 200);
    const failures = responses.filter((r) => r.status === 401);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(4);

    const winnerTokens = successes[0].data as AuthTokens;
    const winnerRefreshPayload = decodeJwtPayload(winnerTokens.refresh);
    const family = store.tokenFamilies.get(r1Payload.family_id)!;

    // Because concurrent replays of R1 occurred without a grace period, the family must be deterministically revoked
    expect(family.currentRefreshJti).toBe(winnerRefreshPayload.jti);
    expect(family.isRevoked).toBe(true);
    expect(store.revokedTokenJtis.get(r1Payload.jti)?.reason).toBe('ROTATED');
    expect(store.revokedTokenJtis.get(winnerRefreshPayload.jti)?.reason).toBe('FAMILY_REVOKED');

    // Neither the winner's refresh token nor access token can be used after replay detection
    expect(
      (
        await api('/api/v1/auth/refresh/', {
          method: 'POST',
          body: { refresh: winnerTokens.refresh },
        })
      ).status,
    ).toBe(401);
    expect((await api('/api/v1/auth/me/', { token: winnerTokens.access })).status).toBe(401);
  });

  it('requireAuth attaches validated user, JTI, familyId, and expiresAt to AuthenticatedRequest', async () => {
    const probeApp = express();
    let capturedAuth: AuthenticatedRequest['auth'] | undefined;
    let capturedUserId: string | undefined;

    probeApp.get('/probe', requireAuth, (req: AuthenticatedRequest, res) => {
      capturedAuth = req.auth;
      capturedUserId = req.user?.id;
      res.status(200).json({ ok: true });
    });

    const probeServer = probeApp.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => probeServer.once('listening', resolve));
    const addr = probeServer.address() as AddressInfo;

    try {
      const login = await loginAs('candidate@skilltojob.dev');
      const accessPayload = decodeJwtPayload(login.tokens.access);

      const res = await fetch(`http://127.0.0.1:${addr.port}/probe`, {
        headers: { Authorization: `Bearer ${login.tokens.access}` },
      });
      expect(res.status).toBe(200);
      expect(capturedUserId).toBe(login.user.id);
      expect(capturedAuth).toEqual({
        jti: accessPayload.jti,
        familyId: accessPayload.family_id,
        expiresAt: accessPayload.exp,
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        probeServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
