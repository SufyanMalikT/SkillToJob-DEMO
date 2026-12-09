import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import {
  getAttemptTasks,
  getCandidateAssessment,
  getCandidateAttempt,
  listCandidateAttempts,
  saveAttemptResponse,
  submitAssessmentAttempt,
} from '../assessmentsApi';
import { DifficultyBadge, TaskTypeBadge } from '../components/AssessmentBadges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type {
  AssessmentAttempt,
  AssessmentSubmission,
  AttemptResponse,
  CandidateAssessmentDetail,
  CandidateTask,
} from '../types';

interface LocalTaskDraft {
  response_text: string;
  selected_option_id: string;
}

function formatRemainingSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function formatSubmissionTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function AssessmentAttemptPage() {
  const { id: assessmentId, attemptId: routeAttemptId } = useParams<{
    id: string;
    attemptId?: string;
  }>();
  const navigate = useNavigate();

  const [assessment, setAssessment] = useState<CandidateAssessmentDetail | null>(null);
  const [attempt, setAttempt] = useState<AssessmentAttempt | null>(null);
  const [tasks, setTasks] = useState<CandidateTask[]>([]);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [activeTaskIndex, setActiveTaskIndex] = useState(0);

  const [savedByTaskId, setSavedByTaskId] = useState<Record<string, AttemptResponse>>({});
  const [draftsByTaskId, setDraftsByTaskId] = useState<Record<string, LocalTaskDraft>>({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const submitInFlightRef = useRef(false);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);

  const hydrateAttemptData = useCallback(
    (
      loadedAssessment: CandidateAssessmentDetail | null,
      loadedAttempt: AssessmentAttempt,
      loadedTasks?: CandidateTask[],
    ) => {
      setAssessment(loadedAssessment);
      setAttempt(loadedAttempt);
      setSubmission(loadedAttempt.submission ?? null);

      const savedMap: Record<string, AttemptResponse> = {};
      const draftsMap: Record<string, LocalTaskDraft> = {};

      if (loadedTasks) {
        setTasks(loadedTasks);
        for (const task of loadedTasks) {
          draftsMap[task.id] = { response_text: '', selected_option_id: '' };
        }
      }
      for (const response of loadedAttempt.responses) {
        savedMap[response.task_id] = response;
        draftsMap[response.task_id] = {
          response_text: response.response_text ?? '',
          selected_option_id: response.selected_option_id ?? '',
        };
      }

      setSavedByTaskId(savedMap);
      setDraftsByTaskId(draftsMap);
      setRemainingSeconds(
        loadedAttempt.status === 'IN_PROGRESS'
          ? Math.max(0, Math.floor((Date.parse(loadedAttempt.expires_at) - Date.now()) / 1000))
          : 0,
      );
    },
    [],
  );

  useEffect(() => {
    let active = true;

    const loadWorkspace = async () => {
      if (!assessmentId) {
        if (active) {
          setError('Assessment identifier is missing.');
          setLoading(false);
        }
        return;
      }

      try {
        let loadedAssessment: CandidateAssessmentDetail | null = null;
        let loadedAttempt: AssessmentAttempt | null = null;

        if (routeAttemptId) {
          loadedAttempt = await getCandidateAttempt(routeAttemptId);
          try {
            loadedAssessment = await getCandidateAssessment(assessmentId);
          } catch (err) {
            // Archived assessments return 404 on detail endpoint; attempt metadata still allows read-only review.
            if (!(err instanceof AuthApiError) || err.status !== 404) {
              throw err;
            }
          }
        } else {
          loadedAssessment = await getCandidateAssessment(assessmentId);
          if (loadedAssessment.active_attempt_id) {
            loadedAttempt = await getCandidateAttempt(loadedAssessment.active_attempt_id);
          } else {
            const attempts = await listCandidateAttempts(assessmentId);
            loadedAttempt =
              attempts.find((item) => item.status === 'IN_PROGRESS') ?? attempts[0] ?? null;
          }
        }

        if (!active) {
          return;
        }

        if (!loadedAttempt || loadedAttempt.assessment !== assessmentId) {
          setError('No matching attempt found for this assessment. Start an attempt first.');
          setAssessment(loadedAssessment);
          setAttempt(null);
          setTasks([]);
          setSubmission(null);
        } else {
          let loadedTasks: CandidateTask[] = [];
          const attemptHasTimeLeft =
            loadedAttempt.status === 'IN_PROGRESS' &&
            Date.parse(loadedAttempt.expires_at) > Date.now();

          if (attemptHasTimeLeft) {
            try {
              loadedTasks = await getAttemptTasks(loadedAttempt.id);
            } catch (err) {
              if (err instanceof AuthApiError && (err.status === 403 || err.status === 400)) {
                loadedAttempt = await getCandidateAttempt(loadedAttempt.id);
                loadedTasks = [];
              } else {
                throw err;
              }
            }
          }

          if (!active) {
            return;
          }

          setError(null);
          hydrateAttemptData(loadedAssessment, loadedAttempt, loadedTasks);
        }
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load the assessment attempt workspace.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadWorkspace();
    return () => {
      active = false;
    };
  }, [assessmentId, routeAttemptId, hydrateAttemptData]);

  const isSubmitted = attempt?.status === 'SUBMITTED' || submission !== null;
  const isExpired =
    !isSubmitted &&
    (attempt?.status === 'EXPIRED' || (attempt !== null && remainingSeconds <= 0));
  const isReadOnly = isExpired || isSubmitted;

  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') {
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((Date.parse(attempt.expires_at) - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };
    updateTimer();
    const intervalId = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(intervalId);
  }, [attempt]);

  const dirtyTaskIds = useMemo(() => {
    const dirty = new Set<string>();
    for (const task of tasks) {
      const draft = draftsByTaskId[task.id] ?? { response_text: '', selected_option_id: '' };
      const saved = savedByTaskId[task.id];
      const savedText = saved?.response_text ?? '';
      const savedOpt = saved?.selected_option_id ?? '';
      if (draft.response_text !== savedText || draft.selected_option_id !== savedOpt) {
        dirty.add(task.id);
      }
    }
    return dirty;
  }, [tasks, draftsByTaskId, savedByTaskId]);

  const hasUnsavedChanges = dirtyTaskIds.size > 0;

  useEffect(() => {
    if (!attempt || isReadOnly || !hasUnsavedChanges) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [attempt, isReadOnly, hasUnsavedChanges]);

  const activeTask = tasks[activeTaskIndex] ?? null;
  const activeDraft = activeTask
    ? (draftsByTaskId[activeTask.id] ?? { response_text: '', selected_option_id: '' })
    : { response_text: '', selected_option_id: '' };

  const updateDraft = (taskId: string, patch: Partial<LocalTaskDraft>) => {
    if (isReadOnly) {
      return;
    }
    setSaveError(null);
    setSaveMessage(null);
    setSubmitError(null);
    setDraftsByTaskId((prev) => ({
      ...prev,
      [taskId]: {
        ...(prev[taskId] ?? { response_text: '', selected_option_id: '' }),
        ...patch,
      },
    }));
  };

  const handleSaveTask = async (task: CandidateTask) => {
    if (!attempt || isReadOnly || saving || submitting) {
      return;
    }
    const draft = draftsByTaskId[task.id] ?? { response_text: '', selected_option_id: '' };
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const saved = await saveAttemptResponse(attempt.id, {
        task_id: task.id,
        response_text: task.task_type === 'MULTIPLE_CHOICE' ? '' : draft.response_text,
        selected_option_id: task.task_type === 'MULTIPLE_CHOICE' ? draft.selected_option_id : '',
      });

      setSavedByTaskId((prev) => ({
        ...prev,
        [task.id]: saved,
      }));
      setDraftsByTaskId((prev) => ({
        ...prev,
        [task.id]: {
          response_text: saved.response_text ?? '',
          selected_option_id: saved.selected_option_id ?? '',
        },
      }));
      setSaveMessage(`Progress saved for "${task.title}".`);
    } catch (err) {
      if (err instanceof AuthApiError) {
        setSaveError(err.message);
        if (
          err.status === 400 &&
          (err.message.toLowerCase().includes('expired') ||
            err.message.toLowerCase().includes('archived') ||
            err.message.toLowerCase().includes('submitted'))
        ) {
          try {
            const refreshed = await getCandidateAttempt(attempt.id);
            hydrateAttemptData(assessment, refreshed);
          } catch {
            // Keep existing error banner visible if refresh fails
          }
        }
      } else {
        setSaveError('Failed to save your response. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!attempt || isReadOnly || submitInFlightRef.current) {
      return;
    }
    submitInFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const createdSubmission = await submitAssessmentAttempt(attempt.id);
      setSubmission(createdSubmission);
      setJustSubmitted(true);
      setAttempt((prev) =>
        prev
          ? {
              ...prev,
              status: 'SUBMITTED',
              updated_at: createdSubmission.updated_at,
              submission: createdSubmission,
            }
          : prev,
      );
      const syncedDrafts: Record<string, LocalTaskDraft> = {};
      for (const task of tasks) {
        const saved = savedByTaskId[task.id];
        syncedDrafts[task.id] = {
          response_text: saved?.response_text ?? '',
          selected_option_id: saved?.selected_option_id ?? '',
        };
      }
      setDraftsByTaskId(syncedDrafts);
      setRemainingSeconds(0);
      setSubmitDialogOpen(false);
    } catch (err) {
      setSubmitDialogOpen(false);
      if (err instanceof AuthApiError) {
        setSubmitError(err.message);
        if (err.status === 400) {
          try {
            const refreshed = await getCandidateAttempt(attempt.id);
            hydrateAttemptData(assessment, refreshed);
          } catch {
            // Keep submitError visible if refresh fails
          }
        }
      } else {
        setSubmitError('Failed to submit your assessment attempt. Please try again.');
      }
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleExitAttemptClick = () => {
    if (!isReadOnly && (hasUnsavedChanges || attempt?.status === 'IN_PROGRESS')) {
      setLeaveDialogOpen(true);
      return;
    }
    navigate(`/assessments/${assessmentId ?? ''}`);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-72" />
        <Card className="space-y-4 p-6">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-32 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="space-y-4">
        <Link
          to={assessmentId ? `/assessments/${assessmentId}` : '/assessments'}
          className="inline-flex items-center text-sm font-medium text-accent-bright hover:underline"
        >
          &larr; Back to Assessment
        </Link>
        <Card className="border-status-danger/40 bg-status-danger/10 p-6" role="alert">
          <p className="text-sm font-medium text-rose-200">
            {error ?? 'Unable to open attempt workspace.'}
          </p>
        </Card>
      </div>
    );
  }

  const resolvedTitle = assessment?.title ?? attempt.assessment_title;
  const resolvedDifficulty = assessment?.difficulty ?? attempt.assessment_difficulty ?? 'INTERMEDIATE';

  const resolvedDisclosureStatus =
    submission?.disclosure_status ??
    (submission?.status === 'PENDING_EVALUATION'
      ? 'PENDING_EVALUATION'
      : submission?.results_disclosed === false
        ? 'WITHHELD_RETAKES_OPEN'
        : 'DISCLOSED');
  const resultsDisclosed = submission
    ? (submission.results_disclosed ?? resolvedDisclosureStatus === 'DISCLOSED')
    : false;

  const attemptStatusBadge = isSubmitted ? (
    resolvedDisclosureStatus === 'PENDING_EVALUATION' ? (
      <Badge variant="accent">Pending Evaluation</Badge>
    ) : !resultsDisclosed ? (
      <Badge variant="neutral">
        {submission?.status === 'EVALUATED'
          ? 'Evaluated · Retakes Open'
          : 'Submitted · Retakes Open'}
      </Badge>
    ) : (
      <Badge variant={submission?.passed ? 'verified' : 'self-reported'}>
        {submission?.status === 'EVALUATED' ? 'Evaluated' : 'Submitted'}
      </Badge>
    )
  ) : isExpired ? (
    <Badge variant="self-reported">Expired</Badge>
  ) : (
    <Badge variant="evidence">In Progress</Badge>
  );

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
                Attempt #{attempt.attempt_number}
              </p>
              <DifficultyBadge difficulty={resolvedDifficulty} />
              {attemptStatusBadge}
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-ink-primary sm:text-2xl">
              {resolvedTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`rounded-[var(--radius-control)] border px-3.5 py-2 text-right ${
                isSubmitted
                  ? 'border-accent-bright/40 bg-accent-primary/10'
                  : isExpired
                    ? 'border-status-danger/40 bg-status-danger/10'
                    : 'border-line-subtle bg-canvas/80'
              }`}
            >
              <span className="block font-mono text-[10px] tracking-wider text-ink-muted uppercase">
                {isSubmitted ? 'Attempt Status' : 'Time Remaining'}
              </span>
              <span
                data-testid="attempt-timer"
                className="font-mono text-base font-bold text-ink-primary"
              >
                {isSubmitted
                  ? 'Submitted'
                  : isExpired
                    ? '00:00'
                    : formatRemainingSeconds(remainingSeconds)}
              </span>
            </div>

            {!isSubmitted && (
              <Button
                variant="primary"
                size="sm"
                disabled={isReadOnly || saving || submitting}
                onClick={() => {
                  setSubmitError(null);
                  setSubmitDialogOpen(true);
                }}
              >
                {submitting ? 'Submitting...' : 'Submit Assessment'}
              </Button>
            )}

            <Button variant="secondary" size="sm" onClick={handleExitAttemptClick}>
              Exit Attempt
            </Button>
          </div>
        </div>

        <p className="mt-4 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 px-3.5 py-2.5 text-xs text-ink-secondary">
          {isSubmitted ? (
            <>
              This assessment attempt has been submitted. Your saved responses are locked in
              read-only mode for verification integrity.
            </>
          ) : (
            <>
              Save each task response as you work. When you are finished, use{' '}
              <span className="font-semibold text-ink-primary">Submit Assessment</span> to lock
              your saved responses and generate your submission summary.
            </>
          )}
        </p>
      </Card>

      {submitError && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-4" role="alert">
          <p className="text-sm font-medium text-rose-200">{submitError}</p>
        </Card>
      )}

      {isExpired && (
        <Card
          className="border-status-self-reported/40 bg-status-self-reported/10 p-4"
          role="alert"
        >
          <p className="text-sm font-medium text-amber-200">
            This attempt timer has expired. Saved responses remain visible in read-only mode.
          </p>
        </Card>
      )}

      {submission && (
        <Card
          className="border-accent-bright/40 bg-surface p-6"
          role="region"
          aria-label="Submission confirmation and scoring summary"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
                {justSubmitted ? 'Submission Confirmed' : 'Submitted Attempt Summary'}
              </p>
              <h2 className="mt-1 text-xl font-bold text-ink-primary">
                {justSubmitted
                  ? 'Assessment submitted successfully'
                  : 'Assessment submission recorded'}
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Submitted on {formatSubmissionTimestamp(submission.submitted_at)}
              </p>
            </div>

            {resolvedDisclosureStatus === 'PENDING_EVALUATION' ? (
              <Badge variant="accent">Pending Manual Evaluation</Badge>
            ) : !resultsDisclosed ? (
              <Badge variant="neutral">Results Withheld (Retakes Open)</Badge>
            ) : submission.passed === true ? (
              <Badge variant="verified">Passed ({submission.passing_score}% required)</Badge>
            ) : submission.passed === false ? (
              <Badge variant="self-reported">
                Below Passing Score ({submission.passing_score}% required)
              </Badge>
            ) : (
              <Badge variant="neutral">Auto-Graded</Badge>
            )}
          </div>

          {justSubmitted && (
            <p role="status" className="sr-only">
              Assessment submitted successfully.
            </p>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
              <p className="font-mono text-[11px] text-ink-muted uppercase">Objective Score</p>
              <p
                data-testid="submission-objective-score"
                className="mt-1 text-lg font-bold text-ink-primary"
              >
                {!resultsDisclosed
                  ? resolvedDisclosureStatus === 'PENDING_EVALUATION' &&
                    submission.retake_window_closed
                    ? 'Pending final evaluation'
                    : 'Withheld until retake window closes'
                  : submission.objective_max_points > 0 && submission.objective_score !== null
                    ? `${submission.objective_score} / ${submission.objective_max_points} pts (${submission.objective_percentage ?? 0}%)`
                    : 'No auto-scored tasks'}
              </p>
            </div>

            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
              <p className="font-mono text-[11px] text-ink-muted uppercase">
                {resultsDisclosed && submission.final_score !== null
                  ? 'Final Score'
                  : 'Responses Captured'}
              </p>
              <p className="mt-1 text-lg font-bold text-ink-primary">
                {resultsDisclosed && submission.final_score !== null
                  ? `${submission.final_score} / ${submission.total_max_points} pts (${submission.final_percentage ?? 0}%)`
                  : `${submission.answered_tasks} / ${submission.total_tasks} tasks answered`}
              </p>
            </div>

            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
              <p className="font-mono text-[11px] text-ink-muted uppercase">Manual Evaluation</p>
              <p className="mt-1 text-lg font-bold text-ink-primary">
                {resolvedDisclosureStatus === 'PENDING_EVALUATION'
                  ? `${submission.pending_manual_tasks} task${submission.pending_manual_tasks === 1 ? '' : 's'} pending (${submission.manual_max_points} pts)`
                  : !resultsDisclosed
                    ? `${submission.attempts_remaining ?? 0} retake${(submission.attempts_remaining ?? 0) === 1 ? '' : 's'} remaining`
                    : submission.status === 'EVALUATED'
                      ? `Completed (${submission.manual_score ?? 0} / ${submission.manual_max_points} pts)`
                      : 'Not required'}
              </p>
            </div>
          </div>

          {resolvedDisclosureStatus === 'PENDING_EVALUATION' && (
            <div
              data-testid="submission-disclosure-notice"
              className="mt-4 rounded-[var(--radius-control)] border border-accent-bright/30 bg-accent-primary/10 px-4 py-3 text-sm text-ink-secondary"
            >
              {submission.retake_window_closed
                ? submission.assessment_status === 'ARCHIVED'
                  ? 'This assessment is archived and closed. Short-answer and practical tasks are awaiting manual evaluation; your final results will be available as soon as grading completes.'
                  : 'All permitted attempts have been used. Short-answer and practical tasks are awaiting manual evaluation before your final pass/fail results are released.'
                : `Submitted and awaiting manual evaluation. Final scores and outcomes also remain withheld until your retake window closes (${submission.attempts_remaining ?? 0} retake${(submission.attempts_remaining ?? 0) === 1 ? '' : 's'} remaining).`}
            </div>
          )}

          {resolvedDisclosureStatus === 'WITHHELD_RETAKES_OPEN' && (
            <div
              data-testid="submission-disclosure-notice"
              className="mt-4 rounded-[var(--radius-control)] border border-line-strong bg-canvas/70 px-4 py-3 text-sm text-ink-secondary"
            >
              {submission.status === 'EVALUATED'
                ? 'Evaluation is complete, but retakes remain.'
                : 'Submission recorded, and retakes remain.'}{' '}
              Your scores, pass/fail result, and reviewer feedback remain withheld until all
              attempts are exhausted or the assessment is closed (
              {submission.attempts_remaining ?? 0} retake
              {(submission.attempts_remaining ?? 0) === 1 ? '' : 's'} remaining).
            </div>
          )}

          {resultsDisclosed && (
            <div
              data-testid="submission-disclosure-notice"
              className="mt-4 rounded-[var(--radius-control)] border border-status-verified/30 bg-status-verified/10 px-4 py-3 text-sm text-ink-secondary"
            >
              {submission.assessment_status === 'ARCHIVED'
                ? 'This assessment is archived and closed. Final results and any verified skill evidence are now available.'
                : 'All permitted attempts are exhausted. Final results and any verified skill evidence are now available.'}
            </div>
          )}

          {resultsDisclosed && submission.status === 'EVALUATED' && submission.overall_feedback && (
            <div className="mt-4 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 px-4 py-3 text-sm text-ink-secondary">
              <p className="font-mono text-[11px] text-ink-muted uppercase">Reviewer Feedback</p>
              <p className="mt-1 whitespace-pre-line text-ink-primary">
                {submission.overall_feedback}
              </p>
            </div>
          )}

          {submission.responses_snapshot.length > 0 && (
            <div className="mt-5 space-y-2">
              <p className="font-mono text-[11px] tracking-wider text-ink-muted uppercase">
                Submitted Task Snapshot
              </p>
              <ul className="space-y-2">
                {submission.responses_snapshot.map((item) => (
                  <li
                    key={item.task_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-accent-bright">
                        Task {item.order}
                      </span>
                      <span className="font-medium text-ink-primary">{item.task_title}</span>
                      <TaskTypeBadge taskType={item.task_type} />
                      {!item.is_answered && <Badge variant="neutral">Unanswered</Badge>}
                    </div>
                    <span className="font-mono text-xs text-ink-secondary">
                      {item.evaluation_status === 'AUTO_SCORED'
                        ? `Auto-scored (${item.max_points} pts max)`
                        : `Pending manual evaluation (${item.max_points} pts)`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line-subtle pt-4">
            <Link
              to="/candidate/passport"
              className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-white hover:bg-accent-bright"
            >
              View Skill Passport
            </Link>
            <Link
              to="/assessments"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle px-4 py-2 text-sm font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
            >
              Back to Assessments
            </Link>
            {assessment && (
              <Link
                to={`/assessments/${assessment.id}`}
                className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle px-4 py-2 text-sm font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
              >
                View Assessment Overview
              </Link>
            )}
          </div>
        </Card>
      )}

      {tasks.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-4">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                Assessment Tasks
              </h2>
              <span className="font-mono text-xs text-ink-secondary">
                {Object.keys(savedByTaskId).length}/{tasks.length} saved
              </span>
            </div>

            <nav aria-label="Assessment task navigation" className="mt-3 space-y-2">
              {tasks.map((task, idx) => {
                const isSelected = idx === activeTaskIndex;
                const isDirty = !isReadOnly && dirtyTaskIds.has(task.id);
                const isSaved = Boolean(savedByTaskId[task.id]);

                return (
                  <button
                    key={task.id}
                    type="button"
                    aria-current={isSelected ? 'step' : undefined}
                    onClick={() => {
                      setActiveTaskIndex(idx);
                      setSaveMessage(null);
                      setSaveError(null);
                    }}
                    className={`w-full rounded-[var(--radius-control)] border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-accent-bright bg-elevated text-ink-primary'
                        : 'border-line-subtle bg-canvas/40 text-ink-secondary hover:bg-elevated/60 hover:text-ink-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-accent-bright">
                        Task {task.order}
                      </span>
                      <span className="font-mono text-[11px] text-ink-muted">
                        {isSubmitted
                          ? isSaved
                            ? 'Submitted'
                            : 'Not answered'
                          : isDirty
                            ? 'Unsaved'
                            : isSaved
                              ? 'Saved'
                              : `${task.points} pts`}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-ink-primary">{task.title}</p>
                  </button>
                );
              })}
            </nav>
          </Card>
        </aside>

        <section className="lg:col-span-8">
          {activeTask ? (
            <Card className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-accent-bright">
                    Task {activeTaskIndex + 1} of {tasks.length}
                  </span>
                  <TaskTypeBadge taskType={activeTask.task_type} />
                </div>
                <Badge variant="neutral">{activeTask.points} pts</Badge>
              </div>

              <h2 className="mt-3 text-xl font-semibold text-ink-primary">{activeTask.title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                {activeTask.prompt}
              </p>

              {activeTask.criteria.length > 0 && (
                <div className="mt-5 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4">
                  <p className="font-mono text-[11px] text-ink-muted uppercase">
                    Evaluation Criteria
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {activeTask.criteria.map((criterion) => (
                      <li
                        key={criterion.id}
                        className="flex items-start justify-between gap-3 text-xs text-ink-secondary"
                      >
                        <span>
                          <span className="font-medium text-ink-primary">{criterion.title}</span>
                          {criterion.description ? ` — ${criterion.description}` : ''}
                        </span>
                        <span className="shrink-0 font-mono text-ink-muted">
                          {criterion.max_points} pts
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-6">
                {activeTask.task_type === 'MULTIPLE_CHOICE' ? (
                  <fieldset disabled={isReadOnly} className="space-y-2.5">
                    <legend className={labelClassName}>Select one option</legend>
                    <div className="mt-2 space-y-2.5">
                      {activeTask.options.map((option) => {
                        const checked = activeDraft.selected_option_id === option.id;
                        return (
                          <label
                            key={option.id}
                            className={`flex items-start gap-3 rounded-[var(--radius-control)] border p-3.5 text-sm transition-colors ${
                              isReadOnly ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
                            } ${
                              checked
                                ? 'border-accent-bright bg-accent-primary/10 text-ink-primary'
                                : 'border-line-subtle bg-canvas/60 text-ink-secondary hover:border-line-strong'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`task-${activeTask.id}`}
                              value={option.id}
                              checked={checked}
                              disabled={isReadOnly}
                              onChange={() =>
                                updateDraft(activeTask.id, { selected_option_id: option.id })
                              }
                              className="mt-0.5 accent-cyan-400"
                            />
                            <span>{option.text}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ) : activeTask.task_type === 'SHORT_ANSWER' ? (
                  <div>
                    <label htmlFor={`response-${activeTask.id}`} className={labelClassName}>
                      Short Answer Response
                    </label>
                    <input
                      id={`response-${activeTask.id}`}
                      type="text"
                      disabled={isReadOnly}
                      value={activeDraft.response_text}
                      onChange={(event) =>
                        updateDraft(activeTask.id, { response_text: event.target.value })
                      }
                      placeholder="Enter your concise answer..."
                      className={`mt-1.5 ${inputClassName}`}
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor={`response-${activeTask.id}`} className={labelClassName}>
                      Practical Response
                    </label>
                    <textarea
                      id={`response-${activeTask.id}`}
                      rows={8}
                      disabled={isReadOnly}
                      value={activeDraft.response_text}
                      onChange={(event) =>
                        updateDraft(activeTask.id, { response_text: event.target.value })
                      }
                      placeholder="Write your practical solution, reasoning, or implementation notes..."
                      className={`mt-1.5 ${inputClassName}`}
                    />
                  </div>
                )}
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="mt-4 rounded-[var(--radius-control)] border border-status-danger/40 bg-status-danger/10 px-4 py-2.5 text-sm text-rose-200"
                >
                  {saveError}
                </div>
              )}

              {saveMessage && (
                <div
                  role="status"
                  className="mt-4 rounded-[var(--radius-control)] border border-status-verified/40 bg-status-verified/10 px-4 py-2.5 text-sm text-emerald-200"
                >
                  {saveMessage}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-5">
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={activeTaskIndex === 0}
                    onClick={() => {
                      setActiveTaskIndex((idx) => Math.max(0, idx - 1));
                      setSaveMessage(null);
                      setSaveError(null);
                    }}
                  >
                    Previous Task
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={activeTaskIndex >= tasks.length - 1}
                    onClick={() => {
                      setActiveTaskIndex((idx) => Math.min(tasks.length - 1, idx + 1));
                      setSaveMessage(null);
                      setSaveError(null);
                    }}
                  >
                    Next Task
                  </Button>
                </div>

                <Button
                  variant="primary"
                  disabled={isReadOnly || saving || submitting}
                  onClick={() => void handleSaveTask(activeTask)}
                >
                  {saving ? 'Saving Progress...' : 'Save Progress'}
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="p-6">
              <p className="text-sm text-ink-secondary">This assessment has no tasks configured.</p>
            </Card>
          )}
        </section>
      </div>
      ) : isSubmitted && submission ? (
        <Card className="p-6">
          <h2 className="text-base font-semibold text-ink-primary">
            Recorded Responses (Read-Only)
          </h2>
          {submission.responses_snapshot.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {submission.responses_snapshot.map((item) => (
                <li
                  key={item.task_id}
                  className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-accent-bright">
                        Task {item.order}
                      </span>
                      <span className="text-sm font-semibold text-ink-primary">
                        {item.task_title}
                      </span>
                      <TaskTypeBadge taskType={item.task_type} />
                    </div>
                    <Badge variant="neutral">{item.max_points} pts</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-ink-secondary">
                    {item.task_type === 'MULTIPLE_CHOICE'
                      ? item.selected_option_text ?? 'No option selected.'
                      : item.response_text || 'No response submitted.'}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-secondary">
              Protected task prompts and options remain hidden in submitted read-only view.
            </p>
          )}
        </Card>
      ) : isExpired ? (
        <Card className="p-6">
          <h2 className="text-base font-semibold text-ink-primary">Attempt Closed (Read-Only)</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Protected task prompts and options are no longer accessible because this attempt has
            expired or the assessment has been archived. {attempt.responses.length} saved response
            {attempt.responses.length === 1 ? ' was' : 's were'} recorded before closure.
          </p>
        </Card>
      ) : (
        <Card className="p-6">
          <p className="text-sm text-ink-secondary">This assessment has no tasks configured.</p>
        </Card>
      )}

      <ConfirmDialog
        open={submitDialogOpen}
        title="Submit assessment attempt?"
        description={
          hasUnsavedChanges
            ? 'You have unsaved edits on this attempt. Submitting now will lock only your previously saved responses and discard unsaved drafts. Save your progress first or confirm final submission.'
            : 'Once submitted, your saved responses are permanently locked and cannot be edited. Multiple-choice tasks will be automatically scored.'
        }
        confirmLabel={submitting ? 'Submitting...' : 'Confirm Submission'}
        cancelLabel="Cancel"
        confirmVariant="primary"
        confirmDisabled={submitting}
        onCancel={() => {
          if (!submitting) {
            setSubmitDialogOpen(false);
          }
        }}
        onConfirm={() => void handleConfirmSubmit()}
      />

      <ConfirmDialog
        open={leaveDialogOpen}
        title="Leave active assessment attempt?"
        description={
          hasUnsavedChanges
            ? 'You have unsaved changes on this attempt. Save progress first or confirm leaving without saving your latest edits.'
            : 'Your attempt timer will keep running while you are away. You can resume until the timer expires.'
        }
        confirmLabel="Leave Attempt"
        cancelLabel="Stay in Attempt"
        confirmVariant="danger"
        onCancel={() => setLeaveDialogOpen(false)}
        onConfirm={() => {
          setLeaveDialogOpen(false);
          navigate(`/assessments/${assessmentId ?? ''}`);
        }}
      />
    </div>
  );
}
