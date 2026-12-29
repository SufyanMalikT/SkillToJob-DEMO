import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { EmployerCandidatePassport, EmployerCandidateSearchResponse } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Employer Navigation, Routing & Candidate Passport Integration', () => {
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

  const searchPage1: EmployerCandidateSearchResponse = {
    count: 2,
    page: 1,
    page_size: 10,
    total_pages: 2,
    results: [
      {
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
        is_shortlisted: false,
      },
      {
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
        is_shortlisted: false,
      },
    ],
  };

  const searchPage2: EmployerCandidateSearchResponse = {
    count: 2,
    page: 2,
    page_size: 10,
    total_pages: 2,
    results: [
      {
        ...searchPage1.results[1],
      },
    ],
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
      total_skills: 2,
      verified_skills_count: 1,
      self_reported_only_count: 1,
      total_evidence_count: 2,
      passed_assessments_count: 1,
    },
    verified_skills: [
      {
        skill: {
          id: 'skill-ts',
          name: 'TypeScript',
          category: 'Programming Languages',
          description: 'Typed JavaScript development.',
        },
        verification_status: 'VERIFIED',
        self_reported: {
          candidate_skill_id: 'cs-1',
          proficiency_level: 'EXPERT',
          years_of_experience: '6',
        },
        evidence_count: 2,
        latest_verified_at: '2026-12-08T11:00:00Z',
        best_percentage: 97,
        evidence: [
          {
            id: 'ev-1',
            skill_id: 'skill-ts',
            assessment_id: 'assess-ts',
            assessment_title: 'Strict TypeScript Architecture',
            assessment_difficulty: 'ADVANCED',
            verification_source: 'ADMIN_EVALUATED',
            final_score: 97,
            total_max_points: 100,
            final_percentage: 97,
            passing_score: 75,
            submitted_at: '2026-12-08T09:00:00Z',
            verified_at: '2026-12-08T11:00:00Z',
          },
        ],
      },
    ],
    self_reported_skills: [
      {
        id: 'cs-2',
        skill: {
          id: 'skill-api',
          name: 'REST API Design',
          category: 'Backend Architecture',
          description: 'HTTP contract design.',
        },
        verification_status: 'SELF_REPORTED',
        proficiency_level: 'ADVANCED',
        years_of_experience: '4',
        created_at: '2026-12-07T00:00:00Z',
        updated_at: '2026-12-07T00:00:00Z',
      },
    ],
    educations: [
      {
        id: 'edu-1',
        institution: 'West Virginia University',
        degree: 'B.S.',
        field_of_study: 'Mathematics',
        start_date: '1933-09-01',
        end_date: '1937-05-15',
        is_ongoing: false,
        description: 'Summa cum laude.',
      },
    ],
    experiences: [
      {
        id: 'exp-1',
        company: 'Orbital Dynamics Lab',
        position: 'Principal Systems Engineer',
        employment_type: 'FULL_TIME',
        start_date: '2020-01-01',
        end_date: null,
        is_current: true,
        description: 'Mission-critical trajectory platforms.',
      },
    ],
    certifications: [
      {
        id: 'cert-1',
        name: 'Distributed Systems Fellow',
        issuing_organization: 'ACM',
        issue_date: '2024-06-01',
        expiration_date: null,
        credential_url: 'https://example.com/cert-1',
      },
    ],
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

  function renderEmployerApp(initialEntries: string[]) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  function mockUserAndEmployerApi(user: AuthUser) {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(user);
      }
      if (url.endsWith('/v1/skills/')) {
        return jsonResponse(skillsCatalog);
      }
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
      if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
        return jsonResponse(candidate2Passport);
      }
      if (url.includes('/v1/employer/candidates/cand-1/passport/')) {
        return jsonResponse({
          ...candidate2Passport,
          profile: {
            ...candidate2Passport.profile,
            id: 'prof-1',
            candidate_id: 'cand-1',
            first_name: 'Ada',
            last_name: 'Lovelace',
          },
        });
      }
      if (url.includes('/v1/employer/candidates/')) {
        if (url.includes('page=2')) {
          return jsonResponse(searchPage2);
        }
        return jsonResponse(searchPage1);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });
  }

  it('displays Dashboard, Talent Discovery, and Account navigation for employers and hides employer links from candidates', async () => {
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    mockUserAndEmployerApi(employerUser);

    const empRender = renderEmployerApp(['/employer/dashboard']);

    const workspaceNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(workspaceNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/employer/dashboard',
    );
    expect(within(workspaceNav).getByRole('link', { name: 'Talent Discovery' })).toHaveAttribute(
      'href',
      '/employer/talent',
    );
    expect(within(workspaceNav).getByRole('link', { name: 'Account' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(within(workspaceNav).queryByRole('link', { name: 'Skill Passport' })).not.toBeInTheDocument();
    expect(
      within(workspaceNav).queryByRole('link', { name: 'Manage Assessments' }),
    ).not.toBeInTheDocument();
    empRender.unmount();

    mockUserAndEmployerApi(candidateUser);
    renderEmployerApp(['/candidate/dashboard']);
    const candNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(candNav).queryByRole('link', { name: 'Talent Discovery' })).not.toBeInTheDocument();
  });

  it('renders EmployerDashboardPage on /employer/dashboard and navigates to /employer/talent via CTA', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    mockUserAndEmployerApi(employerUser);

    renderEmployerApp(['/employer/dashboard']);

    expect(await screen.findByRole('heading', { name: 'Welcome, Grace Hopper' })).toBeInTheDocument();
    expect(screen.getByText('Talent Discovery Active')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Discover Verified Talent' })).not.toBeInTheDocument();

    const discoveryLink = await screen.findByRole('link', { name: 'Open Talent Discovery' });
    expect(discoveryLink).toHaveAttribute('href', '/employer/talent');
    expect(screen.getByRole('link', { name: 'View account' })).toHaveAttribute('href', '/profile');

    await user.click(discoveryLink);
    expect(
      await screen.findByRole('heading', { name: 'Discover Verified Talent' }),
    ).toBeInTheDocument();
  });

  it('renders TalentDiscoveryPage loading, success, empty, and error/retry states on /employer/talent', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    let resolveSearch!: (value: Response) => void;
    const pendingSearch = new Promise<Response>((resolve) => {
      resolveSearch = resolve;
    });
    let searchAttempts = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(employerUser);
      }
      if (url.endsWith('/v1/skills/')) {
        return jsonResponse(skillsCatalog);
      }
      if (url.includes('/v1/employer/candidates/')) {
        searchAttempts += 1;
        if (searchAttempts === 1) {
          return pendingSearch;
        }
        if (searchAttempts === 2) {
          return jsonResponse({ detail: 'Talent search unavailable' }, 500);
        }
        if (url.includes('q=nobody')) {
          return jsonResponse({
            count: 0,
            page: 1,
            page_size: 10,
            total_pages: 1,
            results: [],
          });
        }
        return jsonResponse(searchPage1);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderEmployerApp(['/employer/talent']);

    expect(await screen.findByRole('heading', { name: 'Discover Verified Talent' })).toBeInTheDocument();

    // Error state after initial load fails
    resolveSearch(jsonResponse({ detail: 'Talent search unavailable' }, 500));
    expect(await screen.findByText('Talent search unavailable')).toBeInTheDocument();

    // Retry succeeds and renders candidate cards
    searchAttempts = 2; // next call becomes attempt 3 -> success
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();

    // Empty state on unmatched search
    await user.type(screen.getByLabelText('Keyword Search'), 'nobody');
    await user.click(screen.getByRole('button', { name: 'Apply Filters' }));
    expect(await screen.findByRole('heading', { name: 'No candidates found' })).toBeInTheDocument();
  });

  it('renders EmployerCandidatePassportPage loading, success, 404, and error/retry states', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });

    let resolvePassport!: (value: Response) => void;
    const pendingPassport = new Promise<Response>((resolve) => {
      resolvePassport = resolve;
    });
    let passportAttempts = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(employerUser);
      }
      if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
        passportAttempts += 1;
        if (passportAttempts === 1) {
          return pendingPassport;
        }
        if (passportAttempts === 2) {
          return jsonResponse({ detail: 'Passport service error' }, 500);
        }
        return jsonResponse(candidate2Passport);
      }
      if (url.includes('/v1/employer/candidates/missing-cand/passport/')) {
        return jsonResponse({ detail: 'Candidate not found.' }, 404);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const loadedRender = renderEmployerApp(['/employer/candidates/cand-2/passport']);
    expect(await screen.findByText('Loading candidate skill passport...')).toBeInTheDocument();

    resolvePassport(jsonResponse(candidate2Passport));
    expect(
      await screen.findByRole('heading', { name: 'Katherine Johnson' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Strict TypeScript Architecture')).toBeInTheDocument();
    expect(screen.getByText('West Virginia University')).toBeInTheDocument();
    expect(screen.getByText('Orbital Dynamics Lab')).toBeInTheDocument();
    expect(screen.getByText('Distributed Systems Fellow')).toBeInTheDocument();
    loadedRender.unmount();

    // 404 state
    const notFoundRender = renderEmployerApp(['/employer/candidates/missing-cand/passport']);
    expect(
      await screen.findByRole('heading', { name: 'Candidate Profile Unavailable' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '← Return to Talent Discovery' }),
    ).toHaveAttribute('href', '/employer/talent');
    notFoundRender.unmount();

    // Error + Retry state
    passportAttempts = 1; // next call is attempt 2 (500), then attempt 3 (200)
    renderEmployerApp(['/employer/candidates/cand-2/passport']);
    expect(await screen.findByText('Passport service error')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Search' })).toHaveAttribute(
      'href',
      '/employer/talent',
    );

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('heading', { name: 'Katherine Johnson' }),
    ).toBeInTheDocument();
  });

  it('denies candidate access to all employer routes and redirects to /unauthorized', async () => {
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    mockUserAndEmployerApi(candidateUser);

    for (const path of [
      '/employer/dashboard',
      '/employer/talent',
      '/employer/candidates/cand-2/passport',
    ]) {
      const rendered = renderEmployerApp([path]);
      expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
      expect(
        screen.getByText('Your current role (CANDIDATE) does not have permission to view this page.'),
      ).toBeInTheDocument();
      rendered.unmount();
    }
  });

  it('redirects unauthenticated requests on employer routes to /login', async () => {
    for (const path of [
      '/employer/dashboard',
      '/employer/talent',
      '/employer/candidates/cand-2/passport',
    ]) {
      const rendered = renderEmployerApp([path]);
      expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
      rendered.unmount();
    }
  });

  it('navigates from CandidateCard to the selected candidate passport via React Router and preserves filters/pagination on back navigation', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    mockUserAndEmployerApi(employerUser);

    const requestedUrls: string[] = [];
    const baseImpl = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      requestedUrls.push(String(input));
      return baseImpl(input, init);
    });

    renderEmployerApp(['/employer/talent']);

    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();

    // Apply keyword search + advance to page 2
    await user.type(screen.getByLabelText('Keyword Search'), 'Katherine');
    await user.click(screen.getByRole('button', { name: 'Apply Filters' }));
    await waitFor(() =>
      expect(requestedUrls.some((u) => u.includes('/v1/employer/candidates/?q=Katherine'))).toBe(
        true,
      ),
    );

    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(
        requestedUrls.some(
          (u) =>
            u.includes('/v1/employer/candidates/') &&
            u.includes('q=Katherine') &&
            u.includes('page=2'),
        ),
      ).toBe(true),
    );

    // Click View Skill Passport on Katherine Johnson's card (cand-2)
    const katherineHeading = await screen.findByRole('heading', { name: 'Katherine Johnson' });
    const katherineCard = katherineHeading.closest('article') as HTMLElement;
    await user.click(within(katherineCard).getByRole('button', { name: 'View Skill Passport' }));

    expect(
      await screen.findByText('Employer Verified Candidate Passport'),
    ).toBeInTheDocument();
    expect(
      requestedUrls.some((u) => u.includes('/v1/employer/candidates/cand-2/passport/')),
    ).toBe(true);

    // Back to Talent Discovery preserves /employer/talent?q=Katherine&page=2
    const backLink = screen.getByRole('link', { name: '← Back to Talent Discovery' });
    expect(backLink).toHaveAttribute('href', '/employer/talent?q=Katherine&page=2');

    requestedUrls.length = 0;
    await user.click(backLink);

    expect(
      await screen.findByRole('heading', { name: 'Discover Verified Talent' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Keyword Search')).toHaveValue('Katherine');
    await waitFor(() =>
      expect(
        requestedUrls.some(
          (u) =>
            u.includes('/v1/employer/candidates/') &&
            u.includes('q=Katherine') &&
            u.includes('page=2'),
        ),
      ).toBe(true),
    );
  });

  it('defaults Back to Talent Discovery link on direct passport visits to /employer/talent', async () => {
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
    mockUserAndEmployerApi(employerUser);

    renderEmployerApp(['/employer/candidates/cand-2/passport']);

    const backLink = await screen.findByRole('link', { name: '← Back to Talent Discovery' });
    expect(backLink).toHaveAttribute('href', '/employer/talent');
  });

  it('preserves existing candidate and admin route and navigation behavior (including admin access to employer routes)', async () => {
    setTokens({ access: 'role-access', refresh: 'role-refresh' });
    mockUserAndEmployerApi(candidateUser);

    // Candidate navigation & dashboard regression check
    const candRender = renderEmployerApp(['/candidate/dashboard']);
    const candNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(candNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/candidate/dashboard',
    );
    expect(within(candNav).getByRole('link', { name: 'Skill Passport' })).toHaveAttribute(
      'href',
      '/candidate/passport',
    );
    expect(within(candNav).getByRole('link', { name: 'Assessments' })).toHaveAttribute(
      'href',
      '/assessments',
    );
    expect(within(candNav).getByRole('link', { name: 'Candidate Profile' })).toHaveAttribute(
      'href',
      '/candidate/profile',
    );
    expect(within(candNav).getByRole('link', { name: 'Account' })).toHaveAttribute(
      'href',
      '/profile',
    );
    candRender.unmount();

    // Admin navigation & preserved access to /employer/talent
    mockUserAndEmployerApi(adminUser);
    const adminDashRender = renderEmployerApp(['/admin/dashboard']);
    const adminNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(adminNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/admin/dashboard',
    );
    expect(within(adminNav).getByRole('link', { name: 'Manage Assessments' })).toHaveAttribute(
      'href',
      '/admin/assessments',
    );
    expect(within(adminNav).getByRole('link', { name: 'Review Submissions' })).toHaveAttribute(
      'href',
      '/admin/submissions',
    );
    expect(within(adminNav).getByRole('link', { name: 'Account' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(within(adminNav).queryByRole('link', { name: 'Talent Discovery' })).not.toBeInTheDocument();
    adminDashRender.unmount();

    const adminEmployerRender = renderEmployerApp(['/employer/talent']);
    expect(
      await screen.findByRole('heading', { name: 'Discover Verified Talent' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to Shortlist' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove from Shortlist' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'View Skill Passport' }).length).toBeGreaterThan(0);
    adminEmployerRender.unmount();

    const adminPassportRender = renderEmployerApp(['/employer/candidates/cand-2/passport']);
    expect(
      await screen.findByRole('heading', { name: 'Katherine Johnson' }),
    ).toBeInTheDocument();
    adminPassportRender.unmount();
  });
});
