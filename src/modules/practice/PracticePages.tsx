import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  IconArrowRight,
  IconBook,
  IconCheck,
  IconPlayerPlay,
  IconRefresh,
  IconX,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import {
  EmptyState,
  QuestionCard,
  type QuestionView,
  SkeletonList,
  StatusChip,
  useToast,
} from '@/components/ui';
import { formatDateTime, formatPercent, formatScore } from '@/core/format';

interface SimpleItem {
  id: string;
  name_en: string;
  name_hi: string;
  exam_id?: string | null;
  subject_id?: string | null;
  chapter_id?: string | null;
}

interface PracticeFeedback {
  is_correct: boolean;
  correct_indexes: number[];
  correct_numeric: number | null;
  explanation_en: string | null;
  explanation_hi: string | null;
  solution_en: string | null;
  solution_hi: string | null;
}

interface PracticeSummaryItem {
  question_id: string;
  stem_en: string;
  stem_hi: string | null;
  is_answered: boolean;
  is_correct: boolean;
  explanation_en: string | null;
  explanation_hi: string | null;
}

interface HistoryRow {
  id: string;
  mode: string;
  feedback_mode: string;
  status: string;
  total_questions: number;
  correct_count: number;
  score: number;
  created_at: string;
}

type PracticeMode = 'topic' | 'chapter' | 'subject' | 'exam' | 'pyq' | 'mistake' | 'custom' | 'retest';

export function PracticePage() {
  const { profile } = useAuth();
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  // Setup state (PR1)
  const [mode, setMode] = useState<PracticeMode>((searchParams.get('mode') as PracticeMode) || 'topic');
  const [feedbackMode, setFeedbackMode] = useState<'learning' | 'test'>('learning');
  const [examId, setExamId] = useState<string>(profile?.target_exam_id ?? '');
  const [subjectId, setSubjectId] = useState<string>('');
  const [chapterId, setChapterId] = useState<string>('');
  const [topicId, setTopicId] = useState<string>(searchParams.get('topic') ?? '');
  const [difficulty, setDifficulty] = useState<string>('');
  const [limit, setLimit] = useState<number>(10);

  const [exams, setExams] = useState<SimpleItem[]>([]);
  const [subjects, setSubjects] = useState<SimpleItem[]>([]);
  const [chapters, setChapters] = useState<SimpleItem[]>([]);
  const [topics, setTopics] = useState<SimpleItem[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loadingSetup, setLoadingSetup] = useState(true);
  const [starting, setStarting] = useState(false);

  // Active session state (PR2)
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionView[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, number[]>>({});
  const [numericMap, setNumericMap] = useState<Record<string, string>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, PracticeFeedback>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [bookmarkedSet, setBookmarkedSet] = useState<Set<string>>(new Set());
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  // Summary state (PR3)
  const [summary, setSummary] = useState<{
    score: number;
    correct_count: number;
    total_questions: number;
    review: PracticeSummaryItem[];
  } | null>(null);

  // Sync URL query params (e.g. /practice?mode=mistake or /practice?topic=...)
  useEffect(() => {
    const qMode = searchParams.get('mode') as PracticeMode | null;
    const qTopic = searchParams.get('topic');
    if (qMode) setMode(qMode);
    if (qTopic) {
      setMode('topic');
      setTopicId(qTopic);
    }
  }, [searchParams]);

  const loadHistory = useCallback(async () => {
    const { data: hist } = await supabase
      .from('practice_sessions')
      .select('id, mode, feedback_mode, status, total_questions, correct_count, score, created_at')
      .order('created_at', { ascending: false })
      .limit(10);
    setHistory((hist ?? []) as HistoryRow[]);
  }, []);

  // Load taxonomy & bookmarks once on mount (fixes examId override loop!)
  useEffect(() => {
    let active = true;
    async function loadTax() {
      setLoadingSetup(true);
      const [{ data: ex }, { data: sub }, { data: ch }, { data: tp }, { data: hist }, { data: bm }] =
        await Promise.all([
          supabase.from('exams').select('id, name_en, name_hi').eq('is_active', true).order('name_en'),
          supabase.from('subjects').select('id, name_en, name_hi, exam_id').eq('is_active', true).order('sort_order'),
          supabase.from('chapters').select('id, name_en, name_hi, subject_id').eq('is_active', true).order('sort_order'),
          supabase.from('topics').select('id, name_en, name_hi, chapter_id').eq('is_active', true).order('sort_order'),
          supabase
            .from('practice_sessions')
            .select('id, mode, feedback_mode, status, total_questions, correct_count, score, created_at')
            .order('created_at', { ascending: false })
            .limit(10),
          supabase.from('bookmarks').select('target_id').eq('target_type', 'question'),
        ]);
      if (!active) return;
      setExams(ex ?? []);
      setSubjects(sub ?? []);
      setChapters(ch ?? []);
      setTopics(tp ?? []);
      setHistory((hist ?? []) as HistoryRow[]);
      setBookmarkedSet(new Set((bm ?? []).map((b) => b.target_id)));
      setLoadingSetup(false);
    }
    void loadTax();
    return () => {
      active = false;
    };
  }, []);

  const visibleSubjects = examId ? subjects.filter((s) => s.exam_id === examId) : subjects;
  const visibleChapters = subjectId ? chapters.filter((c) => c.subject_id === subjectId) : chapters;
  const visibleTopics = chapterId ? topics.filter((tp) => tp.chapter_id === chapterId) : topics;

  const startSession = async (overrideMode?: PracticeMode) => {
    const activeMode = overrideMode ?? mode;
    setStarting(true);
    setSummary(null);
    const { data, error } = await supabase.rpc('start_practice_session', {
      p_mode: activeMode,
      p_feedback_mode: feedbackMode,
      p_exam_id: examId || undefined,
      p_subject_id: subjectId || undefined,
      p_chapter_id: chapterId || undefined,
      p_topic_id: topicId || undefined,
      p_difficulty: difficulty || undefined,
      p_limit: limit,
    });
    setStarting(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    const payload = data as unknown as { session: { id: string }; questions: QuestionView[] };
    if (!payload.questions || payload.questions.length === 0) {
      toast(t('practice.emptyTitle'), 'info');
      return;
    }
    setSessionId(payload.session.id);
    setQuestions(payload.questions);
    setCurrentIdx(0);
    setSelectedMap({});
    setNumericMap({});
    setFeedbackMap({});
    setSavedMap({});
  };

  const currentQuestion = questions[currentIdx];

  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion) return;
    if (feedbackMode === 'learning' && feedbackMap[currentQuestion.question_id]) return;
    const prev = selectedMap[currentQuestion.question_id] ?? [];
    const next =
      currentQuestion.question_type === 'multi_mcq'
        ? prev.includes(optionIndex)
          ? prev.filter((i) => i !== optionIndex)
          : [...prev, optionIndex]
        : [optionIndex];
    setSelectedMap((m) => ({ ...m, [currentQuestion.question_id]: next }));
  };

  const submitCurrentAnswer = async () => {
    if (!sessionId || !currentQuestion) return;
    const qid = currentQuestion.question_id;
    const sel = selectedMap[qid] ?? [];
    const numStr = (numericMap[qid] ?? '').trim();

    if (currentQuestion.question_type === 'numeric' ? numStr === '' : sel.length === 0) {
      toast(t('practice.selectAnswerFirst'), 'info');
      return;
    }

    const numVal = currentQuestion.question_type === 'numeric' ? Number(numStr) : undefined;
    setSubmittingAnswer(true);
    const { data, error } = await supabase.rpc('submit_practice_answer', {
      p_session_id: sessionId,
      p_question_id: qid,
      p_selected_indexes: sel,
      p_numeric_answer: numVal,
    });
    setSubmittingAnswer(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }

    setSavedMap((m) => ({ ...m, [qid]: true }));

    if (feedbackMode === 'learning') {
      setFeedbackMap((m) => ({ ...m, [qid]: data as unknown as PracticeFeedback }));
    } else if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      toast(t('cbt.saved'), 'success');
    }
  };

  const finishSession = async () => {
    if (!sessionId) return;
    const { data, error } = await supabase.rpc('complete_practice_session', {
      p_session_id: sessionId,
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    const payload = data as unknown as {
      session: { score: number; correct_count: number; total_questions: number };
      review: PracticeSummaryItem[];
    };
    setSummary({
      score: Number(payload.session.score ?? 0),
      correct_count: payload.session.correct_count ?? 0,
      total_questions: payload.session.total_questions ?? questions.length,
      review: payload.review ?? [],
    });
    setSessionId(null);
    void loadHistory();
  };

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

  // PR3: Summary View
  if (summary) {
    const acc = summary.total_questions > 0 ? (summary.correct_count / summary.total_questions) * 100 : 0;
    const hasWrong = summary.review.some((r) => r.is_answered && !r.is_correct);
    return (
      <div className="qz-stack">
        <div className="qz-page-header">
          <div>
            <h1 className="qz-page-title">{t('practice.summaryTitle')}</h1>
          </div>
          <div className="qz-row">
            {hasWrong && (
              <button type="button" className="qz-btn qz-btn-primary" onClick={() => void startSession('retest')}>
                <IconRefresh size={16} />
                {t('practice.retestWrong')}
              </button>
            )}
            <button
              type="button"
              className="qz-btn qz-btn-secondary"
              onClick={() => {
                setSummary(null);
                setQuestions([]);
              }}
            >
              {t('practice.backToPractice')}
            </button>
          </div>
        </div>

        <div className="qz-kpi-band qz-kpi-band--3">
          <div className="qz-kpi-cell">
            <div className="qz-kpi-label">{t('practice.score')}</div>
            <div className="qz-kpi-value">{formatScore(summary.score)}</div>
          </div>
          <div className="qz-kpi-cell">
            <div className="qz-kpi-label">{t('practice.correct')}</div>
            <div className="qz-kpi-value" style={{ color: 'var(--success-text)' }}>
              {summary.correct_count} / {summary.total_questions}
            </div>
          </div>
          <div className="qz-kpi-cell">
            <div className="qz-kpi-label">{t('practice.accuracy')}</div>
            <div className="qz-kpi-value">{formatPercent(acc)}</div>
          </div>
        </div>

        <div className="qz-stack-sm">
          {summary.review.map((item, idx) => (
            <div key={item.question_id} className="qz-card-tight qz-stack-sm">
              <div className="qz-row-between">
                <strong className="tabular-nums">Q{idx + 1}</strong>
                <StatusChip status={!item.is_answered ? 'DRAFT' : item.is_correct ? 'PUBLISHED' : 'SUSPENDED'} />
              </div>
              <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{pick(item.stem_en, item.stem_hi)}</div>
              {(item.explanation_en || item.explanation_hi) && (
                <div className="qz-surface-muted" style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  {pick(item.explanation_en, item.explanation_hi)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // PR2: Active Practice Session
  if (sessionId && currentQuestion) {
    const qid = currentQuestion.question_id;
    const fb = feedbackMap[qid];
    const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);
    const answeredCount = Object.keys(savedMap).length;

    return (
      <div className="qz-container--narrow qz-stack">
        <div className="qz-row-between">
          <div>
            <h1 className="qz-page-title" style={{ fontSize: 20 }}>
              {t('practice.title')}
            </h1>
            <div className="qz-meta-row tabular-nums" style={{ marginTop: 2 }}>
              <span>
                Q {currentIdx + 1} / {questions.length}
              </span>
              <span className="qz-meta-sep">·</span>
              <span>{answeredCount} saved</span>
              <span className="qz-meta-sep">·</span>
              <span>{feedbackMode === 'learning' ? 'Learning Mode' : 'Test Mode'}</span>
            </div>
          </div>
          <button type="button" className="qz-btn qz-btn-secondary qz-btn-sm" onClick={() => void finishSession()}>
            {t('practice.finishSession')}
          </button>
        </div>

        <div className="qz-progress">
          <div className="qz-progress-bar" style={{ width: `${progressPct}%` }} />
        </div>

        <QuestionCard
          indexLabel={`Q${currentIdx + 1}`}
          question={currentQuestion}
          selectedIndexes={selectedMap[qid] ?? []}
          numericAnswer={numericMap[qid] ?? ''}
          onSelectIndex={handleSelectOption}
          onChangeNumeric={(v) => setNumericMap((m) => ({ ...m, [qid]: v }))}
          disabled={Boolean(fb)}
          correctIndexes={fb?.correct_indexes}
          correctNumeric={fb?.correct_numeric}
          bookmarked={bookmarkedSet.has(qid)}
          onToggleBookmark={() => void toggleBookmark(qid)}
        />

        {fb && (
          <div className={`qz-callout ${fb.is_correct ? '' : 'qz-callout--danger'}`} style={fb.is_correct ? { background: 'var(--success-bg)', borderColor: 'var(--success-border)', color: 'var(--success-text)' } : undefined}>
            <div className="qz-row" style={{ marginBottom: 6, fontWeight: 600 }}>
              {fb.is_correct ? <IconCheck size={18} /> : <IconX size={18} />}
              <span>{fb.is_correct ? t('practice.correct') : t('practice.incorrect')}</span>
            </div>
            {(fb.explanation_en || fb.explanation_hi) && (
              <div style={{ color: 'var(--text-primary)', marginBottom: fb.solution_en || fb.solution_hi ? 6 : 0 }}>
                <strong>{t('practice.explanation')}:</strong> {pick(fb.explanation_en, fb.explanation_hi)}
              </div>
            )}
            {(fb.solution_en || fb.solution_hi) && (
              <div style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
                {pick(fb.solution_en, fb.solution_hi)}
              </div>
            )}
          </div>
        )}

        <div className="qz-row-between">
          <button
            type="button"
            className="qz-btn qz-btn-secondary"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
          >
            Previous
          </button>

          <div className="qz-row">
            {feedbackMode === 'learning' && !fb && (
              <button
                type="button"
                className="qz-btn qz-btn-primary"
                disabled={submittingAnswer}
                onClick={() => void submitCurrentAnswer()}
              >
                {submittingAnswer ? t('app.loading') : t('practice.checkAnswer')}
              </button>
            )}
            {feedbackMode === 'test' && (
              <button
                type="button"
                className="qz-btn qz-btn-primary"
                disabled={submittingAnswer}
                onClick={() => void submitCurrentAnswer()}
              >
                {submittingAnswer
                  ? t('app.loading')
                  : currentIdx < questions.length - 1
                    ? t('cbt.saveNext')
                    : t('app.save')}
              </button>
            )}
            {(fb || feedbackMode === 'test') && currentIdx < questions.length - 1 && (
              <button
                type="button"
                className="qz-btn qz-btn-secondary"
                onClick={() => setCurrentIdx((i) => i + 1)}
              >
                {t('practice.nextQuestion')} <IconArrowRight size={16} />
              </button>
            )}
            {currentIdx === questions.length - 1 && (fb || savedMap[qid]) && (
              <button type="button" className="qz-btn qz-btn-primary" onClick={() => void finishSession()}>
                {t('practice.finishSession')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // PR1: Practice Hub & Setup
  const modeButtons: Array<{ key: PracticeMode; label: string }> = [
    { key: 'topic', label: t('practice.modeTopic') },
    { key: 'chapter', label: t('practice.modeChapter') },
    { key: 'subject', label: t('practice.modeSubject') },
    { key: 'exam', label: t('practice.modeExam') },
    { key: 'pyq', label: t('practice.modePyq') },
    { key: 'mistake', label: t('practice.modeMistake') },
    { key: 'custom', label: t('practice.modeCustom') },
  ];

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('practice.title')}</h1>
          <p className="qz-page-subtitle">Topic, chapter, subject, exam, PYQ, and mistake drills</p>
        </div>
      </div>

      {loadingSetup ? (
        <SkeletonList rows={3} />
      ) : (
        <div className="qz-card qz-stack">
          <div className="qz-tabs" role="tablist" aria-label="Practice mode">
            {modeButtons.map((m) => (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={mode === m.key}
                className={`qz-tab ${mode === m.key ? 'active' : ''}`}
                onClick={() => setMode(m.key)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="qz-grid-3">
            <div className="qz-field">
              <label className="qz-label">{t('practice.modeExam')}</label>
              <select
                className="qz-select"
                value={examId}
                onChange={(e) => {
                  setExamId(e.target.value);
                  setSubjectId('');
                  setChapterId('');
                  setTopicId('');
                }}
              >
                <option value="">{t('practice.all')}</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {pick(ex.name_en, ex.name_hi)}
                  </option>
                ))}
              </select>
            </div>

            {['subject', 'chapter', 'topic', 'custom', 'pyq'].includes(mode) && (
              <div className="qz-field">
                <label className="qz-label">{t('practice.modeSubject')}</label>
                <select
                  className="qz-select"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setChapterId('');
                    setTopicId('');
                  }}
                >
                  <option value="">{t('practice.all')}</option>
                  {visibleSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.name_en, s.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {['chapter', 'topic', 'custom'].includes(mode) && (
              <div className="qz-field">
                <label className="qz-label">{t('practice.modeChapter')}</label>
                <select
                  className="qz-select"
                  value={chapterId}
                  onChange={(e) => {
                    setChapterId(e.target.value);
                    setTopicId('');
                  }}
                >
                  <option value="">{t('practice.all')}</option>
                  {visibleChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name_en, c.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {['topic', 'custom'].includes(mode) && (
              <div className="qz-field">
                <label className="qz-label">{t('practice.modeTopic')}</label>
                <select className="qz-select" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                  <option value="">{t('practice.all')}</option>
                  {visibleTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {pick(tp.name_en, tp.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="qz-field">
              <label className="qz-label">{t('practice.difficulty')}</label>
              <select className="qz-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="">{t('practice.all')}</option>
                <option value="easy">{t('practice.easy')}</option>
                <option value="medium">{t('practice.medium')}</option>
                <option value="hard">{t('practice.hard')}</option>
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label">{t('practice.feedbackMode')}</label>
              <select
                className="qz-select"
                value={feedbackMode}
                onChange={(e) => setFeedbackMode(e.target.value as 'learning' | 'test')}
              >
                <option value="learning">{t('practice.learningMode')}</option>
                <option value="test">{t('practice.testMode')}</option>
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label">{t('practice.questionCount')}</label>
              <select className="qz-select" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                {[5, 10, 15, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="qz-row">
            <button
              type="button"
              className="qz-btn qz-btn-primary qz-btn-mobile-full"
              disabled={starting}
              onClick={() => void startSession()}
            >
              <IconPlayerPlay size={17} />
              {starting ? t('app.loading') : t('practice.startSession')}
            </button>
          </div>
        </div>
      )}

      {/* Practice History */}
      <div className="qz-stack-sm">
        <h2 className="qz-section-title">{t('practice.history')}</h2>
        {history.length === 0 ? (
          <EmptyState title={t('practice.emptyTitle')} body={t('practice.emptyBody')} icon={<IconBook size={24} />} />
        ) : (
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Feedback</th>
                  <th>Correct</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td style={{ textTransform: 'capitalize', fontWeight: 500 }}>{h.mode}</td>
                    <td style={{ textTransform: 'capitalize' }}>{h.feedback_mode}</td>
                    <td className="tabular-nums">
                      {h.correct_count} / {h.total_questions}
                    </td>
                    <td className="tabular-nums">{formatScore(h.score)}</td>
                    <td>
                      <StatusChip status={h.status === 'COMPLETED' ? 'PUBLISHED' : 'IN_PROGRESS'} />
                    </td>
                    <td className="qz-muted tabular-nums">{formatDateTime(h.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
