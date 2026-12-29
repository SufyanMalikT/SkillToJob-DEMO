import type { AssessmentDifficulty } from '../assessments/types';
import type { AvailabilityStatus, ProfileVisibility, SkillProficiency } from '../candidate/types';
import type { EvidenceVerificationSource, PassportSkillMeta, PassportSelfReportedInfo } from '../passport/types';

export type { AssessmentDifficulty, AvailabilityStatus, ProfileVisibility, SkillProficiency };

export type EmployerDiscoverySort =
  | 'verified_skills'
  | 'evidence_count'
  | 'recent_verified'
  | 'experience'
  | 'best_score';

export interface EmployerCandidateSearchFilters {
  q?: string;
  skills?: string;
  skill_match?: 'all' | 'any';
  availability?: AvailabilityStatus | '';
  min_experience?: number | '';
  difficulty?: AssessmentDifficulty | '';
  verified_only?: boolean;
  sort?: EmployerDiscoverySort;
  page?: number;
  page_size?: number;
}

export interface EmployerCompanyProfile {
  id: string | null;
  employer_id: string;
  company_name: string;
  website_url: string;
  industry: string;
  company_size: string;
  location: string;
  description: string;
  created_at: string | null;
  updated_at: string | null;
  has_profile: boolean;
  company_profile_completed: boolean;
  company_profile_completion_percentage: number;
}

export interface EmployerCompanyProfilePayload {
  company_name: string;
  website_url: string;
  industry: string;
  company_size: string;
  location: string;
  description: string;
}

export interface EmployerDashboardSummary {
  company_profile_completed: boolean;
  company_profile_completion_percentage: number;
  has_company_profile: boolean;
  company_name: string;
  shortlist_count: number;
  available_verified_candidate_count: number;
  pipeline_count: number;
  active_pipeline_count: number;
  hired_count: number;
  rejected_count: number;
}

export type HiringStage =
  | 'SHORTLISTED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFER'
  | 'HIRED'
  | 'REJECTED';

export type HiringDecision = null | 'HIRED' | 'REJECTED';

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
  candidate_summary?: EmployerCandidate;
  notes_count?: number;
  is_shortlisted?: boolean;
}

export interface EmployerPipelineSearchResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: EmployerPipelineRecord[];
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

export interface EmployerPipelineAuditResponse {
  count: number;
  results: EmployerPipelineAuditRecord[];
}

export interface EmployerRecruiterNoteRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface EmployerRecruiterNoteResponse {
  count: number;
  results: EmployerRecruiterNoteRecord[];
}


export interface EmployerVerifiedSkillSummary {
  id: string;
  name: string;
  category: string;
  evidence_count: number;
  best_percentage: number;
  latest_verified_at: string;
}

export interface EmployerCandidate {
  id: string;
  profile_id: string;
  first_name: string;
  last_name: string;
  headline: string;
  location: string;
  availability_status: AvailabilityStatus;
  years_of_experience: number | null;
  verified_skills_count: number;
  total_evidence_count: number;
  verified_skills: EmployerVerifiedSkillSummary[];
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  is_shortlisted: boolean;
}

export interface EmployerCandidateSearchResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: EmployerCandidate[];
}

export interface EmployerShortlistMutationResponse {
  id: string;
  candidate_id: string;
  profile_id: string;
  created_at: string;
}

export interface EmployerShortlistCandidate extends EmployerCandidate {
  is_shortlisted: true;
  shortlisted_at: string;
}

export interface EmployerShortlistResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: EmployerShortlistCandidate[];
}

export interface EmployerPassportProfile {
  id: string;
  candidate_id: string;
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

export interface EmployerPassportSummary {
  total_skills: number;
  verified_skills_count: number;
  self_reported_only_count: number;
  total_evidence_count: number;
  passed_assessments_count: number;
}

export interface EmployerVerifiedSkillEvidence {
  id: string;
  skill_id: string;
  assessment_id: string;
  assessment_title: string;
  assessment_difficulty: AssessmentDifficulty;
  verification_source: EvidenceVerificationSource;
  final_score: number;
  total_max_points: number;
  final_percentage: number;
  passing_score: number;
  submitted_at: string;
  verified_at: string;
}

export interface EmployerVerifiedSkill {
  skill: PassportSkillMeta;
  verification_status: 'VERIFIED';
  self_reported: PassportSelfReportedInfo | null;
  evidence_count: number;
  latest_verified_at: string;
  best_percentage: number;
  evidence: EmployerVerifiedSkillEvidence[];
}

export interface EmployerSelfReportedSkill {
  id: string;
  skill: PassportSkillMeta;
  verification_status: 'SELF_REPORTED';
  proficiency_level: SkillProficiency;
  years_of_experience: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployerEducation {
  id: string;
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  is_ongoing: boolean;
  description: string;
}

export interface EmployerWorkExperience {
  id: string;
  company: string;
  position: string;
  employment_type: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
}

export interface EmployerCertification {
  id: string;
  name: string;
  issuing_organization: string;
  issue_date: string;
  expiration_date: string | null;
  credential_url: string;
}

export interface EmployerCandidatePassport {
  profile: EmployerPassportProfile;
  summary: EmployerPassportSummary;
  verified_skills: EmployerVerifiedSkill[];
  self_reported_skills: EmployerSelfReportedSkill[];
  educations: EmployerEducation[];
  experiences: EmployerWorkExperience[];
  certifications: EmployerCertification[];
  is_shortlisted?: boolean;
}
