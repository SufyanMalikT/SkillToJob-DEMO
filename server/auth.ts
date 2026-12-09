import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { getAuthConfig } from './config.ts';
import {
  findUserByEmail,
  getOrCreateCandidateProfile,
  nowIso,
  pruneExpiredRevocations,
  store,
  type UserRecord,
  type UserRole,
} from './store.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface JwtPayload {
  user_id: string;
  token_type: 'access' | 'refresh';
  jti: string;
  family_id: string;
  token_version: number;
  sub?: string;
  iss?: string;
  aud?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedTokenInfo {
  jti: string;
  familyId: string;
  expiresAt: number;
}

export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
  auth?: AuthenticatedTokenInfo;
}

export function serializeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    role: user.role,
    is_active: user.is_active,
    date_joined: user.date_joined,
  };
}

export function parseAndValidateJwtPayload(raw: unknown): JwtPayload | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const payload = raw as Record<string, unknown>;

  if (typeof payload.user_id !== 'string' || payload.user_id.trim() === '') {
    return null;
  }
  if (typeof payload.jti !== 'string' || payload.jti.trim() === '') {
    return null;
  }
  if (typeof payload.family_id !== 'string') {
    return null;
  }
  const trimmedFamilyId = payload.family_id.trim();
  if (!trimmedFamilyId || !UUID_REGEX.test(trimmedFamilyId)) {
    return null;
  }
  if (payload.token_type !== 'access' && payload.token_type !== 'refresh') {
    return null;
  }
  if (
    typeof payload.token_version !== 'number' ||
    !Number.isInteger(payload.token_version) ||
    payload.token_version < 0
  ) {
    return null;
  }
  if (
    typeof payload.sub !== 'string' ||
    payload.sub.trim() === '' ||
    payload.sub !== payload.user_id
  ) {
    return null;
  }
  if (
    payload.iat !== undefined &&
    (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat))
  ) {
    return null;
  }
  if (
    payload.exp !== undefined &&
    (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp))
  ) {
    return null;
  }

  return {
    user_id: payload.user_id.trim(),
    token_type: payload.token_type,
    jti: payload.jti.trim(),
    family_id: trimmedFamilyId,
    token_version: payload.token_version,
    sub: payload.sub.trim(),
    iss: typeof payload.iss === 'string' ? payload.iss : undefined,
    aud: typeof payload.aud === 'string' ? payload.aud : undefined,
    iat: typeof payload.iat === 'number' ? payload.iat : undefined,
    exp: typeof payload.exp === 'number' ? payload.exp : undefined,
  };
}

function isTokenVersionValid(decoded: JwtPayload, user: UserRecord): boolean {
  return (
    typeof decoded.token_version === 'number' &&
    Number.isInteger(decoded.token_version) &&
    decoded.token_version === user.token_version
  );
}

export function verifyAuthToken(
  token: string,
  expectedType?: 'access' | 'refresh',
): { success: true; payload: JwtPayload } | { success: false; reason: 'malformed' | 'wrong_type' | 'invalid_or_expired' } {
  const config = getAuthConfig();
  let decodedRaw: unknown;
  try {
    decodedRaw = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    });
  } catch {
    return { success: false, reason: 'invalid_or_expired' };
  }

  const payload = parseAndValidateJwtPayload(decodedRaw);
  if (!payload) {
    return { success: false, reason: 'malformed' };
  }
  if (expectedType && payload.token_type !== expectedType) {
    return { success: false, reason: 'wrong_type' };
  }
  return { success: true, payload };
}

export function issueTokens(user: UserRecord, existingFamilyId?: string) {
  const config = getAuthConfig();
  const familyId = existingFamilyId ?? randomUUID();
  const accessJti = randomUUID();
  const refreshJti = randomUUID();

  const access = jwt.sign(
    {
      user_id: user.id,
      token_type: 'access',
      jti: accessJti,
      family_id: familyId,
      token_version: user.token_version,
    } satisfies JwtPayload,
    config.jwtSecret,
    {
      algorithm: 'HS256',
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
      subject: user.id,
      expiresIn: `${config.jwtAccessMinutes}m`,
    },
  );
  const refresh = jwt.sign(
    {
      user_id: user.id,
      token_type: 'refresh',
      jti: refreshJti,
      family_id: familyId,
      token_version: user.token_version,
    } satisfies JwtPayload,
    config.jwtSecret,
    {
      algorithm: 'HS256',
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
      subject: user.id,
      expiresIn: `${config.jwtRefreshDays}d`,
    },
  );

  const decodedRefresh = jwt.decode(refresh) as jwt.JwtPayload | null;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const createdAt =
    typeof decodedRefresh?.iat === 'number' && Number.isFinite(decodedRefresh.iat)
      ? decodedRefresh.iat
      : nowSeconds;
  const expiresAt =
    typeof decodedRefresh?.exp === 'number' && Number.isFinite(decodedRefresh.exp)
      ? decodedRefresh.exp
      : nowSeconds + config.jwtRefreshDays * 86400;

  const existingFamily = store.tokenFamilies.get(familyId);
  if (existingFamily) {
    existingFamily.currentRefreshJti = refreshJti;
    existingFamily.expiresAt = expiresAt;
  } else {
    store.tokenFamilies.set(familyId, {
      familyId,
      userId: user.id,
      currentRefreshJti: refreshJti,
      createdAt,
      isRevoked: false,
      expiresAt,
    });
  }

  return { access, refresh };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ detail: 'Authentication credentials were not provided.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }

  const result = verifyAuthToken(token, 'access');
  if (!result.success) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }

  const decoded = result.payload;
  if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }

  const user = store.users.get(decoded.user_id);
  if (!user || !user.is_active) {
    res.status(401).json({ detail: 'User not found or inactive.' });
    return;
  }
  if (!isTokenVersionValid(decoded, user)) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }

  if (store.revokedTokenJtis.has(decoded.jti)) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }

  const family = store.tokenFamilies.get(decoded.family_id);
  if (!family || family.isRevoked || family.userId !== user.id) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }

  req.user = user;
  req.auth = {
    jti: decoded.jti,
    familyId: decoded.family_id,
    expiresAt: decoded.exp,
  };
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ detail: 'Authentication credentials were not provided.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ detail: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

function validatePassword(password: string, email: string): string[] {
  const errors: string[] = [];
  if (password.length < 8) {
    errors.push('This password is too short. It must contain at least 8 characters.');
  }
  if (/^\d+$/.test(password)) {
    errors.push('This password is entirely numeric.');
  }
  const emailLocal = email.split('@')[0]?.toLowerCase() ?? '';
  if (emailLocal.length >= 3 && password.toLowerCase().includes(emailLocal)) {
    errors.push('The password is too similar to the email address.');
  }
  const commonPasswords = new Set(['password', '12345678', 'qwerty123', 'letmein1']);
  if (commonPasswords.has(password.toLowerCase())) {
    errors.push('This password is too common.');
  }
  return errors;
}

export const authRouter = Router();

authRouter.post('/register/', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const firstName = typeof body.first_name === 'string' ? body.first_name.trim() : '';
  const lastName = typeof body.last_name === 'string' ? body.last_name.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim() : 'CANDIDATE';

  const errors: Record<string, string[]> = {};

  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    errors.email = ['Enter a valid email address.'];
  } else if (findUserByEmail(rawEmail)) {
    errors.email = ['A user with this email address already exists.'];
  }

  if (!firstName) {
    errors.first_name = ['First name cannot be blank.'];
  }
  if (!lastName) {
    errors.last_name = ['Last name cannot be blank.'];
  }
  if (role !== 'CANDIDATE' && role !== 'EMPLOYER') {
    errors.role = ['Self-registration is only permitted for CANDIDATE or EMPLOYER roles.'];
  }

  if (!password) {
    errors.password = ['Password is required.'];
  } else {
    const pwErrors = validatePassword(password, rawEmail);
    if (pwErrors.length > 0) {
      errors.password = pwErrors;
    }
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const ts = nowIso();
  const user: UserRecord = {
    id: randomUUID(),
    email: rawEmail,
    passwordHash: bcrypt.hashSync(password, 10),
    first_name: firstName,
    last_name: lastName,
    role: role as UserRole,
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  };
  store.users.set(user.id, user);

  if (user.role === 'CANDIDATE') {
    getOrCreateCandidateProfile(user.id);
  }

  res.status(201).json({
    user: serializeUser(user),
    tokens: issueTokens(user),
  });
});

authRouter.post('/login/', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const user = findUserByEmail(email);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    res.status(401).json({ detail: 'Invalid email or password.' });
    return;
  }
  if (!user.is_active) {
    res.status(401).json({ detail: 'This account is inactive.' });
    return;
  }

  res.status(200).json({
    user: serializeUser(user),
    tokens: issueTokens(user),
  });
});

/**
 * Refresh token rotation endpoint.
 *
 * Concurrency & atomicity note:
 * All validation, replay checks, revocation writes, and family updates execute
 * synchronously within a single Node.js event-loop turn (no `await` points),
 * making rotation atomic within a single process. Multi-process / multi-instance
 * deployments require persistent shared storage and database transactions in a
 * later milestone.
 */
authRouter.post('/refresh/', (req: Request, res: Response) => {
  pruneExpiredRevocations();

  const body = (req.body ?? {}) as Record<string, unknown>;
  const refresh = typeof body.refresh === 'string' ? body.refresh.trim() : '';
  if (!refresh) {
    res.status(400).json({ refresh: ['This field is required.'] });
    return;
  }

  const result = verifyAuthToken(refresh);
  if (!result.success) {
    res.status(401).json({ detail: 'Token is invalid or expired.' });
    return;
  }
  const decoded = result.payload;
  if (decoded.token_type !== 'refresh') {
    res.status(401).json({ detail: 'Token has wrong type.' });
    return;
  }
  if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
    res.status(401).json({ detail: 'Token is invalid or expired.' });
    return;
  }

  const user = store.users.get(decoded.user_id);
  if (!user || !user.is_active) {
    res.status(401).json({ detail: 'User not found or inactive.' });
    return;
  }
  if (!isTokenVersionValid(decoded, user)) {
    res.status(401).json({ detail: 'Token is no longer valid.' });
    return;
  }

  const family = store.tokenFamilies.get(decoded.family_id);
  const revokedEntry = store.revokedTokenJtis.get(decoded.jti);

  if (revokedEntry) {
    if (revokedEntry.reason === 'ROTATED') {
      if (family && family.userId === user.id) {
        family.isRevoked = true;
        if (!store.revokedTokenJtis.has(family.currentRefreshJti)) {
          store.revokedTokenJtis.set(family.currentRefreshJti, {
            jti: family.currentRefreshJti,
            userId: family.userId,
            familyId: family.familyId,
            tokenType: 'refresh',
            expiresAt: family.expiresAt,
            reason: 'FAMILY_REVOKED',
          });
        }
      }
      res.status(401).json({ detail: 'Refresh token reuse detected. Session revoked.' });
      return;
    }

    if (revokedEntry.reason === 'LOGOUT') {
      res.status(401).json({ detail: 'Token has been revoked.' });
      return;
    }

    res.status(401).json({ detail: 'Session has been revoked.' });
    return;
  }

  if (!family || family.userId !== user.id || family.isRevoked) {
    res.status(401).json({ detail: 'Session is invalid or has been revoked.' });
    return;
  }

  if (family.currentRefreshJti !== decoded.jti) {
    res.status(401).json({ detail: 'Token is invalid or no longer active.' });
    return;
  }

  store.revokedTokenJtis.set(decoded.jti, {
    jti: decoded.jti,
    userId: user.id,
    familyId: family.familyId,
    tokenType: 'refresh',
    expiresAt: decoded.exp,
    reason: 'ROTATED',
  });

  res.status(200).json(issueTokens(user, family.familyId));
});

authRouter.post('/logout/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  pruneExpiredRevocations();

  if (!req.user || !req.auth) {
    res.status(401).json({ detail: 'Authentication credentials were not provided.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const refresh = typeof body.refresh === 'string' ? body.refresh.trim() : '';
  if (!refresh) {
    res.status(400).json({ refresh: ['Refresh token is required.'] });
    return;
  }

  const result = verifyAuthToken(refresh, 'refresh');
  if (!result.success) {
    res.status(400).json({ refresh: ['Token is invalid or expired.'] });
    return;
  }

  const decoded = result.payload;
  const refreshExp = decoded.exp;
  if (typeof refreshExp !== 'number' || !Number.isFinite(refreshExp)) {
    res.status(400).json({ refresh: ['Token is invalid or expired.'] });
    return;
  }

  if (decoded.user_id !== req.user.id) {
    res.status(403).json({ detail: 'You do not have permission to revoke this session.' });
    return;
  }

  if (decoded.family_id !== req.auth.familyId) {
    res.status(403).json({ detail: 'Refresh token does not belong to the authenticated session.' });
    return;
  }

  if (!isTokenVersionValid(decoded, req.user)) {
    res.status(401).json({ detail: 'Token is no longer valid.' });
    return;
  }

  const family = store.tokenFamilies.get(req.auth.familyId);
  if (!family || family.userId !== req.user.id || family.isRevoked) {
    res.status(401).json({ detail: 'Session is invalid or has already been revoked.' });
    return;
  }

  if (store.revokedTokenJtis.has(decoded.jti) || family.currentRefreshJti !== decoded.jti) {
    res.status(400).json({ refresh: ['Token is invalid or expired.'] });
    return;
  }

  family.isRevoked = true;
  store.revokedTokenJtis.set(decoded.jti, {
    jti: decoded.jti,
    userId: req.user.id,
    familyId: family.familyId,
    tokenType: 'refresh',
    expiresAt: refreshExp,
    reason: 'LOGOUT',
  });
  store.revokedTokenJtis.set(req.auth.jti, {
    jti: req.auth.jti,
    userId: req.user.id,
    familyId: req.auth.familyId,
    tokenType: 'access',
    expiresAt: req.auth.expiresAt,
    reason: 'LOGOUT',
  });

  res.status(200).json({ detail: 'Successfully logged out.' });
});

authRouter.get('/me/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.status(200).json(serializeUser(req.user!));
});

authRouter.patch('/me/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  if (body.first_name !== undefined) {
    const cleaned = typeof body.first_name === 'string' ? body.first_name.trim() : '';
    if (!cleaned) {
      errors.first_name = ['First name cannot be blank.'];
    } else {
      user.first_name = cleaned;
    }
  }

  if (body.last_name !== undefined) {
    const cleaned = typeof body.last_name === 'string' ? body.last_name.trim() : '';
    if (!cleaned) {
      errors.last_name = ['Last name cannot be blank.'];
    } else {
      user.last_name = cleaned;
    }
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  user.updated_at = nowIso();
  res.status(200).json(serializeUser(user));
});
