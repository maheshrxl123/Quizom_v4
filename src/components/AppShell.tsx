import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  IconAdjustments,
  IconBook,
  IconBookmarks,
  IconChartBar,
  IconChecklist,
  IconClipboardCheck,
  IconDatabaseExport,
  IconFileUpload,
  IconHelpCircle,
  IconHistory,
  IconHome,
  IconKey,
  IconLanguage,
  IconLayoutDashboard,
  IconListTree,
  IconLogout,
  IconPackage,
  IconRepeat,
  IconSettings,
  IconShieldCheck,
  IconTools,
  IconUser,
  IconUsers,
  IconWifiOff,
} from '@tabler/icons-react';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isAdmin, isModuleEnabled, publicSettings, profile } = useAuth();
  const { locale, setLocale, t, pick } = useI18n();
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Fixed 5 student tabs (PRD 7.1): Home | Test | Course (or Practice) | Community (or Revise) | Profile
  const coursesOn = isModuleEnabled('courses');
  const communityOn = isModuleEnabled('community');

  const studentTabs = [
    { to: '/home', label: t('nav.home'), icon: IconHome },
    { to: '/test', label: t('nav.test'), icon: IconClipboardCheck },
    { to: coursesOn ? '/courses' : '/practice', label: coursesOn ? t('nav.course') : t('nav.practice'), icon: IconBook },
    { to: communityOn ? '/community' : '/revise', label: communityOn ? t('nav.community') : t('nav.revise'), icon: IconRepeat },
    { to: '/profile', label: t('nav.profile'), icon: IconUser },
  ];

  // Maintenance gate for non-admin students
  if (publicSettings.maintenance.enabled && !isAdmin) {
    return (
      <div className="qz-shell">
        <header className="qz-topbar">
          <strong>{publicSettings.profile.name || t('app.name')}</strong>
          <Link to="/login" className="qz-btn qz-btn-secondary qz-btn-sm">
            {t('auth.login')}
          </Link>
        </header>
        <main className="qz-container" style={{ maxWidth: 540, marginTop: 40 }}>
          <div className="qz-card qz-stack">
            <h2>{t('admin.maintenance')}</h2>
            <p>{pick(publicSettings.maintenance.message_en, publicSettings.maintenance.message_hi)}</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="qz-shell">
      {isOffline && (
        <div className="qz-banner qz-banner-warning" role="status">
          <span className="qz-row">
            <IconWifiOff size={18} aria-hidden="true" />
            {t('app.offlineBanner')}
          </span>
        </div>
      )}

      {publicSettings.announcement.enabled && (
        <div className="qz-banner qz-banner-info">
          <span>{pick(publicSettings.announcement.text_en, publicSettings.announcement.text_hi)}</span>
        </div>
      )}

      <header className="qz-topbar">
        <Link to="/home" className="qz-row" style={{ textDecoration: 'none', color: 'var(--text)' }}>
          <span
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: 'var(--primary)',
              color: 'var(--white)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
            }}
          >
            Q
          </span>
          <strong>{publicSettings.profile.name || 'Quizom'}</strong>
        </Link>

        <div className="qz-row">
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-sm"
            aria-label={t('app.language')}
            onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
          >
            <IconLanguage size={18} aria-hidden="true" />
            <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
          </button>

          {isAdmin && (
            <Link to="/admin" className="qz-btn qz-btn-secondary qz-btn-sm">
              <IconShieldCheck size={16} aria-hidden="true" />
              <span>{t('nav.admin')}</span>
            </Link>
          )}

          {profile?.handle && <span className="qz-muted">@{profile.handle}</span>}
        </div>
      </header>

      <div className="qz-main-wrap">
        <aside className="qz-sidebar" aria-label="Primary navigation">
          {studentTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <NavLink
            to="/analytics"
            className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
          >
            <IconChartBar size={20} aria-hidden="true" />
            <span>{t('nav.analytics')}</span>
          </NavLink>
          <NavLink
            to="/bookmarks"
            className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
          >
            <IconBookmarks size={20} aria-hidden="true" />
            <span>{t('nav.bookmarks')}</span>
          </NavLink>
          <NavLink
            to="/legal"
            className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
          >
            <IconHelpCircle size={20} aria-hidden="true" />
            <span>{t('nav.legal')}</span>
          </NavLink>
        </aside>

        <main className="qz-content">{children}</main>
      </div>

      <nav className="qz-bottom-nav" aria-label="Bottom navigation">
        {studentTabs.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `qz-nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={22} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin, hasScope, isModuleEnabled, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const location = useLocation();

  const links = [
    { to: '/admin', label: t('admin.dashboard'), icon: IconLayoutDashboard, show: true, end: true },
    { to: '/admin/taxonomy', label: t('admin.taxonomy'), icon: IconListTree, show: hasScope('content') },
    { to: '/admin/exam-packs', label: t('admin.examPacks'), icon: IconPackage, show: isSuperAdmin || hasScope('content') },
    { to: '/admin/questions', label: t('admin.questions'), icon: IconHelpCircle, show: hasScope('content') },
    { to: '/admin/review', label: t('admin.review'), icon: IconChecklist, show: hasScope('review') || isSuperAdmin },
    { to: '/admin/tests', label: t('admin.tests'), icon: IconClipboardCheck, show: hasScope('content') },
    { to: '/admin/import', label: t('admin.bulkImport'), icon: IconFileUpload, show: hasScope('content') },
    { to: '/admin/export', label: t('admin.export'), icon: IconDatabaseExport, show: isSuperAdmin && isModuleEnabled('backup') },
    { to: '/admin/students', label: t('admin.students'), icon: IconUsers, show: hasScope('support') },
    { to: '/admin/admins', label: t('admin.admins'), icon: IconShieldCheck, show: isSuperAdmin },
    { to: '/admin/modules', label: t('admin.modules'), icon: IconAdjustments, show: isSuperAdmin },
    { to: '/admin/integrations', label: t('admin.integrations'), icon: IconKey, show: isSuperAdmin },
    { to: '/admin/settings', label: t('admin.settings'), icon: IconSettings, show: isSuperAdmin },
    { to: '/admin/audit', label: t('admin.audit'), icon: IconHistory, show: isSuperAdmin || hasScope('content') },
    { to: '/admin/maintenance', label: t('admin.maintenance'), icon: IconTools, show: isSuperAdmin },
  ].filter((l) => l.show);

  return (
    <div className="qz-shell">
      <header className="qz-topbar">
        <div className="qz-row">
          <Link to="/admin" style={{ fontWeight: 600, color: 'var(--text)' }}>
            {t('admin.title')}
          </Link>
        </div>
        <div className="qz-row">
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-sm"
            onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
          >
            <IconLanguage size={18} aria-hidden="true" />
            <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
          </button>
          <Link to="/home" className="qz-btn qz-btn-secondary qz-btn-sm">
            Student View
          </Link>
          <button type="button" className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => void signOut()}>
            <IconLogout size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="qz-main-wrap">
        <aside className="qz-sidebar" aria-label="Admin navigation">
          {links.map((item) => {
            const Icon = item.icon;
            const active = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);
            return (
              <Link key={item.to} to={item.to} className={`qz-sidebar-link ${active ? 'active' : ''}`}>
                <Icon size={20} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </aside>
        <main className="qz-content">{children}</main>
      </div>
    </div>
  );
}
