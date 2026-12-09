import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import { getSkillsSummary, getTaskCriteria, paginate, serializeCriterion } from './assessments.ts';
import { buildAttemptIntegrityMetadataSummary } from './integrityReview.ts';
import {
  calculatePercentage,
  hasMetPassingThreshold,
  nowIso,
  reconcileAssessmentEvidence,
  store,
  type CriterionEvaluationScore,
  type SubmissionEvaluationRecord,
  type SubmissionRecord,
  type TaskManualEvaluation,
} from './store.ts';

const evaluatingSubmissions = new Set<string>();

function cloneEvaluation(evaluation: SubmissionEvaluationRecord): SubmissionEvaluationRecord {
  return {
    ...evaluation,
    task_evaluations: evaluation.task_evaluations.map((te) => ({
      ...te,
      criterion_scores: te.criterion_scores.map((cs) => ({ ...cs })),
    })),
    verified_skill_ids: [...evaluation.verified_skill_ids],
    unmatched_assessment_skill_ids: [...evaluation.unmatched_assessment_skill_ids],
  };
}

function serializeAdminSubmissionSummary(submission: SubmissionRecord) {
  const candidate = store.users.get(submission.candidate_id);
  const assessment = store.assessments.get(submission.assessment_id);
  const attempt = store.attempts.get(submission.attempt_id);
  const candidateName = candidate
    ? `${candidate.first_name} ${candidate.last_name}`.trim() || candidate.email
    : 'Unknown Candidate';

  return {
    id: submission.id,
    attempt_id: submission.attempt_id,
    assessment_id: submission.assessment_id,
    assessment_title: assessment?.title ?? submission.assessment_title,
    attempt_number: submission.attempt_number,
    candidate: {
      id: submission.candidate_id,
      first_name: candidate?.first_name ?? '',
      last_name: candidate?.last_name ?? '',
      full_name: candidateName,
      email: candidate?.email ?? '',
    },
    status: submission.status,
    submitted_at: submission.submitted_at,
    passing_score: submission.passing_score,
    objective_score: submission.objective_score,
    objective_max_points: submission.objective_max_points,
    objective_percentage: submission.objective_percentage,
    manual_max_points: submission.manual_max_points,
    total_max_points: submission.total_max_points,
    requires_manual_evaluation: submission.requires_manual_evaluation,
    pending_manual_tasks: submission.pending_manual_tasks,
    answered_tasks: submission.answered_tasks,
    total_tasks: submission.total_tasks,
    manual_score: submission.manual_score,
    final_score: submission.final_score,
    final_percentage: submission.final_percentage,
    passed: submission.passed,
    reviewer_id: submission.reviewer_id,
    reviewed_at: submission.reviewed_at,
    ...buildAttemptIntegrityMetadataSummary(submission.attempt_id, attempt),
  };
}

function serializeAdminSubmissionDetail(submission: SubmissionRecord) {
  const summary = serializeAdminSubmissionSummary(submission);
  const assessment = store.assessments.get(submission.assessment_id);
  const evaluation = submission.evaluation ? cloneEvaluation(submission.evaluation) : null;
  const taskEvalById = new Map<string, TaskManualEvaluation>();
  if (evaluation) {
    for (const te of evaluation.task_evaluations) {
      taskEvalById.set(te.task_id, te);
    }
  }

  // Read submitted answers strictly from the immutable responses_snapshot.
  const tasks = [...submission.responses_snapshot]
    .sort((a, b) => a.order - b.order)
    .map((snap) => {
      const taskRecord = store.tasks.get(snap.task_id);
      const isManual =
        snap.task_type === 'SHORT_ANSWER' || snap.task_type === 'PRACTICAL_TEXT';
      const criteria = isManual ? getTaskCriteria(snap.task_id).map(serializeCriterion) : [];
      const taskEval = taskEvalById.get(snap.task_id) ?? null;

      return {
        task_id: snap.task_id,
        task_title: snap.task_title,
        task_type: snap.task_type,
        order: snap.order,
        max_points: snap.max_points,
        prompt: taskRecord?.prompt ?? '',
        response_text: snap.response_text,
        selected_option_id: snap.selected_option_id,
        selected_option_text: snap.selected_option_text,
        is_answered: snap.is_answered,
        evaluation_status: snap.evaluation_status,
        score: snap.score,
        is_correct: snap.is_correct,
        criteria,
        manual_evaluation: taskEval
          ? {
              ...taskEval,
              criterion_scores: taskEval.criterion_scores.map((cs) => ({ ...cs })),
            }
          : null,
      };
    });

  return {
    ...summary,
    assessment: {
      id: submission.assessment_id,
      title: assessment?.title ?? submission.assessment_title,
      difficulty: assessment?.difficulty ?? 'INTERMEDIATE',
      duration_minutes: assessment?.duration_minutes ?? 0,
      passing_score: submission.passing_score,
      skills: getSkillsSummary(
        submission.assessment_skill_ids.length > 0
          ? submission.assessment_skill_ids
          : (assessment?.skillIds ?? []),
      ),
    },
    overall_feedback: submission.overall_feedback,
    evaluation,
    verified_skills: evaluation ? getSkillsSummary(evaluation.verified_skill_ids) : [],
    unmatched_assessment_skills: evaluation
      ? getSkillsSummary(evaluation.unmatched_assessment_skill_ids)
      : [],
    responses_snapshot: submission.responses_snapshot.map((item) => ({ ...item })),
    tasks,
  };
}

export const evaluationsRouter = Router();

evaluationsRouter.get(
  '/admin/submissions/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawStatus =
      typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let items = Array.from(store.submissions.values());

    if (rawStatus === 'PENDING' || rawStatus === 'PENDING_EVALUATION') {
      items = items.filter((sub) => sub.status === 'PENDING_EVALUATION');
    } else if (rawStatus === 'EVALUATED') {
      items = items.filter((sub) => sub.status === 'EVALUATED' || sub.status === 'AUTO_GRADED');
    } else if (rawStatus === 'AUTO_GRADED') {
      items = items.filter((sub) => sub.status === 'AUTO_GRADED');
    }

    let summaries = items
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
      .map(serializeAdminSubmissionSummary);

    if (search) {
      summaries = summaries.filter(
        (item) =>
          item.candidate.full_name.toLowerCase().includes(search) ||
          item.candidate.email.toLowerCase().includes(search) ||
          item.assessment_title.toLowerCase().includes(search),
      );
    }

    res.status(200).json(paginate(summaries, req.query.page, '/api/v1/admin/submissions/'));
  },
);

evaluationsRouter.get(
  '/admin/submissions/:submissionId/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const submission = store.submissions.get(String(req.params.submissionId));
    if (!submission) {
      res.status(404).json({ detail: 'Submission not found.' });
      return;
    }
    res.status(200).json(serializeAdminSubmissionDetail(submission));
  },
);

evaluationsRouter.post(
  '/admin/submissions/:submissionId/evaluate/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const submissionId = String(req.params.submissionId);
    const submission = store.submissions.get(submissionId);
    if (!submission) {
      res.status(404).json({ detail: 'Submission not found.' });
      return;
    }

    if (evaluatingSubmissions.has(submission.id)) {
      res.status(400).json({ detail: 'This submission has already been finalized.' });
      return;
    }

    evaluatingSubmissions.add(submission.id);
    try {
      const attempt = store.attempts.get(submission.attempt_id);
      if (
        !attempt ||
        attempt.candidateId !== submission.candidate_id ||
        attempt.assessmentId !== submission.assessment_id
      ) {
        res.status(400).json({
          detail: 'Submission integrity error: referenced attempt or candidate mismatch.',
        });
        return;
      }

      const candidate = store.users.get(submission.candidate_id);
      const assessment = store.assessments.get(submission.assessment_id);
      if (!candidate || !assessment) {
        res.status(404).json({ detail: 'Associated candidate or assessment not found.' });
        return;
      }

      if (
        submission.status === 'EVALUATED' ||
        submission.reviewed_at !== null ||
        submission.evaluation !== null
      ) {
        res.status(400).json({ detail: 'This submission has already been finalized.' });
        return;
      }

      if (submission.status === 'AUTO_GRADED' || !submission.requires_manual_evaluation) {
        res.status(400).json({
          detail: 'This submission does not require manual evaluation and is already finalized.',
        });
        return;
      }

      const rawBody = req.body;
      if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
        res.status(400).json({ detail: 'Invalid evaluation payload.' });
        return;
      }
      const body = rawBody as Record<string, unknown>;

      if (body.overall_feedback !== undefined && typeof body.overall_feedback !== 'string') {
        res.status(400).json({ overall_feedback: ['Overall feedback must be a string.'] });
        return;
      }
      const overallFeedback =
        typeof body.overall_feedback === 'string' ? body.overall_feedback.trim() : '';
      if (overallFeedback.length > 5000) {
        res.status(400).json({
          overall_feedback: ['Overall feedback cannot exceed 5000 characters.'],
        });
        return;
      }

      if (body.criterion_scores !== undefined && !Array.isArray(body.criterion_scores)) {
        res.status(400).json({ criterion_scores: ['criterion_scores must be an array.'] });
        return;
      }
      if (body.direct_task_scores !== undefined && !Array.isArray(body.direct_task_scores)) {
        res.status(400).json({ direct_task_scores: ['direct_task_scores must be an array.'] });
        return;
      }

      const rawCriterionScores = (body.criterion_scores ?? []) as unknown[];
      const rawDirectTaskScores = (body.direct_task_scores ?? []) as unknown[];

      const manualTasks = [...submission.responses_snapshot]
        .filter((s) => s.task_type === 'SHORT_ANSWER' || s.task_type === 'PRACTICAL_TEXT')
        .sort((a, b) => a.order - b.order);

      const manualTaskMap = new Map(manualTasks.map((t) => [t.task_id, t]));
      const taskCriteriaMap = new Map(
        manualTasks.map((t) => [t.task_id, getTaskCriteria(t.task_id)]),
      );
      const validCriterionMap = new Map<
        string,
        {
          criterion: ReturnType<typeof getTaskCriteria>[number];
          taskSnap: (typeof manualTasks)[number];
        }
      >();
      for (const taskSnap of manualTasks) {
        for (const criterion of taskCriteriaMap.get(taskSnap.task_id) ?? []) {
          validCriterionMap.set(criterion.id, { criterion, taskSnap });
        }
      }

      const scoredByCriterionId = new Map<string, number>();
      for (const item of rawCriterionScores) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          res.status(400).json({
            criterion_scores: ['Each criterion score entry must be an object.'],
          });
          return;
        }
        const entry = item as Record<string, unknown>;
        const criterionId =
          typeof entry.criterion_id === 'string' ? entry.criterion_id.trim() : '';
        if (!criterionId) {
          res.status(400).json({ criterion_scores: ['criterion_id is required.'] });
          return;
        }
        if (scoredByCriterionId.has(criterionId)) {
          res.status(400).json({
            criterion_scores: [`Duplicate criterion_id provided: ${criterionId}`],
          });
          return;
        }

        const matched = validCriterionMap.get(criterionId);
        if (!matched) {
          res.status(400).json({
            criterion_scores: [
              `Unexpected or invalid criterion_id for manual tasks: ${criterionId}`,
            ],
          });
          return;
        }

        if (entry.task_id !== undefined) {
          const suppliedTaskId =
            typeof entry.task_id === 'string' ? entry.task_id.trim() : '';
          if (suppliedTaskId !== matched.criterion.taskId) {
            res.status(400).json({
              criterion_scores: [
                `Criterion ${criterionId} does not belong to task ${suppliedTaskId || '(empty)'}.`,
              ],
            });
            return;
          }
        }

        const score = entry.score;
        if (typeof score !== 'number' || !Number.isFinite(score)) {
          res.status(400).json({
            criterion_scores: [`Score for "${matched.criterion.title}" must be a valid number.`],
          });
          return;
        }
        if (score < 0) {
          res.status(400).json({
            criterion_scores: [`Score for "${matched.criterion.title}" cannot be negative.`],
          });
          return;
        }
        if (score > matched.criterion.max_points) {
          res.status(400).json({
            criterion_scores: [
              `Score for "${matched.criterion.title}" cannot exceed ${matched.criterion.max_points} points.`,
            ],
          });
          return;
        }

        scoredByCriterionId.set(criterionId, score);
      }

      const directScoreByTaskId = new Map<string, number>();
      for (const item of rawDirectTaskScores) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          res.status(400).json({
            direct_task_scores: ['Each direct task score entry must be an object.'],
          });
          return;
        }
        const entry = item as Record<string, unknown>;
        const taskId = typeof entry.task_id === 'string' ? entry.task_id.trim() : '';
        if (!taskId) {
          res.status(400).json({ direct_task_scores: ['task_id is required.'] });
          return;
        }
        if (directScoreByTaskId.has(taskId)) {
          res.status(400).json({
            direct_task_scores: [`Duplicate task_id provided: ${taskId}`],
          });
          return;
        }

        const taskSnap = manualTaskMap.get(taskId);
        if (!taskSnap) {
          res.status(400).json({
            direct_task_scores: [`Task ${taskId} is not a manual task in this submission.`],
          });
          return;
        }
        const taskCriteria = taskCriteriaMap.get(taskId) ?? [];
        if (taskCriteria.length > 0) {
          res.status(400).json({
            direct_task_scores: [
              `Task "${taskSnap.task_title}" defines rubric criteria and must be scored by criterion.`,
            ],
          });
          return;
        }

        const score = entry.score;
        if (typeof score !== 'number' || !Number.isFinite(score)) {
          res.status(400).json({
            direct_task_scores: [`Score for "${taskSnap.task_title}" must be a valid number.`],
          });
          return;
        }
        if (score < 0 || score > taskSnap.max_points) {
          res.status(400).json({
            direct_task_scores: [
              `Score for "${taskSnap.task_title}" must be between 0 and ${taskSnap.max_points}.`,
            ],
          });
          return;
        }

        directScoreByTaskId.set(taskId, score);
      }

      // Ensure every manual task and criterion is evaluated
      for (const taskSnap of manualTasks) {
        const criteria = taskCriteriaMap.get(taskSnap.task_id) ?? [];
        if (criteria.length > 0) {
          for (const criterion of criteria) {
            if (!scoredByCriterionId.has(criterion.id)) {
              res.status(400).json({
                detail: `All manual tasks must be evaluated before finalizing. Missing score for "${criterion.title}" on "${taskSnap.task_title}".`,
              });
              return;
            }
          }
        } else if (!directScoreByTaskId.has(taskSnap.task_id)) {
          res.status(400).json({
            detail: `All manual tasks must be evaluated before finalizing. Missing score for "${taskSnap.task_title}".`,
          });
          return;
        }
      }

      let totalManualScore = 0;
      const taskEvaluations: TaskManualEvaluation[] = manualTasks.map((taskSnap) => {
        const criteria = taskCriteriaMap.get(taskSnap.task_id) ?? [];
        if (criteria.length > 0) {
          const criterionScores: CriterionEvaluationScore[] = criteria.map((criterion) => ({
            criterion_id: criterion.id,
            criterion_title: criterion.title,
            max_points: criterion.max_points,
            score: scoredByCriterionId.get(criterion.id)!,
          }));
          const rawCriterionScore = criterionScores.reduce((sum, cs) => sum + cs.score, 0);
          const taskScore = Math.min(taskSnap.max_points, rawCriterionScore);
          totalManualScore += taskScore;

          return {
            task_id: taskSnap.task_id,
            task_title: taskSnap.task_title,
            task_type: taskSnap.task_type,
            max_points: taskSnap.max_points,
            raw_criterion_score: rawCriterionScore,
            task_score: taskScore,
            capped_at_max_points: rawCriterionScore > taskSnap.max_points,
            criterion_scores: criterionScores,
          };
        }

        const directScore = directScoreByTaskId.get(taskSnap.task_id)!;
        totalManualScore += directScore;
        return {
          task_id: taskSnap.task_id,
          task_title: taskSnap.task_title,
          task_type: taskSnap.task_type,
          max_points: taskSnap.max_points,
          raw_criterion_score: directScore,
          task_score: directScore,
          capped_at_max_points: false,
          criterion_scores: [],
        };
      });

      const finalScore = submission.objective_score + totalManualScore;
      const finalPercentage =
        calculatePercentage(finalScore, submission.total_max_points) ?? 0;
      const passed = hasMetPassingThreshold(
        finalScore,
        submission.total_max_points,
        submission.passing_score,
      );

      const ts = nowIso();
      const reviewer = req.user!;
      const reviewerName = `${reviewer.first_name} ${reviewer.last_name}`.trim() || reviewer.email;

      submission.status = 'EVALUATED';
      submission.passed = passed;
      submission.manual_score = totalManualScore;
      submission.final_score = finalScore;
      submission.final_percentage = finalPercentage;
      submission.reviewer_id = reviewer.id;
      submission.reviewed_at = ts;
      submission.overall_feedback = overallFeedback;
      submission.updated_at = ts;

      const reconcileOutcome = reconcileAssessmentEvidence(candidate.id, assessment.id, ts);
      const verifiedSkillIds =
        passed && reconcileOutcome.finalized ? reconcileOutcome.verifiedSkillIds : [];
      const unmatchedAssessmentSkillIds =
        passed && reconcileOutcome.finalized ? reconcileOutcome.unmatchedSkillIds : [];

      const evaluation: SubmissionEvaluationRecord = {
        id: randomUUID(),
        submission_id: submission.id,
        attempt_id: submission.attempt_id,
        candidate_id: submission.candidate_id,
        reviewer_id: reviewer.id,
        reviewer_name: reviewerName,
        reviewer_email: reviewer.email,
        reviewed_at: ts,
        overall_feedback: overallFeedback,
        objective_score: submission.objective_score,
        total_manual_score: totalManualScore,
        final_score: finalScore,
        total_max_points: submission.total_max_points,
        final_percentage: finalPercentage,
        passing_score: submission.passing_score,
        passed,
        task_evaluations: taskEvaluations,
        verified_skill_ids: verifiedSkillIds,
        unmatched_assessment_skill_ids: unmatchedAssessmentSkillIds,
      };

      store.evaluations.set(evaluation.id, evaluation);
      submission.evaluation = evaluation;

      res.status(200).json(serializeAdminSubmissionDetail(submission));
    } finally {
      evaluatingSubmissions.delete(submission.id);
    }
  },
);
