import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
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

function deferredResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function RouterTestHarness() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div data-testid="router-test-harness">
      <span data-testid="current-location">{`${location.pathname}${location.search}`}</span>
      <button type="button" onClick={() => navigate(-1)}>
        Browser Back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Browser Forward
      </button>
      <button type="button" onClick={() => navigate('/employer/candidates/cand-2/passport')}>
        Go To Candidate 2
      </button>
      <button
        type="button"
        onClick={() =>
          navigate('/employer/candidates/cand-2/passport', {
            state: { fromPath: '/employer/shortlist', fromSearch: '?page=2' },
          })
        }
      >
        Go To Candidate 2 From Shortlist
      </button>
      <button type="button" onClick={() => navigate('/employer/candidates/missing-cand/passport')}>
        Go To Missing Candidate
      </button>
      <button type="button" onClick={() => navigate('/employer/candidates/err-cand/passport')}>
        Go To Error Candidate
      </button>
    </div>
  );
}

describe('Phase 4.5.3 Navigation & State Reliability', () => {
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

  const candidateAda: EmployerCandidate = {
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
  };

  const candidateKatherine: EmployerCandidate = {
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
  };

  function makePassport(overrides: {
    candidateId: string;
    profileId: string;
    firstName: string;
    lastName: string;
    headline: string;
  }): EmployerCandidatePassport {
    return {
      profile: {
        id: overrides.profileId,
        candidate_id: overrides.candidateId,
        first_name: overrides.firstName,
        last_name: overrides.lastName,
        headline: overrides.headline,
        bio: `Bio for ${overrides.firstName}`,
        location: 'Remote',
        visibility: 'PUBLIC',
        availability_status: 'OPEN_TO_OPPORTUNITIES',
        years_of_experience: 6,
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
    };
  }

  const passportCand1 = makePassport({
    candidateId: 'cand-1',
    profileId: 'prof-1',
    firstName: 'Ada',
    lastName: 'Lovelace',
    headline: 'Distributed Systems Engineer',
  });

  const passportCand2 = makePassport({
    candidateId: 'cand-2',
    profileId: 'prof-2',
    firstName: 'Katherine',
    lastName: 'Johnson',
    headline: 'Staff Platform Engineer',
  });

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

  function renderWithHarness(initialEntries: string[]) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <RouterTestHarness />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  describe('1. Talent Discovery out-of-range pagination normalization', () => {
    it('normalizes an out-of-range page to total_pages while preserving filters and avoiding fetch loops', async () => {
      const candidateRequestUrls: string[] = [];

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
        if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
        if (url.includes('/v1/employer/candidates/')) {
          candidateRequestUrls.push(url);
          if (url.includes('page=99')) {
            const emptyOutOfRange: EmployerCandidateSearchResponse = {
              count: 15,
              page: 99,
              page_size: 10,
              total_pages: 2,
              results: [],
            };
            return jsonResponse(emptyOutOfRange);
          }
          const page2Response: EmployerCandidateSearchResponse = {
            count: 15,
            page: 2,
            page_size: 10,
            total_pages: 2,
            results: [candidateKatherine],
          };
          return jsonResponse(page2Response);
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      });

      renderWithHarness([
        '/employer/talent?q=Katherine&skills=skill-ts&availability=ACTIVELY_LOOKING&page=99',
      ]);

      expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
      expect(screen.getByText('Page 2 of 2 (15 total candidates)')).toBeInTheDocument();

      const currentUrl = new URL(
        screen.getByTestId('current-location').textContent ?? '',
        'https://example.test',
      );
      expect(currentUrl.pathname).toBe('/employer/talent');
      expect(currentUrl.searchParams.get('q')).toBe('Katherine');
      expect(currentUrl.searchParams.get('skills')).toBe('skill-ts');
      expect(currentUrl.searchParams.get('availability')).toBe('ACTIVELY_LOOKING');
      expect(currentUrl.searchParams.get('page')).toBe('2');

      expect(screen.getByLabelText('Keyword Search')).toHaveValue('Katherine');
      expect(candidateRequestUrls).toHaveLength(2);
      expect(candidateRequestUrls[0]).toContain('page=99');
      expect(candidateRequestUrls[1]).toContain('page=2');
    });

    it('drops page parameter when total_pages is 1 and filters remain preserved', async () => {
      const candidateRequestUrls: string[] = [];

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
        if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
        if (url.includes('/v1/employer/candidates/')) {
          candidateRequestUrls.push(url);
          if (url.includes('page=8')) {
            return jsonResponse({
              count: 1,
              page: 8,
              page_size: 10,
              total_pages: 1,
              results: [],
            });
          }
          return jsonResponse({
            count: 1,
            page: 1,
            page_size: 10,
            total_pages: 1,
            results: [candidateAda],
          });
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      });

      renderWithHarness(['/employer/talent?q=Ada&page=8']);

      expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
      expect(screen.getByTestId('current-location')).toHaveTextContent('/employer/talent?q=Ada');
      expect(candidateRequestUrls).toHaveLength(2);
    });

    it('handles an empty dataset safely without producing page=0 or redirect loops', async () => {
      const candidateRequestUrls: string[] = [];

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
        if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
        if (url.includes('/v1/employer/candidates/')) {
          candidateRequestUrls.push(url);
          return jsonResponse({
            count: 0,
            page: 1,
            page_size: 10,
            total_pages: 0,
            results: [],
          });
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      });

      renderWithHarness(['/employer/talent?page=5']);

      expect(await screen.findByRole('heading', { name: 'No candidates found' })).toBeInTheDocument();
      expect(screen.getByTestId('current-location')).toHaveTextContent('/employer/talent');
      expect(screen.getByTestId('current-location').textContent).not.toContain('page=0');
      expect(candidateRequestUrls).toHaveLength(2);
    });
  });

  describe('2. Candidate Skill Passport route parameter state reset', () => {
    it('immediately resets displayed state when candidateId changes and discards delayed previous responses', async () => {
      const user = userEvent.setup();
      const cand1Deferred = deferredResponse();
      const cand2Deferred = deferredResponse();
      let cand1Calls = 0;
      let cand2Calls = 0;

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
        if (url.includes('/v1/employer/candidates/cand-1/passport/')) {
          cand1Calls += 1;
          if (cand1Calls === 1) {
            return jsonResponse(passportCand1);
          }
          return cand1Deferred.promise;
        }
        if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
          cand2Calls += 1;
          if (cand2Calls === 1) {
            return cand2Deferred.promise;
          }
          return jsonResponse(passportCand2);
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      });

      renderWithHarness(['/employer/candidates/cand-1/passport']);

      expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

      // Navigate while mounted from cand-1 -> cand-2 (cand-2 is still pending)
      await user.click(screen.getByRole('button', { name: 'Go To Candidate 2' }));

      // Stale cand-1 data is cleared immediately and loading indicator appears
      expect(
        screen.getByRole('status', { name: 'Loading candidate skill passport' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument();

      // Resolve cand-2 first, then ensure stale cand-1 cannot overwrite
      await act(async () => {
        cand2Deferred.resolve(jsonResponse(passportCand2));
      });
      expect(
        await screen.findByRole('heading', { name: 'Katherine Johnson' }),
      ).toBeInTheDocument();

      // Navigate back to cand-1 (pending delayed response), then forward to cand-2 again
      await user.click(screen.getByRole('button', { name: 'Browser Back' }));
      expect(
        screen.getByRole('status', { name: 'Loading candidate skill passport' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Katherine Johnson' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Browser Forward' }));
      expect(
        await screen.findByRole('heading', { name: 'Katherine Johnson' }),
      ).toBeInTheDocument();

      // Now delayed cand-1 response arrives after route moved back to cand-2 -> must be ignored
      await act(async () => {
        cand1Deferred.resolve(jsonResponse(passportCand1));
      });
      expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument();
    });

    it('resets error and 404 states across route parameter changes and preserves return context', async () => {
      const user = userEvent.setup();

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
        if (url.includes('/v1/employer/candidates/missing-cand/passport/')) {
          return jsonResponse({ detail: 'Candidate not found.' }, 404);
        }
        if (url.includes('/v1/employer/candidates/err-cand/passport/')) {
          return jsonResponse({ detail: 'Gateway failure' }, 500);
        }
        if (url.includes('/v1/employer/candidates/cand-2/passport/')) {
          return jsonResponse(passportCand2);
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      });

      renderWithHarness(['/employer/candidates/missing-cand/passport']);

      expect(
        await screen.findByRole('heading', { name: 'Candidate Profile Unavailable' }),
      ).toBeInTheDocument();

      // Transition from 404 -> 500 error candidate
      await user.click(screen.getByRole('button', { name: 'Go To Error Candidate' }));
      expect(await screen.findByText('Gateway failure')).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Candidate Profile Unavailable' }),
      ).not.toBeInTheDocument();

      // Transition from 500 error -> loaded cand-2 with shortlist return context
      await user.click(screen.getByRole('button', { name: 'Go To Candidate 2 From Shortlist' }));
      expect(
        await screen.findByRole('heading', { name: 'Katherine Johnson' }),
      ).toBeInTheDocument();
      expect(screen.queryByText('Gateway failure')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: '← Back to Shortlist' })).toHaveAttribute(
        'href',
        '/employer/shortlist?page=2',
      );
    });
  });

  describe('3. Talent Discovery browser back/forward navigation & stale response guards', () => {
    it('shows loading state on browser Back/Forward, keeps filter inputs/results in sync with URL, and ignores stale responses', async () => {
      const user = userEvent.setup();

      const unfilteredInitial: EmployerCandidateSearchResponse = {
        count: 2,
        page: 1,
        page_size: 10,
        total_pages: 1,
        results: [candidateAda, candidateKatherine],
      };

      const filteredKatherine: EmployerCandidateSearchResponse = {
        count: 1,
        page: 1,
        page_size: 10,
        total_pages: 1,
        results: [candidateKatherine],
      };

      let backResponseDeferred = deferredResponse();
      let forwardResponseDeferred = deferredResponse();
      let phase: 'initial' | 'filtered' | 'back' | 'forward' = 'initial';

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
        if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
        if (url.includes('/v1/employer/candidates/')) {
          if (phase === 'initial') {
            return jsonResponse(unfilteredInitial);
          }
          if (phase === 'filtered') {
            return jsonResponse(filteredKatherine);
          }
          if (phase === 'back') {
            return backResponseDeferred.promise;
          }
          return forwardResponseDeferred.promise;
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      });

      renderWithHarness(['/employer/talent']);

      // Initial unfiltered results loaded
      expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();

      // Apply keyword filter -> navigates to /employer/talent?q=Katherine
      phase = 'filtered';
      await user.type(screen.getByLabelText('Keyword Search'), 'Katherine');
      await user.click(screen.getByRole('button', { name: 'Apply Filters' }));

      await waitFor(() =>
        expect(screen.getByTestId('current-location')).toHaveTextContent(
          '/employer/talent?q=Katherine',
        ),
      );
      expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument();

      // Simulate Browser Back -> URL returns to /employer/talent while response is pending
      phase = 'back';
      backResponseDeferred = deferredResponse();
      await user.click(screen.getByRole('button', { name: 'Browser Back' }));

      expect(screen.getByTestId('current-location')).toHaveTextContent('/employer/talent');
      expect(screen.getByLabelText('Keyword Search')).toHaveValue('');
      expect(
        screen.getByRole('status', { name: 'Loading talent discovery results' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Katherine Johnson' })).not.toBeInTheDocument();

      // Before Back resolves, press Browser Forward -> URL returns to ?q=Katherine
      phase = 'forward';
      forwardResponseDeferred = deferredResponse();
      await user.click(screen.getByRole('button', { name: 'Browser Forward' }));

      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/employer/talent?q=Katherine',
      );
      expect(screen.getByLabelText('Keyword Search')).toHaveValue('Katherine');
      expect(
        screen.getByRole('status', { name: 'Loading talent discovery results' }),
      ).toBeInTheDocument();

      // Resolve Forward first, then resolve delayed Back response -> stale Back response must NOT overwrite Forward results
      await act(async () => {
        forwardResponseDeferred.resolve(jsonResponse(filteredKatherine));
      });
      expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument();

      await act(async () => {
        backResponseDeferred.resolve(jsonResponse(unfilteredInitial));
      });
      expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument();

      // Now press Browser Back cleanly and resolve -> unfiltered results & empty search input render
      phase = 'back';
      backResponseDeferred = deferredResponse();
      await user.click(screen.getByRole('button', { name: 'Browser Back' }));
      expect(
        screen.getByRole('status', { name: 'Loading talent discovery results' }),
      ).toBeInTheDocument();

      await act(async () => {
        backResponseDeferred.resolve(jsonResponse(unfilteredInitial));
      });
      expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
      expect(screen.getByLabelText('Keyword Search')).toHaveValue('');
    });
  });
});
