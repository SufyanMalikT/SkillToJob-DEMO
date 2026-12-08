import type { PaginatedResponse } from '../assessments/types';
import { authenticatedRequest } from '../auth/authApi';
import type {
  AdminSubmissionDetail,
  AdminSubmissionFilterParams,
  AdminSubmissionSummary,
  EvaluateSubmissionPayload,
} from './types';

function buildQuery(params: AdminSubmissionFilterParams = {}): string {
  const query = new URLSearchParams();
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.page && params.page > 1) {
    query.set('page', String(params.page));
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export function listAdminSubmissions(
  params: AdminSubmissionFilterParams = {},
): Promise<PaginatedResponse<AdminSubmissionSummary>> {
  return authenticatedRequest<PaginatedResponse<AdminSubmissionSummary>>(
    `/v1/admin/submissions/${buildQuery(params)}`,
    { method: 'GET' },
  );
}

export function getAdminSubmission(submissionId: string): Promise<AdminSubmissionDetail> {
  return authenticatedRequest<AdminSubmissionDetail>(`/v1/admin/submissions/${submissionId}/`, {
    method: 'GET',
  });
}

export function evaluateAdminSubmission(
  submissionId: string,
  payload: EvaluateSubmissionPayload,
): Promise<AdminSubmissionDetail> {
  return authenticatedRequest<AdminSubmissionDetail>(
    `/v1/admin/submissions/${submissionId}/evaluate/`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
