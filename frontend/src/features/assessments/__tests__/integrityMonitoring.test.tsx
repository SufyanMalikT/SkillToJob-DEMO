import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTokens } from '../../auth/tokenStorage';
import { useCameraIntegrityMonitor } from '../hooks/useCameraIntegrityMonitor';
import { useScreenIntegrityMonitor } from '../hooks/useScreenIntegrityMonitor';
import type { FaceDetectorInstance } from '../integrity/faceDetectionEngine';
import { AssessmentAttemptPage } from '../pages/AssessmentAttemptPage';
import { AssessmentDetailPage } from '../pages/AssessmentDetailPage';
import type {
  AssessmentAttempt,
  CandidateAssessmentDetail,
} from '../types';
import {
  CAMERA_DIAGNOSTIC_MESSAGES,
  sanitizeDiagnosticErrorMessage,
} from '../integrity/cameraDiagnostics';

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: vi.fn().mockRejectedValue(new Error('CDN script loading disabled in JSDOM tests')),
  },
  FaceDetector: {
    createFromOptions: vi.fn().mockRejectedValue(new Error('CDN script loading disabled in JSDOM tests')),
  },
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setDocumentVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

interface MockTrack {
  kind: string;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

function createMockMediaStream() {
  const videoTrack: MockTrack = {
    kind: 'video',
    stop: vi.fn(),
    onended: null,
  };
  const stream = {
    getTracks: () => [videoTrack],
    getVideoTracks: () => [videoTrack],
  } as unknown as MediaStream;

  return { stream, videoTrack };
}

interface EnvRestoreHandle {
  restore: () => void;
}

function stubWindowTop(value: Window): EnvRestoreHandle {
  const original = Object.getOwnPropertyDescriptor(window, 'top');
  Object.defineProperty(window, 'top', {
    configurable: true,
    get: () => value,
  });
  return {
    restore: () => {
      if (original) {
        Object.defineProperty(window, 'top', original);
      }
    },
  };
}

function stubPermissionsApi(
  value: { query: (desc: PermissionDescriptor) => Promise<{ state: PermissionState }> } | undefined,
): EnvRestoreHandle {
  const original = Object.getOwnPropertyDescriptor(navigator, 'permissions');
  if (value === undefined) {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: undefined,
    });
  } else {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value,
    });
  }
  return {
    restore: () => {
      if (original) {
        Object.defineProperty(navigator, 'permissions', original);
      } else {
        delete (navigator as unknown as { permissions?: unknown }).permissions;
      }
    },
  };
}

function stubPermissionsPolicy(
  value: { allowsFeature: (feature: string) => boolean } | undefined,
): EnvRestoreHandle {
  const original = Object.getOwnPropertyDescriptor(document, 'permissionsPolicy');
  Object.defineProperty(document, 'permissionsPolicy', {
    configurable: true,
    value,
  });
  return {
    restore: () => {
      if (original) {
        Object.defineProperty(document, 'permissionsPolicy', original);
      } else {
        delete (document as unknown as { permissionsPolicy?: unknown }).permissionsPolicy;
      }
    },
  };
}

function stubSecureContext(value: boolean): EnvRestoreHandle {
  const original = Object.getOwnPropertyDescriptor(window, 'isSecureContext');
  Object.defineProperty(window, 'isSecureContext', {
    configurable: true,
    get: () => value,
  });
  return {
    restore: () => {
      if (original) {
        Object.defineProperty(window, 'isSecureContext', original);
      } else {
        delete (window as unknown as { isSecureContext?: unknown }).isSecureContext;
      }
    },
  };
}

describe('Phase 1 — Assessment Integrity Monitoring (Frontend)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const assessmentDetail: CandidateAssessmentDetail = {
    id: 'assess-1',
    title: 'Backend API Architecture',
    slug: 'backend-api-architecture',
    description: 'Demonstrate REST pagination and transactional integrity.',
    instructions: 'Complete all practical tasks carefully.',
    skills: [{ id: 'skill-1', name: 'Python', category: 'Backend' }],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 3,
    passing_score: 75,
    status: 'PUBLISHED',
    task_count: 1,
    attempts_used: 0,
    active_attempt_id: null,
    published_at: '2026-12-07T00:00:00Z',
  };

  const protectedTasks = [
    {
      id: 'task-1',
      title: 'HTTP Status Selection',
      prompt: 'Which status code confirms resource creation?',
      task_type: 'MULTIPLE_CHOICE' as const,
      order: 1,
      points: 20,
      options: [
        { id: 'opt-200', text: '200 OK' },
        { id: 'opt-201', text: '201 Created' },
      ],
      criteria: [],
    },
  ];

  const activeAttempt: AssessmentAttempt = {
    id: 'attempt-1',
    assessment: 'assess-1',
    assessment_title: 'Backend API Architecture',
    candidate: 'cand-1',
    attempt_number: 1,
    status: 'IN_PROGRESS',
    started_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
    responses: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  function getRecordedEvents() {
    return fetchMock.mock.calls
      .filter(([url]) => String(url).includes('/integrity-events/'))
      .map(([, init]) => JSON.parse(String(init?.body)) as {
        event_type: string;
        category?: string;
        metadata?: Record<string, unknown>;
      });
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () =>
      jsonResponse({
        id: 'evt-1',
        attempt_id: 'attempt-1',
        category: 'BROWSER',
        event_type: 'TAB_HIDDEN',
        recorded_at: new Date().toISOString(),
        metadata: {},
        trust_level: 'CLIENT_OBSERVATION',
      }, 201),
    );
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
    setDocumentVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setDocumentVisibility('visible');
  });

  it('records tab visibility transitions with interruption duration and deduplicates repeated hidden events', async () => {
    const { result } = renderHook(() =>
      useScreenIntegrityMonitor({ attemptId: 'attempt-1', active: true, coalesceWindowMs: 0 }),
    );

    expect(result.current.status).toBe('active');

    act(() => {
      setDocumentVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      // Duplicate hidden transition should be ignored
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => {
      expect(getRecordedEvents()).toHaveLength(1);
    });
    expect(getRecordedEvents()[0]).toMatchObject({
      event_type: 'TAB_HIDDEN',
      category: 'BROWSER',
    });

    act(() => {
      setDocumentVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => {
      expect(getRecordedEvents()).toHaveLength(2);
    });
    expect(getRecordedEvents()[1].event_type).toBe('TAB_VISIBLE');
    expect(typeof getRecordedEvents()[1].metadata?.duration_ms).toBe('number');
  });

  it('records window blur/focus interruptions, deduplicates overlapping tab-hide blur, and cleans up listeners on unmount', async () => {
    const docRemoveSpy = vi.spyOn(document, 'removeEventListener');
    const winRemoveSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() =>
      useScreenIntegrityMonitor({ attemptId: 'attempt-1', active: true, coalesceWindowMs: 0 }),
    );

    // Normal window blur while visible
    act(() => {
      window.dispatchEvent(new Event('blur'));
      // Repeated blur without focus is deduplicated
      window.dispatchEvent(new Event('blur'));
    });

    await waitFor(() => {
      expect(getRecordedEvents()).toHaveLength(1);
    });
    expect(getRecordedEvents()[0].event_type).toBe('WINDOW_BLUR');

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => {
      expect(getRecordedEvents()).toHaveLength(2);
    });
    expect(getRecordedEvents()[1].event_type).toBe('WINDOW_FOCUS');
    expect(typeof getRecordedEvents()[1].metadata?.duration_ms).toBe('number');

    // When document is hidden, a concurrent window blur represents the same interruption and must be skipped
    act(() => {
      setDocumentVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('blur'));
    });

    await waitFor(() => {
      expect(getRecordedEvents()).toHaveLength(3);
    });
    expect(getRecordedEvents()[2].event_type).toBe('TAB_HIDDEN');

    unmount();

    expect(docRemoveSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    expect(winRemoveSpy).toHaveBeenCalledWith('blur', expect.any(Function));
    expect(winRemoveSpy).toHaveBeenCalledWith('focus', expect.any(Function));

    // Events after unmount emit nothing
    act(() => {
      setDocumentVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('blur'));
    });
    expect(getRecordedEvents()).toHaveLength(3);

    docRemoveSpy.mockRestore();
    winRemoveSpy.mockRestore();
  });

  it('coalesces window blur firing before visibilitychange: hidden into a single TAB_HIDDEN event', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() =>
        useScreenIntegrityMonitor({ attemptId: 'attempt-1', active: true, coalesceWindowMs: 150 }),
      );

      // Simulate browser firing window.blur 10ms before visibilitychange: hidden
      act(() => {
        window.dispatchEvent(new Event('blur'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      act(() => {
        setDocumentVisibility('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      });
      // Advance well past coalesce window so any uncanceled blur timer would have fired
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });

      expect(getRecordedEvents().map((e) => e.event_type)).toEqual(['TAB_HIDDEN']);
      expect(result.current.detectedCount).toBe(1);

      act(() => {
        setDocumentVisibility('visible');
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });

      expect(getRecordedEvents().map((e) => e.event_type)).toEqual(['TAB_HIDDEN', 'TAB_VISIBLE']);
      expect(result.current.detectedCount).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('records genuine window blur past coalesce window, suppresses transient blur+focus, and cancels pending blur on unmount', async () => {
    vi.useFakeTimers();
    try {
      const { result, unmount } = renderHook(() =>
        useScreenIntegrityMonitor({ attemptId: 'attempt-1', active: true, coalesceWindowMs: 150 }),
      );

      // Quick blur + focus within 150ms emits nothing
      act(() => {
        window.dispatchEvent(new Event('blur'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      act(() => {
        window.dispatchEvent(new Event('focus'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
      expect(getRecordedEvents()).toHaveLength(0);

      // Genuine blur staying visible >150ms records WINDOW_BLUR then WINDOW_FOCUS
      act(() => {
        window.dispatchEvent(new Event('blur'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(160);
      });
      expect(getRecordedEvents().map((e) => e.event_type)).toEqual(['WINDOW_BLUR']);
      expect(result.current.detectedCount).toBe(1);

      act(() => {
        window.dispatchEvent(new Event('focus'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(getRecordedEvents().map((e) => e.event_type)).toEqual(['WINDOW_BLUR', 'WINDOW_FOCUS']);

      // Unmount while blur timer is pending must cancel it with zero extra events
      act(() => {
        window.dispatchEvent(new Event('blur'));
      });
      unmount();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(getRecordedEvents().map((e) => e.event_type)).toEqual(['WINDOW_BLUR', 'WINDOW_FOCUS']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tracks repeated tab switches cleanly without duplicates and resets counts when attemptId changes', async () => {
    vi.useFakeTimers();
    try {
      const { result, rerender } = renderHook(
        ({ attemptId }: { attemptId: string }) =>
          useScreenIntegrityMonitor({ attemptId, active: true, coalesceWindowMs: 150 }),
        { initialProps: { attemptId: 'attempt-1' } },
      );

      for (let cycle = 0; cycle < 3; cycle += 1) {
        act(() => {
          window.dispatchEvent(new Event('blur'));
        });
        await act(async () => {
          await vi.advanceTimersByTimeAsync(20);
        });
        act(() => {
          setDocumentVisibility('hidden');
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await act(async () => {
          await vi.advanceTimersByTimeAsync(250);
        });
        act(() => {
          setDocumentVisibility('visible');
          document.dispatchEvent(new Event('visibilitychange'));
          window.dispatchEvent(new Event('focus'));
        });
        await act(async () => {
          await vi.advanceTimersByTimeAsync(250);
        });
      }

      expect(getRecordedEvents().map((e) => e.event_type)).toEqual([
        'TAB_HIDDEN',
        'TAB_VISIBLE',
        'TAB_HIDDEN',
        'TAB_VISIBLE',
        'TAB_HIDDEN',
        'TAB_VISIBLE',
      ]);
      expect(result.current.detectedCount).toBe(3);
      expect(result.current.recordedCount).toBe(3);
      expect(result.current.failedCount).toBe(0);

      rerender({ attemptId: 'attempt-2' });
      expect(result.current.detectedCount).toBe(0);
      expect(result.current.recordedCount).toBe(0);
      expect(result.current.failedCount).toBe(0);
      expect(result.current.lastEventType).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses keepalive on integrity POSTs, preserves Authorization, logs safe dev diagnostics on failure, and distinguishes detected vs recorded counts', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let shouldFail = true;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/integrity-events/')) {
        if (shouldFail) {
          return jsonResponse({ detail: 'Rate limit exceeded.' }, 429);
        }
        return jsonResponse({
          id: 'evt-ok',
          attempt_id: 'attempt-1',
          category: 'BROWSER',
          event_type: 'TAB_HIDDEN',
          recorded_at: new Date().toISOString(),
          metadata: {},
          trust_level: 'CLIENT_OBSERVATION',
        }, 201);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    try {
      const { result } = renderHook(() =>
        useScreenIntegrityMonitor({ attemptId: 'attempt-1', active: true, coalesceWindowMs: 0 }),
      );

      // Failed submission: detected increments, recorded stays 0, failed increments, safe warn emitted
      act(() => {
        setDocumentVisibility('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      });

      await waitFor(() => {
        expect(result.current.failedCount).toBe(1);
      });
      expect(result.current.interruptionCount).toBe(1);
      expect(result.current.detectedCount).toBe(1);
      expect(result.current.recordedCount).toBe(0);

      // Verify keepalive and Authorization header were set without changing payload contract
      const failedCall = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/integrity-events/'),
      );
      expect(failedCall).toBeDefined();
      const requestInit = failedCall?.[1];
      expect(requestInit?.keepalive).toBe(true);
      const headers = new Headers(requestInit?.headers);
      expect(headers.get('Authorization')).toBe('Bearer valid-access');

      // Verify safe dev diagnostic without exposing tokens or secrets
      expect(warnSpy).toHaveBeenCalledTimes(1);
      const loggedPayload = JSON.stringify(warnSpy.mock.calls[0]);
      expect(loggedPayload).toContain('TAB_HIDDEN');
      expect(loggedPayload).toContain('429');
      expect(loggedPayload).not.toContain('valid-access');
      expect(loggedPayload).not.toContain('Bearer');

      // Recover on next interruption: recordedCount increments without breaking monitor
      shouldFail = false;
      act(() => {
        setDocumentVisibility('visible');
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await waitFor(() => {
        expect(result.current.recordedCount).toBe(0);
        expect(getRecordedEvents()).toHaveLength(2);
      });

      act(() => {
        setDocumentVisibility('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await waitFor(() => {
        expect(result.current.recordedCount).toBe(1);
      });
      expect(result.current.detectedCount).toBe(2);
      expect(result.current.failedCount).toBe(1);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('handles top-level browser permission denial and detector failure without pretending camera monitoring is active', async () => {
    const permRestore = stubPermissionsApi({
      query: vi.fn().mockResolvedValue({ state: 'denied' }),
    });
    const policyRestore = stubPermissionsPolicy({
      allowsFeature: vi.fn().mockReturnValue(true),
    });
    const secureRestore = stubSecureContext(true);

    try {
      const deniedError = new DOMException('Permission denied', 'NotAllowedError');
      const getUserMediaMock = vi.fn().mockRejectedValueOnce(deniedError);
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: getUserMediaMock },
      });

      const { result, rerender } = renderHook(
        ({ active }) =>
          useCameraIntegrityMonitor({
            attemptId: 'attempt-1',
            active,
            detectorFactory: vi.fn(),
          }),
        { initialProps: { active: true } },
      );

      expect(result.current.status).toBe('off');
      expect(result.current.diagnosticCode).toBeNull();

      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('denied');
      expect(result.current.diagnosticCode).toBe('PERMISSION_DENIED');
      expect(result.current.diagnostics).toMatchObject({
        code: 'PERMISSION_DENIED',
        errorName: 'NotAllowedError',
        isSecureContext: true,
        isEmbedded: false,
        cameraPolicyAllowed: true,
        permissionQueryState: 'denied',
      });
      expect(result.current.statusDetail).toBe(CAMERA_DIAGNOSTIC_MESSAGES.PERMISSION_DENIED);
      await waitFor(() => {
        expect(getRecordedEvents().some((e) => e.event_type === 'CAMERA_PERMISSION_DENIED')).toBe(
          true,
        );
      });

      // Detector initialization failure releases acquired stream tracks
      const { stream, videoTrack } = createMockMediaStream();
      getUserMediaMock.mockResolvedValueOnce(stream);

      const { result: unavailableResult } = renderHook(() =>
        useCameraIntegrityMonitor({
          attemptId: 'attempt-1',
          active: true,
          detectorFactory: vi.fn().mockRejectedValue(new Error('No WASM support')),
        }),
      );

      await act(async () => {
        await unavailableResult.current.startCameraMonitoring();
      });

      expect(unavailableResult.current.status).toBe('unavailable');
      expect(unavailableResult.current.diagnosticCode).toBe('DETECTOR_INITIALIZATION_FAILED');
      expect(unavailableResult.current.statusDetail).toBe(
        CAMERA_DIAGNOSTIC_MESSAGES.DETECTOR_INITIALIZATION_FAILED,
      );
      expect(videoTrack.stop).toHaveBeenCalledTimes(1);

      rerender({ active: false });
      expect(result.current.status).toBe('off');
      expect(result.current.diagnosticCode).toBeNull();
    } finally {
      permRestore.restore();
      policyRestore.restore();
      secureRestore.restore();
    }
  });

  it('enforces consecutive sample thresholds, deduplicates repeated face conditions, handles disconnect, and cleans up stream tracks', async () => {
    vi.useFakeTimers();

    const { stream, videoTrack } = createMockMediaStream();
    const getUserMediaMock = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });

    // Sequence of sampled frames:
    // 1: 1 face (streak 1 - no event yet)
    // 2: 0 faces (resets streak, transient single sample - NO FACE_NOT_DETECTED)
    // 3: 1 face (streak 1)
    // 4: 1 face (streak 2 -> emits FACE_DETECTED)
    // 5: 1 face (streak 3 -> deduplicated, NO extra FACE_DETECTED)
    // 6: 0 faces (streak 1)
    // 7: 0 faces (streak 2 -> emits FACE_NOT_DETECTED)
    // 8: 2 faces (streak 1)
    // 9: 2 faces (streak 2 -> emits MULTIPLE_FACES_DETECTED)
    const frameCounts = [1, 0, 1, 1, 1, 0, 0, 2, 2];
    let frameIndex = 0;

    const closeMock = vi.fn();
    const fakeDetector: FaceDetectorInstance = {
      backend: 'mediapipe',
      detect: vi.fn(async () => {
        const count = frameCounts[Math.min(frameIndex, frameCounts.length - 1)];
        frameIndex += 1;
        return {
          faceCount: count,
          confidence: count > 0 ? 0.92 : null,
          backend: 'mediapipe' as const,
        };
      }),
      close: closeMock,
    };

    const { result, unmount } = renderHook(() =>
      useCameraIntegrityMonitor({
        attemptId: 'attempt-1',
        active: true,
        detectionIntervalMs: 1000,
        consecutiveSamplesThreshold: 2,
        detectorFactory: async () => fakeDetector,
      }),
    );

    const mockVideoEl = {
      readyState: 4,
      srcObject: null as MediaStream | null,
      play: vi.fn().mockResolvedValue(undefined),
    } as unknown as HTMLVideoElement;
    (result.current.videoRef as { current: HTMLVideoElement | null }).current = mockVideoEl;

    await act(async () => {
      await result.current.startCameraMonitoring();
    });

    expect(result.current.status).toBe('active');
    expect(mockVideoEl.srcObject).toBe(stream);

    // Advance through ticks 2..9 (tick 1 ran immediately on start)
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }

    const recordedCameraEvents = getRecordedEvents();
    expect(recordedCameraEvents.map((e) => e.event_type)).toEqual([
      'FACE_DETECTED',
      'FACE_NOT_DETECTED',
      'MULTIPLE_FACES_DETECTED',
    ]);
    expect(recordedCameraEvents[2].metadata).toEqual({
      face_count: 2,
      confidence: 0.92,
      detector_backend: 'mediapipe',
    });

    // Simulate track disconnect
    await act(async () => {
      videoTrack.onended?.();
    });

    expect(result.current.status).toBe('disconnected');
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(mockVideoEl.srcObject).toBeNull();
    expect(getRecordedEvents().map((e) => e.event_type)).toContain('CAMERA_DISCONNECTED');

    unmount();
  });

  it('tracks recovery duration_ms on FACE_DETECTED, emits sustained heartbeats, and clears timing on hidden tab suspension', async () => {
    vi.useFakeTimers();
    const { stream } = createMockMediaStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    // 1..2: 0 faces -> emits FACE_NOT_DETECTED
    // 3..6: 0 faces -> sustained heartbeat emitted at 5s elapsed
    // 7..8: 1 face -> emits FACE_DETECTED with duration_ms
    // 9..10: 2 faces -> emits MULTIPLE_FACES_DETECTED
    // Then document.hidden = true invalidates timing before 11..12: 1 face -> FACE_DETECTED omits duration_ms
    const frameCounts = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1];
    let frameIndex = 0;
    const fakeDetector: FaceDetectorInstance = {
      backend: 'mediapipe',
      detect: vi.fn(async () => {
        const count = frameCounts[Math.min(frameIndex, frameCounts.length - 1)];
        frameIndex += 1;
        return { faceCount: count, confidence: 0.9, backend: 'mediapipe' as const };
      }),
      close: vi.fn(),
    };

    const { result, unmount } = renderHook(() =>
      useCameraIntegrityMonitor({
        attemptId: 'attempt-cam-2',
        active: true,
        detectionIntervalMs: 1000,
        consecutiveSamplesThreshold: 2,
        sustainedHeartbeatIntervalMs: 3500,
        detectorFactory: async () => fakeDetector,
      }),
    );

    const mockVideoEl = {
      readyState: 4,
      srcObject: null as MediaStream | null,
      play: vi.fn().mockResolvedValue(undefined),
    } as unknown as HTMLVideoElement;
    (result.current.videoRef as { current: HTMLVideoElement | null }).current = mockVideoEl;

    await act(async () => {
      await result.current.startCameraMonitoring();
    });

    // Advance ticks 2..10
    for (let i = 0; i < 9; i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }

    // Hide document to verify browser suspension invalidates anomaly timing
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });

    // Advance ticks 11..12
    for (let i = 0; i < 2; i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }

    const events = getRecordedEvents();
    const heartbeatAbsence = events.find(
      (ev) => ev.event_type === 'FACE_NOT_DETECTED' && typeof ev.metadata?.duration_ms === 'number',
    );
    expect(heartbeatAbsence?.metadata?.duration_ms).toBeGreaterThanOrEqual(3500);

    const recoveryEvent = events.find((ev) => ev.event_type === 'FACE_DETECTED');
    expect(recoveryEvent?.metadata?.duration_ms).toBeGreaterThanOrEqual(5000);

    const postSuspensionRecovery = events[events.length - 1];
    expect(postSuspensionRecovery.event_type).toBe('FACE_DETECTED');
    expect(postSuspensionRecovery.metadata?.duration_ms).toBeUndefined();

    unmount();
  });

  it('explains integrity monitoring before start and stops monitoring on submission without interrupting save or submit', async () => {
    const user = userEvent.setup();
    const { stream, videoTrack } = createMockMediaStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    // Provide native FaceDetector fallback so AssessmentAttemptPage camera flow works cleanly in JSDOM
    vi.stubGlobal(
      'FaceDetector',
      class {
        async detect() {
          return [{ boundingBox: {} }];
        }
      },
    );

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-1/') && method === 'GET') {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/') && method === 'GET') {
        return jsonResponse(activeAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-1/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-1/integrity-events/') && method === 'POST') {
        // Simulate server failure on integrity telemetry to prove saving/submission is unaffected
        return jsonResponse({ detail: 'Telemetry temporarily unavailable' }, 500);
      }
      if (url.endsWith('/v1/attempts/attempt-1/responses/') && method === 'PUT') {
        return jsonResponse({
          id: 'resp-1',
          attempt: 'attempt-1',
          task_id: 'task-1',
          response_text: '',
          selected_option_id: 'opt-201',
          last_saved_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      if (url.endsWith('/v1/attempts/attempt-1/submit/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'sub-1',
            attempt_id: 'attempt-1',
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            candidate_id: 'cand-1',
            attempt_number: 1,
            status: 'AUTO_GRADED',
            submitted_at: '2026-12-08T10:00:00Z',
            passing_score: 75,
            results_disclosed: true,
            disclosure_status: 'DISCLOSED',
            objective_score: 20,
            objective_max_points: 20,
            objective_percentage: 100,
            manual_max_points: 0,
            total_max_points: 20,
            requires_manual_evaluation: false,
            pending_manual_tasks: 0,
            answered_tasks: 1,
            total_tasks: 1,
            final_score: 20,
            final_percentage: 100,
            passed: true,
            responses_snapshot: [],
            created_at: '2026-12-08T10:00:00Z',
            updated_at: '2026-12-08T10:00:00Z',
          },
          201,
        );
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    // 1. Pre-attempt explanation on AssessmentDetailPage
    const detailRender = render(
      <MemoryRouter initialEntries={['/assessments/assess-1']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Integrity Monitoring Notice')).toBeInTheDocument();
    expect(screen.getByText(/no images, video, or biometric identity data are uploaded/i)).toBeInTheDocument();
    detailRender.unmount();

    // 2. Active attempt workspace
    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Integrity Monitoring')).toBeInTheDocument();
    expect(screen.getByText('Screen Monitoring')).toBeInTheDocument();
    expect(screen.getByText('Off (Optional)')).toBeInTheDocument();

    // Enable optional camera monitoring
    await user.click(screen.getByRole('button', { name: 'Enable Camera Monitoring' }));
    expect(await screen.findByText('Camera Active')).toBeInTheDocument();

    // Even if integrity endpoint returns 500 on blur, saving & submitting work uninterrupted
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });

    await user.click(screen.getByRole('radio', { name: '201 Created' }));
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Progress saved for "HTTP Status Selection".',
    );

    await user.click(screen.getByRole('button', { name: 'Submit Assessment' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Submission' }));

    expect(await screen.findByText('Assessment submitted successfully')).toBeInTheDocument();
    // Monitoring stops and camera track is released on submission
    expect(videoTrack.stop).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Stop Camera Monitoring' })).not.toBeInTheDocument();
  });
});

describe('Phase 2 — Assessment Camera Policy Enforcement (Frontend)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const optionalAssessmentDetail: CandidateAssessmentDetail = {
    id: 'assess-opt',
    title: 'Optional Camera Assessment',
    slug: 'optional-camera-assessment',
    description: 'Camera monitoring is optional here.',
    instructions: 'Complete all tasks.',
    skills: [{ id: 'skill-1', name: 'Python', category: 'Backend' }],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 3,
    passing_score: 75,
    camera_policy: 'OPTIONAL',
    status: 'PUBLISHED',
    task_count: 1,
    attempts_used: 0,
    active_attempt_id: null,
    published_at: '2026-12-07T00:00:00Z',
  };

  const requiredAssessmentDetail: CandidateAssessmentDetail = {
    ...optionalAssessmentDetail,
    id: 'assess-req',
    title: 'Required Camera Assessment',
    slug: 'required-camera-assessment',
    description: 'Requires active camera monitoring before starting.',
    camera_policy: 'REQUIRED',
  };

  const protectedTasks = [
    {
      id: 'task-1',
      title: 'HTTP Status Selection',
      prompt: 'Which status code confirms resource creation?',
      task_type: 'MULTIPLE_CHOICE' as const,
      order: 1,
      points: 20,
      options: [
        { id: 'opt-200', text: '200 OK' },
        { id: 'opt-201', text: '201 Created' },
      ],
      criteria: [],
    },
  ];

  function makeAttempt(
    id: string,
    assessmentId: string,
    cameraPolicy: 'OPTIONAL' | 'REQUIRED',
  ): AssessmentAttempt {
    return {
      id,
      assessment: assessmentId,
      assessment_title:
        cameraPolicy === 'REQUIRED' ? 'Required Camera Assessment' : 'Optional Camera Assessment',
      assessment_camera_policy: cameraPolicy,
      integrity_review_required: false,
      camera_interrupted_at: null,
      candidate: 'cand-1',
      attempt_number: 1,
      status: 'IN_PROGRESS',
      started_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
      responses: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  function makeSubmittedResult(assessmentId: string, attemptId: string) {
    return {
      id: 'sub-1',
      attempt_id: attemptId,
      assessment_id: assessmentId,
      assessment_title: 'Required Camera Assessment',
      candidate_id: 'cand-1',
      attempt_number: 1,
      status: 'AUTO_GRADED',
      submitted_at: '2026-12-09T10:00:00Z',
      passing_score: 75,
      results_disclosed: true,
      disclosure_status: 'DISCLOSED',
      objective_score: 20,
      objective_max_points: 20,
      objective_percentage: 100,
      manual_max_points: 0,
      total_max_points: 20,
      requires_manual_evaluation: false,
      pending_manual_tasks: 0,
      answered_tasks: 1,
      total_tasks: 1,
      final_score: 20,
      final_percentage: 100,
      passed: true,
      responses_snapshot: [],
      created_at: '2026-12-09T10:00:00Z',
      updated_at: '2026-12-09T10:00:00Z',
    };
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
    setDocumentVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setDocumentVisibility('visible');
  });

  it('allows starting and completing an OPTIONAL assessment even when camera permission is denied', async () => {
    const user = userEvent.setup();
    const permRestore = stubPermissionsApi({
      query: vi.fn().mockResolvedValue({ state: 'denied' }),
    });
    try {
      const deniedError = new DOMException('Permission denied', 'NotAllowedError');
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn().mockRejectedValue(deniedError) },
      });

    const optionalAttempt = makeAttempt('attempt-opt', 'assess-opt', 'OPTIONAL');

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-opt/') && method === 'GET') {
        return jsonResponse(optionalAssessmentDetail);
      }
      if (url.endsWith('/v1/assessments/assess-opt/start/') && method === 'POST') {
        return jsonResponse(optionalAttempt, 201);
      }
      if (url.endsWith('/v1/attempts/attempt-opt/') && method === 'GET') {
        return jsonResponse(optionalAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-opt/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-opt/integrity-events/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'evt-1',
            attempt_id: 'attempt-opt',
            category: 'CAMERA',
            event_type: 'CAMERA_PERMISSION_DENIED',
            recorded_at: new Date().toISOString(),
            metadata: {},
            trust_level: 'CLIENT_OBSERVATION',
          },
          201,
        );
      }
      if (url.endsWith('/v1/attempts/attempt-opt/responses/') && method === 'PUT') {
        return jsonResponse({
          id: 'resp-1',
          attempt: 'attempt-opt',
          task_id: 'task-1',
          response_text: '',
          selected_option_id: 'opt-201',
          last_saved_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      if (url.endsWith('/v1/attempts/attempt-opt/submit/') && method === 'POST') {
        return jsonResponse(makeSubmittedResult('assess-opt', 'attempt-opt'), 201);
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-opt/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-opt',
          attempt_number: 1,
          assessment_id: 'assess-opt',
          assessment_title: 'Optional Camera Assessment',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-opt']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const startBtn = await screen.findByRole('button', { name: 'Start Assessment' });
    expect(startBtn).toBeEnabled();
    await user.click(startBtn);

    expect(await screen.findByText('Off (Optional)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enable Camera Monitoring' }));
    expect(await screen.findByText('Permission Denied')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '201 Created' }));
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));
    expect(
      await screen.findByText('Progress saved for "HTTP Status Selection".'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit Assessment' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Submission' }));
    expect(await screen.findByText('Assessment submitted successfully')).toBeInTheDocument();
    } finally {
      permRestore.restore();
    }
  });

  it('discloses REQUIRED camera policy, blocks start on denial, supports retry, and sends camera_ready=true', async () => {
    const user = userEvent.setup();
    const permRestore = stubPermissionsApi({
      query: vi.fn().mockResolvedValue({ state: 'denied' }),
    });
    try {
      const { stream } = createMockMediaStream();
      const deniedError = new DOMException('Permission denied', 'NotAllowedError');
      const getUserMediaMock = vi
        .fn()
        .mockRejectedValueOnce(deniedError)
        .mockResolvedValue(stream);

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: getUserMediaMock },
      });

    vi.stubGlobal(
      'FaceDetector',
      class {
        async detect() {
          return [{ boundingBox: {} }];
        }
      },
    );

    const reqAttempt = makeAttempt('attempt-req', 'assess-req', 'REQUIRED');
    let startRequestBody: Record<string, unknown> | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-req/') && method === 'GET') {
        return jsonResponse(requiredAssessmentDetail);
      }
      if (url.endsWith('/v1/assessments/assess-req/start/') && method === 'POST') {
        startRequestBody = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
        return jsonResponse(reqAttempt, 201);
      }
      if (url.endsWith('/v1/attempts/attempt-req/') && method === 'GET') {
        return jsonResponse(reqAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-req/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-req/integrity-events/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'evt-1',
            attempt_id: 'attempt-req',
            category: 'CAMERA',
            event_type: 'FACE_DETECTED',
            recorded_at: new Date().toISOString(),
            metadata: {},
            trust_level: 'CLIENT_OBSERVATION',
          },
          201,
        );
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-req']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Camera Monitoring Required Before Starting'),
    ).toBeInTheDocument();
    expect(screen.getByText('Camera Required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();

    // First attempt: user denies permission
    await user.click(screen.getByRole('button', { name: 'Enable Camera Monitoring' }));
    expect(await screen.findByText('Permission Denied')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      CAMERA_DIAGNOSTIC_MESSAGES.PERMISSION_DENIED,
    );
    expect(screen.getByText(/denial is never treated as misconduct/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();

    // Retry permission: user grants permission
    await user.click(screen.getByRole('button', { name: 'Retry Camera Permission' }));
    expect(await screen.findByText('Camera Ready')).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: 'Start Assessment' });
    expect(startBtn).toBeEnabled();
    await user.click(startBtn);

    await waitFor(() => {
      expect(startRequestBody).toEqual({ camera_ready: true });
    });

    // Navigates into active attempt with camera monitoring automatically active
    expect(await screen.findByText('Camera Active')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'HTTP Status Selection' })).toBeInTheDocument();
    } finally {
      permRestore.restore();
    }
  });

  it('reports camera hardware or detector initialization failure honestly without unlocking start', async () => {
    const user = userEvent.setup();
    const { stream, videoTrack } = createMockMediaStream();

    // getUserMedia succeeds, but neither MediaPipe (mocked rejected) nor native FaceDetector exists
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    vi.stubGlobal('FaceDetector', undefined);

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/assessments/assess-req/') && method === 'GET') {
        return jsonResponse(requiredAssessmentDetail);
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-req']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Enable Camera Monitoring' }));

    expect(await screen.findByText('Detection Unavailable')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      CAMERA_DIAGNOSTIC_MESSAGES.DETECTOR_INITIALIZATION_FAILED,
    );
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();
    expect(screen.queryByText('Camera Ready')).not.toBeInTheDocument();
  });

  it('blocks task access on direct navigation to a REQUIRED attempt route until camera monitoring is enabled', async () => {
    const user = userEvent.setup();
    const { stream } = createMockMediaStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    vi.stubGlobal(
      'FaceDetector',
      class {
        async detect() {
          return [{ boundingBox: {} }];
        }
      },
    );

    const reqAttempt = makeAttempt('attempt-req', 'assess-req', 'REQUIRED');

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/assessments/assess-req/') && method === 'GET') {
        return jsonResponse(requiredAssessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-req/') && method === 'GET') {
        return jsonResponse(reqAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-req/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-req/integrity-events/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'evt-1',
            attempt_id: 'attempt-req',
            category: 'CAMERA',
            event_type: 'FACE_DETECTED',
            recorded_at: new Date().toISOString(),
            metadata: {},
            trust_level: 'CLIENT_OBSERVATION',
          },
          201,
        );
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-req/attempt/attempt-req']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Camera Monitoring Required to Continue' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Which status code confirms resource creation?')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit Assessment' })).toBeDisabled();

    // Candidate enables camera from the gate
    await user.click(screen.getAllByRole('button', { name: 'Enable Camera Monitoring' })[0]);

    expect(await screen.findByText('Camera Active')).toBeInTheDocument();
    expect(screen.getByText('Which status code confirms resource creation?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit Assessment' })).toBeEnabled();
  });

  it('recovers cleanly from mid-attempt camera disconnection with Reconnect Camera without failing the attempt', async () => {
    const user = userEvent.setup();
    const firstMedia = createMockMediaStream();
    const secondMedia = createMockMediaStream();
    const getUserMediaMock = vi
      .fn()
      .mockResolvedValueOnce(firstMedia.stream)
      .mockResolvedValueOnce(secondMedia.stream);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });
    vi.stubGlobal(
      'FaceDetector',
      class {
        async detect() {
          return [{ boundingBox: {} }];
        }
      },
    );

    const reqAttempt = makeAttempt('attempt-req', 'assess-req', 'REQUIRED');
    const recordedEventTypes: string[] = [];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/assessments/assess-req/') && method === 'GET') {
        return jsonResponse(requiredAssessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-req/') && method === 'GET') {
        return jsonResponse(reqAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-req/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-req/integrity-events/') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { event_type: string };
        recordedEventTypes.push(body.event_type);
        return jsonResponse(
          {
            id: `evt-${recordedEventTypes.length}`,
            attempt_id: 'attempt-req',
            category: 'CAMERA',
            event_type: body.event_type,
            recorded_at: new Date().toISOString(),
            metadata: {},
            trust_level: 'CLIENT_OBSERVATION',
            integrity_review_required: body.event_type === 'CAMERA_DISCONNECTED',
          },
          201,
        );
      }
      if (url.endsWith('/v1/attempts/attempt-req/responses/') && method === 'PUT') {
        return jsonResponse({
          id: 'resp-1',
          attempt: 'attempt-req',
          task_id: 'task-1',
          response_text: '',
          selected_option_id: 'opt-201',
          last_saved_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      if (url.endsWith('/v1/attempts/attempt-req/submit/') && method === 'POST') {
        return jsonResponse(makeSubmittedResult('assess-req', 'attempt-req'), 201);
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-req/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-req',
          attempt_number: 1,
          assessment_id: 'assess-req',
          assessment_title: 'Required Camera Assessment',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-req/attempt/attempt-req']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(await screen.findAllByRole('button', { name: 'Enable Camera Monitoring' }).then((btns) => btns[0]));
    expect(await screen.findByText('Camera Active')).toBeInTheDocument();

    // Simulate unexpected camera disconnection mid-attempt
    await act(async () => {
      firstMedia.videoTrack.onended?.();
    });

    const disconnectAlert = await screen.findByRole('alert');
    expect(disconnectAlert).toHaveTextContent(/Camera monitoring interrupted/i);
    expect(disconnectAlert).toHaveTextContent(/your attempt has not been failed/i);
    await waitFor(() => {
      expect(recordedEventTypes).toContain('CAMERA_DISCONNECTED');
    });

    // Tasks remain accessible & candidate can reconnect camera
    expect(screen.getByRole('heading', { name: 'HTTP Status Selection' })).toBeInTheDocument();
    const reconnectButtons = screen.getAllByRole('button', { name: 'Reconnect Camera' });
    await user.click(reconnectButtons[0]);

    expect(await screen.findByText('Camera Active')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '201 Created' }));
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));
    expect(
      await screen.findByText('Progress saved for "HTTP Status Selection".'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit Assessment' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Submission' }));
    expect(await screen.findByText('Assessment submitted successfully')).toBeInTheDocument();
  });
});

describe('Camera Permission Diagnostics & Embedded Preview Compatibility', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const requiredAssessmentDetail: CandidateAssessmentDetail = {
    id: 'assess-req',
    title: 'Required Camera Assessment',
    slug: 'required-camera-assessment',
    description: 'Requires active camera monitoring before starting.',
    instructions: 'Complete all tasks.',
    skills: [{ id: 'skill-1', name: 'Python', category: 'Backend' }],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 3,
    passing_score: 75,
    camera_policy: 'REQUIRED',
    status: 'PUBLISHED',
    task_count: 1,
    attempts_used: 0,
    active_attempt_id: null,
    published_at: '2026-12-07T00:00:00Z',
  };

  function getRecordedEvents() {
    return fetchMock.mock.calls
      .filter(([url]) => String(url).includes('/integrity-events/'))
      .map(([, init]) => JSON.parse(String(init?.body)) as { event_type: string });
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      jsonResponse({
        id: 'evt-1',
        attempt_id: 'attempt-1',
        category: 'CAMERA',
        event_type: 'CAMERA_PERMISSION_DENIED',
        recorded_at: new Date().toISOString(),
        metadata: {},
        trust_level: 'CLIENT_OBSERVATION',
      }, 201),
    );
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
    setDocumentVisibility('visible');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setDocumentVisibility('visible');
  });

  it('classifies NotAllowedError inside an embedded iframe with disallowed camera policy as IFRAME_POLICY_BLOCKED and provides separate-tab guidance', async () => {
    const topRestore = stubWindowTop({} as Window);
    const policyRestore = stubPermissionsPolicy({
      allowsFeature: vi.fn((feature: string) => feature !== 'camera'),
    });
    const permRestore = stubPermissionsApi({
      query: vi.fn().mockResolvedValue({ state: 'granted' }),
    });
    const secureRestore = stubSecureContext(true);

    try {
      const err = new DOMException('Permission denied', 'NotAllowedError');
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn().mockRejectedValue(err) },
      });

      const { result } = renderHook(() =>
        useCameraIntegrityMonitor({
          attemptId: 'attempt-1',
          active: true,
          detectorFactory: vi.fn(),
        }),
      );

      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('unavailable');
      expect(result.current.diagnosticCode).toBe('IFRAME_POLICY_BLOCKED');
      expect(result.current.statusDetail).toBe(CAMERA_DIAGNOSTIC_MESSAGES.IFRAME_POLICY_BLOCKED);
      expect(result.current.diagnostics).toMatchObject({
        code: 'IFRAME_POLICY_BLOCKED',
        errorName: 'NotAllowedError',
        sanitizedMessage: 'Permission denied',
        isSecureContext: true,
        isEmbedded: true,
        cameraPolicyAllowed: false,
        permissionQueryState: 'granted',
      });
      // Must NOT falsely record candidate permission denial telemetry
      expect(getRecordedEvents()).toHaveLength(0);

      // Verify REQUIRED preflight UI shows Blocked in Preview, separate tab link, and keeps Start Assessment disabled
      fetchMock.mockImplementation(async (input) => {
        if (String(input).endsWith('/v1/assessments/assess-req/')) {
          return jsonResponse(requiredAssessmentDetail);
        }
        return jsonResponse({ detail: 'Unhandled' }, 500);
      });

      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/assessments/assess-req']}>
          <Routes>
            <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await user.click(await screen.findByRole('button', { name: 'Enable Camera Monitoring' }));

      expect(await screen.findByText('Blocked in Preview')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(
        CAMERA_DIAGNOSTIC_MESSAGES.IFRAME_POLICY_BLOCKED,
      );
      expect(screen.queryByText('Permission Denied')).not.toBeInTheDocument();
      const newTabLink = screen.getByRole('link', { name: 'Open in New Tab' });
      expect(newTabLink).toHaveAttribute('target', '_blank');
      expect(newTabLink).toHaveAttribute('rel', 'noopener noreferrer');
      expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();
    } finally {
      topRestore.restore();
      policyRestore.restore();
      permRestore.restore();
      secureRestore.restore();
    }
  });

  it('does not claim candidate denied permission when NotAllowedError occurs without sufficient causal evidence', async () => {
    const policyRestore = stubPermissionsPolicy({
      allowsFeature: vi.fn().mockReturnValue(true),
    });
    const permRestore = stubPermissionsApi({
      query: vi.fn().mockResolvedValue({ state: 'granted' }),
    });
    const secureRestore = stubSecureContext(true);

    try {
      const err = new DOMException('Permission denied', 'NotAllowedError');
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn().mockRejectedValue(err) },
      });

      const { result } = renderHook(() =>
        useCameraIntegrityMonitor({
          attemptId: 'attempt-1',
          active: true,
          detectorFactory: vi.fn(),
        }),
      );

      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('unavailable');
      expect(result.current.diagnosticCode).toBe('CAMERA_INITIALIZATION_FAILED');
      expect(result.current.statusDetail).toBe(
        CAMERA_DIAGNOSTIC_MESSAGES.CAMERA_INITIALIZATION_FAILED,
      );
      expect(result.current.statusDetail).not.toMatch(/denied/i);
      expect(getRecordedEvents()).toHaveLength(0);
    } finally {
      policyRestore.restore();
      permRestore.restore();
      secureRestore.restore();
    }
  });

  it('classifies NotReadableError as CAMERA_BUSY and NotFoundError as CAMERA_UNAVAILABLE', async () => {
    const policyRestore = stubPermissionsPolicy({
      allowsFeature: vi.fn().mockReturnValue(true),
    });
    const permRestore = stubPermissionsApi({
      query: vi.fn().mockResolvedValue({ state: 'granted' }),
    });

    try {
      const getUserMediaMock = vi
        .fn()
        .mockRejectedValueOnce(new DOMException('Could not start video source', 'NotReadableError'))
        .mockRejectedValueOnce(new DOMException('Requested device not found', 'NotFoundError'));

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: getUserMediaMock },
      });

      const { result } = renderHook(() =>
        useCameraIntegrityMonitor({
          attemptId: 'attempt-1',
          active: true,
          detectorFactory: vi.fn(),
        }),
      );

      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('unavailable');
      expect(result.current.diagnosticCode).toBe('CAMERA_BUSY');
      expect(result.current.statusDetail).toBe(CAMERA_DIAGNOSTIC_MESSAGES.CAMERA_BUSY);

      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('unavailable');
      expect(result.current.diagnosticCode).toBe('CAMERA_UNAVAILABLE');
      expect(result.current.statusDetail).toBe(CAMERA_DIAGNOSTIC_MESSAGES.CAMERA_UNAVAILABLE);
    } finally {
      policyRestore.restore();
      permRestore.restore();
    }
  });

  it('handles unsupported Permissions API and unsupported Permissions Policy API gracefully on both failure and success', async () => {
    const topRestore = stubWindowTop({} as Window);
    const policyRestore = stubPermissionsPolicy(undefined);
    const permRestore = stubPermissionsApi(undefined);

    try {
      const { stream, videoTrack } = createMockMediaStream();
      const getUserMediaMock = vi
        .fn()
        .mockRejectedValueOnce(new DOMException('Permission denied', 'NotAllowedError'))
        .mockResolvedValueOnce(stream);

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: getUserMediaMock },
      });

      const fakeDetector: FaceDetectorInstance = {
        backend: 'native',
        detect: vi.fn(async () => ({ faceCount: 1, confidence: null, backend: 'native' as const })),
        close: vi.fn(),
      };

      const { result, unmount } = renderHook(() =>
        useCameraIntegrityMonitor({
          attemptId: 'attempt-1',
          active: true,
          detectorFactory: async () => fakeDetector,
        }),
      );

      // Without Permissions API or Permissions Policy API, NotAllowedError falls back safely without blaming candidate
      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('unavailable');
      expect(result.current.diagnosticCode).toBe('CAMERA_INITIALIZATION_FAILED');
      expect(result.current.diagnostics).toMatchObject({
        isEmbedded: true,
        cameraPolicyAllowed: null,
        permissionQueryState: 'unsupported',
      });

      // Retry succeeds -> clears diagnostics, activates camera, and cleans up track on unmount
      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(result.current.status).toBe('active');
      expect(result.current.diagnosticCode).toBeNull();
      expect(result.current.diagnostics).toBeNull();

      unmount();
      expect(videoTrack.stop).toHaveBeenCalledTimes(1);
    } finally {
      topRestore.restore();
      policyRestore.restore();
      permRestore.restore();
    }
  });

  it('treats permission query state as diagnostic hint only and still attempts getUserMedia', async () => {
    const queryMock = vi.fn().mockResolvedValue({ state: 'granted' });
    const permRestore = stubPermissionsApi({ query: queryMock });

    try {
      const { stream } = createMockMediaStream();
      const getUserMediaMock = vi.fn().mockResolvedValue(stream);
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: getUserMediaMock },
      });
      const fakeDetector: FaceDetectorInstance = {
        backend: 'native',
        detect: vi.fn(async () => ({ faceCount: 1, confidence: null, backend: 'native' as const })),
        close: vi.fn(),
      };

      const { result, unmount } = renderHook(() =>
        useCameraIntegrityMonitor({
          attemptId: 'attempt-1',
          active: true,
          detectorFactory: async () => fakeDetector,
        }),
      );

      await act(async () => {
        await result.current.startCameraMonitoring();
      });

      expect(getUserMediaMock).toHaveBeenCalledTimes(1);
      expect(result.current.status).toBe('active');
      expect(result.current.diagnosticCode).toBeNull();
      unmount();
    } finally {
      permRestore.restore();
    }
  });

  it('keeps REQUIRED assessment start blocked across CAMERA_BUSY, CAMERA_UNAVAILABLE, and CAMERA_INITIALIZATION_FAILED until camera is active', async () => {
    const user = userEvent.setup();
    const { stream, videoTrack } = createMockMediaStream();
    const getUserMediaMock = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('Device busy', 'NotReadableError'))
      .mockRejectedValueOnce(new DOMException('Missing camera', 'NotFoundError'))
      .mockResolvedValueOnce(stream);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });
    vi.stubGlobal(
      'FaceDetector',
      class {
        async detect() {
          return [{ boundingBox: {} }];
        }
      },
    );

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/assessments/assess-req/')) {
        return jsonResponse(requiredAssessmentDetail);
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    const view = render(
      <MemoryRouter initialEntries={['/assessments/assess-req']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Enable Camera Monitoring' }));
    expect(await screen.findByText('Camera Busy')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(CAMERA_DIAGNOSTIC_MESSAGES.CAMERA_BUSY);
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Retry Camera Check' }));
    expect(await screen.findByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      CAMERA_DIAGNOSTIC_MESSAGES.CAMERA_UNAVAILABLE,
    );
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Retry Camera Check' }));
    expect(await screen.findByText('Camera Ready')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeEnabled();

    view.unmount();
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
  });

  it('sanitizes diagnostic error messages to strip sensitive tokens, data URLs, and long device identifiers', () => {
    expect(
      sanitizeDiagnosticErrorMessage(
        new Error(
          'Failed for device 8f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c at https://example.com/cam data:image/png;base64,AAA',
        ),
      ),
    ).toBe('Failed for device [redacted-id] at [redacted-url] [redacted-data]');
  });

  it('rejects unimplemented native FaceDetector stubs that throw NotSupportedError on probe and releases tracks', async () => {
    const { stream, videoTrack } = createMockMediaStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    vi.stubGlobal(
      'FaceDetector',
      class {
        async detect() {
          throw new DOMException('Face Detection not implemented.', 'NotSupportedError');
        }
      },
    );

    const { result } = renderHook(() =>
      useCameraIntegrityMonitor({
        attemptId: 'attempt-1',
        active: true,
      }),
    );

    await act(async () => {
      await result.current.startCameraMonitoring();
    });

    expect(result.current.status).toBe('unavailable');
    expect(result.current.diagnosticCode).toBe('DETECTOR_INITIALIZATION_FAILED');
    expect(result.current.statusDetail).toBe(
      CAMERA_DIAGNOSTIC_MESSAGES.DETECTOR_INITIALIZATION_FAILED,
    );
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
    expect(getRecordedEvents()).toHaveLength(0);
  });

  it('transitions to DETECTOR_INITIALIZATION_FAILED and stops tracks if live detection throws NotSupportedError', async () => {
    const { stream, videoTrack } = createMockMediaStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    const failingDetector: FaceDetectorInstance = {
      backend: 'native',
      detect: vi
        .fn()
        .mockRejectedValue(
          new DOMException('Face Detection not implemented.', 'NotSupportedError'),
        ),
      close: vi.fn(),
    };

    const { result } = renderHook(() =>
      useCameraIntegrityMonitor({
        attemptId: 'attempt-1',
        active: true,
        detectorFactory: async () => failingDetector,
      }),
    );

    const fakeVideo = document.createElement('video');
    Object.defineProperty(fakeVideo, 'readyState', { value: 2 });
    fakeVideo.play = vi.fn().mockResolvedValue(undefined);
    result.current.videoRef.current = fakeVideo;

    await act(async () => {
      await result.current.startCameraMonitoring();
    });

    await waitFor(() => {
      expect(result.current.status).toBe('unavailable');
    });
    expect(result.current.diagnosticCode).toBe('DETECTOR_INITIALIZATION_FAILED');
    expect(videoTrack.stop).toHaveBeenCalled();
    expect(failingDetector.close).toHaveBeenCalled();
  });
});
