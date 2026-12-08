import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthApiError,
  authenticatedRequest,
  loginUser,
  logoutUser,
  refreshAccessToken,
  registerUser,
  setUnauthorizedHandler,
} from '../authApi';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '../tokenStorage';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('tokenStorage', () => {
  it('stores and clears tokens in sessionStorage without touching localStorage', () => {
    const localSetSpy = vi.spyOn(Storage.prototype, 'setItem');
    setTokens({ access: 'acc-1', refresh: 'ref-1' });

    expect(window.sessionStorage.getItem('skilltojob_access_token')).toBe('acc-1');
    expect(window.sessionStorage.getItem('skilltojob_refresh_token')).toBe('ref-1');
    expect(window.localStorage.getItem('skilltojob_access_token')).toBeNull();
    expect(getAccessToken()).toBe('acc-1');
    expect(getRefreshToken()).toBe('ref-1');

    clearTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    localSetSpy.mockRestore();
  });
});

describe('authApi', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
    setUnauthorizedHandler(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls register, login, refresh, and logout endpoints with expected payloads', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            user: { id: 'u-1', email: 'a@b.com', role: 'CANDIDATE' },
            tokens: { access: 'a1', refresh: 'r1' },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          user: { id: 'u-1', email: 'a@b.com', role: 'CANDIDATE' },
          tokens: { access: 'a2', refresh: 'r2' },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ access: 'a3', refresh: 'r3' }))
      .mockResolvedValueOnce(jsonResponse({ detail: 'Successfully logged out.' }));

    const reg = await registerUser({
      email: 'a@b.com',
      password: 'Password123!',
      first_name: 'Ada',
      last_name: 'Lovelace',
      role: 'CANDIDATE',
    });
    expect(reg.tokens.access).toBe('a1');

    const login = await loginUser({ email: 'a@b.com', password: 'Password123!' });
    expect(login.tokens.refresh).toBe('r2');

    const refreshed = await refreshAccessToken('r2');
    expect(refreshed).toEqual({ access: 'a3', refresh: 'r3' });

    await logoutUser('r3', 'a3');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('parses DRF field and detail errors into AuthApiError', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ email: ['A user with this email address already exists.'] }, 400),
    );

    await expect(
      registerUser({
        email: 'dup@example.com',
        password: 'Password123!',
        first_name: 'Ada',
        last_name: 'Lovelace',
        role: 'CANDIDATE',
      }),
    ).rejects.toMatchObject({
      name: 'AuthApiError',
      status: 400,
      message: 'A user with this email address already exists.',
      fieldErrors: { email: ['A user with this email address already exists.'] },
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Invalid email or password.' }, 401));
    await expect(loginUser({ email: 'x@y.com', password: 'wrong' })).rejects.toBeInstanceOf(
      AuthApiError,
    );
  });

  it('refreshes an expired access token once and retries concurrent requests safely', async () => {
    setTokens({ access: 'expired-access', refresh: 'valid-refresh' });

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/v1/auth/refresh/')) {
        return jsonResponse({ access: 'new-access', refresh: 'rotated-refresh' });
      }

      if (url.endsWith('/v1/auth/me/')) {
        if (authHeader === 'Bearer expired-access') {
          return jsonResponse({ detail: 'Token is expired' }, 401);
        }
        if (authHeader === 'Bearer new-access') {
          return jsonResponse({ id: 'u-1', email: 'ada@example.com', role: 'CANDIDATE' });
        }
      }

      return jsonResponse({ detail: 'Unexpected call' }, 500);
    });

    const [first, second] = await Promise.all([
      authenticatedRequest<{ email: string }>('/v1/auth/me/'),
      authenticatedRequest<{ email: string }>('/v1/auth/me/'),
    ]);

    expect(first.email).toBe('ada@example.com');
    expect(second.email).toBe('ada@example.com');
    expect(getAccessToken()).toBe('new-access');
    expect(getRefreshToken()).toBe('rotated-refresh');

    const refreshCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/v1/auth/refresh/'));
    expect(refreshCalls).toHaveLength(1);
  });

  it('prevents infinite refresh loops and triggers unauthorized cleanup when refresh fails', async () => {
    setTokens({ access: 'expired-access', refresh: 'blacklisted-refresh' });
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/refresh/')) {
        return jsonResponse({ detail: 'Token is blacklisted' }, 401);
      }
      return jsonResponse({ detail: 'Unauthorized' }, 401);
    });

    await expect(authenticatedRequest('/v1/auth/me/')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });
});
