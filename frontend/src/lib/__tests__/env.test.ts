import { describe, expect, it } from 'vitest';
import {
  extractHostname,
  isLoopbackHostname,
  normalizeBaseUrl,
  resolveApiBaseUrl,
} from '../env';

describe('env: resolveApiBaseUrl', () => {
  const REMOTE_PREVIEW_HOST = 'ais-dev-uerad5ed7wprcqbtdz2t5r-1000627750988.asia-southeast1.run.app';

  it('resolves to /api when no API URL is configured or empty', () => {
    expect(resolveApiBaseUrl(undefined, REMOTE_PREVIEW_HOST)).toBe('/api');
    expect(resolveApiBaseUrl('', REMOTE_PREVIEW_HOST)).toBe('/api');
    expect(resolveApiBaseUrl('   ', REMOTE_PREVIEW_HOST)).toBe('/api');
    expect(resolveApiBaseUrl(null, REMOTE_PREVIEW_HOST)).toBe('/api');
  });

  it('falls back to /api when remote preview hostname has a configured 127.0.0.1 API', () => {
    expect(
      resolveApiBaseUrl('http://127.0.0.1:8000/api', REMOTE_PREVIEW_HOST),
    ).toBe('/api');
    expect(
      resolveApiBaseUrl('http://127.0.0.1:3000/api/', REMOTE_PREVIEW_HOST),
    ).toBe('/api');
  });

  it('falls back to /api when remote preview hostname has a configured localhost API', () => {
    expect(
      resolveApiBaseUrl('http://localhost:8000/api', REMOTE_PREVIEW_HOST),
    ).toBe('/api');
    expect(
      resolveApiBaseUrl('https://localhost:8443/api', REMOTE_PREVIEW_HOST),
    ).toBe('/api');
    expect(
      resolveApiBaseUrl('http://app.localhost:8000/api', REMOTE_PREVIEW_HOST),
    ).toBe('/api');
  });

  it('preserves configured 127.0.0.1 API when frontend is running on localhost or 127.0.0.1', () => {
    expect(
      resolveApiBaseUrl('http://127.0.0.1:8000/api', 'localhost'),
    ).toBe('http://127.0.0.1:8000/api');
    expect(
      resolveApiBaseUrl('http://127.0.0.1:8000/api', '127.0.0.1'),
    ).toBe('http://127.0.0.1:8000/api');
    expect(
      resolveApiBaseUrl('http://localhost:8000/api', 'localhost'),
    ).toBe('http://localhost:8000/api');
  });

  it('preserves valid remote API URLs on both remote and local hosts', () => {
    expect(
      resolveApiBaseUrl('https://api.skilltojob.dev/api', REMOTE_PREVIEW_HOST),
    ).toBe('https://api.skilltojob.dev/api');
    expect(
      resolveApiBaseUrl('https://api.skilltojob.dev/api/', 'localhost'),
    ).toBe('https://api.skilltojob.dev/api');
    expect(
      resolveApiBaseUrl('/api/v1', REMOTE_PREVIEW_HOST),
    ).toBe('/api/v1');
  });

  it('handles IPv6 loopback correctly', () => {
    // Remote preview with IPv6 loopback targets -> fallback to /api
    expect(
      resolveApiBaseUrl('http://[::1]:8000/api', REMOTE_PREVIEW_HOST),
    ).toBe('/api');

    // Local frontend with IPv6 loopback -> preserved
    expect(
      resolveApiBaseUrl('http://[::1]:8000/api', 'localhost'),
    ).toBe('http://[::1]:8000/api');
    expect(
      resolveApiBaseUrl('http://[::1]:8000/api', '::1'),
    ).toBe('http://[::1]:8000/api');
  });

  it('handles non-browser (null hostname) execution gracefully', () => {
    // When window is unavailable (SSR/Node), preserve configured URL or fallback to /api
    expect(resolveApiBaseUrl('http://127.0.0.1:8000/api', null)).toBe('http://127.0.0.1:8000/api');
    expect(resolveApiBaseUrl(undefined, null)).toBe('/api');
  });
});

describe('env helpers: isLoopbackHostname, extractHostname, normalizeBaseUrl', () => {
  it('detects loopback hostnames accurately', () => {
    expect(isLoopbackHostname('localhost')).toBe(true);
    expect(isLoopbackHostname('LocalHost')).toBe(true);
    expect(isLoopbackHostname('subdomain.localhost')).toBe(true);
    expect(isLoopbackHostname('127.0.0.1')).toBe(true);
    expect(isLoopbackHostname('127.0.0.2')).toBe(true);
    expect(isLoopbackHostname('0.0.0.0')).toBe(true);
    expect(isLoopbackHostname('::1')).toBe(true);
    expect(isLoopbackHostname('[::1]')).toBe(true);

    expect(isLoopbackHostname('ais-dev.run.app')).toBe(false);
    expect(isLoopbackHostname('skilltojob.dev')).toBe(false);
    expect(isLoopbackHostname('api.example.com')).toBe(false);
    expect(isLoopbackHostname(null)).toBe(false);
    expect(isLoopbackHostname('')).toBe(false);
  });

  it('extracts hostnames from absolute URLs and returns null for relative paths', () => {
    expect(extractHostname('http://127.0.0.1:8000/api')).toBe('127.0.0.1');
    expect(extractHostname('https://localhost:3000')).toBe('localhost');
    expect(extractHostname('http://[::1]:8000/api')).toBe('::1');
    expect(extractHostname('//cdn.example.com/api')).toBe('cdn.example.com');
    expect(extractHostname('/api')).toBeNull();
    expect(extractHostname('api/v1')).toBeNull();
  });

  it('normalizes base URLs by stripping trailing slashes', () => {
    expect(normalizeBaseUrl('/api/')).toBe('/api');
    expect(normalizeBaseUrl('/api///')).toBe('/api');
    expect(normalizeBaseUrl('http://127.0.0.1:8000/api/')).toBe('http://127.0.0.1:8000/api');
    expect(normalizeBaseUrl('  /api  ')).toBe('/api');
  });
});
