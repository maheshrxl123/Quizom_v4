import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { IconCheck, IconRepeat, IconTrash } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { formatDateShort, formatDurationSeconds, formatScore } from '@/core/format';
import { EmptyState, SkeletonList, StatusChip, useToast } from '@/components/ui';

export function MistakeVaultPage() {
  const { user, isModuleEnabled } = useAuth();
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'ACTIVE' | 'MASTERED'>('ACTIVE');
  const [reasons, setReasons] = useState<Array<{ key: string; label_en: string; label_hi: string }>>([]);
  const [items, setItems] = useState<
    Array<{
      id: string;
      question_id: string;
      reason_key: string | null;
      status: string;
      times_missed: number;
      last_missed_at: string;
      stem_en: string;
      stem_hi: string | null;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!user) return;
    setLoading(true);
    try {
      const [{ data: rData }, { data: mData }] = await Promise.all([
        supabase.from('mistake_reasons').select('*').order('sort_order'),
        supabase
          .from('mistakes')
          .select('id, question_id, reason_key, status, times_missed, last_missed_at')
          .eq('user_id', user.id)
          .order('last_missed_at', { ascending: false }),
      ]);
      setReasons(rData ?? []);

      const qIds = (mData ?? []).map((m) => m.question_id);
      const stems: Record<string, { stem_en: string; stem_hi: string | null }> = {};
      if (qIds.length > 0) {
        const { data: qvs } = await supabase
          .from('question_versions')
          .select('question_id, stem_en, stem_hi, version')
          .in('question_id', qIds)
          .order('version', { ascending: false });
        for (const qv of qvs ?? []) {
          if (!stems[qv.question_id]) {
            stems[qv.question_id] = { stem_en: qv.stem_en, stem_hi: qv.stem_hi };
          }
        }
      }

      setItems(
        (mData ?? []).map((m) => ({
          ...m,
          stem_en: stems[m.question_id]?.stem_en ?? 'Question unavailable',
          stem_hi: stems[m.question_id]?.stem_hi ?? null,
        })),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!isModuleEnabled('mistakes')) {
    return (
      <div className="qz-container">
        <EmptyState title={t('app.moduleDisabled')} />
      </div>
    );
  }

  async function updateMistake(id: string, reasonKey: string | null, status?: string) {
    const { error } = await supabase.rpc('update_mistake_state', {
      p_mistake_id: id,
      p_reason_key: reasonKey ?? undefined,
      p_status: status ?? undefined,
    });
    if (error) {
      pushToast(error.message, 'error');
      return;
    }
    await load();
    pushToast('Mistake updated.', 'success');
  }

  const visible = items.filter((i) => i.status === tab);

  return (
    <div className="qz-container qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('mistakes.title')}</h1>
        <Link to="/practice?mode=mistake" className="qz-btn qz-btn-primary qz-btn-sm">
          <IconRepeat size={16} aria-hidden="true" />
          {t('mistakes.retestMistakes')}
        </Link>
      </div>

      <div className="qz-row">
        <button
          type="button"
          className={`qz-btn qz-btn-sm ${tab === 'ACTIVE' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
          onClick={() => setTab('ACTIVE')}
        >
          {t('mistakes.active')} ({items.filter((i) => i.status === 'ACTIVE').length})
        </button>
        <button
          type="button"
          className={`qz-btn qz-btn-sm ${tab === 'MASTERED' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
          onClick={() => setTab('MASTERED')}
        >
          {t('mistakes.mastered')} ({items.filter((i) => i.status === 'MASTERED').length})
        </button>
      </div>

      {loading ? (
        <SkeletonList count={3} />
      ) : visible.length === 0 ? (
        <EmptyState title={t('app.emptyTitle')} description={t('mistakes.empty')} />
      ) : (
        visible.map((m) => (
          <div key={m.id} className="qz-card qz-stack">
            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <StatusChip label={`Missed ${m.times_missed}x`} tone="warning" />
              <span className="qz-muted">{formatDateShort(m.last_missed_at)}</span>
            </div>
            <div>{pick(m.stem_en, m.stem_hi)}</div>
            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <select
                aria-label={t('mistakes.reason')}
                className="qz-select"
                style={{ maxWidth: 260 }}
                value={m.reason_key ?? ''}
                onChange={(e) => void updateMistake(m.id, e.target.value || null)}
              >
                <option value="">-- {t('mistakes.reason')} --</option>
                {reasons.map((r) => (
                  <option key={r.key} value={r.key}>{pick(r.label_en, r.label_hi)}</option>
                ))}
              </select>

              {m.status === 'ACTIVE' && (
                <button
                  type="button"
                  className="qz-btn qz-btn-secondary qz-btn-sm"
                  onClick={() => void updateMistake(m.id, null, 'MASTERED')}
                >
                  <IconCheck size={16} aria-hidden="true" />
                  {t('mistakes.markMastered')}
                </button>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function BookmarksPage() {
  const { user } = useAuth();
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [rows, setRows] = useState<Array<{ id: string; target_id: string; stem_en: string; stem_hi: string | null }>>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!user) return;
    setLoading(true);
    try {
      const { data: bks } = await supabase
        .from('bookmarks')
        .select('id, target_id')
        .eq('user_id', user.id)
        .eq('target_type', 'question')
        .order('created_at', { ascending: false });

      const qIds = (bks ?? []).map((b) => b.target_id);
      const stems: Record<string, { stem_en: string; stem_hi: string | null }> = {};
      if (qIds.length > 0) {
        const { data: qvs } = await supabase
          .from('question_versions')
          .select('question_id, stem_en, stem_hi, version')
          .in('question_id', qIds)
          .order('version', { ascending: false });
        for (const qv of qvs ?? []) {
          if (!stems[qv.question_id]) stems[qv.question_id] = { stem_en: qv.stem_en, stem_hi: qv.stem_hi };
        }
      }
      setRows(
        (bks ?? []).map((b) => ({
          id: b.id,
          target_id: b.target_id,
          stem_en: stems[b.target_id]?.stem_en ?? 'Question',
          stem_hi: stems[b.target_id]?.stem_hi ?? null,
        })),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function removeBookmark(targetId: string) {
    const { error } = await supabase.rpc('toggle_bookmark', { p_target_type: 'question', p_target_id: targetId });
    if (error) pushToast(error.message, 'error');
    else await load();
  }

  return (
    <div className="qz-container qz-stack">
      <h1>{t('bookmarks.title')}</h1>
      {loading ? (
        <SkeletonList count={2} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('app.emptyTitle')} description={t('bookmarks.empty')} />
      ) : (
        rows.map((r) => (
          <div key={r.id} className="qz-card qz-row" style={{ justifyContent: 'space-between' }}>
            <div style={{ flex: 1 }}>{pick(r.stem_en, r.stem_hi)}</div>
            <button
              type="button"
              className="qz-btn qz-btn-ghost qz-btn-sm"
              aria-label={t('app.delete')}
              onClick={() => void removeBookmark(r.target_id)}
            >
              <IconTrash size={16} aria-hidden="true" />
            </button>
          </div>
        ))
      )}
    </div>
  );
}

export function AnalyticsPage() {
  const { isModuleEnabled } = useAuth();
  const { t, pick } = useI18n();
  const [data, setData] = useState<{
    total_tests: number;
    total_practice_answered: number;
    avg_accuracy_percent: number;
    avg_time_seconds: number;
    today_questions: number;
    mistakes_due: number;
    weak_topics: Array<{ topic_id: string; name_en: string; name_hi: string; attempts_count: number; accuracy_percent: number }>;
    recent_attempts: Array<{ attempt_id: string; test_title_en: string | null; score: number; max_score: number; accuracy_percent: number; created_at: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isModuleEnabled('analytics')) {
      setLoading(false);
      return;
    }
    supabase
      .rpc('get_student_analytics')
      .then(({ data: res }) => {
        setData((res ?? null) as typeof data);
        setLoading(false);
      });
  }, [isModuleEnabled]);

  if (!isModuleEnabled('analytics')) {
    return (
      <div className="qz-container">
        <EmptyState title={t('app.moduleDisabled')} />
      </div>
    );
  }
  if (loading) {
    return (
      <div className="qz-container">
        <SkeletonList count={3} />
      </div>
    );
  }

  const topicChartData = (data?.weak_topics ?? []).slice(0, 8).map((tp) => ({
    name: pick(tp.name_en, tp.name_hi),
    accuracy: Number(tp.accuracy_percent),
  }));

  const trendData = [...(data?.recent_attempts ?? [])]
    .reverse()
    .map((a, i) => ({
      label: a.test_title_en || `Test ${i + 1}`,
      accuracy: Number(a.accuracy_percent),
      score: Number(formatScore(a.score)),
    }));

  return (
    <div className="qz-container qz-stack">
      <h1>{t('analytics.title')}</h1>

      <div className="qz-grid-3">
        <div className="qz-card">
          <div className="qz-muted">{t('analytics.testsTaken')}</div>
          <strong className="tabular-nums" style={{ fontSize: 'var(--text-2xl)' }}>{data?.total_tests ?? 0}</strong>
        </div>
        <div className="qz-card">
          <div className="qz-muted">{t('analytics.practiceSolved')}</div>
          <strong className="tabular-nums" style={{ fontSize: 'var(--text-2xl)' }}>{data?.total_practice_answered ?? 0}</strong>
        </div>
        <div className="qz-card">
          <div className="qz-muted">{t('analytics.avgAccuracy')}</div>
          <strong className="tabular-nums" style={{ fontSize: 'var(--text-2xl)' }}>{data?.avg_accuracy_percent ?? 0}%</strong>
        </div>
      </div>

      <div className="qz-card qz-row" style={{ justifyContent: 'space-between' }}>
        <span>{t('analytics.avgTime')}: <strong className="tabular-nums">{formatDurationSeconds(data?.avg_time_seconds ?? 0)}</strong></span>
        <span>{t('home.mistakesDue')}: <strong className="tabular-nums">{data?.mistakes_due ?? 0}</strong></span>
      </div>

      {topicChartData.length === 0 && trendData.length === 0 ? (
        <EmptyState
          title={t('app.emptyTitle')}
          description="Complete a practice session or CBT mock test to see accuracy trends and topic breakdowns."
        />
      ) : (
        <div className="qz-grid-2">
          {topicChartData.length > 0 && (
            <div className="qz-card qz-stack">
              <h3>{t('analytics.weakTopics')}</h3>
              <p className="qz-muted">
                Lowest accuracy topic: {topicChartData[0].name} ({topicChartData[0].accuracy}%).
              </p>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer>
                  <BarChart data={topicChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="accuracy" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {trendData.length > 0 && (
            <div className="qz-card qz-stack">
              <h3>{t('analytics.trend')}</h3>
              <p className="qz-muted">
                Latest test accuracy: {trendData[trendData.length - 1].accuracy}%.
              </p>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer>
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="accuracy" stroke="#16A34A" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ReviseHubPage() {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'mistakes' | 'bookmarks' | 'analytics'>('mistakes');
  return (
    <div className="qz-stack">
      <div className="qz-container" style={{ paddingBottom: 0 }}>
        <div className="qz-row">
          <button
            type="button"
            className={`qz-btn qz-btn-sm ${subTab === 'mistakes' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setSubTab('mistakes')}
          >
            {t('nav.mistakes')}
          </button>
          <button
            type="button"
            className={`qz-btn qz-btn-sm ${subTab === 'bookmarks' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setSubTab('bookmarks')}
          >
            {t('nav.bookmarks')}
          </button>
          <button
            type="button"
            className={`qz-btn qz-btn-sm ${subTab === 'analytics' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setSubTab('analytics')}
          >
            {t('nav.analytics')}
          </button>
        </div>
      </div>
      {subTab === 'mistakes' && <MistakeVaultPage />}
      {subTab === 'bookmarks' && <BookmarksPage />}
      {subTab === 'analytics' && <AnalyticsPage />}
    </div>
  );
}
