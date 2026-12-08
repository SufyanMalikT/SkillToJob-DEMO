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

describe('Employer Shortlist Frontend Integration', () => {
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

  const baseCandidates: EmployerCandidate[] = [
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
      is_shortlisted: true,
    },
  ];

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

  function renderTalentDiscovery(initialEntries = ['/employer/talent']) {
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

  function createSearchResponse(
    results: EmployerCandidate[] = baseCandidates,
    page = 1,
    totalPages = 1,
    count = results.length,
  ): EmployerCandidateSearchResponse {
    return {
      count,
      page,
      page_size: 10,
      total_pages: totalPages,
      results,
    };
  }

  it('displays Add to Shortlist for non-shortlisted candidates and Remove from Shortlist + badge for shortlisted candidates', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(createSearchResponse());
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    const adaCard = getCardByName('Ada Lovelace');
    expect(within(adaCard).queryByText('Shortlisted')).not.toBeInTheDocument();
    expect(within(adaCard).getByRole('button', { name: 'Add to Shortlist' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    const katherineCard = getCardByName('Katherine Johnson');
    expect(within(katherineCard).getByText('Shortlisted')).toBeInTheDocument();
    expect(
      within(katherineCard).getByRole('button', { name: 'Remove from Shortlist' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('adds a candidate to shortlist and updates card status in place without refetching search results', async () => {
    const user = userEvent.setup();
    let candidateSearchCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        candidateSearchCalls += 1;
        return jsonResponse(createSearchResponse());
      }
      if (url.endsWith('/v1/employer/shortlist/cand-1/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'sl-1',
            candidate_id: 'cand-1',
            profile_id: 'prof-1',
            created_at: '2026-12-08T12:00:00Z',
          },
          201,
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(candidateSearchCalls).toBe(1);

    const adaCard = getCardByName('Ada Lovelace');
    await user.click(within(adaCard).getByRole('button', { name: 'Add to Shortlist' }));

    expect(
      await within(adaCard).findByRole('button', { name: 'Remove from Shortlist' }),
    ).toBeInTheDocument();
    expect(within(adaCard).getByText('Shortlisted')).toBeInTheDocument();
    expect(candidateSearchCalls).toBe(1);
    expect(
      fetchMock.mock.calls.some(
        ([reqUrl, reqInit]) =>
          String(reqUrl).endsWith('/v1/employer/shortlist/cand-1/') && reqInit?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('removes a candidate from shortlist and updates card status in place without refetching search results', async () => {
    const user = userEvent.setup();
    let candidateSearchCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        candidateSearchCalls += 1;
        return jsonResponse(createSearchResponse());
      }
      if (url.endsWith('/v1/employer/shortlist/cand-2/') && method === 'DELETE') {
        return emptyResponse(204);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();

    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(candidateSearchCalls).toBe(1);

    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'Remove from Shortlist' }));

    expect(
      await within(katherineCard).findByRole('button', { name: 'Add to Shortlist' }),
    ).toBeInTheDocument();
    expect(within(katherineCard).queryByText('Shortlisted')).not.toBeInTheDocument();
    expect(candidateSearchCalls).toBe(1);
    expect(
      fetchMock.mock.calls.some(
        ([reqUrl, reqInit]) =>
          String(reqUrl).endsWith('/v1/employer/shortlist/cand-2/') && reqInit?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('shows pending state and prevents repeated shortlist mutations while request is in flight', async () => {
    const user = userEvent.setup();
    let resolveAdd!: (res: Response) => void;
    const pendingAdd = new Promise<Response>((resolve) => {
      resolveAdd = resolve;
    });
    let addCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(createSearchResponse());
      }
      if (url.endsWith('/v1/employer/shortlist/cand-1/') && method === 'POST') {
        addCalls += 1;
        return pendingAdd;
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    const adaCard = getCardByName('Ada Lovelace');
    const addButton = within(adaCard).getByRole('button', { name: 'Add to Shortlist' });

    await user.click(addButton);

    const pendingButton = await within(adaCard).findByRole('button', { name: 'Adding...' });
    expect(pendingButton).toBeDisabled();

    await user.click(pendingButton);
    expect(addCalls).toBe(1);

    resolveAdd(
      jsonResponse(
        {
          id: 'sl-1',
          candidate_id: 'cand-1',
          profile_id: 'prof-1',
          created_at: '2026-12-08T12:00:00Z',
        },
        201,
      ),
    );

    expect(
      await within(adaCard).findByRole('button', { name: 'Remove from Shortlist' }),
    ).not.toBeDisabled();
  });

  it('preserves original status and displays inline error when adding to shortlist fails', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(createSearchResponse());
      }
      if (url.endsWith('/v1/employer/shortlist/cand-1/') && method === 'POST') {
        return jsonResponse({ detail: 'Candidate is already shortlisted.' }, 400);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    const adaCard = getCardByName('Ada Lovelace');
    await user.click(within(adaCard).getByRole('button', { name: 'Add to Shortlist' }));

    const alert = await within(adaCard).findByRole('alert');
    expect(alert).toHaveTextContent('Candidate is already shortlisted.');
    expect(within(adaCard).getByRole('button', { name: 'Add to Shortlist' })).not.toBeDisabled();
    expect(within(adaCard).queryByText('Shortlisted')).not.toBeInTheDocument();
  });

  it('preserves original status and displays inline error when removing from shortlist fails', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(createSearchResponse());
      }
      if (url.endsWith('/v1/employer/shortlist/cand-2/') && method === 'DELETE') {
        return jsonResponse({ detail: 'Unable to remove shortlist entry right now.' }, 500);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();
    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();

    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'Remove from Shortlist' }));

    const alert = await within(katherineCard).findByRole('alert');
    expect(alert).toHaveTextContent('Unable to remove shortlist entry right now.');
    expect(
      within(katherineCard).getByRole('button', { name: 'Remove from Shortlist' }),
    ).not.toBeDisabled();
    expect(within(katherineCard).getByText('Shortlisted')).toBeInTheDocument();
  });

  it('does not trigger passport navigation when clicking shortlist actions', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(createSearchResponse());
      }
      if (url.endsWith('/v1/employer/shortlist/cand-1/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'sl-1',
            candidate_id: 'cand-1',
            profile_id: 'prof-1',
            created_at: '2026-12-08T12:00:00Z',
          },
          201,
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    const adaCard = getCardByName('Ada Lovelace');
    await user.click(within(adaCard).getByRole('button', { name: 'Add to Shortlist' }));

    expect(
      await within(adaCard).findByRole('button', { name: 'Remove from Shortlist' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Discover Verified Talent' })).toBeInTheDocument();
    expect(screen.queryByText('Employer Verified Candidate Passport')).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([reqUrl]) => String(reqUrl).includes('/passport/')),
    ).toBe(false);
  });

  it('keeps discovery filters, pagination, and candidate passport navigation functional alongside shortlist actions', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      requestedUrls.push(`${method} ${url}`);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
        return jsonResponse(candidate2Passport);
      }
      if (url.includes('/v1/employer/candidates/')) {
        if (url.includes('page=2')) {
          return jsonResponse(createSearchResponse([baseCandidates[1]], 2, 2, 2));
        }
        return jsonResponse(createSearchResponse(baseCandidates, 1, 2, 2));
      }
      if (url.endsWith('/v1/employer/shortlist/cand-1/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'sl-1',
            candidate_id: 'cand-1',
            profile_id: 'prof-1',
            created_at: '2026-12-08T12:00:00Z',
          },
          201,
        );
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderTalentDiscovery();
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    // Shortlist Ada on page 1, then filter & paginate to page 2
    const adaCard = getCardByName('Ada Lovelace');
    await user.click(within(adaCard).getByRole('button', { name: 'Add to Shortlist' }));
    expect(
      await within(adaCard).findByRole('button', { name: 'Remove from Shortlist' }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Keyword Search'), 'Katherine');
    await user.click(screen.getByRole('button', { name: 'Apply Filters' }));

    await waitFor(() =>
      expect(
        requestedUrls.some((entry) => entry.includes('/v1/employer/candidates/') && entry.includes('q=Katherine')),
      ).toBe(true),
    );

    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(
        requestedUrls.some(
          (entry) =>
            entry.includes('/v1/employer/candidates/') &&
            entry.includes('q=Katherine') &&
            entry.includes('page=2'),
        ),
      ).toBe(true),
    );

    const katherineCard = getCardByName('Katherine Johnson');
    await user.click(within(katherineCard).getByRole('button', { name: 'View Skill Passport' }));

    expect(await screen.findByText('Employer Verified Candidate Passport')).toBeInTheDocument();
    const backLink = screen.getByRole('link', { name: '← Back to Talent Discovery' });
    expect(backLink).toHaveAttribute('href', '/employer/talent?q=Katherine&page=2');

    await user.click(backLink);
    expect(await screen.findByRole('heading', { name: 'Discover Verified Talent' })).toBeInTheDocument();
    expect(screen.getByLabelText('Keyword Search')).toHaveValue('Katherine');
  });
});
