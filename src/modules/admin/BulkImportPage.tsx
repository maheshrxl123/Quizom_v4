import { useState, useRef } from 'react';
import { IconUpload, IconAlertTriangle, IconCheck } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, StatusChip, useToast } from '@/components/ui';
import { parseQuestionsCsv, type ParsedCsvQuestion } from '@/core/csvImport';

export function BulkImportPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ParsedCsvQuestion[]>([]);
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<{ success: number; failed: number } | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseQuestionsCsv(text);
    setRows(parsed.rows);
    setResults(null);
  };

  const doImport = async () => {
    setImporting(true);
    let success = 0;
    let failed = 0;
    for (const row of rows) {
      if (row.errors.length > 0) { failed++; continue; }
      try {
        const isNumeric = row.question_type === 'numeric';
        const { error: e } = await supabase.rpc('admin_upsert_question', {
          p_question_id: undefined,
          p_stem_en: row.stem_en,
          p_stem_hi: row.stem_hi || undefined,
          p_question_type: row.question_type,
          p_difficulty: row.difficulty,
          p_marks: row.marks,
          p_negative_marks: row.negative_marks,
          p_options_en: isNumeric ? [] : row.options_en,
          p_options_hi: isNumeric ? [] : row.options_en.map((en, i) => row.options_hi[i] || en),
          p_correct_indexes: row.correct_indexes,
          p_numeric_answer: row.numeric_answer ?? undefined,
          p_numeric_tolerance: row.numeric_tolerance,
          p_explanation_en: row.explanation_en || undefined,
          p_explanation_hi: row.explanation_hi || undefined,
        });
        if (e) throw e;
        success++;
      } catch {
        failed++;
      }
    }
    setResults({ success, failed });
    setImporting(false);
    pushToast(`Import done: ${success} ok, ${failed} errors`, success > 0 ? 'success' : 'error');
  };

  const errorCount = rows.filter((r) => r.errors.length > 0).length;

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.bulkImport')}</h2>
      <p className="qz-muted">
        Upload a CSV file with columns: stem_en, stem_hi, question_type, difficulty, option_a_en, option_b_en, option_c_en, option_d_en, option_a_hi … option_d_hi, correct_indexes (pipe-separated), numeric_answer, marks, negative_marks, explanation_en, explanation_hi, is_pyq, pyq_year, pyq_source, source_name, source_licence.
      </p>

      <div className="qz-card qz-stack" style={{ alignItems: 'center', padding: 32 }}>
        <input ref={fileRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={(e) => void handleFile(e)} />
        <button className="qz-btn qz-btn-primary" onClick={() => fileRef.current?.click()}>
          <IconUpload size={18} /> Choose CSV File
        </button>
      </div>

      {rows.length > 0 && (
        <>
          <div className="qz-row" style={{ justifyContent: 'space-between' }}>
            <span>{rows.length} rows parsed · {errorCount} errors</span>
            <button className="qz-btn qz-btn-primary" disabled={importing || rows.length === 0} onClick={() => void doImport()}>
              {importing ? 'Importing…' : `Import ${rows.length - errorCount} Questions`}
            </button>
          </div>

          <div className="qz-table-wrap" style={{ maxHeight: 400, overflowY: 'auto' }}>
            <table className="qz-table">
              <thead><tr><th>#</th><th>Question</th><th>Type</th><th>Diff</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.rowNumber} style={{ background: row.errors.length > 0 ? 'var(--danger-light)' : undefined }}>
                    <td>{row.rowNumber}</td>
                    <td style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.stem_en}</td>
                    <td><StatusChip label={row.question_type} /></td>
                    <td>{row.difficulty}</td>
                    <td>{row.errors.length > 0 ? (
                      <span className="qz-row" style={{ color: 'var(--danger)', gap: 4 }}><IconAlertTriangle size={14} /> {row.errors[0]}</span>
                    ) : (
                      <span className="qz-row" style={{ color: 'var(--success)', gap: 4 }}><IconCheck size={14} /> OK</span>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {results && (
        <div className="qz-card qz-row" style={{ gap: 16 }}>
          <StatusChip label={`${results.success} imported`} tone="success" />
          {results.failed > 0 && <StatusChip label={`${results.failed} failed`} tone="danger" />}
        </div>
      )}

      {rows.length === 0 && !results && (
        <EmptyState title="No file selected" description="Choose a CSV file to preview and import questions." />
      )}
    </div>
  );
}
