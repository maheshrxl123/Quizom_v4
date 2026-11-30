import React, { useCallback, useEffect, useState } from 'react';
import { IconCheck, IconDownload, IconPlus, IconSettings, IconTrash } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EXAM_PACKS, type ExamPackDefinition } from '@/packs';
import { Modal, SkeletonList, StatusChip, useToast } from '@/components/ui';

interface ExamWithConfig {
  id: string;
  key: string;
  name_en: string;
  name_hi: string;
  pack_key: string | null;
  exam_configs: {
    id: string;
    duration_minutes: number;
    default_marks: number;
    default_negative_marks: number;
    passing_percent: number;
    sectional_timing_enabled: boolean;
    allow_section_switch: boolean;
    navigation_mode: string;
  } | null;
}

interface SectionDraft {
  key: string;
  name_en: string;
  name_hi: string;
  question_count: number;
  duration_minutes: string;
  marks_per_question: number;
  negative_marks: number;
  cutoff_percent: string;
}

export default function ExamPacksPage() {
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [installedPacks, setInstalledPacks] = useState<Set<string>>(new Set());
  const [installedExams, setInstalledExams] = useState<ExamWithConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState<string | null>(null);

  // Exam Settings Editor state (PRD AD15)
  const [editingExam, setEditingExam] = useState<ExamWithConfig | null>(null);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [defaultMarks, setDefaultMarks] = useState(2);
  const [defaultNeg, setDefaultNeg] = useState(0.5);
  const [passingPercent, setPassingPercent] = useState(35);
  const [sectionalTiming, setSectionalTiming] = useState(false);
  const [allowSwitch, setAllowSwitch] = useState(true);
  const [sections, setSections] = useState<SectionDraft[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadInstalled = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('exams')
      .select(
        'id, key, name_en, name_hi, pack_key, exam_configs(id, duration_minutes, default_marks, default_negative_marks, passing_percent, sectional_timing_enabled, allow_section_switch, navigation_mode)',
      )
      .order('name_en');

    const rows = (data ?? []) as unknown as ExamWithConfig[];
    setInstalledExams(rows);
    setInstalledPacks(new Set(rows.map((e) => e.pack_key).filter((x): x is string => Boolean(x))));
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadInstalled();
  }, [loadInstalled]);

  const installPack = async (pack: ExamPackDefinition) => {
    setInstalling(pack.packKey);
    const { error } = await supabase.rpc('admin_install_exam_pack', {
      p_pack_key: pack.packKey,
      p_category: pack.category as never,
      p_subcategory: pack.subcategory as never,
      p_exams: pack.exams as never,
    });
    setInstalling(null);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(`${pick(pack.name_en, pack.name_hi)} installed`, 'success');
    void loadInstalled();
  };

  const openExamSettings = async (exam: ExamWithConfig) => {
    setEditingExam(exam);
    const cfg = exam.exam_configs;
    setDurationMinutes(cfg?.duration_minutes ?? 60);
    setDefaultMarks(Number(cfg?.default_marks ?? 2));
    setDefaultNeg(Number(cfg?.default_negative_marks ?? 0.5));
    setPassingPercent(Number(cfg?.passing_percent ?? 35));
    setSectionalTiming(Boolean(cfg?.sectional_timing_enabled));
    setAllowSwitch(cfg?.allow_section_switch ?? true);

    if (cfg?.id) {
      const { data: secs } = await supabase
        .from('exam_sections')
        .select('*')
        .eq('exam_config_id', cfg.id)
        .order('sort_order');
      setSections(
        (secs ?? []).map((s) => ({
          key: s.key,
          name_en: s.name_en,
          name_hi: s.name_hi,
          question_count: s.question_count,
          duration_minutes: s.duration_minutes ? String(s.duration_minutes) : '',
          marks_per_question: Number(s.marks_per_question),
          negative_marks: Number(s.negative_marks),
          cutoff_percent: s.cutoff_percent !== null && s.cutoff_percent !== undefined ? String(s.cutoff_percent) : '',
        })),
      );
    } else {
      setSections([]);
    }
  };

  const saveExamConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExam) return;
    setSavingConfig(true);
    const { error } = await supabase.rpc('admin_update_exam_config', {
      p_exam_id: editingExam.id,
      p_duration_minutes: durationMinutes,
      p_default_marks: defaultMarks,
      p_default_negative_marks: defaultNeg,
      p_passing_percent: passingPercent,
      p_sectional_timing_enabled: sectionalTiming,
      p_allow_section_switch: allowSwitch,
      p_navigation_mode: editingExam.exam_configs?.navigation_mode || 'free',
      p_sections: sections.map((s, idx) => ({
        key: s.key || `sec_${idx + 1}`,
        name_en: s.name_en,
        name_hi: s.name_hi || s.name_en,
        sort_order: idx + 1,
        question_count: s.question_count,
        duration_minutes: s.duration_minutes ? Number(s.duration_minutes) : null,
        marks_per_question: s.marks_per_question,
        negative_marks: s.negative_marks,
        cutoff_percent: s.cutoff_percent ? Number(s.cutoff_percent) : null,
      })),
    });
    setSavingConfig(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(t('app.saved'), 'success');
    setEditingExam(null);
    void loadInstalled();
  };

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.examPacks')}</h1>
          <p className="qz-page-subtitle">
            Install exam structure and scoring rules on demand. Packs never add demo questions or fake content.
          </p>
        </div>
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : (
        <>
          <div className="qz-grid-3">
            {EXAM_PACKS.map((pack) => {
              const isInstalled = installedPacks.has(pack.packKey);
              return (
                <div key={pack.packKey} className="qz-card qz-stack-sm" style={{ justifyContent: 'space-between' }}>
                  <div className="qz-stack-sm">
                    <div className="qz-row-between">
                      <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 600 }}>
                        {pick(pack.name_en, pack.name_hi)}
                      </h2>
                      {isInstalled && <StatusChip status="ACTIVE" />}
                    </div>
                    <p className="qz-muted" style={{ margin: 0, fontSize: 13.5 }}>
                      {pick(pack.summary_en, pack.summary_hi)}
                    </p>
                    <div className="qz-meta-row" style={{ fontSize: 12.5 }}>
                      <span>{pack.exams.length} exam templates</span>
                      <span className="qz-meta-sep">·</span>
                      <span>{pack.exams.map((e) => e.name_en).join(', ')}</span>
                    </div>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className={`qz-btn ${isInstalled ? 'qz-btn-secondary' : 'qz-btn-primary'}`}
                      style={{ width: '100%' }}
                      disabled={installing === pack.packKey}
                      onClick={() => void installPack(pack)}
                    >
                      {isInstalled ? <IconCheck size={16} /> : <IconDownload size={16} />}
                      {installing === pack.packKey
                        ? t('app.loading')
                        : isInstalled
                          ? 'Re-sync Pack Structure'
                          : 'Install Pack'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Installed Exam Settings Editor (PRD AD15) */}
          {installedExams.length > 0 && (
            <div className="qz-stack-sm">
              <h2 className="qz-section-title">{t('admin.examSettings')}</h2>
              <div className="qz-table-wrap">
                <table className="qz-table">
                  <thead>
                    <tr>
                      <th>Exam</th>
                      <th>Pack</th>
                      <th>Duration</th>
                      <th>Marks / Neg</th>
                      <th>Passing %</th>
                      <th style={{ width: 130 }}>Configure</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {installedExams.map((ex) => {
                      const cfg = ex.exam_configs;
                      return (
                        <tr key={ex.id}>
                          <td style={{ fontWeight: 500 }}>{pick(ex.name_en, ex.name_hi)}</td>
                          <td className="qz-muted">{ex.pack_key || 'Custom'}</td>
                          <td>{cfg ? `${cfg.duration_minutes} min` : '—'}</td>
                          <td>
                            {cfg ? `+${cfg.default_marks} / -${cfg.default_negative_marks}` : '—'}
                          </td>
                          <td>{cfg ? `${cfg.passing_percent}%` : '—'}</td>
                          <td>
                            <button
                              type="button"
                              className="qz-btn qz-btn-secondary qz-btn-sm"
                              onClick={() => void openExamSettings(ex)}
                            >
                              <IconSettings size={15} /> Edit rules
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Exam Config & Sections Modal */}
      <Modal
        open={Boolean(editingExam)}
        title={editingExam ? `${t('admin.examSettings')}: ${pick(editingExam.name_en, editingExam.name_hi)}` : ''}
        size="lg"
        onClose={() => setEditingExam(null)}
      >
        <form className="qz-stack" onSubmit={saveExamConfig}>
          <div className="qz-grid-2">
            <div className="qz-field">
              <label className="qz-label">Duration (minutes)</label>
              <input
                type="number"
                min={1}
                className="qz-input tabular-nums"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                required
              />
            </div>
            <div className="qz-field">
              <label className="qz-label">Passing %</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                className="qz-input tabular-nums"
                value={passingPercent}
                onChange={(e) => setPassingPercent(Number(e.target.value))}
                required
              />
            </div>
            <div className="qz-field">
              <label className="qz-label">Default Marks (+)</label>
              <input
                type="number"
                min={0.25}
                step="0.25"
                className="qz-input tabular-nums"
                value={defaultMarks}
                onChange={(e) => setDefaultMarks(Number(e.target.value))}
                required
              />
            </div>
            <div className="qz-field">
              <label className="qz-label">Default Negative Marks (-)</label>
              <input
                type="number"
                min={0}
                step="0.25"
                className="qz-input tabular-nums"
                value={defaultNeg}
                onChange={(e) => setDefaultNeg(Number(e.target.value))}
                required
              />
            </div>
          </div>

          <div className="qz-row">
            <label className="qz-row" style={{ gap: 8, cursor: 'pointer', fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={sectionalTiming}
                onChange={(e) => setSectionalTiming(e.target.checked)}
              />
              Sectional timing enabled
            </label>
            <label className="qz-row" style={{ gap: 8, cursor: 'pointer', fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={allowSwitch}
                onChange={(e) => setAllowSwitch(e.target.checked)}
              />
              Allow switching between sections
            </label>
          </div>

          <div className="qz-stack-sm">
            <div className="qz-row-between">
              <strong style={{ fontSize: 14 }}>Sections ({sections.length})</strong>
              <button
                type="button"
                className="qz-btn qz-btn-secondary qz-btn-sm"
                onClick={() =>
                  setSections((prev) => [
                    ...prev,
                    {
                      key: `sec_${prev.length + 1}`,
                      name_en: `Section ${prev.length + 1}`,
                      name_hi: `अनुभाग ${prev.length + 1}`,
                      question_count: 25,
                      duration_minutes: '',
                      marks_per_question: defaultMarks,
                      negative_marks: defaultNeg,
                      cutoff_percent: '',
                    },
                  ])
                }
              >
                <IconPlus size={14} /> Add Section
              </button>
            </div>

            {sections.map((sec, idx) => (
              <div key={idx} className="qz-surface-muted qz-stack-sm">
                <div className="qz-row-between">
                  <strong style={{ fontSize: 13 }}>Section {idx + 1}</strong>
                  <button
                    type="button"
                    className="qz-btn qz-btn-ghost qz-btn-icon"
                    onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove section"
                  >
                    <IconTrash size={15} color="var(--danger)" />
                  </button>
                </div>
                <div className="qz-grid-2">
                  <div className="qz-field">
                    <label className="qz-label">Title (EN)</label>
                    <input
                      className="qz-input"
                      value={sec.name_en}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name_en: e.target.value } : x)),
                        )
                      }
                      required
                    />
                  </div>
                  <div className="qz-field">
                    <label className="qz-label">Title (HI)</label>
                    <input
                      className="qz-input"
                      value={sec.name_hi}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name_hi: e.target.value } : x)),
                        )
                      }
                    />
                  </div>
                </div>
                <div className="qz-grid-4">
                  <div className="qz-field">
                    <label className="qz-label">Questions</label>
                    <input
                      type="number"
                      min={1}
                      className="qz-input tabular-nums"
                      value={sec.question_count}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, question_count: Number(e.target.value) } : x)),
                        )
                      }
                    />
                  </div>
                  <div className="qz-field">
                    <label className="qz-label">+Marks</label>
                    <input
                      type="number"
                      step="0.25"
                      className="qz-input tabular-nums"
                      value={sec.marks_per_question}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, marks_per_question: Number(e.target.value) } : x)),
                        )
                      }
                    />
                  </div>
                  <div className="qz-field">
                    <label className="qz-label">-Neg</label>
                    <input
                      type="number"
                      step="0.25"
                      className="qz-input tabular-nums"
                      value={sec.negative_marks}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, negative_marks: Number(e.target.value) } : x)),
                        )
                      }
                    />
                  </div>
                  <div className="qz-field">
                    <label className="qz-label">Min (opt)</label>
                    <input
                      type="number"
                      className="qz-input tabular-nums"
                      value={sec.duration_minutes}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, duration_minutes: e.target.value } : x)),
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setEditingExam(null)}>
              {t('app.cancel')}
            </button>
            <button type="submit" className="qz-btn qz-btn-primary" disabled={savingConfig}>
              {savingConfig ? t('app.loading') : t('app.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
