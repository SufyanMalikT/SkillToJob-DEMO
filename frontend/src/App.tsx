import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthContext';
import { GuestOnlyRoute } from './features/auth/components/GuestOnlyRoute';
import { ProtectedRoute } from './features/auth/components/ProtectedRoute';
import { RoleRoute } from './features/auth/components/RoleRoute';
import { AdminAttemptsPage } from './features/admin/pages/AdminAttemptsPage';
import { AdminEmployersPage } from './features/admin/pages/AdminEmployersPage';
import { AdminIntegrityAppealDetailPage } from './features/admin/pages/AdminIntegrityAppealDetailPage';
import { AdminIntegrityAppealsPage } from './features/admin/pages/AdminIntegrityAppealsPage';
import { AdminIntegrityDetailPage } from './features/admin/pages/AdminIntegrityDetailPage';
import { AdminIntegrityReviewsPage } from './features/admin/pages/AdminIntegrityReviewsPage';
import { AdminUsersPage } from './features/admin/pages/AdminUsersPage';
import { AdminDashboardPage } from './features/auth/pages/AdminDashboardPage';
import { CandidateDashboardPage } from './features/auth/pages/CandidateDashboardPage';
import { EmployerDashboardPage } from './features/auth/pages/EmployerDashboardPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { ProfilePage } from './features/auth/pages/ProfilePage';
import { RegisterPage } from './features/auth/pages/RegisterPage';
import { UnauthorizedPage } from './features/auth/pages/UnauthorizedPage';
import { AdminAssessmentsPage } from './features/assessments/pages/AdminAssessmentsPage';
import { AssessmentAttemptPage } from './features/assessments/pages/AssessmentAttemptPage';
import { AssessmentDetailPage } from './features/assessments/pages/AssessmentDetailPage';
import { AssessmentDiscoveryPage } from './features/assessments/pages/AssessmentDiscoveryPage';
import { CandidateProfilePage } from './features/candidate/pages/CandidateProfilePage';
import { HomePage } from './features/landing/pages/HomePage';
import { SkillPassportPage } from './features/passport/pages/SkillPassportPage';
import { TalentDiscoveryPage } from './features/employers/pages/TalentDiscoveryPage';
import { EmployerCandidatePassportPage } from './features/employers/pages/EmployerCandidatePassportPage';
import { ShortlistedCandidatesPage } from './features/employers/pages/ShortlistedCandidatesPage';
import { AdminSubmissionDetailPage } from './features/submissions/pages/AdminSubmissionDetailPage';
import { AdminSubmissionsPage } from './features/submissions/pages/AdminSubmissionsPage';
import { AdminSkillsPage } from './features/skills/pages/AdminSkillsPage';
import { ThemeProvider } from './features/theme/ThemeProvider';
import { ToastProvider } from './components/ui/Toast';
import { AppLayout } from './layouts/AppLayout';

export function AppRoutes() {
  return (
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
            <Route path="/assessments/:id/attempt/:attemptId" element={<AssessmentAttemptPage />} />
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
