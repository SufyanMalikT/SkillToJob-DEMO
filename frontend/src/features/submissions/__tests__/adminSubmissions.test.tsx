import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { AdminSubmissionDetail, AdminSubmissionSummary } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Admin Submission Review Queue & Rubric Scoring', () => {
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

  const adminUser: AuthUser = {
    id: 'admin-1',
    email: 'admin@skilltojob.dev',
    first_name: 'Alan',
    last_name: 'Turing',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const pendingSummary: AdminSubmissionSummary = {
    id: 'sub-1',
    attempt_id: 'attempt-1',
    assessment_id: 'assess-1',
    assessment_title: 'Backend REST API Architecture',
    attempt_number: 1,
    candidate: {
      id: 'cand-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      full_name: 'Ada Lovelace',
      email: 'ada@skilltojob.dev',
    },
    status: 'PENDING_EVALUATION',
    submitted_at: '2026-12-08T10:00:00Z',
    passing_score: 70,
    objective_score: 20,
    objective_max_points: 20,
    objective_percentage: 100,
    manual_max_points: 30,
    total_max_points: 50,
    requires_manual_evaluation: true,
    pending_manual_tasks: 1,
    answered_tasks: 2,
    total_tasks: 2,
    manual_score: null,
    final_score: null,
    final_percentage: null,
    passed: null,
    reviewer_id: null,
    reviewed_at: null,
  };

  const evaluatedSummary: AdminSubmissionSummary = {
    ...pendingSummary,
    id: 'sub-2',
    assessment_title: 'TypeScript State Architecture',
    status: 'EVALUATED',
    manual_score: 25,
    final_score: 45,
    final_percentage: 90,
    passed: true,
    reviewer_id: 'admin-1',
    reviewed_at: '2026-12-08T11:00:00Z',
  };

  const pendingDetail: AdminSubmissionDetail = {
    ...pendingSummary,
    assessment: {
      id: 'assess-1',
      title: 'Backend REST API Architecture',
      difficulty: 'INTERMEDIATE',
      duration_minutes: 45,
      passing_score: 70,
      skills: [
        { id: 'skill-1', name: 'REST API Design', category: 'Backend' },
        { id: 'skill-2', name: 'PostgreSQL', category: 'Databases' },
      ],
    },
    overall_feedback: null,
    evaluation: null,
    verified_skills: [],
    unmatched_assessment_skills: [],
    responses_snapshot: [],
    tasks: [
      {
        task_id: 'task-1',
        task_title: 'HTTP Status Semantics',
        task_type: 'MULTIPLE_CHOICE',
        order: 1,
        max_points: 20,
        prompt: 'Select conflict code.',
        response_text: '',
        selected_option_id: 'opt-1',
        selected_option_text: '409 Conflict',
        is_answered: true,
        evaluation_status: 'AUTO_SCORED',
        score: 20,
        is_correct: true,
        criteria: [],
        manual_evaluation: null,
      },
      {
        task_id: 'task-2',
        task_title: 'Idempotency Strategy',
        task_type: 'PRACTICAL_TEXT',
        order: 2,
        max_points: 30,
        prompt: 'Describe idempotency key constraints.',
        response_text: 'Use a unique index on (client_id, idempotency_key) inside a transaction.',
        selected_option_id: '',
        selected_option_text: null,
        is_answered: true,
        evaluation_status: 'PENDING_EVALUATION',
        score: null,
        is_correct: null,
        criteria: [
          {
            id: 'crit-1',
            title: 'Unique Constraints',
            description: 'Enforces uniqueness at the database layer.',
            max_points: 15,
            order: 1,
          },
          {
            id: 'crit-2',
            title: 'Retry Recovery',
            description: 'Handles partial failure and replays safely.',
            max_points: 15,
            order: 2,
          },
        ],
        manual_evaluation: null,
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
  });

  it('blocks non-admin candidates from /admin/submissions', async () => {
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/submissions']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('displays pending and evaluated submissions in the review queue with filtering', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(adminUser);
      }
      if (url.includes('/v1/admin/submissions/')) {
        if (url.includes('status=EVALUATED')) {
          return jsonResponse({
            count: 1,
            next: null,
            previous: null,
            results: [evaluatedSummary],
          });
        }
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [pendingSummary],
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/submissions']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Backend REST API Architecture')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText(/ada@skilltojob\.dev/)).toBeInTheDocument();
    expect(screen.getByText('20/20 pts')).toBeInTheDocument();
    expect(screen.getByText('1 task')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Auto-Graded' }));
    expect(screen.getByRole('button', { name: 'Auto-Graded' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Evaluated' }));
    expect(await screen.findByText('TypeScript State Architecture')).toBeInTheDocument();
    expect(screen.getByText('Evaluated — Passed')).toBeInTheDocument();
  });

  it('validates rubric scoring, calculates live totals, finalizes evaluation, and renders verified skills', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/me/')) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith('/v1/admin/submissions/sub-1/') && method === 'GET') {
        return jsonResponse(pendingDetail);
      }
      if (url.endsWith('/v1/admin/submissions/sub-1/evaluate/') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          criterion_scores: Array<{ criterion_id: string; score: number }>;
          overall_feedback: string;
        };
        expect(body.criterion_scores).toHaveLength(2);
        expect(body.overall_feedback).toBe('Solid transaction boundary explanation.');

        const finalized: AdminSubmissionDetail = {
          ...pendingDetail,
          status: 'EVALUATED',
          manual_score: 25,
          final_score: 45,
          final_percentage: 90,
          passed: true,
          reviewer_id: 'admin-1',
          reviewed_at: '2026-12-08T12:00:00Z',
          overall_feedback: body.overall_feedback,
          verified_skills: [{ id: 'skill-1', name: 'REST API Design', category: 'Backend' }],
          unmatched_assessment_skills: [
            { id: 'skill-2', name: 'PostgreSQL', category: 'Databases' },
          ],
          evaluation: {
            id: 'eval-1',
            submission_id: 'sub-1',
            attempt_id: 'attempt-1',
            candidate_id: 'cand-1',
            reviewer_id: 'admin-1',
            reviewer_name: 'Alan Turing',
            reviewer_email: 'admin@skilltojob.dev',
            reviewed_at: '2026-12-08T12:00:00Z',
            overall_feedback: body.overall_feedback,
            objective_score: 20,
            total_manual_score: 25,
            final_score: 45,
            total_max_points: 50,
            final_percentage: 90,
            passing_score: 70,
            passed: true,
            verified_skill_ids: ['skill-1'],
            unmatched_assessment_skill_ids: ['skill-2'],
            task_evaluations: [
              {
                task_id: 'task-2',
                task_title: 'Idempotency Strategy',
                task_type: 'PRACTICAL_TEXT',
                max_points: 30,
                raw_criterion_score: 25,
                task_score: 25,
                capped_at_max_points: false,
                criterion_scores: [
                  {
                    criterion_id: 'crit-1',
                    criterion_title: 'Unique Constraints',
                    max_points: 15,
                    score: 13,
                  },
                  {
                    criterion_id: 'crit-2',
                    criterion_title: 'Retry Recovery',
                    max_points: 15,
                    score: 12,
                  },
                ],
              },
            ],
          },
          tasks: [
            pendingDetail.tasks[0],
            {
              ...pendingDetail.tasks[1],
              manual_evaluation: {
                task_id: 'task-2',
                task_title: 'Idempotency Strategy',
                task_type: 'PRACTICAL_TEXT',
                max_points: 30,
                raw_criterion_score: 25,
                task_score: 25,
                capped_at_max_points: false,
                criterion_scores: [
                  {
                    criterion_id: 'crit-1',
                    criterion_title: 'Unique Constraints',
                    max_points: 15,
                    score: 13,
                  },
                  {
                    criterion_id: 'crit-2',
                    criterion_title: 'Retry Recovery',
                    max_points: 15,
                    score: 12,
                  },
                ],
              },
            },
          ],
        };
        return jsonResponse(finalized);
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/submissions/sub-1']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Backend REST API Architecture')).toBeInTheDocument();
    expect(
      screen.getByText('Use a unique index on (client_id, idempotency_key) inside a transaction.'),
    ).toBeInTheDocument();

    // Attempt finalizing without scoring criteria -> validation alert
    await user.click(screen.getByRole('button', { name: 'Finalize Evaluation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Please enter a score for "Unique Constraints"/,
    );

    // Score criteria and enter overall feedback
    await user.type(screen.getByLabelText('Score for Unique Constraints'), '13');
    await user.type(screen.getByLabelText('Score for Retry Recovery'), '12');
    await user.type(
      screen.getByLabelText('Overall Feedback'),
      'Solid transaction boundary explanation.',
    );

    expect(screen.getByTestId('detail-manual-score')).toHaveTextContent('25 / 30 pts');
    expect(screen.getByTestId('detail-final-score')).toHaveTextContent('45 / 50 pts');
    expect(screen.getByTestId('detail-final-percentage')).toHaveTextContent('90%');

    // Open confirm dialog and confirm
    await user.click(screen.getByRole('button', { name: 'Finalize Evaluation' }));
    expect(screen.getByText('Finalize submission evaluation?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Finalization' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Evaluation finalized and recorded/);
    });

    expect(screen.getByText('Passed (70% required)')).toBeInTheDocument();
    expect(screen.getByText('REST API Design — Verified')).toBeInTheDocument();
    expect(
      screen.getByText(/Assessment skills not present in candidate's profile/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Score for Unique Constraints')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Finalize Evaluation' })).not.toBeInTheDocument();
  });
});
