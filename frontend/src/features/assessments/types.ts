export type AssessmentDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export type AssessmentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type CameraPolicy = 'OPTIONAL' | 'REQUIRED';
export type TaskType = 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'PRACTICAL_TEXT';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
export type SubmissionStatus = 'PENDING_EVALUATION' | 'AUTO_GRADED' | 'EVALUATED';
export type ResultDisclosureStatus =
  | 'PENDING_EVALUATION'
  | 'WITHHELD_RETAKES_OPEN'
  | 'DISCLOSED';

export interface SkillSummary {
  id: string;
  name: string;
  category: string;
}

export interface TaskOption {
  id: string;
  text: string;
}

export interface EvaluationCriterion {
  id: string;
  task?: string;
  title: string;
  description: string;
  max_points: number;
  order: number;
  created_at?: string;
  updated_at?: string;
}

export interface CandidateTask {
  id: string;
  title: string;
  prompt: string;
  task_type: TaskType;
  order: number;
  points: number;
  options: TaskOption[];
  criteria: EvaluationCriterion[];
}

export interface CandidateAssessmentSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  skills: SkillSummary[];
  difficulty: AssessmentDifficulty;
  duration_minutes: number;
  max_attempts: number;
  passing_score: number;
  camera_policy?: CameraPolicy;
  status: AssessmentStatus;
  task_count: number;
  attempts_used: number;
  active_attempt_id: string | null;
  published_at: string | null;
}

export interface CandidateAssessmentDetail extends CandidateAssessmentSummary {
  instructions: string;
}

export interface AttemptResponse {
  id: string;
  attempt: string;
  task_id: string;
  response_text: string;
  selected_option_id: string;
  last_saved_at: string;
  created_at: string;
  updated_at: string;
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
}

export interface AssessmentSubmission {
  id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  candidate_id: string;
  attempt_number: number;
  status: SubmissionStatus;
  submitted_at: string;
  passing_score: number;
  results_disclosed?: boolean;
  disclosure_status?: ResultDisclosureStatus;
  attempts_used?: number;
  max_attempts?: number;
  attempts_remaining?: number;
  retake_window_closed?: boolean;
  assessment_status?: AssessmentStatus;
  objective_score: number | null;
  objective_max_points: number;
  objective_percentage: number | null;
  manual_max_points: number;
  total_max_points: number;
  requires_manual_evaluation: boolean;
  pending_manual_tasks: number;
  answered_tasks: number;
  total_tasks: number;
  passed: boolean | null;
  manual_score?: number | null;
  final_score?: number | null;
  final_percentage?: number | null;
  reviewed_at?: string | null;
  overall_feedback?: string | null;
  responses_snapshot: SubmissionTaskSnapshot[];
  created_at: string;
  updated_at: string;
}

export interface AssessmentAttempt {
  id: string;
  assessment: string;
  assessment_title: string;
  assessment_difficulty?: AssessmentDifficulty;
  assessment_camera_policy?: CameraPolicy;
  integrity_review_required?: boolean;
  camera_interrupted_at?: string | null;
  candidate: string;
  attempt_number: number;
  status: AttemptStatus;
  started_at: string;
  expires_at: string;
  responses: AttemptResponse[];
  submission?: AssessmentSubmission | null;
  created_at: string;
  updated_at: string;
}

export interface SaveAttemptResponsePayload {
  task_id: string;
  response_text?: string;
  selected_option_id?: string;
}

export interface AdminTaskConfig {
  options?: TaskOption[];
  correct_option_id?: string;
  [key: string]: unknown;
}

export interface AdminTask {
  id: string;
  assessment: string;
  title: string;
  prompt: string;
  task_type: TaskType;
  order: number;
  points: number;
  config: AdminTaskConfig;
  criteria: EvaluationCriterion[];
  created_at: string;
  updated_at: string;
}

export interface AdminAssessmentSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  instructions: string;
  skills: SkillSummary[];
  difficulty: AssessmentDifficulty;
  duration_minutes: number;
  max_attempts: number;
  passing_score: number;
  camera_policy?: CameraPolicy;
  status: AssessmentStatus;
  task_count: number;
  attempt_count: number;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminAssessmentDetail extends AdminAssessmentSummary {
  tasks: AdminTask[];
}

export interface AdminAssessmentPayload {
  title: string;
  description: string;
  instructions: string;
  skill_ids: string[];
  difficulty: AssessmentDifficulty;
  duration_minutes: number;
  max_attempts: number;
  passing_score: number;
  camera_policy?: CameraPolicy;
}

export interface AdminTaskPayload {
  title: string;
  prompt: string;
  task_type: TaskType;
  order: number;
  points: number;
  config: AdminTaskConfig;
}

export interface AdminCriterionPayload {
  title: string;
  description: string;
  max_points: number;
  order: number;
}

export interface PaginatedResponse<T> {
  count: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AssessmentFilterParams {
  search?: string;
  skill?: string;
  difficulty?: AssessmentDifficulty | '';
  page?: number;
  status?: AssessmentStatus | '';
}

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

export interface RecordIntegrityEventPayload {
  event_type: IntegrityEventType;
  category?: IntegrityEventCategory;
  metadata?: IntegrityEventMetadata;
}

export interface IntegrityEventResponse {
  id: string;
  attempt_id: string;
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

export interface CandidateIntegrityReview {
  attempt_id: string;
  attempt_number: number;
  assessment_id: string;
  assessment_title: string;
  has_review: boolean;
  status: IntegrityReviewStatus | null;
  is_pending: boolean;
  created_at: string | null;
  latest_decision_at: string | null;
  outcome_explanation: string | null;
}

export type IntegrityAppealStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';

export interface CandidateIntegrityAppeal {
  id: string;
  attempt_id: string;
  review_id: string;
  original_decision_status: IntegrityReviewStatus;
  status: IntegrityAppealStatus;
  is_pending: boolean;
  explanation: string;
  outcome_explanation: string;
  created_at: string;
  updated_at: string;
  final_decision_at: string | null;
}

export interface CandidateIntegrityAppealState {
  attempt_id: string;
  attempt_number: number;
  assessment_id: string;
  assessment_title: string;
  review_status: IntegrityReviewStatus | null;
  has_appeal: boolean;
  is_eligible: boolean;
  ineligible_reason: string | null;
  appeal: CandidateIntegrityAppeal | null;
}


