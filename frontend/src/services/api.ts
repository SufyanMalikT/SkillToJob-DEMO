import { env } from '../lib/env';

export const API_BASE_URL = env.apiBaseUrl;

/**
 * Resolves a relative API path against the configured VITE_API_BASE_URL.
 */
export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
