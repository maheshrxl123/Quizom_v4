import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconArchive,
  IconBookmark,
  IconChartBar,
  IconCheck,
  IconRefresh,
  IconRotateClockwise,
  IconTrash,
} from '@tabler/icons-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { EmptyState, ErrorState, SkeletonList, StatusChip, useToast } from '@/components/ui';
import { formatDurationSeconds, formatPercent } from '@/core/format';

// ---------------------------------------------------------------------------
// Revise Hub (combines Mistakes, Bookmarks & Analytics tabs cleanly)
// ---------------------------------------------------------------------------
export function ReviseHubPage() {
  const { isModuleEnabled } = useAuth();
  const { t } = useI18n();
  const mistakesOn = isModuleEnabled('mistakes');
  const analyticsOn = isModuleEnabled('analytics');
  const [tab, setTab] = useState<'mistakes' | 'bookmarks' | 'analytics'>(
    mistakesOn ? 'mistakes' : analyticsOn ? 'analytics' : 'bookmarks',
  );

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('revise.title')}</h1>
        </div>
      </div>

      <div className="qz-tabs" role="tablist">
        {mistakesOn && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mistakes'}
            className={`qz-tab ${tab === 'mistakes' ? 'active' : ''}`}
            onClick={() => setTab('mistakes')}
          >
            {t('revise.mistakes')}
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'bookmarks'}
          className={`qz-tab ${tab === 'bookmarks' ? 'active' : ''}`}
          onClick={() => setTab('bookmarks')}
        >
          {t('revise.bookmarks')}
        </button>
        {analyticsOn && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'analytics'}
            className={`qz-tab ${tab === 'analytics' ? 'active' : ''}`}
            onClick={() => setTab('analytics')}
          >
            {t('revise.analytics')}
          </button>
        )}
      </div>

      {tab === 'mistakes' && mistakesOn && <MistakeVaultPage embedded />}
      {tab === 'bookmarks' && <BookmarksPage embedded />}
      {tab === 'analytics' && analyticsOn && <AnalyticsPage embedded />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// RV1 & RV2: Mistake Vault
// ---------------------------------------------------------------------------
interface MistakeRow {
  id: string;
  question_id: string;
  reason_key: string | null;
  status: string;
  times_missed: number;
  last_missed_at: string;
  stem_en?: string;
  stem_hi?: string | null;
}

interface ReasonRow {
  key: string;
  label_en: string;
  label_hi: string;
}

export function MistakeVaultPage({ embedded = false }: { embedded?: boolean }) {
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [statusTab, setStatusTab] = useState<'ACTIVE' | 'MASTERED' | 'ARCHIVED'>('ACTIVE');
  const [reasonFilter, setReasonFilter] = useState<string>('');
  const [mistakes, setMistakes] = useState<MistakeRow[]>([]);
  const [reasons, setReasons] = useState<ReasonRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: mRows }, { data: rRows }] = await Promise.all([
      supabase
        .from('mistakes')
        .select('id, question_id, reason_key, status, times_missed, last_missed_at')
        .eq('status', statusTab)
        .order('last_missed_at', { ascending: false }),
      supabase.from('mistake_reasons').select('key, label_en, label_hi').order('sort_order'),
    ]);

    const qIds = (mRows ?? []).map((m) => m.question_id);
    const stemByQ: Record<string, { stem_en: string; stem_hi: string | null }> = {};
    if (qIds.length > 0) {
      const { data: qvs } = await supabase
        .from('question_versions')
        .select('question_id, stem_en, stem_hi')
        .in('question_id', qIds);
      for (const qv of qvs ?? []) {
        stemByQ[qv.question_id] = { stem_en: qv.stem_en, stem_hi: qv.stem_hi };
      }
    }

    setMistakes(
      (mRows ?? []).map((m) => ({
        ...m,
        stem_en: stemByQ[m.question_id]?.stem_en ?? 'Question',
        stem_hi: stemByQ[m.question_id]?.stem_hi ?? null,
      })),
    );
    setReasons(rRows ?? []);
    setLoading(false);
  }, [statusTab]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateMistake = async (id: string, patch: { reason_key?: string; status?: string }) => {
    const { error } = await supabase.rpc('update_mistake_state', {
      p_mistake_id: id,
      p_reason_key: patch.reason_key,
      p_status: patch.status,
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(t('app.saved'), 'success');
    void load();
  };

  const visible = reasonFilter ? mistakes.filter((m) => m.reason_key === reasonFilter) : mistakes;

  return (
    <div className="qz-stack">
      {!embedded && (
        <div className="qz-page-header">
          <h1 className="qz-page-title">{t('revise.mistakes')}</h1>
        </div>
      )}

      <div className="qz-row-between">
        <div className="qz-row">
          {(['ACTIVE', 'MASTERED', 'ARCHIVED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`qz-btn qz-btn-sm ${statusTab === st ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
              onClick={() => setStatusTab(st)}
            >
              {st === 'ACTIVE'
                ? t('revise.active')
                : st === 'MASTERED'
                  ? t('revise.mastered')
                  : t('revise.archived')}
            </button>
          ))}
        </div>

        <div className="qz-row">
          <select
            className="qz-select"
            style={{ width: 'auto', minWidth: 160 }}
            value={reasonFilter}
            aria-label="Filter by mistake reason"
            onChange={(e) => setReasonFilter(e.target.value)}
          >
            <option value="">All reasons</option>
            {reasons.map((r) => (
              <option key={r.key} value={r.key}>
                {pick(r.label_en, r.label_hi)}
              </option>
            ))}
          </select>

          {statusTab === 'ACTIVE' && mistakes.length > 0 && (
            <Link to="/practice?mode=mistake" className="qz-btn qz-btn-primary qz-btn-sm">
              <IconRefresh size={15} />
              {t('revise.retestMistakes')}
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : visible.length === 0 ? (
        <EmptyState title={t('revise.emptyMistakesTitle')} body={t('revise.emptyMistakesBody')} />
      ) : (
        <div className="qz-stack-sm">
          {visible.map((m) => (
            <div key={m.id} className="qz-card-tight qz-stack-sm">
              <div className="qz-row-between">
                <div className="qz-row">
                  <StatusChip status={m.status} />
                  <span className="qz-muted tabular-nums">Missed {m.times_missed}×</span>
                </div>
                <div className="qz-row">
                  {m.status === 'ACTIVE' && (
                    <>
                      <button
                        type="button"
                        className="qz-btn qz-btn-secondary qz-btn-sm"
                        onClick={() => void updateMistake(m.id, { status: 'MASTERED' })}
                      >
                        <IconCheck size={15} />
                        {t('revise.markMastered')}
                      </button>
                      <button
                        type="button"
                        className="qz-btn qz-btn-ghost qz-btn-sm"
                        onClick={() => void updateMistake(m.id, { status: 'ARCHIVED' })}
                        aria-label={t('revise.archive')}
                        title={t('revise.archive')}
                      >
                        <IconArchive size={15} />
                      </button>
                    </>
                  )}
                  {m.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      className="qz-btn qz-btn-secondary qz-btn-sm"
                      onClick={() => void updateMistake(m.id, { status: 'ACTIVE' })}
                    >
                      <IconRotateClockwise size={15} />
                      {t('revise.restoreActive')}
                    </button>
                  )}
                </div>
              </div>
              <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{pick(m.stem_en, m.stem_hi)}</div>
              <div className="qz-row" style={{ alignItems: 'center' }}>
                <label className="qz-label" htmlFor={`reason-${m.id}`}>
                  {t('revise.whyMissed')}
                </label>
                <select
                  id={`reason-${m.id}`}
                  className="qz-select"
                  style={{ width: 'auto', minWidth: 200, maxWidth: '100%' }}
                  value={m.reason_key ?? ''}
                  onChange={(e) => void updateMistake(m.id, { reason_key: e.target.value })}
                >
                  <option value="">—</option>
                  {reasons.map((r) => (
                    <option key={r.key} value={r.key}>
                      {pick(r.label_en, r.label_hi)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// RV3: Bookmarks
// ---------------------------------------------------------------------------
interface BookmarkView {
  id: string;
  target_id: string;
  stem_en: string;
  stem_hi: string | null;
}

export function BookmarksPage({ embedded = false }: { embedded?: boolean }) {
  const { t, pick } = useI18n();
  const [items, setItems] = useState<BookmarkView[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: bms } = await supabase
      .from('bookmarks')
      .select('id, target_id')
      .eq('target_type', 'question')
      .order('created_at', { ascending: false });
    const qIds = (bms ?? []).map((b) => b.target_id);
    const stems: Record<string, { stem_en: string; stem_hi: string | null }> = {};
    if (qIds.length > 0) {
      const { data: qvs } = await supabase
        .from('question_versions')
        .select('question_id, stem_en, stem_hi')
        .in('question_id', qIds);
      for (const qv of qvs ?? []) {
        stems[qv.question_id] = { stem_en: qv.stem_en, stem_hi: qv.stem_hi };
      }
    }
    setItems(
      (bms ?? []).map((b) => ({
        id: b.id,
        target_id: b.target_id,
        stem_en: stems[b.target_id]?.stem_en ?? 'Bookmarked Question',
        stem_hi: stems[b.target_id]?.stem_hi ?? null,
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (targetId: string) => {
    await supabase.rpc('toggle_bookmark', { p_target_type: 'question', p_target_id: targetId });
    void load();
  };

  return (
    <div className="qz-stack">
      {!embedded && (
        <div className="qz-page-header">
          <h1 className="qz-page-title">{t('revise.bookmarks')}</h1>
        </div>
      )}
      {loading ? (
        <SkeletonList rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('revise.emptyBookmarksTitle')}
          body={t('revise.emptyBookmarksBody')}
          icon={<IconBookmark size={24} />}
        />
      ) : (
        <div className="qz-stack-sm">
          {items.map((item) => (
            <div key={item.id} className="qz-card-tight qz-row-between">
              <div style={{ flex: 1, fontWeight: 500, wordBreak: 'break-word' }}>
                {pick(item.stem_en, item.stem_hi)}
              </div>
              <button
                type="button"
                className="qz-btn qz-btn-ghost qz-btn-icon"
                onClick={() => void remove(item.target_id)}
                aria-label="Remove bookmark"
              >
                <IconTrash size={17} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// AN1: Basic Analytics (Recharts + Accessible Text/Table Alternative)
// ---------------------------------------------------------------------------
interface AnalyticsPayload {
  total_tests: number;
  total_practice_answered: number;
  avg_accuracy_percent: number;
  avg_time_seconds: number;
  mistakes_due: number;
  weak_topics: Array<{
    topic_id: string;
    name_en: string;
    name_hi: string | null;
    attempts_count: number;
    correct_count: number;
    accuracy_percent: number;
  }>;
}

export function AnalyticsPage({ embedded = false }: { embedded?: boolean }) {
  const { t, pick } = useI18n();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('get_student_analytics').then(({ data: d, error }) => {
      if (error) setErr(error.message);
      else setData(d as unknown as AnalyticsPayload);
      setLoading(false);
    });
  }, []);

  if (loading) return <SkeletonList rows={3} />;
  if (err) return <ErrorState message={err} />;
  if (!data || (data.total_tests === 0 && data.total_practice_answered === 0)) {
    return (
      <EmptyState
        title={t('revise.emptyAnalyticsTitle')}
        body={t('revise.emptyAnalyticsBody')}
        icon={<IconChartBar size={24} />}
      />
    );
  }

  const chartData = (data.weak_topics ?? []).slice(0, 8).map((tp) => {
    const full = pick(tp.name_en, tp.name_hi);
    return {
      topic_id: tp.topic_id,
      name: full.length > 14 ? `${full.slice(0, 13)}…` : full,
      fullName: full,
      accuracy: Number(tp.accuracy_percent),
      attempts: tp.attempts_count,
      correct: tp.correct_count,
    };
  });

  return (
    <div className="qz-stack">
      {!embedded && (
        <div className="qz-page-header">
          <h1 className="qz-page-title">{t('revise.analytics')}</h1>
        </div>
      )}

      <div className="qz-kpi-band qz-kpi-band--4">
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Mock Tests</div>
          <div className="qz-kpi-value">{data.total_tests}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Practice Qs</div>
          <div className="qz-kpi-value">{data.total_practice_answered}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Avg Accuracy</div>
          <div className="qz-kpi-value">{formatPercent(data.avg_accuracy_percent)}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Avg Test Time</div>
          <div className="qz-kpi-value">{formatDurationSeconds(data.avg_time_seconds)}</div>
        </div>
      </div>

      {chartData.length > 0 && (
        <>
          <div className="qz-card qz-stack-sm">
            <h2 className="qz-section-title" style={{ marginBottom: 0 }}>
              {t('revise.weakTopics')}
            </h2>
            <div style={{ width: '100%', height: 260 }} role="img" aria-label="Topic accuracy bar chart">
              <ResponsiveContainer>
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-18} textAnchor="end" height={48} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val: number) => [`${val}%`, 'Accuracy']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  />
                  <Bar dataKey="accuracy" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Accessible table summary & direct topic practice action (PRD 5.6) */}
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Correct / Attempts</th>
                  <th>Accuracy</th>
                  <th />
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {chartData.map((row) => (
                  <tr key={row.topic_id}>
                    <td style={{ fontWeight: 500 }}>{row.fullName}</td>
                    <td>
                      {row.correct} / {row.attempts}
                    </td>
                    <td>{formatPercent(row.accuracy)}</td>
                    <td>
                      <Link
                        to={`/practice?mode=topic&topic=${row.topic_id}`}
                        className="qz-btn qz-btn-secondary qz-btn-sm"
                      >
                        {t('revise.practiceTopic')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
