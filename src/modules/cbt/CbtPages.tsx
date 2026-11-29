import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  IconCheck,
  IconClock,
  IconLayoutGrid,
  IconPlayerPlay,
  IconRepeat,
  IconX,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { formatDateShort, formatDurationSeconds, formatScore } from '@/core/format';
import { runHook } from '@/core/hooksApi';
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  QuestionCard,
  SkeletonList,
  StatusChip,
  useToast,
  type RenderQuestionData,
} from '@/components/ui';

export function TestHubPage() {
  const { profile, user } = useAuth();
  const { t, pick } = useI18n();
  const [tests, setTests] = useState<
    Array<{
      id: string;
      exam_id: string | null;
      title_en: string;
      title_hi: string | null;
      test_type: string;
      duration_minutes: number;
      total_marks: number;
    }>
  >([]);
  const [attempts, setAttempts] = useState<
    Array<{
      attempt_id: string;
      test_id: string | null;
      score: number;
      max_score: number;
      accuracy_percent: number;
      time_taken_seconds: number;
      passed: boolean;
      created_at: string;
    }>
  >([]);
  const [filterType, setFilterType] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [{ data: tData }, { data: rData }] = await Promise.all([
          supabase
            .from('tests')
            .select('id, exam_id, title_en, title_hi, test_type, duration_minutes, total_marks')
            .eq('status', 'PUBLISHED')
            .order('published_at', { ascending: false }),
          user
            ? supabase
              .from('attempt_results')
              .select('attempt_id, test_id, score, max_score, accuracy_percent, time_taken_seconds, passed, created_at')
              .eq('user_id', user.id)
              .order('created_at', { ascending: false })
              .limit(20)
            : Promise.resolve({ data: [] }),
        ]);
        setTests(tData ?? []);
        setAttempts(rData ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  const prioritizedTests = useMemo(() => {
    const filtered = tests.filter((item) => filterType === 'all' || item.test_type === filterType);
    const targetId = profile?.target_exam_id;
    return [...filtered].sort((a, b) => {
      const aMatch = a.exam_id === targetId ? 0 : 1;
      const bMatch = b.exam_id === targetId ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [tests, filterType, profile?.target_exam_id]);

  if (loading) {
    return (
      <div className="qz-container">
        <SkeletonList count={3} />
      </div>
    );
  }

  return (
    <div className="qz-container qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('cbt.title')}</h1>
        <Link to="/practice" className="qz-btn qz-btn-secondary qz-btn-sm">
          {t('nav.practice')}
        </Link>
      </div>

      <div className="qz-row">
        {['all', 'mock', 'sectional', 'pyq', 'custom'].map((tp) => (
          <button
            key={tp}
            type="button"
            className={`qz-btn qz-btn-sm ${filterType === tp ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setFilterType(tp)}
          >
            {tp.toUpperCase()}
          </button>
        ))}
      </div>

      {prioritizedTests.length === 0 ? (
        <EmptyState
          title={t('cbt.noTests')}
          description="Published mock tests will appear here as soon as the platform admin publishes them."
          action={
            <Link to="/practice" className="qz-btn qz-btn-primary">
              {t('home.startPractice')}
            </Link>
          }
        />
      ) : (
        <div className="qz-grid-2">
          {prioritizedTests.map((tst) => (
            <div key={tst.id} className="qz-card qz-stack">
              <div className="qz-row" style={{ justifyContent: 'space-between' }}>
                <StatusChip label={tst.test_type.toUpperCase()} tone="primary" />
                <span className="qz-muted tabular-nums">
                  {tst.duration_minutes} min · {formatScore(tst.total_marks)} marks
                </span>
              </div>
              <h3>{pick(tst.title_en, tst.title_hi)}</h3>
              <Link to={`/cbt/${tst.id}/instructions`} className="qz-btn qz-btn-primary">
                <IconPlayerPlay size={18} aria-hidden="true" />
                {t('cbt.startTest')}
              </Link>
            </div>
          ))}
        </div>
      )}

      {attempts.length > 0 && (
        <div className="qz-card qz-stack">
          <h3>{t('cbt.attemptHistory')}</h3>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>{t('cbt.score')}</th>
                  <th>{t('cbt.accuracy')}</th>
                  <th>{t('cbt.timeTaken')}</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.attempt_id}>
                    <td>{formatDateShort(a.created_at)}</td>
                    <td className="tabular-nums">{formatScore(a.score)} / {formatScore(a.max_score)}</td>
                    <td className="tabular-nums">{a.accuracy_percent}%</td>
                    <td className="tabular-nums">{formatDurationSeconds(a.time_taken_seconds)}</td>
                    <td>
                      <StatusChip label={a.passed ? t('cbt.passed') : t('cbt.needsWork')} tone={a.passed ? 'success' : 'warning'} />
                    </td>
                    <td>
                      <Link to={`/results/${a.attempt_id}`} className="qz-btn qz-btn-secondary qz-btn-sm">
                        {t('cbt.result')}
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

export function CbtInstructionsPage() {
  const { testId } = useParams();
  const { t, pick } = useI18n();
  const navigate = useNavigate();
  const [test, setTest] = useState<{
    id: string;
    title_en: string;
    title_hi: string | null;
    description_en: string | null;
    description_hi: string | null;
    instructions_en: string | null;
    instructions_hi: string | null;
    duration_minutes: number;
    total_marks: number;
    passing_percent: number;
  } | null>(null);
  const [sections, setSections] = useState<Array<{ id: string; title_en: string; title_hi: string | null; marks_per_question: number; negative_marks: number }>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!testId) return;
    (async () => {
      const [{ data: tst, error: tErr }, { data: secs }] = await Promise.all([
        supabase.from('tests').select('*').eq('id', testId).maybeSingle(),
        supabase.from('test_sections').select('*').eq('test_id', testId).order('sort_order'),
      ]);
      if (tErr || !tst) {
        setError('Test not found or not published.');
        return;
      }
      setTest(tst);
      setSections(secs ?? []);
    })();
  }, [testId]);

  if (error) {
    return (
      <div className="qz-container">
        <ErrorState message={error} onRetry={() => navigate('/test')} />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="qz-container">
        <SkeletonList count={2} />
      </div>
    );
  }

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 720 }}>
      <div className="qz-card qz-stack">
        <StatusChip label={t('cbt.instructions')} tone="primary" />
        <h1>{pick(test.title_en, test.title_hi)}</h1>
        {test.description_en && <p className="qz-muted">{pick(test.description_en, test.description_hi)}</p>}

        <div className="qz-grid-3">
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">Duration</div>
            <strong className="tabular-nums">{test.duration_minutes} min</strong>
          </div>
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">Total Marks</div>
            <strong className="tabular-nums">{formatScore(test.total_marks)}</strong>
          </div>
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">Passing Threshold</div>
            <strong className="tabular-nums">{test.passing_percent}%</strong>
          </div>
        </div>

        {sections.length > 0 && (
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Correct</th>
                  <th>Negative</th>
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => (
                  <tr key={s.id}>
                    <td>{pick(s.title_en, s.title_hi)}</td>
                    <td className="tabular-nums">+{s.marks_per_question}</td>
                    <td className="tabular-nums">-{s.negative_marks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="qz-muted">
          {pick(
            test.instructions_en ||
            'Answers auto-save to the server. The server enforces the test timer and computes your final score.',
            test.instructions_hi,
          )}
        </p>

        <div className="qz-row">
          <Link to="/test" className="qz-btn qz-btn-secondary">{t('app.back')}</Link>
          <button type="button" className="qz-btn qz-btn-primary" onClick={() => navigate(`/cbt/${test.id}/run`)}>
            <IconPlayerPlay size={18} aria-hidden="true" />
            {t('cbt.startTest')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface CbtQuestion extends RenderQuestionData {
  test_section_id: string;
  sort_order: number;
}

interface LocalAnswerState {
  selected_indexes: number[];
  numeric_answer: string;
  is_marked: boolean;
  is_visited: boolean;
  answer_version: number;
  time_spent_ms: number;
}

export function CbtRunnerPage() {
  const { testId } = useParams();
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string>('');
  const [testTitle, setTestTitle] = useState<string>('');
  const [sections, setSections] = useState<Array<{ id: string; title_en: string; title_hi: string | null }>>([]);
  const [questions, setQuestions] = useState<CbtQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, LocalAnswerState>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncPending, setSyncPending] = useState(0);

  const expiresAtMsRef = useRef<number>(0);
  const clockSkewMsRef = useRef<number>(0);
  const questionEnterMsRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);

  const queueStorageKey = attemptId ? `quizom_cbt_queue_${attemptId}` : '';

  const flushOfflineQueue = useCallback(async (attId: string) => {
    const key = `quizom_cbt_queue_${attId}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const queued = JSON.parse(raw) as Record<string, LocalAnswerState>;
    const entries = Object.entries(queued);
    if (entries.length === 0) return;

    const remaining: Record<string, LocalAnswerState> = {};
    for (const [qId, st] of entries) {
      const { error: sErr } = await supabase.rpc('save_answer', {
        p_attempt_id: attId,
        p_question_id: qId,
        p_selected_indexes: st.selected_indexes,
        p_numeric_answer: st.numeric_answer !== '' ? Number(st.numeric_answer) : undefined,
        p_is_marked: st.is_marked,
        p_is_visited: st.is_visited,
        p_answer_version: st.answer_version,
        p_time_spent_ms: st.time_spent_ms,
      });
      if (sErr) {
        remaining[qId] = st;
      }
    }
    if (Object.keys(remaining).length === 0) {
      window.localStorage.removeItem(key);
      setSyncPending(0);
    } else {
      window.localStorage.setItem(key, JSON.stringify(remaining));
      setSyncPending(Object.keys(remaining).length);
    }
  }, []);

  const handleFinalize = useCallback(
    async (attId: string) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        runHook('beforeAttemptSubmit', { attemptId: attId, testId: testId ?? null });
        await flushOfflineQueue(attId);
        const { data, error: fErr } = await supabase.rpc('finalize_attempt', {
          p_attempt_id: attId,
          p_idempotency_key: `submit_${attId}`,
        });
        if (fErr || !data) {
          pushToast(fErr?.message ?? 'Failed to submit attempt', 'error');
          setSubmitting(false);
          return;
        }
        runHook('afterAttemptFinalize', {
          attemptId: attId,
          score: Number(data.score),
          maxScore: Number(data.max_score),
        });
        navigate(`/results/${attId}`, { replace: true });
      } catch {
        setSubmitting(false);
      }
    },
    [flushOfflineQueue, navigate, pushToast, submitting, testId],
  );

  useEffect(() => {
    if (!testId) return;
    let active = true;
    (async () => {
      try {
        const idemKey = `cbt_${testId}_${new Date().toISOString().slice(0, 10)}`;
        const { data, error: startErr } = await supabase.rpc('start_attempt', {
          p_test_id: testId,
          p_idempotency_key: idemKey,
        });
        if (!active) return;
        if (startErr || !data) {
          setError(startErr?.message ?? 'Could not start CBT attempt');
          setLoading(false);
          return;
        }
        const payload = data as unknown as {
          attempt: { id: string; expires_at: string };
          server_now: string;
          test: { title_en: string; title_hi: string | null };
          sections: Array<{ id: string; title_en: string; title_hi: string | null }>;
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

        setAttemptId(payload.attempt.id);
        setTestTitle(pick(payload.test.title_en, payload.test.title_hi));
        setSections(payload.sections ?? []);
        setQuestions(payload.questions ?? []);

        const serverNowMs = new Date(payload.server_now).getTime();
        clockSkewMsRef.current = serverNowMs - Date.now();
        expiresAtMsRef.current = new Date(payload.attempt.expires_at).getTime();

        const map: Record<string, LocalAnswerState> = {};
        for (const q of payload.questions ?? []) {
          map[q.question_id] = {
            selected_indexes: [],
            numeric_answer: '',
            is_marked: false,
            is_visited: false,
            answer_version: 0,
            time_spent_ms: 0,
          };
        }
        for (const sa of payload.saved_answers ?? []) {
          map[sa.question_id] = {
            selected_indexes: sa.selected_indexes ?? [],
            numeric_answer: sa.numeric_answer !== null && sa.numeric_answer !== undefined ? String(sa.numeric_answer) : '',
            is_marked: sa.is_marked,
            is_visited: sa.is_visited,
            answer_version: sa.answer_version,
            time_spent_ms: sa.time_spent_ms,
          };
        }
        if ((payload.questions ?? []).length > 0) {
          const firstId = payload.questions[0].question_id;
          map[firstId] = { ...map[firstId], is_visited: true };
        }
        setAnswers(map);
        setLoading(false);
        void flushOfflineQueue(payload.attempt.id);
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : 'Failed to load CBT test');
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [testId, pick, flushOfflineQueue]);

  // Server-synchronized countdown timer
  useEffect(() => {
    if (!attemptId || expiresAtMsRef.current === 0) return;
    const tick = () => {
      const approxServerNow = Date.now() + clockSkewMsRef.current;
      const secs = Math.max(0, Math.floor((expiresAtMsRef.current - approxServerNow) / 1000));
      setRemainingSec(secs);
      if (secs <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleFinalize(attemptId);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [attemptId, handleFinalize]);

  useEffect(() => {
    if (!attemptId) return;
    const onOnline = () => void flushOfflineQueue(attemptId);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [attemptId, flushOfflineQueue]);

  const persistAnswer = useCallback(
    async (questionId: string, nextState: LocalAnswerState) => {
      if (!attemptId) return;
      const { data, error: sErr } = await supabase.rpc('save_answer', {
        p_attempt_id: attemptId,
        p_question_id: questionId,
        p_selected_indexes: nextState.selected_indexes,
        p_numeric_answer: nextState.numeric_answer !== '' ? Number(nextState.numeric_answer) : undefined,
        p_is_marked: nextState.is_marked,
        p_is_visited: nextState.is_visited,
        p_answer_version: nextState.answer_version,
        p_time_spent_ms: nextState.time_spent_ms,
      });

      if (sErr) {
        // Store in offline queue for retry
        const existingRaw = window.localStorage.getItem(queueStorageKey);
        const queue = existingRaw ? (JSON.parse(existingRaw) as Record<string, LocalAnswerState>) : {};
        queue[questionId] = nextState;
        window.localStorage.setItem(queueStorageKey, JSON.stringify(queue));
        setSyncPending(Object.keys(queue).length);
        return;
      }

      const res = data as { expired?: boolean } | null;
      if (res?.expired && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleFinalize(attemptId);
      }
    },
    [attemptId, handleFinalize, queueStorageKey],
  );

  function goToQuestion(idx: number) {
    if (idx < 0 || idx >= questions.length) return;
    const prevQ = questions[currentIdx];
    const spent = Date.now() - questionEnterMsRef.current;
    questionEnterMsRef.current = Date.now();

    if (prevQ) {
      setAnswers((prev) => {
        const cur = prev[prevQ.question_id];
        if (!cur) return prev;
        return {
          ...prev,
          [prevQ.question_id]: { ...cur, time_spent_ms: cur.time_spent_ms + spent },
        };
      });
    }

    const nextQ = questions[idx];
    setAnswers((prev) => ({
      ...prev,
      [nextQ.question_id]: { ...prev[nextQ.question_id], is_visited: true },
    }));
    setCurrentIdx(idx);
    setPaletteOpen(false);
  }

  function mutateCurrentAnswer(updater: (cur: LocalAnswerState) => LocalAnswerState, advanceNext = false) {
    const q = questions[currentIdx];
    if (!q) return;
    const spent = Date.now() - questionEnterMsRef.current;
    questionEnterMsRef.current = Date.now();

    const cur = answers[q.question_id];
    const updated = updater({
      ...cur,
      is_visited: true,
      time_spent_ms: cur.time_spent_ms + spent,
      answer_version: cur.answer_version + 1,
    });
    setAnswers((prev) => ({ ...prev, [q.question_id]: updated }));
    void persistAnswer(q.question_id, updated);

    if (advanceNext && currentIdx < questions.length - 1) {
      goToQuestion(currentIdx + 1);
    }
  }

  if (loading) {
    return (
      <div className="qz-container">
        <SkeletonList count={3} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="qz-container">
        <ErrorState message={error} onRetry={() => navigate('/test')} />
      </div>
    );
  }

  const q = questions[currentIdx];
  const curAns = answers[q?.question_id] ?? {
    selected_indexes: [],
    numeric_answer: '',
    is_marked: false,
    is_visited: true,
    answer_version: 1,
    time_spent_ms: 0,
  };

  const counts = questions.reduce(
    (acc, item) => {
      const st = answers[item.question_id];
      const hasAns =
        (st?.selected_indexes?.length ?? 0) > 0 || (st?.numeric_answer !== undefined && st.numeric_answer !== '');
      if (hasAns && st?.is_marked) acc.answeredMarked++;
      else if (hasAns) acc.answered++;
      else if (st?.is_marked) acc.marked++;
      else if (st?.is_visited) acc.visitedUnanswered++;
      else acc.notVisited++;
      return acc;
    },
    { answered: 0, marked: 0, answeredMarked: 0, visitedUnanswered: 0, notVisited: 0 },
  );

  // Distraction-free CBT shell (PRD 5.1, 7.1: no tab bar, no popups)
  return (
    <div className="qz-shell">
      <header className="qz-topbar">
        <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '50vw' }}>
          {testTitle}
        </strong>
        <div className="qz-row">
          {syncPending > 0 && <StatusChip label={`Pending sync: ${syncPending}`} tone="warning" />}
          <span
            className="qz-chip qz-chip-primary tabular-nums"
            aria-label={t('cbt.timeLeft')}
            data-testid="cbt-timer"
          >
            <IconClock size={16} aria-hidden="true" />
            {remainingSec !== null ? formatDurationSeconds(remainingSec) : '--:--'}
          </span>
        </div>
      </header>

      <div className="qz-container qz-stack" style={{ flex: 1 }}>
        {sections.length > 1 && (
          <div className="qz-row" role="tablist" aria-label="Test sections">
            {sections.map((sec) => {
              const firstInSec = questions.findIndex((item) => item.test_section_id === sec.id);
              const isActive = q?.test_section_id === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`qz-btn qz-btn-sm ${isActive ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                  onClick={() => firstInSec >= 0 && goToQuestion(firstInSec)}
                >
                  {pick(sec.title_en, sec.title_hi)}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
          {q && (
            <QuestionCard
              question={q}
              indexLabel={`${t('cbt.question')} ${currentIdx + 1} / ${questions.length}`}
              selectedIndexes={curAns.selected_indexes}
              numericValue={curAns.numeric_answer}
              onToggleOption={(optIdx) => {
                mutateCurrentAnswer((cur) => {
                  if (q.question_type === 'multi_mcq') {
                    const nextSel = cur.selected_indexes.includes(optIdx)
                      ? cur.selected_indexes.filter((x) => x !== optIdx)
                      : [...cur.selected_indexes, optIdx];
                    return { ...cur, selected_indexes: nextSel };
                  }
                  return { ...cur, selected_indexes: [optIdx] };
                });
              }}
              onNumericChange={(val) => {
                mutateCurrentAnswer((cur) => ({ ...cur, numeric_answer: val }));
              }}
            />
          )}

          <div className="qz-card qz-stack">
            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <div className="qz-row">
                <button
                  type="button"
                  className={`qz-btn qz-btn-sm ${curAns.is_marked ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                  onClick={() => mutateCurrentAnswer((cur) => ({ ...cur, is_marked: !cur.is_marked }))}
                >
                  {t('cbt.markReview')}
                </button>
                <button
                  type="button"
                  className="qz-btn qz-btn-ghost qz-btn-sm"
                  onClick={() =>
                    mutateCurrentAnswer((cur) => ({ ...cur, selected_indexes: [], numeric_answer: '' }))
                  }
                >
                  {t('cbt.clearResponse')}
                </button>
              </div>
              <button
                type="button"
                className="qz-btn qz-btn-secondary qz-btn-sm"
                onClick={() => setPaletteOpen((v) => !v)}
              >
                <IconLayoutGrid size={16} aria-hidden="true" />
                {t('cbt.palette')}
              </button>
            </div>

            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="qz-btn qz-btn-secondary"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(currentIdx - 1)}
              >
                {t('cbt.previous')}
              </button>

              <div className="qz-row">
                <button
                  type="button"
                  className="qz-btn qz-btn-primary"
                  onClick={() => mutateCurrentAnswer((cur) => cur, true)}
                >
                  {t('cbt.saveNext')}
                </button>
                <button
                  type="button"
                  className="qz-btn qz-btn-danger"
                  onClick={() => setConfirmSubmit(true)}
                  disabled={submitting}
                >
                  {t('cbt.submit')}
                </button>
              </div>
            </div>
          </div>

          {paletteOpen && (
            <div className="qz-card qz-stack">
              <div className="qz-row" style={{ justifyContent: 'space-between' }}>
                <strong>{t('cbt.palette')}</strong>
                <span className="qz-muted tabular-nums">
                  {counts.answered + counts.answeredMarked}/{questions.length} {t('cbt.answered')}
                </span>
              </div>
              <div className="qz-palette-grid">
                {questions.map((item, idx) => {
                  const st = answers[item.question_id];
                  const hasAns =
                    (st?.selected_indexes?.length ?? 0) > 0 ||
                    (st?.numeric_answer !== undefined && st.numeric_answer !== '');
                  let stateCls = 'qz-state-not-visited';
                  if (hasAns && st?.is_marked) stateCls = 'qz-state-answered-marked';
                  else if (hasAns) stateCls = 'qz-state-answered';
                  else if (st?.is_marked) stateCls = 'qz-state-marked';
                  else if (st?.is_visited) stateCls = 'qz-state-visited-unanswered';

                  return (
                    <button
                      key={item.question_id}
                      type="button"
                      className={`qz-palette-btn ${stateCls}`}
                      onClick={() => goToQuestion(idx)}
                      aria-current={idx === currentIdx ? 'true' : undefined}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmit}
        title={t('cbt.submitConfirmTitle')}
        body={`${t('cbt.submitConfirmBody')} (${t('cbt.answered')}: ${counts.answered + counts.answeredMarked}, ${t('cbt.marked')}: ${counts.marked + counts.answeredMarked}, ${t('cbt.notVisited')}: ${counts.notVisited})`}
        confirmLabel={t('cbt.submit')}
        busy={submitting}
        onConfirm={() => void handleFinalize(attemptId)}
        onCancel={() => setConfirmSubmit(false)}
      />
    </div>
  );
}

export function AttemptResultPage() {
  const { attemptId } = useParams();
  const { t, pick } = useI18n();
  const [result, setResult] = useState<{
    attempt_id: string;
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
      title_en: string;
      title_hi?: string;
      score: number;
      max_score: number;
      accuracy_percent: number;
      time_spent_seconds: number;
    }>;
    topic_breakdown: Array<{
      topic_id: string;
      topic_name_en: string;
      topic_name_hi?: string;
      accuracy_percent: number;
    }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    supabase
      .rpc('get_attempt_result', { p_attempt_id: attemptId })
      .then(({ data, error: err }) => {
        if (err || !data) setError(err?.message ?? 'Result not available');
        else setResult(data as unknown as typeof result);
      });
  }, [attemptId]);

  if (error) {
    return (
      <div className="qz-container">
        <ErrorState message={error} />
      </div>
    );
  }
  if (!result) {
    return (
      <div className="qz-container">
        <SkeletonList count={3} />
      </div>
    );
  }

  const weakTopics = (result.topic_breakdown ?? []).filter((tp) => tp.accuracy_percent < 70);
  const hookNodes = runHook('extendResult', { attemptId: result.attempt_id });

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 880 }}>
      <div className="qz-card qz-stack">
        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <h1>{t('cbt.result')}</h1>
          <StatusChip
            label={result.passed ? t('cbt.passed') : t('cbt.needsWork')}
            tone={result.passed ? 'success' : 'warning'}
          />
        </div>

        <div className="qz-grid-3">
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">{t('cbt.score')}</div>
            <strong className="tabular-nums" style={{ fontSize: 'var(--text-2xl)' }}>
              {formatScore(result.score)} / {formatScore(result.max_score)}
            </strong>
          </div>
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">{t('cbt.accuracy')}</div>
            <strong className="tabular-nums" style={{ fontSize: 'var(--text-2xl)' }}>
              {result.accuracy_percent}%
            </strong>
          </div>
          <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
            <div className="qz-muted">{t('cbt.timeTaken')}</div>
            <strong className="tabular-nums" style={{ fontSize: 'var(--text-2xl)' }}>
              {formatDurationSeconds(result.time_taken_seconds)}
            </strong>
          </div>
        </div>

        <div className="qz-row">
          <StatusChip label={`Correct: ${result.correct_count}`} tone="success" />
          <StatusChip label={`Wrong: ${result.wrong_count} (-${formatScore(result.negative_marks_total)})`} tone="danger" />
          <StatusChip label={`Unattempted: ${result.unattempted_count}`} />
        </div>

        {result.section_breakdown?.length > 0 && (
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th>{t('cbt.score')}</th>
                  <th>{t('cbt.accuracy')}</th>
                  <th>{t('cbt.timeTaken')}</th>
                </tr>
              </thead>
              <tbody>
                {result.section_breakdown.map((sec, idx) => (
                  <tr key={idx}>
                    <td>{pick(sec.title_en, sec.title_hi)}</td>
                    <td className="tabular-nums">{formatScore(sec.score)} / {formatScore(sec.max_score)}</td>
                    <td className="tabular-nums">{sec.accuracy_percent}%</td>
                    <td className="tabular-nums">{formatDurationSeconds(sec.time_spent_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {weakTopics.length > 0 && (
          <div className="qz-row">
            <span className="qz-muted">Weak topics:</span>
            {weakTopics.map((tp) => (
              <StatusChip
                key={tp.topic_id}
                label={`${pick(tp.topic_name_en, tp.topic_name_hi)} (${tp.accuracy_percent}%)`}
                tone="warning"
              />
            ))}
          </div>
        )}

        <div className="qz-row">
          <Link to={`/results/${result.attempt_id}/solutions`} className="qz-btn qz-btn-primary">
            {t('cbt.reviewSolutions')}
          </Link>
          <Link to="/mistakes" className="qz-btn qz-btn-secondary">
            <IconRepeat size={18} aria-hidden="true" />
            {t('mistakes.title')}
          </Link>
          <Link to="/practice?mode=retest" className="qz-btn qz-btn-secondary">
            {t('mistakes.retestMistakes')}
          </Link>
        </div>
      </div>

      {hookNodes}
    </div>
  );
}

export function AttemptSolutionsPage() {
  const { attemptId } = useParams();
  const { t, pick } = useI18n();
  const [filter, setFilter] = useState<'all' | 'correct' | 'wrong' | 'unattempted'>('all');
  const [snapshot, setSnapshot] = useState<{
    questions: Array<{
      question_id: string;
      stem_en: string;
      stem_hi?: string;
      question_type: string;
      options: Array<{ option_index: number; label_en: string; label_hi?: string }>;
      selected_indexes: number[];
      user_numeric: number | null;
      correct_indexes: number[];
      key_numeric: number | null;
      is_attempted: boolean;
      is_correct: boolean;
      score_delta: number;
      explanation_en?: string;
      explanation_hi?: string;
      solution_en?: string;
      solution_hi?: string;
    }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    supabase
      .rpc('get_attempt_solutions', { p_attempt_id: attemptId })
      .then(({ data, error: err }) => {
        if (err || !data) setError(err?.message ?? 'Solutions unavailable');
        else setSnapshot(data as unknown as typeof snapshot);
      });
  }, [attemptId]);

  if (error) {
    return (
      <div className="qz-container">
        <ErrorState message={error} />
      </div>
    );
  }
  if (!snapshot) {
    return (
      <div className="qz-container">
        <SkeletonList count={3} />
      </div>
    );
  }

  const filtered = snapshot.questions.filter((q) => {
    if (filter === 'correct') return q.is_correct;
    if (filter === 'wrong') return q.is_attempted && !q.is_correct;
    if (filter === 'unattempted') return !q.is_attempted;
    return true;
  });

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 880 }}>
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('cbt.reviewSolutions')}</h1>
        <Link to={`/results/${attemptId}`} className="qz-btn qz-btn-secondary qz-btn-sm">
          {t('app.back')}
        </Link>
      </div>

      <div className="qz-row">
        {(['all', 'correct', 'wrong', 'unattempted'] as const).map((f) => (
          <button
            key={f}
            type="button"
            className={`qz-btn qz-btn-sm ${filter === f ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setFilter(f)}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>

      {filtered.map((q, idx) => (
        <div key={q.question_id} className="qz-card qz-stack">
          <div className="qz-row" style={{ justifyContent: 'space-between' }}>
            <strong>Q{idx + 1}</strong>
            <StatusChip
              label={
                q.is_correct
                  ? `Correct (+${formatScore(q.score_delta)})`
                  : q.is_attempted
                    ? `Wrong (${formatScore(q.score_delta)})`
                    : 'Unattempted'
              }
              tone={q.is_correct ? 'success' : q.is_attempted ? 'danger' : 'default'}
            />
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{pick(q.stem_en, q.stem_hi)}</div>

          {q.question_type === 'numeric' ? (
            <div className="qz-row">
              <span>Your answer: <strong>{q.user_numeric ?? '—'}</strong></span>
              <span>Correct answer: <strong>{q.key_numeric}</strong></span>
            </div>
          ) : (
            <div className="qz-stack" style={{ gap: 8 }}>
              {q.options.map((opt) => {
                const isCorr = q.correct_indexes.includes(opt.option_index);
                const isSel = q.selected_indexes.includes(opt.option_index);
                const cls = ['qz-option', isCorr ? 'correct' : isSel ? 'wrong' : ''].filter(Boolean).join(' ');
                return (
                  <div key={opt.option_index} className={cls} style={{ cursor: 'default' }}>
                    <span style={{ fontWeight: 600 }}>{String.fromCharCode(65 + opt.option_index)}.</span>
                    <span style={{ flex: 1 }}>{pick(opt.label_en, opt.label_hi)}</span>
                    {isCorr && <IconCheck size={18} color="var(--success)" />}
                    {!isCorr && isSel && <IconX size={18} color="var(--danger)" />}
                  </div>
                );
              })}
            </div>
          )}

          {(q.explanation_en || q.solution_en) && (
            <div className="qz-card" style={{ background: 'var(--neutral-50)', padding: 12 }}>
              <strong>Solution: </strong>
              <span style={{ whiteSpace: 'pre-wrap' }}>
                {pick(q.explanation_en || q.solution_en, q.explanation_hi || q.solution_hi)}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
