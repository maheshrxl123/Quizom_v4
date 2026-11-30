import React, { Suspense, lazy } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { AdminShell, AppShell, RequireModule } from '@/components/AppShell';
import { EmptyState, SkeletonList } from '@/components/ui';
import { useI18n } from '@/i18n';
import {
  AcceptInvitePage,
  ForgotPasswordPage,
  LoginPage,
  OnboardingPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from '@/modules/auth/AuthPages';
import { HomePage } from '@/modules/home/HomePage';
import { PracticePage } from '@/modules/practice/PracticePages';
import {
  AttemptResultPage,
  AttemptSolutionsPage,
  CbtInstructionsPage,
  CbtRunnerPage,
  TestHubPage,
} from '@/modules/cbt/CbtPages';
import { AnalyticsPage, BookmarksPage, MistakeVaultPage, ReviseHubPage } from '@/modules/mistakes/RevisePages';
import { LegalPage, ProfilePage, SettingsPrivacyPage } from '@/modules/profile/ProfilePages';

// Lazy-loaded Admin routes so student bundle stays lean
const AdminDashboard = lazy(() => import('@/modules/admin/AdminDashboard'));
const TaxonomyPage = lazy(() => import('@/modules/admin/TaxonomyPage'));
const ExamPacksPage = lazy(() => import('@/modules/admin/ExamPacksPage'));
const QuestionBankPage = lazy(() => import('@/modules/admin/QuestionBankPage'));
const ReviewPage = lazy(() => import('@/modules/admin/ReviewPage'));
const TestBuilderPage = lazy(() => import('@/modules/admin/TestBuilderPage'));
const BulkImportPage = lazy(() => import('@/modules/admin/BulkImportPage'));
const StudentsPage = lazy(() => import('@/modules/admin/StudentsPage'));
const AdminsPage = lazy(() => import('@/modules/admin/AdminsPage'));
const ModulesPage = lazy(() => import('@/modules/admin/ModulesPage'));
const IntegrationsPage = lazy(() => import('@/modules/admin/IntegrationsPage'));
const SettingsPage = lazy(() => import('@/modules/admin/SettingsPage'));
const AuditLogPage = lazy(() => import('@/modules/admin/AuditLogPage'));
const MaintenancePage = lazy(() => import('@/modules/admin/MaintenancePage'));
const ExportPage = lazy(() => import('@/modules/admin/ExportPage'));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, profile } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="qz-container" style={{ padding: 24 }}>
        <SkeletonList rows={3} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (
    profile &&
    !profile.onboarding_completed &&
    profile.role_key === 'student' &&
    location.pathname !== '/onboarding' &&
    location.pathname !== '/invite'
  ) {
    return <Navigate to="/onboarding" replace />;
  }
  return <>{children}</>;
}

function StudentLayout() {
  return (
    <RequireAuth>
      <AppShell>
        <Outlet />
      </AppShell>
    </RequireAuth>
  );
}

function AdminLayout() {
  const { user, loading, isAdmin } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  if (loading) {
    return (
      <div className="qz-container" style={{ padding: 24 }}>
        <SkeletonList rows={3} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (!isAdmin) {
    return (
      <AppShell>
        <EmptyState title={t('app.permissionDenied')} body="Admin role required to open the Admin Panel." />
      </AppShell>
    );
  }
  return (
    <AdminShell>
      <Suspense fallback={<SkeletonList rows={4} />}>
        <Outlet />
      </Suspense>
    </AdminShell>
  );
}

function AdminScopeGuard({
  superOnly,
  requiredScope,
  children,
}: {
  superOnly?: boolean;
  requiredScope?: string;
  children: React.ReactNode;
}) {
  const { isSuperAdmin, hasScope } = useAuth();
  const { t } = useI18n();
  if (superOnly && !isSuperAdmin) {
    return <EmptyState title={t('app.permissionDenied')} body="Only the Super Admin can manage this area." />;
  }
  if (requiredScope && !hasScope(requiredScope)) {
    return (
      <EmptyState
        title={t('app.permissionDenied')}
        body={`The "${requiredScope}" admin scope is required for this screen.`}
      />
    );
  }
  return <>{children}</>;
}

export function Router() {
  return (
    <Routes>
      {/* Public Auth & Legal Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/legal/privacy" element={<LegalPage type="privacy" />} />
      <Route path="/legal/terms" element={<LegalPage type="terms" />} />
      <Route path="/legal/refund" element={<LegalPage type="refund" />} />

      {/* Onboarding & Admin Invitation Acceptance */}
      <Route
        path="/onboarding"
        element={
          <RequireAuth>
            <OnboardingPage />
          </RequireAuth>
        }
      />
      <Route
        path="/invite"
        element={
          <RequireAuth>
            <AcceptInvitePage />
          </RequireAuth>
        }
      />

      {/* Distraction-free CBT Exam Runner */}
      <Route
        path="/test/:testId/run"
        element={
          <RequireAuth>
            <RequireModule moduleKey="cbt">
              <CbtRunnerPage />
            </RequireModule>
          </RequireAuth>
        }
      />

      {/* Student Shell Routes (proper Outlet layout) */}
      <Route element={<StudentLayout />}>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/home" element={<HomePage />} />
        <Route
          path="/practice/*"
          element={
            <RequireModule moduleKey="practice">
              <PracticePage />
            </RequireModule>
          }
        />
        <Route
          path="/test"
          element={
            <RequireModule moduleKey="cbt">
              <TestHubPage />
            </RequireModule>
          }
        />
        <Route
          path="/test/:testId/instructions"
          element={
            <RequireModule moduleKey="cbt">
              <CbtInstructionsPage />
            </RequireModule>
          }
        />
        <Route
          path="/results/:attemptId"
          element={
            <RequireModule moduleKey="cbt">
              <AttemptResultPage />
            </RequireModule>
          }
        />
        <Route
          path="/results/:attemptId/solutions"
          element={
            <RequireModule moduleKey="cbt">
              <AttemptSolutionsPage />
            </RequireModule>
          }
        />
        <Route path="/revise" element={<ReviseHubPage />} />
        <Route
          path="/mistakes"
          element={
            <RequireModule moduleKey="mistakes">
              <MistakeVaultPage />
            </RequireModule>
          }
        />
        <Route path="/bookmarks" element={<BookmarksPage />} />
        <Route
          path="/analytics"
          element={
            <RequireModule moduleKey="analytics">
              <AnalyticsPage />
            </RequireModule>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/settings" element={<SettingsPrivacyPage />} />
      </Route>

      {/* Admin Panel Routes with strict per-route scope & Super Admin guards */}
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route
          path="taxonomy"
          element={
            <AdminScopeGuard requiredScope="content">
              <TaxonomyPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="exam-packs"
          element={
            <AdminScopeGuard requiredScope="content">
              <ExamPacksPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="questions"
          element={
            <AdminScopeGuard requiredScope="content">
              <QuestionBankPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="review"
          element={
            <AdminScopeGuard requiredScope="review">
              <ReviewPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="tests"
          element={
            <AdminScopeGuard requiredScope="content">
              <TestBuilderPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="import"
          element={
            <AdminScopeGuard requiredScope="content">
              <BulkImportPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="students"
          element={
            <AdminScopeGuard requiredScope="support">
              <StudentsPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="admins"
          element={
            <AdminScopeGuard superOnly>
              <AdminsPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="modules"
          element={
            <AdminScopeGuard superOnly>
              <ModulesPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="integrations"
          element={
            <AdminScopeGuard superOnly>
              <IntegrationsPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="settings"
          element={
            <AdminScopeGuard superOnly>
              <SettingsPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="audit"
          element={
            <AdminScopeGuard superOnly>
              <AuditLogPage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="maintenance"
          element={
            <AdminScopeGuard superOnly>
              <MaintenancePage />
            </AdminScopeGuard>
          }
        />
        <Route
          path="export"
          element={
            <AdminScopeGuard superOnly>
              <RequireModule moduleKey="backup">
                <ExportPage />
              </RequireModule>
            </AdminScopeGuard>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}
