import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IconLogout, IconShieldLock, IconTrash } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { formatDateShort } from '@/core/format';
import { ConfirmDialog, StatusChip, useToast } from '@/components/ui';

export function ProfilePage() {
  const { profile, user, isAdmin, signOut } = useAuth();
  const { t } = useI18n();
  const [examName, setExamName] = useState<string>('');
  const [stats, setStats] = useState<{ tests: number; mistakes: number; bookmarks: number }>({
    tests: 0,
    mistakes: 0,
    bookmarks: 0,
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [exRes, tRes, mRes, bRes] = await Promise.all([
        profile?.target_exam_id
          ? supabase.from('exams').select('name_en').eq('id', profile.target_exam_id).maybeSingle()
          : Promise.resolve({ data: null }),
        supabase.from('attempt_results').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
        supabase.from('mistakes').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'ACTIVE'),
        supabase.from('bookmarks').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      ]);
      setExamName(exRes.data?.name_en ?? 'Not selected');
      setStats({
        tests: tRes.count ?? 0,
        mistakes: mRes.count ?? 0,
        bookmarks: bRes.count ?? 0,
      });
    })();
  }, [user, profile?.target_exam_id]);

  return (
    <div className="qz-container qz-stack">
      <div className="qz-card qz-stack">
        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h1>{profile?.full_name || 'Student'}</h1>
            <p className="qz-muted">
              {profile?.handle ? `@${profile.handle}` : 'No handle set'} · {user?.email}
            </p>
          </div>
          <StatusChip label={profile?.role_key ?? 'student'} tone={isAdmin ? 'primary' : 'default'} />
        </div>

        <div className="qz-grid-3">
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">{t('onboarding.exam')}</div>
            <strong>{examName}</strong>
          </div>
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">{t('analytics.testsTaken')}</div>
            <strong className="tabular-nums">{stats.tests}</strong>
          </div>
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">{t('mistakes.title')} / {t('bookmarks.title')}</div>
            <strong className="tabular-nums">{stats.mistakes} / {stats.bookmarks}</strong>
          </div>
        </div>

        <div className="qz-row">
          <Link to="/onboarding" className="qz-btn qz-btn-secondary">{t('profile.editGoal')}</Link>
          <Link to="/settings" className="qz-btn qz-btn-secondary">{t('nav.settings')}</Link>
          <Link to="/legal" className="qz-btn qz-btn-ghost">{t('nav.legal')}</Link>
          <button type="button" className="qz-btn qz-btn-ghost" onClick={() => void signOut()}>
            <IconLogout size={18} aria-hidden="true" />
            {t('auth.logout')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsPrivacyPage() {
  const { profile, user, isAdmin, refreshAuth, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [newHandle, setNewHandle] = useState(profile?.handle ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [sessions, setSessions] = useState<Array<{ id: string; device_label: string | null; last_seen_at: string }>>([]);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpFactorId, setTotpFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  useEffect(() => {
    if (!user) return;
    supabase
      .from('device_sessions')
      .select('id, device_label, last_seen_at')
      .eq('user_id', user.id)
      .is('revoked_at', null)
      .order('last_seen_at', { ascending: false })
      .then(({ data }) => setSessions(data ?? []));
  }, [user]);

  async function saveLanguage(lang: 'en' | 'hi') {
    setLocale(lang);
    if (user) {
      await supabase.from('profiles').update({ language: lang }).eq('id', user.id);
      await refreshAuth();
    }
  }

  async function handleHandleChange(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc('change_user_handle', { p_new_handle: newHandle });
    if (error) {
      pushToast(error.message, 'error');
      return;
    }
    await refreshAuth();
    pushToast('Handle updated.', 'success');
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) pushToast(error.message, 'error');
    else {
      setNewPassword('');
      pushToast('Password changed.', 'success');
    }
  }

  async function logoutAllDevices() {
    await supabase.auth.signOut({ scope: 'global' });
    navigate('/login', { replace: true });
  }

  async function requestDeletion() {
    const { error } = await supabase.rpc('request_account_deletion');
    setConfirmDeleteOpen(false);
    if (error) pushToast(error.message, 'error');
    else {
      await refreshAuth();
      pushToast('Account deletion scheduled.', 'success');
    }
  }

  async function cancelDeletion() {
    const { error } = await supabase.rpc('cancel_account_deletion');
    if (error) pushToast(error.message, 'error');
    else {
      await refreshAuth();
      pushToast('Deletion request cancelled.', 'success');
    }
  }

  async function enrollTotp() {
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Quizom Admin TOTP' });
    if (error || !data) {
      pushToast(error?.message ?? 'Failed to enroll TOTP', 'error');
      return;
    }
    setTotpFactorId(data.id);
    setTotpUri(data.totp.uri);
  }

  async function verifyTotp(e: React.FormEvent) {
    e.preventDefault();
    if (!totpFactorId) return;
    const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: totpFactorId });
    if (cErr || !challenge) {
      pushToast(cErr?.message ?? 'Challenge failed', 'error');
      return;
    }
    const { error: vErr } = await supabase.auth.mfa.verify({
      factorId: totpFactorId,
      challengeId: challenge.id,
      code: totpCode.trim(),
    });
    if (vErr) pushToast(vErr.message, 'error');
    else {
      setTotpUri(null);
      setTotpFactorId(null);
      setTotpCode('');
      pushToast('TOTP verified and enabled.', 'success');
    }
  }

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 720 }}>
      <h1>{t('nav.settings')}</h1>

      <div className="qz-card qz-stack">
        <h3>{t('app.language')}</h3>
        <div className="qz-row">
          <button
            type="button"
            className={`qz-btn ${locale === 'en' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => void saveLanguage('en')}
          >
            {t('app.english')}
          </button>
          <button
            type="button"
            className={`qz-btn ${locale === 'hi' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => void saveLanguage('hi')}
          >
            {t('app.hindi')}
          </button>
        </div>
      </div>

      <div className="qz-card qz-stack">
        <h3>{t('profile.changeHandle')}</h3>
        <form onSubmit={handleHandleChange} className="qz-row">
          <input
            type="text"
            className="qz-input"
            style={{ flex: 1, minWidth: 200 }}
            value={newHandle}
            onChange={(e) => setNewHandle(e.target.value.toLowerCase())}
          />
          <button type="submit" className="qz-btn qz-btn-primary">{t('app.save')}</button>
        </form>
        <span className="qz-muted">{t('onboarding.handleHint')}</span>
      </div>

      <div className="qz-card qz-stack">
        <h3>{t('auth.resetPassword')}</h3>
        <form onSubmit={handlePasswordChange} className="qz-row">
          <input
            type="password"
            minLength={8}
            required
            placeholder="New password (min 8 chars)"
            className="qz-input"
            style={{ flex: 1, minWidth: 200 }}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button type="submit" className="qz-btn qz-btn-secondary">{t('app.save')}</button>
        </form>
      </div>

      {isAdmin && (
        <div className="qz-card qz-stack">
          <div className="qz-row">
            <IconShieldLock size={20} aria-hidden="true" />
            <h3>Admin TOTP Two-Factor Authentication</h3>
          </div>
          {!totpUri ? (
            <div>
              <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void enrollTotp()}>
                Set up TOTP Authenticator
              </button>
            </div>
          ) : (
            <form onSubmit={verifyTotp} className="qz-stack">
              <p className="qz-muted">Add this URI to your authenticator app and enter the 6-digit code:</p>
              <code style={{ wordBreak: 'break-all', fontSize: 12, background: 'var(--neutral-100)', padding: 8, borderRadius: 8 }}>
                {totpUri}
              </code>
              <div className="qz-row">
                <input
                  type="text"
                  className="qz-input"
                  placeholder="6-digit code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
                <button type="submit" className="qz-btn qz-btn-primary">Verify TOTP</button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="qz-card qz-stack">
        <h3>Active Sessions</h3>
        {sessions.length === 0 ? (
          <p className="qz-muted">Current browser session active.</p>
        ) : (
          sessions.map((s) => (
            <div key={s.id} className="qz-row" style={{ justifyContent: 'space-between' }}>
              <span>{s.device_label || 'Web browser'}</span>
              <span className="qz-muted">{formatDateShort(s.last_seen_at)}</span>
            </div>
          ))
        )}
        <div className="qz-row">
          <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void logoutAllDevices()}>
            {t('auth.logoutAll')}
          </button>
          <button type="button" className="qz-btn qz-btn-ghost" onClick={() => void signOut()}>
            {t('auth.logout')}
          </button>
        </div>
      </div>

      <div className="qz-card qz-stack" style={{ borderColor: '#FECACA' }}>
        <h3>Account Deletion</h3>
        {profile?.status === 'DELETION_REQUESTED' ? (
          <>
            <p className="qz-muted">
              {t('profile.deletionScheduled')} {formatDateShort(profile.deletion_scheduled_at)}
            </p>
            <div>
              <button type="button" className="qz-btn qz-btn-secondary" onClick={() => void cancelDeletion()}>
                {t('profile.deletionCancel')}
              </button>
            </div>
          </>
        ) : (
          <div>
            <button type="button" className="qz-btn qz-btn-danger" onClick={() => setConfirmDeleteOpen(true)}>
              <IconTrash size={16} aria-hidden="true" />
              {t('profile.deletionRequest')}
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={t('profile.deletionRequest')}
        body="Your account will enter a 14-day grace period before anonymization. Historical scores remain anonymized."
        danger
        onConfirm={() => void requestDeletion()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}

export function LegalPage() {
  const { publicSettings } = useAuth();
  const { pick, t } = useI18n();

  const sections = [publicSettings.legal.terms, publicSettings.legal.privacy, publicSettings.legal.contact];
  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 760 }}>
      <h1>{t('nav.legal')}</h1>
      {sections.map((sec, i) => (
        <div key={i} className="qz-card qz-stack">
          <h2>{pick(sec.title_en, sec.title_hi)}</h2>
          <p style={{ whiteSpace: 'pre-wrap' }}>{pick(sec.body_en, sec.body_hi)}</p>
        </div>
      ))}
    </div>
  );
}
