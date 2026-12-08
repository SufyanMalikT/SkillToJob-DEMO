import type { AuthTokens } from './types';

const ACCESS_TOKEN_KEY = 'skilltojob_access_token';
const REFRESH_TOKEN_KEY = 'skilltojob_refresh_token';

/**
 * Token storage backed by sessionStorage (never localStorage).
 *
 * Security note: sessionStorage reduces persistence across browser restarts,
 * but remains accessible to same-origin JavaScript if an XSS vulnerability
 * exists. HttpOnly cookies should be evaluated for future hardening.
 */
function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.sessionStorage;
}

export function getAccessToken(): string | null {
  return getStorage()?.getItem(ACCESS_TOKEN_KEY) ?? null;
}

export function getRefreshToken(): string | null {
  return getStorage()?.getItem(REFRESH_TOKEN_KEY) ?? null;
}

export function setTokens(tokens: AuthTokens): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  storage.setItem(ACCESS_TOKEN_KEY, tokens.access);
  storage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
}

export function clearTokens(): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  storage.removeItem(ACCESS_TOKEN_KEY);
  storage.removeItem(REFRESH_TOKEN_KEY);
}
