import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { CandidatePassport } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Candidate Skill Passport', () => {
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

  const populatedPassport: CandidatePassport = {
    profile: {
      id: 'prof-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      headline: 'Distributed Systems Engineer',
      bio: 'Designing resilient APIs and observable services.',
      location: 'London, UK',
      visibility: 'PUBLIC',
      years_of_experience: 6,
      availability_status: 'OPEN_TO_OPPORTUNITIES',
      github_url: 'https://github.com/adalovelace',
      linkedin_url: 'https://linkedin.com/in/adalovelace',
      portfolio_url: 'javascript:alert(1)',
    },
    summary: {
      total_skills: 3,
      verified_skills_count: 2,
      total_evidence_count: 3,
      self_reported_only_count: 1,
      passed_assessments_count: 2,
      pending_evaluations_count: 1,
    },
    verified_skills: [
      {
        skill: {
          id: 'skill-api',
          name: 'REST API Design',
          category: 'Backend',
          description: 'Designing HTTP APIs and status semantics.',
        },
        verification_status: 'VERIFIED',
        evidence_count: 2,
        best_percentage: 92,
        latest_verified_at: '2026-12-08T12:00:00Z',
        self_reported: {
          candidate_skill_id: 'cs-api',
          proficiency_level: 'ADVANCED',
          years_of_experience: '4',
        },
        evidence: [
          {
            id: 'ev-2',
            skill_id: 'skill-api',
            assessment_id: 'assess-2',
            assessment_title: 'Event-Driven Microservices Lab',
            assessment_difficulty: 'ADVANCED',
            submission_id: 'sub-2',
            attempt_id: 'att-2',
            attempt_number: 1,
            verification_source: 'ADMIN_EVALUATED',
            final_score: 46,
            total_max_points: 50,
            final_percentage: 92,
            passing_score: 70,
            submitted_at: '2026-12-08T10:30:00Z',
            verified_at: '2026-12-08T12:00:00Z',
          },
          {
            id: 'ev-1',
            skill_id: 'skill-api',
            assessment_id: 'assess-1',
            assessment_title: 'HTTP Fundamentals Quiz',
            assessment_difficulty: 'BEGINNER',
            submission_id: 'sub-1',
            attempt_id: 'att-1',
            attempt_number: 1,
            verification_source: 'AUTO_GRADED',
            final_score: 17,
            total_max_points: 20,
            final_percentage: 85,
            passing_score: 70,
            submitted_at: '2026-12-07T09:00:00Z',
            verified_at: '2026-12-07T09:00:00Z',
          },
        ],
      },
      {
        skill: {
          id: 'skill-sql',
          name: 'PostgreSQL Tuning',
          category: 'Databases',
          description: 'Indexing, query plans, and isolation.',
        },
        verification_status: 'VERIFIED',
        evidence_count: 1,
        best_percentage: 88,
        latest_verified_at: '2026-12-08T12:00:00Z',
        self_reported: null,
        evidence: [
          {
            id: 'ev-3',
            skill_id: 'skill-sql',
            assessment_id: 'assess-2',
            assessment_title: 'Event-Driven Microservices Lab',
            assessment_difficulty: 'ADVANCED',
            submission_id: 'sub-2',
            attempt_id: 'att-2',
            attempt_number: 1,
            verification_source: 'ADMIN_EVALUATED',
            final_score: 44,
            total_max_points: 50,
            final_percentage: 88,
            passing_score: 70,
            submitted_at: '2026-12-08T10:30:00Z',
            verified_at: '2026-12-08T12:00:00Z',
          },
        ],
      },
    ],
    self_reported_skills: [
      {
        id: 'cs-rust',
        skill: {
          id: 'skill-rust',
          name: 'Rust',
          category: 'Systems',
          description: 'Memory-safe systems programming.',
        },
        verification_status: 'SELF_REPORTED',
        proficiency_level: 'INTERMEDIATE',
        years_of_experience: '2',
        created_at: '2026-12-07T00:00:00Z',
        updated_at: '2026-12-07T00:00:00Z',
      },
    ],
    assessment_history: [
      {
        submission_id: 'sub-4',
        attempt_id: 'att-4',
        assessment_id: 'assess-4',
        assessment_title: 'Cloud Security Audit',
        attempt_number: 1,
        status: 'PENDING_EVALUATION',
        submitted_at: '2026-12-08T14:00:00Z',
        reviewed_at: null,
        final_score: null,
        total_max_points: 40,
        final_percentage: null,
        passing_score: 70,
        passed: null,
        skills: [{ id: 'skill-sec', name: 'AppSec', category: 'Security' }],
      },
      {
        submission_id: 'sub-3',
        attempt_id: 'att-3',
        assessment_id: 'assess-3',
        assessment_title: 'Kubernetes Troubleshooting',
        attempt_number: 1,
        status: 'EVALUATED',
        submitted_at: '2026-12-08T11:00:00Z',
        reviewed_at: '2026-12-08T11:30:00Z',
        final_score: 24,
        total_max_points: 50,
        final_percentage: 48,
        passing_score: 70,
        passed: false,
        skills: [{ id: 'skill-k8s', name: 'Kubernetes', category: 'Infrastructure' }],
      },
      {
        submission_id: 'sub-2',
        attempt_id: 'att-2',
        assessment_id: 'assess-2',
        assessment_title: 'Event-Driven Microservices Lab',
        attempt_number: 1,
        status: 'EVALUATED',
        submitted_at: '2026-12-08T10:30:00Z',
        reviewed_at: '2026-12-08T12:00:00Z',
        final_score: 46,
        total_max_points: 50,
        final_percentage: 92,
        passing_score: 70,
        passed: true,
        skills: [
          { id: 'skill-api', name: 'REST API Design', category: 'Backend' },
          { id: 'skill-sql', name: 'PostgreSQL Tuning', category: 'Databases' },
        ],
      },
    ],
  };

  const emptyPassport: CandidatePassport = {
    profile: {
      ...populatedPassport.profile,
      headline: '',
      bio: '',
      location: '',
      visibility: 'PRIVATE',
      years_of_experience: null,
      availability_status: 'NOT_AVAILABLE',
      github_url: '',
      linkedin_url: '',
      portfolio_url: '',
    },
    summary: {
      total_skills: 0,
      verified_skills_count: 0,
      total_evidence_count: 0,
      self_reported_only_count: 0,
      passed_assessments_count: 0,
      pending_evaluations_count: 0,
    },
    verified_skills: [],
    self_reported_skills: [],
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

  function renderPassportApp(initialEntries: string[] = ['/candidate/passport']) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  it('shows loading state while fetching the candidate passport', async () => {
    let resolvePassport!: (value: Response) => void;
    const passportPromise = new Promise<Response>((resolve) => {
      resolvePassport = resolve;
    });

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      if (url.endsWith('/v1/candidate/passport/')) {
        return passportPromise;
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderPassportApp();

    expect(await screen.findByText('Loading skill passport...')).toBeInTheDocument();

    resolvePassport(jsonResponse(populatedPassport));

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
  });

  it('renders header profile, summary metrics, verified skills with and without self-reported proficiency, multiple evidence records, self-reported skills, and assessment history', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      if (url.endsWith('/v1/candidate/passport/')) {
        return jsonResponse(populatedPassport);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderPassportApp();

    // Header details & safe external links
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText('Distributed Systems Engineer')).toBeInTheDocument();
    expect(screen.getByText('Designing resilient APIs and observable services.')).toBeInTheDocument();
    expect(screen.getByText('London, UK')).toBeInTheDocument();
    expect(screen.getByText('Open to Opportunities')).toBeInTheDocument();
    expect(screen.getByText('6 yrs experience')).toBeInTheDocument();
    expect(screen.getByText('Visibility: Public')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/adalovelace',
    );
    expect(screen.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
      'href',
      'https://linkedin.com/in/adalovelace',
    );
    // Unsafe javascript: URL must not be rendered as an anchor
    expect(screen.queryByRole('link', { name: 'Portfolio' })).not.toBeInTheDocument();

    // Summary metrics
    const summaryRegion = screen.getByRole('region', { name: 'Skill Passport summary metrics' });
    expect(within(summaryRegion).getByText('Verified Skills')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Evidence Records')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Self-Reported Only')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Passed Assessments')).toBeInTheDocument();
    expect(within(summaryRegion).getByText('Pending Evaluations')).toBeInTheDocument();

    // Verified Skill 1: multiple evidence records + self-reported proficiency
    const verifiedSection = screen.getByRole('region', { name: 'Verified Skills' });
    expect(within(verifiedSection).getByText('REST API Design')).toBeInTheDocument();
    expect(within(verifiedSection).getByText('2 supporting assessments')).toBeInTheDocument();
    expect(within(verifiedSection).getByText('Best score: 92%')).toBeInTheDocument();
    expect(within(verifiedSection).getByText(/Self-reported proficiency:/)).toHaveTextContent(
      'Self-reported proficiency: Advanced (4 yrs)',
    );
    expect(within(verifiedSection).getByText('HTTP Fundamentals Quiz')).toBeInTheDocument();
    expect(within(verifiedSection).getByText('Auto-Graded')).toBeInTheDocument();
    expect(within(verifiedSection).getByText('46 / 50 pts (92%)')).toBeInTheDocument();
    expect(within(verifiedSection).getByText('17 / 20 pts (85%)')).toBeInTheDocument();

    // Evidence toggle collapses and expands multiple evidence items cleanly
    const hideBtn = within(verifiedSection).getAllByRole('button', { name: 'Hide evidence' })[0];
    expect(hideBtn).toHaveAttribute('aria-expanded', 'true');
    await user.click(hideBtn);
    expect(
      within(verifiedSection).getByRole('button', { name: 'Show evidence (2)' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(within(verifiedSection).queryByText('HTTP Fundamentals Quiz')).not.toBeInTheDocument();
    await user.click(within(verifiedSection).getByRole('button', { name: 'Show evidence (2)' }));
    expect(within(verifiedSection).getByText('HTTP Fundamentals Quiz')).toBeInTheDocument();

    // Verified Skill 2: verified without self-reported proficiency
    expect(within(verifiedSection).getByText('PostgreSQL Tuning')).toBeInTheDocument();
    expect(
      within(verifiedSection).getByText('No self-reported proficiency declared.'),
    ).toBeInTheDocument();

    // Verification trust tiers legend
    expect(screen.getByText('Passed rubric or automated assessment')).toBeInTheDocument();
    expect(screen.getByText('Submitted assessment artifact under review')).toBeInTheDocument();
    expect(screen.getByText('Unverified candidate declaration')).toBeInTheDocument();

    // Self-reported unverified skill section
    const selfReportedSection = screen.getByRole('region', { name: 'Self-Reported Skills' });
    expect(within(selfReportedSection).getByText('Rust')).toBeInTheDocument();
    expect(within(selfReportedSection).getByText('Self-reported · Unverified')).toBeInTheDocument();
    expect(
      within(selfReportedSection).getByText('Declared proficiency: Intermediate'),
    ).toBeInTheDocument();

    // Assessment history section: pending, failed, passed
    const historySection = screen.getByRole('region', { name: 'Assessment History' });
    expect(within(historySection).getByText('Cloud Security Audit')).toBeInTheDocument();
    expect(within(historySection).getByText('Pending Evaluation')).toBeInTheDocument();
    expect(within(historySection).getByText('Awaiting evaluation')).toBeInTheDocument();

    expect(within(historySection).getByText('Kubernetes Troubleshooting')).toBeInTheDocument();
    expect(within(historySection).getByText('Not Passed')).toBeInTheDocument();
    expect(within(historySection).getByText('24 / 50 pts (48%)')).toBeInTheDocument();

    expect(within(historySection).getByText('Event-Driven Microservices Lab')).toBeInTheDocument();
    expect(within(historySection).getByText('Passed')).toBeInTheDocument();
    expect(within(historySection).getByText('46 / 50 pts (92%)')).toBeInTheDocument();
  });

  it('renders empty passport state with clear onboarding CTAs when there is no activity yet', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      if (url.endsWith('/v1/candidate/passport/')) {
        return jsonResponse(emptyPassport);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderPassportApp();

    expect(await screen.findByText('Your Skill Passport is empty')).toBeInTheDocument();
    expect(screen.getByText('Visibility: Private')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse Assessments' })).toHaveAttribute(
      'href',
      '/assessments',
    );
    expect(screen.getAllByRole('link', { name: 'Edit Candidate Profile' })[0]).toHaveAttribute(
      'href',
      '/candidate/profile',
    );
  });

  it('displays API error state and recovers when the user clicks Retry', async () => {
    const user = userEvent.setup();
    let passportAttempts = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      if (url.endsWith('/v1/candidate/passport/')) {
        passportAttempts += 1;
        if (passportAttempts === 1) {
          return jsonResponse({ detail: 'Passport service temporarily unavailable' }, 500);
        }
        return jsonResponse(populatedPassport);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderPassportApp();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Passport service temporarily unavailable');

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(passportAttempts).toBe(2);
  });

  it('navigates to /candidate/passport from CandidateDashboardPage, sidebar navigation, CandidateProfilePage, and completed AssessmentAttemptPage', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      if (url.endsWith('/v1/candidate/passport/')) {
        return jsonResponse(populatedPassport);
      }
      if (url.endsWith('/v1/candidate/profile/')) {
        return jsonResponse({
          id: 'prof-1',
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@skilltojob.dev',
          headline: 'Distributed Systems Engineer',
          bio: '',
          location: 'London, UK',
          visibility: 'PUBLIC',
          years_of_experience: 6,
          availability_status: 'OPEN_TO_OPPORTUNITIES',
          github_url: '',
          linkedin_url: '',
          portfolio_url: '',
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        });
      }
      if (
        url.endsWith('/v1/candidate/educations/') ||
        url.endsWith('/v1/candidate/experiences/') ||
        url.endsWith('/v1/candidate/skills/') ||
        url.endsWith('/v1/skills/') ||
        url.endsWith('/v1/candidate/certifications/')
      ) {
        return jsonResponse([]);
      }
      if (url.endsWith('/v1/assessments/assess-1/')) {
        return jsonResponse({
          id: 'assess-1',
          title: 'HTTP Fundamentals Quiz',
          description: 'Core HTTP mechanics.',
          instructions: 'Select the best answer.',
          difficulty: 'BEGINNER',
          duration_minutes: 30,
          passing_score: 70,
          status: 'PUBLISHED',
          skills: [{ id: 'skill-api', name: 'REST API Design', category: 'Backend' }],
          active_attempt_id: null,
          tasks: [
            {
              id: 'task-1',
              title: 'Status Codes',
              description: '',
              task_type: 'MULTIPLE_CHOICE',
              prompt: 'Pick 201 Created',
              order: 1,
              max_points: 20,
              options: [
                { id: 'opt-1', text: '201 Created', order: 1 },
                { id: 'opt-2', text: '404 Not Found', order: 2 },
              ],
              criteria: [],
            },
          ],
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        });
      }
      if (url.endsWith('/v1/attempts/att-1/')) {
        return jsonResponse({
          id: 'att-1',
          assessment: 'assess-1',
          assessment_title: 'HTTP Fundamentals Quiz',
          candidate: 'cand-1',
          attempt_number: 1,
          status: 'SUBMITTED',
          started_at: '2026-12-07T08:50:00Z',
          expires_at: '2026-12-07T09:20:00Z',
          submitted_at: '2026-12-07T09:00:00Z',
          duration_minutes: 30,
          passing_score: 70,
          responses: [
            {
              id: 'resp-1',
              task_id: 'task-1',
              response_text: '',
              selected_option_id: 'opt-1',
              updated_at: '2026-12-07T08:55:00Z',
            },
          ],
          submission: {
            id: 'sub-1',
            attempt_id: 'att-1',
            assessment_id: 'assess-1',
            candidate_id: 'cand-1',
            attempt_number: 1,
            status: 'AUTO_GRADED',
            submitted_at: '2026-12-07T09:00:00Z',
            passing_score: 70,
            objective_score: 20,
            objective_max_points: 20,
            objective_percentage: 100,
            manual_max_points: 0,
            total_max_points: 20,
            requires_manual_evaluation: false,
            pending_manual_tasks: 0,
            answered_tasks: 1,
            total_tasks: 1,
            manual_score: null,
            final_score: 20,
            final_percentage: 100,
            passed: true,
            reviewer_id: null,
            reviewed_at: null,
            overall_feedback: null,
            responses_snapshot: [],
          },
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    // 1. From CandidateDashboardPage + Sidebar link
    const dashboardRender = renderPassportApp(['/candidate/dashboard']);
    const sidebarLink = await screen.findByRole('link', { name: 'Skill Passport' });
    expect(sidebarLink).toHaveAttribute('href', '/candidate/passport');

    await user.click(await screen.findByRole('link', { name: 'View Skill Passport' }));
    expect(await screen.findByText('Candidate Skill Passport')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Skill Passport' })).toHaveAttribute(
        'aria-current',
        'page',
      ),
    );
    dashboardRender.unmount();

    // 2. From CandidateProfilePage
    const profileRender = renderPassportApp(['/candidate/profile']);
    const profilePassportLink = await screen.findByRole('link', { name: 'View Skill Passport' });
    await user.click(profilePassportLink);
    expect(await screen.findByText('Candidate Skill Passport')).toBeInTheDocument();
    profileRender.unmount();

    // 3. From completed AssessmentAttemptPage
    renderPassportApp(['/assessments/assess-1/attempt/att-1']);
    expect(await screen.findByText('Assessment submission recorded')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'View Skill Passport' }));
    expect(await screen.findByText('Candidate Skill Passport')).toBeInTheDocument();
  });

  it('blocks employer and admin users from /candidate/passport and redirects to /unauthorized', async () => {
    for (const role of ['EMPLOYER', 'ADMIN'] as const) {
      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) {
          return jsonResponse({
            ...candidateUser,
            id: `user-${role.toLowerCase()}`,
            email: `${role.toLowerCase()}@skilltojob.dev`,
            role,
          });
        }
        return jsonResponse({ detail: 'Forbidden' }, 403);
      });

      const rendered = renderPassportApp(['/candidate/passport']);
      expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
      expect(
        screen.getByText(
          `Your current role (${role}) does not have permission to view this page.`,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText('Candidate Skill Passport')).not.toBeInTheDocument();
      rendered.unmount();
    }
  });

  it('renders withheld result notices cleanly in assessment history when retakes remain open', async () => {
    const withheldPassport: CandidatePassport = {
      ...emptyPassport,
      summary: {
        ...emptyPassport.summary,
        pending_evaluations_count: 1,
      },
      assessment_history: [
        {
          submission_id: 'sub-wh-1',
          attempt_id: 'att-wh-1',
          assessment_id: 'assess-wh-1',
          assessment_title: 'TypeScript Generics Lab',
          attempt_number: 1,
          status: 'AUTO_GRADED',
          submitted_at: '2026-12-08T13:00:00Z',
          reviewed_at: null,
          final_score: null,
          total_max_points: 20,
          final_percentage: null,
          passing_score: 70,
          passed: null,
          results_disclosed: false,
          disclosure_status: 'WITHHELD_RETAKES_OPEN',
          attempts_remaining: 2,
          retake_window_closed: false,
          skills: [{ id: 'skill-ts', name: 'TypeScript', category: 'Frontend' }],
        },
        {
          submission_id: 'sub-wh-2',
          attempt_id: 'att-wh-2',
          assessment_id: 'assess-wh-2',
          assessment_title: 'System Design Review',
          attempt_number: 1,
          status: 'PENDING_EVALUATION',
          submitted_at: '2026-12-08T13:30:00Z',
          reviewed_at: null,
          final_score: null,
          total_max_points: 50,
          final_percentage: null,
          passing_score: 70,
          passed: null,
          results_disclosed: false,
          disclosure_status: 'PENDING_EVALUATION',
          attempts_remaining: 1,
          retake_window_closed: false,
          skills: [{ id: 'skill-arch', name: 'Architecture', category: 'Backend' }],
        },
      ],
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      if (url.endsWith('/v1/candidate/passport/')) return jsonResponse(withheldPassport);
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderPassportApp();

    const historySection = await screen.findByRole('region', { name: 'Assessment History' });
    expect(within(historySection).getByText('TypeScript Generics Lab')).toBeInTheDocument();
    expect(within(historySection).getByText('Results Withheld')).toBeInTheDocument();
    expect(
      within(historySection).getByText('Results withheld while retakes remain'),
    ).toBeInTheDocument();

    expect(within(historySection).getByText('System Design Review')).toBeInTheDocument();
    expect(within(historySection).getByText('Pending Evaluation')).toBeInTheDocument();
    expect(
      within(historySection).getByText('Awaiting evaluation · Retakes open'),
    ).toBeInTheDocument();
  });
});
