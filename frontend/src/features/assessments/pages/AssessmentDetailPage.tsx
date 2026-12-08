import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { getCandidateAssessment, startAssessmentAttempt } from '../assessmentsApi';
import { DifficultyBadge, TaskTypeBadge } from '../components/AssessmentBadges';
import type { CandidateAssessmentDetail } from '../types';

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

  const handleStartAttempt = async () => {
    if (!assessment) {
      return;
    }
    setStarting(true);
    setActionError(null);
    try {
      const attempt = await startAssessmentAttempt(assessment.id);
      navigate(`/assessments/${assessment.id}/attempt/${attempt.id}`);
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
      <div className="space-y-6">
        <Skeleton className="h-5 w-40" />
        <Card className="space-y-4 p-6">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </Card>
      </div>
    );
  }

  if (error || !assessment) {
    return (
      <div className="space-y-4">
        <Link
          to="/assessments"
          className="inline-flex items-center text-sm font-medium text-accent-bright hover:underline"
        >
          &larr; Back to Assessments
        </Link>
        <Card className="border-status-danger/40 bg-status-danger/10 p-6" role="alert">
          <p className="text-sm font-medium text-rose-200">
            {error ?? 'Published assessment not found.'}
          </p>
        </Card>
      </div>
    );
  }

  const attemptsRemaining = Math.max(0, assessment.max_attempts - assessment.attempts_used);
  const canStartNew = !assessment.active_attempt_id && attemptsRemaining > 0;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/assessments"
          className="inline-flex items-center text-sm font-medium text-accent-bright hover:underline"
        >
          &larr; Back to Assessments
        </Link>
      </div>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
              Assessment Overview
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              {assessment.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              {assessment.description}
            </p>
          </div>
          <DifficultyBadge difficulty={assessment.difficulty} />
        </div>

        {assessment.skills.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {assessment.skills.map((skill) => (
              <Badge key={skill.id} variant="accent">
                {skill.name}
              </Badge>
            ))}
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-4 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 p-4 sm:grid-cols-4">
          <div>
            <p className="font-mono text-[11px] text-ink-muted uppercase">Duration</p>
            <p className="mt-1 text-base font-semibold text-ink-primary">
              {assessment.duration_minutes} minutes
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] text-ink-muted uppercase">Tasks</p>
            <p className="mt-1 text-base font-semibold text-ink-primary">
              {assessment.tasks.length}
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] text-ink-muted uppercase">Passing Score</p>
            <p className="mt-1 text-base font-semibold text-ink-primary">
              {assessment.passing_score}%
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] text-ink-muted uppercase">Attempts</p>
            <p className="mt-1 text-base font-semibold text-ink-primary">
              {assessment.attempts_used} / {assessment.max_attempts} used
            </p>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mt-5 rounded-[var(--radius-control)] border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-5">
          <p className="text-xs text-ink-muted">
            {assessment.active_attempt_id
              ? 'You currently have an active attempt in progress. Resume before the timer expires.'
              : attemptsRemaining > 0
                ? `${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`
                : 'You have reached the maximum attempt limit for this assessment.'}
          </p>

          {assessment.active_attempt_id ? (
            <Button
              variant="primary"
              onClick={() =>
                navigate(`/assessments/${assessment.id}/attempt/${assessment.active_attempt_id}`)
              }
            >
              Resume Active Attempt
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={!canStartNew || starting}
              onClick={() => void handleStartAttempt()}
            >
              {starting ? 'Starting Attempt...' : 'Start Assessment'}
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-base font-semibold text-ink-primary">Instructions</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
          {assessment.instructions ||
            'Read each task carefully, review the evaluation criteria, and save your progress regularly before the attempt window closes.'}
        </p>
      </Card>

      <Card className="p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink-primary">
            Tasks &amp; Evaluation Criteria
          </h2>
          <Badge variant="neutral">{assessment.tasks.length} total</Badge>
        </div>

        <ol className="mt-4 space-y-4">
          {assessment.tasks.map((task) => (
            <li
              key={task.id}
              className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-accent-bright">
                    Task {task.order}
                  </span>
                  <h3 className="text-sm font-semibold text-ink-primary">{task.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <TaskTypeBadge taskType={task.task_type} />
                  <Badge variant="neutral">{task.points} pts</Badge>
                </div>
              </div>

              {task.criteria.length > 0 && (
                <div className="mt-3 border-t border-line-subtle pt-3">
                  <p className="font-mono text-[11px] text-ink-muted uppercase">
                    Evaluation Rubric
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {task.criteria.map((criterion) => (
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
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
