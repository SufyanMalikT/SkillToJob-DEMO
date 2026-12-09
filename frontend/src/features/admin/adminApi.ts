import { authenticatedRequest } from '../auth/authApi';
import type {
  AdminAttemptDetailResponse,
  AdminAttemptIntegrityDetailResponse,
  AdminAttemptsListResponse,
  AdminEmployerShortlistResponse,
  AdminAppealDecisionPayload,
  AdminAppealDecisionResponse,
  AdminIntegrityAppealDetailResponse,
  AdminIntegrityAppealListResponse,
  AdminIntegrityDecisionPayload,
  AdminIntegrityDecisionResponse,
  AdminIntegrityReviewListResponse,
  AdminOverviewResponse,
  AdminUserDetail,
  AdminUserListResponse,
  ListAdminAttemptsParams,
  ListAdminEmployerShortlistParams,
  ListAdminIntegrityAppealsParams,
  ListAdminIntegrityReviewsParams,
  ListAdminUsersParams,
} from './types';

export async function getAdminOverview(): Promise<AdminOverviewResponse> {
  return authenticatedRequest<AdminOverviewResponse>('/v1/admin/overview/', {
    method: 'GET',
  });
}

export async function listAdminUsers(
  params: ListAdminUsersParams = {},
): Promise<AdminUserListResponse> {
  const query = new URLSearchParams();

  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.role) {
    query.set('role', params.role);
  }
  if (params.is_active === 'true' || params.is_active === 'false') {
    query.set('is_active', params.is_active);
  }
  if (params.page && params.page > 0) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    query.set('page_size', String(params.page_size));
  }

  const queryString = query.toString();
  const path = queryString ? `/v1/admin/users/?${queryString}` : '/v1/admin/users/';

  return authenticatedRequest<AdminUserListResponse>(path, {
    method: 'GET',
  });
}

export async function getAdminUser(userId: string): Promise<AdminUserDetail> {
  return authenticatedRequest<AdminUserDetail>(`/v1/admin/users/${encodeURIComponent(userId)}/`, {
    method: 'GET',
  });
}

export async function updateAdminUserStatus(
  userId: string,
  isActive: boolean,
): Promise<AdminUserDetail> {
  return authenticatedRequest<AdminUserDetail>(`/v1/admin/users/${encodeURIComponent(userId)}/`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive }),
  });
}

export async function getAdminEmployerShortlist(
  employerId: string,
  params: ListAdminEmployerShortlistParams = {},
): Promise<AdminEmployerShortlistResponse> {
  const query = new URLSearchParams();
  if (params.page && params.page > 0) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    query.set('page_size', String(params.page_size));
  }
  const queryString = query.toString();
  const path = queryString
    ? `/v1/admin/employers/${encodeURIComponent(employerId)}/shortlist/?${queryString}`
    : `/v1/admin/employers/${encodeURIComponent(employerId)}/shortlist/`;

  return authenticatedRequest<AdminEmployerShortlistResponse>(path, {
    method: 'GET',
  });
}

export async function listAdminAttempts(
  params: ListAdminAttemptsParams = {},
): Promise<AdminAttemptsListResponse> {
  const query = new URLSearchParams();
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.assessment_id?.trim()) {
    query.set('assessment_id', params.assessment_id.trim());
  }
  if (params.candidate_id?.trim()) {
    query.set('candidate_id', params.candidate_id.trim());
  }
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.page && params.page > 0) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    query.set('page_size', String(params.page_size));
  }

  const queryString = query.toString();
  const path = queryString ? `/v1/admin/attempts/?${queryString}` : '/v1/admin/attempts/';

  return authenticatedRequest<AdminAttemptsListResponse>(path, {
    method: 'GET',
  });
}

export async function getAdminAttempt(attemptId: string): Promise<AdminAttemptDetailResponse> {
  return authenticatedRequest<AdminAttemptDetailResponse>(
    `/v1/admin/attempts/${encodeURIComponent(attemptId)}/`,
    {
      method: 'GET',
    },
  );
}

export async function listAdminIntegrityReviews(
  params: ListAdminIntegrityReviewsParams = {},
): Promise<AdminIntegrityReviewListResponse> {
  const query = new URLSearchParams();
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.assessment_id?.trim()) {
    query.set('assessment_id', params.assessment_id.trim());
  }
  if (params.camera_policy) {
    query.set('camera_policy', params.camera_policy);
  }
  if (params.signal_category) {
    query.set('signal_category', params.signal_category);
  }
  if (params.event_type) {
    query.set('event_type', params.event_type);
  }
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.page && params.page > 0) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    query.set('page_size', String(params.page_size));
  }

  const queryString = query.toString();
  const path = queryString
    ? `/v1/admin/integrity-reviews/?${queryString}`
    : '/v1/admin/integrity-reviews/';

  return authenticatedRequest<AdminIntegrityReviewListResponse>(path, {
    method: 'GET',
  });
}

export async function getAdminAttemptIntegrity(
  attemptId: string,
): Promise<AdminAttemptIntegrityDetailResponse> {
  return authenticatedRequest<AdminAttemptIntegrityDetailResponse>(
    `/v1/admin/attempts/${encodeURIComponent(attemptId)}/integrity/`,
    {
      method: 'GET',
    },
  );
}

export async function submitAdminIntegrityDecision(
  attemptId: string,
  payload: AdminIntegrityDecisionPayload,
): Promise<AdminIntegrityDecisionResponse> {
  return authenticatedRequest<AdminIntegrityDecisionResponse>(
    `/v1/admin/integrity-reviews/${encodeURIComponent(attemptId)}/decision/`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function listAdminIntegrityAppeals(
  params: ListAdminIntegrityAppealsParams = {},
): Promise<AdminIntegrityAppealListResponse> {
  const query = new URLSearchParams();
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.original_decision_status) {
    query.set('original_decision_status', params.original_decision_status);
  }
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.page && params.page > 0) {
    query.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    query.set('page_size', String(params.page_size));
  }

  const queryString = query.toString();
  const path = queryString
    ? `/v1/admin/integrity-appeals/?${queryString}`
    : '/v1/admin/integrity-appeals/';

  return authenticatedRequest<AdminIntegrityAppealListResponse>(path, {
    method: 'GET',
  });
}

export async function getAdminIntegrityAppeal(
  appealId: string,
): Promise<AdminIntegrityAppealDetailResponse> {
  return authenticatedRequest<AdminIntegrityAppealDetailResponse>(
    `/v1/admin/integrity-appeals/${encodeURIComponent(appealId)}/`,
    {
      method: 'GET',
    },
  );
}

export async function submitAdminAppealDecision(
  appealId: string,
  payload: AdminAppealDecisionPayload,
): Promise<AdminAppealDecisionResponse> {
  return authenticatedRequest<AdminAppealDecisionResponse>(
    `/v1/admin/integrity-appeals/${encodeURIComponent(appealId)}/decision/`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

