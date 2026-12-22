import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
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
    <div data-testid="integrity-reviews-location">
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

describe('Admin Integrity Review Queue (/admin/integrity-reviews)', () => {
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

  const pendingRequiredReview: AdminIntegrityReviewQueueItem = {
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
    submission_status: 'PENDING_EVALUATION',
    camera_policy: 'REQUIRED',
    review_status: 'PENDING',
    integrity_review_required: true,
    event_counts: {
      total: 3,
      by_category: { BROWSER: 1, CAMERA: 2 },
      by_type: makeEmptyCountsByType({
        CAMERA_DISCONNECTED: 2,
        TAB_HIDDEN: 1,
      }),
    },
    first_camera_interrupted_at: '2026-12-08T10:15:00Z',
    trigger_reason: 'Client reported 3 browser interruption events during the attempt (threshold: 3).',
    browser_interruption_summary: {
      interruption_count: 3,
      reported_hidden_duration_ms: 14500,
      reported_hidden_duration_is_estimated: true,
      unknown_hidden_duration_events: 0,
      first_interrupted_at: '2026-12-08T10:05:00Z',
      latest_interrupted_at: '2026-12-08T10:14:00Z',
      trust_level: 'CLIENT_OBSERVATION',
    },
    latest_decision_at: null,
    reviewer_id: 'confidential-internal-reviewer-id',
    created_at: '2026-12-08T10:15:00Z',
    updated_at: '2026-12-08T10:16:00Z',
  };

  const clearedOptionalReview: AdminIntegrityReviewQueueItem = {
    id: 'rev-2',
    attempt_id: 'att-optional-202',
    attempt_number: 2,
    attempt_status: 'IN_PROGRESS',
    assessment: {
      id: 'assess-2',
      title: 'SQL Performance Tuning',
      difficulty: 'INTERMEDIATE',
      camera_policy: 'OPTIONAL',
    },
    candidate: {
      id: 'cand-2',
      first_name: 'Claude',
      last_name: 'Shannon',
      full_name: 'Claude Shannon',
      email: 'claude@skilltojob.dev',
    },
    submission_id: null,
    submission_status: null,
    camera_policy: 'OPTIONAL',
    review_status: 'CLEARED',
    integrity_review_required: false,
    event_counts: {
      total: 1,
      by_category: { BROWSER: 1, CAMERA: 0 },
      by_type: makeEmptyCountsByType({
        WINDOW_BLUR: 1,
      }),
    },
    first_camera_interrupted_at: null,
    latest_decision_at: '2026-12-08T09:30:00Z',
    reviewer_id: 'confidential-internal-reviewer-id',
    created_at: '2026-12-08T09:00:00Z',
    updated_at: '2026-12-08T09:30:00Z',
  };

  function buildListResponse(
    results: AdminIntegrityReviewQueueItem[],
    overrides: Partial<AdminIntegrityReviewListResponse> = {},
  ): AdminIntegrityReviewListResponse {
    const byStatus = {
      PENDING: results.filter((r) => r.review_status === 'PENDING').length,
      UNDER_REVIEW: results.filter((r) => r.review_status === 'UNDER_REVIEW').length,
      CLEARED: results.filter((r) => r.review_status === 'CLEARED').length,
      WARNING_ISSUED: results.filter((r) => r.review_status === 'WARNING_ISSUED').length,
      VIOLATION_CONFIRMED: results.filter((r) => r.review_status === 'VIOLATION_CONFIRMED').length,
    };

    return {
      count: results.length,
      current_page_count: results.length,
      page: 1,
      page_size: 20,
      total_pages: 1,
      next: null,
      previous: null,
      summary: {
        total: results.length,
        pending: byStatus.PENDING,
        under_review: byStatus.UNDER_REVIEW,
        cleared: byStatus.CLEARED,
        warning_issued: byStatus.WARNING_ISSUED,
        violation_confirmed: byStatus.VIOLATION_CONFIRMED,
        by_status: byStatus,
      },
      results,
      ...overrides,
    };
  }

  function renderIntegrityReviews(initialEntries: string[] = ['/admin/integrity-reviews']) {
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

  it('1. restricts /admin/integrity-reviews from unauthenticated, CANDIDATE, and EMPLOYER users and exposes nav only to ADMIN', async () => {
    const user = userEvent.setup();

    // Unauthenticated -> redirects to /login
    clearTokens();
    const unauthView = renderIntegrityReviews();
    expect(await screen.findByRole('heading', { name: /Sign in/i })).toBeInTheDocument();
    unauthView.unmount();

    // CANDIDATE -> Unauthorized + no queue API call + hidden from nav
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });
    const candView = renderIntegrityReviews();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    const candNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(candNav).queryByRole('link', { name: 'Integrity Reviews' })).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/v1/admin/integrity-reviews/')),
    ).toBe(false);
    candView.unmount();

    // EMPLOYER -> Unauthorized + hidden from nav
    fetchMock.mockReset();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });
    const empView = renderIntegrityReviews();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    const empNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(empNav).queryByRole('link', { name: 'Integrity Reviews' })).not.toBeInTheDocument();
    empView.unmount();

    // ADMIN -> allowed + visible in desktop and mobile navigation
    fetchMock.mockReset();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) {
        return jsonResponse(buildListResponse([]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderIntegrityReviews();
    expect(
      await screen.findByRole('heading', { name: 'Integrity Review Queue' }),
    ).toBeInTheDocument();

    const desktopNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    const navLink = within(desktopNav).getByRole('link', { name: 'Integrity Reviews' });
    expect(navLink).toHaveAttribute('href', '/admin/integrity-reviews');
    expect(navLink).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const mobileNav = await screen.findByRole('navigation', {
      name: 'Mobile workspace navigation',
    });
    expect(within(mobileNav).getByRole('link', { name: 'Integrity Reviews' })).toHaveAttribute(
      'href',
      '/admin/integrity-reviews',
    );
  });

  it('2. renders queue rows, authoritative counts, trust boundaries, and exposes no confidential data', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) {
        return jsonResponse(buildListResponse([pendingRequiredReview, clearedOptionalReview]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderIntegrityReviews();

    const table = await screen.findByRole('table');
    const summaryRegion = screen.getByLabelText('Integrity review summary');
    expect(within(summaryRegion).getByText('2')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Warnings: 0 · Confirmed: 0')).toBeInTheDocument();

    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3);

    // Row 1: PENDING REQUIRED review with camera interruption & submission status
    expect(within(rows[1]).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(rows[1]).getByText('ada@skilltojob.dev')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Systems Architecture Practicum')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Attempt ID: att-required-101')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Camera Required')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Pending review')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Monitoring signal recorded')).toBeInTheDocument();
    expect(rows[1].textContent).toContain('Browser: 1 · Camera: 2 · Total: 3');
    expect(within(rows[1]).getByText(/First interruption:/i)).toBeInTheDocument();
    expect(rows[1].textContent).toContain('Tab/focus interruptions: 3 · Reported hidden: 14.5s');
    expect(
      within(rows[1]).getByText(
        /Trigger: Client reported 3 browser interruption events during the attempt \(threshold: 3\)\./i,
      ),
    ).toBeInTheDocument();
    expect(within(rows[1]).getByText('Submitted')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Pending evaluation')).toBeInTheDocument();
    expect(within(rows[1]).getByText('CLIENT_OBSERVATION')).toBeInTheDocument();
    expect(within(rows[1]).getByText('SERVER_AUTHORITATIVE')).toBeInTheDocument();

    // Row 2: CLEARED OPTIONAL review without interruption or submission
    expect(within(rows[2]).getByText('Claude Shannon')).toBeInTheDocument();
    expect(within(rows[2]).getByText('SQL Performance Tuning')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Camera Optional')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Cleared')).toBeInTheDocument();
    expect(rows[2].textContent).toContain('Browser: 1 · Camera: 0 · Total: 1');
    expect(within(rows[2]).getByText('No camera interruption')).toBeInTheDocument();
    expect(within(rows[2]).getByText('No submission')).toBeInTheDocument();

    // Security & trust presentation checks
    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toContain('CLIENT_OBSERVATION');
    expect(bodyText).toContain('SERVER_AUTHORITATIVE');
    expect(bodyText).not.toMatch(/\bcheater\b|\bcheating\b/i);
    expect(bodyText).not.toContain('confidential-internal-reviewer-id');
    expect(bodyText).not.toMatch(
      /response_text|selected_option_id|correct_option_id|overall_feedback|responses_snapshot/i,
    );
    expect(
      screen.queryByRole('button', { name: /approve|reject|revoke|fail|confirm violation/i }),
    ).not.toBeInTheDocument();
  });

  it('3. handles loading skeletons, API errors with retry without showing empty state, and empty queue', async () => {
    const user = userEvent.setup();
    const deferred = deferredResponse();
    let callCount = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) {
        callCount += 1;
        if (callCount === 1) return deferred.promise;
        return jsonResponse(buildListResponse([]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderIntegrityReviews();

    expect(
      await screen.findByRole('status', { name: 'Loading integrity reviews' }),
    ).toBeInTheDocument();

    await act(async () => {
      deferred.resolve(jsonResponse({ detail: 'Integrity review service unavailable.' }, 503));
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Integrity review service unavailable.');
    // Crucial: must not silently show empty queue card on API failure
    expect(screen.queryByText('No integrity reviews in queue.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No integrity reviews in queue.')).toBeInTheDocument();
  });

  it('4. supports server-side search and filters, resets page to 1, displays filtered-empty state, and clears filters', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) {
        requestedUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const status = parsed.searchParams.get('status') ?? '';
        const cameraPolicy = parsed.searchParams.get('camera_policy') ?? '';
        const signalCategory = parsed.searchParams.get('signal_category') ?? '';
        const eventType = parsed.searchParams.get('event_type') ?? '';
        const search = (parsed.searchParams.get('search') ?? '').toLowerCase();

        const all = [pendingRequiredReview, clearedOptionalReview];
        const filtered = all.filter((item) => {
          if (status && item.review_status !== status) return false;
          if (cameraPolicy && item.camera_policy !== cameraPolicy) return false;
          if (signalCategory === 'CAMERA' && item.event_counts.by_category.CAMERA === 0) {
            return false;
          }
          if (signalCategory === 'BROWSER' && item.event_counts.by_category.BROWSER === 0) {
            return false;
          }
          if (eventType && (item.event_counts.by_type[eventType as IntegritySignalEventType] ?? 0) === 0) {
            return false;
          }
          if (
            search &&
            !item.candidate.full_name.toLowerCase().includes(search) &&
            !item.candidate.email.toLowerCase().includes(search) &&
            !item.assessment.title.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        });

        return jsonResponse(
          buildListResponse(filtered, {
            summary: {
              total: all.length,
              pending: all.filter((r) => r.review_status === 'PENDING').length,
              under_review: all.filter((r) => r.review_status === 'UNDER_REVIEW').length,
              cleared: all.filter((r) => r.review_status === 'CLEARED').length,
              warning_issued: all.filter((r) => r.review_status === 'WARNING_ISSUED').length,
              violation_confirmed: all.filter((r) => r.review_status === 'VIOLATION_CONFIRMED').length,
              by_status: {
                PENDING: all.filter((r) => r.review_status === 'PENDING').length,
                UNDER_REVIEW: all.filter((r) => r.review_status === 'UNDER_REVIEW').length,
                CLEARED: all.filter((r) => r.review_status === 'CLEARED').length,
                WARNING_ISSUED: all.filter((r) => r.review_status === 'WARNING_ISSUED').length,
                VIOLATION_CONFIRMED: all.filter((r) => r.review_status === 'VIOLATION_CONFIRMED').length,
              },
            },
          }),
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderIntegrityReviews(['/admin/integrity-reviews?page=2']);
    await waitFor(() => expect(requestedUrls).toHaveLength(2));
    // Initial page=2 normalized to page 1 because total_pages is 1
    expect(screen.getByTestId('integrity-reviews-location')).toHaveTextContent(
      '/admin/integrity-reviews',
    );

    // Search submits only on form submit
    await user.type(screen.getByLabelText('Search Queue'), 'Ada');
    expect(requestedUrls).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(requestedUrls).toHaveLength(3));
    expect(requestedUrls[2]).toContain('search=Ada');
    expect(screen.getByText('Active filters:')).toBeInTheDocument();
    // Global summary card remains independent of active filters (total=2 vs filtered=1)
    const summaryDuringSearch = screen.getByLabelText('Integrity review summary');
    expect(within(summaryDuringSearch).getByText('Total Reviews')).toBeInTheDocument();
    expect(within(summaryDuringSearch).getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 1 of 1 matching review');

    // Status filter
    await user.selectOptions(screen.getByLabelText('Review Status'), 'PENDING');
    await waitFor(() => expect(requestedUrls).toHaveLength(4));
    expect(requestedUrls[3]).toContain('status=PENDING');

    // Camera policy filter
    await user.selectOptions(screen.getByLabelText('Camera Policy'), 'REQUIRED');
    await waitFor(() => expect(requestedUrls).toHaveLength(5));
    expect(requestedUrls[4]).toContain('camera_policy=REQUIRED');

    // Signal category filter
    await user.selectOptions(screen.getByLabelText('Signal Category'), 'CAMERA');
    await waitFor(() => expect(requestedUrls).toHaveLength(6));
    expect(requestedUrls[5]).toContain('signal_category=CAMERA');

    // Event type filter causing filtered-empty state while summary remains global
    await user.selectOptions(screen.getByLabelText('Event Type'), 'WINDOW_BLUR');
    await waitFor(() => expect(requestedUrls).toHaveLength(7));
    expect(requestedUrls[6]).toContain('event_type=WINDOW_BLUR');
    expect(
      await screen.findByText('No integrity reviews match your active filters.'),
    ).toBeInTheDocument();
    expect(within(screen.getByLabelText('Integrity review summary')).getByText('2')).toBeInTheDocument();

    // Clear Filters resets URL and reloads full queue
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    await waitFor(() => expect(requestedUrls).toHaveLength(8));
    expect(screen.getByTestId('integrity-reviews-location')).toHaveTextContent(
      '/admin/integrity-reviews',
    );
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Claude Shannon')).toBeInTheDocument();
  });

  it('5. supports pagination controls and resets page to 1 when a filter changes on page 2', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) {
        requestedUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const page = Number(parsed.searchParams.get('page') ?? '1');
        const status = parsed.searchParams.get('status') ?? '';

        if (status === 'CLEARED') {
          return jsonResponse(buildListResponse([clearedOptionalReview]));
        }

        const item = page === 1 ? pendingRequiredReview : clearedOptionalReview;
        return jsonResponse(
          buildListResponse([item], {
            count: 25,
            current_page_count: 1,
            page,
            page_size: 20,
            total_pages: 2,
            next: page < 2 ? '/api/v1/admin/integrity-reviews/?page=2' : null,
            previous: page > 1 ? '/api/v1/admin/integrity-reviews/?page=1' : null,
          }),
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderIntegrityReviews();
    const page1Table = await screen.findByRole('table');
    expect(within(page1Table).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 1 of 25 matching reviews');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    const page2Table = await screen.findByRole('table');
    expect(within(page2Table).getByText('Claude Shannon')).toBeInTheDocument();
    expect(screen.getByTestId('integrity-reviews-location')).toHaveTextContent(
      '/admin/integrity-reviews?page=2',
    );
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    // Changing a filter while on page 2 resets pagination back to page 1
    await user.selectOptions(screen.getByLabelText('Review Status'), 'CLEARED');
    await waitFor(() =>
      expect(screen.getByTestId('integrity-reviews-location')).toHaveTextContent(
        '/admin/integrity-reviews?status=CLEARED',
      ),
    );
    expect(requestedUrls[requestedUrls.length - 1]).toContain('page=1');
  });

  it('6. displays camera face absence and multiple-face pattern indicators when camera_intelligence_summary is present', async () => {
    const withCameraIntelligence: AdminIntegrityReviewQueueItem = {
      ...pendingRequiredReview,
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
          max_face_count_observed: 2,
          first_observed_at: '2026-12-08T10:05:00Z',
          latest_observed_at: '2026-12-08T10:09:00Z',
          recovered_at: '2026-12-08T10:09:04Z',
          recovered: true,
          threshold_met: true,
        },
        deduplicated_duplicates_count: 1,
        policy_thresholds: {
          min_sustained_absence_duration_ms: 30_000,
          min_consecutive_absence_observations: 3,
          min_multiple_face_observations: 3,
          min_consecutive_multiple_face_observations: 3,
          min_sustained_multiple_face_duration_ms: 15_000,
          duplicate_event_window_ms: 1000,
        },
        trigger_reason: 'Client reported sustained face absence.',
        trust_level: 'CLIENT_OBSERVATION',
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-reviews/')) {
        return jsonResponse(buildListResponse([withCameraIntelligence]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderIntegrityReviews();
    const table = await screen.findByRole('table');
    expect(within(table).getByText(/Face absence:/i)).toBeInTheDocument();
    expect(within(table).getByText('34.0s')).toBeInTheDocument();
    expect(within(table).getByText(/Multiple faces:/i)).toBeInTheDocument();
    expect(within(table).getByText('Unknown')).toBeInTheDocument();
  });
});
