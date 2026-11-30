import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  IconCheck,
  IconEye,
  IconEyeOff,
  IconLanguage,
  IconMailCheck,
  IconShieldCheck,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { useToast } from '@/components/ui';

function AuthFrame({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  const { locale, setLocale } = useI18n();
  return (
    <div className="qz-auth-shell">
      <header className="qz-topbar">
        <Link to="/login" className="qz-brand">
          <span className="qz-brand-mark">Q</span>
          <span>Quizom</span>
        </Link>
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
        </div>
      </header>
      <main className="qz-auth-main">
        <div className={`qz-auth-card ${wide ? 'qz-auth-card--wide' : ''}`}>{children}</div>
      </main>
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  minLength,
  required = true,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="qz-input-group">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className="qz-input"
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="qz-input-addon-btn"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <IconEyeOff size={18} /> : <IconEye size={18} />}
      </button>
    </div>
  );
}

export function LoginPage() {
  const { t } = useI18n();
  const { user, profile, refreshAuth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from || '/home';

  useEffect(() => {
    if (user && profile) {
      if (!profile.onboarding_completed && profile.role_key === 'student' && !from.startsWith('/invite')) {
        navigate('/onboarding', { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    }
  }, [user, profile, from, navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSubmitting(false);
    if (error) {
      setErr(error.message);
      return;
    }
    await refreshAuth();
    toast(t('auth.login'), 'success');
    navigate(from, { replace: true });
  };

  return (
    <AuthFrame>
      <div className="qz-stack">
        <div>
          <h1 className="qz-page-title">{t('auth.login')}</h1>
          <p className="qz-page-subtitle">{t('app.tagline')}</p>
        </div>

        <form className="qz-stack-sm" onSubmit={onSubmit}>
          <div className="qz-field">
            <label className="qz-label" htmlFor="login-email">
              {t('auth.email')}
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              className="qz-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="qz-field">
            <div className="qz-row-between">
              <label className="qz-label" htmlFor="login-password">
                {t('auth.password')}
              </label>
              <Link to="/forgot-password" style={{ fontSize: 12.5 }}>
                {t('auth.forgotPassword')}
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
          </div>
          {err && (
            <div className="qz-field-error" role="alert">
              {err}
            </div>
          )}
          <button type="submit" className="qz-btn qz-btn-primary qz-btn-mobile-full" disabled={submitting}>
            {submitting ? t('app.loading') : t('auth.login')}
          </button>
        </form>

        <div className="qz-row-between" style={{ fontSize: 13.5, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
          <span className="qz-muted">{t('auth.noAccount')}</span>
          <Link to="/register" style={{ fontWeight: 500 }}>
            {t('auth.register')}
          </Link>
        </div>

        <div className="qz-meta-row" style={{ justifyContent: 'center', fontSize: 12 }}>
          <Link to="/legal/privacy">{t('profile.privacy')}</Link>
          <span className="qz-meta-sep">·</span>
          <Link to="/legal/terms">{t('profile.terms')}</Link>
        </div>
      </div>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (password.length < 8) {
      setErr('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim(), language: locale },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    setSubmitting(false);
    if (error) {
      setErr(error.message);
      return;
    }
    if (data.session) {
      navigate('/onboarding', { replace: true });
    } else {
      navigate('/verify-email', { replace: true });
    }
  };

  return (
    <AuthFrame>
      <div className="qz-stack">
        <div>
          <h1 className="qz-page-title">{t('auth.register')}</h1>
          <p className="qz-page-subtitle">{t('app.tagline')}</p>
        </div>

        <form className="qz-stack-sm" onSubmit={onSubmit}>
          <div className="qz-field">
            <label className="qz-label" htmlFor="reg-name">
              {t('auth.fullName')}
            </label>
            <input
              id="reg-name"
              type="text"
              required
              autoComplete="name"
              className="qz-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label" htmlFor="reg-email">
              {t('auth.email')}
            </label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              className="qz-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label" htmlFor="reg-password">
              {t('auth.password')}
            </label>
            <PasswordInput
              id="reg-password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              minLength={8}
            />
            <span className="qz-field-hint">Minimum 8 characters</span>
          </div>
          {err && (
            <div className="qz-field-error" role="alert">
              {err}
            </div>
          )}
          <button type="submit" className="qz-btn qz-btn-primary qz-btn-mobile-full" disabled={submitting}>
            {submitting ? t('app.loading') : t('auth.register')}
          </button>
        </form>

        <div className="qz-row-between" style={{ fontSize: 13.5, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
          <span className="qz-muted">{t('auth.haveAccount')}</span>
          <Link to="/login" style={{ fontWeight: 500 }}>
            {t('auth.login')}
          </Link>
        </div>
      </div>
    </AuthFrame>
  );
}

export function VerifyEmailPage() {
  const { t } = useI18n();
  return (
    <AuthFrame>
      <div className="qz-stack" style={{ textAlign: 'center', alignItems: 'center' }}>
        <div className="qz-empty-icon">
          <IconMailCheck size={24} />
        </div>
        <h1 className="qz-page-title">{t('auth.verifyTitle')}</h1>
        <p className="qz-muted" style={{ margin: 0 }}>
          {t('auth.verifyBody')}
        </p>
        <Link to="/login" className="qz-btn qz-btn-primary" style={{ marginTop: 6 }}>
          {t('auth.login')}
        </Link>
      </div>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      setErr(error.message);
      return;
    }
    setSent(true);
  };

  return (
    <AuthFrame>
      <div className="qz-stack">
        <h1 className="qz-page-title">{t('auth.resetPassword')}</h1>
        {sent ? (
          <div className="qz-callout qz-callout--info">
            If an account exists for <strong>{email}</strong>, a password reset link has been sent to your inbox.
          </div>
        ) : (
          <form className="qz-stack-sm" onSubmit={onSubmit}>
            <div className="qz-field">
              <label className="qz-label" htmlFor="fp-email">
                {t('auth.email')}
              </label>
              <input
                id="fp-email"
                type="email"
                required
                className="qz-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {err && (
              <div className="qz-field-error" role="alert">
                {err}
              </div>
            )}
            <button type="submit" className="qz-btn qz-btn-primary qz-btn-mobile-full" disabled={loading}>
              {loading ? t('app.loading') : t('auth.sendReset')}
            </button>
          </form>
        )}
        <Link to="/login" style={{ fontSize: 13.5 }}>
          {t('auth.login')}
        </Link>
      </div>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (password.length < 8) {
      setErr('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setErr(error.message);
      return;
    }
    toast(t('auth.updatePassword'), 'success');
    navigate('/login', { replace: true });
  };

  return (
    <AuthFrame>
      <div className="qz-stack">
        <h1 className="qz-page-title">{t('auth.updatePassword')}</h1>
        <form className="qz-stack-sm" onSubmit={onSubmit}>
          <div className="qz-field">
            <label className="qz-label" htmlFor="rp-password">
              {t('auth.password')}
            </label>
            <PasswordInput
              id="rp-password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              minLength={8}
            />
            <span className="qz-field-hint">Minimum 8 characters</span>
          </div>
          {err && (
            <div className="qz-field-error" role="alert">
              {err}
            </div>
          )}
          <button type="submit" className="qz-btn qz-btn-primary qz-btn-mobile-full" disabled={loading}>
            {loading ? t('app.loading') : t('auth.updatePassword')}
          </button>
        </form>
      </div>
    </AuthFrame>
  );
}

interface CatRow {
  id: string;
  name_en: string;
  name_hi: string;
}

interface ExamRow {
  id: string;
  name_en: string;
  name_hi: string;
  subcategory_id: string | null;
}

interface SubcatRow {
  id: string;
  category_id: string;
}

export function OnboardingPage() {
  const { t, locale, setLocale, pick } = useI18n();
  const { profile, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [categories, setCategories] = useState<CatRow[]>([]);
  const [subcats, setSubcats] = useState<SubcatRow[]>([]);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [categoryId, setCategoryId] = useState<string>('');
  const [examId, setExamId] = useState<string>('');
  const [dailyGoal, setDailyGoal] = useState<number>(20);
  const [examDate, setExamDate] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Load taxonomy once on mount (fixes refetch loop on category change)
  useEffect(() => {
    let active = true;
    async function load() {
      const [{ data: cats }, { data: subs }, { data: exs }] = await Promise.all([
        supabase.from('categories').select('id, name_en, name_hi').eq('is_active', true).order('sort_order'),
        supabase.from('subcategories').select('id, category_id').eq('is_active', true),
        supabase.from('exams').select('id, name_en, name_hi, subcategory_id').eq('is_active', true).order('name_en'),
      ]);
      if (!active) return;
      const catList = cats ?? [];
      setCategories(catList);
      setSubcats(subs ?? []);
      setExams(exs ?? []);
      if (catList.length > 0) {
        setCategoryId((prev) => prev || catList[0].id);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredExams = categoryId
    ? exams.filter((ex) => {
        const sub = subcats.find((s) => s.id === ex.subcategory_id);
        return sub?.category_id === categoryId;
      })
    : exams;

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        language: locale,
        target_category_id: categoryId || null,
        target_exam_id: examId || filteredExams[0]?.id || null,
        daily_goal_questions: Math.max(5, Math.min(200, dailyGoal)),
        exam_date: examDate || null,
        onboarding_completed: true,
      })
      .eq('id', profile.id);
    setSaving(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshAuth();
    navigate('/home', { replace: true });
  };

  return (
    <AuthFrame wide>
      <div className="qz-stack">
        <div>
          <h1 className="qz-page-title">{t('auth.onboardingTitle')}</h1>
          <p className="qz-page-subtitle">{t('auth.onboardingBody')}</p>
        </div>

        <form className="qz-stack-sm" onSubmit={onSave}>
          <div className="qz-field">
            <label className="qz-label">{t('auth.selectLanguage')}</label>
            <div className="qz-row">
              <button
                type="button"
                className={`qz-btn ${locale === 'en' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                onClick={() => setLocale('en')}
              >
                English
              </button>
              <button
                type="button"
                className={`qz-btn ${locale === 'hi' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                onClick={() => setLocale('hi')}
              >
                हिन्दी
              </button>
            </div>
          </div>

          {categories.length === 0 ? (
            <div className="qz-callout">{t('auth.noExamsYet')}</div>
          ) : (
            <>
              <div className="qz-field">
                <label className="qz-label" htmlFor="ob-cat">
                  {t('auth.selectCategory')}
                </label>
                <select
                  id="ob-cat"
                  className="qz-select"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setExamId('');
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name_en, c.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qz-field">
                <label className="qz-label" htmlFor="ob-exam">
                  {t('auth.selectExam')}
                </label>
                <select
                  id="ob-exam"
                  className="qz-select"
                  value={examId}
                  onChange={(e) => setExamId(e.target.value)}
                >
                  <option value="">{t('practice.all')}</option>
                  {filteredExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {pick(ex.name_en, ex.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="qz-grid-2">
            <div className="qz-field">
              <label className="qz-label" htmlFor="ob-goal">
                {t('auth.dailyGoal')}
              </label>
              <input
                id="ob-goal"
                type="number"
                min={5}
                max={200}
                className="qz-input tabular-nums"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
              />
            </div>
            <div className="qz-field">
              <label className="qz-label" htmlFor="ob-date">
                {t('auth.examDate')}
              </label>
              <input
                id="ob-date"
                type="date"
                className="qz-input"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </div>
          </div>

          <button type="submit" className="qz-btn qz-btn-primary qz-btn-mobile-full" disabled={saving}>
            <IconCheck size={16} />
            {saving ? t('app.loading') : t('auth.finishSetup')}
          </button>
        </form>
      </div>
    </AuthFrame>
  );
}

// ---------------------------------------------------------------------------
// Delegated Admin Invitation Acceptance Flow (/invite?token=...)
// ---------------------------------------------------------------------------
async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function AcceptInvitePage() {
  const { t } = useI18n();
  const { refreshAuth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(() => searchParams.get('token') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setErr(null);
    setSubmitting(true);
    try {
      const tokenHash = await sha256Hex(token.trim());
      const { error } = await supabase.rpc('accept_invitation', { p_token_hash: tokenHash });
      if (error) {
        setErr(error.message);
        setSubmitting(false);
        return;
      }
      await refreshAuth();
      toast(t('auth.inviteAccepted'), 'success');
      navigate('/admin', { replace: true });
    } catch (e2) {
      setErr((e2 as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame>
      <div className="qz-stack">
        <div className="qz-empty-icon">
          <IconShieldCheck size={24} />
        </div>
        <div>
          <h1 className="qz-page-title">{t('auth.acceptInviteTitle')}</h1>
          <p className="qz-page-subtitle">{t('auth.acceptInviteBody')}</p>
        </div>

        <form className="qz-stack-sm" onSubmit={onAccept}>
          <div className="qz-field">
            <label className="qz-label" htmlFor="inv-token">
              {t('auth.inviteToken')}
            </label>
            <input
              id="inv-token"
              type="text"
              required
              className="qz-input"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste invitation token"
            />
          </div>
          {err && (
            <div className="qz-field-error" role="alert">
              {err}
            </div>
          )}
          <button type="submit" className="qz-btn qz-btn-primary qz-btn-mobile-full" disabled={submitting}>
            {submitting ? t('app.loading') : t('auth.acceptInviteBtn')}
          </button>
        </form>

        <Link to="/home" style={{ fontSize: 13.5 }}>
          {t('nav.home')}
        </Link>
      </div>
    </AuthFrame>
  );
}
