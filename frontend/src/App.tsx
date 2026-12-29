import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RouteLoadingFallback } from './components/common/RouteLoadingFallback';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './features/auth/AuthContext';
import { GuestOnlyRoute } from './features/auth/components/GuestOnlyRoute';
import { ProtectedRoute } from './features/auth/components/ProtectedRoute';
import { RoleRoute } from './features/auth/components/RoleRoute';
import { HomePage } from './features/landing/pages/HomePage';
import { ThemeProvider } from './features/theme/ThemeProvider';

const AppLayout = lazy(() =>
  import('./layouts/AppLayout').then((m) => ({ default: m.AppLayout })),
);
const LoginPage = lazy(() =>
  import('./features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('./features/auth/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ProfilePage = lazy(() =>
  import('./features/auth/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const UnauthorizedPage = lazy(() =>
  import('./features/auth/pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })),
);

const CandidateDashboardPage = lazy(() =>
  import('./features/auth/pages/CandidateDashboardPage').then((m) => ({
    default: m.CandidateDashboardPage,
  })),
);
const CandidateProfilePage = lazy(() =>
  import('./features/candidate/pages/CandidateProfilePage').then((m) => ({
    default: m.CandidateProfilePage,
  })),
);
const SkillPassportPage = lazy(() =>
  import('./features/passport/pages/SkillPassportPage').then((m) => ({
    default: m.SkillPassportPage,
  })),
);
const AssessmentDiscoveryPage = lazy(() =>
  import('./features/assessments/pages/AssessmentDiscoveryPage').then((m) => ({
    default: m.AssessmentDiscoveryPage,
  })),
);
const AssessmentDetailPage = lazy(() =>
  import('./features/assessments/pages/AssessmentDetailPage').then((m) => ({
    default: m.AssessmentDetailPage,
  })),
);
const AssessmentAttemptPage = lazy(() =>
  import('./features/assessments/pages/AssessmentAttemptPage').then((m) => ({
    default: m.AssessmentAttemptPage,
  })),
);

const EmployerDashboardPage = lazy(() =>
  import('./features/auth/pages/EmployerDashboardPage').then((m) => ({
    default: m.EmployerDashboardPage,
  })),
);
const TalentDiscoveryPage = lazy(() =>
  import('./features/employers/pages/TalentDiscoveryPage').then((m) => ({
    default: m.TalentDiscoveryPage,
  })),
);
const EmployerCandidatePassportPage = lazy(() =>
  import('./features/employers/pages/EmployerCandidatePassportPage').then((m) => ({
    default: m.EmployerCandidatePassportPage,
  })),
);
const ShortlistedCandidatesPage = lazy(() =>
  import('./features/employers/pages/ShortlistedCandidatesPage').then((m) => ({
    default: m.ShortlistedCandidatesPage,
  })),
);
const EmployerCompanyProfilePage = lazy(() =>
  import('./features/employers/pages/EmployerCompanyProfilePage').then((m) => ({
    default: m.EmployerCompanyProfilePage,
  })),
);
const HiringPipelinePage = lazy(() =>
  import('./features/employers/pages/HiringPipelinePage').then((m) => ({
    default: m.HiringPipelinePage,
  })),
);

const AdminDashboardPage = lazy(() =>
  import('./features/auth/pages/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const AdminUsersPage = lazy(() =>
  import('./features/admin/pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const AdminEmployersPage = lazy(() =>
  import('./features/admin/pages/AdminEmployersPage').then((m) => ({
    default: m.AdminEmployersPage,
  })),
);
const AdminAssessmentsPage = lazy(() =>
  import('./features/assessments/pages/AdminAssessmentsPage').then((m) => ({
    default: m.AdminAssessmentsPage,
  })),
);
const AdminAttemptsPage = lazy(() =>
  import('./features/admin/pages/AdminAttemptsPage').then((m) => ({
    default: m.AdminAttemptsPage,
  })),
);
const AdminIntegrityReviewsPage = lazy(() =>
  import('./features/admin/pages/AdminIntegrityReviewsPage').then((m) => ({
    default: m.AdminIntegrityReviewsPage,
  })),
);
const AdminIntegrityDetailPage = lazy(() =>
  import('./features/admin/pages/AdminIntegrityDetailPage').then((m) => ({
    default: m.AdminIntegrityDetailPage,
  })),
);
const AdminIntegrityAppealsPage = lazy(() =>
  import('./features/admin/pages/AdminIntegrityAppealsPage').then((m) => ({
    default: m.AdminIntegrityAppealsPage,
  })),
);
const AdminIntegrityAppealDetailPage = lazy(() =>
  import('./features/admin/pages/AdminIntegrityAppealDetailPage').then((m) => ({
    default: m.AdminIntegrityAppealDetailPage,
  })),
);
const AdminSubmissionsPage = lazy(() =>
  import('./features/submissions/pages/AdminSubmissionsPage').then((m) => ({
    default: m.AdminSubmissionsPage,
  })),
);
const AdminSubmissionDetailPage = lazy(() =>
  import('./features/submissions/pages/AdminSubmissionDetailPage').then((m) => ({
    default: m.AdminSubmissionDetailPage,
  })),
);
const AdminSkillsPage = lazy(() =>
  import('./features/skills/pages/AdminSkillsPage').then((m) => ({ default: m.AdminSkillsPage })),
);

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/" element={<HomePage />} />

        <Route element={<GuestOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            <Route element={<RoleRoute allowedRoles={['CANDIDATE']} />}>
              <Route path="/candidate/dashboard" element={<CandidateDashboardPage />} />
              <Route path="/candidate/profile" element={<CandidateProfilePage />} />
              <Route path="/candidate/passport" element={<SkillPassportPage />} />
              <Route path="/assessments" element={<AssessmentDiscoveryPage />} />
              <Route path="/assessments/:id" element={<AssessmentDetailPage />} />
              <Route path="/assessments/:id/attempt" element={<AssessmentAttemptPage />} />
              <Route
                path="/assessments/:id/attempt/:attemptId"
                element={<AssessmentAttemptPage />}
              />
            </Route>

            <Route element={<RoleRoute allowedRoles={['EMPLOYER', 'ADMIN']} />}>
              <Route path="/employer/dashboard" element={<EmployerDashboardPage />} />
              <Route path="/employer/talent" element={<TalentDiscoveryPage />} />
              <Route
                path="/employer/candidates/:candidateId/passport"
                element={<EmployerCandidatePassportPage />}
              />
            </Route>

            <Route element={<RoleRoute allowedRoles={['EMPLOYER']} />}>
              <Route path="/employer/shortlist" element={<ShortlistedCandidatesPage />} />
              <Route path="/employer/pipeline" element={<HiringPipelinePage />} />
              <Route path="/employer/company" element={<EmployerCompanyProfilePage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/employers" element={<AdminEmployersPage />} />
              <Route path="/admin/assessments" element={<AdminAssessmentsPage />} />
              <Route path="/admin/attempts" element={<AdminAttemptsPage />} />
              <Route path="/admin/integrity-reviews" element={<AdminIntegrityReviewsPage />} />
              <Route
                path="/admin/integrity-reviews/:attemptId"
                element={<AdminIntegrityDetailPage />}
              />
              <Route path="/admin/integrity-appeals" element={<AdminIntegrityAppealsPage />} />
              <Route
                path="/admin/integrity-appeals/:appealId"
                element={<AdminIntegrityAppealDetailPage />}
              />
              <Route path="/admin/submissions" element={<AdminSubmissionsPage />} />
              <Route path="/admin/skills" element={<AdminSkillsPage />} />
              <Route
                path="/admin/submissions/:submissionId"
                element={<AdminSubmissionDetailPage />}
              />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
