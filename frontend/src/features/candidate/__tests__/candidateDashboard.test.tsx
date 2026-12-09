import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthContext';
import { CandidateDashboardPage } from '../../auth/pages/CandidateDashboardPage';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { CandidatePassport } from '../../passport/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('CandidateDashboardPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const candidateUser: AuthUser = {
    id: 'cand-1',
    email: 'ada@skilltojob.dev',
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const samplePassport: CandidatePassport = {
    profile: {
      id: 'prof-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      headline: 'Backend Systems Engineer',
      bio: 'Building resilient distributed APIs.',
      location: 'London, UK',
      visibility: 'EMPLOYERS_ONLY',
      availability_status: 'ACTIVELY_LOOKING',
      years_of_experience: 5,
      github_url: 'https://github.com/adalovelace',
      linkedin_url: '',
      portfolio_url: '',
    },
    summary: {
      total_skills: 2,
      verified_skills_count: 1,
      self_reported_only_count: 1,
      total_evidence_count: 1,
      passed_assessments_count: 1,
      pending_evaluations_count: 1,
    },
    verified_skills: [
      {
        skill: {
          id: 'skill-py',
          name: 'Python APIs',
          category: 'Backend',
          description: 'REST APIs',
        },
        verification_status: 'VERIFIED',
        self_reported: null,
        evidence_count: 1,
        latest_verified_at: '2026-12-08T10:00:00Z',
        best_percentage: 94,
        evidence: [],
      },
    ],
    self_reported_skills: [
      {
        id: 'sr-1',
        skill: {
          id: 'skill-rs',
          name: 'Rust',
          category: 'Systems',
          description: 'Systems programming',
        },
        verification_status: 'SELF_REPORTED',
        proficiency_level: 'INTERMEDIATE',
        years_of_experience: '2',
        created_at: '2026-12-07T00:00:00Z',
        updated_at: '2026-12-07T00:00:00Z',
      },
    ],
    assessment_history: [],
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTokens();
  });

  function renderDashboard() {
    return render(
      <AuthProvider>
        <MemoryRouter>
          <CandidateDashboardPage />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  it('displays live profile status, verified vs self-reported skills, next actions, and available assessments', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      if (url.endsWith('/v1/candidate/passport/')) {
        return jsonResponse(samplePassport);
      }
      if (url.includes('/v1/assessments/')) {
        return jsonResponse({
          count: 2,
          next: null,
          previous: null,
          results: [
            {
              id: 'assess-1',
              title: 'Distributed Queue Lab',
              slug: 'distributed-queue-lab',
              description: 'Queue reliability challenge',
              skills: [{ id: 'skill-py', name: 'Python APIs', category: 'Backend' }],
              difficulty: 'INTERMEDIATE',
              duration_minutes: 45,
              max_attempts: 2,
              passing_score: 75,
              status: 'PUBLISHED',
              task_count: 3,
              attempts_used: 1,
              active_attempt_id: 'attempt-active-1',
              published_at: '2026-12-08T00:00:00Z',
            },
          ],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderDashboard();

    expect(await screen.findByText('Employers Only')).toBeInTheDocument();
    expect(screen.getByText('4/4 profile checks')).toBeInTheDocument();

    const readinessRegion = screen.getByRole('region', { name: 'Candidate readiness summary' });
    expect(within(readinessRegion).getByText('1 passed assessment')).toBeInTheDocument();
    expect(within(readinessRegion).getByText('1 evaluation pending')).toBeInTheDocument();
    expect(within(readinessRegion).getByText('1 attempt currently in progress')).toBeInTheDocument();

    expect(screen.getByText('Python APIs')).toBeInTheDocument();
    expect(screen.getByText('94%')).toBeInTheDocument();
    expect(screen.getByText('Rust')).toBeInTheDocument();
    expect(screen.getByText('Distributed Queue Lab')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resume Assessment' })).toHaveAttribute(
      'href',
      '/assessments/assess-1',
    );
  });

  it('degrades gracefully when supplemental workspace endpoints fail without showing blocking errors', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      return jsonResponse({ detail: 'Unavailable' }, 503);
    });

    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Skill Passport' })).toHaveAttribute(
      'href',
      '/candidate/passport',
    );
    expect(screen.getByRole('link', { name: 'Manage Candidate Profile' })).toHaveAttribute(
      'href',
      '/candidate/profile',
    );
    expect(screen.getByRole('link', { name: 'Browse Assessments' })).toHaveAttribute(
      'href',
      '/assessments',
    );
  });
});
