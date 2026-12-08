import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import { TalentSearchFilters } from '../components/TalentSearchFilters';
import type { EmployerCandidateSearchResponse } from '../types';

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

function LocationObserver() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <div>
      <span data-testid="filters-location">{`${location.pathname}${location.search}`}</span>
      <button type="button" onClick={() => navigate(-1)}>
        Browser Back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Browser Forward
      </button>
    </div>
  );
}

describe('TalentSearchFilters Accessibility, Search UX & Skill Catalog States', () => {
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

  const emptySearchResults: EmployerCandidateSearchResponse = {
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

  it('exposes accurate aria-expanded state on Advanced Filters and aria-pressed on skill and match-mode controls', async () => {
    const user = userEvent.setup();
    const onSkillsChange = vi.fn();
    const onSkillMatchChange = vi.fn();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { rerender } = render(
      <TalentSearchFilters
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedSkillIds={[]}
        onSkillsChange={onSkillsChange}
        skillMatch="all"
        onSkillMatchChange={onSkillMatchChange}
        availability=""
        onAvailabilityChange={vi.fn()}
        minExperience=""
        onMinExperienceChange={vi.fn()}
        difficulty=""
        onDifficultyChange={vi.fn()}
        onApplyFilters={vi.fn()}
        onResetFilters={vi.fn()}
        totalResults={0}
      />,
    );

    const toggleButton = screen.getByRole('button', { name: 'Advanced Filters' });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Availability Status')).not.toBeInTheDocument();

    await user.click(toggleButton);

    const hideButton = screen.getByRole('button', { name: 'Hide Advanced Filters' });
    expect(hideButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Availability Status')).toBeInTheDocument();

    const tsButton = await screen.findByRole('button', { name: /TypeScript/ });
    const apiButton = screen.getByRole('button', { name: /REST API Design/ });
    expect(tsButton).toHaveAttribute('aria-pressed', 'false');
    expect(apiButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(tsButton);
    expect(onSkillsChange).toHaveBeenCalledWith(['skill-ts']);

    // Re-render with selected skill so match mode controls appear
    rerender(
      <TalentSearchFilters
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedSkillIds={['skill-ts']}
        onSkillsChange={onSkillsChange}
        skillMatch="all"
        onSkillMatchChange={onSkillMatchChange}
        availability=""
        onAvailabilityChange={vi.fn()}
        minExperience=""
        onMinExperienceChange={vi.fn()}
        difficulty=""
        onDifficultyChange={vi.fn()}
        onApplyFilters={vi.fn()}
        onResetFilters={vi.fn()}
        totalResults={0}
      />,
    );

    expect(screen.getByRole('button', { name: /TypeScript/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /REST API Design/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    const matchGroup = screen.getByRole('group', { name: 'Skill match mode' });
    const allButton = within(matchGroup).getByRole('button', { name: 'ALL (AND)' });
    const anyButton = within(matchGroup).getByRole('button', { name: 'ANY (OR)' });
    expect(allButton).toHaveAttribute('aria-pressed', 'true');
    expect(anyButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(anyButton);
    expect(onSkillMatchChange).toHaveBeenCalledWith('any');

    // Rerender with skillMatch='any'
    rerender(
      <TalentSearchFilters
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedSkillIds={['skill-ts']}
        onSkillsChange={onSkillsChange}
        skillMatch="any"
        onSkillMatchChange={onSkillMatchChange}
        availability=""
        onAvailabilityChange={vi.fn()}
        minExperience=""
        onMinExperienceChange={vi.fn()}
        difficulty=""
        onDifficultyChange={vi.fn()}
        onApplyFilters={vi.fn()}
        onResetFilters={vi.fn()}
        totalResults={0}
      />,
    );

    expect(screen.getByRole('button', { name: 'ALL (AND)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'ANY (OR)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('handles skill catalog loading, error, retry, and empty states while keeping other filters usable', async () => {
    const user = userEvent.setup();
    const pendingCatalog = deferredResponse();
    let catalogAttempt = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/skills/')) {
        catalogAttempt += 1;
        if (catalogAttempt === 1) return pendingCatalog.promise;
        if (catalogAttempt === 2) return jsonResponse(skillsCatalog);
        return jsonResponse([]);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const onAvailabilityChange = vi.fn();

    render(
      <TalentSearchFilters
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedSkillIds={[]}
        onSkillsChange={vi.fn()}
        skillMatch="all"
        onSkillMatchChange={vi.fn()}
        availability=""
        onAvailabilityChange={onAvailabilityChange}
        minExperience=""
        onMinExperienceChange={vi.fn()}
        difficulty=""
        onDifficultyChange={vi.fn()}
        onApplyFilters={vi.fn()}
        onResetFilters={vi.fn()}
        totalResults={0}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Advanced Filters' }));
    expect(screen.getByText('Loading skills catalog...')).toBeInTheDocument();

    // Fail first catalog request -> shows alert + retry while other filters remain usable
    pendingCatalog.resolve(jsonResponse({ detail: 'Catalog service down' }, 500));
    expect(await screen.findByText('Catalog service down')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Availability Status'), 'ACTIVELY_LOOKING');
    expect(onAvailabilityChange).toHaveBeenCalledWith('ACTIVELY_LOOKING');

    // Retry succeeds and displays skills
    await user.click(screen.getByRole('button', { name: 'Retry loading skills' }));
    expect(await screen.findByRole('button', { name: /TypeScript/ })).toBeInTheDocument();
    expect(screen.queryByText('Catalog service down')).not.toBeInTheDocument();

    // Empty catalog state on separate mount does not stay stuck loading
    catalogAttempt = 2; // next call returns []
    const emptyRender = render(
      <TalentSearchFilters
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedSkillIds={[]}
        onSkillsChange={vi.fn()}
        skillMatch="all"
        onSkillMatchChange={vi.fn()}
        availability=""
        onAvailabilityChange={vi.fn()}
        minExperience=""
        onMinExperienceChange={vi.fn()}
        difficulty=""
        onDifficultyChange={vi.fn()}
        onApplyFilters={vi.fn()}
        onResetFilters={vi.fn()}
        totalResults={0}
      />,
    );

    const toggleButtons = screen.getAllByRole('button', { name: 'Advanced Filters' });
    await user.click(toggleButtons[toggleButtons.length - 1]);
    expect(
      await screen.findByText('No skills available in the catalog yet.'),
    ).toBeInTheDocument();
    emptyRender.unmount();
  });

  it('submits keyword search on Enter without duplicate requests and keeps advanced filters drawer open when active filters exist', async () => {
    const user = userEvent.setup();
    const candidateSearchUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        candidateSearchUrls.push(url);
        return jsonResponse(emptySearchResults);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/employer/talent?availability=ACTIVELY_LOOKING']}>
          <LocationObserver />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Discover Verified Talent' })).toBeInTheDocument();

    // Drawer opens automatically when advanced filters exist in URL
    expect(screen.getByRole('button', { name: 'Hide Advanced Filters' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByLabelText('Availability Status')).toHaveValue('ACTIVELY_LOOKING');

    candidateSearchUrls.length = 0;

    // Press Enter in Keyword Search -> submits search once and preserves availability filter
    const keywordInput = screen.getByLabelText('Keyword Search');
    await user.type(keywordInput, 'Katherine{Enter}');

    await waitFor(() => {
      expect(screen.getByTestId('filters-location').textContent).toContain('q=Katherine');
      expect(screen.getByTestId('filters-location').textContent).toContain(
        'availability=ACTIVELY_LOOKING',
      );
    });

    await waitFor(() => {
      expect(candidateSearchUrls).toHaveLength(1);
    });
    expect(candidateSearchUrls[0]).toContain('q=Katherine');
    expect(candidateSearchUrls[0]).toContain('availability=ACTIVELY_LOOKING');
  });

  it('preserves active advanced filter state and keeps the filter drawer open across browser Back/Forward navigation', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.endsWith('/v1/skills/')) return jsonResponse(skillsCatalog);
      if (url.includes('/v1/employer/candidates/')) {
        return jsonResponse(emptySearchResults);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/employer/talent']}>
          <LocationObserver />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Discover Verified Talent' })).toBeInTheDocument();

    // Open Advanced Filters drawer and pick availability filter
    await user.click(screen.getByRole('button', { name: 'Advanced Filters' }));
    await user.selectOptions(screen.getByLabelText('Availability Status'), 'ACTIVELY_LOOKING');

    await waitFor(() => {
      expect(screen.getByTestId('filters-location')).toHaveTextContent(
        '/employer/talent?availability=ACTIVELY_LOOKING',
      );
    });

    // Browser Back -> returns to /employer/talent without collapsing open drawer
    await user.click(screen.getByRole('button', { name: 'Browser Back' }));
    expect(screen.getByTestId('filters-location')).toHaveTextContent('/employer/talent');
    expect(screen.getByRole('button', { name: 'Hide Advanced Filters' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByLabelText('Availability Status')).toHaveValue('');

    // Browser Forward -> restores availability filter with drawer still open
    await user.click(screen.getByRole('button', { name: 'Browser Forward' }));
    expect(screen.getByTestId('filters-location')).toHaveTextContent(
      '/employer/talent?availability=ACTIVELY_LOOKING',
    );
    expect(screen.getByRole('button', { name: 'Hide Advanced Filters' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByLabelText('Availability Status')).toHaveValue('ACTIVELY_LOOKING');
  });
});
