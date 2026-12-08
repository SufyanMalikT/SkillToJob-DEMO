import { authenticatedRequest } from '../auth/authApi';
import type {
  CandidateProfile,
  CandidateProfileUpdatePayload,
  CandidateSkill,
  CandidateSkillPayload,
  Certification,
  CertificationPayload,
  Education,
  EducationPayload,
  SkillCatalogItem,
  WorkExperience,
  WorkExperiencePayload,
} from './types';

export function getCandidateProfile(): Promise<CandidateProfile> {
  return authenticatedRequest<CandidateProfile>('/v1/candidate/profile/', { method: 'GET' });
}

export function updateCandidateProfile(
  payload: CandidateProfileUpdatePayload,
): Promise<CandidateProfile> {
  return authenticatedRequest<CandidateProfile>('/v1/candidate/profile/', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function listEducations(): Promise<Education[]> {
  return authenticatedRequest<Education[]>('/v1/candidate/educations/', { method: 'GET' });
}

export function createEducation(payload: EducationPayload): Promise<Education> {
  return authenticatedRequest<Education>('/v1/candidate/educations/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateEducation(id: string, payload: EducationPayload): Promise<Education> {
  return authenticatedRequest<Education>(`/v1/candidate/educations/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteEducation(id: string): Promise<void> {
  return authenticatedDelete(`/v1/candidate/educations/${id}/`);
}

export function listExperiences(): Promise<WorkExperience[]> {
  return authenticatedRequest<WorkExperience[]>('/v1/candidate/experiences/', { method: 'GET' });
}

export function createExperience(payload: WorkExperiencePayload): Promise<WorkExperience> {
  return authenticatedRequest<WorkExperience>('/v1/candidate/experiences/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateExperience(
  id: string,
  payload: WorkExperiencePayload,
): Promise<WorkExperience> {
  return authenticatedRequest<WorkExperience>(`/v1/candidate/experiences/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteExperience(id: string): Promise<void> {
  return authenticatedDelete(`/v1/candidate/experiences/${id}/`);
}

export function listSkillCatalog(): Promise<SkillCatalogItem[]> {
  return authenticatedRequest<SkillCatalogItem[]>('/v1/skills/', { method: 'GET' });
}

export function createCatalogSkill(payload: {
  name: string;
  category: string;
  description?: string;
}): Promise<SkillCatalogItem> {
  return authenticatedRequest<SkillCatalogItem>('/v1/skills/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listCandidateSkills(): Promise<CandidateSkill[]> {
  return authenticatedRequest<CandidateSkill[]>('/v1/candidate/skills/', { method: 'GET' });
}

export function createCandidateSkill(payload: CandidateSkillPayload): Promise<CandidateSkill> {
  return authenticatedRequest<CandidateSkill>('/v1/candidate/skills/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteCandidateSkill(id: string): Promise<void> {
  return authenticatedDelete(`/v1/candidate/skills/${id}/`);
}

export function listCertifications(): Promise<Certification[]> {
  return authenticatedRequest<Certification[]>('/v1/candidate/certifications/', {
    method: 'GET',
  });
}

export function createCertification(payload: CertificationPayload): Promise<Certification> {
  return authenticatedRequest<Certification>('/v1/candidate/certifications/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCertification(
  id: string,
  payload: CertificationPayload,
): Promise<Certification> {
  return authenticatedRequest<Certification>(`/v1/candidate/certifications/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteCertification(id: string): Promise<void> {
  return authenticatedDelete(`/v1/candidate/certifications/${id}/`);
}

async function authenticatedDelete(path: string): Promise<void> {
  await authenticatedRequest<null>(path, { method: 'DELETE' });
}
