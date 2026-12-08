import { authenticatedRequest } from '../auth/authApi';
import type { CandidatePassport } from './types';

export function getCandidatePassport(): Promise<CandidatePassport> {
  return authenticatedRequest<CandidatePassport>('/v1/candidate/passport/', {
    method: 'GET',
  });
}
