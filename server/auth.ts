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
  store,
  type UserRecord,
  type UserRole,
} from './store.ts';

export interface JwtPayload {
  user_id: string;
  token_type: 'access' | 'refresh';
  jti: string;
  token_version: number;
  sub?: string;
  iss?: string;
  aud?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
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

  return {
    user_id: payload.user_id.trim(),
    token_type: payload.token_type,
    jti: payload.jti.trim(),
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

export function issueTokens(user: UserRecord) {
  const config = getAuthConfig();
  const access = jwt.sign(
    {
      user_id: user.id,
      token_type: 'access',
      jti: randomUUID(),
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
      jti: randomUUID(),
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
  const user = store.users.get(decoded.user_id);
  if (!user || !user.is_active) {
    res.status(401).json({ detail: 'User not found or inactive.' });
    return;
  }
  if (!isTokenVersionValid(decoded, user)) {
    res.status(401).json({ detail: 'Given token not valid for any token type.' });
    return;
  }
  req.user = user;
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

authRouter.post('/refresh/', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const refresh = typeof body.refresh === 'string' ? body.refresh.trim() : '';
  if (!refresh) {
    res.status(400).json({ refresh: ['This field is required.'] });
    return;
  }

  if (store.blacklistedRefreshTokens.has(refresh)) {
    res.status(401).json({ detail: 'Token is blacklisted.' });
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
  const user = store.users.get(decoded.user_id);
  if (!user || !user.is_active) {
    store.blacklistedRefreshTokens.add(refresh);
    res.status(401).json({ detail: 'User not found or inactive.' });
    return;
  }
  if (!isTokenVersionValid(decoded, user)) {
    store.blacklistedRefreshTokens.add(refresh);
    res.status(401).json({ detail: 'Token is no longer valid.' });
    return;
  }
  store.blacklistedRefreshTokens.add(refresh);
  res.status(200).json(issueTokens(user));
});

authRouter.post('/logout/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const refresh = typeof body.refresh === 'string' ? body.refresh.trim() : '';
  if (!refresh) {
    res.status(400).json({ refresh: ['Refresh token is required.'] });
    return;
  }

  const result = verifyAuthToken(refresh);
  if (
    !result.success ||
    result.payload.token_type !== 'refresh' ||
    store.blacklistedRefreshTokens.has(refresh)
  ) {
    res.status(400).json({ refresh: ['Token is invalid or expired.'] });
    return;
  }
  store.blacklistedRefreshTokens.add(refresh);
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
