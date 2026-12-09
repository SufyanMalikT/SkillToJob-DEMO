import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import { AssessmentAttemptPage } from '../pages/AssessmentAttemptPage';
import type {
  AssessmentAttempt,
  CandidateAssessmentDetail,
  CandidateIntegrityAppealState,
  CandidateIntegrityReview,
  IntegrityAppealStatus,
  IntegrityReviewStatus,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Candidate Integrity Appeals — Milestone 5B Frontend', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const assessmentDetail: CandidateAssessmentDetail = {
    id: 'assess-1',
    title: 'Backend API Architecture',
    slug: 'backend-api-architecture',
    description: 'Demonstrate REST pagination and transactional integrity.',
    skills: [{ id: 'skill-1', name: 'Python', category: 'Backend' }],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 1,
    passing_score: 75,
    camera_policy: 'REQUIRED',
    status: 'PUBLISHED',
    task_count: 1,
    attempts_used: 1,
    active_attempt_id: null,
    published_at: '2026-12-07T00:00:00Z',
    instructions: 'Complete all tasks.',
  };

  const submittedAttempt: AssessmentAttempt = {
    id: 'attempt-1',
    assessment: 'assess-1',
    assessment_title: 'Backend API Architecture',
    assessment_difficulty: 'INTERMEDIATE',
    assessment_camera_policy: 'REQUIRED',
    integrity_review_required: true,
    candidate: 'cand-1',
    attempt_number: 1,
    status: 'SUBMITTED',
    started_at: '2026-12-08T09:00:00Z',
    expires_at: '2026-12-08T09:45:00Z',
    responses: [],
    submission: {
      id: 'sub-1',
      attempt_id: 'attempt-1',
      assessment_id: 'assess-1',
      assessment_title: 'Backend API Architecture',
      candidate_id: 'cand-1',
      attempt_number: 1,
      status: 'AUTO_GRADED',
      submitted_at: '2026-12-08T09:30:00Z',
      passing_score: 75,
      results_disclosed: true,
      disclosure_status: 'DISCLOSED',
      attempts_used: 1,
      max_attempts: 1,
      attempts_remaining: 0,
      retake_window_closed: true,
      assessment_status: 'PUBLISHED',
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
      responses_snapshot: [],
      created_at: '2026-12-08T09:30:00Z',
      updated_at: '2026-12-08T09:30:00Z',
    },
    created_at: '2026-12-08T09:00:00Z',
    updated_at: '2026-12-08T09:30:00Z',
  };

  const renderAttemptPage = () =>
    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
  });

  afterEach(() => {
    clearTokens();
    vi.unstubAllGlobals();
  });

  it.each<{ status: IntegrityReviewStatus; reason: string }>([
    {
      status: 'PENDING',
      reason: 'Appeals can only be submitted after an administrative integrity decision is finalized.',
    },
    {
      status: 'UNDER_REVIEW',
      reason: 'Appeals can only be submitted after an administrative integrity decision is finalized.',
    },
    {
      status: 'CLEARED',
      reason: 'Cleared integrity reviews are not eligible for appeal.',
    },
  ])(
    'hides appeal submission form and explains ineligibility for $status integrity decisions',
    async ({ status, reason }) => {
      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
        if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(submittedAttempt);
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
          const payload: CandidateIntegrityReview = {
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            has_review: true,
            status,
            is_pending: status === 'PENDING' || status === 'UNDER_REVIEW',
            created_at: '2026-12-08T09:31:00Z',
            latest_decision_at: status === 'PENDING' ? null : '2026-12-08T10:30:00Z',
            outcome_explanation: 'Review status explanation.',
          };
          return jsonResponse(payload);
        }
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/')) {
          const appealState: CandidateIntegrityAppealState = {
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            review_status: status,
            has_appeal: false,
            is_eligible: false,
            ineligible_reason: reason,
            appeal: null,
          };
          return jsonResponse(appealState);
        }
        return jsonResponse({ detail: 'Unhandled' }, 500);
      });

      renderAttemptPage();

      const ineligibleBox = await screen.findByTestId('candidate-appeal-ineligible');
      expect(ineligibleBox).toHaveTextContent(reason);
      expect(screen.queryByTestId('candidate-appeal-form')).not.toBeInTheDocument();
      expect(screen.getByText('Not Eligible')).toBeInTheDocument();
    },
  );

  it('enforces client validation, submits appeal for WARNING_ISSUED, shows confirmation, and locks out duplicate edits/resubmission', async () => {
    const user = userEvent.setup();
    let submittedAppealState: CandidateIntegrityAppealState | null = null;
    const postPayloads: Array<{ explanation: string }> = [];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
      if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(submittedAttempt);
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: true,
          status: 'WARNING_ISSUED',
          is_pending: false,
          created_at: '2026-12-08T09:31:00Z',
          latest_decision_at: '2026-12-08T11:30:00Z',
          outcome_explanation:
            'Your assessment integrity review has been completed and an administrative warning has been issued.',
        });
      }
      if (
        url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/') &&
        (!init?.method || init.method === 'GET')
      ) {
        return jsonResponse(
          submittedAppealState ?? {
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            review_status: 'WARNING_ISSUED',
            has_appeal: false,
            is_eligible: true,
            ineligible_reason: null,
            appeal: null,
          },
        );
      }
      if (
        url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/') &&
        init?.method === 'POST'
      ) {
        const parsed = JSON.parse(String(init.body)) as { explanation: string };
        postPayloads.push(parsed);
        submittedAppealState = {
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          review_status: 'WARNING_ISSUED',
          has_appeal: true,
          is_eligible: false,
          ineligible_reason: null,
          appeal: {
            id: 'appeal-1',
            attempt_id: 'attempt-1',
            review_id: 'rev-1',
            original_decision_status: 'WARNING_ISSUED',
            status: 'SUBMITTED',
            is_pending: true,
            explanation: parsed.explanation,
            outcome_explanation:
              'Your appeal has been submitted and is awaiting administrator review.',
            created_at: '2026-12-08T12:00:00Z',
            updated_at: '2026-12-08T12:00:00Z',
            final_decision_at: null,
          },
        };
        return jsonResponse(submittedAppealState, 201);
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    renderAttemptPage();

    const appealForm = await screen.findByTestId('candidate-appeal-form');
    expect(screen.getByText('Eligible for Appeal')).toBeInTheDocument();

    const submitButton = screen.getByRole('button', { name: 'Submit Appeal' });
    expect(submitButton).toBeDisabled();

    const textarea = screen.getByLabelText(/Appeal Explanation/i);
    await user.type(textarea, 'Too short');
    expect(appealForm).toHaveTextContent('11 more characters needed.');
    expect(submitButton).toBeDisabled();

    await user.clear(textarea);
    const validReason = 'External webcam USB controller reset briefly due to dock firmware update.';
    await user.type(textarea, validReason);
    expect(submitButton).toBeEnabled();

    await user.click(submitButton);

    await waitFor(() => expect(postPayloads).toEqual([{ explanation: validReason }]));

    expect(
      await screen.findByText('Your appeal has been submitted and recorded for administrative review.'),
    ).toBeInTheDocument();

    const statusPanel = screen.getByTestId('candidate-appeal-status-panel');
    expect(statusPanel).toHaveTextContent('Your appeal has been submitted and is awaiting administrator review.');
    expect(statusPanel).toHaveTextContent(validReason);
    expect(statusPanel).toHaveTextContent('Submitted Appeal Explanation (Read-Only)');
    expect(statusPanel).toHaveTextContent('Appeal Submitted');
    expect(screen.queryByTestId('candidate-appeal-form')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit|delete|submit appeal/i })).not.toBeInTheDocument();
  });

  it.each<{
    status: IntegrityAppealStatus;
    badgeLabel: string;
    outcomeText: string;
    finalDecisionAt: string | null;
  }>([
    {
      status: 'UNDER_REVIEW',
      badgeLabel: 'Appeal Under Review',
      outcomeText: 'Your appeal is currently being examined by an administrator.',
      finalDecisionAt: null,
    },
    {
      status: 'UPHELD',
      badgeLabel: 'Appeal Upheld',
      outcomeText:
        'Your appeal has been reviewed. The original administrative integrity decision remains upheld.',
      finalDecisionAt: '2026-12-08T15:00:00Z',
    },
    {
      status: 'OVERTURNED',
      badgeLabel: 'Appeal Overturned',
      outcomeText:
        'Your appeal has been reviewed and the original administrative integrity finding has been overturned. Technical assessment scores and Skill Passport evidence remain managed separately.',
      finalDecisionAt: '2026-12-08T16:00:00Z',
    },
  ])(
    'renders $status appeal outcome cleanly without exposing admin rationale or reviewer identities',
    async ({ status, badgeLabel, outcomeText, finalDecisionAt }) => {
      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
        if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(submittedAttempt);
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
          return jsonResponse({
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            has_review: true,
            status: 'VIOLATION_CONFIRMED',
            is_pending: false,
            created_at: '2026-12-08T09:31:00Z',
            latest_decision_at: '2026-12-08T10:30:00Z',
            outcome_explanation:
              'Your assessment integrity review has been completed and an integrity violation was confirmed by an administrator.',
          });
        }
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/')) {
          return jsonResponse({
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            review_status: 'VIOLATION_CONFIRMED',
            has_appeal: true,
            is_eligible: false,
            ineligible_reason: null,
            appeal: {
              id: 'appeal-99',
              attempt_id: 'attempt-1',
              review_id: 'rev-99',
              original_decision_status: 'VIOLATION_CONFIRMED',
              status,
              is_pending: status === 'UNDER_REVIEW',
              explanation: 'Building power tripped for five seconds before backup UPS kicked in.',
              outcome_explanation: outcomeText,
              created_at: '2026-12-08T11:00:00Z',
              updated_at: '2026-12-08T16:00:00Z',
              final_decision_at: finalDecisionAt,
            },
          });
        }
        return jsonResponse({ detail: 'Unhandled' }, 500);
      });

      renderAttemptPage();

      const statusPanel = await screen.findByTestId('candidate-appeal-status-panel');
      expect(screen.getAllByText(badgeLabel).length).toBeGreaterThanOrEqual(1);
      expect(statusPanel).toHaveTextContent(outcomeText);
      expect(statusPanel).toHaveTextContent(
        'Building power tripped for five seconds before backup UPS kicked in.',
      );

      if (finalDecisionAt) {
        expect(statusPanel).toHaveTextContent('Appeal Decision Recorded');
      } else {
        expect(statusPanel).toHaveTextContent('Pending administrator review');
      }

      const sectionText = screen.getByTestId('candidate-integrity-appeal-section').textContent ?? '';
      expect(sectionText).not.toMatch(/admin_rationale|reviewer_id|audit_history|TAB_HIDDEN/i);
    },
  );

  it('handles appeal fetch error with retry and shows submit error banner if POST fails', async () => {
    const user = userEvent.setup();
    let failGetAppeal = true;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
      if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(submittedAttempt);
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: true,
          status: 'WARNING_ISSUED',
          is_pending: false,
          created_at: '2026-12-08T09:31:00Z',
          latest_decision_at: '2026-12-08T10:30:00Z',
          outcome_explanation: 'Administrative warning issued.',
        });
      }
      if (
        url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/') &&
        (!init?.method || init.method === 'GET')
      ) {
        if (failGetAppeal) {
          return jsonResponse({ detail: 'Appeal lookup temporarily unavailable.' }, 503);
        }
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          review_status: 'WARNING_ISSUED',
          has_appeal: false,
          is_eligible: true,
          ineligible_reason: null,
          appeal: null,
        });
      }
      if (
        url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/') &&
        init?.method === 'POST'
      ) {
        return jsonResponse({ detail: 'Unable to submit appeal due to server conflict.' }, 409);
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    renderAttemptPage();

    expect(
      await screen.findByText('Appeal lookup temporarily unavailable.'),
    ).toBeInTheDocument();

    failGetAppeal = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    const form = await screen.findByTestId('candidate-appeal-form');
    expect(form).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Appeal Explanation/i),
      'Valid explanation over twenty characters for retry error check.',
    );
    await user.click(screen.getByRole('button', { name: 'Submit Appeal' }));

    expect(
      await screen.findByText('Unable to submit appeal due to server conflict.'),
    ).toBeInTheDocument();
  });
});
