import { useEffect, useState, useCallback } from 'react';
import { IconCheck, IconX } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, StatusChip, useToast } from '@/components/ui';

interface ReviewQuestion {
  id: string;
  stem_en: string;
  stem_hi: string | null;
  question_type: string;
  difficulty: string;
  marks: number;
  negative_marks: number;
  status: string;
}

export function ReviewPage() {
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [questions, setQuestions] = useState<ReviewQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data, error: e } = await supabase
        .from('questions')
        .select('id, current_version, question_type, difficulty, marks, negative_marks, status, question_versions(version, stem_en, stem_hi)')
        .eq('status', 'REVIEW')
        .order('created_at', { ascending: true })
        .limit(100);
      if (e) throw e;
      const mapped: ReviewQuestion[] = (data ?? []).map((row) => {
        const versions = (row.question_versions ?? []) as { version: number; stem_en: string; stem_hi: string | null }[];
        const cur = versions.find((v) => v.version === row.current_version) ?? versions[0];
        return {
          id: row.id,
          stem_en: cur?.stem_en ?? '',
          stem_hi: cur?.stem_hi ?? null,
          question_type: row.question_type,
          difficulty: row.difficulty,
          marks: row.marks,
          negative_marks: row.negative_marks,
          status: row.status,
        };
      });
      setQuestions(mapped);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const transition = async (questionId: string, newStatus: string) => {
    setActing(questionId);
    try {
      const { error: e } = await supabase.rpc('admin_transition_question_status', {
        p_question_id: questionId,
        p_next_status: newStatus,
      });
      if (e) throw e;
      pushToast(newStatus === 'PUBLISHED' ? 'Approved ✓' : 'Sent back to draft', 'success');
      setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally { setActing(null); }
  };

  if (loading) return <SkeletonList count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (questions.length === 0) return <div className="qz-container"><EmptyState title={t('admin.noReviewPending')} description="All questions have been reviewed." /></div>;

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.review')} ({questions.length})</h2>
      <div className="qz-stack" style={{ gap: 12 }}>
        {questions.map((q) => (
          <div key={q.id} className="qz-card qz-stack">
            <div className="qz-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="qz-row" style={{ gap: 8 }}>
                <StatusChip label={q.question_type} />
                <StatusChip label={q.difficulty} tone={q.difficulty === 'hard' ? 'danger' : q.difficulty === 'easy' ? 'success' : 'warning'} />
                <span className="qz-muted tabular-nums">+{q.marks}/-{q.negative_marks}</span>
              </div>
              <div className="qz-row" style={{ gap: 8 }}>
                <button className="qz-btn qz-btn-primary qz-btn-sm" disabled={acting === q.id} onClick={() => void transition(q.id, 'PUBLISHED')}>
                  <IconCheck size={14} /> Approve
                </button>
                <button className="qz-btn qz-btn-secondary qz-btn-sm" disabled={acting === q.id} onClick={() => void transition(q.id, 'DRAFT')}>
                  <IconX size={14} /> Reject
                </button>
              </div>
            </div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{pick(q.stem_en, q.stem_hi)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
