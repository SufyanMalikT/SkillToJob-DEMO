import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';
import {
  issueTokens,
  parseAndValidateJwtPayload,
  verifyAuthToken,
} from '../auth.ts';
import {
  ConfigurationError,
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  getAuthConfig,
  resetAuthConfigForTesting,
  validateServerConfig,
} from '../config.ts';
import {
  bootstrapProductionAdmin,
  clearStore,
  findUserByEmail,
  seedInitialData,
  shouldSeedDemoData,
  store,
  type UserRecord,
} from '../store.ts';

describe('Phase 4.7.3.2A — Production Startup & JWT Configuration Hardening', () => {
  let server: Server;
  let baseUrl: string;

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
    resetAuthConfigForTesting();
    // Ensure store is seeded in test environment
    seedInitialData();
  });

  async function api<T = unknown>(
    path: string,
    options: {
      method?: string;
      token?: string;
      body?: string;
    } = {},
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.body) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body,
    });
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data: data as T };
  }

  describe('Strict NODE_ENV allowlist validation', () => {
    it('accepts development, test, and production', () => {
      expect(validateServerConfig({ NODE_ENV: 'development' }).nodeEnv).toBe('development');
      expect(validateServerConfig({ NODE_ENV: 'test' }).nodeEnv).toBe('test');
      expect(
        validateServerConfig({
          NODE_ENV: 'production',
          JWT_SECRET: 'f3b89a0c71e245d8b6c09a8f1234567890abcdef1234567890abcdef12345678',
        }).nodeEnv,
      ).toBe('production');
    });

    it.each([
      ['prod', 'prod'],
      ['staging', 'staging'],
      ['preview', 'preview'],
      ['local', 'local'],
      ['custom', 'custom'],
      ['empty string', ''],
      ['whitespace only', '   '],
    ])('rejects unexpected NODE_ENV value: %s (%s)', (_desc, val) => {
      expect(() => validateServerConfig({ NODE_ENV: val })).toThrowError(ConfigurationError);
      expect(() => validateServerConfig({ NODE_ENV: val })).toThrow(
        /NODE_ENV must be one of: development, test, production/,
      );
    });

    it('retains intended default of development when NODE_ENV is unset', () => {
      const config = validateServerConfig({ NODE_ENV: undefined });
      expect(config.nodeEnv).toBe('development');
      expect(config.isProduction).toBe(false);
    });

    it('unknown or invalid environments cannot trigger demo seeding', () => {
      expect(shouldSeedDemoData({ NODE_ENV: 'prod' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'prod', SEED_DEMO_DATA: 'true' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'staging' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'staging', SEED_DEMO_DATA: 'true' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'preview' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: '' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: '   ' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'production' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'production', SEED_DEMO_DATA: 'false' })).toBe(false);

      clearStore();
      expect(seedInitialData({ NODE_ENV: 'prod', SEED_DEMO_DATA: 'true' })).toBe(false);
      expect(store.users.size).toBe(0);
      expect(seedInitialData({ NODE_ENV: 'staging', SEED_DEMO_DATA: 'true' })).toBe(false);
      expect(store.users.size).toBe(0);
    });
  });

  describe('1 & 2. Production startup rejects missing, short, whitespace, or placeholder JWT_SECRET', () => {
    it('rejects startup in production when JWT_SECRET is missing or undefined', () => {
      expect(() =>
        validateServerConfig({ NODE_ENV: 'production', JWT_SECRET: undefined }),
      ).toThrowError(ConfigurationError);

      expect(() =>
        validateServerConfig({ NODE_ENV: 'production', JWT_SECRET: undefined }),
      ).toThrow(/JWT_SECRET must be explicitly configured in production/);
    });

    it('rejects startup in production when JWT_SECRET is empty or whitespace', () => {
      expect(() =>
        validateServerConfig({ NODE_ENV: 'production', JWT_SECRET: '' }),
      ).toThrowError(ConfigurationError);

      expect(() =>
        validateServerConfig({ NODE_ENV: 'production', JWT_SECRET: '   \t  \n ' }),
      ).toThrow(/cannot be empty/);
    });

    it('rejects startup in production when JWT_SECRET is shorter than 32 bytes', () => {
      const shortSecret = 'a'.repeat(31);
      expect(() =>
        validateServerConfig({ NODE_ENV: 'production', JWT_SECRET: shortSecret }),
      ).toThrow(/must contain at least 32 bytes/);
    });

    it('rejects startup in production when JWT_SECRET uses a known placeholder or demo value', () => {
      const placeholders = [
        'Password123!Password123!Password123!',
        'changeme_changeme_changeme_changeme_',
        'your_secret_here_your_secret_here_',
        'jwt_secret_jwt_secret_jwt_secret_jwt',
      ];
      for (const ph of placeholders) {
        expect(() =>
          validateServerConfig({ NODE_ENV: 'production', JWT_SECRET: ph }),
        ).toThrow(/must not use a known placeholder or demo value/);
      }
    });

    it('accepts startup in production when JWT_SECRET is >= 32 bytes and non-placeholder', () => {
      const validSecret = 'f3b89a0c71e245d8b6c09a8f1234567890abcdef1234567890abcdef12345678';
      const config = validateServerConfig({
        NODE_ENV: 'production',
        JWT_SECRET: validSecret,
      });
      expect(config.isProduction).toBe(true);
      expect(config.jwtSecret).toBe(validSecret);
      expect(config.isEphemeralSecret).toBe(false);
    });
  });

  describe('3. Development/test fallback remains functional', () => {
    it('generates an ephemeral random secret in development if JWT_SECRET is omitted', () => {
      const config = validateServerConfig({ NODE_ENV: 'development' });
      expect(config.isProduction).toBe(false);
      expect(config.isEphemeralSecret).toBe(true);
      expect(config.jwtSecret).toBeDefined();
      expect(Buffer.byteLength(config.jwtSecret, 'utf8')).toBe(64); // 32 bytes hex = 64 chars
    });

    it('generates an ephemeral random secret in test if JWT_SECRET is omitted', () => {
      const config = validateServerConfig({ NODE_ENV: 'test' });
      expect(config.isProduction).toBe(false);
      expect(config.isEphemeralSecret).toBe(true);
      expect(config.jwtSecret).toBeDefined();
    });

    it('uses explicit JWT_SECRET in dev/test when provided', () => {
      const customSecret = 'custom-dev-secret-12345';
      const config = validateServerConfig({
        NODE_ENV: 'development',
        JWT_SECRET: customSecret,
      });
      expect(config.jwtSecret).toBe(customSecret);
      expect(config.isEphemeralSecret).toBe(false);
    });
  });

  describe('4. Invalid access-token expiration values are rejected', () => {
    it.each([
      ['empty string', ''],
      ['whitespace', '   '],
      ['non-numeric', 'abc'],
      ['zero', '0'],
      ['negative', '-10'],
      ['fractional', '15.5'],
      ['above upper bound 120', '121'],
    ])('rejects JWT_ACCESS_TOKEN_MINUTES with %s (%s)', (_desc, val) => {
      expect(() =>
        validateServerConfig({
          JWT_ACCESS_TOKEN_MINUTES: val,
        }),
      ).toThrowError(/JWT_ACCESS_TOKEN_MINUTES must be an integer between 1 and 120/);
    });

    it('accepts valid JWT_ACCESS_TOKEN_MINUTES between 1 and 120', () => {
      const config1 = validateServerConfig({ JWT_ACCESS_TOKEN_MINUTES: '1' });
      expect(config1.jwtAccessMinutes).toBe(1);

      const config120 = validateServerConfig({ JWT_ACCESS_TOKEN_MINUTES: '120' });
      expect(config120.jwtAccessMinutes).toBe(120);
    });
  });

  describe('5. Invalid refresh-token expiration values are rejected', () => {
    it.each([
      ['empty string', ''],
      ['whitespace', '   '],
      ['non-numeric', 'weekly'],
      ['zero', '0'],
      ['negative', '-1'],
      ['fractional', '7.2'],
      ['above upper bound 30', '31'],
    ])('rejects JWT_REFRESH_TOKEN_DAYS with %s (%s)', (_desc, val) => {
      expect(() =>
        validateServerConfig({
          JWT_REFRESH_TOKEN_DAYS: val,
        }),
      ).toThrowError(/JWT_REFRESH_TOKEN_DAYS must be an integer between 1 and 30/);
    });

    it('accepts valid JWT_REFRESH_TOKEN_DAYS between 1 and 30', () => {
      const config1 = validateServerConfig({ JWT_REFRESH_TOKEN_DAYS: '1' });
      expect(config1.jwtRefreshDays).toBe(1);

      const config30 = validateServerConfig({ JWT_REFRESH_TOKEN_DAYS: '30' });
      expect(config30.jwtRefreshDays).toBe(30);
    });
  });

  describe('6. Production demo seeding is safe by default and requires explicit opt-in', () => {
    it('returns false for shouldSeedDemoData when NODE_ENV is production without SEED_DEMO_DATA=true', () => {
      expect(shouldSeedDemoData({ NODE_ENV: 'production' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'production', SEED_DEMO_DATA: 'false' })).toBe(false);
      expect(shouldSeedDemoData({ NODE_ENV: 'production', SEED_DEMO_DATA: '' })).toBe(false);
    });

    it('returns true for shouldSeedDemoData in production when SEED_DEMO_DATA=true', () => {
      expect(shouldSeedDemoData({ NODE_ENV: 'production', SEED_DEMO_DATA: 'true' })).toBe(true);
    });

    it('does not create demo accounts in production when SEED_DEMO_DATA is absent or false', () => {
      clearStore();
      expect(seedInitialData({ NODE_ENV: 'production' })).toBe(false);
      expect(store.users.size).toBe(0);
      expect(findUserByEmail('admin@skilltojob.dev')).toBeUndefined();
      expect(findUserByEmail('employer@skilltojob.dev')).toBeUndefined();
      expect(findUserByEmail('candidate@skilltojob.dev')).toBeUndefined();

      expect(seedInitialData({ NODE_ENV: 'production', SEED_DEMO_DATA: 'false' })).toBe(false);
      expect(store.users.size).toBe(0);
    });

    it('seeds demo accounts and catalog in production only when SEED_DEMO_DATA=true', () => {
      clearStore();
      const seeded = seedInitialData({ NODE_ENV: 'production', SEED_DEMO_DATA: 'true' });
      expect(seeded).toBe(true);
      expect(store.users.size).toBe(3);
      expect(findUserByEmail('admin@skilltojob.dev')).toBeDefined();
      expect(findUserByEmail('employer@skilltojob.dev')).toBeDefined();
      expect(findUserByEmail('candidate@skilltojob.dev')).toBeDefined();
      expect(store.skills.size).toBe(6);
    });

    it('bootstrapProductionAdmin requires strong credentials and cannot use Password123!', () => {
      clearStore();

      expect(() =>
        bootstrapProductionAdmin({
          email: 'admin@prod.com',
          password: 'Password123!',
          firstName: 'Prod',
          lastName: 'Admin',
        }),
      ).toThrow(/cannot be the default demo password/);

      expect(() =>
        bootstrapProductionAdmin({
          email: 'admin@prod.com',
          password: 'short',
          firstName: 'Prod',
          lastName: 'Admin',
        }),
      ).toThrow(/at least 12 characters/);

      const validAdmin = bootstrapProductionAdmin({
        email: 'admin@enterprise.prod',
        password: 'A-Strong-Prod-Password#2026',
        firstName: 'System',
        lastName: 'Administrator',
      });
      expect(validAdmin.email).toBe('admin@enterprise.prod');
      expect(validAdmin.role).toBe('ADMIN');
      expect(store.users.has(validAdmin.id)).toBe(true);

      // Attempting to bootstrap a second active admin fails
      expect(() =>
        bootstrapProductionAdmin({
          email: 'another@enterprise.prod',
          password: 'Another-Strong-Password#2026',
          firstName: 'Second',
          lastName: 'Admin',
        }),
      ).toThrow(/an active administrator already exists/);
    });
  });

  describe('7. Development/test demo seeding remains functional', () => {
    it('returns true for shouldSeedDemoData in development and test environments', () => {
      expect(shouldSeedDemoData({ NODE_ENV: 'development' })).toBe(true);
      expect(shouldSeedDemoData({ NODE_ENV: 'test' })).toBe(true);
      expect(shouldSeedDemoData({ NODE_ENV: 'development', SEED_DEMO_DATA: 'false' })).toBe(false);
    });

    it('seeds demo accounts and catalog in test environment', () => {
      clearStore();
      const seeded = seedInitialData({ NODE_ENV: 'test' });
      expect(seeded).toBe(true);
      expect(store.users.size).toBe(3);
      expect(findUserByEmail('admin@skilltojob.dev')).toBeDefined();
      expect(findUserByEmail('employer@skilltojob.dev')).toBeDefined();
      expect(findUserByEmail('candidate@skilltojob.dev')).toBeDefined();
      expect(store.skills.size).toBe(6);
    });
  });

  describe('8. Tokens are signed with HS256 and configured issuer/audience', () => {
    it('signs access and refresh tokens with HS256, issuer, audience, and subject', () => {
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      const tokens = issueTokens(candidate);

      const decodedAccess = jwt.decode(tokens.access, { complete: true }) as {
        header: { alg: string; typ?: string };
        payload: Record<string, unknown>;
      };
      expect(decodedAccess.header.alg).toBe('HS256');
      expect(decodedAccess.payload.iss).toBe(DEFAULT_JWT_ISSUER);
      expect(decodedAccess.payload.aud).toBe(DEFAULT_JWT_AUDIENCE);
      expect(decodedAccess.payload.sub).toBe(candidate.id);
      expect(decodedAccess.payload.user_id).toBe(candidate.id);
      expect(decodedAccess.payload.token_type).toBe('access');
      expect(decodedAccess.payload.token_version).toBe(0);
      expect(typeof decodedAccess.payload.jti).toBe('string');
      expect((decodedAccess.payload.jti as string).length).toBeGreaterThan(0);
      expect(typeof decodedAccess.payload.family_id).toBe('string');

      const decodedRefresh = jwt.decode(tokens.refresh, { complete: true }) as {
        header: { alg: string; typ?: string };
        payload: Record<string, unknown>;
      };
      expect(decodedRefresh.header.alg).toBe('HS256');
      expect(decodedRefresh.payload.iss).toBe(DEFAULT_JWT_ISSUER);
      expect(decodedRefresh.payload.aud).toBe(DEFAULT_JWT_AUDIENCE);
      expect(decodedRefresh.payload.sub).toBe(candidate.id);
      expect(decodedRefresh.payload.user_id).toBe(candidate.id);
      expect(decodedRefresh.payload.token_type).toBe('refresh');
      expect(decodedRefresh.payload.token_version).toBe(0);
      expect(typeof decodedRefresh.payload.jti).toBe('string');
      expect(decodedRefresh.payload.family_id).toBe(decodedAccess.payload.family_id);
    });
  });

  describe('9. Verification rejects unexpected algorithms', () => {
    it('rejects tokens signed with algorithm: none', () => {
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      // Construct an unsigned algorithm: none token
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(
        JSON.stringify({
          user_id: candidate.id,
          sub: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
          iss: DEFAULT_JWT_ISSUER,
          aud: DEFAULT_JWT_AUDIENCE,
          exp: Math.floor(Date.now() / 1000) + 900,
        }),
      ).toString('base64url');
      const noneToken = `${header}.${payload}.`;

      const result = verifyAuthToken(noneToken);
      expect(result.success).toBe(false);
    });

    it('rejects tokens signed with HS384 or HS512 when HS256 is pinned', () => {
      const config = getAuthConfig();
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      const hs384Token = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS384',
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          subject: candidate.id,
          expiresIn: '15m',
        },
      );

      const result = verifyAuthToken(hs384Token);
      expect(result.success).toBe(false);
    });

    it('rejects unexpected algorithm tokens at HTTP endpoint with 401', async () => {
      const config = getAuthConfig();
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      const hs512Token = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS512',
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          subject: candidate.id,
          expiresIn: '15m',
        },
      );

      const res = await api('/api/v1/auth/me/', { token: hs512Token });
      expect(res.status).toBe(401);
      expect(res.data).toEqual({ detail: 'Given token not valid for any token type.' });
    });
  });

  describe('10. Verification rejects incorrect issuer and audience', () => {
    it('rejects tokens with an untrusted issuer', () => {
      const config = getAuthConfig();
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      const badIssToken = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          issuer: 'rogue-untrusted-issuer',
          audience: config.jwtAudience,
          subject: candidate.id,
          expiresIn: '15m',
        },
      );

      const result = verifyAuthToken(badIssToken);
      expect(result.success).toBe(false);
    });

    it('rejects tokens with an untrusted audience', () => {
      const config = getAuthConfig();
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      const badAudToken = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          issuer: config.jwtIssuer,
          audience: 'foreign-service-audience',
          subject: candidate.id,
          expiresIn: '15m',
        },
      );

      const result = verifyAuthToken(badAudToken);
      expect(result.success).toBe(false);
    });

    it('rejects mismatched issuer/audience at HTTP endpoint with 401', async () => {
      const config = getAuthConfig();
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;
      const badAudToken = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          issuer: config.jwtIssuer,
          audience: 'other-app',
          subject: candidate.id,
          expiresIn: '15m',
        },
      );

      const res = await api('/api/v1/auth/me/', { token: badAudToken });
      expect(res.status).toBe(401);
      expect(res.data).toEqual({ detail: 'Given token not valid for any token type.' });
    });
  });

  describe('11. Verification rejects missing or malformed user_id, jti, token_version, and sub', () => {
    it.each([
      ['null raw payload', null],
      ['array raw payload', []],
      ['primitive string payload', 'string-payload'],
      ['missing user_id', { token_type: 'access', jti: 'jti-1', token_version: 0, sub: 'u1' }],
      ['empty string user_id', { user_id: '   ', token_type: 'access', jti: 'jti-1', token_version: 0, sub: 'u1' }],
      ['non-string user_id', { user_id: 12345, token_type: 'access', jti: 'jti-1', token_version: 0, sub: '12345' }],
      ['missing jti', { user_id: 'u1', token_type: 'access', token_version: 0, sub: 'u1' }],
      ['empty string jti', { user_id: 'u1', token_type: 'access', jti: '', token_version: 0, sub: 'u1' }],
      ['invalid token_type', { user_id: 'u1', token_type: 'custom', jti: 'j1', token_version: 0, sub: 'u1' }],
      ['negative token_version', { user_id: 'u1', token_type: 'access', jti: 'j1', token_version: -1, sub: 'u1' }],
      ['fractional token_version', { user_id: 'u1', token_type: 'access', jti: 'j1', token_version: 1.5, sub: 'u1' }],
      ['non-number token_version', { user_id: 'u1', token_type: 'access', jti: 'j1', token_version: '0', sub: 'u1' }],
      ['missing sub', { user_id: 'u1', token_type: 'access', jti: 'j1', token_version: 0 }],
      ['empty string sub', { user_id: 'u1', sub: '', token_type: 'access', jti: 'j1', token_version: 0 }],
      ['whitespace-only sub', { user_id: 'u1', sub: '   ', token_type: 'access', jti: 'j1', token_version: 0 }],
      ['non-string sub', { user_id: 'u1', sub: 12345, token_type: 'access', jti: 'j1', token_version: 0 }],
      ['mismatched sub and user_id', { user_id: 'u1', sub: 'u2', token_type: 'access', jti: 'j1', family_id: '550e8400-e29b-41d4-a716-446655440000', token_version: 0 }],
      ['missing family_id', { user_id: 'u1', sub: 'u1', token_type: 'access', jti: 'j1', token_version: 0 }],
      ['empty family_id', { user_id: 'u1', sub: 'u1', token_type: 'access', jti: 'j1', family_id: '   ', token_version: 0 }],
      ['non-uuid family_id', { user_id: 'u1', sub: 'u1', token_type: 'access', jti: 'j1', family_id: 'not-a-uuid', token_version: 0 }],
    ])('parseAndValidateJwtPayload rejects %s', (_desc, payload) => {
      expect(parseAndValidateJwtPayload(payload)).toBeNull();
    });

    it('accepts well-formed payload and normalizes trimmed strings', () => {
      const parsed = parseAndValidateJwtPayload({
        user_id: '  user-123  ',
        token_type: 'access',
        jti: '  jti-456  ',
        family_id: '  550e8400-e29b-41d4-a716-446655440000  ',
        token_version: 2,
        sub: '  user-123  ',
        iss: 'skilltojob-api',
        aud: 'skilltojob-app',
      });
      expect(parsed).not.toBeNull();
      expect(parsed!.user_id).toBe('user-123');
      expect(parsed!.jti).toBe('jti-456');
      expect(parsed!.family_id).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(parsed!.sub).toBe('user-123');
      expect(parsed!.token_version).toBe(2);
      expect(parsed!.token_type).toBe('access');
    });

    it('rejects tokens with missing or mismatched sub at HTTP endpoint with 401', async () => {
      const config = getAuthConfig();
      const candidate = findUserByEmail('candidate@skilltojob.dev')!;

      // 1. Token without sub claim
      const missingSubToken = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          expiresIn: '15m',
        },
      );
      const res1 = await api('/api/v1/auth/me/', { token: missingSubToken });
      expect(res1.status).toBe(401);
      expect(res1.data).toEqual({ detail: 'Given token not valid for any token type.' });

      // 2. Token with mismatched sub claim
      const mismatchedSubToken = jwt.sign(
        {
          user_id: candidate.id,
          token_type: 'access',
          jti: randomUUID(),
          token_version: 0,
        },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          subject: 'different-user-id',
          expiresIn: '15m',
        },
      );
      const res2 = await api('/api/v1/auth/me/', { token: mismatchedSubToken });
      expect(res2.status).toBe(401);
      expect(res2.data).toEqual({ detail: 'Given token not valid for any token type.' });
    });
  });

  describe('12. Existing login, registration, refresh, and authentication flows continue passing', () => {
    it('registers a new user and issues hardened tokens accepted by protected endpoints', async () => {
      const email = `test-${Date.now()}@domain.org`;
      const reg = await api<{ user: UserRecord; tokens: { access: string; refresh: string } }>(
        '/api/v1/auth/register/',
        {
          method: 'POST',
          body: JSON.stringify({
            email,
            password: 'Strong#Password2026',
            first_name: 'Hardened',
            last_name: 'Tester',
            role: 'CANDIDATE',
          }),
        },
      );

      expect(reg.status).toBe(201);
      expect(reg.data.tokens.access).toBeDefined();
      expect(reg.data.tokens.refresh).toBeDefined();

      // Verify access token works with GET /me/
      const me = await api<UserRecord>('/api/v1/auth/me/', { token: reg.data.tokens.access });
      expect(me.status).toBe(200);
      expect(me.data.email).toBe(email);

      // Verify refresh endpoint issues fresh tokens
      const refreshed = await api<{ access: string; refresh: string }>('/api/v1/auth/refresh/', {
        method: 'POST',
        body: JSON.stringify({ refresh: reg.data.tokens.refresh }),
      });
      expect(refreshed.status).toBe(200);
      expect(refreshed.data.access).toBeDefined();

      // New access token works prior to replay
      const meRefreshed = await api<UserRecord>('/api/v1/auth/me/', { token: refreshed.data.access });
      expect(meRefreshed.status).toBe(200);

      // Old refresh token is rejected and revokes the family on replay
      const replayed = await api('/api/v1/auth/refresh/', {
        method: 'POST',
        body: JSON.stringify({ refresh: reg.data.tokens.refresh }),
      });
      expect(replayed.status).toBe(401);

      // Descendant access token is also rejected once replay revokes the family
      const meAfterReplay = await api<UserRecord>('/api/v1/auth/me/', {
        token: refreshed.data.access,
      });
      expect(meAfterReplay.status).toBe(401);
    });

    it('logs in with seeded credentials and authenticates cleanly', async () => {
      const login = await api<{ user: UserRecord; tokens: { access: string; refresh: string } }>(
        '/api/v1/auth/login/',
        {
          method: 'POST',
          body: JSON.stringify({
            email: 'admin@skilltojob.dev',
            password: 'Password123!',
          }),
        },
      );
      expect(login.status).toBe(200);
      expect(login.data.user.role).toBe('ADMIN');

      const me = await api<UserRecord>('/api/v1/auth/me/', { token: login.data.tokens.access });
      expect(me.status).toBe(200);
      expect(me.data.email).toBe('admin@skilltojob.dev');
    });
  });
});
