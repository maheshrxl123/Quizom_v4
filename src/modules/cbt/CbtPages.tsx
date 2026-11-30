import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBookmark,
  IconBookmarkFilled,
  IconCheck,
  IconClipboardCheck,
  IconClock,
  IconColumns,
  IconFlag,
  IconLayoutGrid,
  IconPlayerPlay,
  IconRefresh,
  IconSend,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Modal,
  OfflineBanner,
  QuestionCard,
  type QuestionView,
  SkeletonList,
  StatusChip,
  useToast,
} from '@/components/ui';
import { formatDateTime, formatDurationSeconds, formatPercent, formatScore } from '@/core/format';

// ---------------------------------------------------------------------------
// CB1 & CB6: Test Hub + Attempt History & Side-by-Side Attempt Compare
// ---------------------------------------------------------------------------
interface TestCardRow {
  id: string;
  title_en: string;
  title_hi: string | null;
  test_type: string;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  passing_percent: number;
}

interface AttemptHistoryRow {
  attempt_id: string;
  test_id: string | null;
  score: number;
  max_score: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  accuracy_percent: number;
  time_taken_seconds: number;
  passed: boolean;
  created_at: string;
}

export function TestHubPage() {
  const { t, pick } = useI18n();
  const [tests, setTests] = useState<TestCardRow[]>([]);
  const [inProgressByTest, setInProgressByTest] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<AttemptHistoryRow[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const [{ data: tRows, error: tErr }, { data: hRows }, { data: activeAttempts }] = await Promise.all([
      supabase
        .from('tests')
        .select('id, title_en, title_hi, test_type, duration_minutes, total_marks, passing_percent, test_questions(count)')
        .eq('status', 'PUBLISHED')
        .order('published_at', { ascending: false }),
      supabase
        .from('attempt_results')
        .select(
          'attempt_id, test_id, score, max_score, correct_count, wrong_count, unattempted_count, accuracy_percent, time_taken_seconds, passed, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('attempts')
        .select('id, test_id')
        .eq('status', 'IN_PROGRESS'),
    ]);
    if (tErr) {
      setErr(tErr.message);
    } else {
      const mappedTests: TestCardRow[] = (tRows ?? []).map((row) => {
        const cntArr = (row as unknown as { test_questions?: Array<{ count: number }> }).test_questions;
        return {
          id: row.id,
          title_en: row.title_en,
          title_hi: row.title_hi,
          test_type: row.test_type,
          duration_minutes: row.duration_minutes,
          total_questions: cntArr?.[0]?.count ?? 0,
          total_marks: Number(row.total_marks),
          passing_percent: Number(row.passing_percent),
        };
      });
      setTests(mappedTests);
      setHistory((hRows ?? []) as AttemptHistoryRow[]);
      const ipMap: Record<string, string> = {};
      for (const a of activeAttempts ?? []) {
        if (a.test_id) ipMap[a.test_id] = a.id;
      }
      setInProgressByTest(ipMap);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const testTitleById = useMemo(() => {
    const m: Record<string, string> = {};
    for (const tst of tests) m[tst.id] = pick(tst.title_en, tst.title_hi);
    return m;
  }, [tests, pick]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const comparedRows = compareIds
    .map((id) => history.find((h) => h.attempt_id === id))
    .filter((x): x is AttemptHistoryRow => Boolean(x));

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('cbt.title')}</h1>
          <p className="qz-page-subtitle">Server-timed, server-scored mock exams with full solution review</p>
        </div>
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : err ? (
        <ErrorState message={err} onRetry={() => void load()} />
      ) : tests.length === 0 ? (
        <EmptyState title={t('cbt.emptyTitle')} body={t('cbt.emptyBody')} icon={<IconClipboardCheck size={24} />} />
      ) : (
        <div className="qz-grid-2">
          {tests.map((test) => {
            const hasInProgress = Boolean(inProgressByTest[test.id]);
            return (
              <div key={test.id} className="qz-card qz-stack-sm">
                <div className="qz-row-between">
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {test.test_type}
                  </span>
                  {hasInProgress && <StatusChip status="IN_PROGRESS" />}
                </div>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{pick(test.title_en, test.title_hi)}</h2>
                <div className="qz-meta-row tabular-nums">
                  <span>{test.total_questions} {t('cbt.questions')}</span>
                  <span className="qz-meta-sep">·</span>
                  <span>{test.duration_minutes} min</span>
                  <span className="qz-meta-sep">·</span>
                  <span>{formatScore(test.total_marks)} marks</span>
                  <span className="qz-meta-sep">·</span>
                  <span>Pass {test.passing_percent}%</span>
                </div>
                <div style={{ marginTop: 4 }}>
                  {hasInProgress ? (
                    <Link to={`/test/${test.id}/run`} className="qz-btn qz-btn-primary qz-btn-mobile-full">
                      <IconPlayerPlay size={16} />
                      {t('cbt.resumeTest')}
                    </Link>
                  ) : (
                    <Link to={`/test/${test.id}/instructions`} className="qz-btn qz-btn-primary qz-btn-mobile-full">
                      <IconPlayerPlay size={16} />
                      {t('cbt.startTest')}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <div className="qz-stack-sm">
          <div className="qz-row-between">
            <h2 className="qz-section-title" style={{ marginBottom: 0 }}>
              {t('cbt.attemptHistory')}
            </h2>
            {history.length >= 2 && (
              <button
                type="button"
                className="qz-btn qz-btn-secondary qz-btn-sm"
                disabled={compareIds.length !== 2}
                onClick={() => setCompareOpen(true)}
              >
                <IconColumns size={15} />
                {t('cbt.compareAttempts')} ({compareIds.length}/2)
              </button>
            )}
          </div>
          {history.length >= 2 && (
            <p className="qz-muted" style={{ margin: 0, fontSize: 12.5 }}>
              {t('cbt.selectTwoAttempts')}
            </p>
          )}
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  {history.length >= 2 && <th style={{ width: 40 }} aria-label="Compare" />}
                  <th>Test</th>
                  <th>Date</th>
                  <th>Score</th>
                  <th>Accuracy</th>
                  <th>Time</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.attempt_id}>
                    {history.length >= 2 && (
                      <td>
                        <input
                          type="checkbox"
                          checked={compareIds.includes(h.attempt_id)}
                          onChange={() => toggleCompare(h.attempt_id)}
                          aria-label={`Select attempt from ${formatDateTime(h.created_at)} to compare`}
                        />
                      </td>
                    )}
                    <td style={{ fontWeight: 500 }}>
                      {(h.test_id && testTitleById[h.test_id]) || 'Mock Test'}
                    </td>
                    <td className="tabular-nums qz-muted">{formatDateTime(h.created_at)}</td>
                    <td className="tabular-nums" style={{ fontWeight: 600 }}>
                      {formatScore(h.score)} / {formatScore(h.max_score)}
                    </td>
                    <td className="tabular-nums">{formatPercent(h.accuracy_percent)}</td>
                    <td className="tabular-nums">{formatDurationSeconds(h.time_taken_seconds)}</td>
                    <td>
                      <StatusChip status={h.passed ? 'PASSED' : 'REVIEW'} />
                    </td>
                    <td>
                      <Link to={`/results/${h.attempt_id}`} className="qz-btn qz-btn-ghost qz-btn-sm">
                        View <IconArrowRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Side-by-side Attempt Compare Modal (PRD CB6) */}
      <Modal
        open={compareOpen && comparedRows.length === 2}
        title={t('cbt.compareAttempts')}
        size="lg"
        onClose={() => setCompareOpen(false)}
      >
        {comparedRows.length === 2 && (
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Attempt A ({formatDateTime(comparedRows[0].created_at)})</th>
                  <th>Attempt B ({formatDateTime(comparedRows[1].created_at)})</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <tr>
                  <td>Test</td>
                  <td>{(comparedRows[0].test_id && testTitleById[comparedRows[0].test_id]) || 'Mock Test'}</td>
                  <td>{(comparedRows[1].test_id && testTitleById[comparedRows[1].test_id]) || 'Mock Test'}</td>
                </tr>
                <tr>
                  <td>Score</td>
                  <td>
                    <strong>{formatScore(comparedRows[0].score)}</strong> / {formatScore(comparedRows[0].max_score)}
                  </td>
                  <td>
                    <strong>{formatScore(comparedRows[1].score)}</strong> / {formatScore(comparedRows[1].max_score)}
                  </td>
                </tr>
                <tr>
                  <td>Accuracy</td>
                  <td>{formatPercent(comparedRows[0].accuracy_percent)}</td>
                  <td>{formatPercent(comparedRows[1].accuracy_percent)}</td>
                </tr>
                <tr>
                  <td>Correct / Wrong / Unattempted</td>
                  <td>
                    {comparedRows[0].correct_count} / {comparedRows[0].wrong_count} / {comparedRows[0].unattempted_count}
                  </td>
                  <td>
                    {comparedRows[1].correct_count} / {comparedRows[1].wrong_count} / {comparedRows[1].unattempted_count}
                  </td>
                </tr>
                <tr>
                  <td>Time Taken</td>
                  <td>{formatDurationSeconds(comparedRows[0].time_taken_seconds)}</td>
                  <td>{formatDurationSeconds(comparedRows[1].time_taken_seconds)}</td>
                </tr>
                <tr>
                  <td>Result</td>
                  <td>
                    <StatusChip status={comparedRows[0].passed ? 'PASSED' : 'REVIEW'} />
                  </td>
                  <td>
                    <StatusChip status={comparedRows[1].passed ? 'PASSED' : 'REVIEW'} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CB2: Instructions
// ---------------------------------------------------------------------------
interface InstructionTest {
  id: string;
  title_en: string;
  title_hi: string | null;
  instructions_en: string | null;
  instructions_hi: string | null;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  passing_percent: number;
}

interface InstructionSection {
  id: string;
  title_en: string;
  title_hi: string | null;
  marks_per_question: number;
  negative_marks: number;
  duration_minutes: number | null;
}

export function CbtInstructionsPage() {
  const { testId } = useParams();
  const { t, pick } = useI18n();
  const navigate = useNavigate();
  const [test, setTest] = useState<InstructionTest | null>(null);
  const [sections, setSections] = useState<InstructionSection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!testId) return;
    let active = true;
    Promise.all([
      supabase
        .from('tests')
        .select(
          'id, title_en, title_hi, instructions_en, instructions_hi, duration_minutes, total_marks, passing_percent, test_questions(count)',
        )
        .eq('id', testId)
        .single(),
      supabase
        .from('test_sections')
        .select('id, title_en, title_hi, marks_per_question, negative_marks, duration_minutes')
        .eq('test_id', testId)
        .order('sort_order'),
    ]).then(([tRes, sRes]) => {
      if (!active) return;
      if (tRes.data) {
        const cntArr = (tRes.data as unknown as { test_questions?: Array<{ count: number }> }).test_questions;
        setTest({
          id: tRes.data.id,
          title_en: tRes.data.title_en,
          title_hi: tRes.data.title_hi,
          instructions_en: tRes.data.instructions_en,
          instructions_hi: tRes.data.instructions_hi,
          duration_minutes: tRes.data.duration_minutes,
          total_questions: cntArr?.[0]?.count ?? 0,
          total_marks: Number(tRes.data.total_marks),
          passing_percent: Number(tRes.data.passing_percent),
        });
      } else {
        setTest(null);
      }
      setSections((sRes.data ?? []) as InstructionSection[]);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [testId]);

  if (loading) return <SkeletonList rows={3} />;
  if (!test) return <ErrorState message="Published test not found" onRetry={() => navigate('/test')} />;

  return (
    <div className="qz-container--narrow qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{pick(test.title_en, test.title_hi)}</h1>
          <p className="qz-page-subtitle">{t('cbt.instructions')}</p>
        </div>
        <Link to="/test" className="qz-btn qz-btn-secondary qz-btn-sm">
          <IconArrowLeft size={15} /> {t('cbt.backToHub')}
        </Link>
      </div>

      <div className="qz-kpi-band qz-kpi-band--4">
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('cbt.duration')}</div>
          <div className="qz-kpi-value">{test.duration_minutes}m</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('cbt.questions')}</div>
          <div className="qz-kpi-value">{test.total_questions}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('cbt.totalMarks')}</div>
          <div className="qz-kpi-value">{formatScore(test.total_marks)}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('cbt.passingPercent')}</div>
          <div className="qz-kpi-value">{test.passing_percent}%</div>
        </div>
      </div>

      {sections.length > 0 && (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Section</th>
                <th>Marks / Q</th>
                <th>Negative</th>
                <th>Section Time</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {sections.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 500 }}>{pick(s.title_en, s.title_hi)}</td>
                  <td>+{s.marks_per_question}</td>
                  <td>-{s.negative_marks}</td>
                  <td>{s.duration_minutes ? `${s.duration_minutes} min` : 'Shared'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="qz-card qz-stack-sm">
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          Exam Rules
        </h2>
        <p style={{ margin: 0, fontSize: 14.5 }}>{t('cbt.rules')}</p>
        <p className="qz-muted" style={{ margin: 0 }}>
          {t('cbt.negativeMarking')}
        </p>
        {(test.instructions_en || test.instructions_hi) && (
          <div className="qz-surface-muted" style={{ whiteSpace: 'pre-line', fontSize: 14 }}>
            {pick(test.instructions_en, test.instructions_hi)}
          </div>
        )}
      </div>

      <div className="qz-row">
        <button
          type="button"
          className="qz-btn qz-btn-primary qz-btn-mobile-full"
          onClick={() => navigate(`/test/${test.id}/run`)}
        >
          <IconPlayerPlay size={18} />
          {t('cbt.startTest')}
        </button>
        <Link to="/test" className="qz-btn qz-btn-secondary">
          {t('app.cancel')}
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CB3: Distraction-free CBT Exam Runner (Responsive 2-Col Desktop + Offline Queue)
// ---------------------------------------------------------------------------
interface LocalAnswerState {
  selected_indexes: number[];
  numeric_answer: string;
  is_marked: boolean;
  is_visited: boolean;
  answer_version: number;
  time_spent_ms: number;
}

interface CbtSection {
  id: string;
  title_en: string;
  title_hi: string | null;
  sort_order: number;
}

interface CbtQuestion extends QuestionView {
  test_section_id: string;
}

interface QueuedSave {
  attempt_id: string;
  question_id: string;
  state: LocalAnswerState;
}

function getQueueKey(attemptId: string) {
  return `quizom.cbt.queue.${attemptId}`;
}

function getIdemStorageKey(testId: string) {
  return `quizom.cbt.idem.${testId}`;
}

function getOrCreateAttemptIdemKey(testId: string): string {
  try {
    const existing = window.sessionStorage.getItem(getIdemStorageKey(testId));
    if (existing) return existing;
    const fresh = `cbt_${testId}_${crypto.randomUUID()}`;
    window.sessionStorage.setItem(getIdemStorageKey(testId), fresh);
    return fresh;
  } catch {
    return `cbt_${testId}_${Date.now()}`;
  }
}

function clearAttemptIdemKey(testId: string) {
  try {
    window.sessionStorage.removeItem(getIdemStorageKey(testId));
  } catch {
    // ignore storage errors
  }
}

export function CbtRunnerPage() {
  const { testId } = useParams();
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [testMeta, setTestMeta] = useState<{ title_en: string; title_hi: string | null } | null>(null);
  const [sections, setSections] = useState<CbtSection[]>([]);
  const [questions, setQuestions] = useState<CbtQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, LocalAnswerState>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const serverOffsetMsRef = useRef<number>(0);
  const expiresAtMsRef = useRef<number>(0);
  const questionEnterMsRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef<boolean>(false);
  const numericDebounceRef = useRef<number | null>(null);
  const pendingNumericRef = useRef<{ qid: string; state: LocalAnswerState } | null>(null);

  const enqueueOffline = useCallback((item: QueuedSave) => {
    try {
      const raw = window.localStorage.getItem(getQueueKey(item.attempt_id));
      const list: QueuedSave[] = raw ? JSON.parse(raw) : [];
      const filtered = list.filter((x) => x.question_id !== item.question_id);
      filtered.push(item);
      window.localStorage.setItem(getQueueKey(item.attempt_id), JSON.stringify(filtered));
      setSaveState('offline');
    } catch {
      // ignore storage errors
    }
  }, []);

  const submitAttempt = useCallback(async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      if (numericDebounceRef.current) {
        window.clearTimeout(numericDebounceRef.current);
        numericDebounceRef.current = null;
      }
      if (pendingNumericRef.current) {
        const { qid, state } = pendingNumericRef.current;
        pendingNumericRef.current = null;
        const numVal = state.numeric_answer.trim() === '' ? undefined : Number(state.numeric_answer);
        await supabase.rpc('save_answer', {
          p_attempt_id: attemptId,
          p_question_id: qid,
          p_selected_indexes: state.selected_indexes,
          p_numeric_answer: Number.isNaN(numVal as number) ? undefined : numVal,
          p_is_marked: state.is_marked,
          p_is_visited: state.is_visited,
          p_answer_version: state.answer_version,
          p_time_spent_ms: state.time_spent_ms,
        });
      }

      // Flush offline queue before finalizing
      const raw = window.localStorage.getItem(getQueueKey(attemptId));
      if (raw) {
        const queue: QueuedSave[] = JSON.parse(raw);
        for (const item of queue) {
          const numVal = item.state.numeric_answer.trim() === '' ? undefined : Number(item.state.numeric_answer);
          await supabase.rpc('save_answer', {
            p_attempt_id: item.attempt_id,
            p_question_id: item.question_id,
            p_selected_indexes: item.state.selected_indexes,
            p_numeric_answer: Number.isNaN(numVal as number) ? undefined : numVal,
            p_is_marked: item.state.is_marked,
            p_is_visited: item.state.is_visited,
            p_answer_version: item.state.answer_version,
            p_time_spent_ms: item.state.time_spent_ms,
          });
        }
        window.localStorage.removeItem(getQueueKey(attemptId));
      }

      const { error } = await supabase.rpc('finalize_attempt', {
        p_attempt_id: attemptId,
        p_idempotency_key: `fin_${attemptId}`,
      });
      if (error) {
        toast(error.message, 'error');
        setSubmitting(false);
        return;
      }
      if (testId) clearAttemptIdemKey(testId);
      navigate(`/results/${attemptId}`, { replace: true });
    } catch (e) {
      toast((e as Error).message, 'error');
      setSubmitting(false);
    }
  }, [attemptId, submitting, navigate, toast, testId]);

  const persistAnswer = useCallback(
    async (attId: string, qId: string, st: LocalAnswerState) => {
      if (!navigator.onLine) {
        enqueueOffline({ attempt_id: attId, question_id: qId, state: st });
        return;
      }
      setSaveState('saving');
      const numVal = st.numeric_answer.trim() === '' ? undefined : Number(st.numeric_answer);
      const { data, error } = await supabase.rpc('save_answer', {
        p_attempt_id: attId,
        p_question_id: qId,
        p_selected_indexes: st.selected_indexes,
        p_numeric_answer: Number.isNaN(numVal as number) ? undefined : numVal,
        p_is_marked: st.is_marked,
        p_is_visited: st.is_visited,
        p_answer_version: st.answer_version,
        p_time_spent_ms: st.time_spent_ms,
      });
      if (error) {
        enqueueOffline({ attempt_id: attId, question_id: qId, state: st });
        return;
      }
      const resObj = data as { expired?: boolean } | null;
      if (resObj?.expired && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitAttempt();
        return;
      }
      setSaveState('saved');
    },
    [enqueueOffline, submitAttempt],
  );

  const flushOfflineQueue = useCallback(async (attId: string) => {
    try {
      const raw = window.localStorage.getItem(getQueueKey(attId));
      if (!raw) return;
      const list: QueuedSave[] = JSON.parse(raw);
      if (list.length === 0) return;
      const remaining: QueuedSave[] = [];
      for (const item of list) {
        const numVal = item.state.numeric_answer.trim() === '' ? undefined : Number(item.state.numeric_answer);
        const { error } = await supabase.rpc('save_answer', {
          p_attempt_id: item.attempt_id,
          p_question_id: item.question_id,
          p_selected_indexes: item.state.selected_indexes,
          p_numeric_answer: Number.isNaN(numVal as number) ? undefined : numVal,
          p_is_marked: item.state.is_marked,
          p_is_visited: item.state.is_visited,
          p_answer_version: item.state.answer_version,
          p_time_spent_ms: item.state.time_spent_ms,
        });
        if (error) remaining.push(item);
      }
      if (remaining.length === 0) {
        window.localStorage.removeItem(getQueueKey(attId));
        setSaveState('saved');
      } else {
        window.localStorage.setItem(getQueueKey(attId), JSON.stringify(remaining));
      }
    } catch {
      // ignore
    }
  }, []);

  // Start or resume attempt (does NOT depend on locale/pick so switching language never resets exam!)
  useEffect(() => {
    if (!testId) return;
    let active = true;
    async function init() {
      setLoading(true);
      setErr(null);
      const idemKey = getOrCreateAttemptIdemKey(testId!);
      const { data, error } = await supabase.rpc('start_attempt', {
        p_test_id: testId!,
        p_idempotency_key: idemKey,
      });
      if (!active) return;
      if (error) {
        setErr(error.message);
        setLoading(false);
        return;
      }

      const payload = data as unknown as {
        attempt: { id: string; status: string; expires_at: string };
        server_now: string;
        test: { title_en: string; title_hi: string | null };
        sections: CbtSection[];
        questions: CbtQuestion[];
        saved_answers: Array<{
          question_id: string;
          selected_indexes: number[];
          numeric_answer: number | null;
          is_marked: boolean;
          is_visited: boolean;
          answer_version: number;
          time_spent_ms: number;
        }>;
      };

      if (payload.attempt.status === 'FINALIZED' || payload.attempt.status === 'EXPIRED_AUTO_SUBMITTED') {
        clearAttemptIdemKey(testId!);
        navigate(`/results/${payload.attempt.id}`, { replace: true });
        return;
      }

      setAttemptId(payload.attempt.id);
      setTestMeta({ title_en: payload.test.title_en, title_hi: payload.test.title_hi });
      setSections(payload.sections ?? []);
      setQuestions(payload.questions ?? []);

      const map: Record<string, LocalAnswerState> = {};
      for (const q of payload.questions ?? []) {
        map[q.question_id] = {
          selected_indexes: [],
          numeric_answer: '',
          is_marked: false,
          is_visited: false,
          answer_version: 1,
          time_spent_ms: 0,
        };
      }
      for (const sa of payload.saved_answers ?? []) {
        map[sa.question_id] = {
          selected_indexes: sa.selected_indexes ?? [],
          numeric_answer: sa.numeric_answer !== null && sa.numeric_answer !== undefined ? String(sa.numeric_answer) : '',
          is_marked: Boolean(sa.is_marked),
          is_visited: Boolean(sa.is_visited),
          answer_version: sa.answer_version ?? 1,
          time_spent_ms: sa.time_spent_ms ?? 0,
        };
      }
      if (payload.questions?.[0]) {
        map[payload.questions[0].question_id].is_visited = true;
      }
      setAnswers(map);

      const serverNowMs = new Date(payload.server_now).getTime();
      serverOffsetMsRef.current = serverNowMs - Date.now();
      expiresAtMsRef.current = new Date(payload.attempt.expires_at).getTime();
      setRemainingSec(Math.max(0, Math.floor((expiresAtMsRef.current - serverNowMs) / 1000)));
      questionEnterMsRef.current = Date.now();
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
      if (numericDebounceRef.current) window.clearTimeout(numericDebounceRef.current);
    };
  }, [testId, navigate]);

  // Flush offline queue when reconnecting
  useEffect(() => {
    if (!attemptId) return;
    const onOnline = () => void flushOfflineQueue(attemptId);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [attemptId, flushOfflineQueue]);

  // Server-anchored countdown timer + auto-submit on expiry
  useEffect(() => {
    if (!attemptId || !expiresAtMsRef.current) return;
    const timer = window.setInterval(() => {
      const estimatedServerNow = Date.now() + serverOffsetMsRef.current;
      const secs = Math.max(0, Math.floor((expiresAtMsRef.current - estimatedServerNow) / 1000));
      setRemainingSec(secs);
      if (secs <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitAttempt();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attemptId, submitAttempt]);

  const flushPendingNumeric = useCallback(() => {
    if (numericDebounceRef.current) {
      window.clearTimeout(numericDebounceRef.current);
      numericDebounceRef.current = null;
    }
    if (pendingNumericRef.current && attemptId) {
      const { qid, state } = pendingNumericRef.current;
      pendingNumericRef.current = null;
      void persistAnswer(attemptId, qid, state);
    }
  }, [attemptId, persistAnswer]);

  const goToQuestion = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= questions.length) return;
      flushPendingNumeric();
      const elapsed = Date.now() - questionEnterMsRef.current;
      const curQ = questions[currentIdx];
      const nextQ = questions[nextIndex];
      setAnswers((prev) => {
        const copy = { ...prev };
        if (curQ && copy[curQ.question_id]) {
          copy[curQ.question_id] = {
            ...copy[curQ.question_id],
            time_spent_ms: copy[curQ.question_id].time_spent_ms + elapsed,
          };
        }
        if (nextQ && copy[nextQ.question_id]) {
          copy[nextQ.question_id] = { ...copy[nextQ.question_id], is_visited: true };
        }
        return copy;
      });
      questionEnterMsRef.current = Date.now();
      setCurrentIdx(nextIndex);
      setPaletteOpen(false);
    },
    [currentIdx, flushPendingNumeric, questions],
  );

  // Desktop keyboard navigation (Alt + Left/Right)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToQuestion(currentIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToQuestion(currentIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIdx, goToQuestion]);

  const mutateCurrentAnswer = (
    updater: (cur: LocalAnswerState) => LocalAnswerState,
    options?: { advanceNext?: boolean; debounceMs?: number },
  ) => {
    const q = questions[currentIdx];
    if (!q || !attemptId) return;
    const elapsed = Date.now() - questionEnterMsRef.current;
    questionEnterMsRef.current = Date.now();
    const curAns = answers[q.question_id] ?? {
      selected_indexes: [],
      numeric_answer: '',
      is_marked: false,
      is_visited: true,
      answer_version: 1,
      time_spent_ms: 0,
    };
    const updated = updater({
      ...curAns,
      is_visited: true,
      time_spent_ms: curAns.time_spent_ms + elapsed,
      answer_version: curAns.answer_version + 1,
    });
    setAnswers((prev) => ({ ...prev, [q.question_id]: updated }));

    if (options?.debounceMs) {
      pendingNumericRef.current = { qid: q.question_id, state: updated };
      if (numericDebounceRef.current) window.clearTimeout(numericDebounceRef.current);
      numericDebounceRef.current = window.setTimeout(() => {
        if (pendingNumericRef.current) {
          const { qid, state } = pendingNumericRef.current;
          pendingNumericRef.current = null;
          void persistAnswer(attemptId, qid, state);
        }
      }, options.debounceMs);
    } else {
      void persistAnswer(attemptId, q.question_id, updated);
    }

    if (options?.advanceNext && currentIdx < questions.length - 1) {
      goToQuestion(currentIdx + 1);
    }
  };

  const stats = useMemo(() => {
    let answered = 0;
    let marked = 0;
    let answeredMarked = 0;
    let notAnswered = 0;
    let notVisited = 0;
    for (const q of questions) {
      const a = answers[q.question_id];
      const hasAns = Boolean(a && (a.selected_indexes.length > 0 || a.numeric_answer.trim() !== ''));
      if (hasAns && a?.is_marked) answeredMarked++;
      else if (hasAns) answered++;
      else if (a?.is_marked) marked++;
      else if (a?.is_visited) notAnswered++;
      else notVisited++;
    }
    return { answered, marked, answeredMarked, notAnswered, notVisited };
  }, [questions, answers]);

  if (loading) {
    return (
      <div className="qz-container" style={{ padding: 24 }}>
        <SkeletonList rows={3} />
      </div>
    );
  }
  if (err || !questions.length) {
    return (
      <div className="qz-container" style={{ padding: 24 }}>
        <ErrorState message={err || 'This test has no questions.'} onRetry={() => navigate('/test')} />
      </div>
    );
  }

  const currentQ = questions[currentIdx];
  const currentAns = answers[currentQ.question_id] ?? {
    selected_indexes: [],
    numeric_answer: '',
    is_marked: false,
    is_visited: true,
    answer_version: 1,
    time_spent_ms: 0,
  };

  const timerTone =
    remainingSec <= 60 ? 'qz-cbt-timer--danger' : remainingSec <= 300 ? 'qz-cbt-timer--warn' : '';

  const renderPaletteContent = () => (
    <div className="qz-stack-sm">
      <div className="qz-palette-grid">
        {questions.map((q, idx) => {
          const a = answers[q.question_id];
          const hasAns = Boolean(a && (a.selected_indexes.length > 0 || a.numeric_answer.trim() !== ''));
          const cls = [
            'qz-palette-btn',
            hasAns && a?.is_marked
              ? 'answered-marked'
              : hasAns
                ? 'answered'
                : a?.is_marked
                  ? 'marked'
                  : a?.is_visited
                    ? 'visited'
                    : '',
            idx === currentIdx ? 'current' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={q.question_id}
              type="button"
              className={cls}
              onClick={() => goToQuestion(idx)}
              aria-label={`Question ${idx + 1}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <div className="qz-kpi-label" style={{ marginBottom: 6 }}>
          {t('cbt.legend')}
        </div>
        <div className="qz-legend-grid tabular-nums">
          <div className="qz-legend-item">
            <span className="qz-legend-swatch" style={{ background: 'var(--success-bg)', borderColor: 'var(--success)' }} />
            <span>
              {t('cbt.answered')} ({stats.answered})
            </span>
          </div>
          <div className="qz-legend-item">
            <span className="qz-legend-swatch" style={{ background: 'var(--purple-bg)', borderColor: 'var(--purple)' }} />
            <span>
              {t('cbt.marked')} ({stats.marked})
            </span>
          </div>
          <div className="qz-legend-item">
            <span className="qz-legend-swatch" style={{ background: 'var(--primary-light)', borderColor: 'var(--purple)' }} />
            <span>
              {t('cbt.answeredMarked')} ({stats.answeredMarked})
            </span>
          </div>
          <div className="qz-legend-item">
            <span className="qz-legend-swatch" style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }} />
            <span>
              {t('cbt.notAnswered')} ({stats.notAnswered})
            </span>
          </div>
          <div className="qz-legend-item">
            <span className="qz-legend-swatch" style={{ background: 'var(--bg-surface)' }} />
            <span>
              {t('cbt.notVisited')} ({stats.notVisited})
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="qz-cbt-shell">
      <header className="qz-cbt-topbar">
        <div style={{ minWidth: 0, flex: '1 1 180px' }}>
          <div style={{ fontWeight: 600, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {testMeta ? pick(testMeta.title_en, testMeta.title_hi) : t('cbt.title')}
          </div>
          <div className="qz-muted tabular-nums" style={{ fontSize: 12 }}>
            Q {currentIdx + 1} / {questions.length} ·{' '}
            {saveState === 'saving'
              ? t('cbt.saving')
              : saveState === 'offline'
                ? t('cbt.queuedOffline')
                : t('cbt.saved')}
          </div>
        </div>

        <div className="qz-row">
          <div className={`qz-cbt-timer ${timerTone}`} aria-live="off" aria-label="Time remaining">
            <IconClock size={17} />
            {formatDurationSeconds(remainingSec)}
          </div>
          <button
            type="button"
            className="qz-btn qz-btn-secondary qz-btn-sm qz-cbt-mobile-palette-btn"
            onClick={() => setPaletteOpen(true)}
          >
            <IconLayoutGrid size={16} />
            <span>{t('cbt.palette')}</span>
          </button>
          <button type="button" className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => setConfirmOpen(true)}>
            <IconSend size={15} />
            {t('cbt.submitTest')}
          </button>
        </div>
      </header>

      <OfflineBanner />

      <main className="qz-cbt-workspace">
        <div className="qz-stack">
          {sections.length > 1 && (
            <div className="qz-tabs" role="tablist" aria-label="Test sections">
              {sections.map((sec) => {
                const firstIdx = questions.findIndex((q) => q.test_section_id === sec.id);
                const isActive = currentQ.test_section_id === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`qz-tab ${isActive ? 'active' : ''}`}
                    onClick={() => firstIdx >= 0 && goToQuestion(firstIdx)}
                  >
                    {pick(sec.title_en, sec.title_hi)}
                  </button>
                );
              })}
            </div>
          )}

          <QuestionCard
            indexLabel={`Q${currentIdx + 1}`}
            question={currentQ}
            selectedIndexes={currentAns.selected_indexes}
            numericAnswer={currentAns.numeric_answer}
            onSelectIndex={(optIdx) =>
              mutateCurrentAnswer((cur) => ({
                ...cur,
                selected_indexes:
                  currentQ.question_type === 'multi_mcq'
                    ? cur.selected_indexes.includes(optIdx)
                      ? cur.selected_indexes.filter((x) => x !== optIdx)
                      : [...cur.selected_indexes, optIdx]
                    : [optIdx],
              }))
            }
            onChangeNumeric={(val) =>
              mutateCurrentAnswer((cur) => ({ ...cur, numeric_answer: val }), { debounceMs: 450 })
            }
          />

          <div className="qz-card-tight qz-row-between">
            <div className="qz-row">
              <button
                type="button"
                className={`qz-btn qz-btn-sm ${currentAns.is_marked ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                onClick={() => mutateCurrentAnswer((cur) => ({ ...cur, is_marked: !cur.is_marked }))}
              >
                <IconFlag size={15} />
                {t('cbt.markReview')}
              </button>
              <button
                type="button"
                className="qz-btn qz-btn-ghost qz-btn-sm"
                onClick={() => mutateCurrentAnswer((cur) => ({ ...cur, selected_indexes: [], numeric_answer: '' }))}
              >
                {t('cbt.clearResponse')}
              </button>
            </div>
            <div className="qz-row">
              <button
                type="button"
                className="qz-btn qz-btn-secondary"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(currentIdx - 1)}
              >
                <IconArrowLeft size={16} /> Prev
              </button>
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  className="qz-btn qz-btn-primary"
                  onClick={() => mutateCurrentAnswer((cur) => cur, { advanceNext: true })}
                >
                  {t('cbt.saveNext')} <IconArrowRight size={16} />
                </button>
              ) : (
                <button type="button" className="qz-btn qz-btn-primary" onClick={() => setConfirmOpen(true)}>
                  <IconSend size={15} /> {t('cbt.submitTest')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Persistent Desktop Question Palette Sidebar (>= 1024px) */}
        <aside className="qz-cbt-aside" aria-label={t('cbt.palette')}>
          <div className="qz-card qz-stack-sm">
            <div className="qz-row-between">
              <strong style={{ fontSize: 14 }}>{t('cbt.palette')}</strong>
              <span className="qz-muted tabular-nums" style={{ fontSize: 12 }}>
                {stats.answered + stats.answeredMarked} / {questions.length}
              </span>
            </div>
            {renderPaletteContent()}
          </div>
        </aside>
      </main>

      {/* Mobile/Tablet Palette Modal (< 1024px) */}
      <Modal open={paletteOpen} title={t('cbt.palette')} onClose={() => setPaletteOpen(false)}>
        {renderPaletteContent()}
      </Modal>

      {/* Submit Confirmation with Full Attempt Summary Table (PRD CB3) */}
      <ConfirmDialog
        open={confirmOpen}
        title={t('cbt.submitConfirmTitle')}
        body={t('cbt.submitConfirmBody')}
        confirmLabel={t('cbt.submitTest')}
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void submitAttempt();
        }}
      >
        <div className="qz-table-wrap">
          <table className="qz-table">
            <tbody className="tabular-nums">
              <tr>
                <td>{t('cbt.answered')}</td>
                <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--success-text)' }}>
                  {stats.answered}
                </td>
              </tr>
              <tr>
                <td>{t('cbt.answeredMarked')}</td>
                <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--purple)' }}>
                  {stats.answeredMarked}
                </td>
              </tr>
              <tr>
                <td>{t('cbt.marked')}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{stats.marked}</td>
              </tr>
              <tr>
                <td>{t('cbt.notAnswered')}</td>
                <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--danger-text)' }}>
                  {stats.notAnswered}
                </td>
              </tr>
              <tr>
                <td>{t('cbt.notVisited')}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{stats.notVisited}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </ConfirmDialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CB4: Attempt Result
// ---------------------------------------------------------------------------
interface AttemptResultData {
  attempt_id: string;
  test_id: string | null;
  score: number;
  max_score: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  total_questions: number;
  accuracy_percent: number;
  negative_marks_total: number;
  time_taken_seconds: number;
  passed: boolean;
  section_breakdown: Array<{
    test_section_id: string;
    title_en: string;
    title_hi: string | null;
    score: number;
    max_score: number;
    correct: number;
    wrong: number;
    unattempted: number;
    accuracy_percent: number;
    time_spent_seconds: number;
  }>;
  topic_breakdown: Array<{
    topic_id: string;
    topic_name_en: string;
    topic_name_hi: string | null;
    correct: number;
    wrong: number;
    total: number;
    accuracy_percent: number;
  }>;
}

export function AttemptResultPage() {
  const { attemptId } = useParams();
  const { t, pick } = useI18n();
  const [res, setRes] = useState<AttemptResultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    supabase
      .rpc('get_attempt_result', { p_attempt_id: attemptId })
      .then(({ data, error }) => {
        if (error) setErr(error.message);
        else setRes(data as unknown as AttemptResultData);
        setLoading(false);
      });
  }, [attemptId]);

  if (loading) return <SkeletonList rows={3} />;
  if (err || !res) return <ErrorState message={err || 'Result not found'} />;

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('cbt.resultTitle')}</h1>
          <div style={{ marginTop: 6 }}>
            <StatusChip status={res.passed ? 'PASSED' : 'REVIEW'} />
          </div>
        </div>
        <div className="qz-row">
          <Link to="/test" className="qz-btn qz-btn-secondary qz-btn-sm">
            <IconArrowLeft size={15} /> {t('cbt.backToHub')}
          </Link>
          <Link to={`/results/${res.attempt_id}/solutions`} className="qz-btn qz-btn-primary">
            <IconCheck size={16} />
            {t('cbt.reviewSolutions')}
          </Link>
          <Link to="/revise" className="qz-btn qz-btn-secondary">
            <IconRefresh size={16} />
            {t('revise.mistakes')}
          </Link>
          {res.test_id && (
            <Link to={`/test/${res.test_id}/instructions`} className="qz-btn qz-btn-secondary">
              Retest
            </Link>
          )}
        </div>
      </div>

      <div className="qz-kpi-band qz-kpi-band--4">
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('practice.score')}</div>
          <div className="qz-kpi-value">
            {formatScore(res.score)} / {formatScore(res.max_score)}
          </div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('practice.accuracy')}</div>
          <div className="qz-kpi-value">{formatPercent(res.accuracy_percent)}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">
            {t('practice.correct')} / {t('cbt.wrong')} / {t('cbt.unattempted')}
          </div>
          <div className="qz-kpi-value" style={{ fontSize: 19 }}>
            <span style={{ color: 'var(--success-text)' }}>{res.correct_count}</span> /{' '}
            <span style={{ color: 'var(--danger-text)' }}>{res.wrong_count}</span> / {res.unattempted_count}
          </div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('cbt.timeTaken')}</div>
          <div className="qz-kpi-value">{formatDurationSeconds(res.time_taken_seconds)}</div>
        </div>
      </div>

      {res.section_breakdown?.length > 0 && (
        <div className="qz-stack-sm">
          <h2 className="qz-section-title">{t('cbt.sectionBreakdown')}</h2>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Score</th>
                  <th>Correct</th>
                  <th>Wrong</th>
                  <th>Unattempted</th>
                  <th>Accuracy</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {res.section_breakdown.map((s) => (
                  <tr key={s.test_section_id}>
                    <td style={{ fontWeight: 500 }}>{pick(s.title_en, s.title_hi)}</td>
                    <td>
                      {formatScore(s.score)} / {formatScore(s.max_score)}
                    </td>
                    <td>{s.correct}</td>
                    <td>{s.wrong}</td>
                    <td>{s.unattempted}</td>
                    <td>{formatPercent(s.accuracy_percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {res.topic_breakdown?.length > 0 && (
        <div className="qz-stack-sm">
          <h2 className="qz-section-title">{t('cbt.topicBreakdown')}</h2>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Correct / Total</th>
                  <th>Accuracy</th>
                  <th />
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {res.topic_breakdown.map((tp) => (
                  <tr key={tp.topic_id}>
                    <td style={{ fontWeight: 500 }}>{pick(tp.topic_name_en, tp.topic_name_hi)}</td>
                    <td>
                      {tp.correct} / {tp.total}
                    </td>
                    <td>{formatPercent(tp.accuracy_percent)}</td>
                    <td>
                      <Link
                        to={`/practice?mode=topic&topic=${tp.topic_id}`}
                        className="qz-btn qz-btn-ghost qz-btn-sm"
                      >
                        {t('revise.practiceTopic')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// CB5: Solution Review (from immutable server snapshot, preserves Q# & bookmark)
// ---------------------------------------------------------------------------
interface SnapshotQuestion {
  question_id: string;
  question_type: 'single_mcq' | 'multi_mcq' | 'numeric' | 'statement_mcq';
  stem_en: string;
  stem_hi: string | null;
  options: Array<{ option_index: number; label_en: string; label_hi: string | null }>;
  selected_indexes: number[];
  user_numeric: number | null;
  correct_indexes: number[];
  key_numeric: number | null;
  is_attempted: boolean;
  is_correct: boolean;
  score_delta: number;
  explanation_en: string | null;
  explanation_hi: string | null;
  solution_en: string | null;
  solution_hi: string | null;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function AttemptSolutionsPage() {
  const { attemptId } = useParams();
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [items, setItems] = useState<SnapshotQuestion[]>([]);
  const [filter, setFilter] = useState<'all' | 'wrong' | 'unattempted' | 'correct'>('all');
  const [bookmarkedSet, setBookmarkedSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    Promise.all([
      supabase.rpc('get_attempt_solutions', { p_attempt_id: attemptId }),
      supabase.from('bookmarks').select('target_id').eq('target_type', 'question'),
    ]).then(([solRes, bmRes]) => {
      if (solRes.error) {
        setErr(solRes.error.message);
      } else {
        const snap = solRes.data as unknown as { questions?: SnapshotQuestion[] };
        setItems(snap?.questions ?? []);
      }
      setBookmarkedSet(new Set((bmRes.data ?? []).map((b) => b.target_id)));
      setLoading(false);
    });
  }, [attemptId]);

  const toggleBookmark = async (questionId: string) => {
    const { data, error } = await supabase.rpc('toggle_bookmark', {
      p_target_type: 'question',
      p_target_id: questionId,
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    const bookmarked = Boolean((data as { bookmarked?: boolean })?.bookmarked);
    setBookmarkedSet((prev) => {
      const next = new Set(prev);
      if (bookmarked) next.add(questionId);
      else next.delete(questionId);
      return next;
    });
  };

  if (loading) return <SkeletonList rows={3} />;
  if (err) return <ErrorState message={err} />;

  const indexed = items.map((q, idx) => ({ q, number: idx + 1 }));
  const counts = {
    all: indexed.length,
    wrong: indexed.filter(({ q }) => q.is_attempted && !q.is_correct).length,
    unattempted: indexed.filter(({ q }) => !q.is_attempted).length,
    correct: indexed.filter(({ q }) => q.is_correct).length,
  };

  const filtered = indexed.filter(({ q }) => {
    if (filter === 'wrong') return q.is_attempted && !q.is_correct;
    if (filter === 'unattempted') return !q.is_attempted;
    if (filter === 'correct') return q.is_correct;
    return true;
  });

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('cbt.reviewSolutions')}</h1>
        </div>
        <Link to={`/results/${attemptId}`} className="qz-btn qz-btn-secondary qz-btn-sm">
          <IconArrowLeft size={15} /> {t('cbt.resultTitle')}
        </Link>
      </div>

      <div className="qz-tabs" role="tablist">
        {(
          [
            ['all', `${t('cbt.filterAll')} (${counts.all})`],
            ['wrong', `${t('cbt.filterWrong')} (${counts.wrong})`],
            ['unattempted', `${t('cbt.filterUnattempted')} (${counts.unattempted})`],
            ['correct', `${t('cbt.filterCorrect')} (${counts.correct})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`qz-tab ${filter === key ? 'active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No questions in this filter" body="Try selecting another filter tab above." />
      ) : (
        <div className="qz-stack">
          {filtered.map(({ q, number }) => {
            const isBm = bookmarkedSet.has(q.question_id);
            return (
              <div key={q.question_id} className="qz-card qz-stack-sm">
                <div className="qz-row-between">
                  <div className="qz-row">
                    <strong className="tabular-nums">Q{number}</strong>
                    <StatusChip status={!q.is_attempted ? 'DRAFT' : q.is_correct ? 'PUBLISHED' : 'SUSPENDED'} />
                    <span className="qz-muted tabular-nums" style={{ fontWeight: 500 }}>
                      {q.score_delta >= 0 ? `+${formatScore(q.score_delta)}` : formatScore(q.score_delta)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="qz-btn qz-btn-ghost qz-btn-icon"
                    onClick={() => void toggleBookmark(q.question_id)}
                    aria-label={isBm ? 'Remove bookmark' : 'Bookmark question'}
                    aria-pressed={isBm}
                  >
                    {isBm ? <IconBookmarkFilled size={18} color="var(--primary)" /> : <IconBookmark size={18} />}
                  </button>
                </div>

                <p className="qz-question-stem">{pick(q.stem_en, q.stem_hi)}</p>

                {q.question_type !== 'numeric' && (
                  <div className="qz-stack-sm">
                    {q.options.map((o) => {
                      const isSel = q.selected_indexes.includes(o.option_index);
                      const isCorr = q.correct_indexes.includes(o.option_index);
                      const cls = ['qz-option', isCorr ? 'correct' : isSel ? 'wrong' : ''].filter(Boolean).join(' ');
                      return (
                        <div key={o.option_index} className={cls}>
                          <span className="qz-option-badge">{LETTERS[o.option_index] ?? o.option_index + 1}</span>
                          <span style={{ flex: 1, wordBreak: 'break-word' }}>{pick(o.label_en, o.label_hi)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.question_type === 'numeric' && (
                  <div className="qz-meta-row tabular-nums">
                    <span>
                      {t('cbt.yourAnswer')}: <strong>{q.user_numeric ?? '—'}</strong>
                    </span>
                    <span className="qz-meta-sep">·</span>
                    <span>
                      {t('cbt.correctAnswer')}:{' '}
                      <strong style={{ color: 'var(--success-text)' }}>{q.key_numeric ?? '—'}</strong>
                    </span>
                  </div>
                )}

                {(q.explanation_en || q.explanation_hi || q.solution_en || q.solution_hi) && (
                  <div className="qz-surface-muted qz-stack-sm" style={{ fontSize: 14 }}>
                    {(q.explanation_en || q.explanation_hi) && (
                      <div>
                        <strong>{t('practice.explanation')}:</strong> {pick(q.explanation_en, q.explanation_hi)}
                      </div>
                    )}
                    {(q.solution_en || q.solution_hi) && (
                      <div style={{ color: 'var(--text-secondary)' }}>{pick(q.solution_en, q.solution_hi)}</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
