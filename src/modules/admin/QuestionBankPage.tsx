import React, { useCallback, useEffect, useState } from 'react';
import { IconArchive, IconPencil, IconPlus, IconSend } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, Modal, SkeletonList, StatusChip, useToast } from '@/components/ui';

interface QuestionListRow {
  id: string;
  status: string;
  current_version: number;
  exam_id: string | null;
  subject_id: string | null;
  chapter_id: string | null;
  topic_id: string | null;
  is_pyq: boolean;
  pyq_year: number | null;
  pyq_source: string | null;
  stem_en: string;
  question_type: string;
  difficulty: string;
}

interface SimpleTax {
  id: string;
  name_en: string;
  name_hi: string;
  exam_id?: string | null;
  subject_id?: string | null;
  chapter_id?: string | null;
}

const EMPTY_FORM = {
  stem_en: '',
  stem_hi: '',
  question_type: 'single_mcq' as 'single_mcq' | 'multi_mcq' | 'numeric' | 'statement_mcq',
  difficulty: 'medium' as 'easy' | 'medium' | 'hard',
  statements_en: '',
  statements_hi: '',
  options_en: ['', '', '', ''],
  options_hi: ['', '', '', ''],
  correct_indexes: [0] as number[],
  numeric_answer: '',
  numeric_tolerance: 0,
  marks: 2,
  negative_marks: 0.5,
  explanation_en: '',
  explanation_hi: '',
  solution_en: '',
  solution_hi: '',
  exam_id: '',
  subject_id: '',
  chapter_id: '',
  topic_id: '',
  is_pyq: false,
  pyq_year: '',
  pyq_source: '',
  source_name: '',
  source_licence: '',
};

export default function QuestionBankPage() {
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [questions, setQuestions] = useState<QuestionListRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  // Taxonomy lists
  const [exams, setExams] = useState<SimpleTax[]>([]);
  const [subjects, setSubjects] = useState<SimpleTax[]>([]);
  const [chapters, setChapters] = useState<SimpleTax[]>([]);
  const [topics, setTopics] = useState<SimpleTax[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from('exams').select('id, name_en, name_hi').eq('is_active', true).order('name_en'),
      supabase.from('subjects').select('id, name_en, name_hi, exam_id').eq('is_active', true).order('sort_order'),
      supabase.from('chapters').select('id, name_en, name_hi, subject_id').eq('is_active', true).order('sort_order'),
      supabase.from('topics').select('id, name_en, name_hi, chapter_id').eq('is_active', true).order('sort_order'),
    ]).then(([ex, sub, ch, tp]) => {
      setExams(ex.data ?? []);
      setSubjects(sub.data ?? []);
      setChapters(ch.data ?? []);
      setTopics(tp.data ?? []);
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    let qQuery = supabase
      .from('questions')
      .select(
        'id, status, current_version, exam_id, subject_id, chapter_id, topic_id, is_pyq, pyq_year, pyq_source',
      )
      .order('updated_at', { ascending: false })
      .limit(100);
    if (statusFilter) qQuery = qQuery.eq('status', statusFilter);
    const { data: qs } = await qQuery;

    const ids = (qs ?? []).map((q) => q.id);
    const verMap: Record<string, { stem_en: string; question_type: string; difficulty: string }> = {};
    if (ids.length > 0) {
      const { data: qvs } = await supabase
        .from('question_versions')
        .select('question_id, version, stem_en, question_type, difficulty')
        .in('question_id', ids);
      const curVerByQ = new Map((qs ?? []).map((q) => [q.id, q.current_version]));
      for (const v of qvs ?? []) {
        if (v.version === curVerByQ.get(v.question_id)) {
          verMap[v.question_id] = {
            stem_en: v.stem_en,
            question_type: v.question_type,
            difficulty: v.difficulty,
          };
        }
      }
    }

    setQuestions(
      (qs ?? []).map((q) => ({
        ...q,
        stem_en: verMap[q.id]?.stem_en ?? 'Untitled Question',
        question_type: verMap[q.id]?.question_type ?? 'single_mcq',
        difficulty: verMap[q.id]?.difficulty ?? 'medium',
      })),
    );
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  // Fixes critical edit bug: loads full version, options, answer keys, solutions & taxonomy!
  const openEdit = async (q: QuestionListRow) => {
    setEditId(q.id);
    setModalOpen(true);
    setLoadingEdit(true);

    const { data: qv } = await supabase
      .from('question_versions')
      .select('*')
      .eq('question_id', q.id)
      .eq('version', q.current_version)
      .single();

    if (!qv) {
      setLoadingEdit(false);
      toast('Could not load question version', 'error');
      return;
    }

    const [{ data: opts }, { data: keyRow }, { data: solRow }, { data: srcRow }] = await Promise.all([
      supabase.from('question_options').select('*').eq('question_version_id', qv.id).order('option_index'),
      supabase.from('question_answer_keys').select('*').eq('question_version_id', qv.id).maybeSingle(),
      supabase.from('solutions').select('*').eq('question_version_id', qv.id).maybeSingle(),
      supabase.from('question_sources').select('source_name, licence').eq('question_id', q.id).maybeSingle(),
    ]);

    const optEn = ['', '', '', ''];
    const optHi = ['', '', '', ''];
    for (const o of opts ?? []) {
      if (o.option_index >= 0 && o.option_index < 4) {
        optEn[o.option_index] = o.label_en ?? '';
        optHi[o.option_index] = o.label_hi ?? '';
      }
    }

    const stEn = Array.isArray(qv.statements_en) ? (qv.statements_en as string[]).join('\n') : '';
    const stHi = Array.isArray(qv.statements_hi) ? (qv.statements_hi as string[]).join('\n') : '';

    setForm({
      stem_en: qv.stem_en ?? '',
      stem_hi: qv.stem_hi ?? '',
      question_type: qv.question_type as typeof EMPTY_FORM.question_type,
      difficulty: qv.difficulty as typeof EMPTY_FORM.difficulty,
      statements_en: stEn,
      statements_hi: stHi,
      options_en: optEn,
      options_hi: optHi,
      correct_indexes: keyRow?.correct_indexes ?? [0],
      numeric_answer:
        keyRow?.numeric_answer !== null && keyRow?.numeric_answer !== undefined ? String(keyRow.numeric_answer) : '',
      numeric_tolerance: Number(keyRow?.numeric_tolerance ?? 0),
      marks: Number(qv.marks ?? 2),
      negative_marks: Number(qv.negative_marks ?? 0.5),
      explanation_en: solRow?.explanation_en ?? '',
      explanation_hi: solRow?.explanation_hi ?? '',
      solution_en: solRow?.solution_en ?? '',
      solution_hi: solRow?.solution_hi ?? '',
      exam_id: q.exam_id ?? '',
      subject_id: q.subject_id ?? '',
      chapter_id: q.chapter_id ?? '',
      topic_id: q.topic_id ?? '',
      is_pyq: Boolean(q.is_pyq),
      pyq_year: q.pyq_year ? String(q.pyq_year) : '',
      pyq_source: q.pyq_source ?? '',
      source_name: srcRow?.source_name ?? '',
      source_licence: srcRow?.licence ?? '',
    });
    setLoadingEdit(false);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.stem_en.trim()) {
      toast('Question stem (EN) is required', 'error');
      return;
    }

    const validOptions = form.options_en
      .map((en, idx) => ({
        option_index: idx,
        label_en: en.trim(),
        label_hi: form.options_hi[idx]?.trim() || en.trim(),
      }))
      .filter((o) => o.label_en.length > 0);

    if (form.question_type !== 'numeric' && validOptions.length < 2) {
      toast('Please enter at least 2 options', 'error');
      return;
    }

    if (form.question_type !== 'numeric' && form.correct_indexes.length === 0) {
      toast('Please mark at least one correct option', 'error');
      return;
    }

    if (form.question_type === 'numeric' && form.numeric_answer.trim() === '') {
      toast('Please enter the numeric answer', 'error');
      return;
    }

    const statementsEn = form.statements_en
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const statementsHi = form.statements_hi
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    const { error } = await supabase.rpc('admin_upsert_question', {
      p_question_id: editId || undefined,
      p_exam_id: form.exam_id || undefined,
      p_subject_id: form.subject_id || undefined,
      p_chapter_id: form.chapter_id || undefined,
      p_topic_id: form.topic_id || undefined,
      p_question_type: form.question_type,
      p_difficulty: form.difficulty,
      p_stem_en: form.stem_en.trim(),
      p_stem_hi: form.stem_hi.trim() || undefined,
      p_statements_en: statementsEn,
      p_statements_hi: statementsHi,
      p_options_en: form.question_type === 'numeric' ? [] : validOptions.map((o) => o.label_en),
      p_options_hi: form.question_type === 'numeric' ? [] : validOptions.map((o) => o.label_hi),
      p_correct_indexes: form.question_type === 'numeric' ? [] : form.correct_indexes,
      p_numeric_answer: form.question_type === 'numeric' ? Number(form.numeric_answer) : undefined,
      p_numeric_tolerance: form.numeric_tolerance,
      p_marks: form.marks,
      p_negative_marks: form.negative_marks,
      p_explanation_en: form.explanation_en.trim() || undefined,
      p_explanation_hi: form.explanation_hi.trim() || undefined,
      p_solution_en: form.solution_en.trim() || undefined,
      p_solution_hi: form.solution_hi.trim() || undefined,
      p_is_pyq: form.is_pyq,
      p_pyq_year: form.is_pyq && form.pyq_year ? Number(form.pyq_year) : undefined,
      p_pyq_source: form.is_pyq && form.pyq_source.trim() ? form.pyq_source.trim() : undefined,
      p_source_name: form.source_name.trim() || undefined,
      p_source_licence: form.source_licence.trim() || undefined,
    });
    setSaving(false);

    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(editId ? 'Saved new question version' : 'Question created in Draft', 'success');
    setModalOpen(false);
    void load();
  };

  const transitionStatus = async (questionId: string, nextStatus: 'REVIEW' | 'ARCHIVED') => {
    const { error } = await supabase.rpc('admin_transition_question_status', {
      p_question_id: questionId,
      p_next_status: nextStatus,
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(nextStatus === 'REVIEW' ? 'Submitted for review' : 'Question archived', 'success');
    void load();
  };

  const toggleCorrectIdx = (idx: number) => {
    if (form.question_type === 'multi_mcq') {
      const has = form.correct_indexes.includes(idx);
      setForm({
        ...form,
        correct_indexes: has ? form.correct_indexes.filter((x) => x !== idx) : [...form.correct_indexes, idx],
      });
    } else {
      setForm({ ...form, correct_indexes: [idx] });
    }
  };

  const filteredSubjects = form.exam_id ? subjects.filter((s) => s.exam_id === form.exam_id) : subjects;
  const filteredChapters = form.subject_id ? chapters.filter((c) => c.subject_id === form.subject_id) : chapters;
  const filteredTopics = form.chapter_id ? topics.filter((tp) => tp.chapter_id === form.chapter_id) : topics;

  const visibleQuestions = search.trim()
    ? questions.filter((q) => q.stem_en.toLowerCase().includes(search.trim().toLowerCase()))
    : questions;

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.questions')}</h1>
          <p className="qz-page-subtitle">Create, version, tag, and submit questions for review</p>
        </div>
        <button type="button" className="qz-btn qz-btn-primary" onClick={openCreate}>
          <IconPlus size={16} /> New Question
        </button>
      </div>

      <div className="qz-row-between">
        <div className="qz-row">
          {['', 'DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              className={`qz-btn qz-btn-sm ${statusFilter === st ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
              onClick={() => setStatusFilter(st)}
            >
              {st || 'All'}
            </button>
          ))}
        </div>
        <input
          className="qz-input"
          style={{ maxWidth: 260 }}
          placeholder="Search question stem..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <SkeletonList rows={4} />
      ) : visibleQuestions.length === 0 ? (
        <EmptyState
          title="No questions found"
          body="Create a question manually or use Bulk Import to upload CSV questions."
          action={
            <button type="button" className="qz-btn qz-btn-primary" onClick={openCreate}>
              <IconPlus size={16} /> New Question
            </button>
          }
        />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>Type</th>
                <th>Diff</th>
                <th>Ver</th>
                <th>Status</th>
                <th style={{ width: 210 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleQuestions.map((q) => (
                <tr key={q.id}>
                  <td style={{ maxWidth: 380, wordBreak: 'break-word' }}>
                    <div style={{ fontWeight: 500 }}>
                      {q.stem_en.slice(0, 120)}
                      {q.stem_en.length > 120 ? '…' : ''}
                    </div>
                    {q.is_pyq && (
                      <div className="qz-muted" style={{ fontSize: 12 }}>
                        PYQ {q.pyq_year ?? ''} {q.pyq_source ? `· ${q.pyq_source}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="qz-muted">{q.question_type}</td>
                  <td style={{ textTransform: 'capitalize' }}>{q.difficulty}</td>
                  <td className="tabular-nums">v{q.current_version}</td>
                  <td>
                    <StatusChip status={q.status} />
                  </td>
                  <td>
                    <div className="qz-row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="qz-btn qz-btn-secondary qz-btn-sm"
                        onClick={() => void openEdit(q)}
                      >
                        <IconPencil size={14} /> {t('app.edit')}
                      </button>
                      {q.status === 'DRAFT' && (
                        <button
                          type="button"
                          className="qz-btn qz-btn-primary qz-btn-sm"
                          onClick={() => void transitionStatus(q.id, 'REVIEW')}
                          title={t('admin.submitForReview')}
                        >
                          <IconSend size={14} /> Review
                        </button>
                      )}
                      {q.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          className="qz-btn qz-btn-ghost qz-btn-icon"
                          onClick={() => void transitionStatus(q.id, 'ARCHIVED')}
                          title={t('admin.archive')}
                          aria-label={t('admin.archive')}
                        >
                          <IconArchive size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Question Modal */}
      <Modal
        open={modalOpen}
        title={editId ? 'Edit Question (creates new version)' : 'Create Question'}
        size="lg"
        onClose={() => setModalOpen(false)}
      >
        {loadingEdit ? (
          <SkeletonList rows={3} />
        ) : (
          <form className="qz-stack" onSubmit={onSave}>
            {/* Taxonomy tagging */}
            <div className="qz-grid-2">
              <div className="qz-field">
                <label className="qz-label">Exam</label>
                <select
                  className="qz-select"
                  value={form.exam_id}
                  onChange={(e) =>
                    setForm({ ...form, exam_id: e.target.value, subject_id: '', chapter_id: '', topic_id: '' })
                  }
                >
                  <option value="">Unassigned</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {pick(ex.name_en, ex.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qz-field">
                <label className="qz-label">Subject</label>
                <select
                  className="qz-select"
                  value={form.subject_id}
                  onChange={(e) => setForm({ ...form, subject_id: e.target.value, chapter_id: '', topic_id: '' })}
                >
                  <option value="">Unassigned</option>
                  {filteredSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.name_en, s.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qz-field">
                <label className="qz-label">Chapter</label>
                <select
                  className="qz-select"
                  value={form.chapter_id}
                  onChange={(e) => setForm({ ...form, chapter_id: e.target.value, topic_id: '' })}
                >
                  <option value="">Unassigned</option>
                  {filteredChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name_en, c.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qz-field">
                <label className="qz-label">Topic</label>
                <select
                  className="qz-select"
                  value={form.topic_id}
                  onChange={(e) => setForm({ ...form, topic_id: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {filteredTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {pick(tp.name_en, tp.name_hi)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Type, Difficulty, Marks */}
            <div className="qz-grid-4">
              <div className="qz-field">
                <label className="qz-label">Question Type</label>
                <select
                  className="qz-select"
                  value={form.question_type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      question_type: e.target.value as typeof EMPTY_FORM.question_type,
                      correct_indexes: [0],
                    })
                  }
                >
                  <option value="single_mcq">Single MCQ</option>
                  <option value="multi_mcq">Multi MCQ</option>
                  <option value="numeric">Numeric</option>
                  <option value="statement_mcq">Statement MCQ</option>
                </select>
              </div>
              <div className="qz-field">
                <label className="qz-label">Difficulty</label>
                <select
                  className="qz-select"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value as typeof EMPTY_FORM.difficulty })}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div className="qz-field">
                <label className="qz-label">Marks (+)</label>
                <input
                  type="number"
                  step="0.25"
                  min={0.25}
                  className="qz-input tabular-nums"
                  value={form.marks}
                  onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })}
                />
              </div>
              <div className="qz-field">
                <label className="qz-label">Negative (-)</label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  className="qz-input tabular-nums"
                  value={form.negative_marks}
                  onChange={(e) => setForm({ ...form, negative_marks: Number(e.target.value) })}
                />
              </div>
            </div>

            {/* Stems */}
            <div className="qz-field">
              <label className="qz-label">Question Stem (English) *</label>
              <textarea
                className="qz-textarea"
                required
                value={form.stem_en}
                onChange={(e) => setForm({ ...form, stem_en: e.target.value })}
              />
            </div>
            <div className="qz-field">
              <label className="qz-label">Question Stem (Hindi)</label>
              <textarea
                className="qz-textarea"
                value={form.stem_hi}
                onChange={(e) => setForm({ ...form, stem_hi: e.target.value })}
              />
            </div>

            {/* Statements for statement_mcq */}
            {form.question_type === 'statement_mcq' && (
              <div className="qz-grid-2">
                <div className="qz-field">
                  <label className="qz-label">Statements (EN, one per line)</label>
                  <textarea
                    className="qz-textarea"
                    value={form.statements_en}
                    onChange={(e) => setForm({ ...form, statements_en: e.target.value })}
                    placeholder={'Statement I...\nStatement II...'}
                  />
                </div>
                <div className="qz-field">
                  <label className="qz-label">Statements (HI, one per line)</label>
                  <textarea
                    className="qz-textarea"
                    value={form.statements_hi}
                    onChange={(e) => setForm({ ...form, statements_hi: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Answer inputs */}
            {form.question_type === 'numeric' ? (
              <div className="qz-grid-2">
                <div className="qz-field">
                  <label className="qz-label">Correct Numeric Value *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    className="qz-input tabular-nums"
                    value={form.numeric_answer}
                    onChange={(e) => setForm({ ...form, numeric_answer: e.target.value })}
                  />
                </div>
                <div className="qz-field">
                  <label className="qz-label">Tolerance (±)</label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    className="qz-input tabular-nums"
                    value={form.numeric_tolerance}
                    onChange={(e) => setForm({ ...form, numeric_tolerance: Number(e.target.value) })}
                  />
                </div>
              </div>
            ) : (
              <div className="qz-stack-sm">
                <label className="qz-label">
                  Options (check correct {form.question_type === 'multi_mcq' ? 'options' : 'option'})
                </label>
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="qz-surface-muted qz-stack-sm">
                    <div className="qz-row-between">
                      <label className="qz-row" style={{ gap: 8, cursor: 'pointer', fontSize: 13.5, fontWeight: 500 }}>
                        <input
                          type={form.question_type === 'multi_mcq' ? 'checkbox' : 'radio'}
                          name="correct-opt"
                          checked={form.correct_indexes.includes(idx)}
                          onChange={() => toggleCorrectIdx(idx)}
                        />
                        Option {String.fromCharCode(65 + idx)} is correct
                      </label>
                    </div>
                    <div className="qz-grid-2">
                      <input
                        className="qz-input"
                        placeholder={`Option ${String.fromCharCode(65 + idx)} (EN)`}
                        value={form.options_en[idx]}
                        onChange={(e) => {
                          const next = [...form.options_en];
                          next[idx] = e.target.value;
                          setForm({ ...form, options_en: next });
                        }}
                      />
                      <input
                        className="qz-input"
                        placeholder={`Option ${String.fromCharCode(65 + idx)} (HI)`}
                        value={form.options_hi[idx]}
                        onChange={(e) => {
                          const next = [...form.options_hi];
                          next[idx] = e.target.value;
                          setForm({ ...form, options_hi: next });
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Explanations */}
            <div className="qz-grid-2">
              <div className="qz-field">
                <label className="qz-label">Explanation (English)</label>
                <textarea
                  className="qz-textarea"
                  value={form.explanation_en}
                  onChange={(e) => setForm({ ...form, explanation_en: e.target.value })}
                />
              </div>
              <div className="qz-field">
                <label className="qz-label">Explanation (Hindi)</label>
                <textarea
                  className="qz-textarea"
                  value={form.explanation_hi}
                  onChange={(e) => setForm({ ...form, explanation_hi: e.target.value })}
                />
              </div>
            </div>

            {/* PYQ & Source */}
            <div className="qz-surface-muted qz-stack-sm">
              <label className="qz-row" style={{ gap: 8, cursor: 'pointer', fontSize: 13.5, fontWeight: 500 }}>
                <input
                  type="checkbox"
                  checked={form.is_pyq}
                  onChange={(e) => setForm({ ...form, is_pyq: e.target.checked })}
                />
                Previous Year Question (PYQ)
              </label>
              {form.is_pyq && (
                <div className="qz-grid-2">
                  <div className="qz-field">
                    <label className="qz-label">PYQ Year</label>
                    <input
                      type="number"
                      className="qz-input tabular-nums"
                      placeholder="e.g. 2024"
                      value={form.pyq_year}
                      onChange={(e) => setForm({ ...form, pyq_year: e.target.value })}
                    />
                  </div>
                  <div className="qz-field">
                    <label className="qz-label">PYQ Source / Shift</label>
                    <input
                      className="qz-input"
                      placeholder="e.g. SSC CGL Tier 1 Shift 2"
                      value={form.pyq_source}
                      onChange={(e) => setForm({ ...form, pyq_source: e.target.value })}
                    />
                  </div>
                </div>
              )}
              <div className="qz-grid-2">
                <div className="qz-field">
                  <label className="qz-label">Source / Author</label>
                  <input
                    className="qz-input"
                    value={form.source_name}
                    onChange={(e) => setForm({ ...form, source_name: e.target.value })}
                  />
                </div>
                <div className="qz-field">
                  <label className="qz-label">Licence</label>
                  <input
                    className="qz-input"
                    placeholder="e.g. Original / CC-BY-4.0"
                    value={form.source_licence}
                    onChange={(e) => setForm({ ...form, source_licence: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setModalOpen(false)}>
                {t('app.cancel')}
              </button>
              <button type="submit" className="qz-btn qz-btn-primary" disabled={saving}>
                {saving ? t('app.loading') : t('app.save')}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
