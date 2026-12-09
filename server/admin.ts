import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import { buildAttemptIntegrityMetadataSummary } from './integrityReview.ts';
import {
  nowIso,
  store,
  type AssessmentAttemptRecord,
  type AssessmentDifficulty,
  type AssessmentStatus,
  type AttemptStatus,
  type CandidateProfileRecord,
  type EmployerShortlistRecord,
  type ProfileVisibility,
  type SkillEvidenceRecord,
  type SkillRecord,
  type SubmissionRecord,
  type UserRecord,
  type UserRole,
} from './store.ts';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const VALID_ROLES = new Set<UserRole>(['CANDIDATE', 'EMPLOYER', 'ADMIN']);

type ActivityEventType =
  | 'USER_REGISTERED'
  | 'ASSESSMENT_PUBLISHED'
  | 'SUBMISSION_RECEIVED'
  | 'EVALUATION_COMPLETED';

interface AdminActivityEvent {
  id: string;
  type: ActivityEventType;
  timestamp: string;
  title: string;
  description: string;
  target_path: string | null;
}

const EVENT_PRIORITY: Record<ActivityEventType, number> = {
  EVALUATION_COMPLETED: 0,
  SUBMISSION_RECEIVED: 1,
  ASSESSMENT_PUBLISHED: 2,
  USER_REGISTERED: 3,
};

function formatUserFullName(user: Pick<UserRecord, 'first_name' | 'last_name' | 'email'>): string {
  const full = `${user.first_name} ${user.last_name}`.trim();
  return full || user.email;
}

function findCandidateProfileByUserId(userId: string): CandidateProfileRecord | undefined {
  for (const profile of store.profiles.values()) {
    if (profile.userId === userId) {
      return profile;
    }
  }
  return undefined;
}

function serializeAdminUserSummary(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    full_name: formatUserFullName(user),
    role: user.role,
    is_active: user.is_active,
    date_joined: user.date_joined,
    updated_at: user.updated_at,
  };
}

function buildUserActivitySummary(user: UserRecord) {
  if (user.role === 'CANDIDATE') {
    const profile = findCandidateProfileByUserId(user.id);
    const verifiedSkillIds = new Set<string>();
    for (const ev of store.skillEvidence.values()) {
      if (ev.candidate_id === user.id) {
        verifiedSkillIds.add(ev.skill_id);
      }
    }

    let selfReportedSkillsCount = 0;
    if (profile) {
      for (const cs of store.candidateSkills.values()) {
        if (cs.candidateProfileId === profile.id && !verifiedSkillIds.has(cs.skillId)) {
          selfReportedSkillsCount += 1;
        }
      }
    }

    let attemptsCount = 0;
    for (const att of store.attempts.values()) {
      if (att.candidateId === user.id) {
        attemptsCount += 1;
      }
    }

    let submissionsCount = 0;
    for (const sub of store.submissions.values()) {
      if (sub.candidate_id === user.id) {
        submissionsCount += 1;
      }
    }

    return {
      candidate_summary: {
        profile_id: profile?.id ?? null,
        headline: profile?.headline ?? '',
        visibility: profile?.visibility ?? null,
        availability_status: profile?.availability_status ?? null,
        verified_skills_count: verifiedSkillIds.size,
        self_reported_skills_count: selfReportedSkillsCount,
        attempts_count: attemptsCount,
        submissions_count: submissionsCount,
      },
      employer_summary: null,
      admin_summary: null,
    };
  }

  if (user.role === 'EMPLOYER') {
    let shortlistCount = 0;
    for (const entry of store.shortlists.values()) {
      if (entry.employer_id === user.id) {
        shortlistCount += 1;
      }
    }

    return {
      candidate_summary: null,
      employer_summary: {
        shortlist_count: shortlistCount,
      },
      admin_summary: null,
    };
  }

  let assessmentsCreatedCount = 0;
  for (const assessment of store.assessments.values()) {
    if (assessment.created_by === user.id) {
      assessmentsCreatedCount += 1;
    }
  }

  let evaluationsCompletedCount = 0;
  for (const evaluation of store.evaluations.values()) {
    if (evaluation.reviewer_id === user.id) {
      evaluationsCompletedCount += 1;
    }
  }

  return {
    candidate_summary: null,
    employer_summary: null,
    admin_summary: {
      assessments_created_count: assessmentsCreatedCount,
      evaluations_completed_count: evaluationsCompletedCount,
    },
  };
}

function serializeAdminUserDetail(user: UserRecord) {
  return {
    ...serializeAdminUserSummary(user),
    activity_summary: buildUserActivitySummary(user),
  };
}

function parseUsersListQuery(req: AuthenticatedRequest): {
  search: string;
  role: UserRole | '';
  isActive: boolean | null;
  page: number;
  pageSize: number;
  errors?: Record<string, string[]>;
} {
  const errors: Record<string, string[]> = {};
  let search = '';
  let role: UserRole | '' = '';
  let isActive: boolean | null = null;
  let page = 1;
  let pageSize = DEFAULT_PAGE_SIZE;

  if (req.query.search !== undefined) {
    if (typeof req.query.search !== 'string') {
      errors.search = ['Search parameter must be a string.'];
    } else {
      search = req.query.search.trim().toLowerCase();
    }
  }

  if (req.query.role !== undefined) {
    if (typeof req.query.role !== 'string') {
      errors.role = ['Invalid role filter. Expected CANDIDATE, EMPLOYER, or ADMIN.'];
    } else {
      const normalized = req.query.role.trim().toUpperCase();
      if (normalized) {
        if (!VALID_ROLES.has(normalized as UserRole)) {
          errors.role = ['Invalid role filter. Expected CANDIDATE, EMPLOYER, or ADMIN.'];
        } else {
          role = normalized as UserRole;
        }
      }
    }
  }

  if (req.query.is_active !== undefined) {
    if (typeof req.query.is_active !== 'string') {
      errors.is_active = ['Invalid is_active filter. Expected "true" or "false".'];
    } else {
      const normalized = req.query.is_active.trim().toLowerCase();
      if (normalized === 'true') {
        isActive = true;
      } else if (normalized === 'false') {
        isActive = false;
      } else if (normalized !== '') {
        errors.is_active = ['Invalid is_active filter. Expected "true" or "false".'];
      }
    }
  }

  if (req.query.page !== undefined) {
    if (typeof req.query.page !== 'string') {
      errors.page = ['page must be a positive integer.'];
    } else {
      const rawPage = req.query.page.trim();
      const parsedPage = Number(rawPage);
      if (!rawPage || !Number.isInteger(parsedPage) || parsedPage < 1) {
        errors.page = ['page must be a positive integer.'];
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
    search,
    role,
    isActive,
    page,
    pageSize,
    ...(Object.keys(errors).length > 0 ? { errors } : {}),
  };
}

function buildUsersPageUrl(
  targetPage: number,
  pageSize: number,
  filters: { search: string; role: UserRole | ''; isActive: boolean | null },
): string {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.role) params.set('role', filters.role);
  if (filters.isActive !== null) params.set('is_active', String(filters.isActive));
  params.set('page', String(targetPage));
  params.set('page_size', String(pageSize));
  return `/api/v1/admin/users/?${params.toString()}`;
}

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

/**
 * GET /api/v1/admin/overview/
 *
 * Returns platform-wide operational KPIs and recent chronological activity
 * derived exclusively from verified in-memory store records.
 */
adminRouter.get('/overview/', (_req: AuthenticatedRequest, res: Response) => {
  const byRole: Record<UserRole, { total: number; active: number; inactive: number }> = {
    CANDIDATE: { total: 0, active: 0, inactive: 0 },
    EMPLOYER: { total: 0, active: 0, inactive: 0 },
    ADMIN: { total: 0, active: 0, inactive: 0 },
  };

  let totalUsers = 0;
  let activeUsers = 0;
  let inactiveUsers = 0;

  for (const user of store.users.values()) {
    totalUsers += 1;
    if (user.is_active) {
      activeUsers += 1;
      byRole[user.role].active += 1;
    } else {
      inactiveUsers += 1;
      byRole[user.role].inactive += 1;
    }
    byRole[user.role].total += 1;
  }

  const verifiedCandidateIds = new Set<string>();
  for (const ev of store.skillEvidence.values()) {
    const candidate = store.users.get(ev.candidate_id);
    if (candidate && candidate.role === 'CANDIDATE') {
      verifiedCandidateIds.add(candidate.id);
    }
  }

  const profileVisibility: Record<ProfileVisibility, number> = {
    PUBLIC: 0,
    EMPLOYERS_ONLY: 0,
    PRIVATE: 0,
  };
  for (const profile of store.profiles.values()) {
    const owner = store.users.get(profile.userId);
    if (owner && owner.role === 'CANDIDATE') {
      profileVisibility[profile.visibility] += 1;
    }
  }

  const assessmentsByStatus: Record<AssessmentStatus, number> = {
    DRAFT: 0,
    PUBLISHED: 0,
    ARCHIVED: 0,
  };
  const assessmentsByDifficulty: Record<AssessmentDifficulty, number> = {
    BEGINNER: 0,
    INTERMEDIATE: 0,
    ADVANCED: 0,
    EXPERT: 0,
  };
  for (const assessment of store.assessments.values()) {
    assessmentsByStatus[assessment.status] += 1;
    assessmentsByDifficulty[assessment.difficulty] += 1;
  }

  const nowMs = Date.now();
  const attemptsByStatus: Record<AttemptStatus, number> = {
    IN_PROGRESS: 0,
    SUBMITTED: 0,
    EXPIRED: 0,
  };
  for (const attempt of store.attempts.values()) {
    if (attempt.status === 'IN_PROGRESS' && Date.parse(attempt.expires_at) <= nowMs) {
      attemptsByStatus.EXPIRED += 1;
    } else {
      attemptsByStatus[attempt.status] += 1;
    }
  }

  let pendingEvaluation = 0;
  let pendingManualTasks = 0;
  let autoGraded = 0;
  let evaluated = 0;
  let finalizedPassed = 0;
  let finalizedFailed = 0;

  for (const sub of store.submissions.values()) {
    if (sub.status === 'PENDING_EVALUATION') {
      pendingEvaluation += 1;
      pendingManualTasks += sub.pending_manual_tasks;
    } else if (sub.status === 'AUTO_GRADED') {
      autoGraded += 1;
    } else if (sub.status === 'EVALUATED') {
      evaluated += 1;
    }

    if ((sub.status === 'AUTO_GRADED' || sub.status === 'EVALUATED') && sub.passed !== null) {
      if (sub.passed) {
        finalizedPassed += 1;
      } else {
        finalizedFailed += 1;
      }
    }
  }

  const finalizedCount = finalizedPassed + finalizedFailed;
  const passRatePercentage =
    finalizedCount > 0 ? Number(((finalizedPassed / finalizedCount) * 100).toFixed(1)) : null;

  const events: AdminActivityEvent[] = [];

  for (const user of store.users.values()) {
    if (!user.date_joined) continue;
    events.push({
      id: `user-reg-${user.id}`,
      type: 'USER_REGISTERED',
      timestamp: user.date_joined,
      title: `New ${user.role.toLowerCase()} registered`,
      description: `${formatUserFullName(user)} (${user.email}) joined as ${user.role}`,
      target_path: '/admin/users',
    });
  }

  for (const assessment of store.assessments.values()) {
    if (!assessment.published_at) continue;
    events.push({
      id: `assessment-pub-${assessment.id}`,
      type: 'ASSESSMENT_PUBLISHED',
      timestamp: assessment.published_at,
      title: 'Assessment published',
      description: `${assessment.title} (${assessment.difficulty})`,
      target_path: '/admin/assessments',
    });
  }

  for (const sub of store.submissions.values()) {
    if (!sub.submitted_at) continue;
    const candidate = store.users.get(sub.candidate_id);
    const candidateName = candidate ? formatUserFullName(candidate) : 'Candidate';
    const assessmentTitle = store.assessments.get(sub.assessment_id)?.title ?? sub.assessment_title;
    events.push({
      id: `submission-${sub.id}`,
      type: 'SUBMISSION_RECEIVED',
      timestamp: sub.submitted_at,
      title: 'Submission received',
      description: `${candidateName} submitted ${assessmentTitle}`,
      target_path: `/admin/submissions/${sub.id}`,
    });
  }

  for (const ev of store.evaluations.values()) {
    if (!ev.reviewed_at) continue;
    const candidate = store.users.get(ev.candidate_id);
    const candidateName = candidate ? formatUserFullName(candidate) : 'Candidate';
    const submission = store.submissions.get(ev.submission_id);
    const assessmentTitle =
      (submission && store.assessments.get(submission.assessment_id)?.title) ??
      submission?.assessment_title ??
      'Assessment';
    events.push({
      id: `evaluation-${ev.id}`,
      type: 'EVALUATION_COMPLETED',
      timestamp: ev.reviewed_at,
      title: `Evaluation completed (${ev.passed ? 'Passed' : 'Not Passed'})`,
      description: `${ev.reviewer_name} reviewed ${candidateName} on ${assessmentTitle}`,
      target_path: `/admin/submissions/${ev.submission_id}`,
    });
  }

  events.sort((a, b) => {
    const timeDiff = Date.parse(b.timestamp) - Date.parse(a.timestamp);
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    const isoDiff = b.timestamp.localeCompare(a.timestamp);
    if (isoDiff !== 0) {
      return isoDiff;
    }
    const priorityDiff = EVENT_PRIORITY[a.type] - EVENT_PRIORITY[b.type];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return a.id.localeCompare(b.id);
  });

  res.status(200).json({
    generated_at: nowIso(),
    users: {
      total: totalUsers,
      active: activeUsers,
      inactive: inactiveUsers,
      by_role: byRole,
      candidates_with_verified_skills: verifiedCandidateIds.size,
      profile_visibility: profileVisibility,
    },
    assessments: {
      total: store.assessments.size,
      by_status: assessmentsByStatus,
      by_difficulty: assessmentsByDifficulty,
      canonical_skills_count: store.skills.size,
      total_tasks_count: store.tasks.size,
      total_attempts: store.attempts.size,
      attempts_by_status: attemptsByStatus,
    },
    submissions: {
      total: store.submissions.size,
      pending_evaluation: pendingEvaluation,
      pending_manual_tasks: pendingManualTasks,
      auto_graded: autoGraded,
      evaluated,
      finalized_passed: finalizedPassed,
      finalized_failed: finalizedFailed,
      pass_rate_percentage: passRatePercentage,
      verified_evidence_count: store.skillEvidence.size,
    },
    recent_activity: events.slice(0, 10),
  });
});

/**
 * GET /api/v1/admin/users/
 *
 * Lists platform accounts with search, role/status filtering, and strict pagination.
 */
adminRouter.get('/users/', (req: AuthenticatedRequest, res: Response) => {
  const { search, role, isActive, page, pageSize, errors } = parseUsersListQuery(req);
  if (errors) {
    res.status(400).json(errors);
    return;
  }

  let overallTotal = 0;
  let overallActive = 0;
  let overallInactive = 0;
  const matched: UserRecord[] = [];

  for (const user of store.users.values()) {
    overallTotal += 1;
    if (user.is_active) {
      overallActive += 1;
    } else {
      overallInactive += 1;
    }

    if (role && user.role !== role) {
      continue;
    }
    if (isActive !== null && user.is_active !== isActive) {
      continue;
    }
    if (search) {
      const fullName = `${user.first_name} ${user.last_name}`.trim().toLowerCase();
      const matchesSearch =
        user.first_name.toLowerCase().includes(search) ||
        user.last_name.toLowerCase().includes(search) ||
        fullName.includes(search) ||
        user.email.toLowerCase().includes(search);
      if (!matchesSearch) {
        continue;
      }
    }

    matched.push(user);
  }

  matched.sort(
    (a, b) =>
      b.date_joined.localeCompare(a.date_joined) ||
      a.email.localeCompare(b.email) ||
      a.id.localeCompare(b.id),
  );

  const count = matched.length;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const offset = (page - 1) * pageSize;
  const results = matched.slice(offset, offset + pageSize).map(serializeAdminUserSummary);

  res.status(200).json({
    count,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    next:
      page < totalPages
        ? buildUsersPageUrl(page + 1, pageSize, { search, role, isActive })
        : null,
    previous:
      page > 1 ? buildUsersPageUrl(page - 1, pageSize, { search, role, isActive }) : null,
    summary: {
      total: overallTotal,
      active: overallActive,
      inactive: overallInactive,
    },
    results,
  });
});

/**
 * GET /api/v1/admin/users/:id/
 *
 * Returns safe user account metadata and a role-appropriate operational summary.
 */
adminRouter.get('/users/:id/', (req: AuthenticatedRequest, res: Response) => {
  const userId = String(req.params.id).trim();
  const user = store.users.get(userId);
  if (!user) {
    res.status(404).json({ detail: 'User not found.' });
    return;
  }

  res.status(200).json(serializeAdminUserDetail(user));
});

/**
 * PATCH /api/v1/admin/users/:id/
 *
 * Updates account active status (`is_active`) with self-deactivation and
 * last-active-admin protections and token_version invalidation on deactivation.
 */
adminRouter.patch('/users/:id/', (req: AuthenticatedRequest, res: Response) => {
  const userId = String(req.params.id).trim();
  const targetUser = store.users.get(userId);
  if (!targetUser) {
    res.status(404).json({ detail: 'User not found.' });
    return;
  }

  const rawBody = req.body;
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    res.status(400).json({ detail: 'Invalid payload.' });
    return;
  }

  const body = rawBody as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  for (const key of Object.keys(body)) {
    if (key !== 'is_active') {
      errors[key] = ['Updating this field is not permitted.'];
    }
  }

  if (typeof body.is_active !== 'boolean') {
    errors.is_active = ['is_active must be a boolean.'];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const nextIsActive = body.is_active as boolean;

  if (!nextIsActive) {
    if (targetUser.id === req.user!.id) {
      res.status(400).json({
        detail: 'Administrators cannot deactivate their own account.',
      });
      return;
    }

    if (targetUser.role === 'ADMIN') {
      let otherActiveAdmins = 0;
      for (const candidateAdmin of store.users.values()) {
        if (
          candidateAdmin.id !== targetUser.id &&
          candidateAdmin.role === 'ADMIN' &&
          candidateAdmin.is_active
        ) {
          otherActiveAdmins += 1;
        }
      }
      if (otherActiveAdmins === 0) {
        res.status(400).json({
          detail: 'Cannot deactivate the last active administrator.',
        });
        return;
      }
    }
  }

  if (targetUser.is_active !== nextIsActive) {
    if (targetUser.is_active && !nextIsActive) {
      targetUser.token_version += 1;
    }
    targetUser.is_active = nextIsActive;
    targetUser.updated_at = nowIso();
  }

  res.status(200).json(serializeAdminUserDetail(targetUser));
});

function serializeSkillMeta(
  skillId: string,
): Pick<SkillRecord, 'id' | 'name' | 'category' | 'description'> {
  const skill = store.skills.get(skillId);
  if (skill) {
    return {
      id: skill.id,
      name: skill.name,
      category: skill.category,
      description: skill.description,
    };
  }
  return {
    id: skillId,
    name: 'Unknown Skill',
    category: 'Uncategorized',
    description: '',
  };
}

function buildCandidateVerifiedSkills(candidateId: string) {
  const evidenceBySkillId = new Map<string, SkillEvidenceRecord[]>();
  for (const ev of store.skillEvidence.values()) {
    if (ev.candidate_id === candidateId) {
      const list = evidenceBySkillId.get(ev.skill_id) ?? [];
      list.push(ev);
      evidenceBySkillId.set(ev.skill_id, list);
    }
  }

  return Array.from(evidenceBySkillId.entries())
    .map(([skillId, items]) => {
      const skillMeta = serializeSkillMeta(skillId);
      const bestPercentage = items.reduce(
        (max, item) => (item.final_percentage > max ? item.final_percentage : max),
        0,
      );
      const sortedItems = [...items].sort((a, b) => b.verified_at.localeCompare(a.verified_at));

      return {
        id: skillMeta.id,
        name: skillMeta.name,
        category: skillMeta.category,
        evidence_count: items.length,
        best_percentage: bestPercentage,
        latest_verified_at: sortedItems[0]?.verified_at ?? '',
      };
    })
    .sort(
      (a, b) =>
        b.latest_verified_at.localeCompare(a.latest_verified_at) || a.name.localeCompare(b.name),
    );
}

function buildSanitizedCandidateForShortlist(
  user: UserRecord,
  profile: CandidateProfileRecord,
  shortlistedAt: string,
) {
  const verifiedSkills = buildCandidateVerifiedSkills(user.id);
  return {
    candidate_id: user.id,
    profile_id: profile.id,
    first_name: user.first_name,
    last_name: user.last_name,
    full_name: formatUserFullName(user),
    headline: profile.headline,
    location: profile.location,
    availability_status: profile.availability_status,
    years_of_experience: profile.years_of_experience,
    verified_skills_count: verifiedSkills.length,
    verified_skills: verifiedSkills,
    github_url: profile.github_url,
    linkedin_url: profile.linkedin_url,
    portfolio_url: profile.portfolio_url,
    shortlisted_at: shortlistedAt,
  };
}

function parsePaginationParams(
  query: AuthenticatedRequest['query'],
  defaultPageSize = DEFAULT_PAGE_SIZE,
  maxPageSize = 50,
): { page: number; pageSize: number; errors?: Record<string, string[]> } {
  const errors: Record<string, string[]> = {};
  let page = 1;
  let pageSize = defaultPageSize;

  if (query.page !== undefined) {
    if (typeof query.page !== 'string') {
      errors.page = ['page must be an integer >= 1.'];
    } else {
      const rawPage = query.page.trim();
      const parsedPage = Number(rawPage);
      if (!rawPage || !Number.isInteger(parsedPage) || parsedPage < 1) {
        errors.page = ['page must be an integer >= 1.'];
      } else {
        page = parsedPage;
      }
    }
  }

  if (query.page_size !== undefined) {
    if (typeof query.page_size !== 'string') {
      errors.page_size = [`page_size must be an integer between 1 and ${maxPageSize}.`];
    } else {
      const rawSize = query.page_size.trim();
      const parsedSize = Number(rawSize);
      if (
        !rawSize ||
        !Number.isInteger(parsedSize) ||
        parsedSize < 1 ||
        parsedSize > maxPageSize
      ) {
        errors.page_size = [`page_size must be an integer between 1 and ${maxPageSize}.`];
      } else {
        pageSize = parsedSize;
      }
    }
  }

  return {
    page,
    pageSize,
    ...(Object.keys(errors).length > 0 ? { errors } : {}),
  };
}

function buildEmployerShortlistPageUrl(
  employerId: string,
  targetPage: number,
  pageSize: number,
): string {
  const params = new URLSearchParams();
  params.set('page', String(targetPage));
  params.set('page_size', String(pageSize));
  return `/api/v1/admin/employers/${encodeURIComponent(employerId)}/shortlist/?${params.toString()}`;
}

/**
 * GET /api/v1/admin/employers/:id/shortlist/
 *
 * Returns a paginated shortlist of candidates saved by the specified employer.
 * Sanitizes candidate data (never exposes email), excludes private/inactive candidates
 * before pagination, and includes employer metadata.
 */
adminRouter.get('/employers/:id/shortlist/', (req: AuthenticatedRequest, res: Response) => {
  const employerId = String(req.params.id).trim();
  const employerUser = store.users.get(employerId);

  if (!employerUser || employerUser.role !== 'EMPLOYER') {
    res.status(404).json({ detail: 'Employer not found.' });
    return;
  }

  const { page, pageSize, errors } = parsePaginationParams(req.query, DEFAULT_PAGE_SIZE, 50);
  if (errors) {
    res.status(400).json(errors);
    return;
  }

  // Preserve insertion order for records created within the same ms
  const ownedEntries: Array<{ entry: EmployerShortlistRecord; order: number }> = [];
  let index = 0;
  for (const entry of store.shortlists.values()) {
    if (entry.employer_id === employerUser.id) {
      ownedEntries.push({ entry, order: index });
    }
    index += 1;
  }

  ownedEntries.sort((a, b) => {
    const timeA = Date.parse(a.entry.created_at);
    const timeB = Date.parse(b.entry.created_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
      return timeB - timeA;
    }
    const isoDiff = b.entry.created_at.localeCompare(a.entry.created_at);
    if (isoDiff !== 0) {
      return isoDiff;
    }
    return b.order - a.order || a.entry.id.localeCompare(b.entry.id);
  });

  const visibleCandidates: ReturnType<typeof buildSanitizedCandidateForShortlist>[] = [];
  for (const { entry } of ownedEntries) {
    const candidateUser = store.users.get(entry.candidate_id);
    if (!candidateUser || candidateUser.role !== 'CANDIDATE' || !candidateUser.is_active) {
      continue;
    }
    const profile = findCandidateProfileByUserId(candidateUser.id);
    if (!profile || profile.visibility === 'PRIVATE') {
      continue;
    }

    visibleCandidates.push(
      buildSanitizedCandidateForShortlist(candidateUser, profile, entry.created_at),
    );
  }

  const count = visibleCandidates.length;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const offset = (page - 1) * pageSize;
  const results = visibleCandidates.slice(offset, offset + pageSize);

  res.status(200).json({
    count,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    next:
      page < totalPages ? buildEmployerShortlistPageUrl(employerUser.id, page + 1, pageSize) : null,
    previous:
      page > 1 ? buildEmployerShortlistPageUrl(employerUser.id, page - 1, pageSize) : null,
    employer: {
      id: employerUser.id,
      full_name: formatUserFullName(employerUser),
      email: employerUser.email,
      is_active: employerUser.is_active,
      date_joined: employerUser.date_joined,
    },
    results,
  });
});

const VALID_ATTEMPT_STATUS_FILTER = new Set<AttemptStatus>(['IN_PROGRESS', 'SUBMITTED', 'EXPIRED']);

function resolveAttemptStatus(attempt: AssessmentAttemptRecord, nowMs: number): AttemptStatus {
  if (attempt.status === 'IN_PROGRESS') {
    const expiresMs = Date.parse(attempt.expires_at);
    if (!Number.isNaN(expiresMs) && expiresMs <= nowMs) {
      return 'EXPIRED';
    }
  }
  return attempt.status;
}

function findAttemptSubmission(attemptId: string): SubmissionRecord | undefined {
  for (const sub of store.submissions.values()) {
    if (sub.attempt_id === attemptId) {
      return sub;
    }
  }
  return undefined;
}

function parseAttemptsListQuery(req: AuthenticatedRequest): {
  status: AttemptStatus | '';
  assessmentId: string;
  candidateId: string;
  search: string;
  page: number;
  pageSize: number;
  errors?: Record<string, string[]>;
} {
  const errors: Record<string, string[]> = {};
  let status: AttemptStatus | '' = '';
  let assessmentId = '';
  let candidateId = '';
  let search = '';
  let page = 1;
  let pageSize = DEFAULT_PAGE_SIZE;

  if (req.query.status !== undefined) {
    if (typeof req.query.status !== 'string') {
      errors.status = ['Invalid status. Must be IN_PROGRESS, SUBMITTED, or EXPIRED.'];
    } else {
      const normalized = req.query.status.trim().toUpperCase();
      if (normalized) {
        if (!VALID_ATTEMPT_STATUS_FILTER.has(normalized as AttemptStatus)) {
          errors.status = ['Invalid status. Must be IN_PROGRESS, SUBMITTED, or EXPIRED.'];
        } else {
          status = normalized as AttemptStatus;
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

  if (req.query.candidate_id !== undefined) {
    if (typeof req.query.candidate_id !== 'string') {
      errors.candidate_id = ['candidate_id must be a string.'];
    } else {
      candidateId = req.query.candidate_id.trim();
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
      errors.page_size = ['page_size must be an integer between 1 and 50.'];
    } else {
      const rawSize = req.query.page_size.trim();
      const parsedSize = Number(rawSize);
      if (
        !rawSize ||
        !Number.isInteger(parsedSize) ||
        parsedSize < 1 ||
        parsedSize > 50
      ) {
        errors.page_size = ['page_size must be an integer between 1 and 50.'];
      } else {
        pageSize = parsedSize;
      }
    }
  }

  return {
    status,
    assessmentId,
    candidateId,
    search,
    page,
    pageSize,
    ...(Object.keys(errors).length > 0 ? { errors } : {}),
  };
}

function buildAttemptsPageUrl(
  targetPage: number,
  pageSize: number,
  filters: {
    status: AttemptStatus | '';
    assessmentId: string;
    candidateId: string;
    search: string;
  },
): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.assessmentId) params.set('assessment_id', filters.assessmentId);
  if (filters.candidateId) params.set('candidate_id', filters.candidateId);
  if (filters.search) params.set('search', filters.search);
  params.set('page', String(targetPage));
  params.set('page_size', String(pageSize));
  return `/api/v1/admin/attempts/?${params.toString()}`;
}

/**
 * GET /api/v1/admin/attempts/
 *
 * Returns paginated assessment attempts with filtering, dynamic expiration resolution,
 * deterministic sorting, and summary metrics.
 */
adminRouter.get('/attempts/', (req: AuthenticatedRequest, res: Response) => {
  const { status, assessmentId, candidateId, search, page, pageSize, errors } =
    parseAttemptsListQuery(req);

  if (errors) {
    res.status(400).json(errors);
    return;
  }

  const nowMs = Date.now();
  interface MatchedAttempt {
    attempt: AssessmentAttemptRecord;
    resolvedStatus: AttemptStatus;
    candidateUser: UserRecord | undefined;
    assessment: ReturnType<typeof store.assessments.get>;
  }

  const matched: MatchedAttempt[] = [];

  for (const attempt of store.attempts.values()) {
    if (assessmentId && attempt.assessmentId !== assessmentId) {
      continue;
    }
    if (candidateId && attempt.candidateId !== candidateId) {
      continue;
    }

    const candidateUser = store.users.get(attempt.candidateId);
    const assessment = store.assessments.get(attempt.assessmentId);

    if (search) {
      const firstName = candidateUser ? candidateUser.first_name.toLowerCase() : '';
      const lastName = candidateUser ? candidateUser.last_name.toLowerCase() : '';
      const fullName = candidateUser ? formatUserFullName(candidateUser).toLowerCase() : '';
      const email = candidateUser ? candidateUser.email.toLowerCase() : '';
      const assessmentTitle = assessment ? assessment.title.toLowerCase() : '';

      const searchMatches =
        firstName.includes(search) ||
        lastName.includes(search) ||
        fullName.includes(search) ||
        email.includes(search) ||
        assessmentTitle.includes(search);

      if (!searchMatches) {
        continue;
      }
    }

    const resolvedStatus = resolveAttemptStatus(attempt, nowMs);

    if (status && resolvedStatus !== status) {
      continue;
    }

    matched.push({
      attempt,
      resolvedStatus,
      candidateUser,
      assessment,
    });
  }

  matched.sort((a, b) => {
    const timeA = Date.parse(a.attempt.started_at);
    const timeB = Date.parse(b.attempt.started_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
      return timeB - timeA;
    }
    const isoDiff = b.attempt.started_at.localeCompare(a.attempt.started_at);
    if (isoDiff !== 0) {
      return isoDiff;
    }
    return a.attempt.id.localeCompare(b.attempt.id);
  });

  const count = matched.length;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const offset = (page - 1) * pageSize;

  let inProgressCount = 0;
  let submittedCount = 0;
  let expiredCount = 0;

  for (const item of matched) {
    if (item.resolvedStatus === 'IN_PROGRESS') {
      inProgressCount += 1;
    } else if (item.resolvedStatus === 'SUBMITTED') {
      submittedCount += 1;
    } else if (item.resolvedStatus === 'EXPIRED') {
      expiredCount += 1;
    }
  }

  const results = matched.slice(offset, offset + pageSize).map((item) => {
    const { attempt, resolvedStatus, candidateUser, assessment } = item;
    const sub = findAttemptSubmission(attempt.id);
    const submissionSummary = sub
      ? {
          id: sub.id,
          status: sub.status,
          submitted_at: sub.submitted_at,
          passed: sub.passed,
          final_score: sub.final_score,
          final_percentage: sub.final_percentage,
        }
      : null;

    return {
      id: attempt.id,
      attempt_number: attempt.attempt_number,
      max_attempts: assessment?.max_attempts ?? 1,
      status: resolvedStatus,
      started_at: attempt.started_at,
      expires_at: attempt.expires_at,
      duration_minutes: assessment?.duration_minutes ?? 0,
      candidate: {
        id: candidateUser?.id ?? attempt.candidateId,
        first_name: candidateUser?.first_name ?? '',
        last_name: candidateUser?.last_name ?? '',
        full_name: candidateUser ? formatUserFullName(candidateUser) : 'Unknown Candidate',
        email: candidateUser?.email ?? '',
      },
      assessment: {
        id: assessment?.id ?? attempt.assessmentId,
        title: assessment?.title ?? 'Unknown Assessment',
        difficulty: assessment?.difficulty ?? 'BEGINNER',
      },
      submission: submissionSummary,
      ...buildAttemptIntegrityMetadataSummary(attempt.id, attempt),
    };
  });

  res.status(200).json({
    count,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    next:
      page < totalPages
        ? buildAttemptsPageUrl(page + 1, pageSize, {
            status,
            assessmentId,
            candidateId,
            search,
          })
        : null,
    previous:
      page > 1
        ? buildAttemptsPageUrl(page - 1, pageSize, {
            status,
            assessmentId,
            candidateId,
            search,
          })
        : null,
    summary: {
      total: count,
      in_progress: inProgressCount,
      submitted: submittedCount,
      expired: expiredCount,
    },
    results,
  });
});

/**
 * GET /api/v1/admin/attempts/:id/
 *
 * Returns detailed attempt information, candidate identity, assessment metadata,
 * progress summary (answered vs total tasks), and submission evaluation summary if submitted.
 * Guarantees zero exposure of candidate answers, selected options, or scoring keys.
 */
adminRouter.get('/attempts/:id/', (req: AuthenticatedRequest, res: Response) => {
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

  const totalTasksCount = Array.from(store.tasks.values()).filter(
    (t) => t.assessmentId === attempt.assessmentId,
  ).length;

  const sub = findAttemptSubmission(attempt.id);

  let answeredTasksCount: number;
  if (sub) {
    answeredTasksCount = sub.answered_tasks;
  } else {
    const answeredTaskIds = new Set<string>();
    for (const resp of store.attemptResponses.values()) {
      if (resp.attemptId === attempt.id) {
        const hasText =
          typeof resp.response_text === 'string' && resp.response_text.trim().length > 0;
        const hasOption =
          typeof resp.selected_option_id === 'string' &&
          resp.selected_option_id.trim().length > 0;
        if (hasText || hasOption) {
          answeredTaskIds.add(resp.taskId);
        }
      }
    }
    answeredTasksCount = answeredTaskIds.size;
  }

  const submissionSummary = sub
    ? {
        id: sub.id,
        status: sub.status,
        submitted_at: sub.submitted_at,
        passed: sub.passed,
        objective_score: sub.objective_score,
        objective_max_points: sub.objective_max_points,
        objective_percentage: sub.objective_percentage,
        manual_score: sub.manual_score,
        manual_max_points: sub.manual_max_points,
        final_score: sub.final_score,
        total_max_points: sub.total_max_points,
        final_percentage: sub.final_percentage,
        requires_manual_evaluation: sub.requires_manual_evaluation,
        pending_manual_tasks: sub.pending_manual_tasks,
        reviewed_at: sub.reviewed_at,
      }
    : null;

  res.status(200).json({
    id: attempt.id,
    attempt_number: attempt.attempt_number,
    max_attempts: assessment?.max_attempts ?? 1,
    status: resolvedStatus,
    started_at: attempt.started_at,
    expires_at: attempt.expires_at,
    duration_minutes: assessment?.duration_minutes ?? 0,
    candidate: {
      id: candidateUser?.id ?? attempt.candidateId,
      first_name: candidateUser?.first_name ?? '',
      last_name: candidateUser?.last_name ?? '',
      full_name: candidateUser ? formatUserFullName(candidateUser) : 'Unknown Candidate',
      email: candidateUser?.email ?? '',
    },
    assessment: {
      id: assessment?.id ?? attempt.assessmentId,
      title: assessment?.title ?? 'Unknown Assessment',
      difficulty: assessment?.difficulty ?? 'BEGINNER',
      passing_score: assessment?.passing_score ?? 0,
      duration_minutes: assessment?.duration_minutes ?? 0,
      max_attempts: assessment?.max_attempts ?? 1,
      total_tasks: totalTasksCount,
    },
    progress_summary: {
      answered_tasks_count: answeredTasksCount,
      total_tasks_count: totalTasksCount,
    },
    submission: submissionSummary,
    ...buildAttemptIntegrityMetadataSummary(attempt.id, attempt),
  });
});

