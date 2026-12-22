import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
  AdminAttemptDetailResponse,
  AdminAttemptIntegrityDetailResponse,
  AdminAttemptSummaryItem,
  IntegritySignalEventType,
} from '../types';

function emptyByType(): Record<IntegritySignalEventType, number> {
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
  };
}

function buildIntegrityResponse(
  attemptId: string,
  overrides: Partial<AdminAttemptIntegrityDetailResponse> = {},
): AdminAttemptIntegrityDetailResponse {
  return {
    attempt: {
      id: attemptId,
      attempt_number: 1,
      max_attempts: 3,
      status: 'SUBMITTED',
      started_at: '2026-12-07T09:00:00Z',
      expires_at: '2026-12-07T10:00:00Z',
      duration_minutes: 60,
      created_at: '2026-12-07T09:00:00Z',
      updated_at: '2026-12-07T09:48:00Z',
    },
    assessment: {
      id: 'assess-2',
      title: 'Database Query Tuning',
      difficulty: 'INTERMEDIATE',
      status: 'PUBLISHED',
      camera_policy: 'OPTIONAL',
      passing_score: 75,
    },
    candidate: {
      id: 'cand-2',
      first_name: 'Claude',
      last_name: 'Shannon',
      full_name: 'Claude Shannon',
      email: 'claude@skilltojob.dev',
    },
    submission: {
      id: 'sub-99',
      status: 'EVALUATED',
      submitted_at: '2026-12-07T09:48:00Z',
      reviewed_at: '2026-12-07T11:30:00Z',
      passed: true,
      final_score: 92,
      final_percentage: 92,
      total_max_points: 100,
    },
    camera_policy: 'OPTIONAL',
    integrity_review_required: false,
    review_status: null,
    review: null,
    camera_interruption_summary: {
      first_interrupted_at: null,
      latest_interrupted_at: null,
      disconnect_count: 0,
      permission_denied_count: 0,
    },
    event_counts: {
      total: 0,
      by_category: { BROWSER: 0, CAMERA: 0 },
      by_type: emptyByType(),
    },
    events: [],
    lifecycle_events: [],
    audit_history: [],
    ...overrides,
  };
}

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
  const navigate = useNavigate();

  return (
    <div data-testid="admin-attempts-location-harness">
      <span data-testid="current-location">{`${location.pathname}${location.search}`}</span>
      <button type="button" onClick={() => navigate(-1)}>
        Browser Back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Browser Forward
      </button>
    </div>
  );
}

describe('Admin Assessment Attempt Monitoring (/admin/attempts)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const currentAdmin: AuthUser = {
    id: 'admin-self',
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

  // Deliberately give an old expires_at while backend reports status: 'IN_PROGRESS'
  // to verify the frontend trusts backend-resolved status instead of recalculating.
  const inProgressAttempt: AdminAttemptSummaryItem = {
    id: 'att-in-progress',
    attempt_number: 1,
    max_attempts: 3,
    status: 'IN_PROGRESS',
    started_at: '2026-12-08T10:00:00Z',
    expires_at: '2020-01-01T00:00:00Z',
    duration_minutes: 60,
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    assessment: {
      id: 'assess-1',
      title: 'Distributed Systems Challenge',
      difficulty: 'ADVANCED',
    },
    submission: null,
  };

  const submittedAttempt: AdminAttemptSummaryItem = {
    id: 'att-submitted',
    attempt_number: 2,
    max_attempts: 3,
    status: 'SUBMITTED',
    started_at: '2026-12-07T09:00:00Z',
    expires_at: '2026-12-07T10:00:00Z',
    duration_minutes: 60,
    candidate: {
      id: 'cand-2',
      first_name: 'Claude',
      last_name: 'Shannon',
      full_name: 'Claude Shannon',
      email: 'claude@skilltojob.dev',
    },
    assessment: {
      id: 'assess-2',
      title: 'Database Query Tuning',
      difficulty: 'INTERMEDIATE',
    },
    submission: {
      id: 'sub-99',
      status: 'EVALUATED',
      submitted_at: '2026-12-07T09:48:00Z',
      passed: true,
      final_score: 92,
      final_percentage: 92,
    },
  };

  const expiredAttempt: AdminAttemptSummaryItem = {
    id: 'att-expired',
    attempt_number: 1,
    max_attempts: 2,
    status: 'EXPIRED',
    started_at: '2026-12-06T08:00:00Z',
    expires_at: '2026-12-06T09:00:00Z',
    duration_minutes: 60,
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    assessment: {
      id: 'assess-2',
      title: 'Database Query Tuning',
      difficulty: 'INTERMEDIATE',
    },
    submission: null,
  };

  const submittedAttemptDetail: AdminAttemptDetailResponse = {
    id: 'att-submitted',
    attempt_number: 2,
    max_attempts: 3,
    status: 'SUBMITTED',
    started_at: '2026-12-07T09:00:00Z',
    expires_at: '2026-12-07T10:00:00Z',
    duration_minutes: 60,
    candidate: {
      id: 'cand-2',
      first_name: 'Claude',
      last_name: 'Shannon',
      full_name: 'Claude Shannon',
      email: 'claude@skilltojob.dev',
    },
    assessment: {
      id: 'assess-2',
      title: 'Database Query Tuning',
      difficulty: 'INTERMEDIATE',
      passing_score: 75,
      duration_minutes: 60,
      max_attempts: 3,
      total_tasks: 4,
    },
    progress_summary: {
      answered_tasks_count: 4,
      total_tasks_count: 4,
    },
    submission: {
      id: 'sub-99',
      status: 'EVALUATED',
      submitted_at: '2026-12-07T09:48:00Z',
      passed: true,
      objective_score: 40,
      objective_max_points: 40,
      objective_percentage: 100,
      manual_score: 52,
      manual_max_points: 60,
      final_score: 92,
      total_max_points: 100,
      final_percentage: 92,
      requires_manual_evaluation: true,
      pending_manual_tasks: 0,
      reviewed_at: '2026-12-07T11:30:00Z',
    },
  };

  const unsubmittedAttemptDetail: AdminAttemptDetailResponse = {
    id: 'att-in-progress',
    attempt_number: 1,
    max_attempts: 3,
    status: 'IN_PROGRESS',
    started_at: '2026-12-08T10:00:00Z',
    expires_at: '2020-01-01T00:00:00Z',
    duration_minutes: 60,
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    assessment: {
      id: 'assess-1',
      title: 'Distributed Systems Challenge',
      difficulty: 'ADVANCED',
      passing_score: 80,
      duration_minutes: 60,
      max_attempts: 3,
      total_tasks: 5,
    },
    progress_summary: {
      answered_tasks_count: 2,
      total_tasks_count: 5,
    },
    submission: null,
  };

  function renderAdminAttempts(initialEntries: string[] = ['/admin/attempts']) {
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

  it('1. restricts /admin/attempts from CANDIDATE and EMPLOYER users', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const candView = renderAdminAttempts();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    candView.unmount();

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    renderAdminAttempts();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('2. renders backend summary cards, trusts backend-resolved status, and displays submitted & unsubmitted rows', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) {
        return jsonResponse({
          count: 2,
          next: null,
          previous: null,
          results: [
            { id: 'assess-1', title: 'Distributed Systems Challenge' },
            { id: 'assess-2', title: 'Database Query Tuning' },
          ],
        });
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 100,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 2, active: 2, inactive: 0 },
          results: [
            { id: 'cand-1', full_name: 'Ada Lovelace' },
            { id: 'cand-2', full_name: 'Claude Shannon' },
          ],
        });
      }
      if (url.includes('/v1/admin/attempts/')) {
        return jsonResponse({
          count: 3,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 12, in_progress: 4, submitted: 5, expired: 3 },
          results: [inProgressAttempt, submittedAttempt, expiredAttempt],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts();

    expect(
      await screen.findByRole('heading', { name: 'Assessment Attempt Monitoring' }),
    ).toBeInTheDocument();

    // Wait for attempts table & backend summary metrics to finish loading
    const table = await screen.findByRole('table');
    const summaryRegion = screen.getByLabelText('Assessment attempt summary');
    expect(await within(summaryRegion).findByText('12')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('4')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('5')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('3')).toBeInTheDocument();

    const rows = within(table).getAllByRole('row');

    // Row 1: IN_PROGRESS despite past expires_at (proves backend-resolved status is used)
    expect(within(rows[1]).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Distributed Systems Challenge')).toBeInTheDocument();
    expect(within(rows[1]).getByText('ADVANCED')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Attempt 1/3')).toBeInTheDocument();
    expect(within(rows[1]).getAllByText('In Progress').length).toBeGreaterThanOrEqual(2);

    // Row 2: SUBMITTED with Passed badge & score + percentage
    expect(within(rows[2]).getByText('Claude Shannon')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Passed')).toBeInTheDocument();
    expect(within(rows[2]).getByText('92 pts (92%)')).toBeInTheDocument();
    expect(within(rows[2]).getByText('EVALUATED')).toBeInTheDocument();

    // Row 3: EXPIRED without submission
    expect(within(rows[3]).getByText('Expired')).toBeInTheDocument();
    expect(within(rows[3]).getByText('No Submission')).toBeInTheDocument();
  });

  it('3. supports search, status/assessment/candidate filters synced with URL, empty state, and clear', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) {
        return jsonResponse({
          count: 2,
          next: null,
          previous: null,
          results: [
            { id: 'assess-1', title: 'Distributed Systems Challenge' },
            { id: 'assess-2', title: 'Database Query Tuning' },
          ],
        });
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 100,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 2, active: 2, inactive: 0 },
          results: [
            { id: 'cand-1', full_name: 'Ada Lovelace' },
            { id: 'cand-2', full_name: 'Claude Shannon' },
          ],
        });
      }
      if (url.includes('/v1/admin/attempts/')) {
        requestedUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const search = (parsed.searchParams.get('search') ?? '').toLowerCase();
        const status = parsed.searchParams.get('status') ?? '';
        const assessmentId = parsed.searchParams.get('assessment_id') ?? '';
        const candidateId = parsed.searchParams.get('candidate_id') ?? '';

        const all = [inProgressAttempt, submittedAttempt, expiredAttempt];
        const filtered = all.filter((item) => {
          if (status && item.status !== status) return false;
          if (assessmentId && item.assessment.id !== assessmentId) return false;
          if (candidateId && item.candidate.id !== candidateId) return false;
          if (
            search &&
            !item.candidate.full_name.toLowerCase().includes(search) &&
            !item.assessment.title.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        });

        return jsonResponse({
          count: filtered.length,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: {
            total: filtered.length,
            in_progress: filtered.filter((a) => a.status === 'IN_PROGRESS').length,
            submitted: filtered.filter((a) => a.status === 'SUBMITTED').length,
            expired: filtered.filter((a) => a.status === 'EXPIRED').length,
          },
          results: filtered,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts();
    const initialTable = await screen.findByRole('table');
    expect(within(initialTable).getByText('Claude Shannon')).toBeInTheDocument();
    expect(requestedUrls).toHaveLength(1);

    // Search does not fire on keystroke
    await user.type(screen.getByLabelText('Search Attempts'), 'Claude');
    expect(requestedUrls).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(requestedUrls).toHaveLength(2));
    expect(requestedUrls[1]).toContain('search=Claude');
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/admin/attempts?search=Claude',
    );

    // Status filter
    await user.selectOptions(screen.getByLabelText('Attempt Status'), 'SUBMITTED');
    await waitFor(() => expect(requestedUrls).toHaveLength(3));
    expect(requestedUrls[2]).toContain('status=SUBMITTED');

    // Assessment filter
    await user.selectOptions(screen.getByLabelText('Assessment'), 'assess-2');
    await waitFor(() => expect(requestedUrls).toHaveLength(4));
    expect(requestedUrls[3]).toContain('assessment_id=assess-2');

    // Candidate filter (mismatch -> empty state)
    await user.selectOptions(screen.getByLabelText('Candidate'), 'cand-1');
    await waitFor(() => expect(requestedUrls).toHaveLength(5));
    expect(requestedUrls[4]).toContain('candidate_id=cand-1');
    expect(
      await screen.findByText('No assessment attempts found matching your criteria.'),
    ).toBeInTheDocument();

    // Clear resets all filters
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    await waitFor(() => expect(requestedUrls).toHaveLength(6));
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/attempts');
    const clearedTable = await screen.findByRole('table');
    expect(within(clearedTable).getByText('Distributed Systems Challenge')).toBeInTheDocument();
  });

  it('4. supports pagination, out-of-range normalization, loading skeletons, and error retry', async () => {
    const user = userEvent.setup();
    const deferred = deferredResponse();
    let listCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) return jsonResponse({ results: [] });
      if (url.includes('/v1/admin/users/')) return jsonResponse({ results: [] });
      if (url.includes('/v1/admin/attempts/')) {
        listCalls += 1;
        if (listCalls === 1) return deferred.promise;
        if (listCalls === 2) {
          return jsonResponse({
            count: 25,
            page: 50,
            page_size: 20,
            total_pages: 2,
            next: null,
            previous: null,
            summary: { total: 25, in_progress: 10, submitted: 10, expired: 5 },
            results: [],
          });
        }
        const parsed = new URL(url, 'https://example.test');
        const page = Number(parsed.searchParams.get('page') ?? '1');
        return jsonResponse({
          count: 25,
          page,
          page_size: 20,
          total_pages: 2,
          next: page < 2 ? '/api/v1/admin/attempts/?page=2' : null,
          previous: page > 1 ? '/api/v1/admin/attempts/?page=1' : null,
          summary: { total: 25, in_progress: 10, submitted: 10, expired: 5 },
          results: [page === 1 ? inProgressAttempt : submittedAttempt],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts(['/admin/attempts?page=50']);

    expect(
      await screen.findByRole('status', { name: 'Loading assessment attempts' }),
    ).toBeInTheDocument();

    await act(async () => {
      deferred.resolve(jsonResponse({ detail: 'Attempts service unavailable.' }, 503));
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Attempts service unavailable.');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    const page2Table = await screen.findByRole('table');
    expect(within(page2Table).getByText('Claude Shannon')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/attempts?page=2');

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    const page1Table = await screen.findByRole('table');
    expect(within(page1Table).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/attempts');
  });

  it('5. renders attempt detail modal for submitted and unsubmitted attempts, handles retry, and enforces strict privacy & read-only guarantees', async () => {
    const user = userEvent.setup();
    let submittedDetailCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) return jsonResponse({ results: [] });
      if (url.includes('/v1/admin/users/')) return jsonResponse({ results: [] });
      if (url.endsWith('/v1/admin/attempts/att-submitted/integrity/')) {
        return jsonResponse(buildIntegrityResponse('att-submitted'));
      }
      if (url.endsWith('/v1/admin/attempts/att-in-progress/integrity/')) {
        return jsonResponse(buildIntegrityResponse('att-in-progress'));
      }
      if (url.endsWith('/v1/admin/attempts/att-submitted/')) {
        submittedDetailCalls += 1;
        if (submittedDetailCalls === 1) {
          return jsonResponse({ detail: 'Temporary attempt detail error.' }, 500);
        }
        return jsonResponse(submittedAttemptDetail);
      }
      if (url.endsWith('/v1/admin/attempts/att-in-progress/')) {
        return jsonResponse(unsubmittedAttemptDetail);
      }
      if (url.includes('/v1/admin/attempts/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 2, in_progress: 1, submitted: 1, expired: 0 },
          results: [inProgressAttempt, submittedAttempt],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Claude Shannon')).toBeInTheDocument();

    const rows = within(table).getAllByRole('row');

    // Open unsubmitted in-progress attempt detail
    await user.click(within(rows[1]).getByRole('button', { name: 'View Details' }));
    const inProgDialog = await screen.findByRole('dialog');
    expect(await within(inProgDialog).findByText('2 / 5 tasks answered')).toBeInTheDocument();
    expect(
      within(inProgDialog).getByText('No submission submitted yet for this attempt.'),
    ).toBeInTheDocument();
    await user.click(within(inProgDialog).getByRole('button', { name: 'Close' }));

    // Open submitted attempt detail (error -> retry -> full scoring breakdown & submission link)
    await user.click(within(rows[2]).getByRole('button', { name: 'View Details' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Temporary attempt detail error.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(dialog).findByText('4 / 4 tasks answered')).toBeInTheDocument();
    expect(within(dialog).getByText('2 of 3')).toBeInTheDocument();
    expect(within(dialog).getByText('75 pts')).toBeInTheDocument();
    expect(within(dialog).getByText('40 / 40 pts (100%)')).toBeInTheDocument();
    expect(within(dialog).getByText('52 / 60 pts')).toBeInTheDocument();
    expect(within(dialog).getByText('92 / 100 pts (92%)')).toBeInTheDocument();
    expect(within(dialog).getByText('Passed')).toBeInTheDocument();
    expect(within(dialog).getByText(/Reviewed on/i)).toBeInTheDocument();

    const submissionLink = within(dialog).getByRole('link', {
      name: /Open in Submission Review Queue/i,
    });
    expect(submissionLink).toHaveAttribute('href', '/admin/submissions/sub-99');

    // Strict privacy & read-only checks
    const dialogText = dialog.textContent ?? '';
    expect(dialogText).not.toMatch(/response_text|selected_option_id|correct_option_id|overall_feedback|reviewer_id/i);
    expect(within(dialog).queryByRole('button', { name: /reset|expire|delete|edit|modify/i })).not.toBeInTheDocument();
  });

  it('6. shows integrity observation indicators on the attempts list and full chronological browser + camera timeline in the detail modal', async () => {
    const user = userEvent.setup();

    const flaggedAttempt: AdminAttemptSummaryItem = {
      ...submittedAttempt,
      id: 'att-flagged',
      camera_policy: 'REQUIRED',
      integrity_review_required: true,
      integrity_review_status: 'PENDING',
      integrity_event_count: 6,
      camera_interrupted_at: '2026-12-07T09:12:00Z',
    };

    const browserOnlyAttempt: AdminAttemptSummaryItem = {
      ...inProgressAttempt,
      id: 'att-browser-only',
      camera_policy: 'OPTIONAL',
      integrity_review_required: false,
      integrity_review_status: null,
      integrity_event_count: 1,
      camera_interrupted_at: null,
    };

    const cleanAttempt: AdminAttemptSummaryItem = {
      ...expiredAttempt,
      id: 'att-clean',
      camera_policy: 'OPTIONAL',
      integrity_review_required: false,
      integrity_review_status: null,
      integrity_event_count: 0,
      camera_interrupted_at: null,
    };

    // Intentionally return events out of chronological order to verify sorting
    const integrityPayload = buildIntegrityResponse('att-flagged', {
      camera_policy: 'REQUIRED',
      integrity_review_required: true,
      review_status: 'PENDING',
      review: {
        id: 'rev-1',
        attempt_id: 'att-flagged',
        assessment_id: 'assess-2',
        candidate_id: 'cand-2',
        camera_policy: 'REQUIRED',
        status: 'PENDING',
        created_at: '2026-12-07T09:12:00Z',
        updated_at: '2026-12-07T09:12:00Z',
        latest_decision_at: null,
        reviewer_id: null,
        summary: {
          total_events: 6,
          browser_events: 4,
          camera_events: 2,
          event_counts_by_type: {
            ...emptyByType(),
            TAB_HIDDEN: 1,
            TAB_VISIBLE: 1,
            WINDOW_BLUR: 1,
            WINDOW_FOCUS: 1,
            FACE_NOT_DETECTED: 1,
            CAMERA_DISCONNECTED: 1,
          },
          first_camera_interrupted_at: '2026-12-07T09:12:00Z',
          latest_event_at: '2026-12-07T09:15:00Z',
          trigger_reason: 'CAMERA_DISCONNECTED',
        },
      },
      camera_interruption_summary: {
        first_interrupted_at: '2026-12-07T09:12:00Z',
        latest_interrupted_at: '2026-12-07T09:12:00Z',
        disconnect_count: 1,
        permission_denied_count: 0,
      },
      camera_intelligence_summary: {
        detected_patterns: ['CAMERA_DISCONNECTED'],
        active_pattern: null,
        face_absence: {
          observation_count: 1,
          max_consecutive_observations: 1,
          current_consecutive_observations: 0,
          episode_count: 1,
          measured_duration_ms: 4200,
          duration_is_estimated: true,
          unknown_duration_episodes: 0,
          first_observed_at: '2026-12-07T09:15:00Z',
          latest_observed_at: '2026-12-07T09:15:00Z',
          recovered_at: null,
          recovered: false,
          threshold_met: false,
        },
        multiple_faces: {
          observation_count: 0,
          max_consecutive_observations: 0,
          current_consecutive_observations: 0,
          episode_count: 0,
          measured_duration_ms: null,
          duration_is_estimated: true,
          unknown_duration_episodes: 0,
          max_face_count_observed: null,
          first_observed_at: null,
          latest_observed_at: null,
          recovered_at: null,
          recovered: false,
          threshold_met: false,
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
        trigger_reason: null,
        trust_level: 'CLIENT_OBSERVATION',
      },
      event_counts: {
        total: 6,
        by_category: { BROWSER: 4, CAMERA: 2 },
        by_type: {
          ...emptyByType(),
          TAB_HIDDEN: 1,
          TAB_VISIBLE: 1,
          WINDOW_BLUR: 1,
          WINDOW_FOCUS: 1,
          FACE_NOT_DETECTED: 1,
          CAMERA_DISCONNECTED: 1,
        },
      },
      events: [
        {
          id: 'ev-6',
          attempt_id: 'att-flagged',
          category: 'CAMERA',
          event_type: 'FACE_NOT_DETECTED',
          recorded_at: '2026-12-07T09:15:00Z',
          metadata: { face_count: 0, detector_backend: 'native', duration_ms: 4200 },
          trust_level: 'CLIENT_OBSERVATION',
        },
        {
          id: 'ev-1',
          attempt_id: 'att-flagged',
          category: 'BROWSER',
          event_type: 'TAB_HIDDEN',
          recorded_at: '2026-12-07T09:05:00Z',
          metadata: {},
          trust_level: 'CLIENT_OBSERVATION',
        },
        {
          id: 'ev-3',
          attempt_id: 'att-flagged',
          category: 'BROWSER',
          event_type: 'WINDOW_BLUR',
          recorded_at: '2026-12-07T09:08:00Z',
          metadata: {},
          trust_level: 'CLIENT_OBSERVATION',
        },
        {
          id: 'ev-5',
          attempt_id: 'att-flagged',
          category: 'CAMERA',
          event_type: 'CAMERA_DISCONNECTED',
          recorded_at: '2026-12-07T09:12:00Z',
          metadata: { reason: 'track_ended' },
          trust_level: 'CLIENT_OBSERVATION',
        },
        {
          id: 'ev-2',
          attempt_id: 'att-flagged',
          category: 'BROWSER',
          event_type: 'TAB_VISIBLE',
          recorded_at: '2026-12-07T09:05:12Z',
          metadata: { duration_ms: 12000 },
          trust_level: 'CLIENT_OBSERVATION',
        },
        {
          id: 'ev-4',
          attempt_id: 'att-flagged',
          category: 'BROWSER',
          event_type: 'WINDOW_FOCUS',
          recorded_at: '2026-12-07T09:08:05Z',
          metadata: { duration_ms: 5000 },
          trust_level: 'CLIENT_OBSERVATION',
        },
      ],
    });

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) return jsonResponse({ results: [] });
      if (url.includes('/v1/admin/users/')) return jsonResponse({ results: [] });
      if (url.endsWith('/v1/admin/attempts/att-flagged/integrity/')) {
        return jsonResponse(integrityPayload);
      }
      if (url.endsWith('/v1/admin/attempts/att-clean/integrity/')) {
        return jsonResponse(buildIntegrityResponse('att-clean'));
      }
      if (url.endsWith('/v1/admin/attempts/att-flagged/')) {
        return jsonResponse({
          ...submittedAttemptDetail,
          id: 'att-flagged',
          camera_policy: 'REQUIRED',
          integrity_review_required: true,
          integrity_review_status: 'PENDING',
          integrity_event_count: 6,
        });
      }
      if (url.endsWith('/v1/admin/attempts/att-clean/')) {
        return jsonResponse({
          ...unsubmittedAttemptDetail,
          id: 'att-clean',
          status: 'EXPIRED',
          camera_policy: 'OPTIONAL',
          integrity_review_required: false,
          integrity_review_status: null,
          integrity_event_count: 0,
        });
      }
      if (url.includes('/v1/admin/attempts/')) {
        return jsonResponse({
          count: 3,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 3, in_progress: 1, submitted: 1, expired: 1 },
          results: [flaggedAttempt, browserOnlyAttempt, cleanAttempt],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts();
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row');

    // Table indicators
    expect(within(rows[1]).getByText('Pending review')).toBeInTheDocument();
    expect(within(rows[1]).getByText('6 observations')).toBeInTheDocument();
    expect(within(rows[2]).getByText('1 observation')).toBeInTheDocument();
    expect(within(rows[3]).getByText('No observations')).toBeInTheDocument();

    // Open flagged attempt detail modal
    await user.click(within(rows[1]).getByRole('button', { name: 'View Details' }));
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByText('Assessment Integrity')).toBeInTheDocument();
    expect(within(dialog).getByText('Camera Required')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Observations alone do not prove misconduct or change scores/i),
    ).toBeInTheDocument();

    const countsRegion = within(dialog).getByLabelText('Integrity observation counts');
    expect(within(countsRegion).getByText('1 hidden · 1 visible')).toBeInTheDocument();
    expect(within(countsRegion).getByText('1 blur · 1 focus')).toBeInTheDocument();
    expect(within(countsRegion).getByText('4 browser · 2 camera')).toBeInTheDocument();

    // Camera interruption & pattern summary
    expect(within(dialog).getByText('Camera interruption summary')).toBeInTheDocument();
    expect(within(dialog).getByText('Camera pattern intelligence')).toBeInTheDocument();
    expect(within(dialog).getByText(/1 obs \(4\.2s\)/i)).toBeInTheDocument();

    // Verify chronological ordering & metadata rendering
    const timeline = within(dialog).getByLabelText('Integrity event timeline');
    const items = within(timeline).getAllByRole('listitem');
    expect(items).toHaveLength(6);
    expect(items[0]).toHaveTextContent('TAB_HIDDEN');
    expect(items[1]).toHaveTextContent('TAB_VISIBLE');
    expect(items[1]).toHaveTextContent('12.0s');
    expect(items[2]).toHaveTextContent('WINDOW_BLUR');
    expect(items[3]).toHaveTextContent('WINDOW_FOCUS');
    expect(items[3]).toHaveTextContent('5.0s');
    expect(items[4]).toHaveTextContent('CAMERA_DISCONNECTED');
    expect(items[4]).toHaveTextContent('track_ended');
    expect(items[5]).toHaveTextContent('FACE_NOT_DETECTED');
    expect(items[5]).toHaveTextContent('native');
    expect(items[5]).toHaveTextContent('4.2s');

    const reviewLink = within(dialog).getByRole('link', {
      name: /Open in Integrity Review Workspace/i,
    });
    expect(reviewLink).toHaveAttribute('href', '/admin/integrity-reviews/att-flagged');

    // Privacy guard remains intact with integrity section rendered
    expect(dialog.textContent ?? '').not.toMatch(
      /response_text|selected_option_id|correct_option_id|overall_feedback|reviewer_id/i,
    );

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Open clean attempt detail modal and verify empty state
    await user.click(within(rows[3]).getByRole('button', { name: 'View Details' }));
    const cleanDialog = await screen.findByRole('dialog');
    expect(
      await within(cleanDialog).findByText(
        'No integrity observations were recorded for this attempt.',
      ),
    ).toBeInTheDocument();
    expect(within(cleanDialog).getByText('No Review Required')).toBeInTheDocument();
  });

  it('7. keeps attempt scores visible when the integrity endpoint fails and supports scoped Retry Integrity', async () => {
    const user = userEvent.setup();
    let integrityCalls = 0;

    const observedAttempt: AdminAttemptSummaryItem = {
      ...submittedAttempt,
      id: 'att-retry-integrity',
      integrity_event_count: 2,
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) return jsonResponse({ results: [] });
      if (url.includes('/v1/admin/users/')) return jsonResponse({ results: [] });
      if (url.endsWith('/v1/admin/attempts/att-retry-integrity/integrity/')) {
        integrityCalls += 1;
        if (integrityCalls === 1) {
          return jsonResponse({ detail: 'Integrity timeline temporarily unavailable.' }, 503);
        }
        return jsonResponse(
          buildIntegrityResponse('att-retry-integrity', {
            event_counts: {
              total: 2,
              by_category: { BROWSER: 2, CAMERA: 0 },
              by_type: { ...emptyByType(), TAB_HIDDEN: 1, TAB_VISIBLE: 1 },
            },
            events: [
              {
                id: 'ev-r1',
                attempt_id: 'att-retry-integrity',
                category: 'BROWSER',
                event_type: 'TAB_HIDDEN',
                recorded_at: '2026-12-07T09:10:00Z',
                metadata: {},
                trust_level: 'CLIENT_OBSERVATION',
              },
              {
                id: 'ev-r2',
                attempt_id: 'att-retry-integrity',
                category: 'BROWSER',
                event_type: 'TAB_VISIBLE',
                recorded_at: '2026-12-07T09:10:08Z',
                metadata: { duration_ms: 8000 },
                trust_level: 'CLIENT_OBSERVATION',
              },
            ],
          }),
        );
      }
      if (url.endsWith('/v1/admin/attempts/att-retry-integrity/')) {
        return jsonResponse({ ...submittedAttemptDetail, id: 'att-retry-integrity' });
      }
      if (url.includes('/v1/admin/attempts/')) {
        return jsonResponse({
          count: 1,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 1, in_progress: 0, submitted: 1, expired: 0 },
          results: [observedAttempt],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts();
    const table = await screen.findByRole('table');
    await user.click(within(table).getByRole('button', { name: 'View Details' }));
    const dialog = await screen.findByRole('dialog');

    // Attempt scores remain visible despite integrity failure
    expect(await within(dialog).findByText('92 / 100 pts (92%)')).toBeInTheDocument();
    expect(
      await within(dialog).findByText('Integrity timeline temporarily unavailable.'),
    ).toBeInTheDocument();

    // Retry integrity only
    await user.click(within(dialog).getByRole('button', { name: 'Retry Integrity' }));
    const timeline = await within(dialog).findByLabelText('Integrity event timeline');
    expect(within(timeline).getAllByRole('listitem')).toHaveLength(2);
    expect(within(timeline).getByText('8.0s')).toBeInTheDocument();
  });

  it('8. clears stale detail and integrity state on close and fetches fresh events when reopening the same attempt', async () => {
    const user = userEvent.setup();
    let detailCalls = 0;
    let integrityCalls = 0;

    const liveAttempt: AdminAttemptSummaryItem = {
      ...inProgressAttempt,
      id: 'att-reopen',
      integrity_event_count: 0,
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/assessments/')) return jsonResponse({ results: [] });
      if (url.includes('/v1/admin/users/')) return jsonResponse({ results: [] });
      if (url.endsWith('/v1/admin/attempts/att-reopen/integrity/')) {
        integrityCalls += 1;
        if (integrityCalls === 1) {
          return jsonResponse(buildIntegrityResponse('att-reopen'));
        }
        return jsonResponse(
          buildIntegrityResponse('att-reopen', {
            event_counts: {
              total: 2,
              by_category: { BROWSER: 2, CAMERA: 0 },
              by_type: { ...emptyByType(), TAB_HIDDEN: 1, TAB_VISIBLE: 1 },
            },
            events: [
              {
                id: 'ev-new-1',
                attempt_id: 'att-reopen',
                category: 'BROWSER',
                event_type: 'TAB_HIDDEN',
                recorded_at: '2026-12-08T10:02:00Z',
                metadata: {},
                trust_level: 'CLIENT_OBSERVATION',
              },
              {
                id: 'ev-new-2',
                attempt_id: 'att-reopen',
                category: 'BROWSER',
                event_type: 'TAB_VISIBLE',
                recorded_at: '2026-12-08T10:02:06Z',
                metadata: { duration_ms: 6000 },
                trust_level: 'CLIENT_OBSERVATION',
              },
            ],
          }),
        );
      }
      if (url.endsWith('/v1/admin/attempts/att-reopen/')) {
        detailCalls += 1;
        return jsonResponse({ ...unsubmittedAttemptDetail, id: 'att-reopen' });
      }
      if (url.includes('/v1/admin/attempts/')) {
        return jsonResponse({
          count: 1,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 1, in_progress: 1, submitted: 0, expired: 0 },
          results: [liveAttempt],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminAttempts();
    const table = await screen.findByRole('table');

    // First open: no observations yet
    await user.click(within(table).getByRole('button', { name: 'View Details' }));
    const firstDialog = await screen.findByRole('dialog');
    expect(
      await within(firstDialog).findByText(
        'No integrity observations were recorded for this attempt.',
      ),
    ).toBeInTheDocument();
    expect(detailCalls).toBe(1);
    expect(integrityCalls).toBe(1);

    // Close modal via Close button
    await user.click(within(firstDialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Reopen the SAME attempt: must fetch fresh detail & integrity data
    await user.click(within(table).getByRole('button', { name: 'View Details' }));
    const secondDialog = await screen.findByRole('dialog');
    const timeline = await within(secondDialog).findByLabelText('Integrity event timeline');
    expect(within(timeline).getAllByRole('listitem')).toHaveLength(2);
    expect(within(timeline).getByText('TAB_HIDDEN')).toBeInTheDocument();
    expect(within(timeline).getByText('6.0s')).toBeInTheDocument();
    expect(detailCalls).toBe(2);
    expect(integrityCalls).toBe(2);

    // Close via Escape and verify no stale cache remains on third open
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(within(table).getByRole('button', { name: 'View Details' }));
    await screen.findByRole('dialog');
    await waitFor(() => {
      expect(detailCalls).toBe(3);
      expect(integrityCalls).toBe(3);
    });
  });
});
