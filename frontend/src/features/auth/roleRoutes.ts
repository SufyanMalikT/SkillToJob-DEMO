import type { UserRole } from './types';

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'CANDIDATE':
      return '/candidate/dashboard';
    case 'EMPLOYER':
      return '/employer/dashboard';
    case 'ADMIN':
      return '/admin/dashboard';
  }
}
