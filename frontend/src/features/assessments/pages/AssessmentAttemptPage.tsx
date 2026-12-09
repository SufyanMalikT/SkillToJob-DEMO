import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert, SuccessBanner } from '../../../components/ui/StateFeedback';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import {
  getAttemptTasks,
  getCandidateAssessment,
  getCandidateAttempt,
  getCandidateAttemptAppeal,
  getCandidateAttemptIntegrityReview,
  listCandidateAttempts,
  saveAttemptResponse,
  submitAssessmentAttempt,
  submitCandidateAttemptAppeal,
} from '../assessmentsApi';
import { DifficultyBadge, TaskTypeBadge } from '../components/AssessmentBadges';
import { CandidateIntegrityReviewCard } from '../components/CandidateIntegrityReviewCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IntegrityMonitorPanel } from '../components/IntegrityMonitorPanel';
import { SubmissionSummaryCard } from '../components/SubmissionSummaryCard';
import { useCameraIntegrityMonitor } from '../hooks/useCameraIntegrityMonitor';
import { useScreenIntegrityMonitor } from '../hooks/useScreenIntegrityMonitor';
import {
  getCameraActionLabel,
  getCameraBadgePresentation,
} from '../integrity/cameraDiagnostics';
import type {
  AssessmentAttempt,
  AssessmentSubmission,
  AttemptResponse,
  CameraPolicy,
  CandidateAssessmentDetail,
  CandidateIntegrityAppealState,
  CandidateIntegrityReview,
  CandidateTask,
} from '../types';

interface LocalTaskDraft {
  response_text: string;
  selected_option_id: string;
}

const LOW_TIME_THRESHOLD_SECONDS = 300;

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
  const location = useLocation();
  const navigate = useNavigate();
  const preflightPassed = Boolean(
    (location.state as { cameraPreflightPassed?: boolean } | null)?.cameraPreflightPassed,
  );
  const autoPreflightTriedRef = useRef(false);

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

  const [integrityReview, setIntegrityReview] = useState<CandidateIntegrityReview | null>(null);
  const [integrityReviewLoading, setIntegrityReviewLoading] = useState(false);
  const [integrityReviewError, setIntegrityReviewError] = useState<string | null>(null);
  const [appealState, setAppealState] = useState<CandidateIntegrityAppealState | null>(null);
  const [appealLoading, setAppealLoading] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealSubmitError, setAppealSubmitError] = useState<string | null>(null);
  const [justSubmittedAppeal, setJustSubmittedAppeal] = useState(false);

  const loadAppealState = useCallback(async (targetAttemptId: string, isCancelled?: () => boolean) => {
    setAppealLoading(true);
    setAppealError(null);
    try {
      const nextAppealState = await getCandidateAttemptAppeal(targetAttemptId);
      if (isCancelled?.()) {
        return;
      }
      setAppealState(nextAppealState);
    } catch (err) {
      if (isCancelled?.()) {
        return;
      }
      setAppealState(null);
      if (err instanceof AuthApiError) {
        setAppealError(err.message);
      } else {
        setAppealError('Unable to load integrity appeal status.');
      }
    } finally {
      if (!isCancelled?.()) {
        setAppealLoading(false);
      }
    }
  }, []);

  const loadIntegrityReview = useCallback(
    async (targetAttemptId: string, isCancelled?: () => boolean) => {
      setIntegrityReviewLoading(true);
      setIntegrityReviewError(null);
      try {
        const reviewData = await getCandidateAttemptIntegrityReview(targetAttemptId);
        if (isCancelled?.()) {
          return;
        }
        setIntegrityReview(reviewData);
        if (reviewData.has_review) {
          void loadAppealState(targetAttemptId, isCancelled);
        } else {
          setAppealState(null);
          setAppealError(null);
        }
      } catch (err) {
        if (isCancelled?.()) {
          return;
        }
        setIntegrityReview(null);
        setAppealState(null);
        if (err instanceof AuthApiError) {
          setIntegrityReviewError(err.message);
        } else {
          setIntegrityReviewError('Unable to load integrity review status.');
        }
      } finally {
        if (!isCancelled?.()) {
          setIntegrityReviewLoading(false);
        }
      }
    },
    [loadAppealState],
  );

  const handleSubmitAppeal = useCallback(
    async (explanation: string) => {
      if (!attempt) {
        return;
      }
      setAppealSubmitError(null);
      try {
        const created = await submitCandidateAttemptAppeal(attempt.id, explanation);
        setAppealState(created);
        setJustSubmittedAppeal(true);
      } catch (err) {
        if (err instanceof AuthApiError) {
          setAppealSubmitError(err.message);
        } else {
          setAppealSubmitError('Unable to submit your appeal right now. Please try again.');
        }
        throw err;
      }
    },
    [attempt],
  );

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
          setIntegrityReview(null);
          setIntegrityReviewError(null);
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
          if (!attemptHasTimeLeft || Boolean(loadedAttempt.integrity_review_required)) {
            void loadIntegrityReview(loadedAttempt.id, () => !active);
          } else {
            setIntegrityReview(null);
            setIntegrityReviewError(null);
            setAppealState(null);
            setAppealError(null);
          }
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
  }, [assessmentId, routeAttemptId, hydrateAttemptData, loadIntegrityReview]);

  const isSubmitted = attempt?.status === 'SUBMITTED' || submission !== null;
  const isExpired =
    !isSubmitted &&
    (attempt?.status === 'EXPIRED' || (attempt !== null && remainingSeconds <= 0));
  const isReadOnly = isExpired || isSubmitted;
  const isLowTime = !isReadOnly && remainingSeconds > 0 && remainingSeconds <= LOW_TIME_THRESHOLD_SECONDS;
  const monitoringActive = Boolean(attempt && !isReadOnly && attempt.status === 'IN_PROGRESS');
  const resolvedCameraPolicy: CameraPolicy =
    assessment?.camera_policy ?? attempt?.assessment_camera_policy ?? 'OPTIONAL';
  const isCameraRequired = resolvedCameraPolicy === 'REQUIRED';

  const screenMonitor = useScreenIntegrityMonitor({
    attemptId: attempt?.id ?? null,
    active: monitoringActive,
  });
  const cameraMonitor = useCameraIntegrityMonitor({
    attemptId: attempt?.id ?? null,
    active: monitoringActive,
  });

  const { startCameraMonitoring } = cameraMonitor;

  useEffect(() => {
    if (
      !preflightPassed ||
      !monitoringActive ||
      !isCameraRequired ||
      autoPreflightTriedRef.current
    ) {
      return;
    }
    autoPreflightTriedRef.current = true;
    void Promise.resolve().then(() => startCameraMonitoring());
  }, [preflightPassed, monitoringActive, isCameraRequired, startCameraMonitoring]);

  const isCameraGateBlocking =
    monitoringActive &&
    isCameraRequired &&
    cameraMonitor.status !== 'active' &&
    !cameraMonitor.hasActivatedInSession;

  const hasMidAttemptCameraDisconnect =
    monitoringActive &&
    isCameraRequired &&
    cameraMonitor.hasActivatedInSession &&
    cameraMonitor.status === 'disconnected';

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
      void loadIntegrityReview(attempt.id);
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
      <div className="space-y-6" role="status" aria-label="Loading assessment workspace">
        <span className="sr-only">Loading assessment workspace...</span>
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-64 lg:col-span-4" />
          <Skeleton className="h-80 lg:col-span-8" />
        </div>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="space-y-4">
        <Link
          to={assessmentId ? `/assessments/${assessmentId}` : '/assessments'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          &larr; Back to Assessment
        </Link>
        <ErrorAlert message={error ?? 'Unable to open attempt workspace.'} />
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
    <Badge variant="danger">Expired</Badge>
  ) : (
    <Badge variant="evidence">In Progress</Badge>
  );

  const savedTasksCount = tasks.filter((task) => Boolean(savedByTaskId[task.id])).length;
  const activeTaskIsDirty = activeTask ? !isReadOnly && dirtyTaskIds.has(activeTask.id) : false;
  const activeTaskIsSaved = activeTask ? Boolean(savedByTaskId[activeTask.id]) : false;

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-xs font-semibold tracking-wider text-accent-primary uppercase">
                Attempt #{attempt.attempt_number}
              </p>
              <DifficultyBadge difficulty={resolvedDifficulty} />
              {isCameraRequired && <Badge variant="self-reported">Camera Required</Badge>}
              {attemptStatusBadge}
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-ink-primary sm:text-2xl">
              {resolvedTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div
              className={`rounded-[var(--radius-control)] border px-3.5 py-2 text-right ${
                isSubmitted
                  ? 'border-accent-primary/30 bg-accent-tint'
                  : isExpired
                    ? 'border-status-danger-border bg-status-danger-bg'
                    : isLowTime
                      ? 'border-status-self-reported-border bg-status-self-reported-bg'
                      : 'border-line-strong bg-subtle'
              }`}
            >
              <span className="block font-mono text-[10px] tracking-wider text-ink-muted uppercase">
                {isSubmitted ? 'Attempt Status' : 'Time Remaining'}
              </span>
              <span
                data-testid="attempt-timer"
                className={`font-mono text-base font-bold tabular-nums sm:text-lg ${
                  isExpired
                    ? 'text-status-danger-fg'
                    : isLowTime
                      ? 'text-status-self-reported-fg'
                      : 'text-ink-primary'
                }`}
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
                disabled={isReadOnly || isCameraGateBlocking || saving || submitting}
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
          <p className="leading-relaxed">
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

          {tasks.length > 0 && (
            <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] tabular-nums">
              <span className="text-ink-primary">
                {savedTasksCount}/{tasks.length} saved
              </span>
              {!isReadOnly && hasUnsavedChanges && (
                <span className="rounded border border-status-self-reported-border bg-status-self-reported-bg px-1.5 py-0.5 font-medium text-status-self-reported-fg">
                  {dirtyTaskIds.size} unsaved
                </span>
              )}
            </div>
          )}
        </div>
      </Card>

      {submitError && <ErrorAlert message={submitError} />}

      {isExpired && (
        <div
          role="alert"
          className="rounded-[var(--radius-panel)] border border-status-self-reported-border bg-status-self-reported-bg px-4 py-3 text-sm font-medium text-status-self-reported-fg"
        >
          This attempt timer has expired. Saved responses remain visible in read-only mode.
        </div>
      )}

      {hasMidAttemptCameraDisconnect && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-status-danger-border bg-status-danger-bg px-4 py-3 text-sm text-status-danger-fg"
        >
          <div className="max-w-3xl">
            <p className="font-semibold">Camera monitoring interrupted</p>
            <p className="mt-0.5 text-xs leading-relaxed opacity-95">
              Your camera connection ended unexpectedly during this required-camera attempt. This
              interruption has been logged for review, your attempt has not been failed, and you
              can reconnect your camera or continue submitting your saved responses.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void cameraMonitor.startCameraMonitoring()}
          >
            Reconnect Camera
          </Button>
        </div>
      )}

      {submission && (
        <SubmissionSummaryCard
          submission={submission}
          assessment={assessment}
          justSubmitted={justSubmitted}
          resolvedDisclosureStatus={resolvedDisclosureStatus}
          resultsDisclosed={resultsDisclosed}
          formattedSubmittedAt={formatSubmissionTimestamp(submission.submitted_at)}
        />
      )}

      {(isReadOnly || integrityReview?.has_review || Boolean(integrityReviewError)) && (
        <CandidateIntegrityReviewCard
          review={integrityReview}
          loading={integrityReviewLoading}
          error={integrityReviewError}
          fallbackAssessmentTitle={resolvedTitle}
          fallbackAttemptNumber={attempt.attempt_number}
          onRetry={() => void loadIntegrityReview(attempt.id)}
          appealState={appealState}
          appealLoading={appealLoading}
          appealError={appealError}
          onRetryAppeal={() => void loadAppealState(attempt.id)}
          onSubmitAppeal={handleSubmitAppeal}
          appealSubmitError={appealSubmitError}
          justSubmittedAppeal={justSubmittedAppeal}
        />
      )}

      {tasks.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="space-y-4 lg:sticky lg:top-6 lg:col-span-4 lg:self-start">
            {!isCameraGateBlocking && (
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-3">
                  <h2 className="font-mono text-xs font-semibold tracking-wider text-ink-muted uppercase">
                    Assessment Tasks
                  </h2>
                  <span className="font-mono text-xs text-ink-secondary tabular-nums">
                    {savedTasksCount}/{tasks.length} saved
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
                            ? 'border-accent-primary bg-accent-tint text-ink-primary'
                            : 'border-line-subtle bg-subtle/60 text-ink-secondary hover:border-line-strong hover:bg-elevated hover:text-ink-primary'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-accent-primary">
                            Task {task.order}
                          </span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              isSubmitted
                                ? isSaved
                                  ? 'text-accent-primary'
                                  : 'text-ink-muted'
                                : isDirty
                                  ? 'font-semibold text-status-self-reported-fg'
                                  : isSaved
                                    ? 'font-medium text-status-verified-fg'
                                    : 'text-ink-muted'
                            }`}
                          >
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
            )}

            <IntegrityMonitorPanel
              monitoringActive={monitoringActive}
              cameraPolicy={resolvedCameraPolicy}
              screenMonitor={screenMonitor}
              cameraStatus={cameraMonitor.status}
              cameraDiagnosticCode={cameraMonitor.diagnosticCode}
              cameraFaceCondition={cameraMonitor.faceCondition}
              cameraStatusDetail={cameraMonitor.statusDetail}
              cameraVideoRef={cameraMonitor.videoRef}
              onStartCamera={cameraMonitor.startCameraMonitoring}
              onStopCamera={cameraMonitor.stopCameraMonitoring}
            />
          </aside>

          <section className="lg:col-span-8">
            {isCameraGateBlocking ? (
              (() => {
                const gateBadge = getCameraBadgePresentation(
                  cameraMonitor.status,
                  cameraMonitor.diagnosticCode,
                  { context: 'gate', isRequired: isCameraRequired },
                );
                const gateActionLabel = getCameraActionLabel(
                  cameraMonitor.status,
                  cameraMonitor.diagnosticCode,
                );
                const newTabHref =
                  typeof window !== 'undefined' ? window.location.href : undefined;

                return (
                  <Card className="p-6 sm:p-7" aria-label="Camera monitoring required gate">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-4">
                      <div>
                        <p className="font-mono text-xs font-semibold tracking-wider text-accent-primary uppercase">
                          Pre-Access Check
                        </p>
                        <h2 className="mt-1 text-xl font-semibold text-ink-primary">
                          Camera Monitoring Required to Continue
                        </h2>
                      </div>
                      <Badge variant={gateBadge.variant}>{gateBadge.label}</Badge>
                    </div>

                    <p className="mt-4 max-w-prose text-sm leading-relaxed text-ink-secondary">
                      This assessment enforces required browser-side camera face detection. Enable
                      camera monitoring before viewing or answering tasks. Frames are processed
                      locally to detect zero, one, or multiple faces, and no images, video, or
                      biometric identity data are uploaded or stored.
                    </p>

                    {cameraMonitor.statusDetail && (
                      <p
                        role={
                          cameraMonitor.status === 'denied' ||
                          cameraMonitor.status === 'unavailable' ||
                          cameraMonitor.status === 'disconnected'
                            ? 'status'
                            : undefined
                        }
                        className="mt-3 rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-ink-primary"
                      >
                        {cameraMonitor.statusDetail}
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        variant="primary"
                        disabled={cameraMonitor.status === 'requesting'}
                        onClick={() => void cameraMonitor.startCameraMonitoring()}
                      >
                        {gateActionLabel}
                      </Button>
                      {cameraMonitor.diagnosticCode === 'IFRAME_POLICY_BLOCKED' && newTabHref && (
                        <a
                          href={newTabHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonClassNames({ variant: 'secondary' })}
                        >
                          Open in New Tab
                        </a>
                      )}
                      <Link
                        to={assessmentId ? `/assessments/${assessmentId}` : '/assessments'}
                        className={buttonClassNames({ variant: 'secondary' })}
                      >
                        Back to Assessment Details
                      </Link>
                    </div>
                  </Card>
                );
              })()
            ) : activeTask ? (
              <Card className="p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-accent-primary tabular-nums">
                      Task {activeTaskIndex + 1} of {tasks.length}
                    </span>
                    <TaskTypeBadge taskType={activeTask.task_type} />
                  </div>
                  <div className="flex items-center gap-2">
                    {!isReadOnly && activeTaskIsDirty && (
                      <Badge variant="self-reported">Unsaved edits</Badge>
                    )}
                    {!isReadOnly && !activeTaskIsDirty && activeTaskIsSaved && (
                      <Badge variant="verified">Saved</Badge>
                    )}
                    <Badge variant="neutral">{activeTask.points} pts</Badge>
                  </div>
                </div>

                <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink-primary">
                  {activeTask.title}
                </h2>
                <p className="mt-2.5 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
                  {activeTask.prompt}
                </p>

                {activeTask.criteria.length > 0 && (
                  <div className="mt-5 rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-4">
                    <p className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                      Evaluation Criteria
                    </p>
                    <ul className="mt-2.5 divide-y divide-line-subtle">
                      {activeTask.criteria.map((criterion) => (
                        <li
                          key={criterion.id}
                          className="flex items-start justify-between gap-3 py-2 text-xs leading-relaxed text-ink-secondary first:pt-0 last:pb-0"
                        >
                          <span>
                            <span className="font-semibold text-ink-primary">{criterion.title}</span>
                            {criterion.description ? ` — ${criterion.description}` : ''}
                          </span>
                          <span className="shrink-0 font-mono text-ink-muted tabular-nums">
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
                                  ? 'border-accent-primary bg-accent-tint text-ink-primary ring-1 ring-accent-primary/25'
                                  : 'border-line-subtle bg-surface text-ink-secondary hover:border-line-strong hover:bg-subtle hover:text-ink-primary'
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
                                className="mt-0.5 h-4 w-4 shrink-0 accent-accent-primary"
                              />
                              <span className="leading-relaxed">{option.text}</span>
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
                        rows={10}
                        disabled={isReadOnly}
                        value={activeDraft.response_text}
                        onChange={(event) =>
                          updateDraft(activeTask.id, { response_text: event.target.value })
                        }
                        placeholder="Write your practical solution, reasoning, or implementation notes..."
                        className={`mt-1.5 min-h-[14rem] leading-relaxed ${inputClassName}`}
                      />
                      <p className="mt-1.5 text-right font-mono text-[11px] text-ink-muted tabular-nums">
                        {activeDraft.response_text.length} characters
                      </p>
                    </div>
                  )}
                </div>

                {saveError && <ErrorAlert message={saveError} className="mt-4" />}

                {saveMessage && <SuccessBanner message={saveMessage} className="mt-4" />}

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
                  className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-accent-primary">
                        Task {item.order}
                      </span>
                      <span className="text-sm font-semibold text-ink-primary">
                        {item.task_title}
                      </span>
                      <TaskTypeBadge taskType={item.task_type} />
                    </div>
                    <Badge variant="neutral">{item.max_points} pts</Badge>
                  </div>
                  <p className="mt-2.5 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink-primary">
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
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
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
