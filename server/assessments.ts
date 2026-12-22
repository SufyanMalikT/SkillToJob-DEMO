import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  calculatePercentage,
  ensureIntegrityReviewForAttempt,
  expireStaleAttempts,
  findIntegrityReviewByAttemptId,
  getSubmissionDisclosureState,
  hasMetPassingThreshold,
  nowIso,
  reconcileAssessmentEvidence,
  resolveCameraPolicy,
  slugify,
  store,
  type AssessmentAttemptRecord,
  type AssessmentDifficulty,
  type AssessmentRecord,
  type AssessmentTaskRecord,
  type AttemptResponseRecord,
  type CameraPolicy,
  type EvaluationCriterionRecord,
  type SubmissionRecord,
  type SubmissionStatus,
  type SubmissionTaskSnapshot,
  type TaskConfig,
  type TaskType,
} from './store.ts';

const PAGE_SIZE = 10;
const submittingAttempts = new Set<string>();
const VALID_DIFFICULTIES = new Set<AssessmentDifficulty>([
  'BEGINNER',
  'INTERMEDIATE',
  'ADVANCED',
  'EXPERT',
]);
const VALID_CAMERA_POLICIES = new Set<CameraPolicy>(['OPTIONAL', 'REQUIRED']);
const VALID_TASK_TYPES = new Set<TaskType>([
  'MULTIPLE_CHOICE',
  'SHORT_ANSWER',
  'PRACTICAL_TEXT',
]);

function validateMultipleChoiceConfig(rawConfig: unknown): {
  config?: TaskConfig;
  error?: string;
} {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    return { error: 'Multiple choice tasks require a valid config object.' };
  }
  const configObj = rawConfig as TaskConfig;
  const options = Array.isArray(configObj.options) ? configObj.options : [];
  if (options.length < 2) {
    return { error: 'Multiple choice tasks require at least two options.' };
  }
  const seen = new Set<string>();
  const cleanedOptions: Array<{ id: string; text: string }> = [];
  for (const opt of options) {
    const optId = String(opt?.id ?? '').trim();
    const optText = String(opt?.text ?? '').trim();
    if (!optId || !optText || seen.has(optId)) {
      return { error: 'Each option must contain unique non-empty id and text.' };
    }
    seen.add(optId);
    cleanedOptions.push({ id: optId, text: optText });
  }
  const correctId = String(configObj.correct_option_id ?? '').trim();
  if (!correctId || !seen.has(correctId)) {
    return { error: 'correct_option_id must match one of the configured option IDs.' };
  }
  return {
    config: { ...configObj, options: cleanedOptions, correct_option_id: correctId },
  };
}

export function getAssessmentTasks(assessmentId: string): AssessmentTaskRecord[] {
  return Array.from(store.tasks.values())
    .filter((t) => t.assessmentId === assessmentId)
    .sort((a, b) => a.order - b.order || a.created_at.localeCompare(b.created_at));
}

export function getTaskCriteria(taskId: string): EvaluationCriterionRecord[] {
  return Array.from(store.criteria.values())
    .filter((c) => c.taskId === taskId)
    .sort((a, b) => a.order - b.order || a.created_at.localeCompare(b.created_at));
}

function getAssessmentAttempts(assessmentId: string): AssessmentAttemptRecord[] {
  return Array.from(store.attempts.values()).filter((a) => a.assessmentId === assessmentId);
}

export function getSkillsSummary(skillIds: string[]) {
  return skillIds
    .map((id) => store.skills.get(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .map((s) => ({ id: s.id, name: s.name, category: s.category }));
}

export function serializeCriterion(c: EvaluationCriterionRecord) {
  return {
    id: c.id,
    task: c.taskId,
    title: c.title,
    description: c.description,
    max_points: c.max_points,
    order: c.order,
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}

function serializeAdminTask(t: AssessmentTaskRecord) {
  return {
    id: t.id,
    assessment: t.assessmentId,
    title: t.title,
    prompt: t.prompt,
    task_type: t.task_type,
    order: t.order,
    points: t.points,
    config: t.config,
    criteria: getTaskCriteria(t.id).map(serializeCriterion),
    created_at: t.created_at,
    updated_at: t.updated_at,
  };
}

function serializeAdminAssessmentSummary(a: AssessmentRecord) {
  return {
    id: a.id,
    title: a.title,
    slug: a.slug,
    description: a.description,
    instructions: a.instructions,
    skills: getSkillsSummary(a.skillIds),
    difficulty: a.difficulty,
    duration_minutes: a.duration_minutes,
    max_attempts: a.max_attempts,
    passing_score: a.passing_score,
    camera_policy: resolveCameraPolicy(a.camera_policy),
    status: a.status,
    task_count: getAssessmentTasks(a.id).length,
    attempt_count: getAssessmentAttempts(a.id).length,
    published_at: a.published_at,
    archived_at: a.archived_at,
    created_at: a.created_at,
    updated_at: a.updated_at,
  };
}

function serializeAdminAssessmentDetail(a: AssessmentRecord) {
  return {
    ...serializeAdminAssessmentSummary(a),
    tasks: getAssessmentTasks(a.id).map(serializeAdminTask),
  };
}

function serializeCandidateTask(t: AssessmentTaskRecord) {
  const options =
    t.task_type === 'MULTIPLE_CHOICE' && Array.isArray(t.config.options)
      ? t.config.options.map((opt) => ({ id: String(opt.id), text: String(opt.text) }))
      : [];
  return {
    id: t.id,
    title: t.title,
    prompt: t.prompt,
    task_type: t.task_type,
    order: t.order,
    points: t.points,
    options,
    criteria: getTaskCriteria(t.id).map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      max_points: c.max_points,
      order: c.order,
    })),
  };
}

function serializeCandidateAssessmentSummary(a: AssessmentRecord, candidateId: string) {
  const attempts = Array.from(store.attempts.values()).filter(
    (att) => att.assessmentId === a.id && att.candidateId === candidateId,
  );
  const active = attempts.find(
    (att) => att.status === 'IN_PROGRESS' && Date.parse(att.expires_at) > Date.now(),
  );
  return {
    id: a.id,
    title: a.title,
    slug: a.slug,
    description: a.description,
    skills: getSkillsSummary(a.skillIds),
    difficulty: a.difficulty,
    duration_minutes: a.duration_minutes,
    max_attempts: a.max_attempts,
    passing_score: a.passing_score,
    camera_policy: resolveCameraPolicy(a.camera_policy),
    status: a.status,
    task_count: getAssessmentTasks(a.id).length,
    attempts_used: attempts.length,
    active_attempt_id: active ? active.id : null,
    published_at: a.published_at,
  };
}

function serializeAttemptResponse(r: AttemptResponseRecord) {
  return {
    id: r.id,
    attempt: r.attemptId,
    task_id: r.taskId,
    response_text: r.response_text,
    selected_option_id: r.selected_option_id,
    last_saved_at: r.last_saved_at,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

function findSubmissionByAttemptId(attemptId: string): SubmissionRecord | undefined {
  for (const submission of store.submissions.values()) {
    if (submission.attempt_id === attemptId) {
      return submission;
    }
  }
  return undefined;
}

function serializeCandidateSubmission(submission: SubmissionRecord) {
  const disclosure = getSubmissionDisclosureState(submission);
  const disclosed = disclosure.resultsDisclosed;
  return {
    id: submission.id,
    attempt_id: submission.attempt_id,
    assessment_id: submission.assessment_id,
    assessment_title: submission.assessment_title,
    assessment_skill_ids: [...submission.assessment_skill_ids],
    candidate_id: submission.candidate_id,
    attempt_number: submission.attempt_number,
    status: submission.status,
    submitted_at: submission.submitted_at,
    passing_score: submission.passing_score,
    results_disclosed: disclosed,
    disclosure_status: disclosure.disclosureStatus,
    attempts_used: disclosure.attemptsUsed,
    max_attempts: disclosure.maxAttempts,
    attempts_remaining: disclosure.attemptsRemaining,
    retake_window_closed: disclosure.retakeWindowClosed,
    assessment_status: disclosure.assessmentStatus,
    objective_score: disclosed ? submission.objective_score : null,
    objective_max_points: submission.objective_max_points,
    objective_percentage: disclosed ? submission.objective_percentage : null,
    manual_max_points: submission.manual_max_points,
    total_max_points: submission.total_max_points,
    requires_manual_evaluation: submission.requires_manual_evaluation,
    pending_manual_tasks: submission.pending_manual_tasks,
    answered_tasks: submission.answered_tasks,
    total_tasks: submission.total_tasks,
    passed: disclosed ? submission.passed : null,
    manual_score: disclosed ? submission.manual_score : null,
    final_score: disclosed ? submission.final_score : null,
    final_percentage: disclosed ? submission.final_percentage : null,
    reviewed_at: disclosed ? submission.reviewed_at : null,
    overall_feedback: disclosed ? submission.overall_feedback : null,
    responses_snapshot: submission.responses_snapshot.map((item) => ({
      task_id: item.task_id,
      task_title: item.task_title,
      task_type: item.task_type,
      order: item.order,
      max_points: item.max_points,
      response_text: item.response_text,
      selected_option_id: item.selected_option_id,
      selected_option_text: item.selected_option_text,
      is_answered: item.is_answered,
      evaluation_status: item.evaluation_status,
    })),
    created_at: submission.created_at,
    updated_at: submission.updated_at,
  };
}

function serializeAttempt(attempt: AssessmentAttemptRecord) {
  const assessment = store.assessments.get(attempt.assessmentId);
  const responses = Array.from(store.attemptResponses.values())
    .filter((r) => r.attemptId === attempt.id)
    .map(serializeAttemptResponse);
  const submission = findSubmissionByAttemptId(attempt.id);
  return {
    id: attempt.id,
    assessment: attempt.assessmentId,
    assessment_title: assessment?.title ?? '',
    assessment_difficulty: assessment?.difficulty ?? 'INTERMEDIATE',
    assessment_camera_policy: resolveCameraPolicy(
      attempt.camera_policy ?? assessment?.camera_policy,
    ),
    integrity_review_required: Boolean(attempt.integrity_review_required),
    camera_interrupted_at: attempt.camera_interrupted_at ?? null,
    candidate: attempt.candidateId,
    attempt_number: attempt.attempt_number,
    status: attempt.status,
    started_at: attempt.started_at,
    expires_at: attempt.expires_at,
    responses,
    submission: submission ? serializeCandidateSubmission(submission) : null,
    created_at: attempt.created_at,
    updated_at: attempt.updated_at,
  };
}

export function paginate<T>(items: T[], pageParam: unknown, basePath: string) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.max(1, Number(pageParam) || 1);
  const start = (page - 1) * PAGE_SIZE;
  const results = items.slice(start, start + PAGE_SIZE);
  const hasNext = start + PAGE_SIZE < items.length;
  const hasPrev = page > 1;
  return {
    count: items.length,
    page,
    page_size: PAGE_SIZE,
    total_pages: totalPages,
    next: hasNext ? `${basePath}?page=${page + 1}` : null,
    previous: hasPrev ? `${basePath}?page=${page - 1}` : null,
    results,
  };
}

function generateUniqueSlug(title: string, excludeId?: string): string {
  const base = slugify(title);
  let candidate = base;
  let counter = 2;
  const exists = (s: string) => {
    for (const a of store.assessments.values()) {
      if (a.slug === s && a.id !== excludeId) return true;
    }
    return false;
  };
  while (exists(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

function isStructureMutable(assessment: AssessmentRecord, actionLabel = 'modify'): string | null {
  if (assessment.status === 'ARCHIVED') {
    return `Archived assessments cannot be ${actionLabel}d.`;
  }
  if (getAssessmentAttempts(assessment.id).length > 0) {
    return `Cannot ${actionLabel} an assessment once candidate attempts exist. Archive the assessment instead.`;
  }
  return null;
}

export const assessmentsRouter = Router();

// ---------------- ADMIN ENDPOINTS ----------------
assessmentsRouter.get(
  '/admin/assessments/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const difficulty =
      typeof req.query.difficulty === 'string' ? req.query.difficulty.trim().toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let items = Array.from(store.assessments.values());
    if (statusFilter) items = items.filter((a) => a.status === statusFilter);
    if (difficulty) items = items.filter((a) => a.difficulty === difficulty);
    if (search) {
      items = items.filter(
        (a) =>
          a.title.toLowerCase().includes(search) || a.description.toLowerCase().includes(search),
      );
    }
    items.sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.status(200).json(
      paginate(items.map(serializeAdminAssessmentSummary), req.query.page, '/api/v1/admin/assessments/'),
    );
  },
);

assessmentsRouter.post(
  '/admin/assessments/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const instructions = typeof body.instructions === 'string' ? body.instructions : '';
    const difficultyRaw =
      body.difficulty === undefined
        ? 'INTERMEDIATE'
        : typeof body.difficulty === 'string'
          ? body.difficulty.trim()
          : '';
    const durationMinutes = Number(body.duration_minutes ?? 30);
    const maxAttempts = Number(body.max_attempts ?? 3);
    const passingScore = Number(body.passing_score ?? 70);
    const cameraPolicyRaw =
      body.camera_policy === undefined
        ? 'OPTIONAL'
        : typeof body.camera_policy === 'string'
          ? body.camera_policy.trim()
          : '';

    const errors: Record<string, string[]> = {};
    if (!title) errors.title = ['Assessment title cannot be blank.'];
    if (!description) errors.description = ['Assessment description cannot be blank.'];
    if (body.instructions !== undefined && typeof body.instructions !== 'string') {
      errors.instructions = ['Instructions must be a string.'];
    }
    if (!VALID_DIFFICULTIES.has(difficultyRaw as AssessmentDifficulty)) {
      errors.difficulty = ['Invalid difficulty choice.'];
    }
    if (!VALID_CAMERA_POLICIES.has(cameraPolicyRaw as CameraPolicy)) {
      errors.camera_policy = ['Invalid camera_policy choice. Expected OPTIONAL or REQUIRED.'];
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 480) {
      errors.duration_minutes = ['Duration must be between 1 and 480 minutes.'];
    }
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
      errors.max_attempts = ['Max attempts must be between 1 and 20.'];
    }
    if (!Number.isInteger(passingScore) || passingScore < 1 || passingScore > 100) {
      errors.passing_score = ['Passing score must be between 1 and 100.'];
    }

    let cleanedSkillIds: string[] = [];
    if (body.skill_ids !== undefined) {
      if (!Array.isArray(body.skill_ids)) {
        errors.skill_ids = ['skill_ids must be an array of canonical skill IDs.'];
      } else {
        const deduped = Array.from(new Set(body.skill_ids.map((id) => String(id).trim())));
        const invalidIds = deduped.filter((id) => !id || !store.skills.has(id));
        if (invalidIds.length > 0) {
          errors.skill_ids = ['One or more specified skill IDs do not exist in the catalog.'];
        } else {
          cleanedSkillIds = deduped;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const ts = nowIso();
    const record: AssessmentRecord = {
      id: randomUUID(),
      title,
      slug: generateUniqueSlug(title),
      description,
      instructions,
      skillIds: cleanedSkillIds,
      difficulty: difficultyRaw as AssessmentDifficulty,
      duration_minutes: durationMinutes,
      max_attempts: maxAttempts,
      passing_score: passingScore,
      camera_policy: cameraPolicyRaw as CameraPolicy,
      status: 'DRAFT',
      created_by: req.user!.id,
      published_at: null,
      archived_at: null,
      created_at: ts,
      updated_at: ts,
    };
    store.assessments.set(record.id, record);
    res.status(201).json(serializeAdminAssessmentSummary(record));
  },
);

assessmentsRouter.get(
  '/admin/assessments/:id/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const record = store.assessments.get(String(req.params.id));
    if (!record) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    res.status(200).json(serializeAdminAssessmentDetail(record));
  },
);

assessmentsRouter.patch(
  '/admin/assessments/:id/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const record = store.assessments.get(String(req.params.id));
    if (!record) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(record, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: Record<string, string[]> = {};

    let nextTitle = record.title;
    if (body.title !== undefined) {
      const cleaned = typeof body.title === 'string' ? body.title.trim() : '';
      if (!cleaned) errors.title = ['Assessment title cannot be blank.'];
      else nextTitle = cleaned;
    }

    let nextDescription = record.description;
    if (body.description !== undefined) {
      const cleaned = typeof body.description === 'string' ? body.description.trim() : '';
      if (!cleaned) errors.description = ['Assessment description cannot be blank.'];
      else nextDescription = cleaned;
    }

    let nextInstructions = record.instructions;
    if (body.instructions !== undefined) {
      if (typeof body.instructions !== 'string') {
        errors.instructions = ['Instructions must be a string.'];
      } else {
        nextInstructions = body.instructions;
      }
    }

    let nextDifficulty = record.difficulty;
    if (body.difficulty !== undefined) {
      const diff = typeof body.difficulty === 'string' ? body.difficulty.trim() : '';
      if (!VALID_DIFFICULTIES.has(diff as AssessmentDifficulty)) {
        errors.difficulty = ['Invalid difficulty choice.'];
      } else {
        nextDifficulty = diff as AssessmentDifficulty;
      }
    }

    let nextDuration = record.duration_minutes;
    if (body.duration_minutes !== undefined) {
      const num = Number(body.duration_minutes);
      if (!Number.isInteger(num) || num < 1 || num > 480) {
        errors.duration_minutes = ['Duration must be between 1 and 480 minutes.'];
      } else {
        nextDuration = num;
      }
    }

    let nextMaxAttempts = record.max_attempts;
    if (body.max_attempts !== undefined) {
      const num = Number(body.max_attempts);
      if (!Number.isInteger(num) || num < 1 || num > 20) {
        errors.max_attempts = ['Max attempts must be between 1 and 20.'];
      } else {
        nextMaxAttempts = num;
      }
    }

    let nextPassingScore = record.passing_score;
    if (body.passing_score !== undefined) {
      const num = Number(body.passing_score);
      if (!Number.isInteger(num) || num < 1 || num > 100) {
        errors.passing_score = ['Passing score must be between 1 and 100.'];
      } else {
        nextPassingScore = num;
      }
    }

    let nextCameraPolicy = resolveCameraPolicy(record.camera_policy);
    if (body.camera_policy !== undefined) {
      const policy = typeof body.camera_policy === 'string' ? body.camera_policy.trim() : '';
      if (!VALID_CAMERA_POLICIES.has(policy as CameraPolicy)) {
        errors.camera_policy = ['Invalid camera_policy choice. Expected OPTIONAL or REQUIRED.'];
      } else {
        nextCameraPolicy = policy as CameraPolicy;
      }
    }

    let nextSkillIds = record.skillIds;
    if (body.skill_ids !== undefined) {
      if (!Array.isArray(body.skill_ids)) {
        errors.skill_ids = ['skill_ids must be an array of canonical skill IDs.'];
      } else {
        const deduped = Array.from(new Set(body.skill_ids.map((id) => String(id).trim())));
        const invalidIds = deduped.filter((id) => !id || !store.skills.has(id));
        if (invalidIds.length > 0) {
          errors.skill_ids = ['One or more specified skill IDs do not exist in the catalog.'];
        } else {
          nextSkillIds = deduped;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    record.title = nextTitle;
    record.description = nextDescription;
    record.instructions = nextInstructions;
    record.difficulty = nextDifficulty;
    record.duration_minutes = nextDuration;
    record.max_attempts = nextMaxAttempts;
    record.passing_score = nextPassingScore;
    record.camera_policy = nextCameraPolicy;
    record.skillIds = nextSkillIds;
    record.updated_at = nowIso();
    res.status(200).json(serializeAdminAssessmentDetail(record));
  },
);

assessmentsRouter.delete(
  '/admin/assessments/:id/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id);
    const record = store.assessments.get(id);
    if (!record) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    if (getAssessmentAttempts(id).length > 0) {
      res.status(400).json({
        detail:
          'Assessments with existing candidate attempts cannot be deleted. Archive the assessment instead.',
      });
      return;
    }
    if (record.status === 'PUBLISHED') {
      res.status(400).json({ detail: 'Published assessments must be archived before deletion.' });
      return;
    }
    for (const task of getAssessmentTasks(id)) {
      for (const crit of getTaskCriteria(task.id)) {
        store.criteria.delete(crit.id);
      }
      store.tasks.delete(task.id);
    }
    store.assessments.delete(id);
    res.status(204).send();
  },
);

assessmentsRouter.post(
  '/admin/assessments/:id/publish/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const record = store.assessments.get(String(req.params.id));
    if (!record) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    if (record.status === 'PUBLISHED') {
      res.status(400).json({ status: ['Assessment is already published.'] });
      return;
    }
    if (record.status === 'ARCHIVED') {
      res.status(400).json({ status: ['Archived assessments cannot be published.'] });
      return;
    }
    const tasks = getAssessmentTasks(record.id);
    if (tasks.length === 0) {
      res.status(400).json({ detail: 'Assessment must contain at least one task before publishing.' });
      return;
    }

    const taskErrors: string[] = [];
    for (const task of tasks) {
      if (task.task_type === 'MULTIPLE_CHOICE') {
        const checked = validateMultipleChoiceConfig(task.config);
        if (checked.error) {
          taskErrors.push(`Task "${task.title}": ${checked.error}`);
        }
      }

      const criteria = getTaskCriteria(task.id);
      if (criteria.length > 0) {
        let hasInvalidCriterion = false;
        let totalCriterionPoints = 0;

        for (const criterion of criteria) {
          if (
            !criterion.title.trim() ||
            !Number.isInteger(criterion.max_points) ||
            criterion.max_points < 1
          ) {
            hasInvalidCriterion = true;
          } else {
            totalCriterionPoints += criterion.max_points;
          }
        }

        if (hasInvalidCriterion) {
          taskErrors.push(
            `Task "${task.title}" contains malformed evaluation criteria. Every criterion requires a non-empty title and positive integer max_points.`,
          );
        } else if (totalCriterionPoints < task.points) {
          taskErrors.push(
            `Task "${task.title}" rubric criteria total (${totalCriterionPoints} pts) must be at least the task's ${task.points} maximum points.`,
          );
        }
      }
    }

    if (taskErrors.length > 0) {
      res.status(400).json({
        detail: taskErrors[0],
        tasks: taskErrors,
      });
      return;
    }

    const ts = nowIso();
    record.status = 'PUBLISHED';
    record.published_at = ts;
    record.updated_at = ts;
    res.status(200).json(serializeAdminAssessmentDetail(record));
  },
);

assessmentsRouter.post(
  '/admin/assessments/:id/archive/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const record = store.assessments.get(String(req.params.id));
    if (!record) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    if (record.status === 'ARCHIVED') {
      res.status(400).json({ status: ['Assessment is already archived.'] });
      return;
    }
    const ts = nowIso();
    record.status = 'ARCHIVED';
    record.archived_at = ts;
    record.updated_at = ts;

    const candidateIdsToReconcile = new Set<string>();
    for (const attempt of store.attempts.values()) {
      if (attempt.assessmentId === record.id) {
        if (attempt.status === 'IN_PROGRESS') {
          attempt.status = 'EXPIRED';
          attempt.updated_at = ts;
        }
        candidateIdsToReconcile.add(attempt.candidateId);
      }
    }
    for (const submission of store.submissions.values()) {
      if (submission.assessment_id === record.id) {
        candidateIdsToReconcile.add(submission.candidate_id);
      }
    }
    for (const candidateId of candidateIdsToReconcile) {
      reconcileAssessmentEvidence(candidateId, record.id, ts);
    }

    res.status(200).json(serializeAdminAssessmentDetail(record));
  },
);

assessmentsRouter.post(
  '/admin/assessments/:assessmentPk/tasks/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const assessment = store.assessments.get(String(req.params.assessmentPk));
    if (!assessment) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(assessment, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const taskTypeRaw =
      body.task_type === undefined
        ? 'PRACTICAL_TEXT'
        : typeof body.task_type === 'string'
          ? body.task_type.trim()
          : '';
    const order = Number(body.order ?? 1);
    const points = Number(body.points ?? 10);
    const rawConfig = (body.config ?? {}) as TaskConfig;

    const errors: Record<string, string[]> = {};
    if (!title) errors.title = ['Task title cannot be blank.'];
    if (!prompt) errors.prompt = ['Task prompt cannot be blank.'];
    if (!VALID_TASK_TYPES.has(taskTypeRaw as TaskType)) {
      errors.task_type = ['Invalid task type choice.'];
    }
    if (!Number.isInteger(order) || order < 1) {
      errors.order = ['Task order must be an integer greater than or equal to 1.'];
    } else if (getAssessmentTasks(assessment.id).some((t) => t.order === order)) {
      errors.order = ['A task with this order already exists on this assessment.'];
    }
    if (!Number.isInteger(points) || points < 1 || points > 1000) {
      errors.points = ['Task points must be an integer between 1 and 1000.'];
    }

    let normalizedConfig: TaskConfig = {};
    if (taskTypeRaw === 'MULTIPLE_CHOICE') {
      const checked = validateMultipleChoiceConfig(rawConfig);
      if (checked.error) {
        errors.config = [checked.error];
      } else if (checked.config) {
        normalizedConfig = checked.config;
      }
    } else if (rawConfig && typeof rawConfig === 'object' && !Array.isArray(rawConfig)) {
      normalizedConfig = rawConfig;
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const ts = nowIso();
    const task: AssessmentTaskRecord = {
      id: randomUUID(),
      assessmentId: assessment.id,
      title,
      prompt,
      task_type: taskTypeRaw as TaskType,
      order,
      points,
      config: normalizedConfig,
      created_at: ts,
      updated_at: ts,
    };
    store.tasks.set(task.id, task);
    res.status(201).json(serializeAdminTask(task));
  },
);

assessmentsRouter.patch(
  '/admin/assessments/:assessmentPk/tasks/:taskId/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const assessment = store.assessments.get(String(req.params.assessmentPk));
    const task = store.tasks.get(String(req.params.taskId));
    if (!assessment || !task || task.assessmentId !== assessment.id) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(assessment, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: Record<string, string[]> = {};

    let nextTitle = task.title;
    if (body.title !== undefined) {
      const cleaned = typeof body.title === 'string' ? body.title.trim() : '';
      if (!cleaned) errors.title = ['Task title cannot be blank.'];
      else nextTitle = cleaned;
    }

    let nextPrompt = task.prompt;
    if (body.prompt !== undefined) {
      const cleaned = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!cleaned) errors.prompt = ['Task prompt cannot be blank.'];
      else nextPrompt = cleaned;
    }

    let nextTaskType = task.task_type;
    if (body.task_type !== undefined) {
      const tt = typeof body.task_type === 'string' ? body.task_type.trim() : '';
      if (!VALID_TASK_TYPES.has(tt as TaskType)) {
        errors.task_type = ['Invalid task type choice.'];
      } else {
        nextTaskType = tt as TaskType;
      }
    }

    let nextOrder = task.order;
    if (body.order !== undefined) {
      const num = Number(body.order);
      if (!Number.isInteger(num) || num < 1) {
        errors.order = ['Task order must be an integer greater than or equal to 1.'];
      } else if (
        getAssessmentTasks(assessment.id).some((t) => t.id !== task.id && t.order === num)
      ) {
        errors.order = ['A task with this order already exists on this assessment.'];
      } else {
        nextOrder = num;
      }
    }

    let nextPoints = task.points;
    if (body.points !== undefined) {
      const num = Number(body.points);
      if (!Number.isInteger(num) || num < 1 || num > 1000) {
        errors.points = ['Task points must be an integer between 1 and 1000.'];
      } else {
        nextPoints = num;
      }
    }

    let nextConfig = task.config;
    if (body.config !== undefined) {
      if (!body.config || typeof body.config !== 'object' || Array.isArray(body.config)) {
        errors.config = ['Task config must be an object.'];
      } else {
        nextConfig = body.config as TaskConfig;
      }
    }

    if (!errors.task_type && !errors.config) {
      if (nextTaskType === 'MULTIPLE_CHOICE') {
        const checked = validateMultipleChoiceConfig(nextConfig);
        if (checked.error) {
          errors.config = [checked.error];
        } else if (checked.config) {
          nextConfig = checked.config;
        }
      } else if (body.task_type !== undefined && task.task_type === 'MULTIPLE_CHOICE' && body.config === undefined) {
        nextConfig = {};
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    task.title = nextTitle;
    task.prompt = nextPrompt;
    task.task_type = nextTaskType;
    task.order = nextOrder;
    task.points = nextPoints;
    task.config = nextConfig;
    task.updated_at = nowIso();
    res.status(200).json(serializeAdminTask(task));
  },
);

assessmentsRouter.delete(
  '/admin/assessments/:assessmentPk/tasks/:taskId/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const assessment = store.assessments.get(String(req.params.assessmentPk));
    const task = store.tasks.get(String(req.params.taskId));
    if (!assessment || !task || task.assessmentId !== assessment.id) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(assessment, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }
    if (assessment.status === 'PUBLISHED' && getAssessmentTasks(assessment.id).length <= 1) {
      res.status(400).json({ detail: 'A published assessment must retain at least one task.' });
      return;
    }
    for (const crit of getTaskCriteria(task.id)) {
      store.criteria.delete(crit.id);
    }
    store.tasks.delete(task.id);
    res.status(204).send();
  },
);

assessmentsRouter.post(
  '/admin/assessments/:assessmentPk/tasks/:taskPk/criteria/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const assessment = store.assessments.get(String(req.params.assessmentPk));
    const task = store.tasks.get(String(req.params.taskPk));
    if (!assessment || !task || task.assessmentId !== assessment.id) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(assessment, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const maxPoints = Number(body.max_points ?? 5);
    const order = Number(body.order ?? 1);

    const errors: Record<string, string[]> = {};
    if (!title) errors.title = ['Criterion title cannot be blank.'];
    if (body.description !== undefined && typeof body.description !== 'string') {
      errors.description = ['Description must be a string.'];
    }
    if (!Number.isInteger(maxPoints) || maxPoints < 1 || maxPoints > 1000) {
      errors.max_points = ['Max points must be an integer between 1 and 1000.'];
    }
    if (!Number.isInteger(order) || order < 1) {
      errors.order = ['Criterion order must be an integer greater than or equal to 1.'];
    } else if (getTaskCriteria(task.id).some((c) => c.order === order)) {
      errors.order = ['A criterion with this order already exists on this task.'];
    }
    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const ts = nowIso();
    const criterion: EvaluationCriterionRecord = {
      id: randomUUID(),
      taskId: task.id,
      title,
      description,
      max_points: maxPoints,
      order,
      created_at: ts,
      updated_at: ts,
    };
    store.criteria.set(criterion.id, criterion);
    res.status(201).json(serializeCriterion(criterion));
  },
);

assessmentsRouter.patch(
  '/admin/assessments/:assessmentPk/tasks/:taskPk/criteria/:criterionId/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const assessment = store.assessments.get(String(req.params.assessmentPk));
    const task = store.tasks.get(String(req.params.taskPk));
    const criterion = store.criteria.get(String(req.params.criterionId));
    if (
      !assessment ||
      !task ||
      !criterion ||
      task.assessmentId !== assessment.id ||
      criterion.taskId !== task.id
    ) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(assessment, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: Record<string, string[]> = {};

    let nextTitle = criterion.title;
    if (body.title !== undefined) {
      const cleaned = typeof body.title === 'string' ? body.title.trim() : '';
      if (!cleaned) errors.title = ['Criterion title cannot be blank.'];
      else nextTitle = cleaned;
    }

    let nextDescription = criterion.description;
    if (body.description !== undefined) {
      if (typeof body.description !== 'string') {
        errors.description = ['Description must be a string.'];
      } else {
        nextDescription = body.description.trim();
      }
    }

    let nextMaxPoints = criterion.max_points;
    if (body.max_points !== undefined) {
      const num = Number(body.max_points);
      if (!Number.isInteger(num) || num < 1 || num > 1000) {
        errors.max_points = ['Max points must be an integer between 1 and 1000.'];
      } else {
        nextMaxPoints = num;
      }
    }

    let nextOrder = criterion.order;
    if (body.order !== undefined) {
      const num = Number(body.order);
      if (!Number.isInteger(num) || num < 1) {
        errors.order = ['Criterion order must be an integer greater than or equal to 1.'];
      } else if (
        getTaskCriteria(task.id).some((c) => c.id !== criterion.id && c.order === num)
      ) {
        errors.order = ['A criterion with this order already exists on this task.'];
      } else {
        nextOrder = num;
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    criterion.title = nextTitle;
    criterion.description = nextDescription;
    criterion.max_points = nextMaxPoints;
    criterion.order = nextOrder;
    criterion.updated_at = nowIso();
    res.status(200).json(serializeCriterion(criterion));
  },
);

assessmentsRouter.delete(
  '/admin/assessments/:assessmentPk/tasks/:taskPk/criteria/:criterionId/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const assessment = store.assessments.get(String(req.params.assessmentPk));
    const task = store.tasks.get(String(req.params.taskPk));
    const criterion = store.criteria.get(String(req.params.criterionId));
    if (
      !assessment ||
      !task ||
      !criterion ||
      task.assessmentId !== assessment.id ||
      criterion.taskId !== task.id
    ) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const lockError = isStructureMutable(assessment, 'modify');
    if (lockError) {
      res.status(400).json({ detail: lockError });
      return;
    }
    store.criteria.delete(criterion.id);
    res.status(204).send();
  },
);

// ---------------- CANDIDATE ENDPOINTS ----------------
assessmentsRouter.get(
  '/assessments/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    expireStaleAttempts(candidateId);

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const difficulty =
      typeof req.query.difficulty === 'string' ? req.query.difficulty.trim().toUpperCase() : '';
    const skillParam = typeof req.query.skill === 'string' ? req.query.skill.trim().toLowerCase() : '';

    let items = Array.from(store.assessments.values()).filter((a) => a.status === 'PUBLISHED');

    if (search) {
      items = items.filter((a) => {
        const skillNames = getSkillsSummary(a.skillIds).map((s) => s.name.toLowerCase());
        return (
          a.title.toLowerCase().includes(search) ||
          a.description.toLowerCase().includes(search) ||
          skillNames.some((n) => n.includes(search))
        );
      });
    }
    if (difficulty) {
      items = items.filter((a) => a.difficulty === difficulty);
    }
    if (skillParam) {
      items = items.filter((a) =>
        a.skillIds.some((id) => {
          if (id.toLowerCase() === skillParam) return true;
          const skill = store.skills.get(id);
          return skill ? skill.name.toLowerCase() === skillParam : false;
        }),
      );
    }

    items.sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.status(200).json(
      paginate(
        items.map((a) => serializeCandidateAssessmentSummary(a, candidateId)),
        req.query.page,
        '/api/v1/assessments/',
      ),
    );
  },
);

assessmentsRouter.get(
  '/assessments/:id/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    const assessment = store.assessments.get(String(req.params.id));
    if (!assessment || assessment.status !== 'PUBLISHED') {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    expireStaleAttempts(candidateId, assessment.id);
    res.status(200).json({
      ...serializeCandidateAssessmentSummary(assessment, candidateId),
      instructions: assessment.instructions,
    });
  },
);

assessmentsRouter.post(
  '/assessments/:id/start/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    const assessment = store.assessments.get(String(req.params.id));
    if (!assessment || assessment.status !== 'PUBLISHED') {
      res.status(404).json({ detail: 'Published assessment not found.' });
      return;
    }

    expireStaleAttempts(candidateId, assessment.id);

    const existingAttempts = Array.from(store.attempts.values()).filter(
      (att) => att.candidateId === candidateId && att.assessmentId === assessment.id,
    );

    const active = existingAttempts.find((att) => att.status === 'IN_PROGRESS');
    if (active) {
      res.status(400).json({
        detail: 'You already have an active attempt in progress for this assessment.',
        active_attempt_id: active.id,
      });
      return;
    }

    if (existingAttempts.length >= assessment.max_attempts) {
      res.status(400).json({ detail: 'Maximum number of attempts reached for this assessment.' });
      return;
    }

    const cameraPolicy = resolveCameraPolicy(assessment.camera_policy);
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (cameraPolicy === 'REQUIRED' && body.camera_ready !== true) {
      res.status(400).json({
        detail:
          'Camera monitoring must be enabled in your browser before starting this assessment.',
        camera_policy: 'REQUIRED',
      });
      return;
    }

    const maxNum = existingAttempts.reduce((m, a) => Math.max(m, a.attempt_number), 0);
    const now = new Date();
    const expires = new Date(now.getTime() + assessment.duration_minutes * 60 * 1000);
    const attempt: AssessmentAttemptRecord = {
      id: randomUUID(),
      assessmentId: assessment.id,
      candidateId,
      attempt_number: maxNum + 1,
      status: 'IN_PROGRESS',
      camera_policy: cameraPolicy,
      integrity_review_required: false,
      camera_interrupted_at: null,
      started_at: now.toISOString(),
      expires_at: expires.toISOString(),
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    };
    store.attempts.set(attempt.id, attempt);
    res.status(201).json(serializeAttempt(attempt));
  },
);

assessmentsRouter.get(
  '/attempts/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    expireStaleAttempts(candidateId);
    const assessmentId =
      typeof req.query.assessment === 'string' ? req.query.assessment.trim() : '';

    let items = Array.from(store.attempts.values()).filter((a) => a.candidateId === candidateId);
    if (assessmentId) {
      items = items.filter((a) => a.assessmentId === assessmentId);
    }
    items.sort((a, b) => b.started_at.localeCompare(a.started_at));
    res.status(200).json(items.map(serializeAttempt));
  },
);

assessmentsRouter.get(
  '/attempts/:id/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    expireStaleAttempts(candidateId);
    const attempt = store.attempts.get(String(req.params.id));
    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    res.status(200).json(serializeAttempt(attempt));
  },
);

assessmentsRouter.get(
  '/attempts/:id/tasks/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    const attempt = store.attempts.get(String(req.params.id));
    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    const assessment = store.assessments.get(attempt.assessmentId);
    if (!assessment) {
      res.status(404).json({ detail: 'Assessment not found.' });
      return;
    }

    expireStaleAttempts(candidateId, assessment.id);

    if (assessment.status !== 'PUBLISHED') {
      if (attempt.status === 'IN_PROGRESS') {
        attempt.status = 'EXPIRED';
        attempt.updated_at = nowIso();
      }
      res.status(403).json({
        detail: 'Protected assessment tasks are unavailable because this assessment is not published.',
      });
      return;
    }

    if (attempt.status !== 'IN_PROGRESS' || Date.parse(attempt.expires_at) <= Date.now()) {
      if (attempt.status === 'IN_PROGRESS') {
        attempt.status = 'EXPIRED';
        attempt.updated_at = nowIso();
      }
      res.status(403).json({
        detail: 'Protected assessment tasks are only available while the attempt is in progress.',
      });
      return;
    }

    res.status(200).json(getAssessmentTasks(assessment.id).map(serializeCandidateTask));
  },
);

assessmentsRouter.get(
  '/attempts/:attemptPk/responses/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    expireStaleAttempts(candidateId);
    const attempt = store.attempts.get(String(req.params.attemptPk));
    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Not found.' });
      return;
    }
    const items = Array.from(store.attemptResponses.values())
      .filter((r) => r.attemptId === attempt.id)
      .map(serializeAttemptResponse);
    res.status(200).json(items);
  },
);

function handleUpsertResponse(req: AuthenticatedRequest, res: Response): void {
  const candidateId = req.user!.id;
  expireStaleAttempts(candidateId);
  const attempt = store.attempts.get(String(req.params.attemptPk));
  if (!attempt || attempt.candidateId !== candidateId) {
    res.status(404).json({ detail: 'Assessment attempt not found.' });
    return;
  }

  if (attempt.status === 'SUBMITTED') {
    res.status(400).json({
      detail: 'This attempt has already been submitted and can no longer be modified.',
    });
    return;
  }

  const assessment = store.assessments.get(attempt.assessmentId);
  if (!assessment || assessment.status !== 'PUBLISHED') {
    if (attempt.status === 'IN_PROGRESS') {
      attempt.status = 'EXPIRED';
      attempt.updated_at = nowIso();
    }
    res.status(400).json({
      detail: 'This assessment has been archived and attempts can no longer be modified.',
    });
    return;
  }

  if (attempt.status !== 'IN_PROGRESS') {
    res.status(400).json({ detail: 'This attempt has expired and can no longer be modified.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const taskId = typeof body.task_id === 'string' ? body.task_id.trim() : '';
  const task = store.tasks.get(taskId);
  if (!task || task.assessmentId !== attempt.assessmentId) {
    res.status(400).json({ task_id: ['Task does not exist in this attempt assessment.'] });
    return;
  }

  const selectedOptionId =
    typeof body.selected_option_id === 'string' ? body.selected_option_id.trim() : '';
  const responseText = typeof body.response_text === 'string' ? body.response_text : '';

  if (task.task_type === 'MULTIPLE_CHOICE') {
    if (!selectedOptionId) {
      res.status(400).json({
        selected_option_id: ['Please select an option for this multiple choice task.'],
      });
      return;
    }
    if (responseText.trim()) {
      res.status(400).json({
        response_text: ['Multiple choice tasks do not accept free-text responses.'],
      });
      return;
    }
    const validIds = new Set(
      (task.config.options ?? []).map((o) => String(o.id).trim()),
    );
    if (!validIds.has(selectedOptionId)) {
      res.status(400).json({
        selected_option_id: ['Selected option is not valid for this task.'],
      });
      return;
    }
  } else {
    if (selectedOptionId) {
      res.status(400).json({
        selected_option_id: ['Only multiple choice tasks accept selected_option_id.'],
      });
      return;
    }
    if (!responseText.trim()) {
      res.status(400).json({ response_text: ['Response text cannot be blank.'] });
      return;
    }
    if (task.task_type === 'SHORT_ANSWER' && responseText.trim().length > 1000) {
      res.status(400).json({
        response_text: ['Short answer responses cannot exceed 1000 characters.'],
      });
      return;
    }
  }

  const ts = nowIso();
  let existing: AttemptResponseRecord | undefined;
  for (const r of store.attemptResponses.values()) {
    if (r.attemptId === attempt.id && r.taskId === task.id) {
      existing = r;
      break;
    }
  }

  if (existing) {
    existing.response_text = task.task_type === 'MULTIPLE_CHOICE' ? '' : responseText;
    existing.selected_option_id = task.task_type === 'MULTIPLE_CHOICE' ? selectedOptionId : '';
    existing.last_saved_at = ts;
    existing.updated_at = ts;
    res.status(200).json(serializeAttemptResponse(existing));
    return;
  }

  const created: AttemptResponseRecord = {
    id: randomUUID(),
    attemptId: attempt.id,
    taskId: task.id,
    response_text: task.task_type === 'MULTIPLE_CHOICE' ? '' : responseText,
    selected_option_id: task.task_type === 'MULTIPLE_CHOICE' ? selectedOptionId : '',
    last_saved_at: ts,
    created_at: ts,
    updated_at: ts,
  };
  store.attemptResponses.set(created.id, created);
  res.status(200).json(serializeAttemptResponse(created));
}

assessmentsRouter.post(
  '/attempts/:attemptPk/responses/',
  requireAuth,
  requireRole('CANDIDATE'),
  handleUpsertResponse,
);

assessmentsRouter.put(
  '/attempts/:attemptPk/responses/',
  requireAuth,
  requireRole('CANDIDATE'),
  handleUpsertResponse,
);

assessmentsRouter.post(
  '/attempts/:attemptId/submit/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    const attemptId = String(req.params.attemptId);
    const attempt = store.attempts.get(attemptId);

    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    if (submittingAttempts.has(attempt.id)) {
      res.status(400).json({ detail: 'This attempt has already been submitted.' });
      return;
    }

    submittingAttempts.add(attempt.id);
    try {
      expireStaleAttempts(candidateId, attempt.assessmentId);

      if (attempt.status === 'SUBMITTED' || findSubmissionByAttemptId(attempt.id)) {
        res.status(400).json({ detail: 'This attempt has already been submitted.' });
        return;
      }

      const assessment = store.assessments.get(attempt.assessmentId);
      if (!assessment) {
        res.status(404).json({ detail: 'Assessment not found.' });
        return;
      }

      if (assessment.status !== 'PUBLISHED') {
        if (attempt.status === 'IN_PROGRESS') {
          attempt.status = 'EXPIRED';
          attempt.updated_at = nowIso();
        }
        res.status(400).json({
          detail: 'This assessment has been archived and can no longer be submitted.',
        });
        return;
      }

      if (attempt.status === 'EXPIRED' || Date.parse(attempt.expires_at) <= Date.now()) {
        if (attempt.status !== 'EXPIRED') {
          attempt.status = 'EXPIRED';
          attempt.updated_at = nowIso();
        }
        res.status(400).json({ detail: 'This attempt has expired and can no longer be submitted.' });
        return;
      }

      const tasks = getAssessmentTasks(assessment.id);
      const responseByTaskId = new Map<string, AttemptResponseRecord>();
      for (const r of store.attemptResponses.values()) {
        if (r.attemptId === attempt.id) {
          responseByTaskId.set(r.taskId, r);
        }
      }

      let objectiveScore = 0;
      let objectiveMaxPoints = 0;
      let manualMaxPoints = 0;
      let pendingManualTasks = 0;
      let answeredTasks = 0;

      const snapshot: SubmissionTaskSnapshot[] = tasks.map((task) => {
        const saved = responseByTaskId.get(task.id);

        if (task.task_type === 'MULTIPLE_CHOICE') {
          const selectedOptionId = saved?.selected_option_id
            ? String(saved.selected_option_id).trim()
            : '';
          const matchedOption = Array.isArray(task.config.options)
            ? task.config.options.find((opt) => String(opt.id).trim() === selectedOptionId)
            : undefined;
          const selectedOptionText = matchedOption ? String(matchedOption.text) : null;
          const isAnswered = Boolean(selectedOptionId);
          const correctOptionId =
            typeof task.config.correct_option_id === 'string'
              ? task.config.correct_option_id.trim()
              : '';
          const isCorrect = Boolean(
            selectedOptionId && correctOptionId && selectedOptionId === correctOptionId,
          );
          const score = isCorrect ? task.points : 0;

          objectiveMaxPoints += task.points;
          objectiveScore += score;
          if (isAnswered) {
            answeredTasks += 1;
          }

          return {
            task_id: task.id,
            task_title: task.title,
            task_type: task.task_type,
            order: task.order,
            max_points: task.points,
            response_text: '',
            selected_option_id: selectedOptionId,
            selected_option_text: selectedOptionText,
            is_answered: isAnswered,
            evaluation_status: 'AUTO_SCORED',
            score,
            is_correct: isCorrect,
          };
        }

        const responseText = saved?.response_text ?? '';
        const isAnswered = Boolean(responseText.trim());
        manualMaxPoints += task.points;
        pendingManualTasks += 1;
        if (isAnswered) {
          answeredTasks += 1;
        }

        return {
          task_id: task.id,
          task_title: task.title,
          task_type: task.task_type,
          order: task.order,
          max_points: task.points,
          response_text: responseText,
          selected_option_id: '',
          selected_option_text: null,
          is_answered: isAnswered,
          evaluation_status: 'PENDING_EVALUATION',
          score: null,
          is_correct: null,
        };
      });

      const requiresManualEvaluation = pendingManualTasks > 0;
      const totalMaxPoints = objectiveMaxPoints + manualMaxPoints;
      const objectivePercentage = calculatePercentage(objectiveScore, objectiveMaxPoints);
      const status: SubmissionStatus = requiresManualEvaluation
        ? 'PENDING_EVALUATION'
        : 'AUTO_GRADED';
      const passed = requiresManualEvaluation
        ? null
        : objectiveMaxPoints > 0
          ? hasMetPassingThreshold(objectiveScore, objectiveMaxPoints, assessment.passing_score)
          : null;

      const ts = nowIso();
      attempt.status = 'SUBMITTED';
      attempt.updated_at = ts;

      const assessmentSkillIds = Array.from(
        new Set(assessment.skillIds.filter((id) => store.skills.has(id))),
      );

      const submission: SubmissionRecord = {
        id: randomUUID(),
        attempt_id: attempt.id,
        assessment_id: assessment.id,
        assessment_title: assessment.title,
        assessment_skill_ids: assessmentSkillIds,
        candidate_id: candidateId,
        attempt_number: attempt.attempt_number,
        status,
        submitted_at: ts,
        passing_score: assessment.passing_score,
        objective_score: objectiveScore,
        objective_max_points: objectiveMaxPoints,
        objective_percentage: objectivePercentage,
        manual_max_points: manualMaxPoints,
        total_max_points: totalMaxPoints,
        requires_manual_evaluation: requiresManualEvaluation,
        pending_manual_tasks: pendingManualTasks,
        answered_tasks: answeredTasks,
        total_tasks: tasks.length,
        passed,
        manual_score: requiresManualEvaluation ? null : 0,
        final_score: requiresManualEvaluation ? null : objectiveScore,
        final_percentage: requiresManualEvaluation ? null : objectivePercentage,
        reviewer_id: null,
        reviewed_at: null,
        overall_feedback: null,
        evaluation: null,
        responses_snapshot: snapshot,
        created_at: ts,
        updated_at: ts,
      };

      store.submissions.set(submission.id, submission);

      if (attempt.integrity_review_required || findIntegrityReviewByAttemptId(attempt.id)) {
        ensureIntegrityReviewForAttempt(attempt, { recordedAt: ts });
      }

      reconcileAssessmentEvidence(candidateId, assessment.id, ts);

      res.status(201).json(serializeCandidateSubmission(submission));
    } finally {
      submittingAttempts.delete(attempt.id);
    }
  },
);
