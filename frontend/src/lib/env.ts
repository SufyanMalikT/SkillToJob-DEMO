const DEFAULT_API_BASE_URL = '/api';

/**
 * Normalizes a base URL by trimming whitespace and removing trailing slashes.
 */
export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/**
 * Checks if a hostname corresponds to a local loopback interface.
 */
export function isLoopbackHostname(rawHost: string | null | undefined): boolean {
  if (!rawHost) {
    return false;
  }
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) {
    return true;
  }
  if (host === '127.0.0.1' || host === '0.0.0.0') {
    return true;
  }
  if (/^127(?:\.\d{1,3}){3}$/.test(host)) {
    return true;
  }
  if (host === '::1' || host === '::' || host === '0000:0000:0000:0000:0000:0000:0000:0001') {
    return true;
  }
  return false;
}

/**
 * Extracts the hostname from an absolute or protocol-relative URL string.
 * Returns null for relative paths (e.g. '/api').
 */
export function extractHostname(urlStr: string): string | null {
  try {
    if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:|\/\//.test(urlStr)) {
      return null;
    }
    const parsed = new URL(urlStr, 'http://relative-check.internal');
    return parsed.hostname.replace(/^\[|\]$/g, '');
  } catch {
    return null;
  }
}

/**
 * Safely retrieves the browser window's current hostname without throwing in
 * non-browser (Node, SSR, web worker) or restricted environments.
 */
export function getBrowserHostname(): string | null {
  if (
    typeof window !== 'undefined' &&
    window.location &&
    typeof window.location.hostname === 'string'
  ) {
    return window.location.hostname;
  }
  return null;
}

/**
 * Resolves the effective API base URL.
 *
 * Rules:
 * 1. Default to DEFAULT_API_BASE_URL ('/api') when no URL is configured.
 * 2. If the configured API URL targets a loopback hostname (e.g. 127.0.0.1, localhost, [::1])
 *    but the frontend is executing on a remote / non-loopback hostname (such as an AI Studio preview URL),
 *    fall back to same-origin '/api' to prevent mixed-content or unroutable client requests.
 * 3. Preserve intentional local development configurations (e.g. localhost:5173 calling 127.0.0.1:8000/api).
 * 4. Preserve valid remote API URLs (e.g. https://api.skilltojob.dev/api).
 */
export function resolveApiBaseUrl(
  configuredUrl: string | undefined | null = import.meta.env.VITE_API_BASE_URL,
  frontendHostname: string | null = getBrowserHostname(),
): string {
  const trimmed = configuredUrl?.trim();
  if (!trimmed) {
    return DEFAULT_API_BASE_URL;
  }

  const configuredHost = extractHostname(trimmed);
  if (configuredHost && isLoopbackHostname(configuredHost)) {
    if (frontendHostname && !isLoopbackHostname(frontendHostname)) {
      return DEFAULT_API_BASE_URL;
    }
  }

  return normalizeBaseUrl(trimmed);
}

export const env = {
  apiBaseUrl: resolveApiBaseUrl(),
} as const;
