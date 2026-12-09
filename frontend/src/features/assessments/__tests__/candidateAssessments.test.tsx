import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTokens } from '../../auth/tokenStorage';
import { AssessmentAttemptPage } from '../pages/AssessmentAttemptPage';
import { AssessmentDetailPage } from '../pages/AssessmentDetailPage';
import { AssessmentDiscoveryPage } from '../pages/AssessmentDiscoveryPage';
import type {
  AssessmentAttempt,
  CandidateAssessmentDetail,
  CandidateAssessmentSummary,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Candidate Assessment Flows', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const assessmentSummary: CandidateAssessmentSummary = {
    id: 'assess-1',
    title: 'Backend API Architecture',
    slug: 'backend-api-architecture',
    description: 'Demonstrate REST pagination and transactional integrity.',
    skills: [{ id: 'skill-1', name: 'Python', category: 'Backend' }],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 3,
    passing_score: 75,
    status: 'PUBLISHED',
    task_count: 2,
    attempts_used: 0,
    active_attempt_id: null,
    published_at: '2026-12-07T00:00:00Z',
  };

  const protectedTasks = [
    {
      id: 'task-1',
      title: 'HTTP Status Selection',
      prompt: 'Which status code confirms resource creation?',
      task_type: 'MULTIPLE_CHOICE' as const,
      order: 1,
      points: 20,
      options: [
        { id: 'opt-200', text: '200 OK' },
        { id: 'opt-201', text: '201 Created' },
      ],
      criteria: [],
    },
    {
      id: 'task-2',
      title: 'Query Optimization',
      prompt: 'Describe how to eliminate N+1 queries in DRF ViewSets.',
      task_type: 'PRACTICAL_TEXT' as const,
      order: 2,
      points: 30,
      options: [],
      criteria: [
        {
          id: 'crit-1',
          title: 'ORM Eager Loading',
          description: 'Explains select_related and prefetch_related.',
          max_points: 15,
          order: 1,
        },
      ],
    },
  ];

  const assessmentDetail: CandidateAssessmentDetail = {
    ...assessmentSummary,
    instructions: 'Complete all practical and multiple choice tasks carefully.',
  };

  const activeAttempt: AssessmentAttempt = {
    id: 'attempt-1',
    assessment: 'assess-1',
    assessment_title: 'Backend API Architecture',
    candidate: 'cand-1',
    attempt_number: 1,
    status: 'IN_PROGRESS',
    started_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
    responses: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('discovers published assessments, supports search and filters, and handles empty/error states', async () => {
    const user = userEvent.setup();
    let failNext = true;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/v1/skills/')) {
        return jsonResponse([
          { id: 'skill-1', name: 'Python', category: 'Backend', description: '' },
        ]);
      }
      if (url.includes('/v1/assessments/')) {
        if (failNext) {
          return jsonResponse({ detail: 'Service unavailable' }, 503);
        }
        if (url.includes('search=Nonexistent')) {
          return jsonResponse({ count: 0, next: null, previous: null, results: [] });
        }
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [assessmentSummary],
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter>
        <AssessmentDiscoveryPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
    failNext = false;

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Backend API Architecture')).toBeInTheDocument();
    expect(screen.getByText('45 min')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Difficulty'), 'INTERMEDIATE');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('difficulty=INTERMEDIATE'),
        expect.anything(),
      );
    });

    await user.type(screen.getByLabelText('Search assessments'), 'Nonexistent');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No assessments found')).toBeInTheDocument();
  });

  it('renders assessment detail and starts a new attempt', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-1/') && method === 'GET') {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/assessments/assess-1/start/') && method === 'POST') {
        return jsonResponse(activeAttempt, 201);
      }
      if (url.endsWith('/v1/attempts/attempt-1/') && method === 'GET') {
        return jsonResponse(activeAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-1/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Backend API Architecture')).toBeInTheDocument();
    expect(screen.getByText(/Complete all practical/)).toBeInTheDocument();
    expect(screen.getByText('2 total tasks')).toBeInTheDocument();
    expect(screen.queryByText('Which status code confirms resource creation?')).not.toBeInTheDocument();
    expect(screen.queryByText('ORM Eager Loading')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start Assessment' }));

    expect(await screen.findByText('Attempt #1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'HTTP Status Selection' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '201 Created' })).toBeInTheDocument();
  });

  it('saves MCQ and practical responses, navigates tasks, and confirms exiting an active attempt', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-1/') && method === 'GET') {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/') && method === 'GET') {
        return jsonResponse(activeAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-1/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-1/responses/') && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as {
          task_id: string;
          response_text?: string;
          selected_option_id?: string;
        };
        return jsonResponse({
          id: `resp-${body.task_id}`,
          attempt: 'attempt-1',
          task_id: body.task_id,
          response_text: body.response_text ?? '',
          selected_option_id: body.selected_option_id ?? '',
          last_saved_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id" element={<div>Detail destination</div>} />
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'HTTP Status Selection' }),
    ).toBeInTheDocument();

    // Select MCQ option and save progress
    await user.click(screen.getByRole('radio', { name: '201 Created' }));
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Progress saved for "HTTP Status Selection".',
    );

    // Move to Task 2, type practical response, save progress
    await user.click(screen.getByRole('button', { name: 'Next Task' }));
    expect(screen.getByRole('heading', { name: 'Query Optimization' })).toBeInTheDocument();

    await user.type(
      screen.getByLabelText('Practical Response'),
      'Use prefetch_related for nested skills and criteria.',
    );
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Progress saved for "Query Optimization".',
    );

    // Click Exit Attempt -> opens confirmation dialog
    await user.click(screen.getByRole('button', { name: 'Exit Attempt' }));
    expect(screen.getByText('Leave active assessment attempt?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Leave Attempt' }));
    expect(await screen.findByText('Detail destination')).toBeInTheDocument();
  });

  it('disables inputs and displays read-only alert when attempt has expired', async () => {
    const expiredAttempt: AssessmentAttempt = {
      ...activeAttempt,
      status: 'EXPIRED',
      expires_at: new Date(Date.now() - 60 * 1000).toISOString(),
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/')) {
        return jsonResponse(expiredAttempt);
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('This attempt timer has expired');
    expect(screen.getByText('Attempt Closed (Read-Only)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save Progress' })).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([callUrl]) => String(callUrl).endsWith('/v1/attempts/attempt-1/tasks/')),
    ).toBe(false);
  });

  it('derives timer from server expires_at without resetting and transitions cleanly when save rejects as expired', async () => {
    const user = userEvent.setup();
    const tenMinutesLeftAttempt: AssessmentAttempt = {
      ...activeAttempt,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };
    const expiredCopy: AssessmentAttempt = {
      ...tenMinutesLeftAttempt,
      status: 'EXPIRED',
    };
    let attemptExpiredOnServer = false;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-1/') && method === 'GET') {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/') && method === 'GET') {
        return jsonResponse(attemptExpiredOnServer ? expiredCopy : tenMinutesLeftAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-1/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-1/responses/') && method === 'PUT') {
        attemptExpiredOnServer = true;
        return jsonResponse(
          { detail: 'This attempt has expired and can no longer be modified.' },
          400,
        );
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const timer = await screen.findByTestId('attempt-timer');
    // Server expires_at is ~10 minutes, NOT full 45:00 duration
    expect(timer.textContent).toMatch(/^09:\d{2}|10:00$/);

    await user.click(screen.getByRole('radio', { name: '201 Created' }));
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((el) => el.textContent?.includes('This attempt has expired'))).toBe(true);
    expect(screen.getByRole('button', { name: 'Save Progress' })).toBeDisabled();
  });

  it('confirms submission, prevents double-click, displays objective score and pending manual evaluation, and locks inputs', async () => {
    const user = userEvent.setup();
    let resolveSubmit: ((value: Response) => void) | null = null;
    let submitCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-1/') && method === 'GET') {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/') && method === 'GET') {
        return jsonResponse(activeAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-1/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-1/responses/') && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as {
          task_id: string;
          response_text?: string;
          selected_option_id?: string;
        };
        return jsonResponse({
          id: `resp-${body.task_id}`,
          attempt: 'attempt-1',
          task_id: body.task_id,
          response_text: body.response_text ?? '',
          selected_option_id: body.selected_option_id ?? '',
          last_saved_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      if (url.endsWith('/v1/attempts/attempt-1/submit/') && method === 'POST') {
        submitCalls += 1;
        return new Promise<Response>((resolve) => {
          resolveSubmit = resolve;
        });
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'HTTP Status Selection' }),
    ).toBeInTheDocument();

    // Save MCQ response first
    await user.click(screen.getByRole('radio', { name: '201 Created' }));
    await user.click(screen.getByRole('button', { name: 'Save Progress' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Progress saved for "HTTP Status Selection".',
    );

    // Open submission confirmation modal
    await user.click(screen.getByRole('button', { name: 'Submit Assessment' }));
    expect(screen.getByText('Submit assessment attempt?')).toBeInTheDocument();

    // Trigger confirmation and double-click guard while request is pending
    const confirmBtn = screen.getByRole('button', { name: 'Confirm Submission' });
    await user.click(confirmBtn);
    const submittingBtns = screen.getAllByRole('button', { name: 'Submitting...' });
    expect(submittingBtns.length).toBeGreaterThanOrEqual(1);
    for (const btn of submittingBtns) {
      expect(btn).toBeDisabled();
      await user.click(btn);
    }
    expect(submitCalls).toBe(1);

    // Resolve submission response
    resolveSubmit?.(
      jsonResponse(
        {
          id: 'sub-1',
          attempt_id: 'attempt-1',
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          candidate_id: 'cand-1',
          attempt_number: 1,
          status: 'PENDING_EVALUATION',
          submitted_at: '2026-12-08T10:00:00Z',
          passing_score: 75,
          results_disclosed: false,
          disclosure_status: 'PENDING_EVALUATION',
          attempts_used: 1,
          max_attempts: 3,
          attempts_remaining: 2,
          retake_window_closed: false,
          assessment_status: 'PUBLISHED',
          objective_score: null,
          objective_max_points: 20,
          objective_percentage: null,
          manual_max_points: 30,
          total_max_points: 50,
          requires_manual_evaluation: true,
          pending_manual_tasks: 1,
          answered_tasks: 1,
          total_tasks: 2,
          passed: null,
          responses_snapshot: [
            {
              task_id: 'task-1',
              task_title: 'HTTP Status Selection',
              task_type: 'MULTIPLE_CHOICE',
              order: 1,
              max_points: 20,
              response_text: '',
              selected_option_id: 'opt-201',
              selected_option_text: '201 Created',
              is_answered: true,
              evaluation_status: 'AUTO_SCORED',
            },
            {
              task_id: 'task-2',
              task_title: 'Query Optimization',
              task_type: 'PRACTICAL_TEXT',
              order: 2,
              max_points: 30,
              response_text: '',
              selected_option_id: '',
              selected_option_text: null,
              is_answered: false,
              evaluation_status: 'PENDING_EVALUATION',
            },
          ],
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-08T10:00:00Z',
        },
        201,
      ),
    );

    expect(await screen.findByText('Assessment submitted successfully')).toBeInTheDocument();
    expect(screen.getByText('Pending Manual Evaluation')).toBeInTheDocument();
    expect(screen.getByTestId('submission-objective-score')).toHaveTextContent(
      'Withheld until retake window closes',
    );
    expect(screen.getByTestId('submission-disclosure-notice')).toHaveTextContent(
      /awaiting manual evaluation/i,
    );
    expect(screen.getByText('Auto-scored (20 pts max)')).toBeInTheDocument();
    expect(screen.queryByText(/Passed/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Progress' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: '201 Created' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Submit Assessment' })).not.toBeInTheDocument();
  });

  it('hydrates an already-submitted attempt in read-only mode with its scoring summary without fetching protected tasks', async () => {
    const submittedAttempt: AssessmentAttempt = {
      ...activeAttempt,
      status: 'SUBMITTED',
      submission: {
        id: 'sub-existing',
        attempt_id: 'attempt-1',
        assessment_id: 'assess-1',
        assessment_title: 'Backend API Architecture',
        candidate_id: 'cand-1',
        attempt_number: 1,
        status: 'AUTO_GRADED',
        submitted_at: '2026-12-08T09:30:00Z',
        passing_score: 75,
        objective_score: 20,
        objective_max_points: 20,
        objective_percentage: 100,
        manual_max_points: 0,
        total_max_points: 20,
        requires_manual_evaluation: false,
        pending_manual_tasks: 0,
        answered_tasks: 1,
        total_tasks: 1,
        passed: true,
        responses_snapshot: [
          {
            task_id: 'task-1',
            task_title: 'HTTP Status Selection',
            task_type: 'MULTIPLE_CHOICE',
            order: 1,
            max_points: 20,
            response_text: '',
            selected_option_id: 'opt-201',
            selected_option_text: '201 Created',
            is_answered: true,
            evaluation_status: 'AUTO_SCORED',
          },
        ],
        created_at: '2026-12-08T09:30:00Z',
        updated_at: '2026-12-08T09:30:00Z',
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/')) {
        return jsonResponse(submittedAttempt);
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Assessment submission recorded')).toBeInTheDocument();
    expect(screen.getByText('Passed (75% required)')).toBeInTheDocument();
    expect(screen.getByText('Recorded Responses (Read-Only)')).toBeInTheDocument();
    expect(screen.getByText('201 Created')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save Progress' })).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([callUrl]) => String(callUrl).endsWith('/v1/attempts/attempt-1/tasks/')),
    ).toBe(false);
  });

  it('renders clear withheld status when evaluation is complete but retakes remain open', async () => {
    const withheldAttempt: AssessmentAttempt = {
      ...activeAttempt,
      status: 'SUBMITTED',
      submission: {
        id: 'sub-withheld',
        attempt_id: 'attempt-1',
        assessment_id: 'assess-1',
        assessment_title: 'Backend API Architecture',
        candidate_id: 'cand-1',
        attempt_number: 1,
        status: 'AUTO_GRADED',
        submitted_at: '2026-12-08T09:30:00Z',
        passing_score: 75,
        results_disclosed: false,
        disclosure_status: 'WITHHELD_RETAKES_OPEN',
        attempts_used: 1,
        max_attempts: 3,
        attempts_remaining: 2,
        retake_window_closed: false,
        assessment_status: 'PUBLISHED',
        objective_score: null,
        objective_max_points: 20,
        objective_percentage: null,
        manual_max_points: 0,
        total_max_points: 20,
        requires_manual_evaluation: false,
        pending_manual_tasks: 0,
        answered_tasks: 1,
        total_tasks: 1,
        manual_score: null,
        final_score: null,
        final_percentage: null,
        passed: null,
        overall_feedback: null,
        responses_snapshot: [],
        created_at: '2026-12-08T09:30:00Z',
        updated_at: '2026-12-08T09:30:00Z',
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
      if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(withheldAttempt);
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Assessment submission recorded')).toBeInTheDocument();
    expect(screen.getByText('Results Withheld (Retakes Open)')).toBeInTheDocument();
    expect(screen.getByTestId('submission-disclosure-notice')).toHaveTextContent(
      /retakes remain.*2 retakes remaining/i,
    );
    expect(screen.getByTestId('submission-objective-score')).toHaveTextContent(
      'Withheld until retake window closes',
    );
    expect(screen.queryByText(/Passed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Not Passed/)).not.toBeInTheDocument();
  });

  it('renders disclosed summary when all attempts are exhausted or when an archived assessment closes retakes, while keeping pending archived evaluations withheld', async () => {
    const disclosedArchivedAttempt: AssessmentAttempt = {
      ...activeAttempt,
      status: 'SUBMITTED',
      submission: {
        id: 'sub-arch-disclosed',
        attempt_id: 'attempt-1',
        assessment_id: 'assess-1',
        assessment_title: 'Backend API Architecture',
        candidate_id: 'cand-1',
        attempt_number: 1,
        status: 'EVALUATED',
        submitted_at: '2026-12-08T09:30:00Z',
        passing_score: 75,
        results_disclosed: true,
        disclosure_status: 'DISCLOSED',
        attempts_used: 1,
        max_attempts: 3,
        attempts_remaining: 2,
        retake_window_closed: true,
        assessment_status: 'ARCHIVED',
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
        overall_feedback: 'Strong architecture rationale.',
        responses_snapshot: [],
        created_at: '2026-12-08T09:30:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      },
    };

    const pendingArchivedAttempt: AssessmentAttempt = {
      ...activeAttempt,
      id: 'attempt-2',
      status: 'SUBMITTED',
      submission: {
        ...disclosedArchivedAttempt.submission!,
        id: 'sub-arch-pending',
        attempt_id: 'attempt-2',
        status: 'PENDING_EVALUATION',
        results_disclosed: false,
        disclosure_status: 'PENDING_EVALUATION',
        requires_manual_evaluation: true,
        pending_manual_tasks: 1,
        objective_score: null,
        objective_percentage: null,
        final_score: null,
        final_percentage: null,
        passed: null,
        overall_feedback: null,
      },
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
      if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(disclosedArchivedAttempt);
      if (url.endsWith('/v1/attempts/attempt-2/')) return jsonResponse(pendingArchivedAttempt);
      if (url.includes('/integrity-review/')) {
        return jsonResponse({
          attempt_id: url.includes('attempt-2') ? 'attempt-2' : 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    const firstRender = render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Passed (75% required)')).toBeInTheDocument();
    expect(screen.getByTestId('submission-disclosure-notice')).toHaveTextContent(
      /archived and closed.*final results.*now available/i,
    );
    expect(screen.getByText('Strong architecture rationale.')).toBeInTheDocument();
    firstRender.unmount();

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-2']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Pending Manual Evaluation')).toBeInTheDocument();
    expect(screen.getByTestId('submission-disclosure-notice')).toHaveTextContent(
      /archived and closed.*awaiting manual evaluation/i,
    );
    expect(screen.getByTestId('submission-objective-score')).toHaveTextContent(
      'Pending final evaluation',
    );
  });

  it('distinguishes available, in-progress, and attempt-limit-reached assessments across discovery and detail views', async () => {
    const inProgressSummary: CandidateAssessmentSummary = {
      ...assessmentSummary,
      id: 'assess-active',
      title: 'Distributed Caching',
      attempts_used: 1,
      active_attempt_id: 'attempt-99',
    };
    const exhaustedSummary: CandidateAssessmentSummary = {
      ...assessmentSummary,
      id: 'assess-exhausted',
      title: 'Legacy Systems Migration',
      attempts_used: 3,
      max_attempts: 3,
      active_attempt_id: null,
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/v1/skills/')) {
        return jsonResponse([]);
      }
      if (url.endsWith('/v1/assessments/assess-exhausted/')) {
        return jsonResponse({
          ...exhaustedSummary,
          instructions: 'Review the migration checklist.',
        });
      }
      if (url.endsWith('/v1/assessments/assess-active/')) {
        return jsonResponse({
          ...inProgressSummary,
          instructions: 'Resume caching exercise.',
        });
      }
      if (url.includes('/v1/assessments/')) {
        return jsonResponse({
          count: 3,
          next: null,
          previous: null,
          results: [inProgressSummary, assessmentSummary, exhaustedSummary],
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    const discoveryRender = render(
      <MemoryRouter>
        <AssessmentDiscoveryPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Distributed Caching')).toBeInTheDocument();
    expect(screen.getByText('Attempt in progress')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review & Resume' })).toHaveAttribute(
      'href',
      '/assessments/assess-active',
    );
    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('Attempt limit reached')).toBeInTheDocument();
    discoveryRender.unmount();

    const activeDetailRender = render(
      <MemoryRouter initialEntries={['/assessments/assess-active']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: 'Resume Active Attempt' })).toBeEnabled();
    activeDetailRender.unmount();

    render(
      <MemoryRouter initialEntries={['/assessments/assess-exhausted']}>
        <Routes>
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Attempt limit reached')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Assessment' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Browse Other Assessments' })).toHaveAttribute(
      'href',
      '/assessments',
    );
  });

  it('tracks unsaved edits and saved task status badges while switching between attempt tasks', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/assessments/assess-1/') && method === 'GET') {
        return jsonResponse(assessmentDetail);
      }
      if (url.endsWith('/v1/attempts/attempt-1/') && method === 'GET') {
        return jsonResponse(activeAttempt);
      }
      if (url.endsWith('/v1/attempts/attempt-1/tasks/') && method === 'GET') {
        return jsonResponse(protectedTasks);
      }
      if (url.endsWith('/v1/attempts/attempt-1/responses/') && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as {
          task_id: string;
          response_text?: string;
          selected_option_id?: string;
        };
        return jsonResponse({
          id: `resp-${body.task_id}`,
          attempt: 'attempt-1',
          task_id: body.task_id,
          response_text: body.response_text ?? '',
          selected_option_id: body.selected_option_id ?? '',
          last_saved_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/') && method === 'GET') {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: false,
          status: null,
          is_pending: false,
          created_at: null,
          latest_decision_at: null,
          outcome_explanation: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect((await screen.findAllByText('0/2 saved')).length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('radio', { name: '201 Created' }));

    expect(screen.getByText('Unsaved edits')).toBeInTheDocument();
    expect(screen.getByText('1 unsaved')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save Progress' }));

    expect((await screen.findAllByText('1/2 saved')).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Unsaved edits')).not.toBeInTheDocument();
    expect(screen.getAllByText('Saved').length).toBeGreaterThanOrEqual(2);
  });
});
