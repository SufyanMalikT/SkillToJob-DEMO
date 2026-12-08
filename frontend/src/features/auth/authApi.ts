import { buildApiUrl } from '../../services/api';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './tokenStorage';
import type {
  AuthResponse,
  AuthTokens,
  AuthUser,
  FieldErrors,
  LoginPayload,
  ProfileUpdatePayload,
  RegisterPayload,
} from './types';

export class AuthApiError extends Error {
  status: number;
  fieldErrors: FieldErrors;

  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let inFlightRefresh: Promise<AuthTokens | null> | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function notifyUnauthorized(): void {
  clearTokens();
  unauthorizedHandler?.();
}

async function parseErrorResponse(response: Response): Promise<AuthApiError> {
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return new AuthApiError(response.statusText || 'Request failed.', response.status);
  }

  if (typeof data !== 'object' || data === null) {
    return new AuthApiError('An unexpected error occurred.', response.status);
  }

  const record = data as Record<string, unknown>;
  const fieldErrors: FieldErrors = {};

  for (const [key, value] of Object.entries(record)) {
    if (key === 'detail') {
      continue;
    }
    if (Array.isArray(value)) {
      fieldErrors[key] = value.map(String);
    } else if (typeof value === 'string') {
      fieldErrors[key] = [value];
    }
  }

  let message = 'Request failed.';
  if (typeof record.detail === 'string') {
    message = record.detail;
  } else if (Array.isArray(record.non_field_errors) && record.non_field_errors.length > 0) {
    message = String(record.non_field_errors[0]);
  } else {
    const firstFieldMessage = Object.values(fieldErrors)[0]?.[0];
    if (firstFieldMessage) {
      message = firstFieldMessage;
    }
  }

  return new AuthApiError(message, response.status, fieldErrors);
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as T;
}

export async function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/v1/auth/register/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/v1/auth/login/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function refreshAccessToken(refreshToken: string): Promise<AuthTokens> {
  const response = await requestJson<{ access: string; refresh?: string }>('/v1/auth/refresh/', {
    method: 'POST',
    body: JSON.stringify({ refresh: refreshToken }),
  });

  return {
    access: response.access,
    refresh: response.refresh ?? refreshToken,
  };
}

export async function logoutUser(refreshToken: string, accessToken: string): Promise<void> {
  await requestJson<{ detail: string }>('/v1/auth/logout/', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ refresh: refreshToken }),
  });
}

async function performSingleRefresh(): Promise<AuthTokens | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    notifyUnauthorized();
    return null;
  }

  inFlightRefresh = (async () => {
    try {
      const tokens = await refreshAccessToken(refreshToken);
      setTokens(tokens);
      return tokens;
    } catch {
      notifyUnauthorized();
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

/**
 * Executes an authenticated request with automatic single-retry access token refresh.
 * Prevents infinite refresh loops by retrying at most once per request.
 */
export async function authenticatedRequest<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true,
): Promise<T> {
  let accessToken = getAccessToken();

  if (!accessToken && allowRetry) {
    const refreshed = await performSingleRefresh();
    if (!refreshed) {
      throw new AuthApiError('Authentication required.', 401);
    }
    accessToken = refreshed.access;
  }

  if (!accessToken) {
    throw new AuthApiError('Authentication required.', 401);
  }

  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
  });

  if (response.status === 401 && allowRetry) {
    const refreshed = await performSingleRefresh();
    if (!refreshed) {
      throw new AuthApiError('Session expired. Please sign in again.', 401);
    }
    return authenticatedRequest<T>(path, options, false);
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  return authenticatedRequest<AuthUser>('/v1/auth/me/', { method: 'GET' });
}

export async function updateCurrentUser(payload: ProfileUpdatePayload): Promise<AuthUser> {
  return authenticatedRequest<AuthUser>('/v1/auth/me/', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
