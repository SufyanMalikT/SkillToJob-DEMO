import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  findIntegrityAppealByAttemptId,
  findIntegrityAppealByReviewId,
  findIntegrityReviewByAttemptId,
  getIntegrityAppealAuditLogsForAppeal,
  nowIso,
  resolveCameraPolicy,
  store,
  type IntegrityAppealAuditAction,
  type IntegrityAppealAuditRecord,
  type IntegrityAppealRecord,
  type IntegrityAppealStatus,
  type IntegrityReviewRecord,
  type IntegrityReviewStatus,
  type UserRecord,
} from './store.ts';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const MIN_APPEAL_EXPLANATION_LENGTH = 20;
const MAX_APPEAL_EXPLANATION_LENGTH = 3000;
const MIN_ADMIN_RATIONALE_LENGTH = 5;
const MAX_ADMIN_RATIONALE_LENGTH = 2000;

const APPEAL_ELIGIBLE_REVIEW_STATUSES = new Set<IntegrityReviewStatus>([
  'WARNING_ISSUED',
  'VIOLATION_CONFIRMED',
]);

const VALID_APPEAL_STATUSES = new Set<IntegrityAppealStatus>([
  'SUBMITTED',
  'UNDER_REVIEW',
  'UPHELD',
  'OVERTURNED',
]);

const VALID_DECISION_TARGET_STATUSES = new Set<IntegrityAppealStatus>([
  'UNDER_REVIEW',
  'UPHELD',
  'OVERTURNED',
]);

const VALID_APPEAL_TRANSITIONS: Record<
  IntegrityAppealStatus,
  ReadonlySet<IntegrityAppealStatus>
> = {
  SUBMITTED: new Set(['UNDER_REVIEW', 'UPHELD', 'OVERTURNED']),
  UNDER_REVIEW: new Set(['UPHELD', 'OVERTURNED']),
  UPHELD: new Set([]),
  OVERTURNED: new Set([]),
};

export const CANDIDATE_APPEAL_STATUS_EXPLANATIONS: Readonly<
  Record<IntegrityAppealStatus, string>
> = {
  SUBMITTED: 'Your appeal has been submitted and is awaiting administrator review.',
  UNDER_REVIEW: 'Your appeal is currently being examined by an administrator.',
  UPHELD:
    'Your appeal has been reviewed. The original administrative integrity decision remains upheld.',
  OVERTURNED:
    'Your appeal has been reviewed and the original administrative integrity finding has been overturned. Technical assessment scores and Skill Passport evidence remain managed separately.',
};

function formatUserFullName(user: Pick<UserRecord, 'first_name' | 'last_name' | 'email'>): string {
  const full = `${user.first_name} ${user.last_name}`.trim();
  return full || user.email;
}

function getAppealIneligibleReason(review: IntegrityReviewRecord | undefined): string {
  if (!review) {
    return 'No integrity review has been recorded for this attempt.';
  }
  if (review.status === 'PENDING' || review.status === 'UNDER_REVIEW') {
    return 'Appeals can only be submitted after an administrative integrity decision is finalized.';
  }
  if (review.status === 'CLEARED') {
    return 'Cleared integrity reviews are not eligible for appeal.';
  }
  return 'This integrity review decision is not eligible for appeal.';
}

function serializeAppealForCandidate(appeal: IntegrityAppealRecord) {
  return {
    id: appeal.id,
    attempt_id: appeal.attempt_id,
    review_id: appeal.review_id,
    original_decision_status: appeal.original_decision_status,
    status: appeal.status,
    is_pending: appeal.status === 'SUBMITTED' || appeal.status === 'UNDER_REVIEW',
    explanation: appeal.explanation,
    outcome_explanation: CANDIDATE_APPEAL_STATUS_EXPLANATIONS[appeal.status],
    created_at: appeal.created_at,
    updated_at: appeal.updated_at,
    final_decision_at: appeal.final_decision_at,
  };
}

function serializeAppealForAdmin(appeal: IntegrityAppealRecord) {
  return {
    id: appeal.id,
    attempt_id: appeal.attempt_id,
    review_id: appeal.review_id,
    assessment_id: appeal.assessment_id,
    candidate_id: appeal.candidate_id,
    original_decision_status: appeal.original_decision_status,
    explanation: appeal.explanation,
    status: appeal.status,
    created_at: appeal.created_at,
    updated_at: appeal.updated_at,
    final_decision_at: appeal.final_decision_at,
    reviewer_id: appeal.reviewer_id,
    admin_rationale: appeal.admin_rationale,
  };
}

function serializeAppealAuditEntryForAdmin(entry: IntegrityAppealAuditRecord) {
  return {
    id: entry.id,
    appeal_id: entry.appeal_id,
    attempt_id: entry.attempt_id,
    review_id: entry.review_id,
    actor_id: entry.actor_id,
    actor_role: entry.actor_role,
    action: entry.action,
    previous_status: entry.previous_status,
    new_status: entry.new_status,
    explanation: entry.explanation,
    created_at: entry.created_at,
  };
}

interface ParsedAppealsQueueQuery {
  status: IntegrityAppealStatus | '';
  originalDecisionStatus: IntegrityReviewStatus | '';
  search: string;
  page: number;
  pageSize: number;
  errors?: Record<string, string[]>;
}

function parseAppealsQueueQuery(req: AuthenticatedRequest): ParsedAppealsQueueQuery {
  const errors: Record<string, string[]> = {};
  let status: IntegrityAppealStatus | '' = '';
  let originalDecisionStatus: IntegrityReviewStatus | '' = '';
  let search = '';
  let page = 1;
  let pageSize = DEFAULT_PAGE_SIZE;

  if (req.query.status !== undefined) {
    if (typeof req.query.status !== 'string') {
      errors.status = ['Invalid status. Must be SUBMITTED, UNDER_REVIEW, UPHELD, or OVERTURNED.'];
    } else {
      const normalized = req.query.status.trim().toUpperCase();
      if (normalized) {
        if (!VALID_APPEAL_STATUSES.has(normalized as IntegrityAppealStatus)) {
          errors.status = [
            'Invalid status. Must be SUBMITTED, UNDER_REVIEW, UPHELD, or OVERTURNED.',
          ];
        } else {
          status = normalized as IntegrityAppealStatus;
        }
      }
    }
  }

  if (req.query.original_decision_status !== undefined) {
    if (typeof req.query.original_decision_status !== 'string') {
      errors.original_decision_status = [
        'Invalid original_decision_status. Must be WARNING_ISSUED or VIOLATION_CONFIRMED.',
      ];
    } else {
      const normalized = req.query.original_decision_status.trim().toUpperCase();
      if (normalized) {
        if (!APPEAL_ELIGIBLE_REVIEW_STATUSES.has(normalized as IntegrityReviewStatus)) {
          errors.original_decision_status = [
            'Invalid original_decision_status. Must be WARNING_ISSUED or VIOLATION_CONFIRMED.',
          ];
        } else {
          originalDecisionStatus = normalized as IntegrityReviewStatus;
        }
      }
    }
  }

  if (req.query.search !== undefined) {
    if (typeof req.query.search !== 'string') {
      errors.search = ['Search parameter must be a string.'];
    } else {
      search = req.query.search.trim().toLowerCase();
    }
  }

  if (req.query.page !== undefined) {
    if (typeof req.query.page !== 'string') {
      errors.page = ['page must be an integer >= 1.'];
    } else {
      const rawPage = req.query.page.trim();
      const parsedPage = Number(rawPage);
      if (!rawPage || !Number.isInteger(parsedPage) || parsedPage < 1) {
        errors.page = ['page must be an integer >= 1.'];
      } else {
        page = parsedPage;
      }
    }
  }

  if (req.query.page_size !== undefined) {
    if (typeof req.query.page_size !== 'string') {
      errors.page_size = [`page_size must be an integer between 1 and ${MAX_PAGE_SIZE}.`];
    } else {
      const rawSize = req.query.page_size.trim();
      const parsedSize = Number(rawSize);
      if (
        !rawSize ||
        !Number.isInteger(parsedSize) ||
        parsedSize < 1 ||
        parsedSize > MAX_PAGE_SIZE
      ) {
        errors.page_size = [`page_size must be an integer between 1 and ${MAX_PAGE_SIZE}.`];
      } else {
        pageSize = parsedSize;
      }
    }
  }

  return {
    status,
    originalDecisionStatus,
    search,
    page,
    pageSize,
    ...(Object.keys(errors).length > 0 ? { errors } : {}),
  };
}

function buildAppealsQueuePageUrl(
  targetPage: number,
  pageSize: number,
  filters: Omit<ParsedAppealsQueueQuery, 'page' | 'pageSize' | 'errors'>,
): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.originalDecisionStatus) {
    params.set('original_decision_status', filters.originalDecisionStatus);
  }
  if (filters.search) params.set('search', filters.search);
  params.set('page', String(targetPage));
  params.set('page_size', String(pageSize));
  return `/api/v1/admin/integrity-appeals/?${params.toString()}`;
}

export const integrityAppealsRouter = Router();

/**
 * GET /api/v1/candidate/attempts/:attemptId/integrity-review/appeal/
 *
 * Candidate-safe retrieval of appeal eligibility and submitted appeal status.
 * Strictly excludes internal admin rationale, reviewer identity, audit history,
 * and raw monitoring telemetry.
 */
integrityAppealsRouter.get(
  [
    '/candidate/attempts/:attemptId/integrity-review/appeal/',
    '/candidate/attempts/:attemptId/integrity-review/appeal',
  ],
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    const attemptId = String(req.params.attemptId || '').trim();
    const attempt = attemptId ? store.attempts.get(attemptId) : undefined;

    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    const assessment = store.assessments.get(attempt.assessmentId);
    const review = findIntegrityReviewByAttemptId(attempt.id);
    const appeal = findIntegrityAppealByAttemptId(attempt.id);

    const reviewStatus = review?.status ?? appeal?.original_decision_status ?? null;
    const isEligible = Boolean(
      review && APPEAL_ELIGIBLE_REVIEW_STATUSES.has(review.status) && !appeal,
    );

    res.status(200).json({
      attempt_id: attempt.id,
      attempt_number: attempt.attempt_number,
      assessment_id: attempt.assessmentId,
      assessment_title: assessment?.title ?? '',
      review_status: reviewStatus,
      has_appeal: Boolean(appeal),
      is_eligible: isEligible,
      ineligible_reason: appeal || isEligible ? null : getAppealIneligibleReason(review),
      appeal: appeal ? serializeAppealForCandidate(appeal) : null,
    });
  },
);

/**
 * POST /api/v1/candidate/attempts/:attemptId/integrity-review/appeal/
 *
 * Submits a single candidate appeal for an eligible finalized integrity decision
 * (WARNING_ISSUED or VIOLATION_CONFIRMED). Preserves the original decision and audit log.
 */
integrityAppealsRouter.post(
  [
    '/candidate/attempts/:attemptId/integrity-review/appeal/',
    '/candidate/attempts/:attemptId/integrity-review/appeal',
  ],
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    const candidateId = req.user!.id;
    const attemptId = String(req.params.attemptId || '').trim();
    const attempt = attemptId ? store.attempts.get(attemptId) : undefined;

    if (!attempt || attempt.candidateId !== candidateId) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    const review = findIntegrityReviewByAttemptId(attempt.id);
    if (!review) {
      res.status(400).json({
        detail: 'No finalized integrity decision exists for this attempt to appeal.',
      });
      return;
    }

    if (!APPEAL_ELIGIBLE_REVIEW_STATUSES.has(review.status)) {
      res.status(400).json({
        detail: `Integrity review status ${review.status} is not eligible for appeal. Only WARNING_ISSUED or VIOLATION_CONFIRMED decisions can be appealed.`,
      });
      return;
    }

    const existingAppeal =
      findIntegrityAppealByAttemptId(attempt.id) ?? findIntegrityAppealByReviewId(review.id);
    if (existingAppeal) {
      res.status(409).json({
        detail: 'An appeal has already been submitted for this integrity review decision.',
      });
      return;
    }

    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;

    if (!body) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const errors: Record<string, string[]> = {};
    let trimmedExplanation = '';

    if (body.explanation === undefined || typeof body.explanation !== 'string') {
      errors.explanation = ['Appeal explanation is required and must be a string.'];
    } else {
      trimmedExplanation = body.explanation.trim();
      if (!trimmedExplanation) {
        errors.explanation = ['Appeal explanation cannot be blank.'];
      } else if (trimmedExplanation.length < MIN_APPEAL_EXPLANATION_LENGTH) {
        errors.explanation = [
          `Appeal explanation must be at least ${MIN_APPEAL_EXPLANATION_LENGTH} characters.`,
        ];
      } else if (trimmedExplanation.length > MAX_APPEAL_EXPLANATION_LENGTH) {
        errors.explanation = [
          `Appeal explanation cannot exceed ${MAX_APPEAL_EXPLANATION_LENGTH} characters.`,
        ];
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const assessment = store.assessments.get(attempt.assessmentId);
    const timestamp = nowIso();
    const appealId = randomUUID();
    const auditId = randomUUID();

    const appeal: IntegrityAppealRecord = {
      id: appealId,
      attempt_id: attempt.id,
      review_id: review.id,
      assessment_id: attempt.assessmentId,
      candidate_id: candidateId,
      original_decision_status: review.status,
      explanation: trimmedExplanation,
      status: 'SUBMITTED',
      created_at: timestamp,
      updated_at: timestamp,
      final_decision_at: null,
      reviewer_id: null,
      admin_rationale: null,
    };

    const auditEntry: IntegrityAppealAuditRecord = {
      id: auditId,
      appeal_id: appeal.id,
      attempt_id: attempt.id,
      review_id: review.id,
      actor_id: candidateId,
      actor_role: 'CANDIDATE',
      action: 'APPEAL_SUBMITTED',
      previous_status: null,
      new_status: 'SUBMITTED',
      explanation: 'Candidate submitted an integrity review appeal.',
      created_at: timestamp,
    };

    try {
      store.integrityAppeals.set(appeal.id, appeal);
      store.integrityAppealsByAttemptId.set(attempt.id, appeal.id);
      store.integrityAppealAuditLogs.set(auditEntry.id, auditEntry);
    } catch (err) {
      store.integrityAppealAuditLogs.delete(auditEntry.id);
      store.integrityAppealsByAttemptId.delete(attempt.id);
      store.integrityAppeals.delete(appeal.id);
      throw err;
    }

    res.status(201).json({
      attempt_id: attempt.id,
      attempt_number: attempt.attempt_number,
      assessment_id: attempt.assessmentId,
      assessment_title: assessment?.title ?? '',
      review_status: review.status,
      has_appeal: true,
      is_eligible: false,
      ineligible_reason: null,
      appeal: serializeAppealForCandidate(appeal),
    });
  },
);

/**
 * GET /api/v1/admin/integrity-appeals/
 *
 * Paginated admin appeal queue supporting status filtering, original decision filtering,
 * and candidate/attempt/assessment search. Omits raw monitoring telemetry and candidate answers.
 */
integrityAppealsRouter.get(
  ['/admin/integrity-appeals/', '/admin/integrity-appeals'],
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const parsed = parseAppealsQueueQuery(req);
    if (parsed.errors) {
      res.status(400).json(parsed.errors);
      return;
    }

    const { status, originalDecisionStatus, search, page, pageSize } = parsed;

    interface MatchedAppealItem {
      appeal: IntegrityAppealRecord;
      candidate: UserRecord | undefined;
      assessment: ReturnType<typeof store.assessments.get>;
      attempt: ReturnType<typeof store.attempts.get>;
    }

    const matched: MatchedAppealItem[] = [];

    for (const appeal of store.integrityAppeals.values()) {
      if (status && appeal.status !== status) {
        continue;
      }
      if (originalDecisionStatus && appeal.original_decision_status !== originalDecisionStatus) {
        continue;
      }

      const candidate = store.users.get(appeal.candidate_id);
      const assessment = store.assessments.get(appeal.assessment_id);
      const attempt = store.attempts.get(appeal.attempt_id);

      if (search) {
        const firstName = candidate ? candidate.first_name.toLowerCase() : '';
        const lastName = candidate ? candidate.last_name.toLowerCase() : '';
        const fullName = candidate ? formatUserFullName(candidate).toLowerCase() : '';
        const email = candidate ? candidate.email.toLowerCase() : '';
        const assessmentTitle = assessment ? assessment.title.toLowerCase() : '';
        const attemptRef = appeal.attempt_id.toLowerCase();
        const appealRef = appeal.id.toLowerCase();

        const matchesSearch =
          firstName.includes(search) ||
          lastName.includes(search) ||
          fullName.includes(search) ||
          email.includes(search) ||
          assessmentTitle.includes(search) ||
          attemptRef.includes(search) ||
          appealRef.includes(search);

        if (!matchesSearch) {
          continue;
        }
      }

      matched.push({ appeal, candidate, assessment, attempt });
    }

    matched.sort((a, b) => {
      const updatedA = Date.parse(a.appeal.updated_at);
      const updatedB = Date.parse(b.appeal.updated_at);
      if (!Number.isNaN(updatedA) && !Number.isNaN(updatedB) && updatedB !== updatedA) {
        return updatedB - updatedA;
      }
      const isoDiff = b.appeal.updated_at.localeCompare(a.appeal.updated_at);
      if (isoDiff !== 0) {
        return isoDiff;
      }
      return a.appeal.id.localeCompare(b.appeal.id);
    });

    const globalStatusCounts: Record<IntegrityAppealStatus, number> = {
      SUBMITTED: 0,
      UNDER_REVIEW: 0,
      UPHELD: 0,
      OVERTURNED: 0,
    };
    for (const appeal of store.integrityAppeals.values()) {
      globalStatusCounts[appeal.status] += 1;
    }

    const count = matched.length;
    const totalPages = Math.max(1, Math.ceil(count / pageSize));
    const offset = (page - 1) * pageSize;

    const results = matched.slice(offset, offset + pageSize).map((item) => ({
      id: item.appeal.id,
      attempt_id: item.appeal.attempt_id,
      attempt_number: item.attempt?.attempt_number ?? null,
      review_id: item.appeal.review_id,
      original_decision_status: item.appeal.original_decision_status,
      status: item.appeal.status,
      created_at: item.appeal.created_at,
      updated_at: item.appeal.updated_at,
      final_decision_at: item.appeal.final_decision_at,
      reviewer_id: item.appeal.reviewer_id,
      candidate: {
        id: item.candidate?.id ?? item.appeal.candidate_id,
        first_name: item.candidate?.first_name ?? '',
        last_name: item.candidate?.last_name ?? '',
        full_name: item.candidate ? formatUserFullName(item.candidate) : 'Unknown Candidate',
        email: item.candidate?.email ?? '',
      },
      assessment: {
        id: item.assessment?.id ?? item.appeal.assessment_id,
        title: item.assessment?.title ?? 'Unknown Assessment',
        difficulty: item.assessment?.difficulty ?? 'BEGINNER',
      },
    }));

    res.status(200).json({
      count,
      current_page_count: results.length,
      page,
      page_size: pageSize,
      total_pages: totalPages,
      next:
        page < totalPages
          ? buildAppealsQueuePageUrl(page + 1, pageSize, {
              status,
              originalDecisionStatus,
              search,
            })
          : null,
      previous:
        page > 1
          ? buildAppealsQueuePageUrl(page - 1, pageSize, {
              status,
              originalDecisionStatus,
              search,
            })
          : null,
      summary: {
        total: store.integrityAppeals.size,
        submitted: globalStatusCounts.SUBMITTED,
        under_review: globalStatusCounts.UNDER_REVIEW,
        upheld: globalStatusCounts.UPHELD,
        overturned: globalStatusCounts.OVERTURNED,
        by_status: globalStatusCounts,
      },
      results,
    });
  },
);

/**
 * GET /api/v1/admin/integrity-appeals/:appealId/
 *
 * Detailed administrator view of a single appeal, including original decision metadata,
 * candidate appeal explanation, and append-only appeal audit history.
 * Strictly omits raw camera/browser telemetry and candidate assessment answers.
 */
integrityAppealsRouter.get(
  ['/admin/integrity-appeals/:appealId/', '/admin/integrity-appeals/:appealId'],
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const appealId = String(req.params.appealId || '').trim();
    const appeal = appealId ? store.integrityAppeals.get(appealId) : undefined;
    if (!appeal) {
      res.status(404).json({ detail: 'Integrity appeal not found.' });
      return;
    }

    const candidate = store.users.get(appeal.candidate_id);
    const assessment = store.assessments.get(appeal.assessment_id);
    const attempt = store.attempts.get(appeal.attempt_id);
    const review = store.integrityReviews.get(appeal.review_id) ?? findIntegrityReviewByAttemptId(appeal.attempt_id);
    const auditHistory = getIntegrityAppealAuditLogsForAppeal(appeal.id).map(
      serializeAppealAuditEntryForAdmin,
    );

    res.status(200).json({
      appeal: serializeAppealForAdmin(appeal),
      candidate: {
        id: candidate?.id ?? appeal.candidate_id,
        first_name: candidate?.first_name ?? '',
        last_name: candidate?.last_name ?? '',
        full_name: candidate ? formatUserFullName(candidate) : 'Unknown Candidate',
        email: candidate?.email ?? '',
      },
      assessment: {
        id: assessment?.id ?? appeal.assessment_id,
        title: assessment?.title ?? 'Unknown Assessment',
        difficulty: assessment?.difficulty ?? 'BEGINNER',
        camera_policy: resolveCameraPolicy(attempt?.camera_policy ?? assessment?.camera_policy),
      },
      attempt: {
        id: appeal.attempt_id,
        attempt_number: attempt?.attempt_number ?? null,
        status: attempt?.status ?? null,
        started_at: attempt?.started_at ?? null,
        expires_at: attempt?.expires_at ?? null,
      },
      original_review: review
        ? {
            id: review.id,
            status: review.status,
            created_at: review.created_at,
            updated_at: review.updated_at,
            latest_decision_at: review.latest_decision_at,
            reviewer_id: review.reviewer_id,
          }
        : null,
      audit_history: auditHistory,
    });
  },
);

/**
 * POST /api/v1/admin/integrity-appeals/:appealId/decision/
 *
 * Records an administrator status transition (UNDER_REVIEW) or final appeal decision
 * (UPHELD or OVERTURNED) with required rationale and append-only audit entry.
 * Preserves the original integrity review decision and never alters scores or Skill Passport.
 */
integrityAppealsRouter.post(
  ['/admin/integrity-appeals/:appealId/decision/', '/admin/integrity-appeals/:appealId/decision'],
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const appealId = String(req.params.appealId || '').trim();
    const appeal = appealId ? store.integrityAppeals.get(appealId) : undefined;
    if (!appeal) {
      res.status(404).json({ detail: 'Integrity appeal not found.' });
      return;
    }

    if (appeal.status === 'UPHELD' || appeal.status === 'OVERTURNED') {
      res.status(400).json({
        detail: `Cannot change appeal status once a final decision (${appeal.status}) has been recorded.`,
      });
      return;
    }

    const adminUser = req.user;
    if (!adminUser) {
      res.status(401).json({ detail: 'Authentication required.' });
      return;
    }

    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;

    if (!body) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const errors: Record<string, string[]> = {};

    if (body.status === undefined || typeof body.status !== 'string') {
      errors.status = [
        'Status is required and must be one of: UNDER_REVIEW, UPHELD, OVERTURNED.',
      ];
    } else if (!VALID_DECISION_TARGET_STATUSES.has(body.status as IntegrityAppealStatus)) {
      errors.status = ['Status must be one of: UNDER_REVIEW, UPHELD, OVERTURNED.'];
    }

    let trimmedRationale = '';
    if (body.rationale === undefined || typeof body.rationale !== 'string') {
      errors.rationale = ['Rationale is required and must be a string.'];
    } else {
      trimmedRationale = body.rationale.trim();
      if (!trimmedRationale) {
        errors.rationale = ['Rationale cannot be blank.'];
      } else if (trimmedRationale.length < MIN_ADMIN_RATIONALE_LENGTH) {
        errors.rationale = [
          `Rationale must be at least ${MIN_ADMIN_RATIONALE_LENGTH} characters.`,
        ];
      } else if (trimmedRationale.length > MAX_ADMIN_RATIONALE_LENGTH) {
        errors.rationale = [
          `Rationale cannot exceed ${MAX_ADMIN_RATIONALE_LENGTH} characters.`,
        ];
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const targetStatus = body.status as IntegrityAppealStatus;
    const allowedNext = VALID_APPEAL_TRANSITIONS[appeal.status];

    if (!allowedNext || !allowedNext.has(targetStatus)) {
      res.status(400).json({
        detail: `Cannot transition appeal from ${appeal.status} to ${targetStatus}.`,
      });
      return;
    }

    const timestamp = nowIso();
    const previousStatus = appeal.status;
    const previousUpdatedAt = appeal.updated_at;
    const previousFinalDecisionAt = appeal.final_decision_at;
    const previousReviewerId = appeal.reviewer_id;
    const previousAdminRationale = appeal.admin_rationale;

    const isFinalDecision = targetStatus === 'UPHELD' || targetStatus === 'OVERTURNED';
    const action: IntegrityAppealAuditAction = isFinalDecision
      ? 'DECISION_RECORDED'
      : 'STATUS_CHANGED';

    const auditEntry: IntegrityAppealAuditRecord = {
      id: randomUUID(),
      appeal_id: appeal.id,
      attempt_id: appeal.attempt_id,
      review_id: appeal.review_id,
      actor_id: adminUser.id,
      actor_role: 'ADMIN',
      action,
      previous_status: previousStatus,
      new_status: targetStatus,
      explanation: trimmedRationale,
      created_at: timestamp,
    };

    try {
      store.integrityAppealAuditLogs.set(auditEntry.id, auditEntry);
      appeal.status = targetStatus;
      appeal.reviewer_id = adminUser.id;
      appeal.updated_at = timestamp;
      appeal.admin_rationale = trimmedRationale;
      if (isFinalDecision) {
        appeal.final_decision_at = timestamp;
      }
    } catch (err) {
      store.integrityAppealAuditLogs.delete(auditEntry.id);
      appeal.status = previousStatus;
      appeal.reviewer_id = previousReviewerId;
      appeal.updated_at = previousUpdatedAt;
      appeal.final_decision_at = previousFinalDecisionAt;
      appeal.admin_rationale = previousAdminRationale;
      throw err;
    }

    res.status(200).json({
      ...serializeAppealForAdmin(appeal),
      appeal: serializeAppealForAdmin(appeal),
      audit_entry: serializeAppealAuditEntryForAdmin(auditEntry),
    });
  },
);
