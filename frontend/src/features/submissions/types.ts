import type {
  AssessmentDifficulty,
  EvaluationCriterion,
  SkillSummary,
  SubmissionStatus,
  SubmissionTaskSnapshot,
  TaskType,
} from '../assessments/types';

export interface AdminSubmissionCandidate {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
}

export interface AdminSubmissionSummary {
  id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  attempt_number: number;
  candidate: AdminSubmissionCandidate;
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
  manual_score: number | null;
  final_score: number | null;
  final_percentage: number | null;
  passed: boolean | null;
  reviewer_id: string | null;
  reviewed_at: string | null;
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

export interface SubmissionEvaluation {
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

export interface AdminSubmissionTask {
  task_id: string;
  task_title: string;
  task_type: TaskType;
  order: number;
  max_points: number;
  prompt: string;
  response_text: string;
  selected_option_id: string;
  selected_option_text: string | null;
  is_answered: boolean;
  evaluation_status: 'AUTO_SCORED' | 'PENDING_EVALUATION';
  score: number | null;
  is_correct: boolean | null;
  criteria: EvaluationCriterion[];
  manual_evaluation: TaskManualEvaluation | null;
}

export interface AdminSubmissionDetail extends AdminSubmissionSummary {
  assessment: {
    id: string;
    title: string;
    difficulty: AssessmentDifficulty;
    duration_minutes: number;
    passing_score: number;
    skills: SkillSummary[];
  };
  overall_feedback: string | null;
  evaluation: SubmissionEvaluation | null;
  verified_skills: SkillSummary[];
  unmatched_assessment_skills: SkillSummary[];
  responses_snapshot: SubmissionTaskSnapshot[];
  tasks: AdminSubmissionTask[];
}

export interface EvaluateSubmissionPayload {
  criterion_scores: Array<{
    task_id: string;
    criterion_id: string;
    score: number;
  }>;
  direct_task_scores?: Array<{
    task_id: string;
    score: number;
  }>;
  overall_feedback: string;
}

export interface AdminSubmissionFilterParams {
  status?: '' | 'PENDING_EVALUATION' | 'EVALUATED' | 'AUTO_GRADED';
  search?: string;
  page?: number;
}
