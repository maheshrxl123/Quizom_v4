import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  IconBook,
  IconCheck,
  IconChecklist,
  IconClipboardCheck,
  IconDatabaseExport,
  IconDownload,
  IconFileSpreadsheet,
  IconFileUpload,
  IconHistory,
  IconHome,
  IconKey,
  IconLanguage,
  IconLayoutDashboard,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconListTree,
  IconLogout,
  IconMenu2,
  IconPackage,
  IconRefresh,
  IconSettings,
  IconShieldCheck,
  IconShieldLock,
  IconToggleLeft,
  IconTool,
  IconUser,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { OfflineBanner, PwaUpdateBanner } from '@/components/ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function usePwaInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);
  const triggerInstall = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  };
  return { canInstall: Boolean(deferred), triggerInstall };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isModuleEnabled, publicSettings, isAdmin, signOut } = useAuth();
  const { t, locale, setLocale, pick } = useI18n();
  const { canInstall, triggerInstall } = usePwaInstallPrompt();
  const [railExpanded, setRailExpanded] = useState(false);

  const maintenance = publicSettings.maintenance;
  const announcement = publicSettings.announcement;
  const brandName = publicSettings.profile?.name || t('app.name');

  const navItems = useMemo(
    () => [
      { to: '/home', label: t('nav.home'), icon: IconHome, show: true },
      { to: '/practice', label: t('nav.practice'), icon: IconBook, show: isModuleEnabled('practice') },
      { to: '/test', label: t('nav.test'), icon: IconClipboardCheck, show: isModuleEnabled('cbt') },
      {
        to: '/revise',
        label: t('nav.revise'),
        icon: IconRefresh,
        show: isModuleEnabled('mistakes') || isModuleEnabled('analytics'),
      },
      { to: '/profile', label: t('nav.profile'), icon: IconUser, show: true },
    ],
    [t, isModuleEnabled],
  );

  // Maintenance mode gate for non-admin users (PRD 18.21)
  if (maintenance?.enabled && !isAdmin) {
    return (
      <div className="qz-auth-shell">
        <header className="qz-topbar">
          <div className="qz-brand">
            <span className="qz-brand-mark">Q</span>
            <span>{brandName}</span>
          </div>
          <div className="qz-topbar-right">
            <button
              type="button"
              className="qz-btn qz-btn-ghost qz-btn-sm"
              onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
            >
              <IconLanguage size={16} />
              {locale === 'en' ? 'हिन्दी' : 'EN'}
            </button>
          </div>
        </header>
        <div className="qz-auth-main">
          <div className="qz-auth-card qz-stack" style={{ textAlign: 'center', alignItems: 'center' }}>
            <div className="qz-empty-icon">
              <IconTool size={24} />
            </div>
            <h1 className="qz-page-title">{t('app.maintenanceTitle')}</h1>
            <p className="qz-muted" style={{ margin: 0 }}>
              {pick(maintenance.message_en || t('app.maintenanceBody'), maintenance.message_hi)}
            </p>
            <div className="qz-row" style={{ justifyContent: 'center', marginTop: 6 }}>
              {profile ? (
                <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void signOut()}>
                  <IconLogout size={16} /> {t('nav.logout')}
                </button>
              ) : (
                <Link to="/login" className="qz-btn qz-btn-secondary">
                  {t('auth.login')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`qz-shell ${railExpanded ? 'qz-shell--rail-expanded' : ''}`}>
      <header className="qz-topbar">
        <div className="qz-topbar-left">
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-icon qz-rail-toggle-btn"
            onClick={() => setRailExpanded((v) => !v)}
            aria-label={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {railExpanded ? <IconLayoutSidebarLeftCollapse size={18} /> : <IconLayoutSidebarLeftExpand size={18} />}
          </button>
          <Link to="/home" className="qz-brand">
            <span className="qz-brand-mark">Q</span>
            <span>{brandName}</span>
          </Link>
        </div>

        <div className="qz-topbar-right">
          {canInstall && (
            <button type="button" className="qz-btn qz-btn-secondary qz-btn-sm qz-hide-xs" onClick={triggerInstall}>
              <IconDownload size={15} />
              <span>{t('app.installApp')}</span>
            </button>
          )}
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-sm"
            onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
            aria-label="Toggle language"
          >
            <IconLanguage size={16} />
            <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
          </button>
          {isAdmin && (
            <Link to="/admin" className="qz-btn qz-btn-secondary qz-btn-sm">
              <IconShieldCheck size={16} />
              <span className="qz-hide-xs">{t('nav.admin')}</span>
            </Link>
          )}
          {profile?.handle && (
            <Link
              to="/profile"
              className="qz-muted qz-hide-xs"
              style={{ fontSize: 13, fontWeight: 500, paddingLeft: 4 }}
            >
              @{profile.handle}
            </Link>
          )}
        </div>
      </header>

      <PwaUpdateBanner />
      <OfflineBanner />

      {announcement?.enabled && (announcement.text_en || announcement.text_hi) && (
        <div className={`qz-banner qz-banner-${announcement.tone || 'info'}`}>
          <span>{pick(announcement.text_en, announcement.text_hi)}</span>
        </div>
      )}

      <div className="qz-body">
        <aside className="qz-sidebar" aria-label="Main navigation">
          {navItems
            .filter((i) => i.show)
            .map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={20} stroke={1.8} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
        </aside>

        <main className="qz-main">
          <div className="qz-container">{children}</div>
        </main>
      </div>

      <nav className="qz-bottom-nav" aria-label="Mobile navigation">
        {navItems
          .filter((i) => i.show)
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `qz-bottom-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={20} stroke={1.8} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
      </nav>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin Panel Shell (Responsive mobile drawer + tablet rail + desktop sidebar)
// ---------------------------------------------------------------------------
interface AdminNavGroup {
  group: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ size?: number | string; stroke?: number | string }>;
    end?: boolean;
    show: boolean;
  }>;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin, hasScope, isModuleEnabled, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [railExpanded, setRailExpanded] = useState(false);

  // Close mobile drawer when route changes
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Escape key closes mobile drawer
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const groups: AdminNavGroup[] = useMemo(
    () => [
      {
        group: 'Overview',
        items: [
          { to: '/admin', label: t('admin.dashboard'), icon: IconLayoutDashboard, end: true, show: true },
        ],
      },
      {
        group: 'Content & Exams',
        items: [
          { to: '/admin/exam-packs', label: t('admin.examPacks'), icon: IconPackage, show: hasScope('content') },
          { to: '/admin/taxonomy', label: t('admin.taxonomy'), icon: IconListTree, show: hasScope('content') },
          { to: '/admin/questions', label: t('admin.questions'), icon: IconFileSpreadsheet, show: hasScope('content') },
          { to: '/admin/review', label: t('admin.review'), icon: IconChecklist, show: hasScope('review') },
          { to: '/admin/tests', label: t('admin.tests'), icon: IconClipboardCheck, show: hasScope('content') },
          { to: '/admin/import', label: t('admin.bulkImport'), icon: IconFileUpload, show: hasScope('content') },
        ],
      },
      {
        group: 'Users & Access',
        items: [
          { to: '/admin/students', label: t('admin.students'), icon: IconUsers, show: hasScope('support') },
          { to: '/admin/admins', label: t('admin.admins'), icon: IconShieldLock, show: isSuperAdmin },
        ],
      },
      {
        group: 'Platform Control',
        items: [
          { to: '/admin/modules', label: t('admin.modules'), icon: IconToggleLeft, show: isSuperAdmin },
          { to: '/admin/integrations', label: t('admin.integrations'), icon: IconKey, show: isSuperAdmin },
          { to: '/admin/settings', label: t('admin.settings'), icon: IconSettings, show: isSuperAdmin },
          { to: '/admin/audit', label: t('admin.auditLog'), icon: IconHistory, show: isSuperAdmin },
          { to: '/admin/maintenance', label: t('admin.maintenance'), icon: IconTool, show: isSuperAdmin },
          {
            to: '/admin/export',
            label: t('admin.export'),
            icon: IconDatabaseExport,
            show: isSuperAdmin && isModuleEnabled('backup'),
          },
        ],
      },
    ],
    [t, hasScope, isSuperAdmin, isModuleEnabled],
  );

  const renderLinks = (showGroupLabels: boolean) => (
    <>
      {groups.map((g) => {
        const visible = g.items.filter((i) => i.show);
        if (visible.length === 0) return null;
        return (
          <React.Fragment key={g.group}>
            {showGroupLabels && <div className="qz-sidebar-group-label">{g.group}</div>}
            {visible.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={18} stroke={1.8} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </React.Fragment>
        );
      })}
    </>
  );

  return (
    <div className={`qz-shell ${railExpanded ? 'qz-shell--rail-expanded' : ''}`}>
      <header className="qz-topbar">
        <div className="qz-topbar-left">
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-icon qz-mobile-menu-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open admin navigation"
          >
            <IconMenu2 size={20} />
          </button>
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-icon qz-rail-toggle-btn"
            onClick={() => setRailExpanded((v) => !v)}
            aria-label={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {railExpanded ? <IconLayoutSidebarLeftCollapse size={18} /> : <IconLayoutSidebarLeftExpand size={18} />}
          </button>
          <Link to="/admin" className="qz-brand">
            <span className="qz-brand-mark">Q</span>
            <span>Quizom</span>
            <span className="qz-brand-subtitle qz-hide-xs">{t('admin.title')}</span>
          </Link>
        </div>

        <div className="qz-topbar-right">
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-sm"
            onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
            aria-label="Toggle language"
          >
            <IconLanguage size={16} />
            <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
          </button>
          <Link to="/home" className="qz-btn qz-btn-secondary qz-btn-sm">
            <IconHome size={15} />
            <span className="qz-hide-xs">{t('admin.backToStudent')}</span>
          </Link>
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-icon"
            onClick={() => void signOut()}
            aria-label={t('nav.logout')}
            title={t('nav.logout')}
          >
            <IconLogout size={18} />
          </button>
        </div>
      </header>

      <PwaUpdateBanner />
      <OfflineBanner />

      {/* Mobile slide-over drawer for Admin Panel */}
      {drawerOpen && (
        <div
          className="qz-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="qz-drawer">
            <div className="qz-drawer-header">
              <div className="qz-brand">
                <span className="qz-brand-mark">Q</span>
                <span>{t('admin.title')}</span>
              </div>
              <button
                type="button"
                className="qz-btn qz-btn-ghost qz-btn-icon"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
              >
                <IconX size={18} />
              </button>
            </div>
            <div className="qz-drawer-body">
              {groups.map((g) => {
                const visible = g.items.filter((i) => i.show);
                if (visible.length === 0) return null;
                return (
                  <React.Fragment key={g.group}>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--text-muted)',
                        padding: '10px 10px 4px',
                      }}
                    >
                      {g.group}
                    </div>
                    {visible.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          className={({ isActive }) => `qz-sidebar-link ${isActive ? 'active' : ''}`}
                          style={{ justifyContent: 'flex-start', display: 'flex' }}
                        >
                          <Icon size={18} stroke={1.8} />
                          <span style={{ display: 'inline' }}>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="qz-body">
        <aside className="qz-sidebar" aria-label="Admin navigation">
          {renderLinks(true)}
        </aside>
        <main className="qz-main qz-main--admin">
          <div className="qz-container">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function RequireModule({ moduleKey, children }: { moduleKey: string; children: React.ReactNode }) {
  const { isModuleEnabled } = useAuth();
  const { t } = useI18n();
  if (!isModuleEnabled(moduleKey)) {
    return (
      <div className="qz-empty">
        <div className="qz-empty-icon">
          <IconCheck size={22} />
        </div>
        <h3>{t('app.moduleDisabledTitle')}</h3>
        <p>{t('app.moduleDisabledBody')}</p>
        <Link to="/home" className="qz-btn qz-btn-secondary">
          {t('nav.home')}
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}
