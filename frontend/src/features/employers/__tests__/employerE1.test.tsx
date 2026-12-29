import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
  EmployerCandidatePassport,
  EmployerCandidateSearchResponse,
  EmployerCompanyProfile,
  EmployerDashboardSummary,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function deferredResponse() {
  let resolve!: (res: Response) => void;
  const promise = new Promise<Response>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function LocationDisplay() {
  const location = useLocation();
  return <span data-testid="current-location">{`${location.pathname}${location.search}`}</span>;
}

describe('Milestone E1: Company Profile, Live Dashboard, Discovery Sort/Verified & Passport Shortlist UI', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const employerUser: AuthUser = {
    id: 'emp-e1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const candidateUser: AuthUser = {
    id: 'cand-auth-e1',
    email: 'ada@skilltojob.dev',
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const adminUser: AuthUser = {
    id: 'admin-e1',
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
  ];

  const basePassport: EmployerCandidatePassport = {
    profile: {
      id: 'prof-2',
      candidate_id: 'cand-2',
      first_name: 'Katherine',
      last_name: 'Johnson',
      headline: 'Staff Platform Engineer',
      bio: 'Designing resilient systems.',
      location: 'Hampton, VA',
      visibility: 'PUBLIC',
      availability_status: 'ACTIVELY_LOOKING',
      years_of_experience: 8,
      github_url: '',
      linkedin_url: '',
      portfolio_url: '',
    },
    summary: {
      total_skills: 1,
      verified_skills_count: 1,
      self_reported_only_count: 0,
      total_evidence_count: 1,
      passed_assessments_count: 1,
    },
    verified_skills: [],
    self_reported_skills: [],
    educations: [],
    experiences: [],
    certifications: [],
    is_shortlisted: false,
  };

  const emptySearch: EmployerCandidateSearchResponse = {
    count: 0,
    page: 1,
    page_size: 10,
    total_pages: 1,
    results: [],
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
    setTokens({ access: 'emp-access', refresh: 'emp-refresh' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTokens();
  });

  function renderApp(initialEntries: string[]) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationDisplay />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  it('Company Profile: creates initial profile, edits profile, validates fields, preserves inputs on server errors, and prevents double-submit', async () => {
    const user = userEvent.setup();
    let storedProfile: EmployerCompanyProfile = {
      id: null,
      employer_id: employerUser.id,
      company_name: '',
      website_url: '',
      industry: '',
      company_size: '',
      location: '',
      description: '',
      created_at: null,
      updated_at: null,
      has_profile: false,
      company_profile_completed: false,
      company_profile_completion_percentage: 0,
    };

    const delayedSave = deferredResponse();
    let putMode: 'normal' | 'fail500' | 'delay' = 'normal';
    let putCount = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/employer/profile/') && method === 'GET') {
        return jsonResponse(storedProfile);
      }
      if (url.endsWith('/v1/employer/profile/') && method === 'PUT') {
        putCount += 1;
        if (putMode === 'fail500') {
          return jsonResponse({ detail: 'Company profile save failed on server.' }, 500);
        }
        if (putMode === 'delay') {
          return delayedSave.promise;
        }
        const wasCreated = !storedProfile.has_profile;
        const payload = JSON.parse(String(init?.body)) as Record<string, string>;
        storedProfile = {
          id: 'comp-1',
          employer_id: employerUser.id,
          company_name: payload.company_name,
          website_url: payload.website_url,
          industry: payload.industry,
          company_size: payload.company_size,
          location: payload.location,
          description: payload.description,
          created_at: '2026-12-20T00:00:00Z',
          updated_at: '2026-12-20T00:00:00Z',
          has_profile: true,
          company_profile_completed: true,
          company_profile_completion_percentage: 100,
        };
        return jsonResponse(storedProfile, wasCreated ? 201 : 200);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/company']);

    // Navigation link present for EMPLOYER
    const nav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(nav).getByRole('link', { name: 'Company Profile' })).toHaveAttribute(
      'href',
      '/employer/company',
    );

    expect(await screen.findByRole('heading', { name: 'Company Profile' })).toBeInTheDocument();
    expect(screen.getByText('0% Complete')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Company Profile' })).toBeInTheDocument();

    // Client-side validation catches empty company_name and invalid website
    await user.type(screen.getByLabelText('Website'), 'ftp://invalid.example');
    await user.click(screen.getByRole('button', { name: 'Create Company Profile' }));
    expect(screen.getByText('Company name is required.')).toBeInTheDocument();
    expect(
      screen.getByText('Enter a valid URL starting with http:// or https://.'),
    ).toBeInTheDocument();
    expect(putCount).toBe(0);

    // Fix validation, test server error preserves unsaved inputs
    await user.type(screen.getByLabelText(/Company name/), 'Nova Compute');
    await user.clear(screen.getByLabelText('Website'));
    await user.type(screen.getByLabelText('Website'), 'https://novacompute.dev');
    await user.type(screen.getByLabelText('Industry'), 'Developer Infrastructure');
    await user.selectOptions(screen.getByLabelText('Company size'), '51-200');
    await user.type(screen.getByLabelText('Headquarters / location'), 'Seattle, WA');
    await user.type(screen.getByLabelText('Company description'), 'High-assurance runtime tools.');

    putMode = 'fail500';
    await user.click(screen.getByRole('button', { name: 'Create Company Profile' }));
    expect(await screen.findByText('Company profile save failed on server.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Company name/)).toHaveValue('Nova Compute');
    expect(screen.getByLabelText('Company description')).toHaveValue(
      'High-assurance runtime tools.',
    );

    // Delay mode: verify button disables and rapid second click does not duplicate PUT
    putMode = 'delay';
    const countBeforeDelay = putCount;
    const submitBtn = screen.getByRole('button', { name: 'Create Company Profile' });
    await user.click(submitBtn);
    const savingBtn = await screen.findByRole('button', { name: 'Saving...' });
    expect(savingBtn).toBeDisabled();
    await user.click(savingBtn);
    expect(putCount).toBe(countBeforeDelay + 1);

    delayedSave.resolve(
      jsonResponse(
        {
          id: 'comp-1',
          employer_id: employerUser.id,
          company_name: 'Nova Compute',
          website_url: 'https://novacompute.dev',
          industry: 'Developer Infrastructure',
          company_size: '51-200',
          location: 'Seattle, WA',
          description: 'High-assurance runtime tools.',
          created_at: '2026-12-20T00:00:00Z',
          updated_at: '2026-12-20T00:00:00Z',
          has_profile: true,
          company_profile_completed: true,
          company_profile_completion_percentage: 100,
        },
        201,
      ),
    );

    expect(await screen.findByText('Company profile created successfully.')).toBeInTheDocument();
    expect(screen.getByText('100% Complete')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Company Profile' })).toBeInTheDocument();
  });

  it('Route protection: /employer/company is forbidden for CANDIDATE and ADMIN and omitted from their nav', async () => {
    for (const user of [candidateUser, adminUser]) {
      fetchMock.mockImplementation(async (input) => {
        if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(user);
        return jsonResponse({ detail: 'Forbidden' }, 403);
      });

      const dashPath = user.role === 'CANDIDATE' ? '/candidate/dashboard' : '/admin/dashboard';
      const navRender = renderApp([dashPath]);
      const nav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
      expect(within(nav).queryByRole('link', { name: 'Company Profile' })).not.toBeInTheDocument();
      navRender.unmount();

      const compRender = renderApp(['/employer/company']);
      expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
      expect(
        screen.getByText(
          `Your current role (${user.role}) does not have permission to view this page.`,
        ),
      ).toBeInTheDocument();
      compRender.unmount();
    }
  });

  it('EmployerDashboardPage: renders loading skeletons, error/retry recovery, empty 0 counts, and complete live metrics', async () => {
    const user = userEvent.setup();
    const pendingDash = deferredResponse();
    let dashAttempt = 0;

    const zeroDashboard: EmployerDashboardSummary = {
      company_profile_completed: false,
      company_profile_completion_percentage: 0,
      has_company_profile: false,
      company_name: '',
      shortlist_count: 0,
      available_verified_candidate_count: 0,
      pipeline_count: 0,
      active_pipeline_count: 0,
      hired_count: 0,
      rejected_count: 0,
    };

    const fullDashboard: EmployerDashboardSummary = {
      company_profile_completed: true,
      company_profile_completion_percentage: 100,
      has_company_profile: true,
      company_name: 'Compiler Systems Labs',
      shortlist_count: 4,
      available_verified_candidate_count: 12,
      pipeline_count: 5,
      active_pipeline_count: 3,
      hired_count: 1,
      rejected_count: 1,
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/employer/dashboard/')) {
        dashAttempt += 1;
        if (dashAttempt === 1) return pendingDash.promise;
        if (dashAttempt === 2) return jsonResponse(zeroDashboard);
        return jsonResponse(fullDashboard);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/dashboard']);

    expect(await screen.findByRole('status', { name: 'Loading employer dashboard' })).toBeInTheDocument();

    // First attempt errors
    pendingDash.resolve(jsonResponse({ detail: 'Dashboard metrics service down' }, 500));
    expect(await screen.findByText('Dashboard metrics service down')).toBeInTheDocument();
    // Workspace quick links still accessible during error
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: 'Company Profile' })).toHaveAttribute(
      'href',
      '/employer/company',
    );
    expect(within(main).getByRole('link', { name: 'Open Talent Discovery' })).toHaveAttribute(
      'href',
      '/employer/talent',
    );

    // Retry returns zero/empty dashboard state
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Complete Company Profile')).toBeInTheDocument();
    expect(screen.getByText('Empty pool')).toBeInTheDocument();
    expect(screen.getByText('None saved')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();

    // Re-mount returns populated complete dashboard
    const populatedRender = renderApp(['/employer/dashboard']);
    expect(await screen.findByText('Manage Company Profile')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    populatedRender.unmount();
  });

  it('TalentDiscovery: syncs verified_only and sort URL params, rejects min_experience > 60 cleanly, and combines unsaved keyword + dropdown changes', async () => {
    const user = userEvent.setup();
    const searchRequests: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        searchRequests.push(url);
        return jsonResponse(emptySearch);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/talent']);

    expect(await screen.findByRole('heading', { name: 'Discover Verified Talent' })).toBeInTheDocument();
    searchRequests.length = 0;

    // 1. Toggle Verified skills only + change sort dropdown while typing unsaved keyword
    await user.type(screen.getByLabelText('Keyword Search'), 'Systems');
    await user.click(screen.getByLabelText('Verified skills only'));
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toContain('verified_only=true');
      expect(screen.getByTestId('current-location').textContent).toContain('q=Systems');
    });

    await user.selectOptions(screen.getByLabelText('Sort by'), 'best_score');
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toContain('sort=best_score');
      expect(screen.getByTestId('current-location').textContent).toContain('verified_only=true');
      expect(screen.getByTestId('current-location').textContent).toContain('q=Systems');
    });

    expect(
      searchRequests.some(
        (u) => u.includes('verified_only=true') && u.includes('sort=best_score') && u.includes('q=Systems'),
      ),
    ).toBe(true);

    // 2. Open Advanced Filters and verify min_experience > 60 validation blocks invalid URL query
    await user.click(screen.getByRole('button', { name: 'Advanced Filters' }));
    const minExpInput = screen.getByLabelText('Minimum Experience (Years)');
    await user.type(minExpInput, '75');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a value between 0 and 60 years.',
    );
    expect(screen.getByTestId('current-location').textContent).not.toContain('min_experience=75');
  });

  it('EmployerCandidatePassportPage: fixes unverified badge copy, toggles Add/Remove shortlist with pending & error states, and hides actions for ADMIN', async () => {
    const user = userEvent.setup();
    const unverifiedPassport: EmployerCandidatePassport = {
      ...basePassport,
      summary: {
        ...basePassport.summary,
        verified_skills_count: 0,
        self_reported_only_count: 1,
        total_evidence_count: 0,
        passed_assessments_count: 0,
      },
      is_shortlisted: false,
    };

    const delayedPost = deferredResponse();
    let shortlistPostMode: 'ok' | 'fail' | 'delay' = 'ok';
    let postCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/candidates/cand-2/passport/') && method === 'GET') {
        return jsonResponse(unverifiedPassport);
      }
      if (url.endsWith('/v1/employer/shortlist/cand-2/') && method === 'POST') {
        postCalls += 1;
        if (shortlistPostMode === 'fail') {
          return jsonResponse({ detail: 'Could not add candidate to shortlist.' }, 500);
        }
        if (shortlistPostMode === 'delay') {
          return delayedPost.promise;
        }
        return jsonResponse({ id: 'sl-1', candidate_id: 'cand-2' }, 201);
      }
      if (url.endsWith('/v1/employer/shortlist/cand-2/') && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const empRender = renderApp(['/employer/candidates/cand-2/passport']);

    // Verified skills count 0 shows honest "No Verified Skills Yet" badge, NEVER "Verified Profile"
    expect(await screen.findByText('No Verified Skills Yet')).toBeInTheDocument();
    expect(screen.queryByText('Verified Profile')).not.toBeInTheDocument();

    // Error state on failed add preserves unshortlisted status
    shortlistPostMode = 'fail';
    await user.click(screen.getByRole('button', { name: 'Add to Shortlist' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not add candidate to shortlist.',
    );
    expect(screen.getByRole('button', { name: 'Add to Shortlist' })).toBeInTheDocument();
    expect(screen.queryByText('Shortlisted')).not.toBeInTheDocument();

    // Delay state disables button and deduplicates concurrent clicks
    shortlistPostMode = 'delay';
    const callsBefore = postCalls;
    await user.click(screen.getByRole('button', { name: 'Add to Shortlist' }));
    const addingBtn = await screen.findByRole('button', { name: 'Adding...' });
    expect(addingBtn).toBeDisabled();
    await user.click(addingBtn);
    expect(postCalls).toBe(callsBefore + 1);

    delayedPost.resolve(jsonResponse({ id: 'sl-1', candidate_id: 'cand-2' }, 201));
    expect(await screen.findByText('Shortlisted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove from Shortlist' })).toBeInTheDocument();

    // Remove from shortlist transitions back to Add to Shortlist
    await user.click(screen.getByRole('button', { name: 'Remove from Shortlist' }));
    expect(await screen.findByRole('button', { name: 'Add to Shortlist' })).toBeInTheDocument();
    expect(screen.queryByText('Shortlisted')).not.toBeInTheDocument();
    empRender.unmount();

    // ADMIN viewing verified passport sees verified count badge and ZERO shortlist mutation buttons
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
        return jsonResponse({ ...basePassport, is_shortlisted: false });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const adminRender = renderApp(['/employer/candidates/cand-2/passport']);
    expect(await screen.findByText('1 Verified Skill')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to Shortlist' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove from Shortlist' })).not.toBeInTheDocument();
    adminRender.unmount();
  });
});
