import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';
import { useI18n } from '@/i18n';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type ModuleStateRow = Database['public']['Tables']['modules_state']['Row'];

interface PublicSettings {
  profile: { name: string; tagline_en: string; tagline_hi: string; support_email: string; logo_url: string };
  announcement: { enabled: boolean; text_en: string; text_hi: string; tone: string };
  maintenance: { enabled: boolean; message_en: string; message_hi: string };
  legal: {
    terms: { title_en: string; title_hi: string; body_en: string; body_hi: string };
    privacy: { title_en: string; title_hi: string; body_en: string; body_hi: string };
    contact: { title_en: string; title_hi: string; body_en: string; body_hi: string };
  };
}

const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  profile: { name: 'Quizom', tagline_en: 'Learn. Practice. Test. Revise.', tagline_hi: '', support_email: '', logo_url: '' },
  announcement: { enabled: false, text_en: '', text_hi: '', tone: 'info' },
  maintenance: { enabled: false, message_en: 'Maintenance in progress.', message_hi: 'रखरखाव चल रहा है।' },
  legal: {
    terms: { title_en: 'Terms of Service', title_hi: 'सेवा की शर्तें', body_en: '', body_hi: '' },
    privacy: { title_en: 'Privacy Policy', title_hi: 'गोपनीयता नीति', body_en: '', body_hi: '' },
    contact: { title_en: 'Contact Us', title_hi: 'संपर्क करें', body_en: '', body_hi: '' },
  },
};

interface AuthContextValue {
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  scopes: string[];
  modules: Record<string, ModuleStateRow>;
  publicSettings: PublicSettings;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  hasScope: (scope: string) => boolean;
  isModuleEnabled: (key: string) => boolean;
  refreshAuth: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setLocale } = useI18n();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [scopes, setScopes] = useState<string[]>([]);
  const [modules, setModules] = useState<Record<string, ModuleStateRow>>({});
  const [publicSettings, setPublicSettings] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);

  const refreshConfig = useCallback(async () => {
    const [{ data: mods }, { data: settings }] = await Promise.all([
      supabase.from('modules_state').select('*'),
      supabase.from('settings').select('key, value').eq('is_public', true),
    ]);

    if (mods) {
      const map: Record<string, ModuleStateRow> = {};
      for (const m of mods) map[m.key] = m;
      setModules(map);
    }

    if (settings) {
      const next = structuredClone(DEFAULT_PUBLIC_SETTINGS);
      for (const row of settings) {
        const val = row.value as Record<string, unknown>;
        if (row.key === 'platform.profile') next.profile = { ...next.profile, ...val };
        if (row.key === 'platform.announcement') next.announcement = { ...next.announcement, ...val };
        if (row.key === 'platform.maintenance') next.maintenance = { ...next.maintenance, ...val };
        if (row.key === 'legal.terms') next.legal.terms = { ...next.legal.terms, ...val };
        if (row.key === 'legal.privacy') next.legal.privacy = { ...next.legal.privacy, ...val };
        if (row.key === 'legal.contact') next.legal.contact = { ...next.legal.contact, ...val };
      }
      setPublicSettings(next);
    }
  }, []);

  const loadUserDetails = useCallback(
    async (sess: Session | null) => {
      if (!sess?.user) {
        setProfile(null);
        setScopes([]);
        return;
      }
      const [{ data: prof }, { data: sc }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', sess.user.id).maybeSingle(),
        supabase.from('admin_scopes').select('scope').eq('user_id', sess.user.id),
      ]);
      setProfile(prof ?? null);
      setScopes((sc ?? []).map((r) => r.scope));
      if (prof?.language === 'hi' || prof?.language === 'en') {
        setLocale(prof.language);
      }
    },
    [setLocale],
  );

  const refreshAuth = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await loadUserDetails(data.session);
  }, [loadUserDetails]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await Promise.all([refreshConfig(), refreshAuth()]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      void loadUserDetails(nextSession);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadUserDetails, refreshAuth, refreshConfig]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setScopes([]);
  }, []);

  const isSuperAdmin = profile?.role_key === 'super_admin' && profile.status === 'ACTIVE';
  const isAdmin =
    (profile?.role_key === 'super_admin' || profile?.role_key === 'delegated_admin') &&
    profile.status === 'ACTIVE';

  const hasScope = useCallback(
    (scope: string) => isSuperAdmin || (isAdmin && scopes.includes(scope)),
    [isSuperAdmin, isAdmin, scopes],
  );

  const isModuleEnabled = useCallback(
    (key: string) => Boolean(modules[key]?.is_enabled),
    [modules],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      profile,
      scopes,
      modules,
      publicSettings,
      isSuperAdmin,
      isAdmin,
      hasScope,
      isModuleEnabled,
      refreshAuth,
      refreshConfig,
      signOut,
    }),
    [loading, session, profile, scopes, modules, publicSettings, isSuperAdmin, isAdmin, hasScope, isModuleEnabled, refreshAuth, refreshConfig, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { loading, user, profile } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="qz-container">
        <div className="qz-card qz-stack">
          <div className="qz-skeleton" style={{ width: '40%' }} />
          <div className="qz-skeleton" style={{ width: '80%' }} />
        </div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  if (profile?.status === 'SUSPENDED') {
    return (
      <div className="qz-container">
        <div className="qz-card qz-stack">
          <h2>Account Suspended</h2>
          <p className="qz-muted">Your account has been suspended. Contact platform support for help.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function RequireOnboarding({ children }: { children: React.ReactNode }) {
  const { profile, loading, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (profile && !profile.onboarding_completed && !isAdmin && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }
  return <>{children}</>;
}

export function RequireAdmin({
  children,
  requiredScope,
  superOnly = false,
}: {
  children: React.ReactNode;
  requiredScope?: string;
  superOnly?: boolean;
}) {
  const { loading, isAdmin, isSuperAdmin, hasScope } = useAuth();
  const { t } = useI18n();
  if (loading) return null;
  if (!isAdmin || (superOnly && !isSuperAdmin) || (requiredScope && !hasScope(requiredScope))) {
    return (
      <div className="qz-container">
        <div className="qz-card qz-stack">
          <h2>{t('app.permissionDenied')}</h2>
          <p className="qz-muted">Required access: {superOnly ? 'Super Admin' : requiredScope || 'Admin'}</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function RequireModule({ moduleKey, children }: { moduleKey: string; children: React.ReactNode }) {
  const { loading, isModuleEnabled } = useAuth();
  const { t } = useI18n();
  if (loading) return null;
  if (!isModuleEnabled(moduleKey)) {
    return (
      <div className="qz-container">
        <div className="qz-card qz-stack">
          <h2>{t('app.moduleDisabled')}</h2>
          <p className="qz-muted">Module: {moduleKey}</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
