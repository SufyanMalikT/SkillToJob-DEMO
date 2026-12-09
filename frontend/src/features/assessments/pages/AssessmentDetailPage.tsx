import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { AuthApiError } from '../../auth/authApi';
import { getCandidateAssessment, startAssessmentAttempt } from '../assessmentsApi';
import { DifficultyBadge } from '../components/AssessmentBadges';
import { useCameraIntegrityMonitor } from '../hooks/useCameraIntegrityMonitor';
import {
  getCameraActionLabel,
  getCameraBadgePresentation,
} from '../integrity/cameraDiagnostics';
import type { CameraPolicy, CandidateAssessmentDetail } from '../types';

export function AssessmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [assessment, setAssessment] = useState<CandidateAssessmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadDetail = async () => {
      if (!id) {
        if (active) {
          setError('Assessment identifier is missing.');
          setLoading(false);
        }
        return;
      }
      try {
        const result = await getCandidateAssessment(id);
        if (!active) {
          return;
        }
        setAssessment(result);
        setError(null);
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load assessment details.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadDetail();
    return () => {
      active = false;
    };
  }, [id]);

  const cameraPolicy: CameraPolicy = assessment?.camera_policy ?? 'OPTIONAL';
  const requiresCamera = cameraPolicy === 'REQUIRED';
  const attemptsRemaining = assessment
    ? Math.max(0, assessment.max_attempts - assessment.attempts_used)
    : 0;
  const hasActiveAttempt = Boolean(assessment?.active_attempt_id);
  const canStartNew = Boolean(assessment) && !hasActiveAttempt && attemptsRemaining > 0;

  const {
    status: cameraStatus,
    diagnosticCode: cameraDiagnosticCode,
    statusDetail: cameraStatusDetail,
    videoRef: cameraVideoRef,
    startCameraMonitoring,
    stopCameraMonitoring,
  } = useCameraIntegrityMonitor({
    attemptId: null,
    active: Boolean(assessment && requiresCamera && (canStartNew || hasActiveAttempt)),
    preflightOnly: true,
  });

  const cameraGateSatisfied = !requiresCamera || cameraStatus === 'active';

  const handleStartAttempt = async () => {
    if (!assessment || !cameraGateSatisfied) {
      return;
    }
    setStarting(true);
    setActionError(null);
    try {
      const attempt = await startAssessmentAttempt(
        assessment.id,
        requiresCamera ? { camera_ready: true } : undefined,
      );
      stopCameraMonitoring();
      navigate(`/assessments/${assessment.id}/attempt/${attempt.id}`, {
        state: requiresCamera ? { cameraPreflightPassed: true } : undefined,
      });
    } catch (err) {
      if (err instanceof AuthApiError) {
        setActionError(err.message);
      } else {
        setActionError('Could not start this assessment attempt.');
      }
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading assessment details">
        <span className="sr-only">Loading assessment details...</span>
        <Skeleton className="h-5 w-40" />
        <Card className="space-y-4 p-6 sm:p-8">
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-20 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !assessment) {
    return (
      <div className="space-y-4">
        <Link
          to="/assessments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          &larr; Back to Assessments
        </Link>
        <ErrorAlert message={error ?? 'Published assessment not found.'} />
      </div>
    );
  }

  const preflightBadge = getCameraBadgePresentation(cameraStatus, cameraDiagnosticCode, {
    context: 'preflight',
    isRequired: requiresCamera,
  });

  const cameraActionLabel = getCameraActionLabel(cameraStatus, cameraDiagnosticCode);
  const newTabHref = typeof window !== 'undefined' ? window.location.href : undefined;

  return (
    <div className="space-y-6">
      <nav aria-label="Assessment breadcrumb">
        <Link
          to="/assessments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          &larr; Back to Assessments
        </Link>
      </nav>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
              Assessment Overview
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              {assessment.title}
            </h1>
            <p className="mt-2.5 max-w-prose text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
              {assessment.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={assessment.difficulty} />
            {requiresCamera && <Badge variant="self-reported">Camera Required</Badge>}
            {hasActiveAttempt ? (
              <Badge variant="evidence">Attempt in progress</Badge>
            ) : attemptsRemaining > 0 ? (
              <Badge variant="accent">Ready to start</Badge>
            ) : (
              <Badge variant="neutral">Attempt limit reached</Badge>
            )}
          </div>
        </div>

        {assessment.skills.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-ink-muted">Evaluated skills:</span>
            {assessment.skills.map((skill) => (
              <Badge key={skill.id} variant="neutral">
                {skill.name}
              </Badge>
            ))}
          </div>
        )}

        <dl className="mt-6 grid grid-cols-2 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-subtle sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Duration</dt>
            <dd className="mt-1 text-base font-semibold text-ink-primary tabular-nums">
              {assessment.duration_minutes} minutes
            </dd>
          </div>
          <div className="border-l border-line-subtle p-4 sm:border-l-0">
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Tasks</dt>
            <dd className="mt-1 text-base font-semibold text-ink-primary tabular-nums">
              {assessment.task_count}
            </dd>
          </div>
          <div className="p-4">
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Passing Score</dt>
            <dd className="mt-1 text-base font-semibold text-ink-primary tabular-nums">
              {assessment.passing_score}%
            </dd>
          </div>
          <div className="border-l border-line-subtle p-4 sm:border-l-0">
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Attempts</dt>
            <dd className="mt-1 text-base font-semibold text-ink-primary tabular-nums">
              {assessment.attempts_used} / {assessment.max_attempts} used
            </dd>
          </div>
        </dl>

        {requiresCamera && (canStartNew || hasActiveAttempt) && (
          <section
            aria-label="Required camera monitoring check"
            className="mt-6 rounded-[var(--radius-control)] border border-line-strong bg-subtle p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink-primary">
                Camera Monitoring Required Before Starting
              </h2>
              <Badge variant={preflightBadge.variant}>{preflightBadge.label}</Badge>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              This assessment requires active browser-side camera face detection before you can{' '}
              {hasActiveAttempt ? 'resume' : 'start'} the timed attempt. Frames stay in your browser
              to check only whether zero, one, or multiple faces are visible—no images, video, or
              biometric identity data are uploaded or stored.
            </p>

            <video
              ref={cameraVideoRef}
              muted
              playsInline
              aria-label="Pre-attempt local camera check preview"
              className={
                cameraStatus === 'active'
                  ? 'mt-3 h-28 w-48 rounded-[var(--radius-control)] border border-line-subtle bg-canvas object-cover'
                  : 'hidden'
              }
            />

            {cameraStatusDetail && (
              <p
                role={
                  cameraStatus === 'denied' ||
                  cameraStatus === 'unavailable' ||
                  cameraStatus === 'disconnected'
                    ? 'status'
                    : undefined
                }
                className="mt-2.5 text-xs leading-relaxed text-ink-primary"
              >
                {cameraStatusDetail}
              </p>
            )}

            {cameraStatus === 'off' && (
              <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
                Enable camera monitoring to verify browser permission and local face detection
                before your attempt timer begins.
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {cameraStatus === 'active' ? (
                <p className="text-xs font-medium text-status-verified-fg">
                  Camera check passed. You can now{' '}
                  {hasActiveAttempt ? 'resume your attempt' : 'start this assessment'}.
                </p>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={cameraStatus === 'requesting'}
                    onClick={() => void startCameraMonitoring()}
                  >
                    {cameraActionLabel}
                  </Button>
                  {cameraDiagnosticCode === 'IFRAME_POLICY_BLOCKED' && newTabHref && (
                    <a
                      href={newTabHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClassNames({ variant: 'primary', size: 'sm' })}
                    >
                      Open in New Tab
                    </a>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {actionError && <ErrorAlert message={actionError} className="mt-5" />}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-5">
          <p className="text-sm text-ink-secondary">
            {hasActiveAttempt
              ? requiresCamera && !cameraGateSatisfied
                ? 'Enable camera monitoring above before resuming your active attempt.'
                : 'You currently have an active attempt in progress. Resume before the timer expires.'
              : attemptsRemaining > 0
                ? requiresCamera && !cameraGateSatisfied
                  ? `${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining. Enable camera monitoring above to unlock Start Assessment.`
                  : `${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining. Timer begins immediately when you start.`
                : 'You have reached the maximum attempt limit for this assessment.'}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            {!canStartNew && !hasActiveAttempt && (
              <Link
                to="/assessments"
                className={buttonClassNames({ variant: 'secondary' })}
              >
                Browse Other Assessments
              </Link>
            )}

            {hasActiveAttempt ? (
              <Button
                variant="primary"
                disabled={!cameraGateSatisfied}
                onClick={() => {
                  stopCameraMonitoring();
                  navigate(`/assessments/${assessment.id}/attempt/${assessment.active_attempt_id}`, {
                    state: requiresCamera ? { cameraPreflightPassed: true } : undefined,
                  });
                }}
              >
                Resume Active Attempt
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={!canStartNew || starting || !cameraGateSatisfied}
                onClick={() => void handleStartAttempt()}
              >
                {starting ? 'Starting Attempt...' : 'Start Assessment'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-ink-primary">Instructions</h2>
          <p className="mt-2.5 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
            {assessment.instructions ||
              'Read each task carefully, review the evaluation criteria, and save your progress regularly before the attempt window closes.'}
          </p>
        </Card>

        <Card className="p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-primary">Assessment Structure</h2>
            <Badge variant="neutral">{assessment.task_count} total tasks</Badge>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
            This assessment contains {assessment.task_count} standardized task
            {assessment.task_count === 1 ? '' : 's'}. Task prompts, response options, and evaluation
            criteria are unlocked only after you start an active timed attempt.
          </p>
          <ul className="mt-4 space-y-2 border-t border-line-subtle pt-4 text-xs leading-relaxed text-ink-secondary">
            <li>Save individual task drafts at any point while your timer is active.</li>
            <li>Multiple-choice tasks are auto-scored upon final submission.</li>
            <li>Practical and short-answer tasks undergo structured rubric review.</li>
          </ul>
          <div className="mt-4 border-t border-line-subtle pt-4">
            <h3 className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              Integrity Monitoring Notice
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              {requiresCamera
                ? 'During an active timed attempt, tab visibility and window focus changes are observed, and browser-side camera face detection is required before starting or resuming. Frames are processed locally to detect zero, one, or multiple faces, and no images, video, or biometric identity data are uploaded or stored. If permission is denied, the attempt cannot start, and permission denial is never treated as misconduct.'
                : 'During an active timed attempt, tab visibility and window focus changes are observed. Optional camera-based face detection may be enabled with explicit browser permission; frames are processed locally to detect zero, one, or multiple faces, and no images, video, or biometric identity data are uploaded or stored.'}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
