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
    browser_interruption_summary: {
      interruption_count: 1,
      reported_hidden_duration_ms: 12000,
      reported_hidden_duration_is_estimated: true,
      unknown_hidden_duration_events: 0,
      first_interrupted_at: '2026-12-08T10:05:00Z',
      latest_interrupted_at: '2026-12-08T10:05:00Z',
      trigger_reason: 'Camera signal interrupted during required monitoring session',
      policy_thresholds: {
        min_interruption_count: 3,
        min_reported_hidden_duration_ms: 120000,
        duplicate_coalesce_window_ms: 150,
      },
      trust_level: 'CLIENT_OBSERVATION',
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

    const browserSummary = screen.getByTestId('browser-interruption-summary');
    expect(within(browserSummary).getByText('Browser Interruption Summary')).toBeInTheDocument();
    expect(within(browserSummary).getByText('CLIENT_OBSERVATION')).toBeInTheDocument();
    expect(within(browserSummary).getByText('Distinct Interruptions')).toBeInTheDocument();
    expect(within(browserSummary).getByText('Reported Hidden Duration (Est.)')).toBeInTheDocument();
    expect(within(browserSummary).getByText('12.0s')).toBeInTheDocument();
    expect(within(browserSummary).getByText('Review threshold: 3')).toBeInTheDocument();
    expect(
      within(browserSummary).getByText(
        /Camera signal interrupted during required monitoring session/i,
      ),
    ).toBeInTheDocument();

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

    // In Milestone 4B: Under review offers Clear Review, Issue Warning, Confirm Violation; but NOT Start Review or destructive actions
    expect(screen.getByRole('button', { name: 'Clear Review' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Issue Warning' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Violation' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Review' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /approve|reject|revoke|adjust score|delete/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('secret-internal-reviewer-id')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/response_text|selected_option_id|correct_option_id|overall_feedback/i),
    ).not.toBeInTheDocument();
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
      browser_interruption_summary: {
        interruption_count: 0,
        reported_hidden_duration_ms: null,
        reported_hidden_duration_is_estimated: true,
        unknown_hidden_duration_events: 1,
        first_interrupted_at: null,
        latest_interrupted_at: null,
        trigger_reason: null,
        trust_level: 'CLIENT_OBSERVATION',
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

    expect(screen.getByText('Unknown (not reported)')).toBeInTheDocument();
    expect(screen.getByText('1 return event omitted duration')).toBeInTheDocument();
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

  it('6. renders status-appropriate decision controls for PENDING, final statuses, and unflagged attempts', async () => {
    const pendingDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: 'PENDING',
      review: {
        ...populatedDetail.review!,
        status: 'PENDING',
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-pending/integrity/')) {
        return jsonResponse(pendingDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const pendingView = renderAt(['/admin/integrity-reviews/att-pending']);
    await screen.findByRole('heading', {
      name: /Ada Lovelace — Systems Architecture Practicum/i,
    });

    // PENDING allows all 4 transitions:
    expect(screen.getByRole('button', { name: 'Start Review' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear Review' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Issue Warning' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Violation' })).toBeInTheDocument();
    pendingView.unmount();

    // Final status CLEARED
    const clearedDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: 'CLEARED',
      review: {
        ...populatedDetail.review!,
        status: 'CLEARED',
        latest_decision_at: '2026-12-08T11:00:00Z',
        reviewer_id: 'admin-1',
      },
    };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-cleared/integrity/')) {
        return jsonResponse(clearedDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const clearedView = renderAt(['/admin/integrity-reviews/att-cleared']);
    expect(
      await screen.findByText(
        'Review outcome finalized: Cleared. No further decision controls are available.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Issue Warning' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm Violation' })).not.toBeInTheDocument();
    clearedView.unmount();

    // Final status VIOLATION_CONFIRMED
    const violationDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: 'VIOLATION_CONFIRMED',
      review: {
        ...populatedDetail.review!,
        status: 'VIOLATION_CONFIRMED',
        latest_decision_at: '2026-12-08T11:00:00Z',
        reviewer_id: 'admin-1',
      },
    };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-violation/integrity/')) {
        return jsonResponse(violationDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const violationView = renderAt(['/admin/integrity-reviews/att-violation']);
    expect(
      await screen.findByText(
        'Review outcome finalized: Violation confirmed. No further decision controls are available.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm Violation' })).not.toBeInTheDocument();
    violationView.unmount();

    // Unflagged / null review_status
    const nullDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: null,
      review: null,
      integrity_review_required: false,
    };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-null/integrity/')) {
        return jsonResponse(nullDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const nullView = renderAt(['/admin/integrity-reviews/att-null']);
    expect(
      await screen.findByText('No integrity review recorded for this attempt.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear Review' })).not.toBeInTheDocument();
    nullView.unmount();
  });

  it('7. enforces rationale length constraints, character count display, and cancellation in decision modal', async () => {
    const user = userEvent.setup();
    const pendingDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: 'PENDING',
      review: {
        ...populatedDetail.review!,
        status: 'PENDING',
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        return jsonResponse(pendingDetail);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-required-101']);

    await screen.findByRole('heading', {
      name: /Ada Lovelace — Systems Architecture Practicum/i,
    });

    // Open Issue Warning modal
    const issueWarningBtn = screen.getByRole('button', { name: 'Issue Warning' });
    await user.click(issueWarningBtn);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Review Decision: Issue Warning' })).toBeInTheDocument();
    expect(within(dialog).getByText('Intended Status Transition:')).toBeInTheDocument();
    expect(within(dialog).getByText('Pending review')).toBeInTheDocument();
    expect(within(dialog).getByText('Warning issued')).toBeInTheDocument();

    // Check special policy disclosure for WARNING_ISSUED
    expect(
      within(dialog).getByText(
        'Records administrative caution; does not modify assessment scores.',
      ),
    ).toBeInTheDocument();

    const textarea = within(dialog).getByRole('textbox', { name: /Administrative Rationale/i });
    const confirmBtn = within(dialog).getByRole('button', { name: 'Confirm Warning' });
    const counter = within(dialog).getByText('0 / 2,000 characters');
    expect(counter).toBeInTheDocument();
    expect(confirmBtn).toBeDisabled();

    // Type 4 characters (< 5 min required)
    await user.type(textarea, 'Warn');
    expect(within(dialog).getByText('4 / 2,000 characters')).toBeInTheDocument();
    expect(within(dialog).getByText('1 more character needed.')).toBeInTheDocument();
    expect(confirmBtn).toBeDisabled();

    // Type 5th character -> becomes enabled
    await user.type(textarea, '!');
    expect(within(dialog).getByText('5 / 2,000 characters')).toBeInTheDocument();
    expect(confirmBtn).toBeEnabled();

    // Cancel closes dialog without any API call
    const cancelBtn = within(dialog).getByRole('button', { name: 'Cancel' });
    await user.click(cancelBtn);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/decision/'))).toBe(false);
  });

  it('8. displays special policy disclosure for VIOLATION_CONFIRMED and submits decision with full server reconciliation', async () => {
    const user = userEvent.setup();
    let detailCalls = 0;

    const reconciledDetail: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      review_status: 'VIOLATION_CONFIRMED',
      review: {
        ...populatedDetail.review!,
        status: 'VIOLATION_CONFIRMED',
        reviewer_id: 'admin-1',
        latest_decision_at: '2026-12-08T11:00:00Z',
        updated_at: '2026-12-08T11:00:00Z',
      },
      audit_history: [
        ...populatedDetail.audit_history,
        {
          id: 'aud-3',
          review_id: 'rev-1',
          attempt_id: 'att-required-101',
          admin_id: 'admin-1',
          action: 'DECISION_RECORDED',
          previous_status: 'UNDER_REVIEW',
          new_status: 'VIOLATION_CONFIRMED',
          explanation: 'Substantiated unauthorized external assistance during timed session.',
          created_at: '2026-12-08T11:00:00Z',
        },
      ],
    };

    let decisionRequestBody: unknown = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        detailCalls += 1;
        if (detailCalls === 1) return jsonResponse(populatedDetail);
        return jsonResponse(reconciledDetail);
      }
      if (url.endsWith('/v1/admin/integrity-reviews/att-required-101/decision/')) {
        decisionRequestBody = JSON.parse(String(init?.body));
        return jsonResponse({
          ...reconciledDetail.review,
          review: reconciledDetail.review,
          audit_entry: reconciledDetail.audit_history[reconciledDetail.audit_history.length - 1],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-required-101']);

    await screen.findByRole('heading', {
      name: /Ada Lovelace — Systems Architecture Practicum/i,
    });

    // Open Confirm Violation modal
    await user.click(screen.getByRole('button', { name: 'Confirm Violation' }));
    const dialog = screen.getByRole('dialog');

    // Verify special policy disclosure for VIOLATION_CONFIRMED
    expect(
      within(dialog).getByText(
        'Records administrative finding; does not automatically fail assessment or revoke verified skills.',
      ),
    ).toBeInTheDocument();

    const textarea = within(dialog).getByRole('textbox', { name: /Administrative Rationale/i });
    const rationaleText =
      'Substantiated unauthorized external assistance during timed session.';
    await user.type(textarea, rationaleText);

    const confirmBtn = within(dialog).getByRole('button', { name: 'Confirm Violation' });
    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    // Modal closes
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Decision API was called with exact contract
    expect(decisionRequestBody).toEqual({
      status: 'VIOLATION_CONFIRMED',
      rationale: rationaleText,
    });

    // Data reconciled: current status badge updated to Violation confirmed
    expect(
      screen.getByText(
        'Review outcome finalized: Violation confirmed. No further decision controls are available.',
      ),
    ).toBeInTheDocument();

    // Decision controls are gone
    expect(screen.queryByRole('button', { name: 'Clear Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Issue Warning' })).not.toBeInTheDocument();

    // Audit history immediately displays the newly created entry
    const auditList = screen.getByRole('list', { name: 'Review audit history' });
    const auditItems = within(auditList).getAllByRole('listitem');
    expect(auditItems).toHaveLength(3);
    expect(auditItems[2]).toHaveTextContent('Decision Recorded');
    expect(auditItems[2]).toHaveTextContent('Under review → Violation confirmed');
    expect(auditItems[2]).toHaveTextContent(rationaleText);
    expect(auditItems[2]).toHaveTextContent('Admin admin-1');
  });

  it('9. handles backend 400 validation error and 500 server error inside the modal without closing', async () => {
    const user = userEvent.setup();
    let decisionCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        return jsonResponse(populatedDetail);
      }
      if (url.endsWith('/v1/admin/integrity-reviews/att-required-101/decision/')) {
        decisionCalls += 1;
        if (decisionCalls === 1) {
          return jsonResponse(
            { detail: 'Cannot change review status once a final decision has been recorded.' },
            400,
          );
        }
        return jsonResponse({ detail: 'Internal server error' }, 500);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-required-101']);
    await screen.findByRole('heading', {
      name: /Ada Lovelace — Systems Architecture Practicum/i,
    });

    await user.click(screen.getByRole('button', { name: 'Clear Review' }));
    const dialog = screen.getByRole('dialog');
    const textarea = within(dialog).getByRole('textbox', { name: /Administrative Rationale/i });
    await user.type(textarea, 'Signals reviewed and deemed false positives.');

    const confirmBtn = within(dialog).getByRole('button', { name: 'Confirm Clear Review' });
    await user.click(confirmBtn);

    // Modal stays open and displays 400 error banner
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Unable to record decision');
    expect(alert).toHaveTextContent(
      'Cannot change review status once a final decision has been recorded.',
    );
    expect(textarea).toHaveValue('Signals reviewed and deemed false positives.');

    // Second click returns 500 error
    await user.click(confirmBtn);
    expect(
      await within(dialog).findByText('Internal server error'),
    ).toBeInTheDocument();
  });

  it('10. prevents duplicate decision submissions while request is in flight', async () => {
    const user = userEvent.setup();
    const deferredDecision = deferredResponse();
    let decisionCount = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        return jsonResponse(populatedDetail);
      }
      if (url.endsWith('/v1/admin/integrity-reviews/att-required-101/decision/')) {
        decisionCount += 1;
        return deferredDecision.promise;
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-required-101']);
    await screen.findByRole('heading', {
      name: /Ada Lovelace — Systems Architecture Practicum/i,
    });

    await user.click(screen.getByRole('button', { name: 'Clear Review' }));
    const dialog = screen.getByRole('dialog');
    const textarea = within(dialog).getByRole('textbox', { name: /Administrative Rationale/i });
    await user.type(textarea, 'Verified that no misconduct occurred during the attempt.');

    const confirmBtn = within(dialog).getByRole('button', { name: 'Confirm Clear Review' });
    await user.click(confirmBtn);

    // Button enters loading state and is disabled
    expect(confirmBtn).toHaveTextContent('Submitting...');
    expect(confirmBtn).toBeDisabled();

    // Extra click while in flight
    await user.click(confirmBtn);
    expect(decisionCount).toBe(1);

    // Resolve deferred promise
    await act(async () => {
      deferredDecision.resolve(
        jsonResponse({
          ...populatedDetail.review,
          status: 'CLEARED',
          review: populatedDetail.review,
          audit_entry: populatedDetail.audit_history[0],
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('11. displays Camera Pattern Summary panel with face absence, multiple faces, unknown durations, and recovery details', async () => {
    const detailWithCameraPatterns: AdminAttemptIntegrityDetailResponse = {
      ...populatedDetail,
      camera_intelligence_summary: {
        detected_patterns: ['SUSTAINED_FACE_ABSENCE', 'REPEATED_MULTIPLE_FACES'],
        active_pattern: null,
        face_absence: {
          observation_count: 3,
          max_consecutive_observations: 3,
          current_consecutive_observations: 0,
          episode_count: 1,
          measured_duration_ms: 34_000,
          duration_is_estimated: true,
          unknown_duration_episodes: 0,
          first_observed_at: '2026-12-08T10:02:00Z',
          latest_observed_at: '2026-12-08T10:02:34Z',
          recovered_at: '2026-12-08T10:02:36Z',
          recovered: true,
          threshold_met: true,
        },
        multiple_faces: {
          observation_count: 3,
          max_consecutive_observations: 1,
          current_consecutive_observations: 0,
          episode_count: 3,
          measured_duration_ms: null,
          duration_is_estimated: true,
          unknown_duration_episodes: 3,
          max_face_count_observed: 3,
          first_observed_at: '2026-12-08T10:05:00Z',
          latest_observed_at: '2026-12-08T10:09:00Z',
          recovered_at: null,
          recovered: false,
          threshold_met: true,
        },
        deduplicated_duplicates_count: 0,
        policy_thresholds: {
          min_sustained_absence_duration_ms: 30_000,
          min_consecutive_absence_observations: 3,
          min_multiple_face_observations: 3,
          min_consecutive_multiple_face_observations: 3,
          min_sustained_multiple_face_duration_ms: 15_000,
          duplicate_event_window_ms: 1000,
        },
        trigger_reason:
          'Client reported sustained face absence (34s measured; threshold: 30s). Client reported 3 multiple-face observations during the attempt (threshold: 3).',
        trust_level: 'CLIENT_OBSERVATION',
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/attempts/att-required-101/integrity/')) {
        return jsonResponse(detailWithCameraPatterns);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAt(['/admin/integrity-reviews/att-required-101']);
    const panel = await screen.findByTestId('camera-intelligence-summary');
    expect(within(panel).getByText('Camera Pattern Summary')).toBeInTheDocument();
    expect(within(panel).getByText('CLIENT_OBSERVATION')).toBeInTheDocument();
    expect(within(panel).getByText(/3 total · 3 max streak/i)).toBeInTheDocument();
    expect(within(panel).getByText('34.0s')).toBeInTheDocument();
    expect(within(panel).getByText(/Unknown \(not reported\) · Max 3 faces/i)).toBeInTheDocument();
    expect(within(panel).getByText(/Camera pattern trigger:/i)).toBeInTheDocument();
  });
});
