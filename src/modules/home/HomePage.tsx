import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconArrowRight, IconBolt, IconClipboardCheck, IconRepeat } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { daysUntil, formatScore } from '@/core/format';
import { runHook } from '@/core/hooksApi';
import { EmptyState, SkeletonList, StatusChip } from '@/components/ui';

interface HomeSummary {
  examNameEn: string | null;
  examNameHi: string | null;
  publishedQuestionsCount: number;
  publishedTestsCount: number;
  todayQuestions: number;
  mistakesDue: number;
  lastTest: {
    attempt_id: string;
    test_title_en: string | null;
    test_title_hi: string | null;
    score: number;
    max_score: number;
    accuracy_percent: number;
  } | null;
}

export function HomePage() {
  const { profile, user, isModuleEnabled } = useAuth();
  const { t, pick } = useI18n();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<HomeSummary>({
    examNameEn: null,
    examNameHi: null,
    publishedQuestionsCount: 0,
    publishedTestsCount: 0,
    todayQuestions: 0,
    mistakesDue: 0,
    lastTest: null,
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const examId = profile?.target_exam_id ?? null;

        const [examRes, qCountRes, tCountRes, analyticsRes] = await Promise.all([
          examId
            ? supabase.from('exams').select('name_en, name_hi').eq('id', examId).maybeSingle()
            : Promise.resolve({ data: null }),
          examId
            ? supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED').eq('exam_id', examId)
            : supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED'),
          examId
            ? supabase.from('tests').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED').eq('exam_id', examId)
            : supabase.from('tests').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED'),
          isModuleEnabled('analytics') ? supabase.rpc('get_student_analytics') : Promise.resolve({ data: null }),
        ]);

        if (!active) return;
        const analyticsData = (analyticsRes.data ?? {}) as {
          today_questions?: number;
          mistakes_due?: number;
          recent_attempts?: HomeSummary['lastTest'][];
        };

        setSummary({
          examNameEn: examRes.data?.name_en ?? null,
          examNameHi: examRes.data?.name_hi ?? null,
          publishedQuestionsCount: qCountRes.count ?? 0,
          publishedTestsCount: tCountRes.count ?? 0,
          todayQuestions: analyticsData.today_questions ?? 0,
          mistakesDue: analyticsData.mistakes_due ?? 0,
          lastTest: analyticsData.recent_attempts?.[0] ?? null,
        });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, profile?.target_exam_id, isModuleEnabled]);

  const goal = profile?.daily_goal_questions ?? 20;
  const pct = Math.min(100, Math.round((summary.todayQuestions / Math.max(1, goal)) * 100));
  const leftDays = daysUntil(profile?.exam_date);
  const hookNodes = user ? runHook('extendHome', { userId: user.id }) : [];

  if (loading) {
    return (
      <div className="qz-container qz-stack">
        <SkeletonList count={3} />
      </div>
    );
  }

  return (
    <div className="qz-container qz-stack">
      <div className="qz-card qz-stack">
        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h1>
              {t('home.greeting')} {profile?.full_name || profile?.handle || 'Student'}
            </h1>
            <p className="qz-muted" style={{ marginTop: 4 }}>
              {summary.examNameEn ? pick(summary.examNameEn, summary.examNameHi) : t('home.noTargetExam')}
              {leftDays !== null ? ` · ${leftDays} ${t('home.daysLeft')}` : ''}
            </p>
          </div>
          <Link to="/onboarding" className="qz-btn qz-btn-secondary qz-btn-sm">
            {t('profile.editGoal')}
          </Link>
        </div>

        <div className="qz-stack" style={{ gap: 6 }}>
          <div className="qz-row" style={{ justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}>
            <span>{t('home.dailyGoal')}</span>
            <span className="tabular-nums" style={{ fontWeight: 600 }}>
              {summary.todayQuestions} / {goal} {t('home.questionsSolved')}
            </span>
          </div>
          <div className="qz-progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="qz-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {summary.publishedQuestionsCount === 0 && summary.publishedTestsCount === 0 ? (
        <EmptyState
          title={t('app.comingSoon')}
          description="No published questions or mock tests are available for your selected exam yet."
          action={
            <Link to="/onboarding" className="qz-btn qz-btn-primary">
              {t('app.pickAnotherExam')}
            </Link>
          }
        />
      ) : (
        <div className="qz-grid-2">
          <div className="qz-card qz-stack">
            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <h3>{t('nav.practice')}</h3>
              <StatusChip label={`${summary.publishedQuestionsCount} Qs`} tone="primary" />
            </div>
            <p className="qz-muted">Topic, chapter, subject, or PYQ practice with instant learning mode.</p>
            <Link to="/practice" className="qz-btn qz-btn-primary">
              <IconBolt size={18} aria-hidden="true" />
              {t('home.startPractice')}
            </Link>
          </div>

          <div className="qz-card qz-stack">
            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <h3>{t('cbt.mockTest')}</h3>
              <StatusChip label={`${summary.publishedTestsCount} Tests`} tone="info" />
            </div>
            <p className="qz-muted">Timed CBT mock tests with server scoring and immutable result snapshots.</p>
            <Link to="/test" className="qz-btn qz-btn-secondary">
              <IconClipboardCheck size={18} aria-hidden="true" />
              {t('home.browseTests')}
            </Link>
          </div>
        </div>
      )}

      <div className="qz-grid-2">
        {isModuleEnabled('mistakes') && (
          <div className="qz-card qz-row" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>{t('home.mistakesDue')}</strong>
              <div className="qz-muted tabular-nums">{summary.mistakesDue}</div>
            </div>
            <Link to="/mistakes" className="qz-btn qz-btn-secondary qz-btn-sm">
              <IconRepeat size={16} aria-hidden="true" />
              {t('home.reviseNow')}
            </Link>
          </div>
        )}

        {summary.lastTest && (
          <div className="qz-card qz-row" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>{t('home.lastTest')}</strong>
              <div className="qz-muted tabular-nums">
                {pick(summary.lastTest.test_title_en, summary.lastTest.test_title_hi)} ·{' '}
                {formatScore(summary.lastTest.score)}/{formatScore(summary.lastTest.max_score)} ·{' '}
                {summary.lastTest.accuracy_percent}%
              </div>
            </div>
            <Link to={`/results/${summary.lastTest.attempt_id}`} className="qz-btn qz-btn-ghost qz-btn-sm">
              <IconArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>

      {hookNodes}
    </div>
  );
}
