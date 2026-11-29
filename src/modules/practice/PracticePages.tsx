import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IconBookmark, IconBookmarkFilled, IconCheck, IconPlayerPlay, IconX } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { formatDateShort, formatScore } from '@/core/format';
import {
  EmptyState,
  QuestionCard,
  SkeletonList,
  StatusChip,
  useToast,
  type RenderQuestionData,
} from '@/components/ui';

type PracticeMode = 'topic' | 'chapter' | 'subject' | 'exam' | 'custom' | 'pyq' | 'mistake' | 'retest';

interface PracticeSessionPayload {
  session: { id: string; mode: string; feedback_mode: 'learning' | 'test'; total_questions: number };
  questions: RenderQuestionData[];
}

interface PracticeFeedback {
  feedback_mode: 'learning' | 'test';
  is_correct?: boolean;
  correct_indexes?: number[];
  numeric_answer?: number | null;
  explanation_en?: string | null;
  explanation_hi?: string | null;
  solution_en?: string | null;
  solution_hi?: string | null;
}

interface PracticeReviewItem {
  question_id: string;
  stem_en: string;
  stem_hi?: string | null;
  question_type: string;
  selected_indexes: number[];
  numeric_answer: number | null;
  is_answered: boolean;
  is_correct: boolean;
  correct_indexes: number[];
  correct_numeric: number | null;
  explanation_en?: string | null;
  explanation_hi?: string | null;
  solution_en?: string | null;
  solution_hi?: string | null;
}

export function PracticePage() {
  const { profile, user } = useAuth();
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialMode = (searchParams.get('mode') as PracticeMode) || 'exam';
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [feedbackMode, setFeedbackMode] = useState<'learning' | 'test'>('learning');
  const [difficulty, setDifficulty] = useState<string>('');
  const [limit, setLimit] = useState<number>(20);

  const [exams, setExams] = useState<Array<{ id: string; name_en: string; name_hi: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; exam_id: string; name_en: string; name_hi: string }>>([]);
  const [chapters, setChapters] = useState<Array<{ id: string; subject_id: string; name_en: string; name_hi: string }>>([]);
  const [topics, setTopics] = useState<Array<{ id: string; chapter_id: string; name_en: string; name_hi: string }>>([]);

  const [examId, setExamId] = useState<string>(profile?.target_exam_id ?? '');
  const [subjectId, setSubjectId] = useState<string>('');
  const [chapterId, setChapterId] = useState<string>('');
  const [topicId, setTopicId] = useState<string>(searchParams.get('topicId') ?? '');

  const [history, setHistory] = useState<
    Array<{ id: string; mode: string; feedback_mode: string; score: number; total_questions: number; correct_count: number; status: string; created_at: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  // Active session state
  const [activePayload, setActivePayload] = useState<PracticeSessionPayload | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, number[]>>({});
  const [numericMap, setNumericMap] = useState<Record<string, string>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, PracticeFeedback>>({});
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [reviewResult, setReviewResult] = useState<{
    session: { score: number; total_questions: number; correct_count: number };
    review: PracticeReviewItem[];
  } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [{ data: ex }, { data: sub }, { data: ch }, { data: tp }, { data: hist }, { data: bks }] =
          await Promise.all([
            supabase.from('exams').select('id, name_en, name_hi').eq('is_active', true).order('name_en'),
            supabase.from('subjects').select('id, exam_id, name_en, name_hi').eq('is_active', true).order('sort_order'),
            supabase.from('chapters').select('id, subject_id, name_en, name_hi').eq('is_active', true).order('sort_order'),
            supabase.from('topics').select('id, chapter_id, name_en, name_hi').eq('is_active', true).order('sort_order'),
            user
              ? supabase
                .from('practice_sessions')
                .select('id, mode, feedback_mode, score, total_questions, correct_count, status, created_at')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(10)
              : Promise.resolve({ data: [] }),
            user
              ? supabase.from('bookmarks').select('target_id').eq('user_id', user.id).eq('target_type', 'question')
              : Promise.resolve({ data: [] }),
          ]);
        setExams(ex ?? []);
        setSubjects(sub ?? []);
        setChapters(ch ?? []);
        setTopics(tp ?? []);
        setHistory(hist ?? []);
        setBookmarkedIds(new Set((bks ?? []).map((b) => b.target_id)));
        if (!examId && ex && ex.length > 0) setExamId(ex[0].id);
      } finally {
        setLoading(false);
      }
    })();
  }, [user, examId]);

  const filteredSubjects = subjects.filter((s) => !examId || s.exam_id === examId);
  const filteredChapters = chapters.filter((c) => !subjectId || c.subject_id === subjectId);
  const filteredTopics = topics.filter((tp) => !chapterId || tp.chapter_id === chapterId);

  async function startSession() {
    setStarting(true);
    try {
      const { data, error } = await supabase.rpc('start_practice_session', {
        p_mode: mode,
        p_feedback_mode: feedbackMode,
        p_exam_id: examId || undefined,
        p_subject_id: subjectId || undefined,
        p_chapter_id: chapterId || undefined,
        p_topic_id: topicId || undefined,
        p_difficulty: difficulty || undefined,
        p_limit: limit,
      });
      if (error) {
        pushToast(error.message, 'error');
        return;
      }
      const payload = data as unknown as PracticeSessionPayload;
      if (!payload.questions || payload.questions.length === 0) {
        pushToast(t('practice.noQuestions'), 'error');
        return;
      }
      setActivePayload(payload);
      setCurrentIdx(0);
      setSelectedMap({});
      setNumericMap({});
      setFeedbackMap({});
      setReviewResult(null);
    } finally {
      setStarting(false);
    }
  }

  async function checkOrSaveCurrent() {
    if (!activePayload) return;
    const q = activePayload.questions[currentIdx];
    const sel = selectedMap[q.question_id] ?? [];
    const numRaw = numericMap[q.question_id];
    const numVal = numRaw !== undefined && numRaw !== '' ? Number(numRaw) : null;

    const { data, error } = await supabase.rpc('submit_practice_answer', {
      p_session_id: activePayload.session.id,
      p_question_id: q.question_id,
      p_selected_indexes: sel,
      p_numeric_answer: numVal ?? undefined,
    });
    if (error) {
      pushToast(error.message, 'error');
      return;
    }
    const fb = data as unknown as PracticeFeedback;
    setFeedbackMap((prev) => ({ ...prev, [q.question_id]: fb }));
    if (activePayload.session.feedback_mode === 'test' && currentIdx < activePayload.questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    }
  }

  async function finishSession() {
    if (!activePayload) return;
    const { data, error } = await supabase.rpc('complete_practice_session', {
      p_session_id: activePayload.session.id,
    });
    if (error) {
      pushToast(error.message, 'error');
      return;
    }
    setReviewResult(
      data as unknown as {
        session: { score: number; total_questions: number; correct_count: number };
        review: PracticeReviewItem[];
      },
    );
    setActivePayload(null);
  }

  async function handleToggleBookmark(questionId: string) {
    const { data, error } = await supabase.rpc('toggle_bookmark', {
      p_target_type: 'question',
      p_target_id: questionId,
    });
    if (error) {
      pushToast(error.message, 'error');
      return;
    }
    const res = data as { bookmarked: boolean };
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (res.bookmarked) next.add(questionId);
      else next.delete(questionId);
      return next;
    });
  }

  if (loading) {
    return (
      <div className="qz-container">
        <SkeletonList count={3} />
      </div>
    );
  }

  // PR3 Summary view
  if (reviewResult) {
    return (
      <div className="qz-container qz-stack" style={{ maxWidth: 820 }}>
        <div className="qz-card qz-stack">
          <div className="qz-row" style={{ justifyContent: 'space-between' }}>
            <h1>{t('practice.summaryTitle')}</h1>
            <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setReviewResult(null)}>
              {t('app.back')}
            </button>
          </div>
          <div className="qz-grid-3">
            <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
              <div className="qz-muted">{t('cbt.score')}</div>
              <strong className="tabular-nums" style={{ fontSize: 'var(--text-xl)' }}>
                {formatScore(reviewResult.session.score)}
              </strong>
            </div>
            <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
              <div className="qz-muted">{t('cbt.answered')}</div>
              <strong className="tabular-nums" style={{ fontSize: 'var(--text-xl)' }}>
                {reviewResult.session.correct_count} / {reviewResult.session.total_questions}
              </strong>
            </div>
            <div className="qz-card" style={{ background: 'var(--neutral-50)' }}>
              <div className="qz-muted">{t('cbt.accuracy')}</div>
              <strong className="tabular-nums" style={{ fontSize: 'var(--text-xl)' }}>
                {reviewResult.session.total_questions > 0
                  ? Math.round((reviewResult.session.correct_count / reviewResult.session.total_questions) * 100)
                  : 0}
                %
              </strong>
            </div>
          </div>
        </div>

        {reviewResult.review.map((item, idx) => (
          <div key={item.question_id} className="qz-card qz-stack">
            <div className="qz-row" style={{ justifyContent: 'space-between' }}>
              <strong>Q{idx + 1}</strong>
              <StatusChip
                label={item.is_correct ? 'Correct' : item.is_answered ? 'Wrong' : 'Skipped'}
                tone={item.is_correct ? 'success' : item.is_answered ? 'danger' : 'default'}
              />
            </div>
            <div>{pick(item.stem_en, item.stem_hi)}</div>
            <div className="qz-muted">
              Correct:{' '}
              {item.question_type === 'numeric'
                ? item.correct_numeric
                : item.correct_indexes.map((i) => String.fromCharCode(65 + i)).join(', ')}
            </div>
            {(item.explanation_en || item.solution_en) && (
              <div className="qz-card" style={{ background: 'var(--neutral-50)', padding: 12 }}>
                {pick(item.explanation_en || item.solution_en, item.explanation_hi || item.solution_hi)}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  // PR2 Active Session view
  if (activePayload) {
    const q = activePayload.questions[currentIdx];
    const fb = feedbackMap[q.question_id];
    const isBookmarked = bookmarkedIds.has(q.question_id);

    return (
      <div className="qz-container qz-stack" style={{ maxWidth: 820 }}>
        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <StatusChip
            label={`${currentIdx + 1} / ${activePayload.questions.length}`}
            tone="primary"
          />
          <div className="qz-row">
            <button
              type="button"
              className="qz-btn qz-btn-secondary qz-btn-sm"
              onClick={() => void handleToggleBookmark(q.question_id)}
              aria-label="Bookmark question"
            >
              {isBookmarked ? <IconBookmarkFilled size={18} color="var(--primary)" /> : <IconBookmark size={18} />}
            </button>
            <button type="button" className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => void finishSession()}>
              {t('practice.finishSession')}
            </button>
          </div>
        </div>

        <QuestionCard
          question={q}
          indexLabel={`Q ${currentIdx + 1}`}
          selectedIndexes={selectedMap[q.question_id] ?? []}
          numericValue={numericMap[q.question_id] ?? ''}
          correctIndexes={fb?.correct_indexes}
          showFeedback={Boolean(fb && activePayload.session.feedback_mode === 'learning')}
          disabled={Boolean(fb && activePayload.session.feedback_mode === 'learning')}
          onToggleOption={(optIdx) => {
            setSelectedMap((prev) => {
              const cur = prev[q.question_id] ?? [];
              if (q.question_type === 'multi_mcq') {
                return {
                  ...prev,
                  [q.question_id]: cur.includes(optIdx) ? cur.filter((x) => x !== optIdx) : [...cur, optIdx],
                };
              }
              return { ...prev, [q.question_id]: [optIdx] };
            });
          }}
          onNumericChange={(val) => setNumericMap((prev) => ({ ...prev, [q.question_id]: val }))}
        />

        {fb && activePayload.session.feedback_mode === 'learning' && (
          <div
            className="qz-card qz-stack"
            style={{
              borderColor: fb.is_correct ? '#BBF7D0' : '#FECACA',
              background: fb.is_correct ? 'var(--success-light)' : 'var(--danger-light)',
            }}
          >
            <div className="qz-row">
              {fb.is_correct ? <IconCheck size={20} color="var(--success)" /> : <IconX size={20} color="var(--danger)" />}
              <strong>{fb.is_correct ? 'Correct!' : 'Incorrect — added to Mistake Vault'}</strong>
            </div>
            {(fb.explanation_en || fb.solution_en) && (
              <div style={{ whiteSpace: 'pre-wrap' }}>
                {pick(fb.explanation_en || fb.solution_en, fb.explanation_hi || fb.solution_hi)}
              </div>
            )}
          </div>
        )}

        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="qz-btn qz-btn-secondary"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
          >
            {t('cbt.previous')}
          </button>

          <div className="qz-row">
            {(!fb || activePayload.session.feedback_mode === 'test') && (
              <button type="button" className="qz-btn qz-btn-primary" onClick={() => void checkOrSaveCurrent()}>
                {activePayload.session.feedback_mode === 'learning' ? t('practice.checkAnswer') : t('cbt.saveNext')}
              </button>
            )}
            {currentIdx < activePayload.questions.length - 1 ? (
              <button
                type="button"
                className="qz-btn qz-btn-secondary"
                onClick={() => setCurrentIdx((i) => Math.min(activePayload.questions.length - 1, i + 1))}
              >
                {t('practice.nextQuestion')}
              </button>
            ) : (
              <button type="button" className="qz-btn qz-btn-primary" onClick={() => void finishSession()}>
                {t('practice.finishSession')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // PR1 Setup view
  const modes: PracticeMode[] = ['topic', 'chapter', 'subject', 'exam', 'pyq', 'mistake', 'retest', 'custom'];

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 880 }}>
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('practice.title')}</h1>
        <Link to="/test" className="qz-btn qz-btn-secondary qz-btn-sm">
          {t('cbt.title')}
        </Link>
      </div>

      {exams.length === 0 ? (
        <EmptyState
          title={t('app.comingSoon')}
          description="No exams or published questions are available yet."
          action={
            <button type="button" className="qz-btn qz-btn-secondary" onClick={() => navigate('/home')}>
              {t('app.back')}
            </button>
          }
        />
      ) : (
        <div className="qz-card qz-stack">
          <div className="qz-field">
            <span className="qz-label">{t('practice.mode')}</span>
            <div className="qz-row">
              {modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`qz-btn qz-btn-sm ${mode === m ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                  onClick={() => setMode(m)}
                >
                  {t(`practice.modes.${m}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="qz-grid-2">
            <div className="qz-field">
              <label className="qz-label" htmlFor="pr-exam">{t('onboarding.exam')}</label>
              <select
                id="pr-exam"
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
                  <option key={ex.id} value={ex.id}>{pick(ex.name_en, ex.name_hi)}</option>
                ))}
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label" htmlFor="pr-subj">Subject</label>
              <select
                id="pr-subj"
                className="qz-select"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterId('');
                  setTopicId('');
                }}
              >
                <option value="">{t('practice.all')}</option>
                {filteredSubjects.map((s) => (
                  <option key={s.id} value={s.id}>{pick(s.name_en, s.name_hi)}</option>
                ))}
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label" htmlFor="pr-chap">Chapter</label>
              <select
                id="pr-chap"
                className="qz-select"
                value={chapterId}
                onChange={(e) => {
                  setChapterId(e.target.value);
                  setTopicId('');
                }}
              >
                <option value="">{t('practice.all')}</option>
                {filteredChapters.map((c) => (
                  <option key={c.id} value={c.id}>{pick(c.name_en, c.name_hi)}</option>
                ))}
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label" htmlFor="pr-topic">Topic</label>
              <select
                id="pr-topic"
                className="qz-select"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
              >
                <option value="">{t('practice.all')}</option>
                {filteredTopics.map((tp) => (
                  <option key={tp.id} value={tp.id}>{pick(tp.name_en, tp.name_hi)}</option>
                ))}
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label" htmlFor="pr-diff">{t('practice.difficulty')}</label>
              <select
                id="pr-diff"
                className="qz-select"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="">{t('practice.all')}</option>
                <option value="easy">{t('practice.easy')}</option>
                <option value="medium">{t('practice.medium')}</option>
                <option value="hard">{t('practice.hard')}</option>
              </select>
            </div>

            <div className="qz-field">
              <label className="qz-label" htmlFor="pr-count">{t('practice.questionCount')}</label>
              <select
                id="pr-count"
                className="qz-select"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
              >
                {[5, 10, 20, 30, 50].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="qz-field">
            <span className="qz-label">{t('practice.feedbackMode')}</span>
            <div className="qz-row">
              <button
                type="button"
                className={`qz-btn qz-btn-sm ${feedbackMode === 'learning' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                onClick={() => setFeedbackMode('learning')}
              >
                {t('practice.learningMode')}
              </button>
              <button
                type="button"
                className={`qz-btn qz-btn-sm ${feedbackMode === 'test' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                onClick={() => setFeedbackMode('test')}
              >
                {t('practice.testMode')}
              </button>
            </div>
          </div>

          <button type="button" className="qz-btn qz-btn-primary" onClick={() => void startSession()} disabled={starting}>
            <IconPlayerPlay size={18} aria-hidden="true" />
            {starting ? t('app.loading') : t('practice.start')}
          </button>
        </div>
      )}

      {history.length > 0 && (
        <div className="qz-card qz-stack">
          <h3>Recent Practice History</h3>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Score</th>
                  <th>Correct</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{h.mode}</td>
                    <td className="tabular-nums">{formatScore(h.score)}</td>
                    <td className="tabular-nums">{h.correct_count}/{h.total_questions}</td>
                    <td><StatusChip label={h.status} tone={h.status === 'COMPLETED' ? 'success' : 'warning'} /></td>
                    <td>{formatDateShort(h.created_at)}</td>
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
