import React, { useCallback, useEffect, useState } from 'react';
import { IconArchive, IconCheck, IconPlus, IconTrash } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, Modal, SkeletonList, StatusChip, useToast } from '@/components/ui';

interface TestRow {
  id: string;
  title_en: string;
  title_hi: string | null;
  test_type: string;
  status: string;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  passing_percent: number;
  exam_id: string | null;
}

interface TestSectionRow {
  id: string;
  title_en: string;
  title_hi: string | null;
  sort_order: number;
  marks_per_question: number;
  negative_marks: number;
  duration_minutes: number | null;
}

interface TestQuestionRow {
  id: string;
  question_id: string;
  test_section_id: string;
  sort_order: number;
  marks: number;
  negative_marks: number;
  stem_en: string;
}

interface PublishedQ {
  id: string;
  version_id: string;
  stem_en: string;
  marks: number;
  negative_marks: number;
}

export default function TestBuilderPage() {
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [tests, setTests] = useState<TestRow[]>([]);
  const [exams, setExams] = useState<Array<{ id: string; name_en: string; name_hi: string }>>([]);
  const [loading, setLoading] = useState(true);

  // Create test modal
  const [createOpen, setCreateOpen] = useState(false);
  const [titleEn, setTitleEn] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [testType, setTestType] = useState<'mock' | 'sectional' | 'pyq' | 'custom'>('mock');
  const [examId, setExamId] = useState('');
  const [duration, setDuration] = useState(60);
  const [passing, setPassing] = useState(35);
  const [instructionsEn, setInstructionsEn] = useState('');
  const [savingTest, setSavingTest] = useState(false);

  // Manage test sections & questions drawer/modal
  const [activeTest, setActiveTest] = useState<TestRow | null>(null);
  const [sections, setSections] = useState<TestSectionRow[]>([]);
  const [testQuestions, setTestQuestions] = useState<TestQuestionRow[]>([]);
  const [publishedQs, setPublishedQs] = useState<PublishedQ[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedQIds, setSelectedQIds] = useState<string[]>([]);
  const [newSecTitle, setNewSecTitle] = useState('');
  const [newSecMarks, setNewSecMarks] = useState(2);
  const [newSecNeg, setNewSecNeg] = useState(0.5);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: tRows }, { data: exRows }] = await Promise.all([
      supabase.from('tests').select('*, test_questions(count)').order('created_at', { ascending: false }),
      supabase.from('exams').select('id, name_en, name_hi').eq('is_active', true).order('name_en'),
    ]);
    const mappedTests: TestRow[] = (tRows ?? []).map((row) => {
      const counts = (row as unknown as { test_questions?: Array<{ count?: number }> }).test_questions;
      return {
        id: row.id,
        title_en: row.title_en,
        title_hi: row.title_hi,
        test_type: row.test_type,
        status: row.status,
        duration_minutes: row.duration_minutes,
        total_questions: counts?.[0]?.count ?? 0,
        total_marks: Number(row.total_marks ?? 0),
        passing_percent: Number(row.passing_percent ?? 0),
        exam_id: row.exam_id,
      };
    });
    setTests(mappedTests);
    setExams(exRows ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadTestDetails = useCallback(async (test: TestRow) => {
    setActiveTest(test);
    setSelectedQIds([]);
    const [{ data: secRows }, { data: tqRows }, { data: pubQs }] = await Promise.all([
      supabase.from('test_sections').select('*').eq('test_id', test.id).order('sort_order'),
      supabase.from('test_questions').select('*').eq('test_id', test.id).order('sort_order'),
      supabase.from('questions').select('id, current_version').eq('status', 'PUBLISHED').limit(150),
    ]);

    const secs = (secRows ?? []) as TestSectionRow[];
    setSections(secs);
    setSelectedSectionId((prev) => (prev && secs.some((s) => s.id === prev) ? prev : secs[0]?.id ?? ''));

    const allQIds = Array.from(new Set([...(tqRows ?? []).map((x) => x.question_id), ...(pubQs ?? []).map((x) => x.id)]));
    const verByQ: Record<string, { id: string; stem_en: string; marks: number; negative_marks: number; version: number }> = {};

    if (allQIds.length > 0) {
      const { data: qvs } = await supabase
        .from('question_versions')
        .select('id, question_id, version, stem_en, marks, negative_marks')
        .in('question_id', allQIds);

      for (const v of qvs ?? []) {
        const existing = verByQ[v.question_id];
        if (!existing || v.version > existing.version) {
          verByQ[v.question_id] = {
            id: v.id,
            stem_en: v.stem_en,
            marks: Number(v.marks),
            negative_marks: Number(v.negative_marks),
            version: v.version,
          };
        }
      }
    }

    setTestQuestions(
      (tqRows ?? []).map((r) => ({
        id: r.id,
        question_id: r.question_id,
        test_section_id: r.test_section_id,
        sort_order: r.sort_order,
        marks: Number(r.marks),
        negative_marks: Number(r.negative_marks),
        stem_en: verByQ[r.question_id]?.stem_en ?? 'Question',
      })),
    );

    const existingSet = new Set((tqRows ?? []).map((r) => r.question_id));
    setPublishedQs(
      (pubQs ?? [])
        .filter((q) => !existingSet.has(q.id) && verByQ[q.id])
        .map((q) => ({
          id: q.id,
          version_id: verByQ[q.id].id,
          stem_en: verByQ[q.id].stem_en,
          marks: verByQ[q.id].marks,
          negative_marks: verByQ[q.id].negative_marks,
        })),
    );
  }, []);

  const createTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) return;
    setSavingTest(true);
    const { data: created, error } = await supabase
      .from('tests')
      .insert({
        title_en: titleEn.trim(),
        title_hi: titleHi.trim() || titleEn.trim(),
        test_type: testType,
        exam_id: examId || null,
        duration_minutes: duration,
        passing_percent: passing,
        instructions_en: instructionsEn.trim() || null,
        status: 'DRAFT',
      })
      .select()
      .single();

    if (error || !created) {
      setSavingTest(false);
      toast(error?.message || 'Failed to create test', 'error');
      return;
    }

    // Create default initial section
    await supabase.from('test_sections').insert({
      test_id: created.id,
      title_en: 'General Section',
      title_hi: 'सामान्य अनुभाग',
      sort_order: 1,
      marks_per_question: 2,
      negative_marks: 0.5,
    });

    setSavingTest(false);
    setTitleEn('');
    setTitleHi('');
    setInstructionsEn('');
    setCreateOpen(false);
    toast('Draft test created', 'success');
    await load();
    void loadTestDetails({
      id: created.id,
      title_en: created.title_en,
      title_hi: created.title_hi,
      test_type: created.test_type,
      status: created.status,
      duration_minutes: created.duration_minutes,
      total_questions: 0,
      total_marks: Number(created.total_marks ?? 0),
      passing_percent: Number(created.passing_percent ?? 0),
      exam_id: created.exam_id,
    });
  };

  const addSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTest || !newSecTitle.trim()) return;
    const { error } = await supabase.from('test_sections').insert({
      test_id: activeTest.id,
      title_en: newSecTitle.trim(),
      title_hi: newSecTitle.trim(),
      sort_order: sections.length + 1,
      marks_per_question: newSecMarks,
      negative_marks: newSecNeg,
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    setNewSecTitle('');
    toast('Section added', 'success');
    void loadTestDetails(activeTest);
  };

  const addQuestionsToSection = async () => {
    if (!activeTest || !selectedSectionId || selectedQIds.length === 0) return;
    const sec = sections.find((s) => s.id === selectedSectionId);
    const maxSort = testQuestions.reduce((acc, q) => Math.max(acc, q.sort_order), 0);

    const inserts = selectedQIds
      .map((qid, idx) => {
        const pq = publishedQs.find((x) => x.id === qid);
        if (!pq) return null;
        return {
          test_id: activeTest.id,
          test_section_id: selectedSectionId,
          question_id: pq.id,
          question_version_id: pq.version_id,
          sort_order: maxSort + idx + 1,
          marks: sec?.marks_per_question ?? pq.marks,
          negative_marks: sec?.negative_marks ?? pq.negative_marks,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const { error } = await supabase.from('test_questions').insert(inserts);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(`Added ${inserts.length} question(s)`, 'success');
    await loadTestDetails(activeTest);
    void load();
  };

  const removeTestQuestion = async (rowId: string) => {
    if (!activeTest) return;
    const { error } = await supabase.from('test_questions').delete().eq('id', rowId);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Question removed from test', 'success');
    await loadTestDetails(activeTest);
    void load();
  };

  const publishTest = async (testId: string) => {
    const { error } = await supabase.rpc('admin_publish_test', {
      p_test_id: testId,
      p_next_status: 'PUBLISHED',
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Test published', 'success');
    setActiveTest(null);
    void load();
  };

  const archiveTest = async (testId: string) => {
    const { error } = await supabase.rpc('admin_publish_test', {
      p_test_id: testId,
      p_next_status: 'ARCHIVED',
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Test archived', 'info');
    void load();
  };

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.tests')}</h1>
          <p className="qz-page-subtitle">Assemble sections and published questions into CBT mock tests</p>
        </div>
        <button type="button" className="qz-btn qz-btn-primary" onClick={() => setCreateOpen(true)}>
          <IconPlus size={16} /> New Mock Test
        </button>
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : tests.length === 0 ? (
        <EmptyState
          title="No tests created yet"
          body="Create a draft mock test, organize sections, add published questions, and publish when ready."
          action={
            <button type="button" className="qz-btn qz-btn-primary" onClick={() => setCreateOpen(true)}>
              <IconPlus size={16} /> New Mock Test
            </button>
          }
        />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Duration</th>
                <th>Questions</th>
                <th>Marks</th>
                <th>Status</th>
                <th style={{ width: 230 }}>Actions</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {tests.map((test) => (
                <tr key={test.id}>
                  <td style={{ fontWeight: 500 }}>{pick(test.title_en, test.title_hi)}</td>
                  <td style={{ textTransform: 'capitalize' }}>{test.test_type}</td>
                  <td>{test.duration_minutes}m</td>
                  <td>{test.total_questions}</td>
                  <td>{test.total_marks}</td>
                  <td>
                    <StatusChip status={test.status} />
                  </td>
                  <td>
                    <div className="qz-row" style={{ gap: 6 }}>
                      {test.status === 'DRAFT' && (
                        <>
                          <button
                            type="button"
                            className="qz-btn qz-btn-secondary qz-btn-sm"
                            onClick={() => void loadTestDetails(test)}
                          >
                            Manage Qs
                          </button>
                          <button
                            type="button"
                            className="qz-btn qz-btn-primary qz-btn-sm"
                            onClick={() => void publishTest(test.id)}
                          >
                            <IconCheck size={14} /> Publish
                          </button>
                        </>
                      )}
                      {test.status === 'PUBLISHED' && (
                        <button
                          type="button"
                          className="qz-btn qz-btn-ghost qz-btn-sm"
                          onClick={() => void archiveTest(test.id)}
                        >
                          <IconArchive size={14} /> Archive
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

      {/* Create Test Modal */}
      <Modal open={createOpen} title="Create Draft Mock Test" onClose={() => setCreateOpen(false)}>
        <form className="qz-stack-sm" onSubmit={createTest}>
          <div className="qz-field">
            <label className="qz-label">Title (English) *</label>
            <input className="qz-input" required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
          </div>
          <div className="qz-field">
            <label className="qz-label">Title (Hindi)</label>
            <input className="qz-input" value={titleHi} onChange={(e) => setTitleHi(e.target.value)} />
          </div>
          <div className="qz-grid-2">
            <div className="qz-field">
              <label className="qz-label">Test Type</label>
              <select
                className="qz-select"
                value={testType}
                onChange={(e) => setTestType(e.target.value as typeof testType)}
              >
                <option value="mock">Full Mock</option>
                <option value="sectional">Sectional</option>
                <option value="pyq">PYQ Paper</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div className="qz-field">
              <label className="qz-label">Exam (optional)</label>
              <select className="qz-select" value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">Any / General</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {pick(ex.name_en, ex.name_hi)}
                  </option>
                ))}
              </select>
            </div>
            <div className="qz-field">
              <label className="qz-label">Duration (minutes)</label>
              <input
                type="number"
                min={1}
                className="qz-input tabular-nums"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
            </div>
            <div className="qz-field">
              <label className="qz-label">Passing %</label>
              <input
                type="number"
                min={0}
                max={100}
                className="qz-input tabular-nums"
                value={passing}
                onChange={(e) => setPassing(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="qz-field">
            <label className="qz-label">Custom Instructions (optional)</label>
            <textarea
              className="qz-textarea"
              value={instructionsEn}
              onChange={(e) => setInstructionsEn(e.target.value)}
            />
          </div>
          <div className="qz-row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
            <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setCreateOpen(false)}>
              {t('app.cancel')}
            </button>
            <button type="submit" className="qz-btn qz-btn-primary" disabled={savingTest}>
              {savingTest ? t('app.loading') : t('app.create')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Sections & Questions Modal */}
      <Modal
        open={Boolean(activeTest)}
        title={activeTest ? `Manage Test: ${pick(activeTest.title_en, activeTest.title_hi)}` : ''}
        size="lg"
        onClose={() => setActiveTest(null)}
      >
        <div className="qz-stack">
          {/* Sections */}
          <div className="qz-surface-muted qz-stack-sm">
            <strong style={{ fontSize: 14 }}>Sections ({sections.length})</strong>
            <div className="qz-row">
              {sections.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`qz-btn qz-btn-sm ${selectedSectionId === s.id ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                  onClick={() => setSelectedSectionId(s.id)}
                >
                  {s.title_en} (+{s.marks_per_question}/-{s.negative_marks})
                </button>
              ))}
            </div>
            <form className="qz-row" onSubmit={addSection}>
              <input
                className="qz-input"
                style={{ flex: '1 1 160px' }}
                placeholder="New section title"
                value={newSecTitle}
                onChange={(e) => setNewSecTitle(e.target.value)}
              />
              <input
                type="number"
                step="0.25"
                className="qz-input tabular-nums"
                style={{ width: 80 }}
                value={newSecMarks}
                onChange={(e) => setNewSecMarks(Number(e.target.value))}
                title="Marks"
              />
              <input
                type="number"
                step="0.25"
                className="qz-input tabular-nums"
                style={{ width: 80 }}
                value={newSecNeg}
                onChange={(e) => setNewSecNeg(Number(e.target.value))}
                title="Negative"
              />
              <button type="submit" className="qz-btn qz-btn-secondary qz-btn-sm">
                <IconPlus size={14} /> Add Section
              </button>
            </form>
          </div>

          {/* Current Questions in Test */}
          <div className="qz-stack-sm">
            <strong style={{ fontSize: 14 }}>Questions in Test ({testQuestions.length})</strong>
            {testQuestions.length === 0 ? (
              <p className="qz-muted" style={{ margin: 0 }}>
                No questions attached yet. Select published questions below.
              </p>
            ) : (
              <div className="qz-stack-sm" style={{ maxHeight: 200, overflowY: 'auto' }}>
                {testQuestions.map((tq, idx) => (
                  <div key={tq.id} className="qz-card-tight qz-row-between">
                    <span style={{ fontSize: 13.5, wordBreak: 'break-word' }}>
                      <strong className="tabular-nums">#{idx + 1}</strong> {tq.stem_en.slice(0, 90)}
                    </span>
                    <button
                      type="button"
                      className="qz-btn qz-btn-ghost qz-btn-icon"
                      onClick={() => void removeTestQuestion(tq.id)}
                      aria-label="Remove question"
                    >
                      <IconTrash size={15} color="var(--danger)" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Picker for Available Published Questions */}
          <div className="qz-stack-sm">
            <div className="qz-row-between">
              <strong style={{ fontSize: 14 }}>Add Published Questions ({publishedQs.length} available)</strong>
              <button
                type="button"
                className="qz-btn qz-btn-primary qz-btn-sm"
                disabled={selectedQIds.length === 0 || !selectedSectionId}
                onClick={() => void addQuestionsToSection()}
              >
                Add Selected ({selectedQIds.length})
              </button>
            </div>
            {publishedQs.length === 0 ? (
              <p className="qz-muted" style={{ margin: 0 }}>
                No additional published questions available. Approve questions in Review & Publish first.
              </p>
            ) : (
              <div className="qz-stack-sm" style={{ maxHeight: 220, overflowY: 'auto' }}>
                {publishedQs.map((q) => {
                  const checked = selectedQIds.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className="qz-card-tight qz-row"
                      style={{
                        cursor: 'pointer',
                        background: checked ? 'var(--primary-light)' : undefined,
                        borderColor: checked ? 'var(--primary)' : undefined,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedQIds((prev) =>
                            e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id),
                          )
                        }
                      />
                      <span style={{ fontSize: 13.5, wordBreak: 'break-word' }}>{q.stem_en.slice(0, 120)}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
