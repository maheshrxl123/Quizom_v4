import { useCallback, useEffect, useState } from 'react';
import { IconCheck, IconX } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, Modal, SkeletonList, StatusChip, useToast } from '@/components/ui';

interface ReviewItem {
  id: string;
  current_version: number;
  stem_en: string;
  stem_hi: string | null;
  question_type: string;
  difficulty: string;
  marks: number;
  negative_marks: number;
  options: Array<{ option_index: number; label_en: string; label_hi: string | null }>;
  correct_indexes: number[];
  numeric_answer: number | null;
  explanation_en: string | null;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function ReviewPage() {
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<ReviewItem | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data: qs } = await supabase
      .from('questions')
      .select('id, current_version')
      .eq('status', 'REVIEW')
      .order('updated_at', { ascending: false });

    const ids = (qs ?? []).map((q) => q.id);
    if (ids.length === 0) {
      setItems([]);
      setLoading(false);
      return;
    }

    const { data: qvs } = await supabase
      .from('question_versions')
      .select('id, question_id, version, stem_en, stem_hi, question_type, difficulty, marks, negative_marks')
      .in('question_id', ids);

    const curVerByQ = new Map((qs ?? []).map((q) => [q.id, q.current_version]));
    const activeQvs = (qvs ?? []).filter((v) => v.version === curVerByQ.get(v.question_id));
    const qvIds = activeQvs.map((v) => v.id);

    const [{ data: opts }, { data: keys }, { data: sols }] = await Promise.all([
      supabase.from('question_options').select('*').in('question_version_id', qvIds).order('option_index'),
      supabase.from('question_answer_keys').select('*').in('question_version_id', qvIds),
      supabase.from('solutions').select('question_version_id, explanation_en').in('question_version_id', qvIds),
    ]);

    const mapped: ReviewItem[] = activeQvs.map((v) => {
      const keyRow = (keys ?? []).find((k) => k.question_version_id === v.id);
      const solRow = (sols ?? []).find((s) => s.question_version_id === v.id);
      return {
        id: v.question_id,
        current_version: v.version,
        stem_en: v.stem_en,
        stem_hi: v.stem_hi,
        question_type: v.question_type,
        difficulty: v.difficulty,
        marks: Number(v.marks),
        negative_marks: Number(v.negative_marks),
        options: (opts ?? [])
          .filter((o) => o.question_version_id === v.id)
          .map((o) => ({ option_index: o.option_index, label_en: o.label_en, label_hi: o.label_hi })),
        correct_indexes: keyRow?.correct_indexes ?? [],
        numeric_answer: keyRow?.numeric_answer ?? null,
        explanation_en: solRow?.explanation_en ?? null,
      };
    });

    setItems(mapped);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async (id: string) => {
    const { error } = await supabase.rpc('admin_transition_question_status', {
      p_question_id: id,
      p_next_status: 'PUBLISHED',
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Question published', 'success');
    void load();
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    const { error } = await supabase.rpc('admin_transition_question_status', {
      p_question_id: rejectTarget.id,
      p_next_status: 'DRAFT',
      p_note: rejectNote.trim() || undefined,
    });
    setRejectTarget(null);
    setRejectNote('');
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Returned to Draft', 'info');
    void load();
  };

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.review')}</h1>
          <p className="qz-page-subtitle">Verify question wording, options, answer key, and explanation before publishing</p>
        </div>
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Review queue is empty"
          body="Questions submitted for review from the Question Bank will appear here."
        />
      ) : (
        <div className="qz-stack">
          {items.map((item) => (
            <div key={item.id} className="qz-card qz-stack-sm">
              <div className="qz-row-between">
                <div className="qz-meta-row">
                  <StatusChip status="REVIEW" />
                  <span className="qz-meta-sep">·</span>
                  <span>{item.question_type}</span>
                  <span className="qz-meta-sep">·</span>
                  <span style={{ textTransform: 'capitalize' }}>{item.difficulty}</span>
                  <span className="qz-meta-sep">·</span>
                  <span className="tabular-nums">
                    +{item.marks} / -{item.negative_marks}
                  </span>
                  <span className="qz-meta-sep">·</span>
                  <span className="tabular-nums">v{item.current_version}</span>
                </div>
                <div className="qz-row">
                  <button
                    type="button"
                    className="qz-btn qz-btn-secondary qz-btn-sm"
                    onClick={() => {
                      setRejectTarget(item);
                      setRejectNote('');
                    }}
                  >
                    <IconX size={15} /> Return to Draft
                  </button>
                  <button
                    type="button"
                    className="qz-btn qz-btn-primary qz-btn-sm"
                    onClick={() => void approve(item.id)}
                  >
                    <IconCheck size={15} /> Approve & Publish
                  </button>
                </div>
              </div>

              <p className="qz-question-stem">{pick(item.stem_en, item.stem_hi)}</p>

              {item.question_type === 'numeric' ? (
                <div className="qz-surface-muted tabular-nums" style={{ fontSize: 14 }}>
                  Correct Numeric Answer: <strong style={{ color: 'var(--success-text)' }}>{item.numeric_answer ?? '—'}</strong>
                </div>
              ) : (
                <div className="qz-stack-sm">
                  {item.options.map((opt) => {
                    const isCorr = item.correct_indexes.includes(opt.option_index);
                    return (
                      <div key={opt.option_index} className={`qz-option ${isCorr ? 'correct' : ''}`}>
                        <span className="qz-option-badge">{LETTERS[opt.option_index] ?? opt.option_index + 1}</span>
                        <span>{pick(opt.label_en, opt.label_hi)}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {item.explanation_en && (
                <div className="qz-surface-muted" style={{ fontSize: 13.5 }}>
                  <strong>Explanation:</strong> {item.explanation_en}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(rejectTarget)}
        title="Return Question to Draft"
        onClose={() => setRejectTarget(null)}
        footer={
          <>
            <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setRejectTarget(null)}>
              {t('app.cancel')}
            </button>
            <button type="button" className="qz-btn qz-btn-danger" onClick={() => void confirmReject()}>
              Return to Draft
            </button>
          </>
        }
      >
        <div className="qz-field">
          <label className="qz-label">Review note (optional)</label>
          <textarea
            className="qz-textarea"
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Explain what needs to be corrected before publishing..."
          />
        </div>
      </Modal>
    </div>
  );
}
