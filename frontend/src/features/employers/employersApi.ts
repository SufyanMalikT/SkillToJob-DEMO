import { authenticatedRequest } from '../auth/authApi';
import type {
  EmployerCandidateSearchFilters,
  EmployerCandidateSearchResponse,
  EmployerCandidatePassport,
  EmployerCompanyProfile,
  EmployerCompanyProfilePayload,
  EmployerDashboardSummary,
  EmployerShortlistMutationResponse,
  EmployerShortlistResponse,
  EmployerPipelineRecord,
  EmployerPipelineSearchResponse,
  EmployerPipelineAuditResponse,
  EmployerRecruiterNoteRecord,
  EmployerRecruiterNoteResponse,
} from './types';

function buildEmployerQueryString(filters: EmployerCandidateSearchFilters = {}): string {
  const query = new URLSearchParams();
  if (filters.q?.trim()) {
    query.set('q', filters.q.trim());
  }
  if (filters.skills?.trim()) {
    query.set('skills', filters.skills.trim());
  }
  if (filters.skill_match) {
    query.set('skill_match', filters.skill_match);
  }
  if (filters.availability) {
    query.set('availability', filters.availability);
  }
  if (filters.min_experience !== undefined && filters.min_experience !== '') {
    query.set('min_experience', String(filters.min_experience));
  }
  if (filters.difficulty) {
    query.set('difficulty', filters.difficulty);
  }
  if (filters.verified_only) {
    query.set('verified_only', 'true');
  }
  if (filters.sort && filters.sort !== 'verified_skills') {
    query.set('sort', filters.sort);
  }
  if (filters.page && filters.page > 1) {
    query.set('page', String(filters.page));
  }
  if (filters.page_size && filters.page_size !== 10) {
    query.set('page_size', String(filters.page_size));
  }

  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export function getEmployerCompanyProfile(): Promise<EmployerCompanyProfile> {
  return authenticatedRequest<EmployerCompanyProfile>('/v1/employer/profile/', {
    method: 'GET',
  });
}

export function saveEmployerCompanyProfile(
  payload: EmployerCompanyProfilePayload,
): Promise<EmployerCompanyProfile> {
  return authenticatedRequest<EmployerCompanyProfile>('/v1/employer/profile/', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function getEmployerDashboard(): Promise<EmployerDashboardSummary> {
  return authenticatedRequest<EmployerDashboardSummary>('/v1/employer/dashboard/', {
    method: 'GET',
  });
}

export function getEmployerCandidates(
  filters: EmployerCandidateSearchFilters = {},
): Promise<EmployerCandidateSearchResponse> {
  const queryStr = buildEmployerQueryString(filters);
  return authenticatedRequest<EmployerCandidateSearchResponse>(
    `/v1/employer/candidates/${queryStr}`,
    { method: 'GET' },
  );
}

export function getEmployerCandidatePassport(
  candidateId: string,
): Promise<EmployerCandidatePassport> {
  return authenticatedRequest<EmployerCandidatePassport>(
    `/v1/employer/candidates/${encodeURIComponent(candidateId)}/passport/`,
    { method: 'GET' },
  );
}

export function getShortlistedCandidates(
  params: { page?: number; page_size?: number } = {},
): Promise<EmployerShortlistResponse> {
  const query = new URLSearchParams();
  if (params.page && params.page > 1) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size !== 10) {
    query.set('page_size', String(params.page_size));
  }
  const serialized = query.toString();
  const queryStr = serialized ? `?${serialized}` : '';

  return authenticatedRequest<EmployerShortlistResponse>(
    `/v1/employer/shortlist/${queryStr}`,
    { method: 'GET' },
  );
}

export function addCandidateToShortlist(
  candidateId: string,
): Promise<EmployerShortlistMutationResponse> {
  return authenticatedRequest<EmployerShortlistMutationResponse>(
    `/v1/employer/shortlist/${encodeURIComponent(candidateId)}/`,
    { method: 'POST' },
  );
}

export function removeCandidateFromShortlist(candidateId: string): Promise<void> {
  return authenticatedRequest<void>(
    `/v1/employer/shortlist/${encodeURIComponent(candidateId)}/`,
    { method: 'DELETE' },
  );
}

export function getEmployerPipeline(
  params: { stage?: string; q?: string; page?: number; page_size?: number } = {},
): Promise<EmployerPipelineSearchResponse> {
  const query = new URLSearchParams();
  if (params.stage) {
    query.set('stage', params.stage);
  }
  if (params.q?.trim()) {
    query.set('q', params.q.trim());
  }
  if (params.page && params.page > 1) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size !== 10) {
    query.set('page_size', String(params.page_size));
  }
  const serialized = query.toString();
  const queryStr = serialized ? `?${serialized}` : '';

  return authenticatedRequest<EmployerPipelineSearchResponse>(
    `/v1/employer/pipeline/${queryStr}`,
    { method: 'GET' },
  );
}

export function getEmployerPipelineDetail(candidateId: string): Promise<EmployerPipelineRecord> {
  return authenticatedRequest<EmployerPipelineRecord>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/`,
    { method: 'GET' },
  );
}

export function updateCandidateStage(
  candidateId: string,
  payload: { stage: string; decision_reason?: string },
): Promise<EmployerPipelineRecord> {
  return authenticatedRequest<EmployerPipelineRecord>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/stage/`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function getPipelineHistory(candidateId: string): Promise<EmployerPipelineAuditResponse> {
  return authenticatedRequest<EmployerPipelineAuditResponse>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/history/`,
    { method: 'GET' },
  );
}

export function getRecruiterNotes(candidateId: string): Promise<EmployerRecruiterNoteResponse> {
  return authenticatedRequest<EmployerRecruiterNoteResponse>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/notes/`,
    { method: 'GET' },
  );
}

export function createRecruiterNote(
  candidateId: string,
  content: string,
): Promise<EmployerRecruiterNoteRecord> {
  return authenticatedRequest<EmployerRecruiterNoteRecord>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/notes/`,
    {
      method: 'POST',
      body: JSON.stringify({ content }),
    },
  );
}

export function updateRecruiterNote(
  candidateId: string,
  noteId: string,
  content: string,
): Promise<EmployerRecruiterNoteRecord> {
  return authenticatedRequest<EmployerRecruiterNoteRecord>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/notes/${encodeURIComponent(noteId)}/`,
    {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    },
  );
}

export function deleteRecruiterNote(candidateId: string, noteId: string): Promise<void> {
  return authenticatedRequest<void>(
    `/v1/employer/pipeline/${encodeURIComponent(candidateId)}/notes/${encodeURIComponent(noteId)}/`,
    { method: 'DELETE' },
  );
}

