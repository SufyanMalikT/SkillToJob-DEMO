import { authenticatedRequest } from '../auth/authApi';
import type {
  AdminSkillFilterParams,
  AdminSkillListResponse,
  AdminSkillPayload,
  AdminSkillRecord,
} from './types';

function buildQuery(params: AdminSkillFilterParams = {}): string {
  const query = new URLSearchParams();
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.category?.trim()) {
    query.set('category', params.category.trim());
  }
  if (params.page && params.page > 1) {
    query.set('page', String(params.page));
  }
  if (params.page_size) {
    query.set('page_size', String(params.page_size));
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export function listAdminSkills(
  params: AdminSkillFilterParams = {},
): Promise<AdminSkillListResponse> {
  return authenticatedRequest<AdminSkillListResponse>(
    `/v1/admin/skills/${buildQuery(params)}`,
    { method: 'GET' },
  );
}

export function createAdminSkill(payload: AdminSkillPayload): Promise<AdminSkillRecord> {
  return authenticatedRequest<AdminSkillRecord>('/v1/admin/skills/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminSkill(
  id: string,
  payload: Partial<AdminSkillPayload>,
): Promise<AdminSkillRecord> {
  return authenticatedRequest<AdminSkillRecord>(`/v1/admin/skills/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminSkill(id: string): Promise<void> {
  await authenticatedRequest<null>(`/v1/admin/skills/${id}/`, { method: 'DELETE' });
}
