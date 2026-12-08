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
}

