import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { IconLanguage } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { EmptyState, useToast } from '@/components/ui';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const registerSchema = z.object({
  fullName: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8),
});

export function LoginPage() {
  const { t, locale, setLocale } = useI18n();
  const { pushToast } = useToast();
  const { user, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (user) {
      const target = (location.state as { from?: string } | null)?.from || '/home';
      navigate(target, { replace: true });
    }
  }, [user, navigate, location.state]);

  async function onSubmit(values: z.infer<typeof loginSchema>) {
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });
      if (error) {
        pushToast(error.message, 'error');
        return;
      }
      await refreshAuth();
      navigate('/home', { replace: true });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="qz-shell">
      <header className="qz-topbar">
        <strong>{t('app.name')}</strong>
        <button
          type="button"
          className="qz-btn qz-btn-ghost qz-btn-sm"
          onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
        >
          <IconLanguage size={18} aria-hidden="true" />
          <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
        </button>
      </header>
      <main className="qz-container" style={{ maxWidth: 440, marginTop: 32 }}>
        <div className="qz-card qz-stack">
          <div>
            <h1>{t('auth.login')}</h1>
            <p className="qz-muted" style={{ marginTop: 4 }}>{t('app.tagline')}</p>
          </div>
          <form onSubmit={form.handleSubmit(onSubmit)} className="qz-stack">
            <div className="qz-field">
              <label className="qz-label" htmlFor="login-email">{t('auth.email')}</label>
              <input id="login-email" type="email" className="qz-input" {...form.register('email')} />
              {form.formState.errors.email && (
                <span className="qz-error-text">{form.formState.errors.email.message}</span>
              )}
            </div>
            <div className="qz-field">
              <label className="qz-label" htmlFor="login-password">{t('auth.password')}</label>
              <input id="login-password" type="password" className="qz-input" {...form.register('password')} />
              {form.formState.errors.password && (
                <span className="qz-error-text">{form.formState.errors.password.message}</span>
              )}
            </div>
            <button type="submit" className="qz-btn qz-btn-primary" disabled={submitting}>
              {submitting ? t('app.loading') : t('auth.login')}
            </button>
          </form>
          <div className="qz-row" style={{ justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}>
            <Link to="/forgot-password">{t('auth.forgotPassword')}</Link>
            <Link to="/register">{t('auth.noAccount')} {t('auth.register')}</Link>
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
            <Link to="/legal">{t('nav.legal')}</Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export function RegisterPage() {
  const { t, locale, setLocale } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  async function onSubmit(values: z.infer<typeof registerSchema>) {
    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: { full_name: values.fullName.trim(), language: locale },
        },
      });
      if (error) {
        pushToast(error.message, 'error');
        return;
      }
      if (data.session) {
        navigate('/onboarding', { replace: true });
      } else {
        navigate(`/verify?email=${encodeURIComponent(values.email.trim())}`, { replace: true });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="qz-shell">
      <header className="qz-topbar">
        <strong>{t('app.name')}</strong>
        <button
          type="button"
          className="qz-btn qz-btn-ghost qz-btn-sm"
          onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
        >
          <IconLanguage size={18} aria-hidden="true" />
          <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
        </button>
      </header>
      <main className="qz-container" style={{ maxWidth: 440, marginTop: 32 }}>
        <div className="qz-card qz-stack">
          <h1>{t('auth.register')}</h1>
          <form onSubmit={form.handleSubmit(onSubmit)} className="qz-stack">
            <div className="qz-field">
              <label className="qz-label" htmlFor="reg-name">{t('auth.fullName')}</label>
              <input id="reg-name" type="text" className="qz-input" {...form.register('fullName')} />
              {form.formState.errors.fullName && (
                <span className="qz-error-text">{form.formState.errors.fullName.message}</span>
              )}
            </div>
            <div className="qz-field">
              <label className="qz-label" htmlFor="reg-email">{t('auth.email')}</label>
              <input id="reg-email" type="email" className="qz-input" {...form.register('email')} />
              {form.formState.errors.email && (
                <span className="qz-error-text">{form.formState.errors.email.message}</span>
              )}
            </div>
            <div className="qz-field">
              <label className="qz-label" htmlFor="reg-pass">{t('auth.password')}</label>
              <input id="reg-pass" type="password" className="qz-input" {...form.register('password')} />
              {form.formState.errors.password && (
                <span className="qz-error-text">{form.formState.errors.password.message}</span>
              )}
            </div>
            <button type="submit" className="qz-btn qz-btn-primary" disabled={submitting}>
              {submitting ? t('app.loading') : t('auth.register')}
            </button>
          </form>
          <div style={{ fontSize: 'var(--text-sm)' }}>
            <Link to="/login">{t('auth.haveAccount')} {t('auth.login')}</Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export function VerifyEmailPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const email = params.get('email') || '';
  const { pushToast } = useToast();
  const [resending, setResending] = useState(false);

  async function resend() {
    if (!email) return;
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email });
      if (error) pushToast(error.message, 'error');
      else pushToast('Verification email re-sent.', 'success');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="qz-container" style={{ maxWidth: 460, marginTop: 40 }}>
      <div className="qz-card qz-stack">
        <h1>{t('auth.verifyTitle')}</h1>
        <p className="qz-muted">{t('auth.verifyBody')}</p>
        {email && <p><strong>{email}</strong></p>}
        <div className="qz-row">
          <Link to="/login" className="qz-btn qz-btn-primary">{t('auth.login')}</Link>
          {email && (
            <button type="button" className="qz-btn qz-btn-secondary" onClick={resend} disabled={resending}>
              Resend link
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) pushToast(error.message, 'error');
    else setSent(true);
  }

  return (
    <div className="qz-container" style={{ maxWidth: 440, marginTop: 40 }}>
      <div className="qz-card qz-stack">
        <h1>{t('auth.resetPassword')}</h1>
        {sent ? (
          <p className="qz-muted">Password reset email sent if that account exists.</p>
        ) : (
          <form onSubmit={handleSubmit} className="qz-stack">
            <div className="qz-field">
              <label className="qz-label" htmlFor="fp-email">{t('auth.email')}</label>
              <input
                id="fp-email"
                type="email"
                required
                className="qz-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="qz-btn qz-btn-primary">{t('auth.sendReset')}</button>
          </form>
        )}
        <Link to="/login">{t('app.back')}</Link>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      pushToast(error.message, 'error');
      return;
    }
    pushToast('Password updated.', 'success');
    navigate('/home', { replace: true });
  }

  return (
    <div className="qz-container" style={{ maxWidth: 440, marginTop: 40 }}>
      <div className="qz-card qz-stack">
        <h1>{t('auth.resetPassword')}</h1>
        <form onSubmit={handleSubmit} className="qz-stack">
          <div className="qz-field">
            <label className="qz-label" htmlFor="rp-pass">{t('auth.password')}</label>
            <input
              id="rp-pass"
              type="password"
              minLength={8}
              required
              className="qz-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="qz-btn qz-btn-primary">{t('app.save')}</button>
        </form>
      </div>
    </div>
  );
}

export function OnboardingPage() {
  const { profile, refreshAuth } = useAuth();
  const { t, pick, locale, setLocale } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Array<{ id: string; name_en: string; name_hi: string }>>([]);
  const [subcategories, setSubcategories] = useState<Array<{ id: string; category_id: string }>>([]);
  const [exams, setExams] = useState<Array<{ id: string; subcategory_id: string | null; name_en: string; name_hi: string }>>([]);
  const [loadingTax, setLoadingTax] = useState(true);

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [categoryId, setCategoryId] = useState(profile?.target_category_id ?? '');
  const [examId, setExamId] = useState(profile?.target_exam_id ?? '');
  const [examDate, setExamDate] = useState(profile?.exam_date ?? '');
  const [dailyGoal, setDailyGoal] = useState(String(profile?.daily_goal_questions ?? 20));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [{ data: cats }, { data: subs }, { data: exs }] = await Promise.all([
          supabase.from('categories').select('id, name_en, name_hi').eq('is_active', true).order('sort_order'),
          supabase.from('subcategories').select('id, category_id').eq('is_active', true),
          supabase.from('exams').select('id, subcategory_id, name_en, name_hi').eq('is_active', true).order('name_en'),
        ]);
        setCategories(cats ?? []);
        setSubcategories(subs ?? []);
        setExams(exs ?? []);
        if (!categoryId && cats && cats.length > 0) {
          setCategoryId(cats[0].id);
        }
      } finally {
        setLoadingTax(false);
      }
    })();
  }, [categoryId]);

  const filteredExams = exams.filter((e) => {
    if (!categoryId) return true;
    const subIds = new Set(subcategories.filter((s) => s.category_id === categoryId).map((s) => s.id));
    return e.subcategory_id ? subIds.has(e.subcategory_id) : false;
  });

  useEffect(() => {
    if (filteredExams.length > 0 && !filteredExams.some((e) => e.id === examId)) {
      setExamId(filteredExams[0].id);
    }
  }, [categoryId, filteredExams, examId]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.rpc('complete_onboarding', {
        p_full_name: fullName,
        p_handle: handle,
        p_target_category_id: (categoryId || null) as unknown as string,
        p_target_exam_id: (examId || null) as unknown as string,
        p_exam_date: examDate || undefined,
        p_daily_goal: Number(dailyGoal) || 20,
        p_language: locale,
      });
      if (error) {
        pushToast(error.message, 'error');
        return;
      }
      await refreshAuth();
      pushToast('Profile saved.', 'success');
      navigate('/home', { replace: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="qz-container" style={{ maxWidth: 540, marginTop: 24 }}>
      <div className="qz-card qz-stack">
        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <h1>{t('onboarding.title')}</h1>
          <button
            type="button"
            className="qz-btn qz-btn-secondary qz-btn-sm"
            onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
          >
            {locale === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>
        <p className="qz-muted">{t('onboarding.subtitle')}</p>

        {!loadingTax && exams.length === 0 && (
          <EmptyState title={t('app.emptyTitle')} description={t('onboarding.noExamsYet')} />
        )}

        <form onSubmit={handleSave} className="qz-stack">
          <div className="qz-field">
            <label className="qz-label" htmlFor="ob-name">{t('auth.fullName')}</label>
            <input
              id="ob-name"
              type="text"
              className="qz-input"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="qz-field">
            <label className="qz-label" htmlFor="ob-handle">{t('onboarding.handle')}</label>
            <input
              id="ob-handle"
              type="text"
              className="qz-input"
              placeholder="e.g. rahul_ssc25"
              value={handle}
              onChange={(e) => setHandle(e.target.value.toLowerCase())}
            />
            <span className="qz-muted">{t('onboarding.handleHint')}</span>
          </div>

          {categories.length > 0 && (
            <div className="qz-field">
              <label className="qz-label" htmlFor="ob-cat">{t('onboarding.category')}</label>
              <select
                id="ob-cat"
                className="qz-select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pick(c.name_en, c.name_hi)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filteredExams.length > 0 && (
            <div className="qz-field">
              <label className="qz-label" htmlFor="ob-exam">{t('onboarding.exam')}</label>
              <select
                id="ob-exam"
                className="qz-select"
                value={examId}
                onChange={(e) => setExamId(e.target.value)}
              >
                {filteredExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {pick(ex.name_en, ex.name_hi)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="qz-grid-2">
            <div className="qz-field">
              <label className="qz-label" htmlFor="ob-date">{t('onboarding.examDate')}</label>
              <input
                id="ob-date"
                type="date"
                className="qz-input"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </div>

            <div className="qz-field">
              <label className="qz-label" htmlFor="ob-goal">{t('onboarding.dailyGoal')}</label>
              <input
                id="ob-goal"
                type="number"
                min={1}
                max={500}
                className="qz-input tabular-nums"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(e.target.value)}
              />
            </div>
          </div>

          <button type="submit" className="qz-btn qz-btn-primary" disabled={saving}>
            {saving ? t('app.loading') : t('onboarding.finish')}
          </button>
        </form>
      </div>
    </div>
  );
}
