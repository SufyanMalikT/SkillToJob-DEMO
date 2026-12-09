import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
  AdminIntegrityAppealDetailResponse,
  AdminIntegrityAppealListResponse,
  AdminIntegrityAppealQueueItem,
  IntegrityAppealStatus,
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
    <div data-testid="integrity-appeals-location">
      {`${location.pathname}${location.search}`}
    </div>
  );
}

describe('Admin Integrity Appeals Queue & Detail (/admin/integrity-appeals)', () => {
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

  const submittedWarningAppeal: AdminIntegrityAppealQueueItem = {
    id: 'appeal-1',
    attempt_id: 'att-101',
    attempt_number: 1,
    review_id: 'rev-101',
    original_decision_status: 'WARNING_ISSUED',
    status: 'SUBMITTED',
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    final_decision_at: null,
    reviewer_id: null,
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    assessment: {
      id: 'assess-1',
      title: 'Systems Architecture Practicum',
      difficulty: 'ADVANCED',
    },
  };

  const overturnedViolationAppeal: AdminIntegrityAppealQueueItem = {
    id: 'appeal-2',
    attempt_id: 'att-202',
    attempt_number: 2,
    review_id: 'rev-202',
    original_decision_status: 'VIOLATION_CONFIRMED',
    status: 'OVERTURNED',
    created_at: '2026-12-07T09:00:00Z',
    updated_at: '2026-12-08T09:30:00Z',
    final_decision_at: '2026-12-08T09:30:00Z',
    reviewer_id: 'admin-1',
    candidate: {
      id: 'cand-2',
      first_name: 'Claude',
      last_name: 'Shannon',
      full_name: 'Claude Shannon',
      email: 'claude@skilltojob.dev',
    },
    assessment: {
      id: 'assess-2',
      title: 'SQL Performance Tuning',
      difficulty: 'INTERMEDIATE',
    },
  };

  function buildQueueResponse(
    results: AdminIntegrityAppealQueueItem[],
    overrides: Partial<AdminIntegrityAppealListResponse> = {},
  ): AdminIntegrityAppealListResponse {
    const byStatus: Record<IntegrityAppealStatus, number> = {
      SUBMITTED: results.filter((item) => item.status === 'SUBMITTED').length,
      UNDER_REVIEW: results.filter((item) => item.status === 'UNDER_REVIEW').length,
      UPHELD: results.filter((item) => item.status === 'UPHELD').length,
      OVERTURNED: results.filter((item) => item.status === 'OVERTURNED').length,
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
        submitted: byStatus.SUBMITTED,
        under_review: byStatus.UNDER_REVIEW,
        upheld: byStatus.UPHELD,
        overturned: byStatus.OVERTURNED,
        by_status: byStatus,
      },
      results,
      ...overrides,
    };
  }

  function makeAppealDetail(
    status: IntegrityAppealStatus = 'SUBMITTED',
    rationale: string | null = null,
  ): AdminIntegrityAppealDetailResponse {
    return {
      appeal: {
        id: 'appeal-1',
        attempt_id: 'att-101',
        review_id: 'rev-101',
        assessment_id: 'assess-1',
        candidate_id: 'cand-1',
        original_decision_status: 'VIOLATION_CONFIRMED',
        explanation:
          'External USB webcam hub lost power briefly before automatically reconnecting during task 2.',
        status,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T11:00:00Z',
        final_decision_at:
          status === 'UPHELD' || status === 'OVERTURNED' ? '2026-12-08T11:00:00Z' : null,
        reviewer_id: status === 'SUBMITTED' ? null : 'admin-1',
        admin_rationale: rationale,
      },
      candidate: {
        id: 'cand-1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        full_name: 'Ada Lovelace',
        email: 'ada@skilltojob.dev',
      },
      assessment: {
        id: 'assess-1',
        title: 'Systems Architecture Practicum',
        difficulty: 'ADVANCED',
        camera_policy: 'REQUIRED',
      },
      attempt: {
        id: 'att-101',
        attempt_number: 1,
        status: 'SUBMITTED',
        started_at: '2026-12-08T08:00:00Z',
        expires_at: '2026-12-08T08:45:00Z',
      },
      original_review: {
        id: 'rev-101',
        status: 'VIOLATION_CONFIRMED',
        created_at: '2026-12-08T08:50:00Z',
        updated_at: '2026-12-08T09:15:00Z',
        latest_decision_at: '2026-12-08T09:15:00Z',
        reviewer_id: 'admin-1',
      },
      audit_history: [
        {
          id: 'aud-1',
          appeal_id: 'appeal-1',
          attempt_id: 'att-101',
          review_id: 'rev-101',
          actor_id: 'cand-1',
          actor_role: 'CANDIDATE',
          action: 'APPEAL_SUBMITTED',
          previous_status: null,
          new_status: 'SUBMITTED',
          explanation: 'Candidate submitted an integrity review appeal.',
          created_at: '2026-12-08T10:00:00Z',
        },
      ],
    };
  }

  function renderAppealsRoute(initialEntries: string[] = ['/admin/integrity-appeals']) {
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

  it('restricts /admin/integrity-appeals and /admin/integrity-appeals/:id to ADMIN and exposes nav link only to ADMIN', async () => {
    // CANDIDATE denied
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });
    const candView = renderAppealsRoute(['/admin/integrity-appeals']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    const candNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(candNav).queryByRole('link', { name: 'Integrity Appeals' })).not.toBeInTheDocument();
    candView.unmount();

    // EMPLOYER denied detail route too
    fetchMock.mockReset();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });
    const empView = renderAppealsRoute(['/admin/integrity-appeals/appeal-1']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    const empNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(empNav).queryByRole('link', { name: 'Integrity Appeals' })).not.toBeInTheDocument();
    empView.unmount();

    // ADMIN allowed + nav link visible & active
    fetchMock.mockReset();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-appeals/')) {
        return jsonResponse(buildQueueResponse([]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAppealsRoute(['/admin/integrity-appeals']);
    expect(
      await screen.findByRole('heading', { name: 'Integrity Appeals Queue' }),
    ).toBeInTheDocument();
    const adminNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    const navLink = within(adminNav).getByRole('link', { name: 'Integrity Appeals' });
    expect(navLink).toHaveAttribute('href', '/admin/integrity-appeals');
    expect(navLink).toHaveAttribute('aria-current', 'page');
  });

  it('supports queue rendering, loading, error + retry, filtering, search, pagination, and clearing filters', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    const deferred = deferredResponse();
    let initialLoad = true;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/integrity-appeals/')) {
        if (initialLoad) {
          initialLoad = false;
          return deferred.promise;
        }
        requestedUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const status = parsed.searchParams.get('status') ?? '';
        const orig = parsed.searchParams.get('original_decision_status') ?? '';
        const search = (parsed.searchParams.get('search') ?? '').toLowerCase();
        const page = Number(parsed.searchParams.get('page') ?? '1');

        const all = [submittedWarningAppeal, overturnedViolationAppeal];
        const filtered = all.filter((item) => {
          if (status && item.status !== status) return false;
          if (orig && item.original_decision_status !== orig) return false;
          if (
            search &&
            !item.candidate.full_name.toLowerCase().includes(search) &&
            !item.attempt_id.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        });

        if (!status && !orig && !search && page === 2) {
          return jsonResponse(
            buildQueueResponse([overturnedViolationAppeal], {
              count: 22,
              current_page_count: 1,
              page: 2,
              total_pages: 2,
            }),
          );
        }

        return jsonResponse(
          buildQueueResponse(filtered, {
            count: filtered.length === 2 ? 22 : filtered.length,
            total_pages: filtered.length === 2 ? 2 : 1,
          }),
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAppealsRoute();

    expect(await screen.findByRole('status', { name: 'Loading integrity appeals' })).toBeInTheDocument();

    await act(async () => {
      deferred.resolve(jsonResponse({ detail: 'Appeals queue temporarily unavailable.' }, 503));
    });

    expect(await screen.findByText('Appeals queue temporarily unavailable.')).toBeInTheDocument();
    expect(screen.queryByText('No integrity appeals in queue.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(table).getByText('Claude Shannon')).toBeInTheDocument();

    // Pagination Next -> page=2
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('integrity-appeals-location')).toHaveTextContent(
      '/admin/integrity-appeals?page=2',
    );

    // Search submits on button click and resets page to 1
    await user.type(screen.getByLabelText('Search Appeals'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(screen.getByTestId('integrity-appeals-location')).toHaveTextContent(
        '/admin/integrity-appeals?search=Ada',
      ),
    );

    // Filter by original decision causing empty match
    await user.selectOptions(screen.getByLabelText('Original Decision'), 'VIOLATION_CONFIRMED');
    expect(
      await screen.findByText('No integrity appeals match your active filters.'),
    ).toBeInTheDocument();

    // Clear filters restores full list
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    await waitFor(() =>
      expect(screen.getByTestId('integrity-appeals-location')).toHaveTextContent(
        '/admin/integrity-appeals',
      ),
    );
    expect(await screen.findByRole('table')).toHaveTextContent('Ada Lovelace');
  });

  it('displays appeal detail, policy separation notice, audit history, validates rationale, records Under Review -> Overturned decision, and removes action buttons once finalized', async () => {
    const user = userEvent.setup();
    let detailState = makeAppealDetail('SUBMITTED', null);
    const postedDecisions: Array<{ status: string; rationale: string }> = [];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/integrity-appeals/appeal-1/')) {
        return jsonResponse(detailState);
      }
      if (
        url.endsWith('/v1/admin/integrity-appeals/appeal-1/decision/') &&
        init?.method === 'POST'
      ) {
        const body = JSON.parse(String(init.body)) as {
          status: 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';
          rationale: string;
        };
        postedDecisions.push(body);
        const previousStatus = detailState.appeal.status;
        detailState = {
          ...detailState,
          appeal: {
            ...detailState.appeal,
            status: body.status,
            reviewer_id: 'admin-1',
            admin_rationale: body.rationale,
            final_decision_at:
              body.status === 'UPHELD' || body.status === 'OVERTURNED'
                ? '2026-12-08T12:00:00Z'
                : null,
          },
          audit_history: [
            ...detailState.audit_history,
            {
              id: `aud-${detailState.audit_history.length + 1}`,
              appeal_id: 'appeal-1',
              attempt_id: 'att-101',
              review_id: 'rev-101',
              actor_id: 'admin-1',
              actor_role: 'ADMIN',
              action: body.status === 'UNDER_REVIEW' ? 'STATUS_CHANGED' : 'DECISION_RECORDED',
              previous_status: previousStatus,
              new_status: body.status,
              explanation: body.rationale,
              created_at: '2026-12-08T12:00:00Z',
            },
          ],
        };
        return jsonResponse({ ...detailState.appeal, appeal: detailState.appeal });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAppealsRoute(['/admin/integrity-appeals/appeal-1']);

    // Candidate appeal explanation & policy separation notice rendered
    const explanationBox = await screen.findByTestId('admin-appeal-candidate-explanation');
    expect(explanationBox).toHaveTextContent(
      'External USB webcam hub lost power briefly before automatically reconnecting during task 2.',
    );
    expect(screen.getByRole('note')).toHaveTextContent(
      'Overturning an integrity finding does not automatically change assessment scores, pass/fail status, or Skill Passport evidence',
    );
    expect(screen.getByRole('link', { name: 'View Original Review' })).toHaveAttribute(
      'href',
      '/admin/integrity-reviews/att-101',
    );

    // Step 1: Start Review (SUBMITTED -> UNDER_REVIEW)
    await user.click(screen.getByRole('button', { name: 'Start Review' }));
    const dialog1 = await screen.findByRole('dialog');
    const confirm1 = within(dialog1).getByRole('button', { name: 'Confirm Start Review' });
    expect(confirm1).toBeDisabled();

    await user.type(within(dialog1).getByLabelText(/Administrative Rationale/i), 'abc');
    expect(within(dialog1).getByText('2 more characters needed.')).toBeInTheDocument();
    expect(confirm1).toBeDisabled();

    await user.clear(within(dialog1).getByLabelText(/Administrative Rationale/i));
    await user.type(
      within(dialog1).getByLabelText(/Administrative Rationale/i),
      'Checking hardware reconnection interval logs.',
    );
    expect(confirm1).toBeEnabled();
    await user.click(confirm1);

    await waitFor(() =>
      expect(postedDecisions).toEqual([
        { status: 'UNDER_REVIEW', rationale: 'Checking hardware reconnection interval logs.' },
      ]),
    );

    // Controls now show Uphold Decision and Overturn Decision (Start Review gone)
    const controls = screen.getByTestId('admin-appeal-decision-controls');
    expect(within(controls).queryByRole('button', { name: 'Start Review' })).not.toBeInTheDocument();
    expect(within(controls).getByRole('button', { name: 'Uphold Decision' })).toBeInTheDocument();
    expect(within(controls).getByRole('button', { name: 'Overturn Decision' })).toBeInTheDocument();

    // Step 2: Overturn Decision (UNDER_REVIEW -> OVERTURNED)
    await user.click(within(controls).getByRole('button', { name: 'Overturn Decision' }));
    const dialog2 = await screen.findByRole('dialog');
    expect(within(dialog2).getByRole('note')).toHaveTextContent(
      'Overturning this appeal reverses the administrative integrity finding only. It does not automatically change assessment scores, pass/fail outcomes, grading, or Skill Passport evidence.',
    );
    await user.type(
      within(dialog2).getByLabelText(/Administrative Rationale/i),
      'Verified rapid USB reconnection with zero evidence of external assistance.',
    );
    await user.click(within(dialog2).getByRole('button', { name: 'Confirm Overturn Finding' }));

    await waitFor(() => expect(postedDecisions).toHaveLength(2));
    expect(postedDecisions[1]).toEqual({
      status: 'OVERTURNED',
      rationale: 'Verified rapid USB reconnection with zero evidence of external assistance.',
    });

    // Finalized state locks out decision controls & updates audit trail
    expect(
      await screen.findByText(/Appeal outcome finalized: Overturned/i),
    ).toBeInTheDocument();
    expect(within(controls).queryByRole('button')).not.toBeInTheDocument();

    const auditList = screen.getByRole('list', { name: 'Appeal audit history' });
    expect(auditList).toHaveTextContent('Appeal Submitted');
    expect(auditList).toHaveTextContent('Status Updated');
    expect(auditList).toHaveTextContent('Appeal Decision Recorded');
    expect(auditList).toHaveTextContent(
      'Verified rapid USB reconnection with zero evidence of external assistance.',
    );
  });
});
