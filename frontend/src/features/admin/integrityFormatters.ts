import type { BadgeVariant } from '../../components/ui/Badge';
import type { IntegrityReviewStatus } from './types';

export function formatIntegrityReviewStatusLabel(status: IntegrityReviewStatus | null): string {
  switch (status) {
    case 'PENDING':
      return 'Pending review';
    case 'UNDER_REVIEW':
      return 'Under review';
    case 'CLEARED':
      return 'Cleared';
    case 'WARNING_ISSUED':
      return 'Warning issued';
    case 'VIOLATION_CONFIRMED':
      return 'Violation confirmed';
    default:
      return 'Not flagged';
  }
}

export function getIntegrityReviewStatusBadgeVariant(
  status: IntegrityReviewStatus | null,
): BadgeVariant {
  switch (status) {
    case 'PENDING':
      return 'self-reported';
    case 'UNDER_REVIEW':
      return 'evidence';
    case 'CLEARED':
      return 'verified';
    case 'WARNING_ISSUED':
      return 'accent';
    case 'VIOLATION_CONFIRMED':
      return 'danger';
    default:
      return 'neutral';
  }
}
