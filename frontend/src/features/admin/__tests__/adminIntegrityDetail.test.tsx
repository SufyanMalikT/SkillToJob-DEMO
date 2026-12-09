import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
  AdminAttemptIntegrityDetailResponse,
  AdminIntegrityReviewListResponse,
  AdminIntegrityReviewQueueItem,
  IntegritySignalEventType,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function deferredResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function LocationHarness() {
  const location = useLocation();
  return (
    <div data-testid="integrity-detail-location">
      {`${location.pathname}${location.search}`}
    </div>
  );
}

function makeEmptyCountsByType(
  overrides: Partial<Record<IntegritySignalEventType, number>> = {},
): Record<IntegritySignalEventType, number> {
  return {
    TAB_HIDDEN: 0,
    TAB_VISIBLE: 0,
    WINDOW_BLUR: 0,
    WINDOW_FOCUS: 0,
    FACE_NOT_DETECTED: 0,
    MULTIPLE_FACES_DETECTED: 0,
    FACE_DETECTED: 0,
    CAMERA_PERMISSION_DENIED: 0,
    CAMERA_DISCONNECTED: 0,
    ...overrides,
  };
}

describe('Admin Attempt Integrity Detail (/admin/integrity-reviews/:attemptId)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const currentAdmin: AuthUser = {
    id: 'admin-1',
    email: 'alan@skilltojob.dev',
    first_name: 'Alan',
    last_name: 'Turing',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-01T00:00:00Z',
  };

  const candidateUser: AuthUser = {
    id: 'cand-1',
    email: 'ada@skilltojob.dev',
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-02T00:00:00Z',
  };

  const employerUser: AuthUser = {
    id: 'emp-1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-02T00:00:00Z',
  };

  const queueItem: AdminIntegrityReviewQueueItem = {
    id: 'rev-1',
    attempt_id: 'att-required-101',
    attempt_number: 1,
    attempt_status: 'SUBMITTED',
    assessment: {
      id: 'assess-1',
      title: 'Systems Architecture Practicum',
      difficulty: 'ADVANCED',
      camera_policy: 'REQUIRED',
    },
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    submission_id: 'sub-101',
    submission_status: 'EVALUATED',
    camera_policy: 'REQUIRED',
    review_status: 'UNDER_REVIEW',
    integrity_review_required: true,
    event_counts: {
      total: 4,
      by_category: { BROWSER: 2, CAMERA: 2 },
      by_type: makeEmptyCountsByType({
        TAB_HIDDEN: 1,
        TAB_VISIBLE: 1,
        CAMERA_DISCONNECTED: 1,
        CAMERA_PERMISSION_DENIED: 1,
      }),
    },
    first_camera_interrupted_at: '2026-12-08T10:15:00Z',
    latest_decision_at: null,
    reviewer_id: 'internal-secret-reviewer',
    created_at: '2026-12-08T10:15:00Z',
    updated_at: '2026-12-08T10:25:00Z',
  };

  const populatedDetail: AdminAttemptIntegrityDetailResponse = {
    attempt: {
      id: 'att-required-101',
      attempt_number: 1,
      max_attempts: 2,
      status: 'SUBMITTED',
      started_at: '2026-12-08T10:00:00Z',
      expires_at: '2026-12-08T11:00:00Z',
      duration_minutes: 60,
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:30:00Z',
    },
    assessment: {
      id: 'assess-1',
      title: 'Systems Architecture Practicum',
      difficulty: 'ADVANCED',
      status: 'PUBLISHED',
      camera_policy: 'REQUIRED',
      passing_score: 70,
    },
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    submission: {
      id: 'sub-101',
      status: 'EVALUATED',
      submitted_at: '2026-12-08T10:20:00Z',
      reviewed_at: '2026-12-08T10:45:00Z',
      passed: true,
      final_score: 92,
      final_percentage: 92,
      total_max_points: 100,
    },
    camera_policy: 'REQUIRED',
    integrity_review_required: true,
    review_status: 'UNDER_REVIEW',
    review: {
      id: 'rev-1',
      attempt_id: 'att-required-101',
      assessment_id: 'assess-1',
      candidate_id: 'cand-1',
      camera_policy: 'REQUIRED',
      status: 'UNDER_REVIEW',
      created_at: '2026-12-08T10:15:00Z',
      updated_at: '2026-12-08T10:25:00Z',
      latest_decision_at: null,
      reviewer_id: 'secret-internal-reviewer-id',
      summary: {
        total_events: 4,
        browser_events: 2,
        camera_events: 2,
        event_counts_by_type: makeEmptyCountsByType({
          TAB_HIDDEN: 1,
          TAB_VISIBLE: 1,
          CAMERA_DISCONNECTED: 1,
          CAMERA_PERMISSION_DENIED: 1,
        }),
        first_camera_interrupted_at: '2026-12-08T10:15:00Z',
        latest_event_at: '2026-12-08T10:18:00Z',
        trigger_reason: 'Camera signal interrupted during required monitoring session',
      },
    },
    camera_interruption_summary: {
      first_interrupted_at: '2026-12-08T10:15:00Z',
      latest_interrupted_at: '2026-12-08T10:18:00Z',
      disconnect_count: 1,
      permission_denied_count: 1,
    },
    event_counts: {
      total: 4,
      by_category: { BROWSER: 2, CAMERA: 2 },
      by_type: makeEmptyCountsByType({
        TAB_HIDDEN: 1,
        TAB_VISIBLE: 1,
        CAMERA_DISCONNECTED: 1,
        CAMERA_PERMISSION_DENIED: 1,
      }),
    },
    // Intentionally include chronological interleaving with lifecycle_events
    events: [
      {
        id: 'evt-1',
        attempt_id: 'att-required-101',
        category: 'BROWSER',
        event_type: 'TAB_HIDDEN',
        recorded_at: '2026-12-08T10:05:00Z',
        metadata: {},
        trust_level: 'CLIENT_OBSERVATION',
      },
      {
        id: 'evt-2',
        attempt_id: 'att-required-101',
        category: 'BROWSER',
        event_type: 'TAB_VISIBLE',
        recorded_at: '2026-12-08T10:05:12Z',
        metadata: { duration_ms: 12000 },
        trust_level: 'CLIENT_OBSERVATION',
      },
      {
        id: 'evt-3',
        attempt_id: 'att-required-101',
        category: 'CAMERA',
        event_type: 'CAMERA_DISCONNECTED',
        recorded_at: '2026-12-08T10:15:00Z',
        metadata: { reason: 'Device unplugged', detector_backend: 'mediapipe' },
        trust_level: 'CLIENT_OBSERVATION',
      },
      {
        id: 'evt-4',
        attempt_id: 'att-required-101',
        category: 'CAMERA',
        event_type: 'CAMERA_PERMISSION_DENIED',
        recorded_at: '2026-12-08T10:18:00Z',
        metadata: { reason: 'Permission revoked', face_count: 0, confidence: 0.91 },
        trust_level: 'CLIENT_OBSERVATION',
      },
    ],
    lifecycle_events: [
      {
        event_type: 'ATTEMPT_STARTED',
        timestamp: '2026-12-08T10:00:00Z',
        trust_level: 'SERVER_AUTHORITATIVE',
        metadata: {
          attempt_number: 1,
          expires_at: '2026-12-08T11:00:00Z',
        },
      },
      {
        event_type: 'SUBMISSION_RECORDED',
        timestamp: '2026-12-08T10:20:00Z',
        trust_level: 'SERVER_AUTHORITATIVE',
        metadata: {
          submission_id: 'sub-101',
          status: 'EVALUATED',
        },
      },
      {
        event_type: 'SUBMISSION_EVALUATED',
        timestamp: '2026-12-08T10:45:00Z',
        trust_level: 'SERVER_AUTHORITATIVE',
        metadata: {
          submission_id: 'sub-101',
          status: 'EVALUATED',
        },
      },
    ],
    audit_history: [
      {
        id: 'aud-1',
        review_id: 'rev-1',
        attempt_id: 'att-required-101',
        admin_id: null,
        action: 'REVIEW_CREATED',
        previous_status: null,
        new_status: 'PENDING',
        explanation: 'Attempt flagged after camera disconnect during required camera session.',
        created_at: '2026-12-08T10:15:01Z',
      },
      {
        id: 'aud-2',
        review_id: 'rev-1',
        attempt_id: 'att-required-101',
        admin_id: 'admin-1',
        action: 'STATUS_CHANGED',
        previous_status: 'PENDING',
        new_status: 'UNDER_REVIEW',
        explanation: 'Opened timeline for verification check.',
        created_at: '2026-12-08T10:25:00Z',
      },
    ],
  };

  function renderAt(initialEntries: string[]) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationHarness />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTokens();
  });

  it('1. protects /admin/integrity-reviews/:attemptId from unauthenticated, CANDIDATE, and EMPLOYER users', async () => {
    clearTokens();
    const unauth = renderAt(['/admin/integrity-reviews/att-required-101']);
    expect(await screen.findByRole('heading', { name: /Sign in/i })).toBeInTheDocument();
    unauth.unmount();

    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });
    const cand = renderAt(['/admin/integrity-reviews/att-required-101']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/integrity/')),
    ).toBe(false);
    cand.unmount();

    fetchMock.mockReset();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });
    const emp = renderAt(['/admin/integrity-reviews/att-required-101']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/integrity/')),
    ).toBe(false);
    emp.unmount();
  });

  it('2. navigates from the filtered paginated queue to attempt detail and preserves queue filters and page on Back', async () => {
    const user = userEvent.setup();
    const queueResponse: AdminIntegrityReviewListResponse = {
      count: 25,
      current_page_count: 1,
      page: 2,
      page_size: 20,
      total_pages: 2,
      next: null,
      previous: '/v1/admin/integrity-reviews/?status=PENDING&page=1',
      summary: {
        total: 25,
        pending: 25,
        under_review: 0,
        cleared: 0,
        warning_issued: 0,
        violation_confirmed: 0,
        by_status: {
          PENDING: 25,
          UNDER_REVIEW: 0,
          CLEARED: 0,
          WARNING_ISSUED: 0,
          VIOLATION_CONFIRMED: 0,
        },
      },
      results: [queueItem],
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) return jsonResponse(queueResponse);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        return jsonResponse(populatedDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews?status=PENDING&page=2']);

    const inspectLink = await screen.findByRole('link', { name: 'Inspect Timeline' });
    await user.click(inspectLink);

    expect(await screen.findByRole('heading', { name: /Ada Lovelace — Systems Architecture Practicum/i })).toBeInTheDocument();
    expect(screen.getByTestId('integrity-detail-location')).toHaveTextContent(
      '/admin/integrity-reviews/att-required-101',
    );

    const backLink = screen.getByRole('link', { name: /Back to Integrity Review Queue/i });
    await user.click(backLink);

    await waitFor(() => {
      expect(screen.getByTestId('integrity-detail-location')).toHaveTextContent(
        '/admin/integrity-reviews?status=PENDING&page=2',
      );
    });
    expect(await screen.findByRole('heading', { name: 'Integrity Review Queue' })).toBeInTheDocument();
  });

  it('3. renders attempt overview, summary counts, chronologically merged timeline with filters, audit history, and enforces read-only confidentiality', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        return jsonResponse(populatedDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-required-101']);

    await screen.findByRole('heading', {
      name: /Ada Lovelace — Systems Architecture Practicum/i,
    });

    // Overview fields & corrected wording (no identity-verification claim)
    expect(
      screen.getByText(
        'Server-recorded attempt context, assessment configuration, and current review status.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Server-verified session identity/i)).not.toBeInTheDocument();
    expect(screen.getByText('ada@skilltojob.dev')).toBeInTheDocument();
    expect(screen.getByText('att-required-101')).toBeInTheDocument();
    expect(screen.getByText(/Attempt #1 of 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Attempt: Submitted/i)).toBeInTheDocument();
    expect(screen.getByText(/Submission: Evaluated/i)).toBeInTheDocument();
    expect(screen.getByText('Camera Required')).toBeInTheDocument();
    expect(screen.getAllByText('Under review').length).toBeGreaterThan(0);

    // Non-misconduct framing & trust boundary explanations
    expect(
      screen.getByText(/not verified proof of misconduct, nor identity verification/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Face-detection signals reflect frame presence counts only, not identity verification/i),
    ).toBeInTheDocument();

    // Summary counts rendered accurately
    const summaryRegion = screen.getByRole('region', { name: 'Integrity Signal Summary' });
    expect(within(summaryRegion).getByText('Total Signals')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('4')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Browser Signals')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Camera Signals')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Camera Disconnects')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Permission Denied')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Recorded Signal Types Breakdown')).toBeInTheDocument();

    // Chronological timeline merged in ascending order:
    // 10:00 ATTEMPT_STARTED -> 10:05 TAB_HIDDEN -> 10:05:12 TAB_VISIBLE ->
    // 10:15 CAMERA_DISCONNECTED -> 10:18 CAMERA_PERMISSION_DENIED ->
    // 10:20 SUBMISSION_RECORDED -> 10:45 SUBMISSION_EVALUATED
    const timelineList = screen.getByRole('list', { name: 'Attempt chronological timeline' });
    const items = within(timelineList).getAllByRole('listitem');
    expect(items).toHaveLength(7);

    const expectedOrder = [
      'Event type: ATTEMPT_STARTED',
      'Event type: TAB_HIDDEN',
      'Event type: TAB_VISIBLE',
      'Event type: CAMERA_DISCONNECTED',
      'Event type: CAMERA_PERMISSION_DENIED',
      'Event type: SUBMISSION_RECORDED',
      'Event type: SUBMISSION_EVALUATED',
    ];
    items.forEach((item, index) => {
      expect(item).toHaveTextContent(expectedOrder[index]);
    });

    // Safe metadata & trust level distinction (confidence must NOT be rendered)
    expect(within(items[0]).getByText('SERVER_AUTHORITATIVE')).toBeInTheDocument();
    expect(within(items[2]).getByText('CLIENT_OBSERVATION')).toBeInTheDocument();
    expect(within(items[2]).getByText('12.0s')).toBeInTheDocument();
    expect(within(items[3]).getByText('Device unplugged')).toBeInTheDocument();
    expect(within(items[3]).getByText('mediapipe')).toBeInTheDocument();
    expect(within(items[4]).getByText('Permission revoked')).toBeInTheDocument();
    expect(within(items[4]).getByText('Face count:')).toBeInTheDocument();
    expect(within(items[4]).getByText('0')).toBeInTheDocument();
    expect(screen.queryByText(/Detector confidence/i)).not.toBeInTheDocument();
    expect(screen.queryByText('91%')).not.toBeInTheDocument();

    // Timeline filter toggles
    await user.click(screen.getByRole('button', { name: /Server Lifecycle \(3\)/i }));
    expect(
      within(screen.getByRole('list', { name: 'Attempt chronological timeline' })).getAllByRole('listitem'),
    ).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: /Camera \(2\)/i }));
    expect(
      within(screen.getByRole('list', { name: 'Attempt chronological timeline' })).getAllByRole('listitem'),
    ).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /All \(7\)/i }));
    expect(
      within(screen.getByRole('list', { name: 'Attempt chronological timeline' })).getAllByRole('listitem'),
    ).toHaveLength(7);

    // Audit history
    const auditList = screen.getByRole('list', { name: 'Review audit history' });
    const auditItems = within(auditList).getAllByRole('listitem');
    expect(auditItems).toHaveLength(2);
    expect(auditItems[0]).toHaveTextContent('Review Record Created');
    expect(auditItems[0]).toHaveTextContent('Automated System');
    expect(auditItems[0]).toHaveTextContent(
      'Attempt flagged after camera disconnect during required camera session.',
    );
    expect(auditItems[1]).toHaveTextContent('Status Updated');
    expect(auditItems[1]).toHaveTextContent('Admin admin-1');
    expect(auditItems[1]).toHaveTextContent('Opened timeline for verification check.');

    // Read-only & confidentiality protections
    expect(
      screen.queryByRole('button', {
        name: /clear|warning|confirm violation|approve|reject|revoke|adjust score|delete/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('secret-internal-reviewer-id')).not.toBeInTheDocument();
    expect(screen.queryByText(/response_text|selected_option_id|correct_option_id|overall_feedback/i)).not.toBeInTheDocument();
  });

  it('4. renders empty client events and empty audit history states cleanly without fabricating items', async () => {
    const emptyDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: null,
      review: null,
      integrity_review_required: false,
      camera_interruption_summary: {
        first_interrupted_at: null,
        latest_interrupted_at: null,
        disconnect_count: 0,
        permission_denied_count: 0,
      },
      event_counts: {
        total: 0,
        by_category: { BROWSER: 0, CAMERA: 0 },
        by_type: makeEmptyCountsByType(),
      },
      events: [],
      audit_history: [],
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-empty-1/integrity/')) {
        return jsonResponse(emptyDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-empty-1']);

    await screen.findByRole('heading', { name: 'Attempt Overview' });

    expect(
      screen.getByText('No client monitoring signals were recorded for this attempt.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No client monitoring events were recorded for this attempt\./i),
    ).toBeInTheDocument();
    expect(screen.getByText('No review audit entries recorded yet.')).toBeInTheDocument();
  });

  it('5. renders loading skeleton, handles 404 Not Found state, and handles 503 error with Retry recovery', async () => {
    const user = userEvent.setup();
    const firstFetch = deferredResponse();
    let attemptCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-missing/integrity/')) {
        return jsonResponse({ detail: 'Assessment attempt not found.' }, 404);
      }
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        attemptCalls += 1;
        if (attemptCalls === 1) return firstFetch.promise;
        return jsonResponse(populatedDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    // Test 404 Not Found state
    const notFoundView = renderAt(['/admin/integrity-reviews/att-missing']);
    expect(await screen.findByText('Assessment attempt not found')).toBeInTheDocument();
    expect(screen.getByText('Assessment attempt not found.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Return to Integrity Review Queue' }),
    ).toBeInTheDocument();
    notFoundView.unmount();

    // Test Loading Skeleton -> 503 Error -> Retry success
    renderAt(['/admin/integrity-reviews/att-required-101']);

    expect(
      await screen.findByRole('status', { name: 'Loading attempt integrity timeline' }),
    ).toBeInTheDocument();

    await act(async () => {
      firstFetch.resolve(jsonResponse({ detail: 'Temporary upstream outage' }, 503));
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unable to load attempt integrity detail');
    expect(alert).toHaveTextContent('Temporary upstream outage');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('heading', {
        name: /Ada Lovelace — Systems Architecture Practicum/i,
      }),
    ).toBeInTheDocument();
  });
});
