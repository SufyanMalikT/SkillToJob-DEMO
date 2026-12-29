import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import {
  analyzeCameraIntelligence,
  CAMERA_INTELLIGENCE_REVIEW_POLICY,
  evaluateCameraIntelligencePolicy,
  validateCameraIntelligencePolicy,
  type CameraActivePattern,
  type CameraIntelligencePolicy,
  type CameraIntelligencePolicyEvaluation,
  type CameraIntelligenceSummary,
  type CameraMultipleFacesStats,
  type CameraPatternStats,
  type CameraPatternType,
} from './cameraIntelligence.ts';

export {
  analyzeCameraIntelligence,
  CAMERA_INTELLIGENCE_REVIEW_POLICY,
  evaluateCameraIntelligencePolicy,
  validateCameraIntelligencePolicy,
  type CameraActivePattern,
  type CameraIntelligencePolicy,
  type CameraIntelligencePolicyEvaluation,
  type CameraIntelligenceSummary,
  type CameraMultipleFacesStats,
  type CameraPatternStats,
  type CameraPatternType,
};

export type UserRole = 'CANDIDATE' | 'EMPLOYER' | 'ADMIN';
export type ProfileVisibility = 'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE';
export type AvailabilityStatus = 'OPEN_TO_OPPORTUNITIES' | 'ACTIVELY_LOOKING' | 'NOT_AVAILABLE';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE';
export type SkillProficiency = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export type AssessmentDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export type AssessmentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type CameraPolicy = 'OPTIONAL' | 'REQUIRED';
export type TaskType = 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'PRACTICAL_TEXT';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
export type SubmissionStatus = 'PENDING_EVALUATION' | 'AUTO_GRADED' | 'EVALUATED';
export type EvidenceVerificationSource = 'AUTO_GRADED' | 'ADMIN_EVALUATED';
export type ResultDisclosureStatus =
  | 'PENDING_EVALUATION'
  | 'WITHHELD_RETAKES_OPEN'
  | 'DISCLOSED';
export type TokenType = 'access' | 'refresh';
export type RevocationReason = 'ROTATED' | 'LOGOUT' | 'FAMILY_REVOKED';
export type IntegrityEventCategory = 'BROWSER' | 'CAMERA';
export type IntegrityEventType =
  | 'TAB_HIDDEN'
  | 'TAB_VISIBLE'
  | 'WINDOW_BLUR'
  | 'WINDOW_FOCUS'
  | 'FACE_NOT_DETECTED'
  | 'MULTIPLE_FACES_DETECTED'
  | 'FACE_DETECTED'
  | 'CAMERA_PERMISSION_DENIED'
  | 'CAMERA_DISCONNECTED';

export interface IntegrityEventMetadata {
  duration_ms?: number;
  confidence?: number;
  face_count?: number;
  reason?: string;
  detector_backend?: 'mediapipe' | 'native' | 'unavailable';
}

export interface AttemptIntegrityEventRecord {
  id: string;
  attempt_id: string;
  assessment_id: string;
  candidate_id: string;
  category: IntegrityEventCategory;
  event_type: IntegrityEventType;
  recorded_at: string;
  metadata: IntegrityEventMetadata;
  trust_level: 'CLIENT_OBSERVATION';
}

export type IntegrityReviewStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'CLEARED'
  | 'WARNING_ISSUED'
  | 'VIOLATION_CONFIRMED';

export const BROWSER_INTERRUPTION_REVIEW_POLICY = {
  /** Minimum distinct TAB_HIDDEN or genuine WINDOW_BLUR interruptions to flag an attempt. */
  minInterruptionCount: 3,
  /** Minimum cumulative client-reported hidden duration (ms) from TAB_VISIBLE events to flag an attempt. */
  minReportedHiddenDurationMs: 120_000,
  /** Window (ms) used to coalesce overlapping TAB_HIDDEN + WINDOW_BLUR pairs from one tab switch. */
  duplicateCoalesceWindowMs: 150,
  /** Hard per-event upper bound (ms) accepted for client-reported duration metadata. */
  maxDurationMs: 24 * 60 * 60 * 1000,
} as const;

export function isFinalIntegrityReviewStatus(status: IntegrityReviewStatus): boolean {
  return (
    status === 'CLEARED' ||
    status === 'WARNING_ISSUED' ||
    status === 'VIOLATION_CONFIRMED'
  );
}

export interface IntegrityReviewSummary {
  total_events: number;
  browser_events: number;
  camera_events: number;
  event_counts_by_type: Record<IntegrityEventType, number>;
  first_camera_interrupted_at: string | null;
  latest_event_at: string | null;
  trigger_reason: string | null;
  browser_interruption_count: number;
  reported_hidden_duration_ms: number | null;
  reported_hidden_duration_is_estimated: true;
  unknown_hidden_duration_events: number;
  first_browser_interrupted_at: string | null;
  latest_browser_interrupted_at: string | null;
  camera_intelligence_summary?: CameraIntelligenceSummary;
}

export interface IntegrityReviewRecord {
  id: string;
  attempt_id: string;
  assessment_id: string;
  candidate_id: string;
  camera_policy: CameraPolicy;
  status: IntegrityReviewStatus;
  created_at: string;
  updated_at: string;
  latest_decision_at: string | null;
  reviewer_id: string | null;
  summary: IntegrityReviewSummary;
}

export type IntegrityReviewAuditAction =
  | 'REVIEW_CREATED'
  | 'STATUS_CHANGED'
  | 'DECISION_RECORDED';

export interface IntegrityReviewAuditRecord {
  id: string;
  review_id: string;
  attempt_id: string;
  admin_id: string | null;
  action: IntegrityReviewAuditAction;
  previous_status: IntegrityReviewStatus | null;
  new_status: IntegrityReviewStatus;
  explanation: string;
  created_at: string;
}

export type IntegrityAppealStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';

export type IntegrityAppealAuditAction =
  | 'APPEAL_SUBMITTED'
  | 'STATUS_CHANGED'
  | 'DECISION_RECORDED';

export interface IntegrityAppealRecord {
  id: string;
  attempt_id: string;
  review_id: string;
  assessment_id: string;
  candidate_id: string;
  original_decision_status: IntegrityReviewStatus;
  explanation: string;
  status: IntegrityAppealStatus;
  created_at: string;
  updated_at: string;
  final_decision_at: string | null;
  reviewer_id: string | null;
  admin_rationale: string | null;
}

export interface IntegrityAppealAuditRecord {
  id: string;
  appeal_id: string;
  attempt_id: string;
  review_id: string;
  actor_id: string | null;
  actor_role: 'CANDIDATE' | 'ADMIN' | 'SYSTEM';
  action: IntegrityAppealAuditAction;
  previous_status: IntegrityAppealStatus | null;
  new_status: IntegrityAppealStatus;
  explanation: string;
  created_at: string;
}

export interface RevokedTokenEntry {
  jti: string;
  userId: string;
  familyId: string;
  tokenType: TokenType;
  expiresAt: number;
  reason: RevocationReason;
}

export interface AuthSessionFamily {
  familyId: string;
  userId: string;
  currentRefreshJti: string;
  createdAt: number;
  isRevoked: boolean;
  expiresAt: number;
}

export interface AssessmentAttemptWindowState {
  candidateId: string;
  assessmentId: string;
  attemptsUsed: number;
  maxAttempts: number;
  attemptsRemaining: number;
  hasActiveInProgress: boolean;
  isArchived: boolean;
  retakeWindowClosed: boolean;
  assessmentStatus: AssessmentStatus;
}

export interface SkillEvidenceRecord {
  id: string;
  candidate_id: string;
  skill_id: string;
  assessment_id: string;
  assessment_title: string;
  assessment_difficulty: AssessmentDifficulty;
  submission_id: string;
  attempt_id: string;
  attempt_number: number;
  verification_source: EvidenceVerificationSource;
  final_score: number;
  total_max_points: number;
  final_percentage: number;
  passing_score: number;
  submitted_at: string;
  verified_at: string;
  created_at: string;
}

export interface SubmissionTaskSnapshot {
  task_id: string;
  task_title: string;
  task_type: TaskType;
  order: number;
  max_points: number;
  response_text: string;
  selected_option_id: string;
  selected_option_text: string | null;
  is_answered: boolean;
  evaluation_status: 'AUTO_SCORED' | 'PENDING_EVALUATION';
  score: number | null;
  is_correct: boolean | null;
}

export interface CriterionEvaluationScore {
  criterion_id: string;
  criterion_title: string;
  max_points: number;
  score: number;
}

export interface TaskManualEvaluation {
  task_id: string;
  task_title: string;
  task_type: TaskType;
  max_points: number;
  raw_criterion_score: number;
  task_score: number;
  capped_at_max_points: boolean;
  criterion_scores: CriterionEvaluationScore[];
}

export interface SubmissionEvaluationRecord {
  id: string;
  submission_id: string;
  attempt_id: string;
  candidate_id: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_email: string;
  reviewed_at: string;
  overall_feedback: string;
  objective_score: number;
  total_manual_score: number;
  final_score: number;
  total_max_points: number;
  final_percentage: number;
  passing_score: number;
  passed: boolean;
  task_evaluations: TaskManualEvaluation[];
  verified_skill_ids: string[];
  unmatched_assessment_skill_ids: string[];
}

export interface SubmissionRecord {
  id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  assessment_skill_ids: string[];
  candidate_id: string;
  attempt_number: number;
  status: SubmissionStatus;
  submitted_at: string;
  passing_score: number;
  objective_score: number;
  objective_max_points: number;
  objective_percentage: number | null;
  manual_max_points: number;
  total_max_points: number;
  requires_manual_evaluation: boolean;
  pending_manual_tasks: number;
  answered_tasks: number;
  total_tasks: number;
  passed: boolean | null;
  manual_score: number | null;
  final_score: number | null;
  final_percentage: number | null;
  reviewer_id: string | null;
  reviewed_at: string | null;
  overall_feedback: string | null;
  evaluation: SubmissionEvaluationRecord | null;
  responses_snapshot: SubmissionTaskSnapshot[];
  created_at: string;
  updated_at: string;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  is_active: boolean;
  token_version: number;
  date_joined: string;
  updated_at: string;
}

export interface CandidateProfileRecord {
  id: string;
  userId: string;
  headline: string;
  bio: string;
  location: string;
  visibility: ProfileVisibility;
  years_of_experience: number | null;
  availability_status: AvailabilityStatus;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  created_at: string;
  updated_at: string;
}

export interface EducationRecord {
  id: string;
  candidateProfileId: string;
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  is_ongoing: boolean;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface WorkExperienceRecord {
  id: string;
  candidateProfileId: string;
  company: string;
  position: string;
  employment_type: EmploymentType;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface SkillRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface CandidateSkillRecord {
  id: string;
  candidateProfileId: string;
  skillId: string;
  proficiency_level: SkillProficiency;
  years_of_experience: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface CertificationRecord {
  id: string;
  candidateProfileId: string;
  name: string;
  issuing_organization: string;
  issue_date: string;
  expiration_date: string | null;
  credential_url: string;
  created_at: string;
  updated_at: string;
}

export interface TaskOption {
  id: string;
  text: string;
}

export interface TaskConfig {
  options?: TaskOption[];
  correct_option_id?: string;
  [key: string]: unknown;
}

export interface AssessmentRecord {
  id: string;
  title: string;
  slug: string;
  description: string;
  instructions: string;
  skillIds: string[];
  difficulty: AssessmentDifficulty;
  duration_minutes: number;
  max_attempts: number;
  passing_score: number;
  camera_policy?: CameraPolicy;
  status: AssessmentStatus;
  created_by: string | null;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export function resolveCameraPolicy(policy: unknown): CameraPolicy {
  return policy === 'REQUIRED' ? 'REQUIRED' : 'OPTIONAL';
}

export interface AssessmentTaskRecord {
  id: string;
  assessmentId: string;
  title: string;
  prompt: string;
  task_type: TaskType;
  order: number;
  points: number;
  config: TaskConfig;
  created_at: string;
  updated_at: string;
}

export interface EvaluationCriterionRecord {
  id: string;
  taskId: string;
  title: string;
  description: string;
  max_points: number;
  order: number;
  created_at: string;
  updated_at: string;
}

export interface AssessmentAttemptRecord {
  id: string;
  assessmentId: string;
  candidateId: string;
  attempt_number: number;
  status: AttemptStatus;
  camera_policy?: CameraPolicy;
  integrity_review_required?: boolean;
  camera_interrupted_at?: string | null;
  started_at: string;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface AttemptResponseRecord {
  id: string;
  attemptId: string;
  taskId: string;
  response_text: string;
  selected_option_id: string;
  last_saved_at: string;
  created_at: string;
  updated_at: string;
}

export interface EmployerShortlistRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  created_at: string;
}

export interface EmployerProfileRecord {
  id: string;
  employer_id: string;
  company_name: string;
  website_url: string;
  industry: string;
  company_size: string;
  location: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export type HiringStage = 'SHORTLISTED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED';
export type HiringDecision = 'HIRED' | 'REJECTED' | null;

export interface EmployerPipelineRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  stage: HiringStage;
  decision: HiringDecision;
  decision_reason: string | null;
  decision_at: string | null;
  stage_updated_at: string;
  created_at: string;
  updated_at: string;
}

export interface EmployerPipelineAuditRecord {
  id: string;
  pipeline_id: string;
  employer_id: string;
  candidate_id: string;
  from_stage: HiringStage | null;
  to_stage: HiringStage;
  decision: HiringDecision;
  decision_reason: string | null;
  recorded_at: string;
}

export interface EmployerRecruiterNoteRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export const store = {
  users: new Map<string, UserRecord>(),
  profiles: new Map<string, CandidateProfileRecord>(),
  educations: new Map<string, EducationRecord>(),
  experiences: new Map<string, WorkExperienceRecord>(),
  skills: new Map<string, SkillRecord>(),
  candidateSkills: new Map<string, CandidateSkillRecord>(),
  certifications: new Map<string, CertificationRecord>(),
  assessments: new Map<string, AssessmentRecord>(),
  tasks: new Map<string, AssessmentTaskRecord>(),
  criteria: new Map<string, EvaluationCriterionRecord>(),
  attempts: new Map<string, AssessmentAttemptRecord>(),
  attemptResponses: new Map<string, AttemptResponseRecord>(),
  integrityEvents: new Map<string, AttemptIntegrityEventRecord>(),
  integrityEventsByAttemptId: new Map<string, string[]>(),
  integrityReviews: new Map<string, IntegrityReviewRecord>(),
  integrityReviewAuditLogs: new Map<string, IntegrityReviewAuditRecord>(),
  integrityAppeals: new Map<string, IntegrityAppealRecord>(),
  integrityAppealsByAttemptId: new Map<string, string>(),
  integrityAppealAuditLogs: new Map<string, IntegrityAppealAuditRecord>(),
  submissions: new Map<string, SubmissionRecord>(),
  evaluations: new Map<string, SubmissionEvaluationRecord>(),
  skillEvidence: new Map<string, SkillEvidenceRecord>(),
  shortlists: new Map<string, EmployerShortlistRecord>(),
  employerProfiles: new Map<string, EmployerProfileRecord>(),
  employerPipelines: new Map<string, EmployerPipelineRecord>(),
  employerPipelineAudits: new Map<string, EmployerPipelineAuditRecord>(),
  employerRecruiterNotes: new Map<string, EmployerRecruiterNoteRecord>(),
  revokedTokenJtis: new Map<string, RevokedTokenEntry>(),
  tokenFamilies: new Map<string, AuthSessionFamily>(),
};

export function findEmployerProfileByEmployerId(
  employerId: string,
): EmployerProfileRecord | undefined {
  for (const profile of store.employerProfiles.values()) {
    if (profile.employer_id === employerId) {
      return profile;
    }
  }
  return undefined;
}

export function findEmployerPipeline(
  employerId: string,
  candidateId: string,
): EmployerPipelineRecord | undefined {
  for (const record of store.employerPipelines.values()) {
    if (record.employer_id === employerId && record.candidate_id === candidateId) {
      return record;
    }
  }
  return undefined;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function createEmptyIntegrityEventCountsByType(): Record<IntegrityEventType, number> {
  return {
    TAB_HIDDEN: 0,
    TAB_VISIBLE: 0,
    WINDOW_BLUR: 0,
    WINDOW_FOCUS: 0,
    FACE_NOT_DETECTED: 0,
    MULTIPLE_FACES_DETECTED: 0,
    FACE_DETECTED: 0,
    CAMERA_PERMISSION_DENIED: 0,
    CAMERA_DISCONNECTED: 0,
  };
}

export function summarizeAttemptIntegrityEvents(
  events: AttemptIntegrityEventRecord[],
  firstCameraInterruptedAt: string | null = null,
  triggerReason: string | null = null,
  options?: {
    maxAttemptDurationMs?: number | null;
    cameraPolicy?: CameraPolicy;
    attemptStatus?: AttemptStatus | null;
  },
): IntegrityReviewSummary {
  const byType = createEmptyIntegrityEventCountsByType();
  let browserEvents = 0;
  let cameraEvents = 0;
  let latestEventAt: string | null = null;

  let browserInterruptionCount = 0;
  let firstBrowserInterruptedAt: string | null = null;
  let latestBrowserInterruptedAt: string | null = null;
  let lastInterruption: { type: 'TAB_HIDDEN' | 'WINDOW_BLUR'; timeMs: number } | null = null;
  let lastPairCoalesced = false;

  const rawMaxAttemptDuration = options?.maxAttemptDurationMs ?? null;
  const effectiveMaxDurationMs =
    rawMaxAttemptDuration !== null &&
    Number.isFinite(rawMaxAttemptDuration) &&
    rawMaxAttemptDuration > 0
      ? Math.min(BROWSER_INTERRUPTION_REVIEW_POLICY.maxDurationMs, Math.round(rawMaxAttemptDuration))
      : BROWSER_INTERRUPTION_REVIEW_POLICY.maxDurationMs;

  let reportedHiddenDurationSum = 0;
  let reportedDurationEvents = 0;
  let unknownHiddenDurationEvents = 0;

  for (const ev of events) {
    if (ev.category === 'BROWSER') {
      browserEvents += 1;
    } else if (ev.category === 'CAMERA') {
      cameraEvents += 1;
    }
    byType[ev.event_type] = (byType[ev.event_type] ?? 0) + 1;
    if (!latestEventAt || ev.recorded_at > latestEventAt) {
      latestEventAt = ev.recorded_at;
    }

    if (ev.event_type === 'TAB_HIDDEN' || ev.event_type === 'WINDOW_BLUR') {
      const eventTimeMs = Date.parse(ev.recorded_at);
      const canCoalesceOppositePair =
        lastInterruption !== null &&
        !lastPairCoalesced &&
        lastInterruption.type !== ev.event_type &&
        !Number.isNaN(eventTimeMs) &&
        !Number.isNaN(lastInterruption.timeMs) &&
        Math.abs(eventTimeMs - lastInterruption.timeMs) <=
          BROWSER_INTERRUPTION_REVIEW_POLICY.duplicateCoalesceWindowMs;

      if (canCoalesceOppositePair) {
        lastPairCoalesced = true;
      } else {
        browserInterruptionCount += 1;
        if (!firstBrowserInterruptedAt) {
          firstBrowserInterruptedAt = ev.recorded_at;
        }
        latestBrowserInterruptedAt = ev.recorded_at;
        lastInterruption = {
          type: ev.event_type,
          timeMs: eventTimeMs,
        };
        lastPairCoalesced = false;
      }
    } else if (ev.event_type === 'TAB_VISIBLE' || ev.event_type === 'WINDOW_FOCUS') {
      lastInterruption = null;
      lastPairCoalesced = false;

      if (ev.event_type === 'TAB_VISIBLE') {
        const rawDuration = ev.metadata?.duration_ms;
        if (typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0) {
          const boundedDuration = Math.min(Math.round(rawDuration), effectiveMaxDurationMs);
          reportedHiddenDurationSum += boundedDuration;
          reportedDurationEvents += 1;
        } else {
          unknownHiddenDurationEvents += 1;
        }
      }
    }
  }

  const reportedHiddenDurationMs =
    reportedDurationEvents > 0
      ? Math.min(reportedHiddenDurationSum, effectiveMaxDurationMs)
      : null;

  const cameraIntelligenceSummary = analyzeCameraIntelligence(events, {
    cameraPolicy: options?.cameraPolicy ?? 'OPTIONAL',
    attemptStatus: options?.attemptStatus ?? null,
    maxAttemptDurationMs: options?.maxAttemptDurationMs ?? null,
  });

  return {
    total_events: events.length,
    browser_events: browserEvents,
    camera_events: cameraEvents,
    event_counts_by_type: byType,
    first_camera_interrupted_at: firstCameraInterruptedAt,
    latest_event_at: latestEventAt,
    trigger_reason: triggerReason,
    browser_interruption_count: browserInterruptionCount,
    reported_hidden_duration_ms: reportedHiddenDurationMs,
    reported_hidden_duration_is_estimated: true,
    unknown_hidden_duration_events: unknownHiddenDurationEvents,
    first_browser_interrupted_at: firstBrowserInterruptedAt,
    latest_browser_interrupted_at: latestBrowserInterruptedAt,
    camera_intelligence_summary: cameraIntelligenceSummary,
  };
}

export function recordIntegrityEvent(event: AttemptIntegrityEventRecord): void {
  store.integrityEvents.set(event.id, event);
  const existingIds = store.integrityEventsByAttemptId.get(event.attempt_id);
  if (!existingIds) {
    store.integrityEventsByAttemptId.set(event.attempt_id, [event.id]);
    return;
  }
  if (!existingIds.includes(event.id)) {
    existingIds.push(event.id);
  }
}

export function getIntegrityEventsForAttempt(attemptId: string): AttemptIntegrityEventRecord[] {
  const eventIds = store.integrityEventsByAttemptId.get(attemptId);
  if (!eventIds || eventIds.length === 0) {
    return [];
  }

  const events: AttemptIntegrityEventRecord[] = [];
  for (const eventId of eventIds) {
    const record = store.integrityEvents.get(eventId);
    if (record && record.attempt_id === attemptId) {
      events.push(record);
    }
  }

  events.sort((a, b) => {
    const timeA = Date.parse(a.recorded_at);
    const timeB = Date.parse(b.recorded_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    return a.recorded_at.localeCompare(b.recorded_at) || a.id.localeCompare(b.id);
  });

  return events;
}

export function findIntegrityReviewByAttemptId(
  attemptId: string,
): IntegrityReviewRecord | undefined {
  for (const review of store.integrityReviews.values()) {
    if (review.attempt_id === attemptId) {
      return review;
    }
  }
  return undefined;
}

export function getIntegrityReviewAuditLogsForAttempt(
  attemptId: string,
): IntegrityReviewAuditRecord[] {
  const logs: IntegrityReviewAuditRecord[] = [];
  for (const entry of store.integrityReviewAuditLogs.values()) {
    if (entry.attempt_id === attemptId) {
      logs.push({ ...entry });
    }
  }
  logs.sort((a, b) => {
    const timeA = Date.parse(a.created_at);
    const timeB = Date.parse(b.created_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
  });
  return logs;
}

export function findIntegrityAppealByAttemptId(
  attemptId: string,
): IntegrityAppealRecord | undefined {
  const indexedId = store.integrityAppealsByAttemptId.get(attemptId);
  if (indexedId) {
    const record = store.integrityAppeals.get(indexedId);
    if (record && record.attempt_id === attemptId) {
      return record;
    }
  }
  for (const appeal of store.integrityAppeals.values()) {
    if (appeal.attempt_id === attemptId) {
      return appeal;
    }
  }
  return undefined;
}

export function findIntegrityAppealByReviewId(
  reviewId: string,
): IntegrityAppealRecord | undefined {
  for (const appeal of store.integrityAppeals.values()) {
    if (appeal.review_id === reviewId) {
      return appeal;
    }
  }
  return undefined;
}

export function getIntegrityAppealAuditLogsForAppeal(
  appealId: string,
): IntegrityAppealAuditRecord[] {
  const logs: IntegrityAppealAuditRecord[] = [];
  for (const entry of store.integrityAppealAuditLogs.values()) {
    if (entry.appeal_id === appealId) {
      logs.push({ ...entry });
    }
  }
  logs.sort((a, b) => {
    const timeA = Date.parse(a.created_at);
    const timeB = Date.parse(b.created_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
  });
  return logs;
}

export function ensureIntegrityReviewForAttempt(
  attempt: AssessmentAttemptRecord,
  options?: { triggerReason?: string; recordedAt?: string; maxAttemptDurationMs?: number | null },
): IntegrityReviewRecord | null {
  const existing = findIntegrityReviewByAttemptId(attempt.id);
  const events = getIntegrityEventsForAttempt(attempt.id);
  const assessment = store.assessments.get(attempt.assessmentId);
  const cameraPolicy = resolveCameraPolicy(attempt.camera_policy ?? assessment?.camera_policy);
  const timestamp = options?.recordedAt ?? nowIso();

  let maxAttemptDurationMs = options?.maxAttemptDurationMs ?? null;
  if (maxAttemptDurationMs === null) {
    const startedMs = Date.parse(attempt.started_at);
    const expiresMs = Date.parse(attempt.expires_at);
    if (!Number.isNaN(startedMs) && !Number.isNaN(expiresMs) && expiresMs > startedMs) {
      maxAttemptDurationMs = expiresMs - startedMs;
    }
  }

  const resolvedTriggerReason = options?.triggerReason?.trim() || null;

  if (existing) {
    // Preserve finalized integrity review outcomes, timestamps, trigger reasons, and audit logs verbatim.
    if (isFinalIntegrityReviewStatus(existing.status)) {
      return existing;
    }

    let mergedTriggerReason = existing.summary.trigger_reason ?? resolvedTriggerReason ?? null;
    if (
      existing.summary.trigger_reason &&
      resolvedTriggerReason &&
      !existing.summary.trigger_reason.includes(resolvedTriggerReason)
    ) {
      mergedTriggerReason = `${existing.summary.trigger_reason} ${resolvedTriggerReason}`;
    }

    existing.camera_policy = cameraPolicy;
    existing.updated_at = timestamp;
    existing.summary = summarizeAttemptIntegrityEvents(
      events,
      attempt.camera_interrupted_at ?? existing.summary.first_camera_interrupted_at ?? null,
      mergedTriggerReason,
      {
        maxAttemptDurationMs,
        cameraPolicy,
        attemptStatus: attempt.status,
      },
    );
    return existing;
  }

  if (!attempt.integrity_review_required) {
    return null;
  }

  const triggerReason =
    resolvedTriggerReason ?? 'Flagged for integrity review based on attempt monitoring policy.';
  const review: IntegrityReviewRecord = {
    id: randomUUID(),
    attempt_id: attempt.id,
    assessment_id: attempt.assessmentId,
    candidate_id: attempt.candidateId,
    camera_policy: cameraPolicy,
    status: 'PENDING',
    created_at: timestamp,
    updated_at: timestamp,
    latest_decision_at: null,
    reviewer_id: null,
    summary: summarizeAttemptIntegrityEvents(
      events,
      attempt.camera_interrupted_at ?? null,
      triggerReason,
      {
        maxAttemptDurationMs,
        cameraPolicy,
        attemptStatus: attempt.status,
      },
    ),
  };
  store.integrityReviews.set(review.id, review);

  const auditEntry: IntegrityReviewAuditRecord = {
    id: randomUUID(),
    review_id: review.id,
    attempt_id: attempt.id,
    admin_id: null,
    action: 'REVIEW_CREATED',
    previous_status: null,
    new_status: 'PENDING',
    explanation: triggerReason,
    created_at: timestamp,
  };
  store.integrityReviewAuditLogs.set(auditEntry.id, auditEntry);

  return review;
}

export function calculatePercentage(score: number, totalMaxPoints: number): number | null {
  if (totalMaxPoints <= 0) {
    return null;
  }
  return Number(((score / totalMaxPoints) * 100).toFixed(2));
}

export function hasMetPassingThreshold(
  score: number,
  totalMaxPoints: number,
  passingScore: number,
): boolean {
  if (totalMaxPoints <= 0) {
    return false;
  }
  return score * 100 >= passingScore * totalMaxPoints;
}

export function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);
  return base || 'assessment';
}

export function getOrCreateCandidateProfile(userId: string): CandidateProfileRecord {
  for (const profile of store.profiles.values()) {
    if (profile.userId === userId) {
      return profile;
    }
  }
  const ts = nowIso();
  const profile: CandidateProfileRecord = {
    id: randomUUID(),
    userId,
    headline: '',
    bio: '',
    location: '',
    visibility: 'PUBLIC',
    years_of_experience: null,
    availability_status: 'OPEN_TO_OPPORTUNITIES',
    github_url: '',
    linkedin_url: '',
    portfolio_url: '',
    created_at: ts,
    updated_at: ts,
  };
  store.profiles.set(profile.id, profile);
  return profile;
}

export function verifyMatchingCandidateSkills(
  candidateId: string,
  skillIds: string[],
  timestamp: string,
): { verifiedSkillIds: string[]; unmatchedSkillIds: string[] } {
  let candidateProfile: CandidateProfileRecord | undefined;
  for (const profile of store.profiles.values()) {
    if (profile.userId === candidateId) {
      candidateProfile = profile;
      break;
    }
  }

  const verifiedSkillIds: string[] = [];
  const unmatchedSkillIds: string[] = [];
  const seenSkillIds = new Set<string>();

  for (const skillId of skillIds) {
    if (seenSkillIds.has(skillId)) {
      continue;
    }
    seenSkillIds.add(skillId);

    let matchedRecord: CandidateSkillRecord | undefined;
    if (candidateProfile) {
      for (const cs of store.candidateSkills.values()) {
        if (cs.candidateProfileId === candidateProfile.id && cs.skillId === skillId) {
          matchedRecord = cs;
          break;
        }
      }
    }

    if (matchedRecord) {
      if (!matchedRecord.is_verified) {
        matchedRecord.is_verified = true;
        matchedRecord.updated_at = timestamp;
      }
      verifiedSkillIds.push(skillId);
    } else {
      unmatchedSkillIds.push(skillId);
    }
  }

  return { verifiedSkillIds, unmatchedSkillIds };
}

export function hasVerifiedSkillEvidence(candidateId: string, skillId: string): boolean {
  for (const ev of store.skillEvidence.values()) {
    if (ev.candidate_id === candidateId && ev.skill_id === skillId) {
      return true;
    }
  }
  return false;
}

export function recordVerifiedSkillEvidence(
  submission: SubmissionRecord,
  assessment: AssessmentRecord | undefined,
  verificationSource: EvidenceVerificationSource,
  verifiedAt: string,
): SkillEvidenceRecord[] {
  if (submission.passed !== true) {
    return [];
  }

  const capturedSkillIds = Array.isArray(submission.assessment_skill_ids)
    ? submission.assessment_skill_ids
    : [];

  const recordedList: SkillEvidenceRecord[] = [];
  const seenSkillIds = new Set<string>();
  const resolvedVerifiedAt =
    verificationSource === 'AUTO_GRADED'
      ? submission.submitted_at || verifiedAt
      : submission.reviewed_at || verifiedAt;
  const createdAt = nowIso();
  const nextFinalScore = submission.final_score ?? submission.objective_score;
  const nextFinalPercentage = submission.final_percentage ?? submission.objective_percentage ?? 0;

  for (const skillId of capturedSkillIds) {
    if (seenSkillIds.has(skillId) || !store.skills.has(skillId)) {
      continue;
    }
    seenSkillIds.add(skillId);

    // Assessment-level deduplication (candidate_id + assessment_id + skill_id):
    // Prevent repeated passes of the same assessment from inflating evidence counts.
    // Retain the highest-scoring evidence record (percentage first, then raw score).
    let existingForAssessmentSkill: SkillEvidenceRecord | undefined;
    for (const existing of store.skillEvidence.values()) {
      if (
        existing.candidate_id === submission.candidate_id &&
        existing.assessment_id === submission.assessment_id &&
        existing.skill_id === skillId
      ) {
        existingForAssessmentSkill = existing;
        break;
      }
    }

    if (existingForAssessmentSkill) {
      if (existingForAssessmentSkill.submission_id === submission.id) {
        continue;
      }
      const isHigherScore =
        nextFinalPercentage > existingForAssessmentSkill.final_percentage ||
        (nextFinalPercentage === existingForAssessmentSkill.final_percentage &&
          nextFinalScore > existingForAssessmentSkill.final_score);

      if (isHigherScore) {
        existingForAssessmentSkill.assessment_title =
          submission.assessment_title || assessment?.title || 'Assessment';
        existingForAssessmentSkill.assessment_difficulty =
          assessment?.difficulty ?? existingForAssessmentSkill.assessment_difficulty;
        existingForAssessmentSkill.submission_id = submission.id;
        existingForAssessmentSkill.attempt_id = submission.attempt_id;
        existingForAssessmentSkill.attempt_number = submission.attempt_number;
        existingForAssessmentSkill.verification_source = verificationSource;
        existingForAssessmentSkill.final_score = nextFinalScore;
        existingForAssessmentSkill.total_max_points = submission.total_max_points;
        existingForAssessmentSkill.final_percentage = nextFinalPercentage;
        existingForAssessmentSkill.passing_score = submission.passing_score;
        existingForAssessmentSkill.submitted_at = submission.submitted_at;
        existingForAssessmentSkill.verified_at = resolvedVerifiedAt;
        recordedList.push(existingForAssessmentSkill);
      }
      continue;
    }

    const evidence: SkillEvidenceRecord = {
      id: randomUUID(),
      candidate_id: submission.candidate_id,
      skill_id: skillId,
      assessment_id: submission.assessment_id,
      assessment_title: submission.assessment_title || assessment?.title || 'Assessment',
      assessment_difficulty: assessment?.difficulty ?? 'INTERMEDIATE',
      submission_id: submission.id,
      attempt_id: submission.attempt_id,
      attempt_number: submission.attempt_number,
      verification_source: verificationSource,
      final_score: nextFinalScore,
      total_max_points: submission.total_max_points,
      final_percentage: nextFinalPercentage,
      passing_score: submission.passing_score,
      submitted_at: submission.submitted_at,
      verified_at: resolvedVerifiedAt,
      created_at: createdAt,
    };

    store.skillEvidence.set(evidence.id, evidence);
    recordedList.push(evidence);
  }

  return recordedList;
}

function findCandidateProfileByUserId(userId: string): CandidateProfileRecord | undefined {
  for (const profile of store.profiles.values()) {
    if (profile.userId === userId) {
      return profile;
    }
  }
  return undefined;
}

export function getAssessmentAttemptWindowState(
  candidateId: string,
  assessmentId: string,
  nowMs = Date.now(),
): AssessmentAttemptWindowState {
  const assessment = store.assessments.get(assessmentId);
  const attempts = Array.from(store.attempts.values()).filter(
    (att) => att.candidateId === candidateId && att.assessmentId === assessmentId,
  );
  const hasActiveInProgress = attempts.some(
    (att) => att.status === 'IN_PROGRESS' && Date.parse(att.expires_at) > nowMs,
  );
  const attemptsUsed = attempts.length;
  const maxAttempts = assessment?.max_attempts ?? Math.max(attemptsUsed, 1);
  const isArchived = assessment?.status === 'ARCHIVED';
  const assessmentStatus: AssessmentStatus = assessment?.status ?? 'PUBLISHED';
  const attemptsRemaining = isArchived ? 0 : Math.max(0, maxAttempts - attemptsUsed);
  const retakeWindowClosed =
    !hasActiveInProgress && (attemptsUsed >= maxAttempts || isArchived);

  return {
    candidateId,
    assessmentId,
    attemptsUsed,
    maxAttempts,
    attemptsRemaining,
    hasActiveInProgress,
    isArchived,
    retakeWindowClosed,
    assessmentStatus,
  };
}

export function getSubmissionDisclosureState(
  submission: SubmissionRecord,
  nowMs = Date.now(),
): AssessmentAttemptWindowState & {
  resultsDisclosed: boolean;
  disclosureStatus: ResultDisclosureStatus;
} {
  const windowState = getAssessmentAttemptWindowState(
    submission.candidate_id,
    submission.assessment_id,
    nowMs,
  );

  if (submission.status === 'PENDING_EVALUATION') {
    return {
      ...windowState,
      resultsDisclosed: false,
      disclosureStatus: 'PENDING_EVALUATION',
    };
  }

  if (!windowState.retakeWindowClosed) {
    return {
      ...windowState,
      resultsDisclosed: false,
      disclosureStatus: 'WITHHELD_RETAKES_OPEN',
    };
  }

  return {
    ...windowState,
    resultsDisclosed: true,
    disclosureStatus: 'DISCLOSED',
  };
}

export function isSubmissionResultDisclosed(
  submission: SubmissionRecord,
  nowMs = Date.now(),
): boolean {
  return getSubmissionDisclosureState(submission, nowMs).resultsDisclosed;
}

function selectBestPassingSubmission(submissions: SubmissionRecord[]): SubmissionRecord | null {
  const passing = submissions.filter(
    (sub) => sub.status !== 'PENDING_EVALUATION' && sub.passed === true,
  );
  if (passing.length === 0) {
    return null;
  }

  passing.sort((a, b) => {
    const aPct = a.final_percentage ?? a.objective_percentage ?? 0;
    const bPct = b.final_percentage ?? b.objective_percentage ?? 0;
    if (bPct !== aPct) {
      return bPct - aPct;
    }

    const aScore = a.final_score ?? a.objective_score;
    const bScore = b.final_score ?? b.objective_score;
    if (bScore !== aScore) {
      return bScore - aScore;
    }

    const aTs = a.reviewed_at || a.submitted_at;
    const bTs = b.reviewed_at || b.submitted_at;
    if (bTs !== aTs) {
      return bTs.localeCompare(aTs);
    }

    return b.attempt_number - a.attempt_number;
  });

  return passing[0] ?? null;
}

function syncCandidateSkillVerificationFlags(
  candidateId: string,
  skillIds: Iterable<string>,
  timestamp: string,
): void {
  const profile = findCandidateProfileByUserId(candidateId);
  if (!profile) {
    return;
  }
  const targetSkillSet = new Set(skillIds);
  if (targetSkillSet.size === 0) {
    return;
  }
  for (const cs of store.candidateSkills.values()) {
    if (cs.candidateProfileId === profile.id && targetSkillSet.has(cs.skillId)) {
      const shouldBeVerified = hasVerifiedSkillEvidence(candidateId, cs.skillId);
      if (cs.is_verified !== shouldBeVerified) {
        cs.is_verified = shouldBeVerified;
        cs.updated_at = timestamp;
      }
    }
  }
}

export function reconcileAssessmentEvidence(
  candidateId: string,
  assessmentId: string,
  timestamp = nowIso(),
): { finalized: boolean; verifiedSkillIds: string[]; unmatchedSkillIds: string[] } {
  const assessment = store.assessments.get(assessmentId);
  if (!assessment) {
    return { finalized: false, verifiedSkillIds: [], unmatchedSkillIds: [] };
  }

  const attempts = Array.from(store.attempts.values()).filter(
    (att) => att.candidateId === candidateId && att.assessmentId === assessmentId,
  );
  const submissions = Array.from(store.submissions.values()).filter(
    (sub) => sub.candidate_id === candidateId && sub.assessment_id === assessmentId,
  );

  // Preserve synthetic direct-store fixtures where no attempt or submission exists.
  if (attempts.length === 0 && submissions.length === 0) {
    return { finalized: false, verifiedSkillIds: [], unmatchedSkillIds: [] };
  }

  const existingEvidence = Array.from(store.skillEvidence.values()).filter(
    (ev) => ev.candidate_id === candidateId && ev.assessment_id === assessmentId,
  );
  const windowState = getAssessmentAttemptWindowState(candidateId, assessmentId);

  if (!windowState.retakeWindowClosed) {
    if (existingEvidence.length > 0) {
      const removedSkillIds = new Set<string>();
      for (const ev of existingEvidence) {
        store.skillEvidence.delete(ev.id);
        removedSkillIds.add(ev.skill_id);
      }
      syncCandidateSkillVerificationFlags(candidateId, removedSkillIds, timestamp);
    }
    return { finalized: false, verifiedSkillIds: [], unmatchedSkillIds: [] };
  }

  const bestSubmission = selectBestPassingSubmission(submissions);
  if (!bestSubmission) {
    if (existingEvidence.length > 0) {
      const removedSkillIds = new Set<string>();
      for (const ev of existingEvidence) {
        store.skillEvidence.delete(ev.id);
        removedSkillIds.add(ev.skill_id);
      }
      syncCandidateSkillVerificationFlags(candidateId, removedSkillIds, timestamp);
    }
    return { finalized: false, verifiedSkillIds: [], unmatchedSkillIds: [] };
  }

  const expectedSource: EvidenceVerificationSource =
    bestSubmission.status === 'EVALUATED' ? 'ADMIN_EVALUATED' : 'AUTO_GRADED';
  const expectedSkillIds = Array.from(
    new Set(bestSubmission.assessment_skill_ids.filter((id) => store.skills.has(id))),
  );
  const expectedSkillSet = new Set(expectedSkillIds);

  const staleSkillIds = new Set<string>();
  const matchesBestCleanly =
    existingEvidence.length === expectedSkillIds.length &&
    existingEvidence.every(
      (ev) => ev.submission_id === bestSubmission.id && expectedSkillSet.has(ev.skill_id),
    );

  if (!matchesBestCleanly) {
    for (const ev of existingEvidence) {
      if (ev.submission_id !== bestSubmission.id || !expectedSkillSet.has(ev.skill_id)) {
        store.skillEvidence.delete(ev.id);
        staleSkillIds.add(ev.skill_id);
      }
    }
    recordVerifiedSkillEvidence(bestSubmission, assessment, expectedSource, timestamp);
  }

  if (staleSkillIds.size > 0) {
    syncCandidateSkillVerificationFlags(candidateId, staleSkillIds, timestamp);
  }

  const matchResult = verifyMatchingCandidateSkills(candidateId, expectedSkillIds, timestamp);
  return {
    finalized: true,
    verifiedSkillIds: matchResult.verifiedSkillIds,
    unmatchedSkillIds: matchResult.unmatchedSkillIds,
  };
}

export function expireStaleAttempts(candidateId?: string, assessmentId?: string): void {
  const nowMs = Date.now();
  const ts = nowIso();
  const affectedPairs = new Map<string, { candidateId: string; assessmentId: string }>();

  for (const attempt of store.attempts.values()) {
    if (
      attempt.status === 'IN_PROGRESS' &&
      (!candidateId || attempt.candidateId === candidateId) &&
      (!assessmentId || attempt.assessmentId === assessmentId) &&
      Date.parse(attempt.expires_at) <= nowMs
    ) {
      attempt.status = 'EXPIRED';
      attempt.updated_at = ts;
      if (attempt.integrity_review_required || findIntegrityReviewByAttemptId(attempt.id)) {
        ensureIntegrityReviewForAttempt(attempt, { recordedAt: ts });
      }
      affectedPairs.set(`${attempt.candidateId}:${attempt.assessmentId}`, {
        candidateId: attempt.candidateId,
        assessmentId: attempt.assessmentId,
      });
    }
  }

  for (const pair of affectedPairs.values()) {
    reconcileAssessmentEvidence(pair.candidateId, pair.assessmentId, ts);
  }
}

export function reconcileAllCandidateAssessments(candidateId: string, timestamp = nowIso()): void {
  expireStaleAttempts(candidateId);
  const assessmentIds = new Set<string>();

  for (const att of store.attempts.values()) {
    if (att.candidateId === candidateId) {
      assessmentIds.add(att.assessmentId);
    }
  }
  for (const sub of store.submissions.values()) {
    if (sub.candidate_id === candidateId) {
      assessmentIds.add(sub.assessment_id);
    }
  }
  for (const ev of store.skillEvidence.values()) {
    if (ev.candidate_id === candidateId && store.assessments.has(ev.assessment_id)) {
      assessmentIds.add(ev.assessment_id);
    }
  }

  for (const assessmentId of assessmentIds) {
    reconcileAssessmentEvidence(candidateId, assessmentId, timestamp);
  }
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  for (const user of store.users.values()) {
    if (user.email === normalized) {
      return user;
    }
  }
  return undefined;
}

export function shouldSeedDemoData(env: NodeJS.ProcessEnv = process.env): boolean {
  const nodeEnv = env.NODE_ENV === undefined ? 'development' : env.NODE_ENV.trim();
  if (nodeEnv === 'production') {
    return env.SEED_DEMO_DATA?.trim().toLowerCase() === 'true';
  }
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    return false;
  }
  return env.SEED_DEMO_DATA?.trim().toLowerCase() !== 'false';
}

/**
 * Removes expired token revocation records and expired session families.
 * Note: In-memory token families and revocation records are lost on process
 * restart and are not shared across multiple server instances; multi-instance
 * deployments require persistent shared storage in a later milestone.
 */
export function pruneExpiredRevocations(
  nowSeconds = Math.floor(Date.now() / 1000),
): { prunedRevokedTokens: number; prunedFamilies: number } {
  const cutoff = Number.isFinite(nowSeconds) ? nowSeconds : Math.floor(Date.now() / 1000);

  let prunedRevokedTokens = 0;
  for (const [jti, entry] of store.revokedTokenJtis.entries()) {
    if (entry.expiresAt <= cutoff) {
      store.revokedTokenJtis.delete(jti);
      prunedRevokedTokens += 1;
    }
  }

  let prunedFamilies = 0;
  for (const [familyId, family] of store.tokenFamilies.entries()) {
    if (family.expiresAt <= cutoff) {
      store.tokenFamilies.delete(familyId);
      prunedFamilies += 1;
    }
  }

  return { prunedRevokedTokens, prunedFamilies };
}

export function clearStore(): void {
  store.users.clear();
  store.profiles.clear();
  store.educations.clear();
  store.experiences.clear();
  store.skills.clear();
  store.candidateSkills.clear();
  store.certifications.clear();
  store.assessments.clear();
  store.tasks.clear();
  store.criteria.clear();
  store.attempts.clear();
  store.attemptResponses.clear();
  store.integrityEvents.clear();
  store.integrityEventsByAttemptId.clear();
  store.integrityReviews.clear();
  store.integrityReviewAuditLogs.clear();
  store.integrityAppeals.clear();
  store.integrityAppealsByAttemptId.clear();
  store.integrityAppealAuditLogs.clear();
  store.submissions.clear();
  store.evaluations.clear();
  store.skillEvidence.clear();
  store.shortlists.clear();
  store.employerProfiles.clear();
  store.employerPipelines.clear();
  store.employerPipelineAudits.clear();
  store.employerRecruiterNotes.clear();
  store.revokedTokenJtis.clear();
  store.tokenFamilies.clear();
}

export function seedInitialData(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!shouldSeedDemoData(env)) {
    return false;
  }
  if (store.users.size > 0) {
    return false;
  }

  const ts = nowIso();

  // Seed Skills Catalog
  const seedSkills: Array<Omit<SkillRecord, 'created_at' | 'updated_at'>> = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      name: 'TypeScript',
      category: 'Programming Languages',
      description: 'Typed JavaScript development across frontend and backend applications.',
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      name: 'React',
      category: 'Frontend Engineering',
      description: 'Component-driven UI architecture, hooks, state management, and accessibility.',
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      name: 'REST API Design',
      category: 'Backend Architecture',
      description: 'Designing consistent HTTP endpoints, validation, pagination, and auth boundaries.',
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      name: 'PostgreSQL',
      category: 'Databases',
      description: 'Relational schema design, indexing, transactions, and query optimization.',
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      name: 'Python',
      category: 'Programming Languages',
      description: 'Backend services, automation, data workflows, and API engineering.',
    },
    {
      id: '11111111-1111-4111-8111-111111111106',
      name: 'System Architecture',
      category: 'Distributed Systems',
      description: 'Reliability, idempotency, fault tolerance, and scalable service boundaries.',
    },
  ];

  for (const s of seedSkills) {
    store.skills.set(s.id, { ...s, created_at: ts, updated_at: ts });
  }

  // Seed Demo Users (Candidate, Employer, Admin)
  const demoPasswordHash = bcrypt.hashSync('Password123!', 10);

  const candidateId = '22222222-2222-4222-8222-222222222201';
  store.users.set(candidateId, {
    id: candidateId,
    email: 'candidate@skilltojob.dev',
    passwordHash: demoPasswordHash,
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  });

  const candidateProfile = getOrCreateCandidateProfile(candidateId);
  candidateProfile.headline = 'Full-Stack Software Engineer';
  candidateProfile.bio =
    'Building reliable web applications, clean API contracts, and evidence-backed engineering systems.';
  candidateProfile.location = 'London, UK';
  candidateProfile.years_of_experience = 4;
  candidateProfile.github_url = 'https://github.com/ada-lovelace';

  const candSkillId = '33333333-3333-4333-8333-333333333301';
  store.candidateSkills.set(candSkillId, {
    id: candSkillId,
    candidateProfileId: candidateProfile.id,
    skillId: seedSkills[0].id,
    proficiency_level: 'ADVANCED',
    years_of_experience: '3.5',
    is_verified: false,
    created_at: ts,
    updated_at: ts,
  });

  const employerId = '22222222-2222-4222-8222-222222222202';
  store.users.set(employerId, {
    id: employerId,
    email: 'employer@skilltojob.dev',
    passwordHash: demoPasswordHash,
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  });

  if (!findEmployerProfileByEmployerId(employerId)) {
    store.employerProfiles.set('77777777-7777-4777-8777-777777777701', {
      id: '77777777-7777-4777-8777-777777777701',
      employer_id: employerId,
      company_name: 'Compiler Systems Labs',
      website_url: 'https://compilersystems.example.com',
      industry: 'Developer Tools & Infrastructure',
      company_size: '51-200',
      location: 'New York, NY',
      description: '',
      created_at: ts,
      updated_at: ts,
    });
  }

  const adminId = '22222222-2222-4222-8222-222222222203';
  store.users.set(adminId, {
    id: adminId,
    email: 'admin@skilltojob.dev',
    passwordHash: demoPasswordHash,
    first_name: 'Alan',
    last_name: 'Turing',
    role: 'ADMIN',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  });

  // Seed Assessments
  const assessment1Id = '44444444-4444-4444-8444-444444444401';
  store.assessments.set(assessment1Id, {
    id: assessment1Id,
    title: 'Backend REST API Architecture & Idempotency',
    slug: 'backend-rest-api-architecture-idempotency',
    description:
      'Demonstrate practical competence in designing resilient REST endpoints, database transactions, and idempotent write operations.',
    instructions:
      'Complete all three tasks within the timed window. Provide concise reasoning for short-answer prompts and production-minded trade-offs for practical tasks.',
    skillIds: [seedSkills[2].id, seedSkills[3].id, seedSkills[5].id],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 3,
    passing_score: 70,
    camera_policy: 'OPTIONAL',
    status: 'PUBLISHED',
    created_by: adminId,
    published_at: ts,
    archived_at: null,
    created_at: ts,
    updated_at: ts,
  });

  const task1Id = '55555555-5555-4555-8555-555555555501';
  store.tasks.set(task1Id, {
    id: task1Id,
    assessmentId: assessment1Id,
    title: 'HTTP Status Code Semantics for Conflict Handling',
    prompt:
      'Which HTTP status code best represents a request that cannot be processed because an active resource state conflicts with the current operation (e.g., duplicate idempotency key with mismatched payload)?',
    task_type: 'MULTIPLE_CHOICE',
    order: 1,
    points: 20,
    config: {
      options: [
        { id: 'opt-1', text: '409 Conflict' },
        { id: 'opt-2', text: '204 No Content' },
        { id: 'opt-3', text: '302 Found' },
        { id: 'opt-4', text: '502 Bad Gateway' },
      ],
      correct_option_id: 'opt-1',
    },
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666601', {
    id: '66666666-6666-4666-8666-666666666601',
    taskId: task1Id,
    title: 'Accurate HTTP semantics',
    description: 'Selects the standard RFC-compliant conflict status code.',
    max_points: 20,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });

  const task2Id = '55555555-5555-4555-8555-555555555502';
  store.tasks.set(task2Id, {
    id: task2Id,
    assessmentId: assessment1Id,
    title: 'Optimistic vs Pessimistic Concurrency',
    prompt:
      'In 2-4 sentences, explain when you would prefer row-level pessimistic locking (SELECT FOR UPDATE) over optimistic concurrency control with a version column.',
    task_type: 'SHORT_ANSWER',
    order: 2,
    points: 30,
    config: {},
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666602', {
    id: '66666666-6666-4666-8666-666666666602',
    taskId: task2Id,
    title: 'Contention trade-off analysis',
    description: 'Identifies high-contention vs low-contention scenarios accurately.',
    max_points: 15,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });
  store.criteria.set('66666666-6666-4666-8666-666666666603', {
    id: '66666666-6666-4666-8666-666666666603',
    taskId: task2Id,
    title: 'Retry & deadlock awareness',
    description: 'Addresses retry cost or lock duration implications.',
    max_points: 15,
    order: 2,
    created_at: ts,
    updated_at: ts,
  });

  const task3Id = '55555555-5555-4555-8555-555555555503';
  store.tasks.set(task3Id, {
    id: task3Id,
    assessmentId: assessment1Id,
    title: 'Design an Idempotent Payment Capture Endpoint',
    prompt:
      'Outline the request/response contract, database schema constraints, and failure recovery strategy for a POST /v1/payments/capture endpoint that safely handles client retries under network timeouts.',
    task_type: 'PRACTICAL_TEXT',
    order: 3,
    points: 50,
    config: {},
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666604', {
    id: '66666666-6666-4666-8666-666666666604',
    taskId: task3Id,
    title: 'Idempotency key storage & uniqueness',
    description: 'Uses unique constraints and payload hash verification.',
    max_points: 25,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });
  store.criteria.set('66666666-6666-4666-8666-666666666605', {
    id: '66666666-6666-4666-8666-666666666605',
    taskId: task3Id,
    title: 'Transactional boundary & error recovery',
    description: 'Handles in-flight locks and partial failure states cleanly.',
    max_points: 25,
    order: 2,
    created_at: ts,
    updated_at: ts,
  });

  const assessment2Id = '44444444-4444-4444-8444-444444444402';
  store.assessments.set(assessment2Id, {
    id: assessment2Id,
    title: 'React & TypeScript Accessible Component Architecture',
    slug: 'react-typescript-accessible-component-architecture',
    description:
      'Evaluate state modeling, strict TypeScript ergonomics, and keyboard-accessible interactive UI design in modern React applications.',
    instructions:
      'Focus on predictable state transitions, ARIA semantics, and avoiding unnecessary re-renders.',
    skillIds: [seedSkills[0].id, seedSkills[1].id],
    difficulty: 'BEGINNER',
    duration_minutes: 30,
    max_attempts: 3,
    passing_score: 75,
    camera_policy: 'OPTIONAL',
    status: 'PUBLISHED',
    created_by: adminId,
    published_at: ts,
    archived_at: null,
    created_at: ts,
    updated_at: ts,
  });

  const task4Id = '55555555-5555-4555-8555-555555555504';
  store.tasks.set(task4Id, {
    id: task4Id,
    assessmentId: assessment2Id,
    title: 'Discriminated Unions for Async Request State',
    prompt:
      'Design a TypeScript discriminated union type for an async resource loader (idle, loading, success, error) and explain how exhaustive switching prevents impossible UI states.',
    task_type: 'PRACTICAL_TEXT',
    order: 1,
    points: 50,
    config: {},
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666606', {
    id: '66666666-6666-4666-8666-666666666606',
    taskId: task4Id,
    title: 'Type safety & impossible state elimination',
    description: 'Uses a literal discriminant tag so data/error fields are properly narrowed.',
    max_points: 50,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });

  const assessment3Id = '44444444-4444-4444-8444-444444444403';
  store.assessments.set(assessment3Id, {
    id: assessment3Id,
    title: 'Distributed Queue & Backpressure Engineering',
    slug: 'distributed-queue-backpressure-engineering',
    description:
      'Draft assessment covering dead-letter queues, consumer idempotency, and graceful degradation under burst load.',
    instructions: 'Internal draft awaiting final rubric calibration before publishing.',
    skillIds: [seedSkills[4].id, seedSkills[5].id],
    difficulty: 'ADVANCED',
    duration_minutes: 60,
    max_attempts: 2,
    passing_score: 80,
    camera_policy: 'OPTIONAL',
    status: 'DRAFT',
    created_by: adminId,
    published_at: null,
    archived_at: null,
    created_at: ts,
    updated_at: ts,
  });
  return true;
}

export function bootstrapProductionAdmin(options: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}): UserRecord {
  const email = options.email.trim().toLowerCase();
  const password = options.password;
  const firstName = options.firstName.trim();
  const lastName = options.lastName.trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid email address is required to bootstrap an administrator.');
  }
  if (password.length < 12 || password === 'Password123!') {
    throw new Error(
      'Bootstrap administrator password must be at least 12 characters and cannot be the default demo password.',
    );
  }
  if (!firstName || !lastName) {
    throw new Error('Administrator first and last name cannot be blank.');
  }

  for (const u of store.users.values()) {
    if (u.role === 'ADMIN' && u.is_active) {
      throw new Error('Cannot bootstrap administrator: an active administrator already exists.');
    }
  }

  const ts = nowIso();
  const adminUser: UserRecord = {
    id: randomUUID(),
    email,
    passwordHash: bcrypt.hashSync(password, 12),
    first_name: firstName,
    last_name: lastName,
    role: 'ADMIN',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  };
  store.users.set(adminUser.id, adminUser);
  return adminUser;
}

if (shouldSeedDemoData()) {
  seedInitialData();
}
