export type ProfileVisibility = 'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE';
export type AvailabilityStatus = 'OPEN_TO_OPPORTUNITIES' | 'ACTIVELY_LOOKING' | 'NOT_AVAILABLE';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE';
export type SkillProficiency = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

export interface CandidateProfile {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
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

export interface CandidateProfileUpdatePayload {
  headline?: string;
  bio?: string;
  location?: string;
  visibility?: ProfileVisibility;
  years_of_experience?: number | null;
  availability_status?: AvailabilityStatus;
  github_url?: string;
  linkedin_url?: string;
  portfolio_url?: string;
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  is_ongoing: boolean;
  description: string;
}

export interface EducationPayload {
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  is_ongoing: boolean;
  description: string;
}

export interface WorkExperience {
  id: string;
  company: string;
  position: string;
  employment_type: EmploymentType;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
}

export interface WorkExperiencePayload {
  company: string;
  position: string;
  employment_type: EmploymentType;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
}

export interface SkillCatalogItem {
  id: string;
  name: string;
  category: string;
  description: string;
}

export interface CandidateSkill {
  id: string;
  skill: SkillCatalogItem;
  proficiency_level: SkillProficiency;
  years_of_experience: string | null;
  is_verified: boolean;
}

export interface CandidateSkillPayload {
  skill_id: string;
  proficiency_level: SkillProficiency;
  years_of_experience: number | null;
}

export interface Certification {
  id: string;
  name: string;
  issuing_organization: string;
  issue_date: string;
  expiration_date: string | null;
  credential_url: string;
}

export interface CertificationPayload {
  name: string;
  issuing_organization: string;
  issue_date: string;
  expiration_date: string | null;
  credential_url: string;
}
