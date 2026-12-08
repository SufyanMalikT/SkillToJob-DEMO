import type { AuthTokens } from './types';

const ACCESS_TOKEN_KEY = 'skilltojob_access_token';
const REFRESH_TOKEN_KEY = 'skilltojob_refresh_token';

// In-memory fallback map used when sessionStorage is inaccessible or throws SecurityError
const inMemoryStore = new Map<string, string>();
let isSessionStorageAvailable: boolean | null = null;

/**
 * Safely tests whether sessionStorage is accessible and writable,
 * catching SecurityError, DOMException, or QuotaExceededError in restricted
 * iframes or strict browser storage policies.
 */
function testSessionStorage(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const storage = window.sessionStorage;
    if (!storage) {
      return false;
    }
    const testKey = '__stj_storage_probe__';
    storage.setItem(testKey, '1');
    storage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

function hasSessionStorage(): boolean {
  if (isSessionStorageAvailable === null) {
    isSessionStorageAvailable = testSessionStorage();
  }
  return isSessionStorageAvailable;
}

/**
 * Resets storage availability detection and clears in-memory state.
 * Exported primarily for unit testing restricted environments.
 */
export function resetTokenStorageForTesting(): void {
  isSessionStorageAvailable = null;
  inMemoryStore.clear();
}

/**
 * Token storage backed by sessionStorage (never localStorage) with a transparent
 * in-memory fallback if sessionStorage access is restricted or throws SecurityError.
 *
 * Security note: sessionStorage reduces persistence across browser restarts,
 * but remains accessible to same-origin JavaScript if an XSS vulnerability
 * exists. HttpOnly cookies should be evaluated for future production hardening.
 */
export function getAccessToken(): string | null {
  if (hasSessionStorage()) {
    try {
      return window.sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? null;
    } catch {
      // Fall through to in-memory store if sessionStorage throws on read
    }
  }
  return inMemoryStore.get(ACCESS_TOKEN_KEY) ?? null;
}

export function getRefreshToken(): string | null {
  if (hasSessionStorage()) {
    try {
      return window.sessionStorage.getItem(REFRESH_TOKEN_KEY) ?? null;
    } catch {
      // Fall through to in-memory store if sessionStorage throws on read
    }
  }
  return inMemoryStore.get(REFRESH_TOKEN_KEY) ?? null;
}

export function setTokens(tokens: AuthTokens): void {
  inMemoryStore.set(ACCESS_TOKEN_KEY, tokens.access);
  inMemoryStore.set(REFRESH_TOKEN_KEY, tokens.refresh);

  if (hasSessionStorage()) {
    try {
      window.sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
      window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
    } catch {
      // In-memory store retains tokens even if sessionStorage write fails
    }
  }
}

export function clearTokens(): void {
  inMemoryStore.delete(ACCESS_TOKEN_KEY);
  inMemoryStore.delete(REFRESH_TOKEN_KEY);

  if (hasSessionStorage()) {
    try {
      window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
      window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // Ignore errors when clearing restricted storage
    }
  }
}
