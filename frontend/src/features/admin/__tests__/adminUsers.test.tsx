import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { AdminUserDetail, AdminUserListResponse, AdminUserSummary } from '../types';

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
    <div data-testid="admin-users-location-harness">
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

describe('Admin User Management Page (/admin/users)', () => {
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
    date_joined: '2026-12-03T00:00:00Z',
  };

  const summaryAdminSelf: AdminUserSummary = {
    id: 'admin-self',
    email: 'alan@skilltojob.dev',
    first_name: 'Alan',
    last_name: 'Turing',
    full_name: 'Alan Turing',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  const summaryAda: AdminUserSummary = {
    id: 'cand-1',
    email: 'ada@skilltojob.dev',
    first_name: 'Ada',
    last_name: 'Lovelace',
    full_name: 'Ada Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
  };

  const summaryGrace: AdminUserSummary = {
    id: 'emp-1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    full_name: 'Grace Hopper',
    role: 'EMPLOYER',
    is_active: false,
    date_joined: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-05T00:00:00Z',
  };

  const summaryOtherAdmin: AdminUserSummary = {
    id: 'admin-2',
    email: 'margaret@skilltojob.dev',
    first_name: 'Margaret',
    last_name: 'Hamilton',
    full_name: 'Margaret Hamilton',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-04T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
  };

  function makeDetail(
    base: AdminUserSummary,
    activitySummary: AdminUserDetail['activity_summary'],
  ): AdminUserDetail {
    return {
      ...base,
      activity_summary: activitySummary,
    };
  }

  function renderAdminUsers(initialEntries: string[] = ['/admin/users']) {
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

  it('1. restricts /admin/users from CANDIDATE and EMPLOYER users', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const candView = renderAdminUsers();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    candView.unmount();

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    renderAdminUsers();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('2. renders paginated user table and overall summary counts while never exposing passwordHash or token_version', async () => {
    const listResponse: AdminUserListResponse = {
      count: 3,
      page: 1,
      page_size: 20,
      total_pages: 1,
      next: null,
      previous: null,
      summary: {
        total: 12,
        active: 9,
        inactive: 3,
      },
      results: [summaryAdminSelf, summaryAda, summaryGrace],
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/')) return jsonResponse(listResponse);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminUsers();

    expect(await screen.findByRole('heading', { name: 'User Management' })).toBeInTheDocument();
    const totals = await screen.findByLabelText('Platform account totals');
    expect(within(totals).getByText('12')).toBeInTheDocument();
    expect(within(totals).getByText('9')).toBeInTheDocument();
    expect(within(totals).getByText('3')).toBeInTheDocument();

    const table = screen.getByRole('table');
    expect(within(table).getByText('Alan Turing')).toBeInTheDocument();
    expect(within(table).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(table).getByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1 (3 matching users)')).toBeInTheDocument();

    expect(document.body.textContent).not.toContain('passwordHash');
    expect(document.body.textContent).not.toContain('token_version');
  });

  it('3. shows loading skeleton while fetching and error alert with working Retry button', async () => {
    const user = userEvent.setup();
    const deferred = deferredResponse();
    let userCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/')) {
        userCalls += 1;
        if (userCalls === 1) return deferred.promise;
        return jsonResponse({
          count: 1,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 1, active: 1, inactive: 0 },
          results: [summaryAda],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminUsers();

    expect(await screen.findByRole('status', { name: 'Loading users' })).toBeInTheDocument();

    await act(async () => {
      deferred.resolve(jsonResponse({ detail: 'Directory lookup failed.' }, 500));
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Directory lookup failed.');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('4. submits search explicitly without firing on every keystroke and syncs role/status filters with URL', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/')) {
        requestedUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const search = parsed.searchParams.get('search') ?? '';
        const role = parsed.searchParams.get('role') ?? '';
        const isActive = parsed.searchParams.get('is_active') ?? '';

        const all = [summaryAdminSelf, summaryAda, summaryGrace];
        const filtered = all.filter((u) => {
          if (role && u.role !== role) return false;
          if (isActive === 'true' && !u.is_active) return false;
          if (isActive === 'false' && u.is_active) return false;
          if (
            search &&
            !u.full_name.toLowerCase().includes(search.toLowerCase()) &&
            !u.email.toLowerCase().includes(search.toLowerCase())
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
          summary: { total: 3, active: 2, inactive: 1 },
          results: filtered,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminUsers();
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(requestedUrls).toHaveLength(1);

    // Typing does NOT trigger additional requests
    const searchInput = screen.getByLabelText('Search Users');
    await user.type(searchInput, 'Ada');
    expect(requestedUrls).toHaveLength(1);

    // Submitting search triggers filtered request & updates URL
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(requestedUrls).toHaveLength(2));
    expect(requestedUrls[1]).toContain('search=Ada');
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/users?search=Ada');
    expect(screen.queryByText('Grace Hopper')).not.toBeInTheDocument();

    // Role filter
    await user.selectOptions(screen.getByLabelText('Role'), 'EMPLOYER');
    await waitFor(() => expect(requestedUrls).toHaveLength(3));
    expect(requestedUrls[2]).toContain('role=EMPLOYER');

    // Clear resets all filters
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(requestedUrls).toHaveLength(4));
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/users');
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
  });

  it('5. supports pagination, out-of-range page normalization, and browser back/forward navigation', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/')) {
        requestedUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const page = Number(parsed.searchParams.get('page') ?? '1');
        if (page > 2) {
          return jsonResponse({
            count: 25,
            page,
            page_size: 20,
            total_pages: 2,
            next: null,
            previous: '/api/v1/admin/users/?page=2',
            summary: { total: 25, active: 20, inactive: 5 },
            results: [],
          });
        }
        return jsonResponse({
          count: 25,
          page,
          page_size: 20,
          total_pages: 2,
          next: page < 2 ? '/api/v1/admin/users/?page=2' : null,
          previous: page > 1 ? '/api/v1/admin/users/?page=1' : null,
          summary: { total: 25, active: 20, inactive: 5 },
          results: [page === 1 ? summaryAda : summaryGrace],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    // Out-of-range normalization on initial visit
    renderAdminUsers(['/admin/users?role=CANDIDATE&page=99']);
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/admin/users?role=CANDIDATE&page=2',
    );

    // Navigate to Previous (page 1) and then Browser Back -> returns to page 2
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/users?role=CANDIDATE');

    await user.click(screen.getByRole('button', { name: 'Browser Back' }));
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/admin/users?role=CANDIDATE&page=2',
    );
  });

  it('6. opens user detail inspection for candidate, employer, and admin without resetting active filters', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/cand-1/')) {
        return jsonResponse(
          makeDetail(summaryAda, {
            candidate_summary: {
              profile_id: null,
              headline: '',
              visibility: null,
              availability_status: null,
              verified_skills_count: 2,
              self_reported_skills_count: 1,
              attempts_count: 3,
              submissions_count: 2,
            },
            employer_summary: null,
            admin_summary: null,
          }),
        );
      }
      if (url.includes('/v1/admin/users/emp-1/')) {
        return jsonResponse(
          makeDetail(summaryGrace, {
            candidate_summary: null,
            employer_summary: { shortlist_count: 5 },
            admin_summary: null,
          }),
        );
      }
      if (url.includes('/v1/admin/users/admin-self/')) {
        return jsonResponse(
          makeDetail(summaryAdminSelf, {
            candidate_summary: null,
            employer_summary: null,
            admin_summary: {
              assessments_created_count: 4,
              evaluations_completed_count: 11,
            },
          }),
        );
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 3,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 3, active: 2, inactive: 1 },
          results: [summaryAdminSelf, summaryAda, summaryGrace],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminUsers(['/admin/users?search=dev']);
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    // Inspect Ada (candidate with missing optional values)
    await user.click(within(rows[2]).getByRole('button', { name: 'View details' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ada Lovelace' });
    expect(within(dialog).getByText('Candidate Operational Summary')).toBeInTheDocument();
    expect(within(dialog).getByText('No headline set')).toBeInTheDocument();
    expect(within(dialog).getByText('No profile created')).toBeInTheDocument();
    expect(within(dialog).getByText('Verified Skills')).toBeInTheDocument();
    expect(within(dialog).queryByText('token_version')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Filter URL remains untouched
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/users?search=dev');

    // Inspect Grace (employer)
    await user.click(within(rows[3]).getByRole('button', { name: 'View details' }));
    const empDialog = await screen.findByRole('dialog', { name: 'Grace Hopper' });
    expect(within(empDialog).getByText('Employer Operational Summary')).toBeInTheDocument();
    expect(within(empDialog).getByText('5')).toBeInTheDocument();
    await user.click(within(empDialog).getByRole('button', { name: 'Close' }));

    // Inspect Alan (admin)
    await user.click(within(rows[1]).getByRole('button', { name: 'View details' }));
    const adminDialog = await screen.findByRole('dialog', { name: 'Alan Turing' });
    expect(within(adminDialog).getByText('Admin Operational Summary')).toBeInTheDocument();
    expect(within(adminDialog).getByText('4')).toBeInTheDocument();
    expect(within(adminDialog).getByText('11')).toBeInTheDocument();
  });

  it('7. requires confirmation before deactivation, shows session invalidation notice, and updates row + summary only after API confirmation', async () => {
    const user = userEvent.setup();
    let patchCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/cand-1/') && method === 'PATCH') {
        patchCalls += 1;
        const body = JSON.parse(String(init?.body)) as { is_active: boolean };
        return jsonResponse(
          makeDetail(
            { ...summaryAda, is_active: body.is_active },
            {
              candidate_summary: {
                profile_id: 'prof-1',
                headline: 'Engineer',
                visibility: 'PUBLIC',
                availability_status: 'OPEN_TO_OPPORTUNITIES',
                verified_skills_count: 1,
                self_reported_skills_count: 0,
                attempts_count: 1,
                submissions_count: 1,
              },
              employer_summary: null,
              admin_summary: null,
            },
          ),
        );
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 5, active: 4, inactive: 1 },
          results: [summaryAdminSelf, summaryAda],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminUsers();
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    // Self-deactivation for Alan Turing is disabled
    expect(within(rows[1]).getByRole('button', { name: 'Deactivate' })).toBeDisabled();

    // Open confirm dialog for Ada
    await user.click(within(rows[2]).getByRole('button', { name: 'Deactivate' }));
    expect(screen.getByText('Deactivate user account?')).toBeInTheDocument();
    expect(
      screen.getByText(/immediately invalidates all of their existing sessions/i),
    ).toBeInTheDocument();

    // Cancel does not send PATCH
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(patchCalls).toBe(0);

    // Re-open and confirm deactivation
    await user.click(within(rows[2]).getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate Account' }));

    await waitFor(() => expect(patchCalls).toBe(1));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Deactivated account for Ada Lovelace (ada@skilltojob.dev). Existing sessions have been invalidated.',
    );

    const totals = screen.getByLabelText('Platform account totals');
    expect(within(totals).getByText('5')).toBeInTheDocument();
    expect(within(totals).getByText('3')).toBeInTheDocument();
    expect(within(totals).getByText('2')).toBeInTheDocument();

    // Row now offers Activate
    const activateButton = within(screen.getAllByRole('row')[2]).getByRole('button', {
      name: 'Activate',
    });
    await user.click(activateButton);

    await waitFor(() => expect(patchCalls).toBe(2));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Activated account for Ada Lovelace (ada@skilltojob.dev).',
    );
    expect(within(totals).getByText('4')).toBeInTheDocument();
    expect(within(totals).getByText('1')).toBeInTheDocument();
  });

  it('8. disables controls while mutation is pending and surfaces last-active-admin safeguard errors cleanly', async () => {
    const user = userEvent.setup();
    const patchDeferred = deferredResponse();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.includes('/v1/admin/users/admin-2/') && method === 'PATCH') {
        return patchDeferred.promise;
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 1,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 1, active: 1, inactive: 0 },
          results: [summaryOtherAdmin],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminUsers();
    expect(await screen.findByText('Margaret Hamilton')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate Account' }));

    // Pending state disables confirmation actions
    expect(screen.getByRole('button', { name: 'Deactivating...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    await act(async () => {
      patchDeferred.resolve(
        jsonResponse({ detail: 'Cannot deactivate the last active administrator.' }, 400),
      );
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Cannot deactivate the last active administrator.');

    // Row remains Active
    const row = screen.getAllByRole('row')[1];
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Deactivate' })).toBeEnabled();
  });
});
