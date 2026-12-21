import { authenticatedRequest } from '../auth/authApi';
import type {
  AdminAssessmentDetail,
  AdminAssessmentPayload,
  AdminAssessmentSummary,
  AdminCriterionPayload,
  AdminTask,
  AdminTaskPayload,
  AssessmentAttempt,
  AssessmentFilterParams,
  AssessmentSubmission,
  AttemptResponse,
  CandidateAssessmentDetail,
  CandidateAssessmentSummary,
  CandidateIntegrityAppealState,
  CandidateIntegrityReview,
  CandidateTask,
  EvaluationCriterion,
  IntegrityEventResponse,
  PaginatedResponse,
  RecordIntegrityEventPayload,
  SaveAttemptResponsePayload,
} from './types';

function buildQueryString(params: AssessmentFilterParams = {}): string {
  const query = new URLSearchParams();
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.skill?.trim()) {
    query.set('skill', params.skill.trim());
  }
  if (params.difficulty) {
    query.set('difficulty', params.difficulty);
  }
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.page && params.page > 1) {
    query.set('page', String(params.page));
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export function listCandidateAssessments(
  params: AssessmentFilterParams = {},
): Promise<PaginatedResponse<CandidateAssessmentSummary>> {
  return authenticatedRequest<PaginatedResponse<CandidateAssessmentSummary>>(
    `/v1/assessments/${buildQueryString(params)}`,
    { method: 'GET' },
  );
}

export function getCandidateAssessment(id: string): Promise<CandidateAssessmentDetail> {
  return authenticatedRequest<CandidateAssessmentDetail>(`/v1/assessments/${id}/`, {
    method: 'GET',
  });
}

export function startAssessmentAttempt(
  assessmentId: string,
  options?: { camera_ready?: boolean },
): Promise<AssessmentAttempt> {
  return authenticatedRequest<AssessmentAttempt>(`/v1/assessments/${assessmentId}/start/`, {
    method: 'POST',
    ...(options?.camera_ready !== undefined
      ? { body: JSON.stringify({ camera_ready: options.camera_ready }) }
      : {}),
  });
}

export function listCandidateAttempts(assessmentId?: string): Promise<AssessmentAttempt[]> {
  const query = assessmentId ? `?assessment=${encodeURIComponent(assessmentId)}` : '';
  return authenticatedRequest<AssessmentAttempt[]>(`/v1/attempts/${query}`, {
    method: 'GET',
  });
}

export function getCandidateAttempt(attemptId: string): Promise<AssessmentAttempt> {
  return authenticatedRequest<AssessmentAttempt>(`/v1/attempts/${attemptId}/`, {
    method: 'GET',
  });
}

export function getAttemptTasks(attemptId: string): Promise<CandidateTask[]> {
  return authenticatedRequest<CandidateTask[]>(`/v1/attempts/${attemptId}/tasks/`, {
    method: 'GET',
  });
}

export function saveAttemptResponse(
  attemptId: string,
  payload: SaveAttemptResponsePayload,
): Promise<AttemptResponse> {
  return authenticatedRequest<AttemptResponse>(`/v1/attempts/${attemptId}/responses/`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function submitAssessmentAttempt(attemptId: string): Promise<AssessmentSubmission> {
  return authenticatedRequest<AssessmentSubmission>(`/v1/attempts/${attemptId}/submit/`, {
    method: 'POST',
  });
}

const MAX_KEEPALIVE_BODY_BYTES = 4096;

export function recordAttemptIntegrityEvent(
  attemptId: string,
  payload: RecordIntegrityEventPayload,
): Promise<IntegrityEventResponse> {
  const body = JSON.stringify(payload);
  const bodyBytes =
    typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(body).byteLength : body.length;

  return authenticatedRequest<IntegrityEventResponse>(
    `/v1/attempts/${attemptId}/integrity-events/`,
    {
      method: 'POST',
      body,
      keepalive: bodyBytes <= MAX_KEEPALIVE_BODY_BYTES,
    },
  );
}

export function getCandidateAttemptIntegrityReview(
  attemptId: string,
): Promise<CandidateIntegrityReview> {
  return authenticatedRequest<CandidateIntegrityReview>(
    `/v1/candidate/attempts/${encodeURIComponent(attemptId)}/integrity-review/`,
    { method: 'GET' },
  );
}

export function getCandidateAttemptAppeal(
  attemptId: string,
): Promise<CandidateIntegrityAppealState> {
  return authenticatedRequest<CandidateIntegrityAppealState>(
    `/v1/candidate/attempts/${encodeURIComponent(attemptId)}/integrity-review/appeal/`,
    { method: 'GET' },
  );
}

export function submitCandidateAttemptAppeal(
  attemptId: string,
  explanation: string,
): Promise<CandidateIntegrityAppealState> {
  return authenticatedRequest<CandidateIntegrityAppealState>(
    `/v1/candidate/attempts/${encodeURIComponent(attemptId)}/integrity-review/appeal/`,
    {
      method: 'POST',
      body: JSON.stringify({ explanation }),
    },
  );
}

export function listAdminAssessments(
  params: AssessmentFilterParams = {},
): Promise<PaginatedResponse<AdminAssessmentSummary>> {
  return authenticatedRequest<PaginatedResponse<AdminAssessmentSummary>>(
    `/v1/admin/assessments/${buildQueryString(params)}`,
    { method: 'GET' },
  );
}

export function getAdminAssessment(id: string): Promise<AdminAssessmentDetail> {
  return authenticatedRequest<AdminAssessmentDetail>(`/v1/admin/assessments/${id}/`, {
    method: 'GET',
  });
}

export function createAdminAssessment(
  payload: AdminAssessmentPayload,
): Promise<AdminAssessmentSummary> {
  return authenticatedRequest<AdminAssessmentSummary>('/v1/admin/assessments/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminAssessment(
  id: string,
  payload: Partial<AdminAssessmentPayload>,
): Promise<AdminAssessmentDetail> {
  return authenticatedRequest<AdminAssessmentDetail>(`/v1/admin/assessments/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminAssessment(id: string): Promise<void> {
  await authenticatedRequest<null>(`/v1/admin/assessments/${id}/`, { method: 'DELETE' });
}

export function publishAdminAssessment(id: string): Promise<AdminAssessmentDetail> {
  return authenticatedRequest<AdminAssessmentDetail>(`/v1/admin/assessments/${id}/publish/`, {
    method: 'POST',
  });
}

export function archiveAdminAssessment(id: string): Promise<AdminAssessmentDetail> {
  return authenticatedRequest<AdminAssessmentDetail>(`/v1/admin/assessments/${id}/archive/`, {
    method: 'POST',
  });
}

export function createAdminTask(
  assessmentId: string,
  payload: AdminTaskPayload,
): Promise<AdminTask> {
  return authenticatedRequest<AdminTask>(`/v1/admin/assessments/${assessmentId}/tasks/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminTask(
  assessmentId: string,
  taskId: string,
  payload: Partial<AdminTaskPayload>,
): Promise<AdminTask> {
  return authenticatedRequest<AdminTask>(`/v1/admin/assessments/${assessmentId}/tasks/${taskId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminTask(assessmentId: string, taskId: string): Promise<void> {
  await authenticatedRequest<null>(`/v1/admin/assessments/${assessmentId}/tasks/${taskId}/`, {
    method: 'DELETE',
  });
}

export function createAdminCriterion(
  assessmentId: string,
  taskId: string,
  payload: AdminCriterionPayload,
): Promise<EvaluationCriterion> {
  return authenticatedRequest<EvaluationCriterion>(
    `/v1/admin/assessments/${assessmentId}/tasks/${taskId}/criteria/`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteAdminCriterion(
  assessmentId: string,
  taskId: string,
  criterionId: string,
): Promise<void> {
  await authenticatedRequest<null>(
    `/v1/admin/assessments/${assessmentId}/tasks/${taskId}/criteria/${criterionId}/`,
    { method: 'DELETE' },
  );
}
