import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  BROWSER_INTERRUPTION_REVIEW_POLICY,
  findIntegrityReviewByAttemptId,
  getIntegrityEventsForAttempt,
  getIntegrityReviewAuditLogsForAttempt,
  nowIso,
  resolveCameraPolicy,
  store,
  summarizeAttemptIntegrityEvents,
  type AssessmentAttemptRecord,
  type AttemptIntegrityEventRecord,
  type AttemptStatus,
  type CameraPolicy,
  type IntegrityEventCategory,
  type IntegrityEventType,
  type IntegrityReviewAuditAction,
  type IntegrityReviewAuditRecord,
  type IntegrityReviewRecord,
  type IntegrityReviewStatus,
  type SubmissionRecord,
  type UserRecord,
} from './store.ts';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const VALID_REVIEW_STATUSES = new Set<IntegrityReviewStatus>([
  'PENDING',
  'UNDER_REVIEW',
  'CLEARED',
  'WARNING_ISSUED',
  'VIOLATION_CONFIRMED',
]);

const VALID_DECISION_TARGET_STATUSES = new Set<IntegrityReviewStatus>([
  'UNDER_REVIEW',
  'CLEARED',
  'WARNING_ISSUED',
  'VIOLATION_CONFIRMED',
]);

const VALID_STATUS_TRANSITIONS: Record<
  IntegrityReviewStatus,
  ReadonlySet<IntegrityReviewStatus>
> = {
  PENDING: new Set(['UNDER_REVIEW', 'CLEARED', 'WARNING_ISSUED', 'VIOLATION_CONFIRMED']),
  UNDER_REVIEW: new Set(['CLEARED', 'WARNING_ISSUED', 'VIOLATION_CONFIRMED']),
  CLEARED: new Set([]),
  WARNING_ISSUED: new Set([]),
  VIOLATION_CONFIRMED: new Set([]),
};

const MIN_RATIONALE_LENGTH = 5;
const MAX_RATIONALE_LENGTH = 2000;

const VALID_CAMERA_POLICIES = new Set<CameraPolicy>(['OPTIONAL', 'REQUIRED']);
const VALID_SIGNAL_CATEGORIES = new Set<IntegrityEventCategory>(['BROWSER', 'CAMERA']);
const VALID_EVENT_TYPES = new Set<IntegrityEventType>([
  'TAB_HIDDEN',
  'TAB_VISIBLE',
  'WINDOW_BLUR',
  'WINDOW_FOCUS',
  'FACE_NOT_DETECTED',
  'MULTIPLE_FACES_DETECTED',
  'FACE_DETECTED',
  'CAMERA_PERMISSION_DENIED',
  'CAMERA_DISCONNECTED',
]);

function formatUserFullName(user: Pick<UserRecord, 'first_name' | 'last_name' | 'email'>): string {
  const full = `${user.first_name} ${user.last_name}`.trim();
  return full || user.email;
}

function resolveAttemptStatus(attempt: AssessmentAttemptRecord, nowMs: number): AttemptStatus {
  if (attempt.status === 'IN_PROGRESS') {
    const expiresMs = Date.parse(attempt.expires_at);
    if (!Number.isNaN(expiresMs) && expiresMs <= nowMs) {
      return 'EXPIRED';
    }
  }
  return attempt.status;
}

function computeAttemptMaxDurationMs(attempt?: AssessmentAttemptRecord): number | null {
  if (!attempt) {
    return null;
  }
  const startedMs = Date.parse(attempt.started_at);
  const expiresMs = Date.parse(attempt.expires_at);
  if (Number.isNaN(startedMs) || Number.isNaN(expiresMs) || expiresMs <= startedMs) {
    return null;
  }
  return expiresMs - startedMs;
}

function findAttemptSubmission(attemptId: string): SubmissionRecord | undefined {
  for (const sub of store.submissions.values()) {
    if (sub.attempt_id === attemptId) {
      return sub;
    }
  }
  return undefined;
}

export function buildAttemptIntegrityMetadataSummary(
  attemptId: string,
  attempt?: AssessmentAttemptRecord,
) {
  const resolvedAttempt = attempt ?? store.attempts.get(attemptId);
  const assessment = resolvedAttempt
    ? store.assessments.get(resolvedAttempt.assessmentId)
    : undefined;
  const review = findIntegrityReviewByAttemptId(attemptId);
  const events = getIntegrityEventsForAttempt(attemptId);
  const cameraPolicy = resolveCameraPolicy(
    resolvedAttempt?.camera_policy ?? assessment?.camera_policy,
  );

  return {
    camera_policy: cameraPolicy,
    integrity_review_required: Boolean(resolvedAttempt?.integrity_review_required),
    integrity_review_status: review?.status ?? null,
    integrity_event_count: events.length,
    camera_interrupted_at: resolvedAttempt?.camera_interrupted_at ?? null,
  };
}

function serializeIntegrityEventForAdmin(event: AttemptIntegrityEventRecord) {
  return {
    id: event.id,
    attempt_id: event.attempt_id,
    category: event.category,
    event_type: event.event_type,
    recorded_at: event.recorded_at,
    metadata: { ...event.metadata },
    trust_level: event.trust_level,
  };
}

function serializeIntegrityReview(review: IntegrityReviewRecord) {
  return {
    id: review.id,
    attempt_id: review.attempt_id,
    assessment_id: review.assessment_id,
    candidate_id: review.candidate_id,
    camera_policy: review.camera_policy,
    status: review.status,
    created_at: review.created_at,
    updated_at: review.updated_at,
    latest_decision_at: review.latest_decision_at,
    reviewer_id: review.reviewer_id,
    summary: {
      ...review.summary,
      event_counts_by_type: { ...review.summary.event_counts_by_type },
    },
  };
}

function serializeAuditLogEntry(entry: IntegrityReviewAuditRecord) {
  return {
    id: entry.id,
    review_id: entry.review_id,
    attempt_id: entry.attempt_id,
    admin_id: entry.admin_id,
    action: entry.action,
    previous_status: entry.previous_status,
    new_status: entry.new_status,
    explanation: entry.explanation,
    created_at: entry.created_at,
  };
}

interface ParsedQueueQuery {
  status: IntegrityReviewStatus | '';
  assessmentId: string;
  cameraPolicy: CameraPolicy | '';
  signalCategory: IntegrityEventCategory | '';
  eventType: IntegrityEventType | '';
  search: string;
  page: number;
  pageSize: number;
  errors?: Record<string, string[]>;
}

function parseIntegrityReviewQueueQuery(req: AuthenticatedRequest): ParsedQueueQuery {
  const errors: Record<string, string[]> = {};
  let status: IntegrityReviewStatus | '' = '';
  let assessmentId = '';
  let cameraPolicy: CameraPolicy | '' = '';
  let signalCategory: IntegrityEventCategory | '' = '';
  let eventType: IntegrityEventType | '' = '';
  let search = '';
  let page = 1;
  let pageSize = DEFAULT_PAGE_SIZE;

  if (req.query.status !== undefined) {
    if (typeof req.query.status !== 'string') {
      errors.status = [
        'Invalid status. Must be PENDING, UNDER_REVIEW, CLEARED, WARNING_ISSUED, or VIOLATION_CONFIRMED.',
      ];
    } else {
      const normalized = req.query.status.trim().toUpperCase();
      if (normalized) {
        if (!VALID_REVIEW_STATUSES.has(normalized as IntegrityReviewStatus)) {
          errors.status = [
            'Invalid status. Must be PENDING, UNDER_REVIEW, CLEARED, WARNING_ISSUED, or VIOLATION_CONFIRMED.',
          ];
        } else {
          status = normalized as IntegrityReviewStatus;
        }
      }
    }
  }

  if (req.query.assessment_id !== undefined) {
    if (typeof req.query.assessment_id !== 'string') {
      errors.assessment_id = ['assessment_id must be a string.'];
    } else {
      assessmentId = req.query.assessment_id.trim();
    }
  }

  if (req.query.camera_policy !== undefined) {
    if (typeof req.query.camera_policy !== 'string') {
      errors.camera_policy = ['Invalid camera_policy. Must be OPTIONAL or REQUIRED.'];
    } else {
      const normalized = req.query.camera_policy.trim().toUpperCase();
      if (normalized) {
        if (!VALID_CAMERA_POLICIES.has(normalized as CameraPolicy)) {
          errors.camera_policy = ['Invalid camera_policy. Must be OPTIONAL or REQUIRED.'];
        } else {
          cameraPolicy = normalized as CameraPolicy;
        }
      }
    }
  }

  const rawCategoryParam = req.query.signal_category ?? req.query.category;
  if (rawCategoryParam !== undefined) {
    if (typeof rawCategoryParam !== 'string') {
      errors.signal_category = ['Invalid signal_category. Must be BROWSER or CAMERA.'];
    } else {
      const normalized = rawCategoryParam.trim().toUpperCase();
      if (normalized) {
        if (!VALID_SIGNAL_CATEGORIES.has(normalized as IntegrityEventCategory)) {
          errors.signal_category = ['Invalid signal_category. Must be BROWSER or CAMERA.'];
        } else {
          signalCategory = normalized as IntegrityEventCategory;
        }
      }
    }
  }

  if (
    typeof req.query.signal_category === 'string' &&
    typeof req.query.category === 'string' &&
    req.query.signal_category.trim() &&
    req.query.category.trim() &&
    req.query.signal_category.trim().toUpperCase() !== req.query.category.trim().toUpperCase()
  ) {
    errors.signal_category = ['Conflicting signal_category and category filter values.'];
  }

  if (req.query.event_type !== undefined) {
    if (typeof req.query.event_type !== 'string') {
      errors.event_type = ['Invalid event_type.'];
    } else {
      const normalized = req.query.event_type.trim().toUpperCase();
      if (normalized) {
        if (!VALID_EVENT_TYPES.has(normalized as IntegrityEventType)) {
          errors.event_type = ['Invalid event_type.'];
        } else {
          eventType = normalized as IntegrityEventType;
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
    assessmentId,
    cameraPolicy,
    signalCategory,
    eventType,
    search,
    page,
    pageSize,
    ...(Object.keys(errors).length > 0 ? { errors } : {}),
  };
}

function buildQueuePageUrl(
  targetPage: number,
  pageSize: number,
  filters: Omit<ParsedQueueQuery, 'page' | 'pageSize' | 'errors'>,
): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.assessmentId) params.set('assessment_id', filters.assessmentId);
  if (filters.cameraPolicy) params.set('camera_policy', filters.cameraPolicy);
  if (filters.signalCategory) params.set('signal_category', filters.signalCategory);
  if (filters.eventType) params.set('event_type', filters.eventType);
  if (filters.search) params.set('search', filters.search);
  params.set('page', String(targetPage));
  params.set('page_size', String(pageSize));
  return `/api/v1/admin/integrity-reviews/?${params.toString()}`;
}

export const integrityReviewRouter = Router();

/**
 * GET /api/v1/admin/integrity-reviews/
 *
 * Paginated admin review queue for flagged assessment attempts.
 */
integrityReviewRouter.get(
  '/admin/integrity-reviews/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const parsed = parseIntegrityReviewQueueQuery(req);
    if (parsed.errors) {
      res.status(400).json(parsed.errors);
      return;
    }

    const {
      status,
      assessmentId,
      cameraPolicy,
      signalCategory,
      eventType,
      search,
      page,
      pageSize,
    } = parsed;

    const nowMs = Date.now();

    interface MatchedReviewItem {
      review: IntegrityReviewRecord;
      attempt: AssessmentAttemptRecord | undefined;
      resolvedAttemptStatus: AttemptStatus | null;
      candidateUser: UserRecord | undefined;
      assessment: ReturnType<typeof store.assessments.get>;
      submission: SubmissionRecord | undefined;
      effectiveCameraPolicy: CameraPolicy;
      eventSummary: ReturnType<typeof summarizeAttemptIntegrityEvents>;
    }

    const matched: MatchedReviewItem[] = [];

    for (const review of store.integrityReviews.values()) {
      if (status && review.status !== status) {
        continue;
      }
      if (assessmentId && review.assessment_id !== assessmentId) {
        continue;
      }

      const attempt = store.attempts.get(review.attempt_id);
      const assessment = store.assessments.get(review.assessment_id);
      const effectiveCameraPolicy = resolveCameraPolicy(
        attempt?.camera_policy ?? review.camera_policy ?? assessment?.camera_policy,
      );

      if (cameraPolicy && effectiveCameraPolicy !== cameraPolicy) {
        continue;
      }

      const candidateUser = store.users.get(review.candidate_id);

      if (search) {
        const firstName = candidateUser ? candidateUser.first_name.toLowerCase() : '';
        const lastName = candidateUser ? candidateUser.last_name.toLowerCase() : '';
        const fullName = candidateUser ? formatUserFullName(candidateUser).toLowerCase() : '';
        const email = candidateUser ? candidateUser.email.toLowerCase() : '';
        const assessmentTitle = assessment ? assessment.title.toLowerCase() : '';

        const matchesSearch =
          firstName.includes(search) ||
          lastName.includes(search) ||
          fullName.includes(search) ||
          email.includes(search) ||
          assessmentTitle.includes(search);

        if (!matchesSearch) {
          continue;
        }
      }

      const events = getIntegrityEventsForAttempt(review.attempt_id);
      if (signalCategory) {
        const hasCategory = events.some((ev) => ev.category === signalCategory);
        if (!hasCategory) {
          continue;
        }
      }
      if (eventType) {
        const hasEventType = events.some((ev) => ev.event_type === eventType);
        if (!hasEventType) {
          continue;
        }
      }

      const resolvedAttemptStatus = attempt ? resolveAttemptStatus(attempt, nowMs) : null;
      const eventSummary = summarizeAttemptIntegrityEvents(
        events,
        attempt?.camera_interrupted_at ?? review.summary.first_camera_interrupted_at ?? null,
        review.summary.trigger_reason,
        {
          maxAttemptDurationMs: computeAttemptMaxDurationMs(attempt),
          cameraPolicy: effectiveCameraPolicy,
          attemptStatus: resolvedAttemptStatus,
        },
      );

      matched.push({
        review,
        attempt,
        resolvedAttemptStatus,
        candidateUser,
        assessment,
        submission: findAttemptSubmission(review.attempt_id),
        effectiveCameraPolicy,
        eventSummary,
      });
    }

    matched.sort((a, b) => {
      const updatedA = Date.parse(a.review.updated_at);
      const updatedB = Date.parse(b.review.updated_at);
      if (!Number.isNaN(updatedA) && !Number.isNaN(updatedB) && updatedB !== updatedA) {
        return updatedB - updatedA;
      }
      const isoDiff = b.review.updated_at.localeCompare(a.review.updated_at);
      if (isoDiff !== 0) {
        return isoDiff;
      }
      return a.review.id.localeCompare(b.review.id);
    });

    const globalStatusCounts: Record<IntegrityReviewStatus, number> = {
      PENDING: 0,
      UNDER_REVIEW: 0,
      CLEARED: 0,
      WARNING_ISSUED: 0,
      VIOLATION_CONFIRMED: 0,
    };
    for (const review of store.integrityReviews.values()) {
      globalStatusCounts[review.status] += 1;
    }
    const globalTotal = store.integrityReviews.size;

    const count = matched.length;
    const totalPages = Math.max(1, Math.ceil(count / pageSize));
    const offset = (page - 1) * pageSize;

    const results = matched.slice(offset, offset + pageSize).map((item) => ({
      id: item.review.id,
      attempt_id: item.review.attempt_id,
      attempt_number: item.attempt?.attempt_number ?? null,
      attempt_status: item.resolvedAttemptStatus,
      assessment: {
        id: item.assessment?.id ?? item.review.assessment_id,
        title: item.assessment?.title ?? 'Unknown Assessment',
        difficulty: item.assessment?.difficulty ?? 'BEGINNER',
        camera_policy: item.effectiveCameraPolicy,
      },
      candidate: {
        id: item.candidateUser?.id ?? item.review.candidate_id,
        first_name: item.candidateUser?.first_name ?? '',
        last_name: item.candidateUser?.last_name ?? '',
        full_name: item.candidateUser
          ? formatUserFullName(item.candidateUser)
          : 'Unknown Candidate',
        email: item.candidateUser?.email ?? '',
      },
      submission_id: item.submission?.id ?? null,
      submission_status: item.submission?.status ?? null,
      camera_policy: item.effectiveCameraPolicy,
      review_status: item.review.status,
      integrity_review_required: Boolean(item.attempt?.integrity_review_required),
      event_counts: {
        total: item.eventSummary.total_events,
        by_category: {
          BROWSER: item.eventSummary.browser_events,
          CAMERA: item.eventSummary.camera_events,
        },
        by_type: { ...item.eventSummary.event_counts_by_type },
      },
      first_camera_interrupted_at: item.eventSummary.first_camera_interrupted_at,
      trigger_reason: item.eventSummary.trigger_reason,
      browser_interruption_summary: {
        interruption_count: item.eventSummary.browser_interruption_count,
        reported_hidden_duration_ms: item.eventSummary.reported_hidden_duration_ms,
        reported_hidden_duration_is_estimated: true,
        unknown_hidden_duration_events: item.eventSummary.unknown_hidden_duration_events,
        first_interrupted_at: item.eventSummary.first_browser_interrupted_at,
        latest_interrupted_at: item.eventSummary.latest_browser_interrupted_at,
        trust_level: 'CLIENT_OBSERVATION' as const,
      },
      camera_intelligence_summary: item.eventSummary.camera_intelligence_summary ?? null,
      latest_decision_at: item.review.latest_decision_at,
      reviewer_id: item.review.reviewer_id,
      created_at: item.review.created_at,
      updated_at: item.review.updated_at,
    }));

    res.status(200).json({
      count,
      current_page_count: results.length,
      page,
      page_size: pageSize,
      total_pages: totalPages,
      next:
        page < totalPages
          ? buildQueuePageUrl(page + 1, pageSize, {
              status,
              assessmentId,
              cameraPolicy,
              signalCategory,
              eventType,
              search,
            })
          : null,
      previous:
        page > 1
          ? buildQueuePageUrl(page - 1, pageSize, {
              status,
              assessmentId,
              cameraPolicy,
              signalCategory,
              eventType,
              search,
            })
          : null,
      summary: {
        total: globalTotal,
        pending: globalStatusCounts.PENDING,
        under_review: globalStatusCounts.UNDER_REVIEW,
        cleared: globalStatusCounts.CLEARED,
        warning_issued: globalStatusCounts.WARNING_ISSUED,
        violation_confirmed: globalStatusCounts.VIOLATION_CONFIRMED,
        by_status: globalStatusCounts,
      },
      results,
    });
  },
);

/**
 * GET /api/v1/admin/attempts/:id/integrity/
 *
 * Detailed attempt integrity timeline, event counts, camera interruption summary,
 * server-authoritative lifecycle timestamps, and existing review audit history.
 * Strictly omits candidate answer text, selected options, and scoring keys.
 */
integrityReviewRouter.get(
  '/admin/attempts/:id/integrity/',
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const attemptId = String(req.params.id).trim();
    const attempt = store.attempts.get(attemptId);
    if (!attempt) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    const nowMs = Date.now();
    const resolvedStatus = resolveAttemptStatus(attempt, nowMs);
    const candidateUser = store.users.get(attempt.candidateId);
    const assessment = store.assessments.get(attempt.assessmentId);
    const submission = findAttemptSubmission(attempt.id);
    const cameraPolicy = resolveCameraPolicy(attempt.camera_policy ?? assessment?.camera_policy);

    const events = getIntegrityEventsForAttempt(attempt.id);
    const review = findIntegrityReviewByAttemptId(attempt.id);
    const eventSummary = summarizeAttemptIntegrityEvents(
      events,
      attempt.camera_interrupted_at ?? review?.summary.first_camera_interrupted_at ?? null,
      review?.summary.trigger_reason ?? null,
      {
        maxAttemptDurationMs: computeAttemptMaxDurationMs(attempt),
        cameraPolicy,
        attemptStatus: resolvedStatus,
      },
    );

    let latestInterruptedAt: string | null = null;
    for (const ev of events) {
      if (ev.event_type === 'CAMERA_DISCONNECTED') {
        latestInterruptedAt = ev.recorded_at;
      }
    }

    interface LifecycleMilestone {
      event_type:
        | 'ATTEMPT_STARTED'
        | 'SUBMISSION_RECORDED'
        | 'SUBMISSION_EVALUATED'
        | 'ATTEMPT_EXPIRED';
      timestamp: string;
      trust_level: 'SERVER_AUTHORITATIVE';
      metadata: Record<string, unknown>;
    }

    const lifecycleEvents: LifecycleMilestone[] = [
      {
        event_type: 'ATTEMPT_STARTED',
        timestamp: attempt.started_at,
        trust_level: 'SERVER_AUTHORITATIVE',
        metadata: {
          attempt_number: attempt.attempt_number,
          expires_at: attempt.expires_at,
        },
      },
    ];

    if (submission) {
      lifecycleEvents.push({
        event_type: 'SUBMISSION_RECORDED',
        timestamp: submission.submitted_at,
        trust_level: 'SERVER_AUTHORITATIVE',
        metadata: {
          submission_id: submission.id,
          status: submission.status,
        },
      });
      if (submission.reviewed_at) {
        lifecycleEvents.push({
          event_type: 'SUBMISSION_EVALUATED',
          timestamp: submission.reviewed_at,
          trust_level: 'SERVER_AUTHORITATIVE',
          metadata: {
            submission_id: submission.id,
            status: submission.status,
          },
        });
      }
    } else if (resolvedStatus === 'EXPIRED') {
      lifecycleEvents.push({
        event_type: 'ATTEMPT_EXPIRED',
        timestamp: attempt.expires_at,
        trust_level: 'SERVER_AUTHORITATIVE',
        metadata: {},
      });
    }

    lifecycleEvents.sort((a, b) => {
      const timeA = Date.parse(a.timestamp);
      const timeB = Date.parse(b.timestamp);
      if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
        return timeA - timeB;
      }
      return a.timestamp.localeCompare(b.timestamp);
    });

    const auditHistory = getIntegrityReviewAuditLogsForAttempt(attempt.id).map(
      serializeAuditLogEntry,
    );

    res.status(200).json({
      attempt: {
        id: attempt.id,
        attempt_number: attempt.attempt_number,
        max_attempts: assessment?.max_attempts ?? 1,
        status: resolvedStatus,
        started_at: attempt.started_at,
        expires_at: attempt.expires_at,
        duration_minutes: assessment?.duration_minutes ?? 0,
        created_at: attempt.created_at,
        updated_at: attempt.updated_at,
      },
      assessment: {
        id: assessment?.id ?? attempt.assessmentId,
        title: assessment?.title ?? 'Unknown Assessment',
        difficulty: assessment?.difficulty ?? 'BEGINNER',
        status: assessment?.status ?? null,
        camera_policy: cameraPolicy,
        passing_score: assessment?.passing_score ?? 0,
      },
      candidate: {
        id: candidateUser?.id ?? attempt.candidateId,
        first_name: candidateUser?.first_name ?? '',
        last_name: candidateUser?.last_name ?? '',
        full_name: candidateUser ? formatUserFullName(candidateUser) : 'Unknown Candidate',
        email: candidateUser?.email ?? '',
      },
      submission: submission
        ? {
            id: submission.id,
            status: submission.status,
            submitted_at: submission.submitted_at,
            reviewed_at: submission.reviewed_at,
            passed: submission.passed,
            final_score: submission.final_score,
            final_percentage: submission.final_percentage,
            total_max_points: submission.total_max_points,
          }
        : null,
      camera_policy: cameraPolicy,
      integrity_review_required: Boolean(attempt.integrity_review_required),
      review_status: review?.status ?? null,
      review: review ? serializeIntegrityReview(review) : null,
      camera_interruption_summary: {
        first_interrupted_at: attempt.camera_interrupted_at ?? null,
        latest_interrupted_at: latestInterruptedAt,
        disconnect_count: eventSummary.event_counts_by_type.CAMERA_DISCONNECTED,
        permission_denied_count: eventSummary.event_counts_by_type.CAMERA_PERMISSION_DENIED,
      },
      browser_interruption_summary: {
        interruption_count: eventSummary.browser_interruption_count,
        reported_hidden_duration_ms: eventSummary.reported_hidden_duration_ms,
        reported_hidden_duration_is_estimated: true,
        unknown_hidden_duration_events: eventSummary.unknown_hidden_duration_events,
        first_interrupted_at: eventSummary.first_browser_interrupted_at,
        latest_interrupted_at: eventSummary.latest_browser_interrupted_at,
        trigger_reason: eventSummary.trigger_reason,
        policy_thresholds: {
          min_interruption_count: BROWSER_INTERRUPTION_REVIEW_POLICY.minInterruptionCount,
          min_reported_hidden_duration_ms:
            BROWSER_INTERRUPTION_REVIEW_POLICY.minReportedHiddenDurationMs,
          duplicate_coalesce_window_ms:
            BROWSER_INTERRUPTION_REVIEW_POLICY.duplicateCoalesceWindowMs,
        },
        trust_level: 'CLIENT_OBSERVATION' as const,
      },
      camera_intelligence_summary: eventSummary.camera_intelligence_summary ?? null,
      event_counts: {
        total: eventSummary.total_events,
        by_category: {
          BROWSER: eventSummary.browser_events,
          CAMERA: eventSummary.camera_events,
        },
        by_type: { ...eventSummary.event_counts_by_type },
      },
      events: events.map(serializeIntegrityEventForAdmin),
      lifecycle_events: lifecycleEvents,
      audit_history: auditHistory,
    });
  },
);

/**
 * POST /api/v1/admin/integrity-reviews/:attemptId/decision/
 *
 * Submits an administrator decision or status transition for an integrity review.
 * Records an immutable audit log entry and updates review metadata.
 * Does not mutate scores, attempts, submissions, or skill evidence.
 */
integrityReviewRouter.post(
  ['/admin/integrity-reviews/:attemptId/decision/', '/admin/integrity-reviews/:attemptId/decision'],
  requireAuth,
  requireRole('ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const attemptId = String(req.params.attemptId || '').trim();
    if (!attemptId) {
      res.status(404).json({ detail: 'Assessment attempt not found.' });
      return;
    }

    const review = findIntegrityReviewByAttemptId(attemptId);
    if (!review) {
      res.status(404).json({ detail: 'Integrity review not found for this attempt.' });
      return;
    }

    if (
      review.status === 'CLEARED' ||
      review.status === 'WARNING_ISSUED' ||
      review.status === 'VIOLATION_CONFIRMED'
    ) {
      res.status(400).json({
        detail: `Cannot change review status once a final decision (${review.status}) has been recorded.`,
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
        'Status is required and must be one of: UNDER_REVIEW, CLEARED, WARNING_ISSUED, VIOLATION_CONFIRMED.',
      ];
    } else if (!VALID_DECISION_TARGET_STATUSES.has(body.status as IntegrityReviewStatus)) {
      errors.status = [
        'Status must be one of: UNDER_REVIEW, CLEARED, WARNING_ISSUED, VIOLATION_CONFIRMED.',
      ];
    }

    let trimmedRationale = '';
    if (body.rationale === undefined || typeof body.rationale !== 'string') {
      errors.rationale = ['Rationale is required and must be a string.'];
    } else {
      trimmedRationale = body.rationale.trim();
      if (!trimmedRationale) {
        errors.rationale = ['Rationale cannot be blank.'];
      } else if (trimmedRationale.length < MIN_RATIONALE_LENGTH) {
        errors.rationale = [`Rationale must be at least ${MIN_RATIONALE_LENGTH} characters.`];
      } else if (trimmedRationale.length > MAX_RATIONALE_LENGTH) {
        errors.rationale = [`Rationale cannot exceed ${MAX_RATIONALE_LENGTH} characters.`];
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const targetStatus = body.status as IntegrityReviewStatus;
    const allowedNext = VALID_STATUS_TRANSITIONS[review.status];

    if (!allowedNext || !allowedNext.has(targetStatus)) {
      if (
        review.status === 'CLEARED' ||
        review.status === 'WARNING_ISSUED' ||
        review.status === 'VIOLATION_CONFIRMED'
      ) {
        res.status(400).json({
          detail: `Cannot change review status once a final decision (${review.status}) has been recorded.`,
        });
        return;
      }
      res.status(400).json({
        detail: `Cannot transition review from ${review.status} to ${targetStatus}.`,
      });
      return;
    }

    const timestamp = nowIso();
    const previousStatus = review.status;
    const previousUpdatedAt = review.updated_at;
    const previousDecisionAt = review.latest_decision_at;
    const previousReviewerId = review.reviewer_id;

    const action: IntegrityReviewAuditAction =
      targetStatus === 'UNDER_REVIEW' ? 'STATUS_CHANGED' : 'DECISION_RECORDED';

    const auditEntry: IntegrityReviewAuditRecord = {
      id: randomUUID(),
      review_id: review.id,
      attempt_id: review.attempt_id,
      admin_id: adminUser.id,
      action,
      previous_status: previousStatus,
      new_status: targetStatus,
      explanation: trimmedRationale,
      created_at: timestamp,
    };

    try {
      store.integrityReviewAuditLogs.set(auditEntry.id, auditEntry);
      review.status = targetStatus;
      review.reviewer_id = adminUser.id;
      review.latest_decision_at = timestamp;
      review.updated_at = timestamp;
    } catch (err) {
      store.integrityReviewAuditLogs.delete(auditEntry.id);
      review.status = previousStatus;
      review.reviewer_id = previousReviewerId;
      review.latest_decision_at = previousDecisionAt;
      review.updated_at = previousUpdatedAt;
      throw err;
    }

    res.status(200).json({
      ...serializeIntegrityReview(review),
      review: serializeIntegrityReview(review),
      audit_entry: serializeAuditLogEntry(auditEntry),
    });
  },
);

export const CANDIDATE_INTEGRITY_REVIEW_EXPLANATIONS: Readonly<
  Record<IntegrityReviewStatus, string>
> = {
  PENDING: 'Your assessment integrity review is pending. No final decision has been recorded.',
  UNDER_REVIEW: 'Your assessment integrity review is currently being examined.',
  CLEARED:
    'Your assessment integrity review has been completed. No integrity violation was confirmed.',
  WARNING_ISSUED:
    'Your assessment integrity review has been completed and an administrative warning has been issued.',
  VIOLATION_CONFIRMED:
    'Your assessment integrity review has been completed and an integrity violation was confirmed by an administrator.',
};

/**
 * GET /api/v1/candidate/attempts/:attemptId/integrity-review/
 *
 * Candidate-safe, read-only visibility into the administrative integrity review status
 * and controlled explanation for the candidate's own assessment attempt.
 * Strictly excludes raw monitoring telemetry, event counts/reasons, internal admin rationale,
 * reviewer identities, audit history, candidate answers, scoring keys, and evaluator feedback.
 */
integrityReviewRouter.get(
  [
    '/candidate/attempts/:attemptId/integrity-review/',
    '/candidate/attempts/:attemptId/integrity-review',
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
    const assessmentTitle = assessment?.title ?? '';
    const review = findIntegrityReviewByAttemptId(attempt.id);

    if (!review) {
      res.status(200).json({
        attempt_id: attempt.id,
        attempt_number: attempt.attempt_number,
        assessment_id: attempt.assessmentId,
        assessment_title: assessmentTitle,
        has_review: false,
        status: null,
        is_pending: false,
        created_at: null,
        latest_decision_at: null,
        outcome_explanation: null,
      });
      return;
    }

    const isPending = review.status === 'PENDING' || review.status === 'UNDER_REVIEW';

    res.status(200).json({
      attempt_id: attempt.id,
      attempt_number: attempt.attempt_number,
      assessment_id: attempt.assessmentId,
      assessment_title: assessmentTitle,
      has_review: true,
      status: review.status,
      is_pending: isPending,
      created_at: review.created_at,
      latest_decision_at: review.latest_decision_at,
      outcome_explanation: CANDIDATE_INTEGRITY_REVIEW_EXPLANATIONS[review.status],
    });
  },
);

