export interface SkillUsageSummary {
  assessment_count: number;
  candidate_skill_count: number;
  evidence_count: number;
  submission_count: number;
  total_references: number;
  can_delete: boolean;
}

export interface AdminSkillRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  created_at: string;
  updated_at: string;
  usage: SkillUsageSummary;
}

export interface AdminSkillPayload {
  name: string;
  category: string;
  description?: string;
}

export interface AdminSkillListResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  results: AdminSkillRecord[];
}

export interface AdminSkillFilterParams {
  search?: string;
  category?: string;
  page?: number;
  page_size?: number;
}
