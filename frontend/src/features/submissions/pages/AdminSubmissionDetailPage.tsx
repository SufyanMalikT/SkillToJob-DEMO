import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { DifficultyBadge, TaskTypeBadge } from '../../assessments/components/AssessmentBadges';
import { ConfirmDialog } from '../../assessments/components/ConfirmDialog';
import { AuthApiError } from '../../auth/authApi';
import { evaluateAdminSubmission, getAdminSubmission } from '../submissionsApi';
import type { AdminSubmissionDetail } from '../types';

function formatTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function AdminSubmissionDetailPage() {
  const { submissionId } = useParams<{ submissionId: string }>();

  const [detail, setDetail] = useState<AdminSubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [criterionInputs, setCriterionInputs] = useState<Record<string, string>>({});
  const [directTaskInputs, setDirectTaskInputs] = useState<Record<string, string>>({});
  const [overallFeedback, setOverallFeedback] = useState('');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [justFinalized, setJustFinalized] = useState(false);
  const submitInFlightRef = useRef(false);

  const hydrateDetail = useCallback((loaded: AdminSubmissionDetail) => {
    setDetail(loaded);
    const critMap: Record<string, string> = {};
    const directMap: Record<string, string> = {};

    for (const task of loaded.tasks) {
      if (task.task_type === 'SHORT_ANSWER' || task.task_type === 'PRACTICAL_TEXT') {
        if (task.criteria.length > 0) {
          for (const crit of task.criteria) {
            const existing = task.manual_evaluation?.criterion_scores.find(
              (c) => c.criterion_id === crit.id,
            );
            critMap[crit.id] = existing !== undefined ? String(existing.score) : '';
          }
        } else {
          directMap[task.task_id] =
            task.manual_evaluation !== null ? String(task.manual_evaluation.task_score) : '';
        }
      }
    }

    setCriterionInputs(critMap);
    setDirectTaskInputs(directMap);
    setOverallFeedback(loaded.overall_feedback ?? '');
  }, []);

  useEffect(() => {
    let active = true;

    const loadDetail = async () => {
      if (!submissionId) {
        if (active) {
          setError('Submission identifier is missing.');
          setLoading(false);
        }
        return;
      }

      try {
        const res = await getAdminSubmission(submissionId);
        if (!active) return;
        hydrateDetail(res);
        setError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load submission details.');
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
  }, [submissionId, hydrateDetail]);

  const isFinalized =
    detail?.status === 'EVALUATED' ||
    detail?.status === 'AUTO_GRADED' ||
    detail?.evaluation !== null;

  const manualTasks = useMemo(() => {
    if (!detail) return [];
    return detail.tasks.filter(
      (t) => t.task_type === 'SHORT_ANSWER' || t.task_type === 'PRACTICAL_TEXT',
    );
  }, [detail]);

  const taskScorePreviews = useMemo(() => {
    const map: Record<string, { rawSum: number; taskScore: number; capped: boolean }> = {};
    for (const task of manualTasks) {
      if (task.manual_evaluation) {
        map[task.task_id] = {
          rawSum: task.manual_evaluation.raw_criterion_score,
          taskScore: task.manual_evaluation.task_score,
          capped: task.manual_evaluation.capped_at_max_points,
        };
        continue;
      }

      if (task.criteria.length > 0) {
        let rawSum = 0;
        for (const crit of task.criteria) {
          const val = Number(criterionInputs[crit.id]);
          if (criterionInputs[crit.id]?.trim() && Number.isFinite(val) && val >= 0) {
            rawSum += val;
          }
        }
        const taskScore = Math.min(task.max_points, rawSum);
        map[task.task_id] = {
          rawSum,
          taskScore,
          capped: rawSum > task.max_points,
        };
      } else {
        const val = Number(directTaskInputs[task.task_id]);
        const valid = directTaskInputs[task.task_id]?.trim() && Number.isFinite(val) && val >= 0;
        const taskScore = valid ? Math.min(task.max_points, val) : 0;
        map[task.task_id] = {
          rawSum: valid ? val : 0,
          taskScore,
          capped: false,
        };
      }
    }
    return map;
  }, [manualTasks, criterionInputs, directTaskInputs]);

  const previewManualTotal = useMemo(() => {
    if (detail?.evaluation) {
      return detail.evaluation.total_manual_score;
    }
    if (detail?.status === 'AUTO_GRADED') {
      return 0;
    }
    return manualTasks.reduce(
      (sum, task) => sum + (taskScorePreviews[task.task_id]?.taskScore ?? 0),
      0,
    );
  }, [detail, manualTasks, taskScorePreviews]);

  const previewFinalScore = (detail?.objective_score ?? 0) + previewManualTotal;
  const previewFinalPercentage =
    detail && detail.total_max_points > 0
      ? Number(((previewFinalScore / detail.total_max_points) * 100).toFixed(2))
      : 0;

  const validateBeforeConfirm = (): {
    criterion_scores: Array<{ task_id: string; criterion_id: string; score: number }>;
    direct_task_scores: Array<{ task_id: string; score: number }>;
  } | null => {
    if (!detail) return null;

    const criterionScores: Array<{ task_id: string; criterion_id: string; score: number }> = [];
    const directTaskScores: Array<{ task_id: string; score: number }> = [];

    for (const task of manualTasks) {
      if (task.criteria.length > 0) {
        for (const crit of task.criteria) {
          const raw = criterionInputs[crit.id]?.trim() ?? '';
          if (!raw) {
            setValidationError(
              `Please enter a score for "${crit.title}" on Task ${task.order} (${task.task_title}).`,
            );
            return null;
          }
          const num = Number(raw);
          if (!Number.isFinite(num)) {
            setValidationError(`Score for "${crit.title}" must be a valid number.`);
            return null;
          }
          if (num < 0 || num > crit.max_points) {
            setValidationError(
              `Score for "${crit.title}" must be between 0 and ${crit.max_points} points.`,
            );
            return null;
          }
          criterionScores.push({
            task_id: task.task_id,
            criterion_id: crit.id,
            score: num,
          });
        }
      } else {
        const raw = directTaskInputs[task.task_id]?.trim() ?? '';
        if (!raw) {
          setValidationError(
            `Please enter a score for manual Task ${task.order} (${task.task_title}).`,
          );
          return null;
        }
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0 || num > task.max_points) {
          setValidationError(
            `Score for "${task.task_title}" must be between 0 and ${task.max_points} points.`,
          );
          return null;
        }
        directTaskScores.push({
          task_id: task.task_id,
          score: num,
        });
      }
    }

    setValidationError(null);
    return { criterion_scores: criterionScores, direct_task_scores: directTaskScores };
  };

  const handleOpenFinalize = () => {
    setSubmitError(null);
    const validated = validateBeforeConfirm();
    if (!validated) {
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmFinalize = async () => {
    if (!detail || isFinalized || submitInFlightRef.current) {
      return;
    }
    const validated = validateBeforeConfirm();
    if (!validated) {
      setConfirmOpen(false);
      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const updated = await evaluateAdminSubmission(detail.id, {
        criterion_scores: validated.criterion_scores,
        direct_task_scores: validated.direct_task_scores,
        overall_feedback: overallFeedback.trim(),
      });
      hydrateDetail(updated);
      setJustFinalized(true);
      setConfirmOpen(false);
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof AuthApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to finalize evaluation. Please try again.');
      }
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-5 w-44" />
        <Card className="space-y-4 p-6">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-24 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/submissions"
          className="inline-flex items-center text-sm font-medium text-accent-bright hover:underline"
        >
          &larr; Back to Review Queue
        </Link>
        <Card className="border-status-danger/40 bg-status-danger/10 p-6" role="alert">
          <p className="text-sm font-medium text-rose-200">
            {error ?? 'Submission could not be found.'}
          </p>
        </Card>
      </div>
    );
  }

  const displayedFinalScore = detail.evaluation ? detail.evaluation.final_score : previewFinalScore;
  const displayedFinalPercentage = detail.evaluation
    ? detail.evaluation.final_percentage
    : previewFinalPercentage;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/submissions"
          className="inline-flex items-center text-sm font-medium text-accent-bright hover:underline"
        >
          &larr; Back to Review Queue
        </Link>
      </div>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
                Submission Review &bull; Attempt #{detail.attempt_number}
              </p>
              <DifficultyBadge difficulty={detail.assessment.difficulty} />
              {detail.status === 'PENDING_EVALUATION' ? (
                <Badge variant="accent">Pending Evaluation</Badge>
              ) : detail.passed ? (
                <Badge variant="verified">Passed ({detail.passing_score}% required)</Badge>
              ) : detail.status === 'AUTO_GRADED' && detail.passed === null ? (
                <Badge variant="neutral">Auto-Graded</Badge>
              ) : (
                <Badge variant="self-reported">
                  Not Passed ({detail.passing_score}% required)
                </Badge>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              {detail.assessment.title}
            </h1>

            <p className="text-sm text-ink-secondary">
              Candidate:{' '}
              <span className="font-semibold text-ink-primary">{detail.candidate.full_name}</span>{' '}
              <span className="text-ink-muted">({detail.candidate.email})</span>
            </p>
            <p className="text-xs text-ink-muted">
              Submitted on {formatTimestamp(detail.submitted_at)}
              {detail.evaluation
                ? ` • Evaluated by ${detail.evaluation.reviewer_name} on ${formatTimestamp(detail.evaluation.reviewed_at)}`
                : ''}
            </p>
          </div>

          {detail.assessment.skills.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {detail.assessment.skills.map((skill) => (
                <Badge key={skill.id} variant="neutral">
                  {skill.name}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
            <p className="font-mono text-[11px] text-ink-muted uppercase">Objective Score</p>
            <p data-testid="detail-objective-score" className="mt-1 text-lg font-bold text-ink-primary">
              {detail.objective_max_points > 0
                ? `${detail.objective_score} / ${detail.objective_max_points} pts`
                : '0 / 0 pts'}
            </p>
          </div>

          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
            <p className="font-mono text-[11px] text-ink-muted uppercase">
              {isFinalized ? 'Manual Score' : 'Manual Score (Draft)'}
            </p>
            <p data-testid="detail-manual-score" className="mt-1 text-lg font-bold text-ink-primary">
              {previewManualTotal} / {detail.manual_max_points} pts
            </p>
          </div>

          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
            <p className="font-mono text-[11px] text-ink-muted uppercase">
              {isFinalized ? 'Final Score' : 'Projected Final'}
            </p>
            <p data-testid="detail-final-score" className="mt-1 text-lg font-bold text-ink-primary">
              {displayedFinalScore} / {detail.total_max_points} pts
            </p>
          </div>

          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/70 p-4">
            <p className="font-mono text-[11px] text-ink-muted uppercase">
              {isFinalized ? 'Final Result' : 'Projected %'}
            </p>
            <p
              data-testid="detail-final-percentage"
              className="mt-1 text-lg font-bold text-ink-primary"
            >
              {displayedFinalPercentage}%{' '}
              <span className="text-xs font-normal text-ink-muted">
                ({detail.passing_score}% pass)
              </span>
            </p>
          </div>
        </div>
      </Card>

      {justFinalized && (
        <Card className="border-status-verified/40 bg-status-verified/10 p-4" role="status">
          <p className="text-sm font-medium text-emerald-200">
            Evaluation finalized and recorded. Final result:{' '}
            {detail.passed ? 'Passed' : 'Not Passed'} ({displayedFinalPercentage}%).
          </p>
        </Card>
      )}

      {isFinalized && detail.evaluation && (
        <Card className="p-6" role="region" aria-label="Skill verification outcome">
          <h2 className="text-base font-semibold text-ink-primary">Skill Verification Outcome</h2>
          {detail.passed ? (
            <div className="mt-3 space-y-3">
              {detail.verified_skills.length > 0 ? (
                <div>
                  <p className="text-xs text-ink-secondary">
                    Matching candidate profile skills marked as verified:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {detail.verified_skills.map((skill) => (
                      <Badge key={skill.id} variant="verified">
                        {skill.name} — Verified
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-secondary">
                  No matching skills on the candidate&apos;s profile required updating.
                </p>
              )}

              {detail.unmatched_assessment_skills.length > 0 && (
                <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3.5 text-xs text-ink-secondary">
                  <p className="font-medium text-ink-primary">
                    Assessment skills not present in candidate&apos;s profile (left unmodified):
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {detail.unmatched_assessment_skills.map((skill) => (
                      <Badge key={skill.id} variant="neutral">
                        {skill.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-secondary">
              Candidate skills were not verified because the final score ({displayedFinalPercentage}
              %) did not meet the {detail.passing_score}% passing threshold.
            </p>
          )}
        </Card>
      )}

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-ink-primary">
          Submitted Task Responses &amp; Rubric Scoring
        </h2>

        {detail.tasks.map((task) => {
          const isManual =
            task.task_type === 'SHORT_ANSWER' || task.task_type === 'PRACTICAL_TEXT';
          const preview = taskScorePreviews[task.task_id];

          return (
            <Card key={task.task_id} className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-accent-bright">
                    Task {task.order}
                  </span>
                  <TaskTypeBadge taskType={task.task_type} />
                  {!task.is_answered && <Badge variant="neutral">Unanswered</Badge>}
                </div>

                <Badge variant="neutral">
                  {isManual
                    ? `${preview?.taskScore ?? 0} / ${task.max_points} pts`
                    : `${task.score ?? 0} / ${task.max_points} pts (Auto-scored)`}
                </Badge>
              </div>

              <h3 className="mt-2.5 text-base font-semibold text-ink-primary">{task.task_title}</h3>
              {task.prompt && (
                <p className="mt-1.5 whitespace-pre-line text-sm text-ink-secondary">
                  {task.prompt}
                </p>
              )}

              <div className="mt-4 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 p-4">
                <p className="font-mono text-[11px] text-ink-muted uppercase">
                  Candidate Submitted Response (Immutable Snapshot)
                </p>
                {task.task_type === 'MULTIPLE_CHOICE' ? (
                  <p className="mt-2 text-sm text-ink-primary">
                    {task.selected_option_text
                      ? `Selected: ${task.selected_option_text}`
                      : 'No option selected.'}
                  </p>
                ) : (
                  <p className="mt-2 whitespace-pre-line text-sm text-ink-primary">
                    {task.response_text.trim() ? task.response_text : 'No response submitted.'}
                  </p>
                )}
              </div>

              {isManual && (
                <div className="mt-5 space-y-3 border-t border-line-subtle pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                      Evaluation Rubric
                    </p>
                    {preview?.capped && (
                      <span className="text-xs text-amber-300">
                        Sum ({preview.rawSum} pts) capped at task maximum ({task.max_points} pts)
                      </span>
                    )}
                  </div>

                  {task.criteria.length > 0 ? (
                    <div className="space-y-3">
                      {task.criteria.map((criterion) => {
                        const inputId = `criterion-score-${criterion.id}`;
                        return (
                          <div
                            key={criterion.id}
                            className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="space-y-0.5">
                              <label htmlFor={inputId} className="text-sm font-medium text-ink-primary">
                                {criterion.title}
                              </label>
                              {criterion.description && (
                                <p className="text-xs text-ink-secondary">
                                  {criterion.description}
                                </p>
                              )}
                              <p className="font-mono text-[11px] text-ink-muted">
                                Max {criterion.max_points} pts
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <input
                                id={inputId}
                                type="number"
                                min={0}
                                max={criterion.max_points}
                                step="any"
                                disabled={isFinalized || submitting}
                                value={criterionInputs[criterion.id] ?? ''}
                                onChange={(event) => {
                                  setValidationError(null);
                                  setSubmitError(null);
                                  setCriterionInputs((prev) => ({
                                    ...prev,
                                    [criterion.id]: event.target.value,
                                  }));
                                }}
                                aria-label={`Score for ${criterion.title}`}
                                placeholder="0"
                                className={`w-24 text-right font-mono ${inputClassName}`}
                              />
                              <span className="font-mono text-xs text-ink-muted">
                                / {criterion.max_points}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <label
                          htmlFor={`direct-task-score-${task.task_id}`}
                          className="text-sm font-medium text-ink-primary"
                        >
                          Direct Task Score
                        </label>
                        <p className="text-xs text-ink-secondary">
                          No rubric criteria were configured for this task. Enter a score between 0
                          and {task.max_points} points.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <input
                          id={`direct-task-score-${task.task_id}`}
                          type="number"
                          min={0}
                          max={task.max_points}
                          step="any"
                          disabled={isFinalized || submitting}
                          value={directTaskInputs[task.task_id] ?? ''}
                          onChange={(event) => {
                            setValidationError(null);
                            setSubmitError(null);
                            setDirectTaskInputs((prev) => ({
                              ...prev,
                              [task.task_id]: event.target.value,
                            }));
                          }}
                          aria-label={`Direct score for ${task.task_title}`}
                          placeholder="0"
                          className={`w-24 text-right font-mono ${inputClassName}`}
                        />
                        <span className="font-mono text-xs text-ink-muted">
                          / {task.max_points}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Card className="p-6">
        <h2 className="text-base font-semibold text-ink-primary">
          Overall Feedback &amp; Final Decision
        </h2>

        <div className="mt-4">
          <label htmlFor="overall-evaluation-feedback" className={labelClassName}>
            Overall Feedback
          </label>
          <textarea
            id="overall-evaluation-feedback"
            rows={4}
            disabled={isFinalized || submitting}
            value={overallFeedback}
            onChange={(event) => setOverallFeedback(event.target.value)}
            placeholder="Summarize strengths, technical gaps, and rubric observations for the candidate record..."
            className={`mt-1.5 ${inputClassName}`}
          />
        </div>

        {(validationError || submitError) && (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-control)] border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-rose-200"
          >
            {validationError ?? submitError}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-4">
          <p className="text-xs text-ink-secondary">
            {isFinalized
              ? 'This evaluation is finalized and locked.'
              : `Projected total: ${displayedFinalScore} / ${detail.total_max_points} pts (${displayedFinalPercentage}%). Passing threshold: ${detail.passing_score}%.`}
          </p>

          {!isFinalized && (
            <Button variant="primary" disabled={submitting} onClick={handleOpenFinalize}>
              {submitting ? 'Finalizing...' : 'Finalize Evaluation'}
            </Button>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title="Finalize submission evaluation?"
        description={`This will permanently finalize the evaluation with a final score of ${displayedFinalScore} / ${detail.total_max_points} pts (${displayedFinalPercentage}%) and ${
          displayedFinalScore * 100 >= detail.passing_score * detail.total_max_points
            ? 'mark the candidate as Passed (verifying matching profile skills).'
            : 'mark the candidate as Not Passed.'
        }`}
        confirmLabel={submitting ? 'Finalizing...' : 'Confirm Finalization'}
        cancelLabel="Review Scores"
        confirmVariant="primary"
        confirmDisabled={submitting}
        onCancel={() => {
          if (!submitting) {
            setConfirmOpen(false);
          }
        }}
        onConfirm={() => void handleConfirmFinalize()}
      />
    </div>
  );
}
