import { useEffect, useState, useCallback } from 'react';
import { IconPlus, IconRocket } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, StatusChip, ConfirmDialog, useToast } from '@/components/ui';

interface TestRow {
  id: string;
  title_en: string;
  title_hi: string | null;
  status: string;
  exam_id: string | null;
  duration_minutes: number;
  passing_percent: number;
  created_at: string;
}

interface ExamOption { id: string; name_en: string; name_hi: string; }
interface PublishedQ { id: string; version_id: string; stem_en: string; question_type: string; marks: number; negative_marks: number; }

export function TestBuilderPage() {
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [tests, setTests] = useState<TestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exams, setExams] = useState<ExamOption[]>([]);

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: '', exam_id: '', duration_minutes: 60, passing_percent: 33 });
  const [saving, setSaving] = useState(false);

  // Publish
  const [publishId, setPublishId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Question picker
  const [pickForTestId, setPickForTestId] = useState<string | null>(null);
  const [pubQuestions, setPubQuestions] = useState<PublishedQ[]>([]);
  const [selectedQIds, setSelectedQIds] = useState<string[]>([]);
  const [addingQs, setAddingQs] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [{ data: ts, error: te }, { data: ex, error: ee }] = await Promise.all([
        supabase.from('tests').select('id, title_en, title_hi, status, exam_id, duration_minutes, passing_percent, created_at').order('created_at', { ascending: false }),
        supabase.from('exams').select('id, name_en, name_hi'),
      ]);
      if (te) throw te; if (ee) throw ee;
      setTests(ts ?? []);
      setExams(ex ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createTest = async () => {
    setSaving(true);
    try {
      const { error: e } = await supabase.from('tests').insert({
        title_en: form.title,
        exam_id: form.exam_id || null,
        duration_minutes: form.duration_minutes,
        passing_percent: form.passing_percent,
        status: 'DRAFT',
      });
      if (e) throw e;
      pushToast('Test created', 'success');
      setShowCreate(false);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Create failed', 'error');
    } finally { setSaving(false); }
  };

  const publishTest = async () => {
    if (!publishId) return;
    setPublishing(true);
    try {
      const { error: e } = await supabase.rpc('admin_publish_test', { p_test_id: publishId, p_next_status: 'PUBLISHED' });
      if (e) throw e;
      pushToast('Test published!', 'success');
      setPublishId(null);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Publish failed', 'error');
    } finally { setPublishing(false); }
  };

  const openPicker = async (testId: string) => {
    setPickForTestId(testId);
    setSelectedQIds([]);
    const { data } = await supabase
      .from('questions')
      .select('id, current_version, question_type, marks, negative_marks, question_versions(id, version, stem_en)')
      .eq('status', 'PUBLISHED')
      .limit(500);
    const mapped: PublishedQ[] = (data ?? []).map((row) => {
      const versions = (row.question_versions ?? []) as { id: string; version: number; stem_en: string }[];
      const cur = versions.find((v) => v.version === row.current_version) ?? versions[0];
      return {
        id: row.id,
        version_id: cur?.id ?? '',
        stem_en: cur?.stem_en ?? '',
        question_type: row.question_type,
        marks: row.marks,
        negative_marks: row.negative_marks,
      };
    }).filter((q) => q.version_id !== '');
    setPubQuestions(mapped);
  };

  const addQuestionsToTest = async () => {
    if (!pickForTestId || selectedQIds.length === 0) return;
    setAddingQs(true);
    try {
      // Ensure at least one test_section exists for this test
      const { data: existingSections } = await supabase
        .from('test_sections')
        .select('id')
        .eq('test_id', pickForTestId)
        .order('sort_order')
        .limit(1);

      let sectionId = existingSections?.[0]?.id;
      if (!sectionId) {
        const { data: createdSec, error: secErr } = await supabase
          .from('test_sections')
          .insert({ test_id: pickForTestId, title_en: 'General', sort_order: 0 })
          .select('id')
          .single();
        if (secErr) throw secErr;
        sectionId = createdSec.id;
      }

      const rows = selectedQIds.map((qid, idx) => {
        const q = pubQuestions.find((pq) => pq.id === qid)!;
        return {
          test_id: pickForTestId,
          test_section_id: sectionId,
          question_id: qid,
          question_version_id: q.version_id,
          marks: q.marks,
          negative_marks: q.negative_marks,
          sort_order: idx,
        };
      });
      const { error: e } = await supabase.from('test_questions').insert(rows);
      if (e) throw e;
      pushToast(`${selectedQIds.length} questions added`, 'success');
      setPickForTestId(null);
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Add failed', 'error');
    } finally { setAddingQs(false); }
  };

  if (loading) return <SkeletonList count={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h2>{t('admin.tests')} ({tests.length})</h2>
        <button className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => { setForm({ title: '', exam_id: exams[0]?.id ?? '', duration_minutes: 60, passing_percent: 33 }); setShowCreate(true); }}>
          <IconPlus size={16} /> Create Test
        </button>
      </div>

      {tests.length === 0 ? (
        <EmptyState title={t('admin.noTests')} description="Create a test to get started." />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead><tr><th>Title</th><th>Exam</th><th>Duration</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {tests.map((test) => (
                <tr key={test.id}>
                  <td>{pick(test.title_en, test.title_hi)}</td>
                  <td>{exams.find((e) => e.id === test.exam_id)?.name_en ?? '—'}</td>
                  <td className="tabular-nums">{test.duration_minutes} min</td>
                  <td><StatusChip label={test.status} tone={test.status === 'PUBLISHED' ? 'success' : 'default'} /></td>
                  <td>
                    <div className="qz-row" style={{ gap: 4 }}>
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => void openPicker(test.id)}><IconPlus size={14} /> Qs</button>
                      {test.status === 'DRAFT' && (
                        <button className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => setPublishId(test.id)}>
                          <IconRocket size={14} /> Publish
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

      {/* Create Form */}
      {showCreate && (
        <div className="qz-modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="qz-modal qz-stack" onClick={(e) => e.stopPropagation()}>
            <h3>Create Test</h3>
            <div className="qz-field"><label className="qz-label">Title *</label><input className="qz-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="qz-field">
              <label className="qz-label">Exam</label>
              <select className="qz-input" value={form.exam_id} onChange={(e) => setForm({ ...form, exam_id: e.target.value })}>
                <option value="">— None —</option>
                {exams.map((ex) => <option key={ex.id} value={ex.id}>{pick(ex.name_en, ex.name_hi)}</option>)}
              </select>
            </div>
            <div className="qz-row" style={{ gap: 12 }}>
              <div className="qz-field" style={{ flex: 1 }}><label className="qz-label">Duration (min)</label><input className="qz-input" type="number" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} /></div>
              <div className="qz-field" style={{ flex: 1 }}><label className="qz-label">Passing %</label><input className="qz-input" type="number" value={form.passing_percent} onChange={(e) => setForm({ ...form, passing_percent: Number(e.target.value) })} /></div>
            </div>
            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="qz-btn qz-btn-secondary" onClick={() => setShowCreate(false)}>{t('app.cancel')}</button>
              <button className="qz-btn qz-btn-primary" disabled={saving || !form.title} onClick={() => void createTest()}>{saving ? 'Creating…' : 'Create'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Question Picker */}
      {pickForTestId && (
        <div className="qz-modal-backdrop" onClick={() => setPickForTestId(null)}>
          <div className="qz-modal qz-stack" style={{ maxHeight: '80vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h3>Add Questions to Test</h3>
            <p className="qz-muted">{pubQuestions.length} published questions available. Select the ones to include.</p>
            <div className="qz-stack" style={{ gap: 6 }}>
              {pubQuestions.map((q) => (
                <label key={q.id} className="qz-row" style={{ gap: 8, padding: 8, background: selectedQIds.includes(q.id) ? 'var(--primary-50)' : 'transparent', borderRadius: 8 }}>
                  <input type="checkbox" checked={selectedQIds.includes(q.id)} onChange={() => setSelectedQIds((prev) => prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id])} />
                  <span style={{ flex: 1, fontSize: 'var(--text-sm)' }}>{q.stem_en.substring(0, 80)}{q.stem_en.length > 80 ? '…' : ''}</span>
                  <StatusChip label={q.question_type} />
                </label>
              ))}
            </div>
            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="qz-btn qz-btn-secondary" onClick={() => setPickForTestId(null)}>{t('app.cancel')}</button>
              <button className="qz-btn qz-btn-primary" disabled={addingQs || selectedQIds.length === 0} onClick={() => void addQuestionsToTest()}>
                {addingQs ? 'Adding…' : `Add ${selectedQIds.length} Questions`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!publishId} title="Publish Test" body="Once published, students can attempt this test. Continue?" busy={publishing} onConfirm={() => void publishTest()} onCancel={() => setPublishId(null)} />
    </div>
  );
}
