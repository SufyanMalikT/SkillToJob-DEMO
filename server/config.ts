import { randomBytes } from 'node:crypto';

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

export interface ServerConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  jwtSecret: string;
  isEphemeralSecret: boolean;
  jwtAccessMinutes: number;
  jwtRefreshDays: number;
  jwtIssuer: string;
  jwtAudience: string;
}

const DEFAULT_PORT = 3000;
const DEFAULT_ACCESS_MINUTES = 15;
const DEFAULT_REFRESH_DAYS = 7;
export const DEFAULT_JWT_ISSUER = 'skilltojob-api';
export const DEFAULT_JWT_AUDIENCE = 'skilltojob-app';
export const MIN_JWT_SECRET_BYTES = 32;

const KNOWN_PLACEHOLDER_SECRETS = new Set<string>([
  'changeme',
  'secret',
  'jwt_secret',
  'jwtsecret',
  'password',
  'password123',
  'password123!',
  'default',
  'placeholder',
  'development',
  'dev_secret',
  'your_secret_here',
  'your_jwt_secret',
  'example',
  'test',
]);

let cachedDevFallbackSecret: string | null = null;

function parseBoundedInteger(
  raw: unknown,
  varName: string,
  min: number,
  max: number,
  defaultValue: number,
): number {
  if (raw === undefined) {
    return defaultValue;
  }
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new ConfigurationError(`${varName} must be an integer between ${min} and ${max}.`);
  }
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new ConfigurationError(`${varName} must be an integer between ${min} and ${max}.`);
  }
  const val = Number(trimmed);
  if (!Number.isInteger(val) || val < min || val > max) {
    throw new ConfigurationError(`${varName} must be an integer between ${min} and ${max}.`);
  }
  return val;
}

function parseNonEmptyString(
  raw: unknown,
  varName: string,
  defaultValue: string,
): string {
  if (raw === undefined) {
    return defaultValue;
  }
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new ConfigurationError(`${varName} must be a non-empty string.`);
  }
  return raw.trim();
}

export const ALLOWED_NODE_ENVS = new Set<string>(['development', 'test', 'production']);

/**
 * Validates and returns the resolved server configuration.
 * - NODE_ENV must be exactly 'development', 'test', or 'production' (defaults to 'development' only when unset).
 * In production (NODE_ENV === 'production'):
 * - JWT_SECRET must be explicitly configured, non-empty, >= 32 bytes, and not a known placeholder.
 * - Token expiration values and issuer/audience must be valid.
 * In development/test:
 * - A random 32-byte hex fallback secret is generated and cached if JWT_SECRET is unset.
 */
export function validateServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  let nodeEnv = 'development';
  if (env.NODE_ENV !== undefined) {
    if (typeof env.NODE_ENV !== 'string' || env.NODE_ENV.trim() === '') {
      throw new ConfigurationError('NODE_ENV must be one of: development, test, production.');
    }
    const trimmed = env.NODE_ENV.trim();
    if (!ALLOWED_NODE_ENVS.has(trimmed)) {
      throw new ConfigurationError(
        `NODE_ENV must be one of: development, test, production (got "${trimmed}").`,
      );
    }
    nodeEnv = trimmed;
  }
  const isProduction = nodeEnv === 'production';

  // 1. Port
  const port = parseBoundedInteger(env.PORT, 'PORT', 1, 65535, DEFAULT_PORT);

  // 2. Token expiration
  const jwtAccessMinutes = parseBoundedInteger(
    env.JWT_ACCESS_TOKEN_MINUTES,
    'JWT_ACCESS_TOKEN_MINUTES',
    1,
    120,
    DEFAULT_ACCESS_MINUTES,
  );

  const jwtRefreshDays = parseBoundedInteger(
    env.JWT_REFRESH_TOKEN_DAYS,
    'JWT_REFRESH_TOKEN_DAYS',
    1,
    30,
    DEFAULT_REFRESH_DAYS,
  );

  // 3. Issuer and audience
  const jwtIssuer = parseNonEmptyString(env.JWT_ISSUER, 'JWT_ISSUER', DEFAULT_JWT_ISSUER);
  const jwtAudience = parseNonEmptyString(env.JWT_AUDIENCE, 'JWT_AUDIENCE', DEFAULT_JWT_AUDIENCE);

  // 4. JWT Secret
  const rawSecret = env.JWT_SECRET;
  let jwtSecret: string;
  let isEphemeralSecret = false;

  if (isProduction) {
    if (rawSecret === undefined || rawSecret.trim() === '') {
      throw new ConfigurationError(
        'JWT_SECRET must be explicitly configured in production and cannot be empty.',
      );
    }
    const trimmed = rawSecret.trim();
    const byteLength = Buffer.byteLength(trimmed, 'utf8');
    if (byteLength < MIN_JWT_SECRET_BYTES) {
      throw new ConfigurationError(
        `JWT_SECRET must contain at least ${MIN_JWT_SECRET_BYTES} bytes in production (got ${byteLength}).`,
      );
    }
    const lower = trimmed.toLowerCase();
    const isPlaceholder =
      KNOWN_PLACEHOLDER_SECRETS.has(lower) ||
      [
        'changeme',
        'your_secret',
        'password123',
        'jwt_secret',
        'jwtsecret',
        'placeholder',
        'development',
        'dev_secret',
      ].some((pattern) => lower.includes(pattern));
    if (isPlaceholder) {
      throw new ConfigurationError(
        'JWT_SECRET must not use a known placeholder or demo value in production.',
      );
    }
    jwtSecret = trimmed;
  } else {
    if (typeof rawSecret === 'string' && rawSecret.trim() !== '') {
      jwtSecret = rawSecret.trim();
    } else {
      if (!cachedDevFallbackSecret) {
        cachedDevFallbackSecret = randomBytes(32).toString('hex');
        console.warn(
          '[SECURITY WARNING] JWT_SECRET is not configured. Generated an ephemeral in-memory secret for development/testing.',
        );
      }
      jwtSecret = cachedDevFallbackSecret;
      isEphemeralSecret = true;
    }
  }

  return {
    nodeEnv,
    isProduction,
    port,
    jwtSecret,
    isEphemeralSecret,
    jwtAccessMinutes,
    jwtRefreshDays,
    jwtIssuer,
    jwtAudience,
  };
}

/**
 * Accessor for JWT auth configuration used across signing and verification.
 */
export function getAuthConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return validateServerConfig(env);
}

/**
 * Resets fallback secrets and caches for test isolation.
 */
export function resetAuthConfigForTesting(): void {
  cachedDevFallbackSecret = null;
}
