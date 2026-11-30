import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconArrowLeft,
  IconLogout,
  IconSettings,
  IconShieldLock,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { ConfirmDialog, StatusChip, useToast } from '@/components/ui';
import { formatDateTime } from '@/core/format';

export function ProfilePage() {
  const { profile, user, signOut } = useAuth();
  const { t, pick } = useI18n();
  const [targetExam, setTargetExam] = useState<string>('—');

  useEffect(() => {
    if (!profile?.target_exam_id) {
      setTargetExam('—');
      return;
    }
    supabase
      .from('exams')
      .select('name_en, name_hi')
      .eq('id', profile.target_exam_id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setTargetExam(pick(data.name_en, data.name_hi));
      });
  }, [profile?.target_exam_id, pick]);

  return (
    <div className="qz-container--narrow qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('profile.title')}</h1>
        </div>
        <Link to="/profile/settings" className="qz-btn qz-btn-secondary">
          <IconSettings size={17} />
          {t('profile.settings')}
        </Link>
      </div>

      <div className="qz-card qz-stack">
        <div className="qz-row">
          <div className="qz-empty-icon">
            <IconUser size={24} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 18, wordBreak: 'break-word' }}>
              {profile?.full_name || user?.email}
            </div>
            <div className="qz-muted">
              {profile?.handle ? `@${profile.handle}` : user?.email}
            </div>
          </div>
        </div>

        <div className="qz-kpi-band qz-kpi-band--3">
          <div className="qz-kpi-cell">
            <div className="qz-kpi-label">{t('auth.selectExam')}</div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{targetExam}</div>
          </div>
          <div className="qz-kpi-cell">
            <div className="qz-kpi-label">{t('auth.dailyGoal')}</div>
            <div style={{ fontWeight: 600, fontSize: 15 }} className="tabular-nums">
              {profile?.daily_goal_questions ?? 20} / day
            </div>
          </div>
          <div className="qz-kpi-cell">
            <div className="qz-kpi-label">Role</div>
            <div>
              <StatusChip status={profile?.status ?? 'ACTIVE'} />
            </div>
          </div>
        </div>

        <div className="qz-row-between" style={{ paddingTop: 4 }}>
          <div className="qz-meta-row" style={{ fontSize: 13 }}>
            <Link to="/legal/privacy">{t('profile.privacy')}</Link>
            <span className="qz-meta-sep">·</span>
            <Link to="/legal/terms">{t('profile.terms')}</Link>
            <span className="qz-meta-sep">·</span>
            <Link to="/legal/refund">{t('profile.refund')}</Link>
          </div>
          <button type="button" className="qz-btn qz-btn-secondary qz-btn-sm" onClick={() => void signOut()}>
            <IconLogout size={16} />
            {t('nav.logout')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface TotpFactorSummary {
  id: string;
  friendly_name?: string;
  status: string;
}

export function SettingsPrivacyPage() {
  const { profile, refreshAuth, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const { toast } = useToast();

  const [newHandle, setNewHandle] = useState(profile?.handle ?? '');
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [dailyGoal, setDailyGoal] = useState(profile?.daily_goal_questions ?? 20);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingHandle, setSavingHandle] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const [factors, setFactors] = useState<TotpFactorSummary[]>([]);
  const [totpQr, setTotpQr] = useState<string | null>(null);
  const [totpFactorId, setTotpFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  // Sync local form state when profile finishes loading
  useEffect(() => {
    if (!profile) return;
    setNewHandle(profile.handle ?? '');
    setFullName(profile.full_name ?? '');
    setDailyGoal(profile.daily_goal_questions ?? 20);
  }, [profile]);

  const loadFactors = async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors((data?.totp ?? []) as TotpFactorSummary[]);
  };

  useEffect(() => {
    void loadFactors();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim() || null,
        daily_goal_questions: Math.max(5, Math.min(200, dailyGoal)),
        language: locale,
      })
      .eq('id', profile.id);
    setSavingProfile(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshAuth();
    toast(t('app.saved'), 'success');
  };

  const updateHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHandle(true);
    const { error } = await supabase.rpc('change_user_handle', { p_new_handle: newHandle.trim().toLowerCase() });
    setSavingHandle(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshAuth();
    toast(t('app.saved'), 'success');
  };

  const logoutAllDevices = async () => {
    await supabase.auth.signOut({ scope: 'global' });
    toast('Signed out of all devices', 'success');
  };

  const requestDelete = async () => {
    const { error } = await supabase.rpc('request_account_deletion');
    setDeleteConfirm(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshAuth();
    toast('Deletion scheduled (14-day grace period)', 'info');
  };

  const cancelDelete = async () => {
    const { error } = await supabase.rpc('cancel_account_deletion');
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshAuth();
    toast('Deletion request cancelled', 'success');
  };

  const startTotp = async () => {
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Quizom Authenticator' });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    setTotpFactorId(data.id);
    setTotpQr(data.totp.qr_code);
  };

  const verifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpFactorId) return;
    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totpFactorId });
    if (chErr) {
      toast(chErr.message, 'error');
      return;
    }
    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId: totpFactorId,
      challengeId: challenge.id,
      code: totpCode.trim(),
    });
    if (verErr) {
      toast(verErr.message, 'error');
      return;
    }
    toast('Two-factor authentication enabled', 'success');
    setTotpQr(null);
    setTotpCode('');
    await loadFactors();
  };

  const unenrollTotp = async (factorId: string) => {
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Authenticator removed', 'success');
    await loadFactors();
  };

  return (
    <div className="qz-container--narrow qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('profile.settings')}</h1>
        </div>
        <Link to="/profile" className="qz-btn qz-btn-secondary qz-btn-sm">
          <IconArrowLeft size={15} /> {t('profile.title')}
        </Link>
      </div>

      {/* General Profile & Language */}
      <form className="qz-card qz-stack-sm" onSubmit={saveProfile}>
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          {t('profile.language')} & Preferences
        </h2>
        <div className="qz-grid-2">
          <div className="qz-field">
            <label className="qz-label">{t('auth.fullName')}</label>
            <input className="qz-input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="qz-field">
            <label className="qz-label">{t('auth.dailyGoal')}</label>
            <input
              type="number"
              min={5}
              max={200}
              className="qz-input tabular-nums"
              value={dailyGoal}
              onChange={(e) => setDailyGoal(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="qz-row">
          <button
            type="button"
            className={`qz-btn qz-btn-sm ${locale === 'en' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setLocale('en')}
          >
            English
          </button>
          <button
            type="button"
            className={`qz-btn qz-btn-sm ${locale === 'hi' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setLocale('hi')}
          >
            हिन्दी
          </button>
        </div>
        <div>
          <button type="submit" className="qz-btn qz-btn-primary" disabled={savingProfile}>
            {savingProfile ? t('app.loading') : t('app.save')}
          </button>
        </div>
      </form>

      {/* Handle management (90-day server rule) */}
      <form className="qz-card qz-stack-sm" onSubmit={updateHandle}>
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          {t('profile.handle')}
        </h2>
        <div className="qz-field">
          <input
            className="qz-input"
            value={newHandle}
            onChange={(e) => setNewHandle(e.target.value)}
            placeholder="your_handle"
          />
          <span className="qz-field-hint">{t('profile.handleHint')}</span>
        </div>
        <div>
          <button type="submit" className="qz-btn qz-btn-secondary" disabled={savingHandle}>
            {savingHandle ? t('app.loading') : t('profile.updateHandle')}
          </button>
        </div>
      </form>

      {/* Sessions & TOTP MFA */}
      <div className="qz-card qz-stack-sm">
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          {t('profile.sessions')}
        </h2>
        <div className="qz-row">
          <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void logoutAllDevices()}>
            <IconLogout size={16} />
            {t('profile.logoutAll')}
          </button>
          <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void startTotp()}>
            <IconShieldLock size={16} />
            {t('profile.enableTotp')}
          </button>
        </div>

        {factors.length > 0 && (
          <div className="qz-stack-sm" style={{ marginTop: 6 }}>
            {factors.map((f) => (
              <div key={f.id} className="qz-surface-muted qz-row-between">
                <div className="qz-row">
                  <IconShieldLock size={16} color="var(--success-text)" />
                  <span style={{ fontWeight: 500, fontSize: 13.5 }}>{f.friendly_name || 'Authenticator App'}</span>
                  <StatusChip status={f.status === 'verified' ? 'ACTIVE' : 'PENDING'} />
                </div>
                <button
                  type="button"
                  className="qz-btn qz-btn-ghost qz-btn-sm"
                  onClick={() => void unenrollTotp(f.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        {totpQr && (
          <form className="qz-surface-muted qz-stack-sm" onSubmit={verifyTotp}>
            <img
              src={totpQr}
              alt="TOTP QR code"
              style={{ width: 176, height: 176, background: '#fff', padding: 8, borderRadius: 8 }}
            />
            <div className="qz-field" style={{ maxWidth: 220 }}>
              <label className="qz-label">6-digit authenticator code</label>
              <input
                className="qz-input tabular-nums"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                required
              />
            </div>
            <div>
              <button type="submit" className="qz-btn qz-btn-primary qz-btn-sm">
                Verify TOTP
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Account deletion with 14-day grace period */}
      <div className="qz-card qz-stack-sm" style={{ borderColor: 'var(--danger-border)' }}>
        <h2 className="qz-section-title" style={{ marginBottom: 4, color: 'var(--danger-text)' }}>
          {t('profile.dangerZone')}
        </h2>
        {profile?.deletion_scheduled_at ? (
          <div className="qz-stack-sm">
            <p className="qz-muted" style={{ margin: 0 }}>
              {t('profile.deleteScheduled')}: <strong>{formatDateTime(profile.deletion_scheduled_at)}</strong>
            </p>
            <div>
              <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void cancelDelete()}>
                {t('profile.cancelDelete')}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button type="button" className="qz-btn qz-btn-danger" onClick={() => setDeleteConfirm(true)}>
              <IconTrash size={16} />
              {t('profile.requestDelete')}
            </button>
          </div>
        )}
      </div>

      <div>
        <button type="button" className="qz-btn qz-btn-ghost" onClick={() => void signOut()}>
          <IconLogout size={16} />
          {t('nav.logout')}
        </button>
      </div>

      <ConfirmDialog
        open={deleteConfirm}
        title={t('profile.requestDelete')}
        body="Your account will enter a 14-day grace period during which you can sign back in and cancel deletion."
        danger
        confirmLabel={t('profile.requestDelete')}
        onCancel={() => setDeleteConfirm(false)}
        onConfirm={() => void requestDelete()}
      />
    </div>
  );
}

export function LegalPage({ type }: { type: 'privacy' | 'terms' | 'refund' }) {
  const { publicSettings } = useAuth();
  const { t, pick } = useI18n();
  const legal = publicSettings.legal;
  const titleMap = {
    privacy: pick(legal.privacy.title_en || t('profile.privacy'), legal.privacy.title_hi),
    terms: pick(legal.terms.title_en || t('profile.terms'), legal.terms.title_hi),
    refund: t('profile.refund'),
  };
  const bodyMap = {
    privacy:
      pick(legal.privacy.body_en, legal.privacy.body_hi) ||
      'Privacy policy can be customized from Admin Panel -> Platform Settings.',
    terms:
      pick(legal.terms.body_en, legal.terms.body_hi) ||
      'Terms of use can be customized from Admin Panel -> Platform Settings.',
    refund:
      pick(legal.contact.body_en, legal.contact.body_hi) ||
      'Refund & contact policy can be customized from Admin Panel -> Platform Settings.',
  };

  return (
    <div className="qz-auth-shell">
      <header className="qz-topbar">
        <Link to="/home" className="qz-brand">
          <span className="qz-brand-mark">Q</span>
          <span>Quizom</span>
        </Link>
        <Link to="/home" className="qz-btn qz-btn-secondary qz-btn-sm">
          <IconArrowLeft size={15} /> {t('app.back')}
        </Link>
      </header>
      <main className="qz-main" style={{ paddingBottom: 40 }}>
        <div className="qz-container--narrow qz-stack">
          <div className="qz-card qz-stack-sm">
            <h1 className="qz-page-title">{titleMap[type]}</h1>
            <p style={{ whiteSpace: 'pre-line', margin: 0, lineHeight: 1.7 }}>{bodyMap[type]}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
