import type {
  AssessmentDifficulty,
  ResultDisclosureStatus,
  SkillSummary,
  SubmissionStatus,
} from '../assessments/types';
import type { AvailabilityStatus, ProfileVisibility, SkillProficiency } from '../candidate/types';

export type EvidenceVerificationSource = 'AUTO_GRADED' | 'ADMIN_EVALUATED';

export interface PassportProfile {
  id: string;
  first_name: string;
  last_name: string;
  headline: string;
  bio: string;
  location: string;
  visibility: ProfileVisibility;
  availability_status: AvailabilityStatus;
  years_of_experience: number | null;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
}

export interface PassportSummary {
  total_skills: number;
  verified_skills_count: number;
  self_reported_only_count: number;
  total_evidence_count: number;
  passed_assessments_count: number;
  pending_evaluations_count: number;
}

export interface PassportSkillMeta {
  id: string;
  name: string;
  category: string;
  description: string;
}

export interface PassportEvidenceItem {
  id: string;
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
}

export interface PassportSelfReportedInfo {
  candidate_skill_id: string;
  proficiency_level: SkillProficiency;
  years_of_experience: string | null;
}

export interface PassportVerifiedSkill {
  skill: PassportSkillMeta;
  verification_status: 'VERIFIED';
  self_reported: PassportSelfReportedInfo | null;
  evidence_count: number;
  latest_verified_at: string;
  best_percentage: number;
  evidence: PassportEvidenceItem[];
}

export interface PassportSelfReportedSkill {
  id: string;
  skill: PassportSkillMeta;
  verification_status: 'SELF_REPORTED';
  proficiency_level: SkillProficiency;
  years_of_experience: string | null;
  created_at: string;
  updated_at: string;
}

export interface PassportHistoryItem {
  submission_id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  attempt_number: number;
  status: SubmissionStatus;
  results_disclosed?: boolean;
  disclosure_status?: ResultDisclosureStatus;
  retake_window_closed?: boolean;
  attempts_used?: number;
  max_attempts?: number;
  attempts_remaining?: number;
  submitted_at: string;
  reviewed_at: string | null;
  final_score: number | null;
  total_max_points: number;
  final_percentage: number | null;
  passing_score: number;
  passed: boolean | null;
  skills: SkillSummary[];
}

export interface CandidatePassport {
  profile: PassportProfile;
  summary: PassportSummary;
  verified_skills: PassportVerifiedSkill[];
  self_reported_skills: PassportSelfReportedSkill[];
  assessment_history: PassportHistoryItem[];
}
