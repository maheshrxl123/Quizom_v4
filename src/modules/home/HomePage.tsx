import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconArrowRight,
  IconBook,
  IconClipboardCheck,
  IconRefresh,
  IconTarget,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { EmptyState, ErrorState, SkeletonList, StatusChip } from '@/components/ui';
import { formatPercent, formatScore } from '@/core/format';

interface AnalyticsSummary {
  total_tests: number;
  total_practice_answered: number;
  avg_accuracy_percent: number;
  today_questions: number;
  mistakes_due: number;
  recent_attempts: Array<{
    attempt_id: string;
    test_title_en: string;
    test_title_hi: string | null;
    score: number;
    max_score: number;
    accuracy_percent: number;
    passed: boolean;
    created_at: string;
  }>;
}

export function HomePage() {
  const { profile, isModuleEnabled } = useAuth();
  const { t, pick } = useI18n();
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [targetExam, setTargetExam] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      if (isModuleEnabled('analytics')) {
        const { data: res, error } = await supabase.rpc('get_student_analytics');
        if (error) throw error;
        setData(res as unknown as AnalyticsSummary);
      } else {
        setData(null);
      }
      if (profile?.target_exam_id) {
        const { data: ex } = await supabase
          .from('exams')
          .select('name_en, name_hi')
          .eq('id', profile.target_exam_id)
          .maybeSingle();
        if (ex) setTargetExam(pick(ex.name_en, ex.name_hi));
      } else {
        setTargetExam(null);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.target_exam_id, pick]);

  const goal = profile?.daily_goal_questions ?? 20;
  const doneToday = data?.today_questions ?? 0;
  const pct = Math.min(100, Math.round((doneToday / Math.max(1, goal)) * 100));
  const lastAttempt = data?.recent_attempts?.[0];
  const hasActivity = Boolean(data && (data.total_tests > 0 || data.total_practice_answered > 0));

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">
            {t('home.greeting')}
            {profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}
          </h1>
          <p className="qz-page-subtitle">
            {targetExam ? targetExam : t('app.tagline')}
          </p>
        </div>
      </div>

      {/* Daily Goal & Primary Study CTA (PRD 9.1) */}
      <div className="qz-card qz-stack">
        <div className="qz-row-between">
          <div className="qz-row">
            <IconTarget size={20} color="var(--primary)" />
            <span style={{ fontWeight: 600 }}>{t('home.todayGoal')}</span>
          </div>
          <span className="tabular-nums" style={{ fontWeight: 600, fontSize: 15 }}>
            {doneToday} / {goal} {t('home.questionsDone')} ({pct}%)
          </span>
        </div>
        <div
          className="qz-progress"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t('home.todayGoal')}
        >
          <div className="qz-progress-bar" style={{ width: `${pct}%` }} />
        </div>
        <div className="qz-row">
          {isModuleEnabled('practice') && (
            <Link to="/practice" className="qz-btn qz-btn-primary qz-btn-mobile-full">
              <IconBook size={18} />
              {t('home.startPractice')}
            </Link>
          )}
          {isModuleEnabled('cbt') && (
            <Link to="/test" className="qz-btn qz-btn-secondary qz-btn-mobile-full">
              <IconClipboardCheck size={18} />
              {t('home.takeMock')}
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonList rows={2} />
      ) : err ? (
        <ErrorState message={err} onRetry={() => void load()} />
      ) : !hasActivity ? (
        <EmptyState
          title={t('home.noActivityTitle')}
          body={t('home.noActivityBody')}
          icon={<IconBook size={24} />}
        />
      ) : (
        <div className="qz-grid-2">
          {isModuleEnabled('mistakes') && (
            <div className="qz-card qz-stack-sm">
              <div className="qz-row-between">
                <span className="qz-kpi-label" style={{ marginBottom: 0 }}>
                  {t('home.mistakesDue')}
                </span>
                <IconRefresh size={18} color="var(--warning)" />
              </div>
              <div className="qz-kpi-value">{data?.mistakes_due ?? 0}</div>
              <div>
                <Link to="/revise" className="qz-btn qz-btn-secondary qz-btn-sm">
                  {t('home.reviewMistakes')} <IconArrowRight size={15} />
                </Link>
              </div>
            </div>
          )}

          {lastAttempt && (
            <div className="qz-card qz-stack-sm">
              <div className="qz-row-between">
                <span className="qz-kpi-label" style={{ marginBottom: 0 }}>
                  {t('home.lastTest')}
                </span>
                <StatusChip status={lastAttempt.passed ? 'PASSED' : 'REVIEW'} />
              </div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>
                {pick(lastAttempt.test_title_en, lastAttempt.test_title_hi)}
              </div>
              <div className="qz-meta-row tabular-nums">
                <span>
                  {formatScore(lastAttempt.score)} / {formatScore(lastAttempt.max_score)}
                </span>
                <span className="qz-meta-sep">·</span>
                <span>{formatPercent(lastAttempt.accuracy_percent)}</span>
              </div>
              <div>
                <Link to={`/results/${lastAttempt.attempt_id}`} className="qz-btn qz-btn-secondary qz-btn-sm">
                  {t('cbt.resultTitle')} <IconArrowRight size={15} />
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
