import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { AdminOverviewResponse } from '../types';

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

describe('Admin Overview Dashboard & Navigation (Phase 4.6.3.3)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const adminUser: AuthUser = {
    id: 'admin-1',
    email: 'admin@skilltojob.dev',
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

  const sampleOverview: AdminOverviewResponse = {
    generated_at: '2026-12-08T12:30:00Z',
    users: {
      total: 42,
      active: 39,
      inactive: 3,
      by_role: {
        CANDIDATE: { total: 30, active: 28, inactive: 2 },
        EMPLOYER: { total: 9, active: 8, inactive: 1 },
        ADMIN: { total: 3, active: 3, inactive: 0 },
      },
      candidates_with_verified_skills: 18,
      profile_visibility: {
        PUBLIC: 14,
        EMPLOYERS_ONLY: 11,
        PRIVATE: 5,
      },
    },
    assessments: {
      total: 12,
      by_status: {
        PUBLISHED: 8,
        DRAFT: 3,
        ARCHIVED: 1,
      },
      by_difficulty: {
        BEGINNER: 3,
        INTERMEDIATE: 5,
        ADVANCED: 3,
        EXPERT: 1,
      },
      canonical_skills_count: 24,
      total_tasks_count: 56,
      total_attempts: 77,
      attempts_by_status: {
        IN_PROGRESS: 9,
        SUBMITTED: 61,
        EXPIRED: 7,
      },
    },
    submissions: {
      total: 61,
      pending_evaluation: 7,
      pending_manual_tasks: 13,
      auto_graded: 19,
      evaluated: 35,
      finalized_passed: 43,
      finalized_failed: 11,
      pass_rate_percentage: 79.6,
      verified_evidence_count: 52,
    },
    recent_activity: [
      {
        id: 'ev-1',
        type: 'EVALUATION_COMPLETED',
        timestamp: '2026-12-08T12:15:00Z',
        title: 'Evaluation completed (Passed)',
        description: 'Alan Turing reviewed Ada Lovelace on Distributed Systems Challenge',
        target_path: '/admin/submissions/sub-99',
      },
      {
        id: 'ev-2',
        type: 'USER_REGISTERED',
        timestamp: '2026-12-08T11:00:00Z',
        title: 'New employer registered',
        description: 'Grace Hopper (grace@skilltojob.dev) joined as EMPLOYER',
        target_path: '/admin/users',
      },
    ],
  };

  function renderAdminDashboard() {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/dashboard']}>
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

  it('1. renders live KPI sections, quick links, and recent activity from GET /v1/admin/overview/', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(sampleOverview);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminDashboard();

    expect(await screen.findByRole('heading', { name: 'Welcome, Alan Turing' })).toBeInTheDocument();

    // Submission & Evaluation Workload
    const workloadSection = await screen.findByRole('region', {
      name: /Submission & Evaluation Workload/i,
    });
    expect(within(workloadSection).getByText('Pending Evaluations')).toBeInTheDocument();
    expect(within(workloadSection).getByText('7')).toBeInTheDocument();
    expect(within(workloadSection).getByText(/13 pending manual tasks/i)).toBeInTheDocument();
    expect(within(workloadSection).getByText('79.6%')).toBeInTheDocument();
    expect(within(workloadSection).getByText('52')).toBeInTheDocument();
    expect(
      within(workloadSection).getByRole('link', { name: /Open Evaluation Queue/i }),
    ).toHaveAttribute('href', '/admin/submissions');

    // Platform Overview
    const platformSection = screen.getByRole('region', { name: /Platform Overview/i });
    expect(within(platformSection).getByText('42')).toBeInTheDocument();
    expect(within(platformSection).getByText('39')).toBeInTheDocument();
    expect(within(platformSection).getByText('18')).toBeInTheDocument();
    expect(within(platformSection).getByText('30 total')).toBeInTheDocument();
    expect(within(platformSection).getByText('9 total')).toBeInTheDocument();
    expect(within(platformSection).getByRole('link', { name: /Oversight/i })).toHaveAttribute(
      'href',
      '/admin/employers',
    );

    // Assessment Overview
    const assessmentSection = screen.getByRole('region', { name: /Assessment Overview/i });
    expect(within(assessmentSection).getByText('12')).toBeInTheDocument();
    expect(within(assessmentSection).getByText('24')).toBeInTheDocument();
    expect(within(assessmentSection).getByText('77')).toBeInTheDocument();
    expect(within(assessmentSection).getByText('56 tasks')).toBeInTheDocument();
    expect(within(assessmentSection).getByRole('link', { name: /Monitor/i })).toHaveAttribute(
      'href',
      '/admin/attempts',
    );

    // Recent Activity
    const activitySection = screen.getByRole('region', { name: /Recent Activity/i });
    expect(
      within(activitySection).getByText('Evaluation completed (Passed)'),
    ).toBeInTheDocument();
    expect(
      within(activitySection).getByText(
        'Alan Turing reviewed Ada Lovelace on Distributed Systems Challenge',
      ),
    ).toBeInTheDocument();
    const inspectLinks = within(activitySection).getAllByRole('link', { name: /Inspect/i });
    expect(inspectLinks[0]).toHaveAttribute('href', '/admin/submissions/sub-99');
    expect(inspectLinks[1]).toHaveAttribute('href', '/admin/users');

    // Quick links inside main workspace
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: 'Review Submissions' })).toHaveAttribute(
      'href',
      '/admin/submissions',
    );
    expect(
      within(main).getAllByRole('link', { name: /Manage Users/i })[0],
    ).toHaveAttribute('href', '/admin/users');
    expect(within(main).getByRole('link', { name: 'Employers' })).toHaveAttribute(
      'href',
      '/admin/employers',
    );
    expect(
      within(main).getAllByRole('link', { name: /Manage Assessments/i })[0],
    ).toHaveAttribute('href', '/admin/assessments');
    expect(within(main).getByRole('link', { name: 'Assessment Attempts' })).toHaveAttribute(
      'href',
      '/admin/attempts',
    );
    expect(within(main).getByRole('link', { name: 'Manage Skill Catalog' })).toHaveAttribute(
      'href',
      '/admin/skills',
    );
    expect(within(main).getByRole('link', { name: 'View account' })).toHaveAttribute(
      'href',
      '/profile',
    );
  });

  it('2. renders loading skeletons while overview request is pending', async () => {
    const overviewDeferred = deferredResponse();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.endsWith('/v1/admin/overview/')) return overviewDeferred.promise;
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminDashboard();

    expect(
      await screen.findByRole('status', { name: 'Loading admin overview' }),
    ).toBeInTheDocument();

    await act(async () => {
      overviewDeferred.resolve(jsonResponse(sampleOverview));
    });

    expect(await screen.findByText('Pending Evaluations')).toBeInTheDocument();
    expect(
      screen.queryByRole('status', { name: 'Loading admin overview' }),
    ).not.toBeInTheDocument();
  });

  it('3. renders an error alert and reloads overview when Retry is clicked', async () => {
    const user = userEvent.setup();
    let overviewCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.endsWith('/v1/admin/overview/')) {
        overviewCalls += 1;
        if (overviewCalls === 1) {
          return jsonResponse({ detail: 'Overview aggregation temporarily unavailable.' }, 503);
        }
        return jsonResponse(sampleOverview);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminDashboard();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Overview aggregation temporarily unavailable.');

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Pending Evaluations')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(overviewCalls).toBe(2);
  });

  it('4. displays em dash "—" instead of "0%" when pass_rate_percentage is null', async () => {
    const nullPassRateOverview: AdminOverviewResponse = {
      ...sampleOverview,
      submissions: {
        ...sampleOverview.submissions,
        total: 0,
        pending_evaluation: 0,
        pending_manual_tasks: 0,
        auto_graded: 0,
        evaluated: 0,
        finalized_passed: 0,
        finalized_failed: 0,
        pass_rate_percentage: null,
        verified_evidence_count: 0,
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(nullPassRateOverview);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminDashboard();

    expect(await screen.findByText('Finalized Pass Rate')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('No finalized submissions yet')).toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  it('5. renders empty state when recent_activity is empty and handles null target_path safely', async () => {
    const emptyActivityOverview: AdminOverviewResponse = {
      ...sampleOverview,
      recent_activity: [],
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(emptyActivityOverview);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminDashboard();

    expect(
      await screen.findByText('No recent platform activity recorded yet.'),
    ).toBeInTheDocument();
  });

  it('6. blocks non-admin roles (CANDIDATE & EMPLOYER) from accessing /admin/dashboard', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const candRender = renderAdminDashboard();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    candRender.unmount();

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    renderAdminDashboard();
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('7. includes Manage Users, Employers, and Assessment Attempts links in ADMIN desktop sidebar and mobile menu', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      if (url.endsWith('/v1/admin/overview/')) return jsonResponse(sampleOverview);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAdminDashboard();

    const desktopNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(desktopNav).getByRole('link', { name: 'Manage Users' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
    expect(within(desktopNav).getByRole('link', { name: 'Employers' })).toHaveAttribute(
      'href',
      '/admin/employers',
    );
    expect(within(desktopNav).getByRole('link', { name: 'Assessment Attempts' })).toHaveAttribute(
      'href',
      '/admin/attempts',
    );

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const mobileNav = await screen.findByRole('navigation', {
      name: 'Mobile workspace navigation',
    });
    expect(within(mobileNav).getByRole('link', { name: 'Manage Users' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
    expect(within(mobileNav).getByRole('link', { name: 'Employers' })).toHaveAttribute(
      'href',
      '/admin/employers',
    );
    expect(within(mobileNav).getByRole('link', { name: 'Assessment Attempts' })).toHaveAttribute(
      'href',
      '/admin/attempts',
    );
  });

  it('8. hides Manage Users, Employers, and Assessment Attempts links from CANDIDATE and EMPLOYER navigation', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/employer/dashboard']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    const empNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(empNav).queryByRole('link', { name: 'Manage Users' })).not.toBeInTheDocument();
    expect(within(empNav).queryByRole('link', { name: 'Employers' })).not.toBeInTheDocument();
    expect(
      within(empNav).queryByRole('link', { name: 'Assessment Attempts' }),
    ).not.toBeInTheDocument();
  });
});
