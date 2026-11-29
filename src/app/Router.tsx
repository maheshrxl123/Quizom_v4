import { Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth, RequireOnboarding, RequireAdmin } from '@/app/AuthContext';
import { AppShell, AdminShell } from '@/components/AppShell';

// Auth
import { LoginPage, RegisterPage, VerifyEmailPage, ForgotPasswordPage, ResetPasswordPage, OnboardingPage } from '@/modules/auth/AuthPages';

// Student
import { HomePage } from '@/modules/home/HomePage';
import { PracticePage } from '@/modules/practice/PracticePages';
import { TestHubPage, CbtInstructionsPage, CbtRunnerPage, AttemptResultPage, AttemptSolutionsPage } from '@/modules/cbt/CbtPages';
import { MistakeVaultPage, BookmarksPage, AnalyticsPage, ReviseHubPage } from '@/modules/mistakes/RevisePages';
import { ProfilePage, SettingsPrivacyPage, LegalPage } from '@/modules/profile/ProfilePages';

// Admin
import { AdminDashboard } from '@/modules/admin/AdminDashboard';
import { TaxonomyPage } from '@/modules/admin/TaxonomyPage';
import { ExamPacksPage } from '@/modules/admin/ExamPacksPage';
import { QuestionBankPage } from '@/modules/admin/QuestionBankPage';
import { ReviewPage } from '@/modules/admin/ReviewPage';
import { TestBuilderPage } from '@/modules/admin/TestBuilderPage';
import { BulkImportPage } from '@/modules/admin/BulkImportPage';
import { StudentsPage } from '@/modules/admin/StudentsPage';
import { AdminsPage } from '@/modules/admin/AdminsPage';
import { ModulesPage } from '@/modules/admin/ModulesPage';
import { IntegrationsPage } from '@/modules/admin/IntegrationsPage';
import { SettingsPage } from '@/modules/admin/SettingsPage';
import { AuditLogPage } from '@/modules/admin/AuditLogPage';
import { MaintenancePage } from '@/modules/admin/MaintenancePage';
import { ExportPage } from '@/modules/admin/ExportPage';

export function Router() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/legal" element={<LegalPage />} />

      {/* Student (auth + onboarding required) */}
      <Route
        element={
          <RequireAuth>
            <RequireOnboarding>
              <AppShell>
                <Routes>
                  <Route path="/home" element={<HomePage />} />
                  <Route path="/practice/*" element={<PracticePage />} />
                  <Route path="/test" element={<TestHubPage />} />
                  <Route path="/revise" element={<ReviseHubPage />} />
                  <Route path="/mistakes" element={<MistakeVaultPage />} />
                  <Route path="/bookmarks" element={<BookmarksPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<SettingsPrivacyPage />} />
                </Routes>
              </AppShell>
            </RequireOnboarding>
          </RequireAuth>
        }
      >
        <Route path="/home" element={null} />
        <Route path="/practice/*" element={null} />
        <Route path="/test" element={null} />
        <Route path="/revise" element={null} />
        <Route path="/mistakes" element={null} />
        <Route path="/bookmarks" element={null} />
        <Route path="/analytics" element={null} />
        <Route path="/profile" element={null} />
        <Route path="/settings" element={null} />
      </Route>

      {/* CBT flow — full screen, no shell */}
      <Route path="/cbt/:testId/instructions" element={<RequireAuth><CbtInstructionsPage /></RequireAuth>} />
      <Route path="/cbt/:testId/run" element={<RequireAuth><CbtRunnerPage /></RequireAuth>} />
      <Route path="/results/:attemptId" element={<RequireAuth><AttemptResultPage /></RequireAuth>} />
      <Route path="/results/:attemptId/solutions" element={<RequireAuth><AttemptSolutionsPage /></RequireAuth>} />
      <Route path="/onboarding" element={<RequireAuth><OnboardingPage /></RequireAuth>} />

      {/* Admin */}
      <Route
        path="/admin/*"
        element={
          <RequireAuth>
            <RequireAdmin>
              <AdminShell>
                <Routes>
                  <Route index element={<AdminDashboard />} />
                  <Route path="taxonomy" element={<TaxonomyPage />} />
                  <Route path="exam-packs" element={<ExamPacksPage />} />
                  <Route path="questions" element={<QuestionBankPage />} />
                  <Route path="review" element={<ReviewPage />} />
                  <Route path="tests" element={<TestBuilderPage />} />
                  <Route path="import" element={<BulkImportPage />} />
                  <Route path="students" element={<StudentsPage />} />
                  <Route path="admins" element={<AdminsPage />} />
                  <Route path="modules" element={<ModulesPage />} />
                  <Route path="integrations" element={<IntegrationsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="audit" element={<AuditLogPage />} />
                  <Route path="maintenance" element={<MaintenancePage />} />
                  <Route path="export" element={<ExportPage />} />
                </Routes>
              </AdminShell>
            </RequireAdmin>
          </RequireAuth>
        }
      />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}
