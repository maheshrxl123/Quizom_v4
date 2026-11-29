import { useEffect, useState, useCallback } from 'react';
import { IconPlus, IconSearch, IconEdit } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, StatusChip, useToast } from '@/components/ui';

interface QuestionRow {
  id: string;
  stem_en: string;
  stem_hi: string | null;
  question_type: string;
  difficulty: string;
  status: string;
  marks: number;
  negative_marks: number;
  subject_id: string | null;
  chapter_id: string | null;
  exam_id: string | null;
}

const STATUS_TONES: Record<string, 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info'> = {
  DRAFT: 'default',
  REVIEW: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'danger',
};

export function QuestionBankPage() {
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [diffFilter, setDiffFilter] = useState<string>('');

  // Form
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    stem_en: '', stem_hi: '', question_type: 'single_mcq', difficulty: 'medium',
    marks: 1, negative_marks: 0.25,
    options: [{ label_en: '', label_hi: '' }, { label_en: '', label_hi: '' }, { label_en: '', label_hi: '' }, { label_en: '', label_hi: '' }],
    correct_indexes: [0],
    numeric_answer: '',
    numeric_tolerance: '0',
    explanation_en: '', explanation_hi: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      let query = supabase
        .from('questions')
        .select('id, current_version, question_type, difficulty, status, marks, negative_marks, subject_id, chapter_id, exam_id, question_versions(version, stem_en, stem_hi)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (statusFilter) query = query.eq('status', statusFilter);
      if (diffFilter) query = query.eq('difficulty', diffFilter);
      const { data, error: e } = await query;
      if (e) throw e;
      const mapped: QuestionRow[] = (data ?? []).map((row) => {
        const versions = (row.question_versions ?? []) as { version: number; stem_en: string; stem_hi: string | null }[];
        const cur = versions.find((v) => v.version === row.current_version) ?? versions[0];
        return {
          id: row.id,
          stem_en: cur?.stem_en ?? '',
          stem_hi: cur?.stem_hi ?? null,
          question_type: row.question_type,
          difficulty: row.difficulty,
          status: row.status,
          marks: row.marks,
          negative_marks: row.negative_marks,
          subject_id: row.subject_id,
          chapter_id: row.chapter_id,
          exam_id: row.exam_id,
        };
      });
      setQuestions(mapped);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, [statusFilter, diffFilter]);

  useEffect(() => { void load(); }, [load]);

  const saveQuestion = async () => {
    setSaving(true);
    try {
      const isNumeric = form.question_type === 'numeric';
      const opts = isNumeric ? [] : form.options.filter((o) => o.label_en.trim());
      const { error: e } = await supabase.rpc('admin_upsert_question', {
        p_question_id: editId ?? undefined,
        p_stem_en: form.stem_en,
        p_stem_hi: form.stem_hi || undefined,
        p_question_type: form.question_type,
        p_difficulty: form.difficulty,
        p_marks: form.marks,
        p_negative_marks: form.negative_marks,
        p_options_en: isNumeric ? [] : opts.map((o) => o.label_en),
        p_options_hi: isNumeric ? [] : opts.map((o) => o.label_hi || o.label_en),
        p_correct_indexes: isNumeric ? [] : form.correct_indexes,
        p_numeric_answer: isNumeric && form.numeric_answer ? Number(form.numeric_answer) : undefined,
        p_numeric_tolerance: isNumeric ? Number(form.numeric_tolerance) : 0,
        p_explanation_en: form.explanation_en || undefined,
        p_explanation_hi: form.explanation_hi || undefined,
      });
      if (e) throw e;
      pushToast(editId ? 'Question updated' : 'Question created', 'success');
      setShowForm(false); setEditId(null);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally { setSaving(false); }
  };

  const filtered = questions.filter((q) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return q.stem_en.toLowerCase().includes(s) || q.id.includes(s);
  });

  if (loading) return <SkeletonList count={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h2>{t('admin.questions')} ({filtered.length})</h2>
        <button className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => {
          setEditId(null);
          setForm({ stem_en: '', stem_hi: '', question_type: 'single_mcq', difficulty: 'medium', marks: 1, negative_marks: 0.25, options: [{ label_en: '', label_hi: '' }, { label_en: '', label_hi: '' }, { label_en: '', label_hi: '' }, { label_en: '', label_hi: '' }], correct_indexes: [0], numeric_answer: '', numeric_tolerance: '0', explanation_en: '', explanation_hi: '' });
          setShowForm(true);
        }}>
          <IconPlus size={16} /> New Question
        </button>
      </div>

      {/* Filters */}
      <div className="qz-row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="qz-row" style={{ flex: 1, minWidth: 200 }}>
          <IconSearch size={16} />
          <input className="qz-input" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
        </div>
        <select className="qz-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: 150 }}>
          <option value="">All Status</option>
          <option value="DRAFT">Draft</option>
          <option value="REVIEW">Review Pending</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <select className="qz-input" value={diffFilter} onChange={(e) => setDiffFilter(e.target.value)} style={{ width: 130 }}>
          <option value="">All Difficulty</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState title={t('admin.noQuestions')} description="Create questions manually or use bulk import." />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr><th style={{ width: '50%' }}>Question</th><th>Type</th><th>Difficulty</th><th>Status</th><th>Marks</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.map((q) => (
                <tr key={q.id}>
                  <td style={{ maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pick(q.stem_en, q.stem_hi)}</td>
                  <td><StatusChip label={q.question_type} /></td>
                  <td><StatusChip label={q.difficulty} tone={q.difficulty === 'hard' ? 'danger' : q.difficulty === 'easy' ? 'success' : 'warning'} /></td>
                  <td><StatusChip label={q.status} tone={STATUS_TONES[q.status] ?? 'default'} /></td>
                  <td className="tabular-nums">+{q.marks} / -{q.negative_marks}</td>
                  <td><button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => { /* open edit form with loaded data */ setEditId(q.id); setShowForm(true); }}><IconEdit size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Form Modal */}
      {showForm && (
        <div className="qz-modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="qz-modal qz-stack" style={{ maxWidth: 640, maxHeight: '85vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h3>{editId ? 'Edit Question' : 'New Question'}</h3>
            <div className="qz-field"><label className="qz-label">Question (EN) *</label><textarea className="qz-input" rows={3} value={form.stem_en} onChange={(e) => setForm({ ...form, stem_en: e.target.value })} /></div>
            <div className="qz-field"><label className="qz-label">Question (HI)</label><textarea className="qz-input" rows={2} value={form.stem_hi} onChange={(e) => setForm({ ...form, stem_hi: e.target.value })} /></div>
            <div className="qz-row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div className="qz-field" style={{ flex: 1 }}><label className="qz-label">Type</label><select className="qz-input" value={form.question_type} onChange={(e) => setForm({ ...form, question_type: e.target.value })}><option value="single_mcq">Single MCQ</option><option value="multi_mcq">Multi MCQ</option><option value="numeric">Numeric</option><option value="statement_mcq">Statement MCQ</option></select></div>
              <div className="qz-field" style={{ flex: 1 }}><label className="qz-label">Difficulty</label><select className="qz-input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></div>
              <div className="qz-field" style={{ width: 80 }}><label className="qz-label">Marks</label><input className="qz-input" type="number" step="0.25" value={form.marks} onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })} /></div>
              <div className="qz-field" style={{ width: 80 }}><label className="qz-label">-ve</label><input className="qz-input" type="number" step="0.25" value={form.negative_marks} onChange={(e) => setForm({ ...form, negative_marks: Number(e.target.value) })} /></div>
            </div>

            {form.question_type === 'numeric' ? (
              <div className="qz-row" style={{ gap: 12 }}>
                <div className="qz-field" style={{ flex: 1 }}><label className="qz-label">Numeric Answer *</label><input className="qz-input" type="number" step="any" value={form.numeric_answer} onChange={(e) => setForm({ ...form, numeric_answer: e.target.value })} /></div>
                <div className="qz-field" style={{ width: 100 }}><label className="qz-label">Tolerance</label><input className="qz-input" type="number" step="any" value={form.numeric_tolerance} onChange={(e) => setForm({ ...form, numeric_tolerance: e.target.value })} /></div>
              </div>
            ) : (
              <div className="qz-stack" style={{ gap: 8 }}>
                <label className="qz-label">Options</label>
                {form.options.map((opt, idx) => (
                  <div key={idx} className="qz-row" style={{ gap: 8 }}>
                    <label className="qz-row" style={{ gap: 4, minWidth: 32 }}>
                      <input type={form.question_type === 'multi_mcq' ? 'checkbox' : 'radio'} name="correct" checked={form.correct_indexes.includes(idx)} onChange={() => {
                        if (form.question_type === 'multi_mcq') {
                          setForm({ ...form, correct_indexes: form.correct_indexes.includes(idx) ? form.correct_indexes.filter((i) => i !== idx) : [...form.correct_indexes, idx] });
                        } else {
                          setForm({ ...form, correct_indexes: [idx] });
                        }
                      }} />
                      {String.fromCharCode(65 + idx)}
                    </label>
                    <input className="qz-input" placeholder={`Option ${String.fromCharCode(65 + idx)} (EN)`} value={opt.label_en} onChange={(e) => { const opts = [...form.options]; opts[idx] = { ...opts[idx], label_en: e.target.value }; setForm({ ...form, options: opts }); }} style={{ flex: 1 }} />
                    <input className="qz-input" placeholder="(HI)" value={opt.label_hi} onChange={(e) => { const opts = [...form.options]; opts[idx] = { ...opts[idx], label_hi: e.target.value }; setForm({ ...form, options: opts }); }} style={{ flex: 1 }} />
                  </div>
                ))}
              </div>
            )}

            <div className="qz-field"><label className="qz-label">Explanation (EN)</label><textarea className="qz-input" rows={2} value={form.explanation_en} onChange={(e) => setForm({ ...form, explanation_en: e.target.value })} /></div>
            <div className="qz-field"><label className="qz-label">Explanation (HI)</label><textarea className="qz-input" rows={2} value={form.explanation_hi} onChange={(e) => setForm({ ...form, explanation_hi: e.target.value })} /></div>
            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="qz-btn qz-btn-secondary" onClick={() => setShowForm(false)}>{t('app.cancel')}</button>
              <button className="qz-btn qz-btn-primary" disabled={saving} onClick={() => void saveQuestion()}>{saving ? 'Saving…' : t('app.save')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
