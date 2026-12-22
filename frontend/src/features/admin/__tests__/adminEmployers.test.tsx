import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { EmployerCandidatePassport } from '../../employers/types';
import type {
  AdminEmployerShortlistResponse,
  AdminOverviewResponse,
  AdminUserDetail,
  AdminUserSummary,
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
  const navigate = useNavigate();

  return (
    <div data-testid="admin-employers-location-harness">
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

describe('Admin Employer Oversight (/admin/employers)', () => {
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

  const employerAuthUser: AuthUser = {
    id: 'emp-1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-02T00:00:00Z',
  };

  const empGrace: AdminUserSummary = {
    id: 'emp-1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    full_name: 'Grace Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
  };

  const empBarbara: AdminUserSummary = {
    id: 'emp-2',
    email: 'barbara@skilltojob.dev',
    first_name: 'Barbara',
    last_name: 'Liskov',
    full_name: 'Barbara Liskov',
    role: 'EMPLOYER',
    is_active: false,
    date_joined: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
  };

  function makeOverview(employerCounts = { total: 5, active: 3, inactive: 2 }): AdminOverviewResponse {
    return {
      generated_at: '2026-12-08T12:00:00Z',
      users: {
        total: 40,
        active: 35,
        inactive: 5,
        by_role: {
          CANDIDATE: { total: 32, active: 29, inactive: 3 },
          EMPLOYER: employerCounts,
          ADMIN: { total: 3, active: 3, inactive: 0 },
        },
        candidates_with_verified_skills: 12,
        profile_visibility: { PUBLIC: 20, EMPLOYERS_ONLY: 8, PRIVATE: 4 },
      },
      assessments: {
        total: 6,
        by_status: { DRAFT: 1, PUBLISHED: 5, ARCHIVED: 0 },
        by_difficulty: { BEGINNER: 1, INTERMEDIATE: 3, ADVANCED: 2, EXPERT: 0 },
        canonical_skills_count: 10,
        total_tasks_count: 24,
        total_attempts: 18,
        attempts_by_status: { IN_PROGRESS: 3, SUBMITTED: 13, EXPIRED: 2 },
      },
      submissions: {
        total: 13,
        pending_evaluation: 2,
        pending_manual_tasks: 4,
        auto_graded: 4,
        evaluated: 7,
        finalized_passed: 9,
        finalized_failed: 2,
        pass_rate_percentage: 81.8,
        verified_evidence_count: 14,
      },
      recent_activity: [],
    };
  }

  function makeEmployerDetail(base: AdminUserSummary, shortlistCount = 1): AdminUserDetail {
    return {
      ...base,
      activity_summary: {
        candidate_summary: null,
        employer_summary: { shortlist_count: shortlistCount },
        admin_summary: null,
      },
    };
  }

  const graceShortlistPage1: AdminEmployerShortlistResponse = {
    count: 2,
    page: 1,
    page_size: 10,
    total_pages: 1,
    next: null,
    previous: null,
    employer: {
      id: empGrace.id,
      full_name: empGrace.full_name,
      email: empGrace.email,
      is_active: empGrace.is_active,
      date_joined: empGrace.date_joined,
    },
    results: [
      {
        candidate_id: 'cand-10',
        profile_id: 'prof-10',
        first_name: 'Katherine',
        last_name: 'Johnson',
        full_name: 'Katherine Johnson',
        headline: 'Orbital Mechanics & TypeScript Architect',
        location: 'Hampton, VA',
        availability_status: 'OPEN_TO_OPPORTUNITIES',
        years_of_experience: 9,
        verified_skills_count: 1,
        verified_skills: [
          {
            id: 'skill-ts',
            name: 'TypeScript',
            category: 'Programming Languages',
            evidence_count: 2,
            best_percentage: 96,
            latest_verified_at: '2026-12-06T12:00:00Z',
          },
        ],
        github_url: 'https://github.com/kjohnson',
        linkedin_url: '',
        portfolio_url: '',
        shortlisted_at: '2026-12-07T09:00:00Z',
      },
    ],
  };

  const katherinePassport: EmployerCandidatePassport = {
    profile: {
      id: 'prof-10',
      candidate_id: 'cand-10',
      first_name: 'Katherine',
      last_name: 'Johnson',
      headline: 'Orbital Mechanics & TypeScript Architect',
      bio: 'Verified systems engineer.',
      location: 'Hampton, VA',
      visibility: 'PUBLIC',
      availability_status: 'OPEN_TO_OPPORTUNITIES',
      years_of_experience: 9,
      github_url: 'https://github.com/kjohnson',
      linkedin_url: '',
      portfolio_url: '',
    },
    summary: {
      total_skills: 1,
      verified_skills_count: 1,
      self_reported_only_count: 0,
      total_evidence_count: 2,
      passed_assessments_count: 2,
    },
    verified_skills: [],
    self_reported_skills: [],
    educations: [],
    experiences: [],
    certifications: [],
  };

  function renderAdminEmployers(initialEntries: string[] = ['/admin/employers']) {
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

  it('1. restricts /admin/employers from CANDIDATE and EMPLOYER users', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const candView = renderAdminEmployers();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    candView.unmount();

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerAuthUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    renderAdminEmployers();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('2. renders employer directory with employer-specific KPI counts and prefetched shortlist counts', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/overview/')) {
        return jsonResponse(makeOverview({ total: 5, active: 3, inactive: 2 }));
      }
      if (url.includes('/v1/admin/employers/emp-1/shortlist/')) {
        return jsonResponse(graceShortlistPage1);
      }
      if (url.includes('/v1/admin/employers/emp-2/shortlist/')) {
        return jsonResponse({
          count: 0,
          page: 1,
          page_size: 1,
          total_pages: 1,
          next: null,
          previous: null,
          employer: {
            id: empBarbara.id,
            full_name: empBarbara.full_name,
            email: empBarbara.email,
            is_active: empBarbara.is_active,
            date_joined: empBarbara.date_joined,
          },
          results: [],
        });
      }
      if (url.includes('/v1/admin/users/')) {
        // Notice /v1/admin/users summary contains ALL platform users (40),
        // while the Employer Oversight page must display EMPLOYER totals (5, 3, 2).
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 40, active: 35, inactive: 5 },
          results: [empGrace, empBarbara],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminEmployers();

    expect(await screen.findByRole('heading', { name: 'Employer Oversight' })).toBeInTheDocument();

    const totals = await screen.findByLabelText('Employer account totals');
    expect(await within(totals).findByText('5')).toBeInTheDocument();
    expect(within(totals).getByText('3')).toBeInTheDocument();
    expect(within(totals).getByText('2')).toBeInTheDocument();
    expect(within(totals).queryByText('40')).not.toBeInTheDocument();

    const table = screen.getByRole('table');
    expect(within(table).getByText('Grace Hopper')).toBeInTheDocument();
    expect(within(table).getByText('grace@skilltojob.dev')).toBeInTheDocument();
    expect(within(table).getByText('Barbara Liskov')).toBeInTheDocument();
    expect(await within(table).findByText('2 candidates')).toBeInTheDocument();
    expect(await within(table).findByText('0 candidates')).toBeInTheDocument();
  });

  it('3. submits search explicitly without firing on keystrokes, supports status filter & clear, and syncs URL', async () => {
    const user = userEvent.setup();
    const listUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(makeOverview());
      if (url.includes('/shortlist/')) {
        return jsonResponse({
          count: 0,
          page: 1,
          page_size: 1,
          total_pages: 1,
          next: null,
          previous: null,
          employer: {
            id: empGrace.id,
            full_name: empGrace.full_name,
            email: empGrace.email,
            is_active: true,
            date_joined: empGrace.date_joined,
          },
          results: [],
        });
      }
      if (url.includes('/v1/admin/users/')) {
        listUrls.push(url);
        const parsed = new URL(url, 'https://example.test');
        const search = parsed.searchParams.get('search') ?? '';
        const isActive = parsed.searchParams.get('is_active') ?? '';

        const all = [empGrace, empBarbara];
        const filtered = all.filter((u) => {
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
          summary: { total: 40, active: 35, inactive: 5 },
          results: filtered,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminEmployers();
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(listUrls).toHaveLength(1);
    expect(listUrls[0]).toContain('role=EMPLOYER');

    const searchInput = screen.getByLabelText('Search Employers');
    await user.type(searchInput, 'Barbara');
    expect(listUrls).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(listUrls).toHaveLength(2));
    expect(listUrls[1]).toContain('search=Barbara');
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/admin/employers?search=Barbara',
    );
    expect(screen.queryByText('Grace Hopper')).not.toBeInTheDocument();
    expect(screen.getByText('Barbara Liskov')).toBeInTheDocument();

    // Status filter
    await user.selectOptions(screen.getByLabelText('Account Status'), 'true');
    await waitFor(() => expect(listUrls).toHaveLength(3));
    expect(listUrls[2]).toContain('is_active=true');
    expect(
      await screen.findByText('No employers found matching your criteria.'),
    ).toBeInTheDocument();

    // Clear resets filters
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    await waitFor(() => expect(listUrls).toHaveLength(4));
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/employers');
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
  });

  it('4. supports pagination, out-of-range page normalization, loading skeletons, and error retry', async () => {
    const user = userEvent.setup();
    const deferred = deferredResponse();
    let listCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(makeOverview());
      if (url.includes('/shortlist/')) {
        return jsonResponse({
          count: 0,
          page: 1,
          page_size: 1,
          total_pages: 1,
          next: null,
          previous: null,
          employer: {
            id: empGrace.id,
            full_name: empGrace.full_name,
            email: empGrace.email,
            is_active: true,
            date_joined: empGrace.date_joined,
          },
          results: [],
        });
      }
      if (url.includes('/v1/admin/users/')) {
        listCalls += 1;
        if (listCalls === 1) return deferred.promise;
        if (listCalls === 2) {
          return jsonResponse({
            count: 25,
            page: 99,
            page_size: 20,
            total_pages: 2,
            next: null,
            previous: null,
            summary: { total: 40, active: 35, inactive: 5 },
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
          next: page < 2 ? '/api/v1/admin/users/?page=2' : null,
          previous: page > 1 ? '/api/v1/admin/users/?page=1' : null,
          summary: { total: 40, active: 35, inactive: 5 },
          results: [page === 1 ? empGrace : empBarbara],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminEmployers(['/admin/employers?page=99']);

    expect(
      await screen.findByRole('status', { name: 'Loading employer accounts' }),
    ).toBeInTheDocument();

    await act(async () => {
      deferred.resolve(jsonResponse({ detail: 'Employer directory unavailable.' }, 503));
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Employer directory unavailable.');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Barbara Liskov')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/employers?page=2');

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/employers');
  });

  it('5. inspects employer shortlist, supports pagination & empty/error states, hides candidate emails, and links to candidate passport with back navigation', async () => {
    const user = userEvent.setup();
    let shortlistModalCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(makeOverview());
      if (url.includes('/v1/employer/candidates/cand-10/passport/')) {
        return jsonResponse(katherinePassport);
      }
      if (url.includes('/v1/admin/employers/emp-1/shortlist/')) {
        if (url.includes('page_size=1&') || url.endsWith('page_size=1')) {
          return jsonResponse({ ...graceShortlistPage1, results: [] });
        }
        shortlistModalCalls += 1;
        if (shortlistModalCalls === 1) {
          return jsonResponse({ detail: 'Shortlist lookup timed out.' }, 504);
        }
        const parsed = new URL(url, 'https://example.test');
        const p = Number(parsed.searchParams.get('page') ?? '1');
        return jsonResponse({
          ...graceShortlistPage1,
          count: 11,
          page: p,
          page_size: 10,
          total_pages: 2,
          next: p === 1 ? '/api/v1/admin/employers/emp-1/shortlist/?page=2' : null,
          previous: p === 2 ? '/api/v1/admin/employers/emp-1/shortlist/?page=1' : null,
        });
      }
      if (url.includes('/v1/admin/employers/emp-2/shortlist/')) {
        return jsonResponse({
          count: 0,
          page: 1,
          page_size: 10,
          total_pages: 1,
          next: null,
          previous: null,
          employer: {
            id: empBarbara.id,
            full_name: empBarbara.full_name,
            email: empBarbara.email,
            is_active: empBarbara.is_active,
            date_joined: empBarbara.date_joined,
          },
          results: [],
        });
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 40, active: 35, inactive: 5 },
          results: [empGrace, empBarbara],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminEmployers();
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    // Inspect Barbara (empty shortlist)
    await user.click(within(rows[2]).getByRole('button', { name: 'Inspect Shortlist' }));
    const emptyDialog = await screen.findByRole('dialog');
    expect(
      await within(emptyDialog).findByText('No candidates currently shortlisted by this employer.'),
    ).toBeInTheDocument();
    await user.click(within(emptyDialog).getByRole('button', { name: 'Close' }));

    // Inspect Grace (error then retry -> shortlist rendered with pagination & passport link)
    await user.click(within(rows[1]).getByRole('button', { name: 'Inspect Shortlist' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Shortlist lookup timed out.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(dialog).findByText('Katherine Johnson')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Orbital Mechanics & TypeScript Architect'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Hampton, VA/)).toBeInTheDocument();
    expect(within(dialog).getByText('Open To Opportunities')).toBeInTheDocument();
    expect(within(dialog).getByText('9 yrs exp')).toBeInTheDocument();
    expect(within(dialog).getByText('TypeScript (96% · 2 evidence)')).toBeInTheDocument();
    expect(within(dialog).getByText('Page 1 of 2')).toBeInTheDocument();

    // Candidate email is never exposed
    expect(dialog.textContent).not.toContain('visible1@example.com');
    expect(dialog.textContent).not.toContain('@example.com');

    // Navigate to Candidate Skill Passport and verify back link returns to /admin/employers
    const passportLink = within(dialog).getByRole('link', {
      name: /View Candidate Skill Passport/i,
    });
    expect(passportLink).toHaveAttribute('href', '/employer/candidates/cand-10/passport');
    await user.click(passportLink);

    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    const backLink = await screen.findByRole('link', { name: /Back to Employer Oversight/i });
    expect(backLink).toHaveAttribute('href', '/admin/employers');
  });

  it('6. enforces confirmation dialog, exact PATCH /v1/admin/users/:id/ contract, session invalidation messaging, reactivation, failure feedback, and self-deactivation protection', async () => {
    const user = userEvent.setup();
    const patchRequests: Array<{ url: string; body: unknown }> = [];
    let graceActive = true;
    let failNextPatch = false;

    const selfEmployerRow: AdminUserSummary = {
      ...currentAdmin,
      full_name: 'Alan Turing',
      role: 'EMPLOYER',
      updated_at: '2026-12-01T00:00:00Z',
    };

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/overview/')) {
        return jsonResponse(
          makeOverview(
            graceActive ? { total: 2, active: 2, inactive: 0 } : { total: 2, active: 1, inactive: 1 },
          ),
        );
      }
      if (url.includes('/shortlist/')) {
        return jsonResponse({
          count: 0,
          page: 1,
          page_size: 10,
          total_pages: 1,
          next: null,
          previous: null,
          employer: {
            id: empGrace.id,
            full_name: empGrace.full_name,
            email: empGrace.email,
            is_active: graceActive,
            date_joined: empGrace.date_joined,
          },
          results: [],
        });
      }
      if (method === 'PATCH') {
        const parsedBody = JSON.parse(String(init?.body)) as { is_active: boolean };
        patchRequests.push({ url, body: parsedBody });
        if (failNextPatch) {
          failNextPatch = false;
          return jsonResponse({ detail: 'Account status update failed upstream.' }, 500);
        }
        graceActive = parsedBody.is_active;
        return jsonResponse(makeEmployerDetail({ ...empGrace, is_active: graceActive }, 0));
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 40, active: 35, inactive: 5 },
          results: [selfEmployerRow, { ...empGrace, is_active: graceActive }],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminEmployers();
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    // Self-deactivation disabled
    expect(within(rows[1]).getByRole('button', { name: 'Deactivate' })).toBeDisabled();

    // Open confirm dialog for Grace
    await user.click(within(rows[2]).getByRole('button', { name: 'Deactivate' }));
    expect(screen.getByText('Deactivate Employer Account?')).toBeInTheDocument();
    expect(
      screen.getByText(/immediately invalidates all active session tokens/i),
    ).toBeInTheDocument();

    // Cancel aborts PATCH
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(patchRequests).toHaveLength(0);

    // Failed deactivation surfaces error alert without changing status
    failNextPatch = true;
    await user.click(within(rows[2]).getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate Account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Account status update failed upstream.',
    );
    expect(within(screen.getAllByRole('row')[2]).getByText('Active')).toBeInTheDocument();

    // Confirm deactivation with exact backend contract
    await user.click(within(screen.getAllByRole('row')[2]).getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate Account' }));

    await waitFor(() => expect(patchRequests).toHaveLength(2));
    expect(patchRequests[1].url).toMatch(/\/v1\/admin\/users\/emp-1\/$/);
    expect(patchRequests[1].url).not.toContain('/status/');
    expect(patchRequests[1].body).toEqual({ is_active: false });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Deactivated account for Grace Hopper (grace@skilltojob.dev). Existing sessions have been invalidated.',
    );
    expect(within(screen.getAllByRole('row')[2]).getByText('Inactive')).toBeInTheDocument();

    const totals = screen.getByLabelText('Employer account totals');
    expect(within(totals).getByText('2')).toBeInTheDocument();
    expect(within(totals).getAllByText('1')).toHaveLength(2);

    // Reactivate from table row
    const activateBtn = within(screen.getAllByRole('row')[2]).getByRole('button', {
      name: 'Activate',
    });
    await user.click(activateBtn);
    await waitFor(() => expect(patchRequests).toHaveLength(3));
    expect(patchRequests[2].url).toMatch(/\/v1\/admin\/users\/emp-1\/$/);
    expect(patchRequests[2].body).toEqual({ is_active: true });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Activated account for Grace Hopper (grace@skilltojob.dev).',
    );
    expect(within(screen.getAllByRole('row')[2]).getByText('Active')).toBeInTheDocument();
  });

  it('7. handles failed or pending shortlist-count requests gracefully and does not duplicate requests on ordinary rerenders', async () => {
    const user = userEvent.setup();
    const shortlistPrefetchCalls: string[] = [];
    const deferredCount = deferredResponse();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(currentAdmin);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(makeOverview());
      if (url.includes('/v1/admin/employers/emp-1/shortlist/')) {
        shortlistPrefetchCalls.push(url);
        return deferredCount.promise;
      }
      if (url.includes('/v1/admin/employers/emp-2/shortlist/')) {
        shortlistPrefetchCalls.push(url);
        return jsonResponse({ detail: 'Shortlist count unavailable' }, 500);
      }
      if (url.includes('/v1/admin/users/')) {
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          summary: { total: 40, active: 35, inactive: 5 },
          results: [empGrace, empBarbara],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminEmployers();
    const table = await screen.findByRole('table');

    // Pending/failed shortlist counts render safe placeholder without breaking directory
    expect(within(table).getAllByText('—')).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Resolve emp-1 count while emp-2 failed with 500
    await act(async () => {
      deferredCount.resolve(jsonResponse({ ...graceShortlistPage1, count: 3, results: [] }));
    });
    expect(await within(table).findByText('3 candidates')).toBeInTheDocument();
    expect(within(table).getByText('—')).toBeInTheDocument();
    expect(shortlistPrefetchCalls).toHaveLength(2);

    // Ordinary rerenders (typing in search input, opening/canceling deactivation dialog) must not duplicate shortlist requests
    await user.type(screen.getByLabelText('Search Employers'), 'Grace');
    await user.click(within(screen.getAllByRole('row')[1]).getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(shortlistPrefetchCalls).toHaveLength(2);
  });
});
