import type { UserRole } from '../auth/types';

export type AdminActivityEventType =
  | 'USER_REGISTERED'
  | 'ASSESSMENT_PUBLISHED'
  | 'SUBMISSION_RECEIVED'
  | 'EVALUATION_COMPLETED';

export interface AdminActivityEvent {
  id: string;
  type: AdminActivityEventType;
  timestamp: string;
  title: string;
  description: string;
  target_path: string | null;
}

export interface AdminRoleUserCounts {
  total: number;
  active: number;
  inactive: number;
}

export interface AdminOverviewResponse {
  generated_at: string;
  users: {
    total: number;
    active: number;
    inactive: number;
    by_role: Record<UserRole, AdminRoleUserCounts>;
    candidates_with_verified_skills: number;
    profile_visibility: Record<'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE', number>;
  };
  assessments: {
    total: number;
    by_status: Record<'DRAFT' | 'PUBLISHED' | 'ARCHIVED', number>;
    by_difficulty: Record<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT', number>;
    canonical_skills_count: number;
    total_tasks_count: number;
    total_attempts: number;
    attempts_by_status: Record<'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED', number>;
  };
  submissions: {
    total: number;
    pending_evaluation: number;
    pending_manual_tasks: number;
    auto_graded: number;
    evaluated: number;
    finalized_passed: number;
    finalized_failed: number;
    pass_rate_percentage: number | null;
    verified_evidence_count: number;
  };
  recent_activity: AdminActivityEvent[];
}

export interface AdminUserSummary {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  date_joined: string;
  updated_at: string;
}

export interface AdminUserListSummary {
  total: number;
  active: number;
  inactive: number;
}

export interface AdminUserListResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: AdminUserListSummary;
  results: AdminUserSummary[];
}

export interface AdminUserCandidateSummary {
  profile_id: string | null;
  headline: string;
  visibility: 'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE' | null;
  availability_status: 'OPEN_TO_OPPORTUNITIES' | 'ACTIVELY_LOOKING' | 'NOT_AVAILABLE' | null;
  verified_skills_count: number;
  self_reported_skills_count: number;
  attempts_count: number;
  submissions_count: number;
}

export interface AdminUserEmployerSummary {
  shortlist_count: number;
}

export interface AdminUserAdminSummary {
  assessments_created_count: number;
  evaluations_completed_count: number;
}

export interface AdminUserDetail extends AdminUserSummary {
  activity_summary: {
    candidate_summary: AdminUserCandidateSummary | null;
    employer_summary: AdminUserEmployerSummary | null;
    admin_summary: AdminUserAdminSummary | null;
  };
}

export interface ListAdminUsersParams {
  search?: string;
  role?: UserRole | '';
  is_active?: 'true' | 'false' | '';
  page?: number;
  page_size?: number;
}

export interface AdminShortlistCandidateVerifiedSkill {
  id: string;
  name: string;
  category: string;
  evidence_count: number;
  best_percentage: number;
  latest_verified_at: string;
}

export interface AdminShortlistCandidateItem {
  candidate_id: string;
  profile_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  headline: string;
  location: string;
  availability_status: string;
  years_of_experience: number | null;
  verified_skills_count: number;
  verified_skills: AdminShortlistCandidateVerifiedSkill[];
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  shortlisted_at: string;
}

export interface AdminEmployerShortlistResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  employer: {
    id: string;
    full_name: string;
    email: string;
    is_active: boolean;
    date_joined: string;
  };
  results: AdminShortlistCandidateItem[];
}

export interface ListAdminEmployerShortlistParams {
  page?: number;
  page_size?: number;
}

export type AttemptMonitoringStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';

export interface AdminAttemptSummarySubmission {
  id: string;
  status: string;
  submitted_at: string;
  passed: boolean | null;
  final_score: number | null;
  final_percentage: number | null;
}

export interface AdminAttemptSummaryItem {
  id: string;
  attempt_number: number;
  max_attempts: number;
  status: AttemptMonitoringStatus;
  started_at: string;
  expires_at: string;
  duration_minutes: number;
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
  };
  submission: AdminAttemptSummarySubmission | null;
  camera_policy?: IntegrityCameraPolicy;
  integrity_review_required?: boolean;
  integrity_review_status?: IntegrityReviewStatus | null;
  integrity_event_count?: number;
  camera_interrupted_at?: string | null;
}

export interface AdminAttemptsSummaryCounts {
  total: number;
  in_progress: number;
  submitted: number;
  expired: number;
}

export interface AdminAttemptsListResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: AdminAttemptsSummaryCounts;
  results: AdminAttemptSummaryItem[];
}

export interface ListAdminAttemptsParams {
  status?: AttemptMonitoringStatus | '';
  assessment_id?: string;
  candidate_id?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export interface AdminAttemptDetailSubmission {
  id: string;
  status: string;
  submitted_at: string;
  passed: boolean | null;
  objective_score: number;
  objective_max_points: number;
  objective_percentage: number | null;
  manual_score: number | null;
  manual_max_points: number;
  final_score: number | null;
  total_max_points: number;
  final_percentage: number | null;
  requires_manual_evaluation: boolean;
  pending_manual_tasks: number;
  reviewed_at: string | null;
}

export interface AdminAttemptDetailResponse {
  id: string;
  attempt_number: number;
  max_attempts: number;
  status: AttemptMonitoringStatus;
  started_at: string;
  expires_at: string;
  duration_minutes: number;
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
    passing_score: number;
    duration_minutes: number;
    max_attempts: number;
    total_tasks: number;
  };
  progress_summary: {
    answered_tasks_count: number;
    total_tasks_count: number;
  };
  submission: AdminAttemptDetailSubmission | null;
  camera_policy?: IntegrityCameraPolicy;
  integrity_review_required?: boolean;
  integrity_review_status?: IntegrityReviewStatus | null;
  integrity_event_count?: number;
  camera_interrupted_at?: string | null;
}

export type IntegrityReviewStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'CLEARED'
  | 'WARNING_ISSUED'
  | 'VIOLATION_CONFIRMED';

export type IntegrityCameraPolicy = 'OPTIONAL' | 'REQUIRED';

export type IntegritySignalCategory = 'BROWSER' | 'CAMERA';

export type IntegritySignalEventType =
  | 'TAB_HIDDEN'
  | 'TAB_VISIBLE'
  | 'WINDOW_BLUR'
  | 'WINDOW_FOCUS'
  | 'FACE_NOT_DETECTED'
  | 'MULTIPLE_FACES_DETECTED'
  | 'FACE_DETECTED'
  | 'CAMERA_PERMISSION_DENIED'
  | 'CAMERA_DISCONNECTED';

export type CameraPatternType =
  | 'SUSTAINED_FACE_ABSENCE'
  | 'REPEATED_MULTIPLE_FACES'
  | 'SUSTAINED_MULTIPLE_FACES'
  | 'CAMERA_DISCONNECTED';

export type CameraActivePattern = 'FACE_ABSENCE' | 'MULTIPLE_FACES' | null;

export interface CameraPatternStats {
  observation_count: number;
  max_consecutive_observations: number;
  current_consecutive_observations: number;
  episode_count: number;
  measured_duration_ms: number | null;
  duration_is_estimated: true;
  unknown_duration_episodes: number;
  first_observed_at: string | null;
  latest_observed_at: string | null;
  recovered_at: string | null;
  recovered: boolean;
  threshold_met: boolean;
}

export interface CameraMultipleFacesStats extends CameraPatternStats {
  max_face_count_observed: number | null;
}

export interface CameraIntelligenceSummary {
  detected_patterns: CameraPatternType[];
  active_pattern: CameraActivePattern;
  face_absence: CameraPatternStats;
  multiple_faces: CameraMultipleFacesStats;
  deduplicated_duplicates_count: number;
  policy_thresholds: {
    min_sustained_absence_duration_ms: number;
    min_consecutive_absence_observations: number;
    min_multiple_face_observations: number;
    min_consecutive_multiple_face_observations: number;
    min_sustained_multiple_face_duration_ms: number;
    duplicate_event_window_ms: number;
  };
  trigger_reason: string | null;
  trust_level: 'CLIENT_OBSERVATION';
}

export interface AdminIntegrityReviewQueueItem {
  id: string;
  attempt_id: string;
  attempt_number: number | null;
  attempt_status: AttemptMonitoringStatus | null;
  assessment: {
    id: string;
    title: string;
    difficulty: string;
    camera_policy: IntegrityCameraPolicy;
  };
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  submission_id: string | null;
  submission_status: string | null;
  camera_policy: IntegrityCameraPolicy;
  review_status: IntegrityReviewStatus;
  integrity_review_required: boolean;
  event_counts: {
    total: number;
    by_category: {
      BROWSER: number;
      CAMERA: number;
    };
    by_type: Record<IntegritySignalEventType, number>;
  };
  first_camera_interrupted_at: string | null;
  trigger_reason?: string | null;
  browser_interruption_summary?: {
    interruption_count: number;
    reported_hidden_duration_ms: number | null;
    reported_hidden_duration_is_estimated: boolean;
    unknown_hidden_duration_events: number;
    first_interrupted_at: string | null;
    latest_interrupted_at: string | null;
    trust_level: 'CLIENT_OBSERVATION';
  };
  camera_intelligence_summary?: CameraIntelligenceSummary | null;
  latest_decision_at: string | null;
  reviewer_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminIntegrityReviewSummaryCounts {
  total: number;
  pending: number;
  under_review: number;
  cleared: number;
  warning_issued: number;
  violation_confirmed: number;
  by_status: Record<IntegrityReviewStatus, number>;
}

export interface AdminIntegrityReviewListResponse {
  count: number;
  current_page_count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: AdminIntegrityReviewSummaryCounts;
  results: AdminIntegrityReviewQueueItem[];
}

export interface ListAdminIntegrityReviewsParams {
  status?: IntegrityReviewStatus | '';
  assessment_id?: string;
  camera_policy?: IntegrityCameraPolicy | '';
  signal_category?: IntegritySignalCategory | '';
  event_type?: IntegritySignalEventType | '';
  search?: string;
  page?: number;
  page_size?: number;
}

export type IntegrityLifecycleEventType =
  | 'ATTEMPT_STARTED'
  | 'SUBMISSION_RECORDED'
  | 'SUBMISSION_EVALUATED'
  | 'ATTEMPT_EXPIRED';

export interface AdminIntegrityEventMetadata {
  duration_ms?: number;
  confidence?: number;
  face_count?: number;
  reason?: string;
  detector_backend?: 'mediapipe' | 'native' | 'unavailable';
}

export interface AdminIntegrityClientEvent {
  id: string;
  attempt_id: string;
  category: IntegritySignalCategory;
  event_type: IntegritySignalEventType;
  recorded_at: string;
  metadata: AdminIntegrityEventMetadata;
  trust_level: 'CLIENT_OBSERVATION';
}

export interface AdminIntegrityLifecycleEvent {
  event_type: IntegrityLifecycleEventType;
  timestamp: string;
  trust_level: 'SERVER_AUTHORITATIVE';
  metadata: Record<string, unknown>;
}

export interface AdminIntegrityReviewRecord {
  id: string;
  attempt_id: string;
  assessment_id: string;
  candidate_id: string;
  camera_policy: IntegrityCameraPolicy;
  status: IntegrityReviewStatus;
  created_at: string;
  updated_at: string;
  latest_decision_at: string | null;
  reviewer_id: string | null;
  summary: {
    total_events: number;
    browser_events: number;
    camera_events: number;
    event_counts_by_type: Record<IntegritySignalEventType, number>;
    first_camera_interrupted_at: string | null;
    latest_event_at: string | null;
    trigger_reason: string | null;
    browser_interruption_count?: number;
    reported_hidden_duration_ms?: number | null;
    reported_hidden_duration_is_estimated?: boolean;
    unknown_hidden_duration_events?: number;
    first_browser_interrupted_at?: string | null;
    latest_browser_interrupted_at?: string | null;
    camera_intelligence_summary?: CameraIntelligenceSummary;
  };
}

export interface AdminIntegrityReviewAuditEntry {
  id: string;
  review_id: string;
  attempt_id: string;
  admin_id: string | null;
  action: 'REVIEW_CREATED' | 'STATUS_CHANGED' | 'DECISION_RECORDED';
  previous_status: IntegrityReviewStatus | null;
  new_status: IntegrityReviewStatus;
  explanation: string;
  created_at: string;
}

export interface AdminAttemptIntegrityDetailResponse {
  attempt: {
    id: string;
    attempt_number: number;
    max_attempts: number;
    status: AttemptMonitoringStatus;
    started_at: string;
    expires_at: string;
    duration_minutes: number;
    created_at: string;
    updated_at: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
    status: string | null;
    camera_policy: IntegrityCameraPolicy;
    passing_score: number;
  };
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  submission: {
    id: string;
    status: string;
    submitted_at: string;
    reviewed_at: string | null;
    passed: boolean | null;
    final_score: number | null;
    final_percentage: number | null;
    total_max_points: number;
  } | null;
  camera_policy: IntegrityCameraPolicy;
  integrity_review_required: boolean;
  review_status: IntegrityReviewStatus | null;
  review: AdminIntegrityReviewRecord | null;
  camera_interruption_summary: {
    first_interrupted_at: string | null;
    latest_interrupted_at: string | null;
    disconnect_count: number;
    permission_denied_count: number;
  };
  browser_interruption_summary?: {
    interruption_count: number;
    reported_hidden_duration_ms: number | null;
    reported_hidden_duration_is_estimated: boolean;
    unknown_hidden_duration_events: number;
    first_interrupted_at: string | null;
    latest_interrupted_at: string | null;
    trigger_reason: string | null;
    policy_thresholds?: {
      min_interruption_count: number;
      min_reported_hidden_duration_ms: number;
      duplicate_coalesce_window_ms: number;
    };
    trust_level: 'CLIENT_OBSERVATION';
  };
  camera_intelligence_summary?: CameraIntelligenceSummary | null;
  event_counts: {
    total: number;
    by_category: {
      BROWSER: number;
      CAMERA: number;
    };
    by_type: Record<IntegritySignalEventType, number>;
  };
  events: AdminIntegrityClientEvent[];
  lifecycle_events: AdminIntegrityLifecycleEvent[];
  audit_history: AdminIntegrityReviewAuditEntry[];
}

export type AdminDecisionTargetStatus =
  | 'UNDER_REVIEW'
  | 'CLEARED'
  | 'WARNING_ISSUED'
  | 'VIOLATION_CONFIRMED';

export interface AdminIntegrityDecisionPayload {
  status: AdminDecisionTargetStatus;
  rationale: string;
}

export interface AdminIntegrityDecisionResponse extends AdminIntegrityReviewRecord {
  review: AdminIntegrityReviewRecord;
  audit_entry: AdminIntegrityReviewAuditEntry;
}

export type IntegrityAppealStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';

export type AdminAppealDecisionTargetStatus = 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';

export type IntegrityAppealAuditAction =
  | 'APPEAL_SUBMITTED'
  | 'STATUS_CHANGED'
  | 'DECISION_RECORDED';

export interface AdminIntegrityAppealQueueItem {
  id: string;
  attempt_id: string;
  attempt_number: number | null;
  review_id: string;
  original_decision_status: IntegrityReviewStatus;
  status: IntegrityAppealStatus;
  created_at: string;
  updated_at: string;
  final_decision_at: string | null;
  reviewer_id: string | null;
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
  };
}

export interface AdminIntegrityAppealSummaryCounts {
  total: number;
  submitted: number;
  under_review: number;
  upheld: number;
  overturned: number;
  by_status: Record<IntegrityAppealStatus, number>;
}

export interface AdminIntegrityAppealListResponse {
  count: number;
  current_page_count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  summary: AdminIntegrityAppealSummaryCounts;
  results: AdminIntegrityAppealQueueItem[];
}

export interface ListAdminIntegrityAppealsParams {
  status?: IntegrityAppealStatus | '';
  original_decision_status?: IntegrityReviewStatus | '';
  search?: string;
  page?: number;
  page_size?: number;
}

export interface AdminIntegrityAppealRecord {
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

export interface AdminIntegrityAppealAuditEntry {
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

export interface AdminIntegrityAppealDetailResponse {
  appeal: AdminIntegrityAppealRecord;
  candidate: {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    difficulty: string;
    camera_policy: IntegrityCameraPolicy;
  };
  attempt: {
    id: string;
    attempt_number: number | null;
    status: AttemptMonitoringStatus | null;
    started_at: string | null;
    expires_at: string | null;
  };
  original_review: {
    id: string;
    status: IntegrityReviewStatus;
    created_at: string;
    updated_at: string;
    latest_decision_at: string | null;
    reviewer_id: string | null;
  } | null;
  audit_history: AdminIntegrityAppealAuditEntry[];
}

export interface AdminAppealDecisionPayload {
  status: AdminAppealDecisionTargetStatus;
  rationale: string;
}

export interface AdminAppealDecisionResponse extends AdminIntegrityAppealRecord {
  appeal: AdminIntegrityAppealRecord;
  audit_entry: AdminIntegrityAppealAuditEntry;
}

