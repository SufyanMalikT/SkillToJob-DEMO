import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import { ToastProvider } from '../../../components/ui/Toast';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { AssessmentAttemptPage } from '../pages/AssessmentAttemptPage';
import type {
  AssessmentAttempt,
  CandidateAssessmentDetail,
  CandidateIntegrityReview,
  IntegrityReviewStatus,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Candidate Integrity Review Visibility — Milestone 5A Frontend', () => {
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

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
  });

  afterEach(() => {
    clearTokens();
    vi.unstubAllGlobals();
  });

  const renderAttemptPage = () =>
    render(
      <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
        <Routes>
          <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
        </Routes>
      </MemoryRouter>,
    );

  it.each<{
    status: IntegrityReviewStatus;
    badgeLabel: string;
    isPending: boolean;
    explanation: string;
    latestDecisionAt: string | null;
  }>([
    {
      status: 'PENDING',
      badgeLabel: 'Pending Review',
      isPending: true,
      explanation: 'Your assessment integrity review is pending. No final decision has been recorded.',
      latestDecisionAt: null,
    },
    {
      status: 'UNDER_REVIEW',
      badgeLabel: 'Under Review',
      isPending: true,
      explanation: 'Your assessment integrity review is currently being examined.',
      latestDecisionAt: '2026-12-08T10:15:00Z',
    },
    {
      status: 'CLEARED',
      badgeLabel: 'Cleared',
      isPending: false,
      explanation:
        'Your assessment integrity review has been completed. No integrity violation was confirmed.',
      latestDecisionAt: '2026-12-08T11:00:00Z',
    },
    {
      status: 'WARNING_ISSUED',
      badgeLabel: 'Warning Issued',
      isPending: false,
      explanation:
        'Your assessment integrity review has been completed and an administrative warning has been issued.',
      latestDecisionAt: '2026-12-08T11:30:00Z',
    },
    {
      status: 'VIOLATION_CONFIRMED',
      badgeLabel: 'Violation Confirmed',
      isPending: false,
      explanation:
        'Your assessment integrity review has been completed and an integrity violation was confirmed by an administrator.',
      latestDecisionAt: '2026-12-08T12:00:00Z',
    },
  ])(
    'displays $status integrity review outcome safely while keeping assessment score presentation unchanged',
    async ({ status, badgeLabel, isPending, explanation, latestDecisionAt }) => {
      const reviewPayload: CandidateIntegrityReview = {
        attempt_id: 'attempt-1',
        attempt_number: 1,
        assessment_id: 'assess-1',
        assessment_title: 'Backend API Architecture',
        has_review: true,
        status,
        is_pending: isPending,
        created_at: '2026-12-08T09:31:00Z',
        latest_decision_at: latestDecisionAt,
        outcome_explanation: explanation,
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
          return jsonResponse(reviewPayload);
        }
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/')) {
          return jsonResponse({
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            review_status: status,
            has_appeal: false,
            is_eligible: status === 'WARNING_ISSUED' || status === 'VIOLATION_CONFIRMED',
            ineligible_reason:
              status === 'WARNING_ISSUED' || status === 'VIOLATION_CONFIRMED'
                ? null
                : 'Appeals are not available for this status.',
            appeal: null,
          });
        }
        return jsonResponse({ detail: 'Unhandled' }, 500);
      });

      renderAttemptPage();

      const reviewCard = await screen.findByTestId('candidate-integrity-review-card');
      expect(reviewCard).toHaveTextContent('Integrity Review Status');
      expect(reviewCard).toHaveTextContent(badgeLabel);
      expect(reviewCard).toHaveTextContent(explanation);
      expect(reviewCard).toHaveTextContent('Backend API Architecture');
      expect(reviewCard).toHaveTextContent('Attempt #1');

      if (isPending) {
        expect(reviewCard).toHaveTextContent(/Pending administrative decision/i);
      } else {
        expect(reviewCard).not.toHaveTextContent(/Pending administrative decision/i);
      }

      // Technical score / pass presentation remains separated and intact
      expect(screen.getByText('Passed (75% required)')).toBeInTheDocument();
      expect(screen.getByTestId('submission-objective-score')).toHaveTextContent('20 / 20 pts (100%)');

      // Ensure no admin rationale, reviewer identity, or telemetry phrases are displayed
      expect(reviewCard.textContent).not.toMatch(/admin_id|reviewer_id|TAB_HIDDEN|face_count|confidence/i);
    },
  );

  it('displays a clean no-review state when no integrity review exists for the attempt', async () => {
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

    renderAttemptPage();

    expect(await screen.findByTestId('candidate-integrity-no-review')).toHaveTextContent(
      'No administrative integrity review has been recorded for this attempt.',
    );
    expect(screen.getByText('No Review Recorded')).toBeInTheDocument();
  });

  it('handles loading, error, and retry recovery for the integrity review card', async () => {
    const user = userEvent.setup();
    let resolveReview: ((value: Response) => void) | null = null;
    let shouldFail = true;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
      if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(submittedAttempt);
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
        if (shouldFail && !resolveReview) {
          return new Promise<Response>((resolve) => {
            resolveReview = resolve;
          });
        }
        if (shouldFail) {
          return jsonResponse({ detail: 'Temporary review lookup failure.' }, 503);
        }
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          has_review: true,
          status: 'CLEARED',
          is_pending: false,
          created_at: '2026-12-08T09:31:00Z',
          latest_decision_at: '2026-12-08T11:00:00Z',
          outcome_explanation:
            'Your assessment integrity review has been completed. No integrity violation was confirmed.',
        });
      }
      if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/')) {
        return jsonResponse({
          attempt_id: 'attempt-1',
          attempt_number: 1,
          assessment_id: 'assess-1',
          assessment_title: 'Backend API Architecture',
          review_status: 'CLEARED',
          has_appeal: false,
          is_eligible: false,
          ineligible_reason: 'Cleared integrity reviews are not eligible for appeal.',
          appeal: null,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    renderAttemptPage();

    expect(await screen.findByLabelText('Loading integrity review status')).toBeInTheDocument();

    resolveReview?.(jsonResponse({ detail: 'Temporary review lookup failure.' }, 503));

    expect(await screen.findByText('Temporary review lookup failure.')).toBeInTheDocument();
    shouldFail = false;

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    const reviewCard = await screen.findByTestId('candidate-integrity-review-card');
    expect(reviewCard).toHaveTextContent('Cleared');
  });

  it('denies employer access to the candidate attempt integrity review route while allowing authenticated candidates', async () => {
    const renderProtectedApp = (role: 'CANDIDATE' | 'EMPLOYER' | null) => {
      if (!role) {
        clearTokens();
      } else {
        setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
      }

      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/v1/auth/me/')) {
          if (!role) {
            return jsonResponse({ detail: 'Authentication credentials were not provided.' }, 401);
          }
          return jsonResponse({
            id: role === 'CANDIDATE' ? 'cand-1' : 'emp-1',
            email: role === 'CANDIDATE' ? 'cand@skilltojob.dev' : 'emp@skilltojob.dev',
            first_name: 'Alex',
            last_name: 'Rivera',
            role,
            is_active: true,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          });
        }
        if (url.endsWith('/v1/assessments/assess-1/')) return jsonResponse(assessmentDetail);
        if (url.endsWith('/v1/attempts/attempt-1/')) return jsonResponse(submittedAttempt);
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/')) {
          return jsonResponse({
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            has_review: true,
            status: 'CLEARED',
            is_pending: false,
            created_at: '2026-12-08T09:31:00Z',
            latest_decision_at: '2026-12-08T11:00:00Z',
            outcome_explanation:
              'Your assessment integrity review has been completed. No integrity violation was confirmed.',
          });
        }
        if (url.endsWith('/v1/candidate/attempts/attempt-1/integrity-review/appeal/')) {
          return jsonResponse({
            attempt_id: 'attempt-1',
            attempt_number: 1,
            assessment_id: 'assess-1',
            assessment_title: 'Backend API Architecture',
            review_status: 'CLEARED',
            has_appeal: false,
            is_eligible: false,
            ineligible_reason: 'Cleared integrity reviews are not eligible for appeal.',
            appeal: null,
          });
        }
        return jsonResponse({ detail: 'Unhandled' }, 500);
      });

      return render(
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <MemoryRouter initialEntries={['/assessments/assess-1/attempt/attempt-1']}>
                <AppRoutes />
              </MemoryRouter>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>,
      );
    };

    const employerView = renderProtectedApp('EMPLOYER');
    expect(await screen.findByText('Access Restricted')).toBeInTheDocument();
    expect(screen.queryByTestId('candidate-integrity-review-card')).not.toBeInTheDocument();
    employerView.unmount();

    const unauthView = renderProtectedApp(null);
    expect(await screen.findByRole('heading', { name: /Sign in/i })).toBeInTheDocument();
    unauthView.unmount();

    renderProtectedApp('CANDIDATE');
    expect(await screen.findByTestId('candidate-integrity-review-card')).toHaveTextContent('Cleared');
  });
});
