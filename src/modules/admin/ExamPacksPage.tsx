import { useEffect, useState, useCallback } from 'react';
import { IconPackage, IconCheck, IconDownload } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, useToast, StatusChip } from '@/components/ui';
import { EXAM_PACKS } from '@/packs';
import type { ExamPackDefinition } from '@/packs/types';

export function ExamPacksPage() {
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [installedExams, setInstalledExams] = useState<string[]>([]);
  const [installing, setInstalling] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data, error: e } = await supabase.from('exams').select('key');
      if (e) throw e;
      setInstalledExams((data ?? []).map((r) => r.key));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const installPack = async (pack: ExamPackDefinition) => {
    setInstalling(pack.packKey);
    try {
      const { error: e } = await supabase.rpc('admin_install_exam_pack', {
        p_pack_key: pack.packKey,
        p_category: pack.category as unknown as Json,
        p_subcategory: pack.subcategory as unknown as Json,
        p_exams: pack.exams as unknown as Json,
      });
      if (e) throw e;
      pushToast(`${pack.name_en} installed!`, 'success');
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Install failed', 'error');
    } finally {
      setInstalling(null);
    }
  };

  if (loading) return <SkeletonList count={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.examPacks')}</h2>
      <p className="qz-muted">Install exam packs to create categories, subcategories, exams, subjects, sections and exam configs. No questions are included — only rules and structure.</p>

      {EXAM_PACKS.length === 0 ? (
        <EmptyState title="No exam packs available" />
      ) : (
        <div className="qz-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {EXAM_PACKS.map((pack) => {
            const allInstalled = pack.exams.every((ex) => installedExams.includes(ex.key));
            const someInstalled = pack.exams.some((ex) => installedExams.includes(ex.key));
            return (
              <div key={pack.packKey} className="qz-card qz-stack">
                <div className="qz-row" style={{ justifyContent: 'space-between' }}>
                  <div className="qz-row">
                    <IconPackage size={20} color="var(--primary)" />
                    <strong>{pick(pack.name_en, pack.name_hi)}</strong>
                  </div>
                  {allInstalled && <StatusChip label="Installed" tone="success" />}
                  {someInstalled && !allInstalled && <StatusChip label="Partial" tone="warning" />}
                </div>
                <p className="qz-muted" style={{ fontSize: 'var(--text-sm)' }}>
                  {pick(pack.summary_en, pack.summary_hi)}
                </p>
                <div className="qz-muted" style={{ fontSize: 'var(--text-sm)' }}>
                  {pack.exams.length} exam{pack.exams.length !== 1 ? 's' : ''}: {pack.exams.map((e) => pick(e.name_en, e.name_hi)).join(', ')}
                </div>
                <button
                  className={`qz-btn ${allInstalled ? 'qz-btn-secondary' : 'qz-btn-primary'} qz-btn-sm`}
                  disabled={allInstalled || installing === pack.packKey}
                  onClick={() => void installPack(pack)}
                >
                  {allInstalled ? <><IconCheck size={14} /> Installed</> : <><IconDownload size={14} /> {installing === pack.packKey ? 'Installing…' : 'Install Pack'}</>}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
