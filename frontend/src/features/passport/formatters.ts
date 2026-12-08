import type { AvailabilityStatus, ProfileVisibility, SkillProficiency } from '../candidate/types';
import type { EvidenceVerificationSource } from './types';

export function formatPassportDate(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function safeExternalHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export const visibilityLabels: Record<ProfileVisibility, string> = {
  PUBLIC: 'Public',
  EMPLOYERS_ONLY: 'Employers Only',
  PRIVATE: 'Private',
};

export const availabilityLabels: Record<AvailabilityStatus, string> = {
  OPEN_TO_OPPORTUNITIES: 'Open to Opportunities',
  ACTIVELY_LOOKING: 'Actively Looking',
  NOT_AVAILABLE: 'Not Available',
};

export const proficiencyLabels: Record<SkillProficiency, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  EXPERT: 'Expert',
};

export const verificationSourceLabels: Record<EvidenceVerificationSource, string> = {
  AUTO_GRADED: 'Auto-Graded',
  ADMIN_EVALUATED: 'Admin Evaluated',
};
