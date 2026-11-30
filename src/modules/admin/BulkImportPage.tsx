import React, { useEffect, useState } from 'react';
import { IconDownload, IconUpload } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import {
  generateCsvTemplate,
  generateErrorReportCsv,
  parseQuestionsCsv,
  type ParsedCsvQuestion,
} from '@/core/csvImport';
import { StatusChip, useToast } from '@/components/ui';

interface SimpleTax {
  id: string;
  name_en: string;
  name_hi: string;
  exam_id?: string | null;
  subject_id?: string | null;
  chapter_id?: string | null;
}

function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BulkImportPage() {
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [rows, setRows] = useState<ParsedCsvQuestion[]>([]);
  const [importing, setImporting] = useState(false);
  const [doneCount, setDoneCount] = useState<number | null>(null);

  // Target taxonomy assignment
  const [exams, setExams] = useState<SimpleTax[]>([]);
  const [subjects, setSubjects] = useState<SimpleTax[]>([]);
  const [chapters, setChapters] = useState<SimpleTax[]>([]);
  const [topics, setTopics] = useState<SimpleTax[]>([]);
  const [examId, setExamId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');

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

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseQuestionsCsv(text);
    setRows(parsed.rows);
    setDoneCount(null);
  };

  const validRows = rows.filter((r) => r.errors.length === 0);
  const errorRows = rows.filter((r) => r.errors.length > 0);

  const doImport = async () => {
    setImporting(true);
    let ok = 0;
    for (const r of validRows) {
      const { error } = await supabase.rpc('admin_upsert_question', {
        p_exam_id: examId || undefined,
        p_subject_id: subjectId || undefined,
        p_chapter_id: chapterId || undefined,
        p_topic_id: topicId || undefined,
        p_question_type: r.question_type,
        p_difficulty: r.difficulty,
        p_stem_en: r.stem_en,
        p_stem_hi: r.stem_hi,
        p_statements_en: r.statements_en,
        p_statements_hi: r.statements_hi,
        p_options_en: r.question_type === 'numeric' ? [] : r.options_en,
        p_options_hi:
          r.question_type === 'numeric'
            ? []
            : r.options_en.map((en, i) => r.options_hi[i] || en),
        p_correct_indexes: r.correct_indexes,
        p_numeric_answer: r.numeric_answer ?? undefined,
        p_numeric_tolerance: r.numeric_tolerance,
        p_marks: r.marks,
        p_negative_marks: r.negative_marks,
        p_explanation_en: r.explanation_en,
        p_explanation_hi: r.explanation_hi,
        p_is_pyq: r.is_pyq,
        p_pyq_year: r.pyq_year ?? undefined,
        p_pyq_source: r.pyq_source,
        p_source_name: r.source_name,
        p_source_licence: r.source_licence,
      });
      if (!error) ok++;
    }
    setImporting(false);
    setDoneCount(ok);
    toast(`Imported ${ok} of ${validRows.length} questions into Draft`, ok === validRows.length ? 'success' : 'info');
  };

  const visibleSubjects = examId ? subjects.filter((s) => s.exam_id === examId) : subjects;
  const visibleChapters = subjectId ? chapters.filter((c) => c.subject_id === subjectId) : chapters;
  const visibleTopics = chapterId ? topics.filter((tp) => tp.chapter_id === chapterId) : topics;

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.bulkImport')}</h1>
          <p className="qz-page-subtitle">
            Upload a validated CSV file. Imported rows enter Draft status for review before publishing.
          </p>
        </div>
        <button
          type="button"
          className="qz-btn qz-btn-secondary"
          onClick={() => downloadTextFile('quizom-questions-template.csv', generateCsvTemplate())}
        >
          <IconDownload size={16} /> Download CSV Template
        </button>
      </div>

      {/* Optional target taxonomy */}
      <div className="qz-card qz-stack-sm">
        <strong style={{ fontSize: 14 }}>Target Taxonomy (applied to imported rows)</strong>
        <div className="qz-grid-4">
          <div className="qz-field">
            <label className="qz-label">Exam</label>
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
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setChapterId('');
                setTopicId('');
              }}
            >
              <option value="">Unassigned</option>
              {visibleSubjects.map((s) => (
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
              value={chapterId}
              onChange={(e) => {
                setChapterId(e.target.value);
                setTopicId('');
              }}
            >
              <option value="">Unassigned</option>
              {visibleChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {pick(c.name_en, c.name_hi)}
                </option>
              ))}
            </select>
          </div>
          <div className="qz-field">
            <label className="qz-label">Topic</label>
            <select className="qz-select" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">Unassigned</option>
              {visibleTopics.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {pick(tp.name_en, tp.name_hi)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="qz-card qz-stack-sm">
        <input type="file" accept=".csv,text/csv" onChange={(e) => void onFile(e)} />
        {rows.length > 0 && (
          <div className="qz-row-between">
            <div className="qz-meta-row tabular-nums">
              <span>Total: {rows.length}</span>
              <span className="qz-meta-sep">·</span>
              <span style={{ color: 'var(--success-text)', fontWeight: 500 }}>Valid: {validRows.length}</span>
              <span className="qz-meta-sep">·</span>
              <span style={{ color: errorRows.length ? 'var(--danger-text)' : 'var(--text-muted)', fontWeight: 500 }}>
                Errors: {errorRows.length}
              </span>
            </div>
            <div className="qz-row">
              {errorRows.length > 0 && (
                <button
                  type="button"
                  className="qz-btn qz-btn-secondary qz-btn-sm"
                  onClick={() => downloadTextFile('quizom-import-errors.csv', generateErrorReportCsv(rows))}
                >
                  <IconDownload size={15} /> Error Report
                </button>
              )}
              <button
                type="button"
                className="qz-btn qz-btn-primary"
                disabled={importing || validRows.length === 0}
                onClick={() => void doImport()}
              >
                <IconUpload size={16} />
                {importing ? t('app.loading') : `Import ${validRows.length} Valid Row(s)`}
              </button>
            </div>
          </div>
        )}
        {doneCount !== null && (
          <div className="qz-callout qz-callout--info">
            Imported {doneCount} question(s) into Draft. Visit Question Bank to submit them for review.
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Row</th>
                <th>Stem</th>
                <th>Type</th>
                <th>PYQ</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 50).map((r) => (
                <tr key={r.rowNumber}>
                  <td className="tabular-nums">{r.rowNumber}</td>
                  <td style={{ wordBreak: 'break-word' }}>{r.stem_en.slice(0, 80)}</td>
                  <td>{r.question_type}</td>
                  <td>{r.is_pyq ? r.pyq_year || 'Yes' : '—'}</td>
                  <td>
                    {r.errors.length === 0 ? (
                      <StatusChip status="ACTIVE" />
                    ) : (
                      <span style={{ color: 'var(--danger-text)', fontSize: 12.5 }}>{r.errors.join('; ')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
