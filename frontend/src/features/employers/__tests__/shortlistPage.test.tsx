import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
  EmployerCandidate,
  EmployerCandidatePassport,
  EmployerCandidateSearchResponse,
  EmployerShortlistCandidate,
  EmployerShortlistResponse,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function emptyResponse(status = 204): Response {
  return new Response(null, { status });
}

describe('Employer Shortlist Page & Navigation', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const employerUser: AuthUser = {
    id: 'emp-1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const candidateUser: AuthUser = {
    id: 'cand-auth-1',
    email: 'ada@skilltojob.dev',
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const adminUser: AuthUser = {
    id: 'admin-1',
    email: 'alan@skilltojob.dev',
    first_name: 'Alan',
    last_name: 'Turing',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const skillsCatalog = [
    {
      id: 'skill-ts',
      name: 'TypeScript',
      category: 'Programming Languages',
      description: 'Typed JavaScript development.',
    },
    {
      id: 'skill-api',
      name: 'REST API Design',
      category: 'Backend Architecture',
      description: 'HTTP contract design.',
    },
  ];

  const shortlistedCandidate1: EmployerShortlistCandidate = {
    id: 'cand-1',
    profile_id: 'prof-1',
    first_name: 'Ada',
    last_name: 'Lovelace',
    headline: 'Distributed Systems Engineer',
    location: 'London, UK',
    availability_status: 'OPEN_TO_OPPORTUNITIES',
    years_of_experience: 6,
    verified_skills_count: 1,
    total_evidence_count: 1,
    verified_skills: [
      {
        id: 'skill-api',
        name: 'REST API Design',
        category: 'Backend Architecture',
        evidence_count: 1,
        best_percentage: 94,
        latest_verified_at: '2026-12-08T10:00:00Z',
      },
    ],
    github_url: 'https://github.com/adalovelace',
    linkedin_url: '',
    portfolio_url: '',
    is_shortlisted: true,
    shortlisted_at: '2026-12-08T12:00:00Z',
  };

  const shortlistedCandidate2: EmployerShortlistCandidate = {
    id: 'cand-2',
    profile_id: 'prof-2',
    first_name: 'Katherine',
    last_name: 'Johnson',
    headline: 'Staff Platform Engineer',
    location: 'Hampton, VA',
    availability_status: 'ACTIVELY_LOOKING',
    years_of_experience: 8,
    verified_skills_count: 1,
    total_evidence_count: 2,
    verified_skills: [
      {
        id: 'skill-ts',
        name: 'TypeScript',
        category: 'Programming Languages',
        evidence_count: 2,
        best_percentage: 97,
        latest_verified_at: '2026-12-08T11:00:00Z',
      },
    ],
    github_url: '',
    linkedin_url: 'https://linkedin.com/in/katherine',
    portfolio_url: '',
    is_shortlisted: true,
    shortlisted_at: '2026-12-08T13:00:00Z',
  };

  const candidate2Passport: EmployerCandidatePassport = {
    profile: {
      id: 'prof-2',
      candidate_id: 'cand-2',
      first_name: 'Katherine',
      last_name: 'Johnson',
      headline: 'Staff Platform Engineer',
      bio: 'Designing high-assurance distributed computation pipelines.',
      location: 'Hampton, VA',
      visibility: 'PUBLIC',
      availability_status: 'ACTIVELY_LOOKING',
      years_of_experience: 8,
      github_url: '',
      linkedin_url: 'https://linkedin.com/in/katherine',
      portfolio_url: '',
    },
    summary: {
      total_skills: 1,
      verified_skills_count: 1,
      self_reported_only_count: 0,
      total_evidence_count: 2,
      passed_assessments_count: 1,
    },
    verified_skills: [],
    self_reported_skills: [],
    educations: [],
    experiences: [],
    certifications: [],
  };

  const discoveryCandidate: EmployerCandidate = {
    id: 'cand-2',
    profile_id: 'prof-2',
    first_name: 'Katherine',
    last_name: 'Johnson',
    headline: 'Staff Platform Engineer',
    location: 'Hampton, VA',
    availability_status: 'ACTIVELY_LOOKING',
    years_of_experience: 8,
    verified_skills_count: 1,
    total_evidence_count: 2,
    verified_skills: shortlistedCandidate2.verified_skills,
    github_url: '',
    linkedin_url: 'https://linkedin.com/in/katherine',
    portfolio_url: '',
    is_shortlisted: true,
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTokens();
  });

  function renderApp(initialEntries: string[]) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  function getCardByName(name: string): HTMLElement {
    const heading = screen.getByRole('heading', { name });
    const card = heading.closest('article');
    if (!card) {
      throw new Error(`Candidate card container not found for ${name}`);
    }
    return card as HTMLElement;
  }

  function createShortlistResponse(
    results: EmployerShortlistCandidate[],
    page = 1,
    totalPages = 1,
    count = results.length,
  ): EmployerShortlistResponse {
    return {
      count,
      page,
      page_size: 10,
      total_pages: totalPages,
      results,
    };
  }

  it('1 & 2: shows Shortlist nav link to EMPLOYER in desktop & mobile nav and hides it from CANDIDATE and ADMIN', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'token', refresh: 'refresh' });

    // EMPLOYER sees Shortlist in desktop and mobile navigation
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/employer/dashboard/')) {
        return jsonResponse({
          company_profile_completed: false,
          company_profile_completion_percentage: 83,
          has_company_profile: true,
          company_name: 'Compiler Systems Labs',
          shortlist_count: 0,
          available_verified_candidate_count: 2,
        });
      }
      if (url.includes('/v1/employer/shortlist/')) {
        return jsonResponse(createShortlistResponse([]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const empRender = renderApp(['/employer/dashboard']);
    const desktopNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(desktopNav).getByRole('link', { name: 'Shortlist' })).toHaveAttribute(
      'href',
      '/employer/shortlist',
    );

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile workspace navigation' });
    expect(within(mobileNav).getByRole('link', { name: 'Shortlist' })).toHaveAttribute(
      'href',
      '/employer/shortlist',
    );
    empRender.unmount();

    // CANDIDATE does not see Shortlist
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const candRender = renderApp(['/candidate/dashboard']);
    const candDesktopNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(candDesktopNav).queryByRole('link', { name: 'Shortlist' })).not.toBeInTheDocument();
    candRender.unmount();

    // ADMIN does not see Shortlist
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const adminRender = renderApp(['/admin/dashboard']);
    const adminDesktopNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(
      within(adminDesktopNav).queryByRole('link', { name: 'Shortlist' }),
    ).not.toBeInTheDocument();
    adminRender.unmount();
  });

  it('3: EmployerDashboardPage Open Shortlist CTA opens /employer/shortlist while preserving Talent Discovery CTA', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/employer/dashboard/')) {
        return jsonResponse({
          company_profile_completed: false,
          company_profile_completion_percentage: 83,
          has_company_profile: true,
          company_name: 'Compiler Systems Labs',
          shortlist_count: 1,
          available_verified_candidate_count: 2,
        });
      }
      if (url.includes('/v1/employer/shortlist/')) {
        return jsonResponse(createShortlistResponse([shortlistedCandidate1]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/dashboard']);

    expect(await screen.findByRole('heading', { name: 'Welcome, Grace Hopper' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open Talent Discovery' })).toHaveAttribute(
      'href',
      '/employer/talent',
    );

    const shortlistLink = screen.getByRole('link', { name: 'Open Shortlist' });
    expect(shortlistLink).toHaveAttribute('href', '/employer/shortlist');

    await user.click(shortlistLink);
    expect(
      await screen.findByRole('heading', { name: 'Shortlisted Candidates' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
  });

  it('4, 5, 6 & 7: renders loading state, candidate summaries, empty state, and error/retry state', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    let resolveInitial!: (res: Response) => void;
    const pendingInitial = new Promise<Response>((resolve) => {
      resolveInitial = resolve;
    });
    let callCount = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/shortlist/')) {
        callCount += 1;
        if (callCount === 1) return pendingInitial;
        if (callCount === 2) return jsonResponse(createShortlistResponse([shortlistedCandidate1]));
        return jsonResponse(createShortlistResponse([]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    // Loading -> API error -> Retry -> Success
    renderApp(['/employer/shortlist']);

    expect(await screen.findByText('Loading shortlisted candidates...')).toBeInTheDocument();

    resolveInitial(jsonResponse({ detail: 'Shortlist service unavailable' }, 500));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Shortlist service unavailable');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    const adaCard = getCardByName('Ada Lovelace');
    expect(within(adaCard).getByText('Distributed Systems Engineer')).toBeInTheDocument();
    expect(within(adaCard).getByText('London, UK')).toBeInTheDocument();
    expect(within(adaCard).getByText('6 yrs')).toBeInTheDocument();
    expect(within(adaCard).getByText('Open to Opportunities')).toBeInTheDocument();
    expect(within(adaCard).getByText('REST API Design')).toBeInTheDocument();
    expect(within(adaCard).getByText('Shortlisted')).toBeInTheDocument();
    expect(within(adaCard).getByText(/Dec 8, 2026/)).toBeInTheDocument();
    expect(within(adaCard).getByRole('button', { name: 'View Skill Passport' })).toBeInTheDocument();
    expect(within(adaCard).getByRole('button', { name: 'Remove from Shortlist' })).toBeInTheDocument();

    // Empty state on separate mount
    const emptyRender = renderApp(['/employer/shortlist']);
    expect(await screen.findByRole('heading', { name: 'No shortlisted candidates yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Talent Discovery' })).toHaveAttribute(
      'href',
      '/employer/talent',
    );
    emptyRender.unmount();
  });

  it('8: supports pagination across shortlist pages', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/shortlist/')) {
        if (url.includes('page=2')) {
          return jsonResponse(createShortlistResponse([shortlistedCandidate2], 2, 2, 2));
        }
        return jsonResponse(createShortlistResponse([shortlistedCandidate1], 1, 2, 2));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/shortlist']);

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 (2 shortlisted candidates)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2 (2 shortlisted candidates)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
  });

  it('9 & 10: reconciles candidate removal with server state and preserves candidate with inline error on failure', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    let serverItems = [shortlistedCandidate1, shortlistedCandidate2];
    let shortlistGetCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/shortlist/') && method === 'GET') {
        shortlistGetCalls += 1;
        return jsonResponse(createShortlistResponse(serverItems, 1, 1, serverItems.length));
      }
      if (url.endsWith('/v1/employer/shortlist/cand-1/') && method === 'DELETE') {
        serverItems = serverItems.filter((item) => item.id !== 'cand-1');
        return emptyResponse(204);
      }
      if (url.endsWith('/v1/employer/shortlist/cand-2/') && method === 'DELETE') {
        return jsonResponse({ detail: 'Removal failed temporarily.' }, 500);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/shortlist']);

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(shortlistGetCalls).toBe(1);

    // Failed removal preserves candidate and shows inline error
    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'Remove from Shortlist' }));
    expect(await within(katherineCard).findByRole('alert')).toHaveTextContent(
      'Removal failed temporarily.',
    );
    expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();

    // Successful removal reconciles with authoritative shortlist GET
    const adaCard = getCardByName('Ada Lovelace');
    await user.click(within(adaCard).getByRole('button', { name: 'Remove from Shortlist' }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(shortlistGetCalls).toBe(2);
    expect(screen.getByText('Page 1 of 1 (1 shortlisted candidate)')).toBeInTheDocument();
  });

  it('11: removing the last candidate on page 2 navigates to page 1 and displays valid remaining results', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    let removedCand2 = false;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/employer/shortlist/cand-2/') && method === 'DELETE') {
        removedCand2 = true;
        return emptyResponse(204);
      }
      if (url.includes('/v1/employer/shortlist/') && method === 'GET') {
        if (url.includes('page=2')) {
          return jsonResponse(
            createShortlistResponse(removedCand2 ? [] : [shortlistedCandidate2], 2, removedCand2 ? 1 : 2, removedCand2 ? 1 : 2),
          );
        }
        return jsonResponse(
          createShortlistResponse([shortlistedCandidate1], 1, removedCand2 ? 1 : 2, removedCand2 ? 1 : 2),
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/shortlist?page=2']);

    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'Remove from Shortlist' }));

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Katherine Johnson' })).not.toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1 (1 shortlisted candidate)')).toBeInTheDocument();
  });

  it('12: opening a Skill Passport from Shortlist and returning preserves /employer/shortlist page context', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
        return jsonResponse(candidate2Passport);
      }
      if (url.includes('/v1/employer/shortlist/')) {
        if (url.includes('page=2')) {
          return jsonResponse(createShortlistResponse([shortlistedCandidate2], 2, 2, 2));
        }
        return jsonResponse(createShortlistResponse([shortlistedCandidate1], 1, 2, 2));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/shortlist?page=2']);

    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'View Skill Passport' }));

    expect(await screen.findByText('Employer Verified Candidate Passport')).toBeInTheDocument();
    const backLink = screen.getByRole('link', { name: '← Back to Shortlist' });
    expect(backLink).toHaveAttribute('href', '/employer/shortlist?page=2');

    requestedUrls.length = 0;
    await user.click(backLink);

    expect(
      await screen.findByRole('heading', { name: 'Shortlisted Candidates' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(
      requestedUrls.some((u) => u.includes('/v1/employer/shortlist/?page=2')),
    ).toBe(true);
  });

  it('13: redirects unauthenticated users to /login and blocks CANDIDATE and ADMIN on /employer/shortlist', async () => {
    // Unauthenticated
    const unauthRender = renderApp(['/employer/shortlist']);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    unauthRender.unmount();

    // CANDIDATE unauthorized
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const candRender = renderApp(['/employer/shortlist']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      screen.getByText('Your current role (CANDIDATE) does not have permission to view this page.'),
    ).toBeInTheDocument();
    candRender.unmount();

    // ADMIN unauthorized on /employer/shortlist
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const adminRender = renderApp(['/employer/shortlist']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      screen.getByText('Your current role (ADMIN) does not have permission to view this page.'),
    ).toBeInTheDocument();
    adminRender.unmount();
  });

  it('14: preserves existing Talent Discovery and passport return-context regression behavior', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    const discoveryResponse: EmployerCandidateSearchResponse = {
      count: 2,
      page: 2,
      page_size: 10,
      total_pages: 2,
      results: [discoveryCandidate],
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
        return jsonResponse(candidate2Passport);
      }
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(discoveryResponse);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/talent?q=Katherine&page=2']);

    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'View Skill Passport' }));

    expect(await screen.findByText('Employer Verified Candidate Passport')).toBeInTheDocument();
    const backLink = screen.getByRole('link', { name: '← Back to Talent Discovery' });
    expect(backLink).toHaveAttribute('href', '/employer/talent?q=Katherine&page=2');

    await user.click(backLink);
    expect(
      await screen.findByRole('heading', { name: 'Discover Verified Talent' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Keyword Search')).toHaveValue('Katherine');
  });

  it('15: removing one candidate from page 1 of a multi-page shortlist reconciles offsets and prevents skipping page 2 candidates', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    let allItems: EmployerShortlistCandidate[] = Array.from({ length: 12 }, (_, index) => ({
      ...shortlistedCandidate1,
      id: `cand-${index + 1}`,
      profile_id: `prof-${index + 1}`,
      first_name: `Candidate${index + 1}`,
      last_name: 'Tester',
    }));

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);

      if (url.includes('/v1/employer/shortlist/') && method === 'DELETE') {
        const targetId = url.split('/v1/employer/shortlist/')[1]?.replace(/\/$/, '');
        allItems = allItems.filter((item) => item.id !== targetId);
        return emptyResponse(204);
      }

      if (url.includes('/v1/employer/shortlist/') && method === 'GET') {
        const parsedUrl = new URL(url, 'http://localhost');
        const reqPage = Number(parsedUrl.searchParams.get('page') ?? '1');
        const pageSize = 10;
        const count = allItems.length;
        const totalPages = Math.ceil(count / pageSize) || 1;
        const offset = (reqPage - 1) * pageSize;
        return jsonResponse({
          count,
          page: reqPage,
          page_size: pageSize,
          total_pages: totalPages,
          results: allItems.slice(offset, offset + pageSize),
        });
      }

      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/shortlist']);

    expect(await screen.findByRole('heading', { name: 'Candidate1 Tester' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Candidate11 Tester' })).not.toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 (12 shortlisted candidates)')).toBeInTheDocument();

    // Remove Candidate1 on page 1 -> server reconciliation pulls Candidate11 onto page 1
    const card1 = getCardByName('Candidate1 Tester');
    await user.click(within(card1).getByRole('button', { name: 'Remove from Shortlist' }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Candidate1 Tester' })).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('heading', { name: 'Candidate11 Tester' })).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 (11 shortlisted candidates)')).toBeInTheDocument();

    // Navigating to page 2 shows Candidate12 without skipping Candidate11
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Candidate12 Tester' })).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2 (11 shortlisted candidates)')).toBeInTheDocument();
  });

  it('16: rapid multiple removals on page 2 serialize safely and navigate to page 1 instead of stranding on an empty page', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    let allItems: EmployerShortlistCandidate[] = Array.from({ length: 12 }, (_, index) => ({
      ...shortlistedCandidate1,
      id: `cand-${index + 1}`,
      profile_id: `prof-${index + 1}`,
      first_name: `Candidate${index + 1}`,
      last_name: 'Batch',
    }));

    let resolveFirstDelete!: (res: Response) => void;
    const pendingFirstDelete = new Promise<Response>((resolve) => {
      resolveFirstDelete = resolve;
    });
    let deleteCallCount = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);

      if (url.includes('/v1/employer/shortlist/') && method === 'DELETE') {
        deleteCallCount += 1;
        const targetId = url.split('/v1/employer/shortlist/')[1]?.replace(/\/$/, '');
        if (deleteCallCount === 1) {
          return pendingFirstDelete.then((res) => {
            allItems = allItems.filter((item) => item.id !== targetId);
            return res;
          });
        }
        allItems = allItems.filter((item) => item.id !== targetId);
        return emptyResponse(204);
      }

      if (url.includes('/v1/employer/shortlist/') && method === 'GET') {
        const parsedUrl = new URL(url, 'http://localhost');
        const reqPage = Number(parsedUrl.searchParams.get('page') ?? '1');
        const pageSize = 10;
        const count = allItems.length;
        const totalPages = Math.ceil(count / pageSize) || 1;
        const offset = (reqPage - 1) * pageSize;
        return jsonResponse({
          count,
          page: reqPage,
          page_size: pageSize,
          total_pages: totalPages,
          results: allItems.slice(offset, offset + pageSize),
        });
      }

      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/shortlist?page=2']);

    expect(await screen.findByRole('heading', { name: 'Candidate11 Batch' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Candidate12 Batch' })).toBeInTheDocument();

    const card11 = getCardByName('Candidate11 Batch');
    const card12 = getCardByName('Candidate12 Batch');

    // Start removing Candidate11; page-level lock disables Candidate12's button and ignores rapid click
    await user.click(within(card11).getByRole('button', { name: 'Remove from Shortlist' }));
    expect(await within(card11).findByRole('button', { name: 'Removing...' })).toBeDisabled();
    const card12ButtonDuringLock = within(card12).getByRole('button', {
      name: 'Remove from Shortlist',
    });
    expect(card12ButtonDuringLock).toBeDisabled();
    await user.click(card12ButtonDuringLock);
    expect(deleteCallCount).toBe(1);

    // Resolve first removal; page 2 reconciles to show only Candidate12
    resolveFirstDelete(emptyResponse(204));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Candidate11 Batch' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Candidate12 Batch' })).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2 (11 shortlisted candidates)')).toBeInTheDocument();

    // Remove remaining Candidate12 on page 2 -> redirects cleanly to page 1 (never empty page 2)
    const remainingCard12 = getCardByName('Candidate12 Batch');
    const remove12Button = within(remainingCard12).getByRole('button', {
      name: 'Remove from Shortlist',
    });
    await waitFor(() => {
      expect(remove12Button).not.toBeDisabled();
    });
    await user.click(remove12Button);

    expect(await screen.findByRole('heading', { name: 'Candidate1 Batch' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Candidate12 Batch' })).not.toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1 (10 shortlisted candidates)')).toBeInTheDocument();
  });
});
