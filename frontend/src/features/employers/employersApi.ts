import { authenticatedRequest } from '../auth/authApi';
import type {
  EmployerCandidateSearchFilters,
  EmployerCandidateSearchResponse,
  EmployerCandidatePassport,
  EmployerShortlistMutationResponse,
  EmployerShortlistResponse,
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
  if (filters.page && filters.page > 1) {
    query.set('page', String(filters.page));
  }
  if (filters.page_size && filters.page_size !== 10) {
    query.set('page_size', String(filters.page_size));
  }

  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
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
