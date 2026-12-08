import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  resetTokenStorageForTesting,
  setTokens,
} from '../tokenStorage';

describe('tokenStorage hardening and fallback', () => {
  beforeEach(() => {
    resetTokenStorageForTesting();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetTokenStorageForTesting();
    window.sessionStorage.clear();
  });

  it('stores and retrieves tokens in standard sessionStorage and never touches localStorage', () => {
    const localSetSpy = vi.spyOn(Storage.prototype, 'setItem');
    setTokens({ access: 'access-token-123', refresh: 'refresh-token-456' });

    expect(window.sessionStorage.getItem('skilltojob_access_token')).toBe('access-token-123');
    expect(window.sessionStorage.getItem('skilltojob_refresh_token')).toBe('refresh-token-456');
    expect(window.localStorage.getItem('skilltojob_access_token')).toBeNull();

    expect(getAccessToken()).toBe('access-token-123');
    expect(getRefreshToken()).toBe('refresh-token-456');

    clearTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(window.sessionStorage.getItem('skilltojob_access_token')).toBeNull();
    localSetSpy.mockRestore();
  });

  it('transparently falls back to in-memory store when window.sessionStorage throws SecurityError on access', () => {
    // Simulate restricted iframe / third-party storage block where accessing window.sessionStorage throws SecurityError
    const originalSessionStorage = window.sessionStorage;
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });

    resetTokenStorageForTesting();

    // Does not throw
    expect(() => {
      setTokens({ access: 'fallback-acc', refresh: 'fallback-ref' });
    }).not.toThrow();

    expect(getAccessToken()).toBe('fallback-acc');
    expect(getRefreshToken()).toBe('fallback-ref');

    // Clear works seamlessly
    clearTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();

    // Restore window.sessionStorage
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: originalSessionStorage,
      writable: true,
    });
  });

  it('transparently preserves tokens in memory when sessionStorage.setItem throws QuotaExceededError or SecurityError', () => {
    vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });

    resetTokenStorageForTesting();

    expect(() => {
      setTokens({ access: 'mem-acc', refresh: 'mem-ref' });
    }).not.toThrow();

    expect(getAccessToken()).toBe('mem-acc');
    expect(getRefreshToken()).toBe('mem-ref');

    clearTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });
});
