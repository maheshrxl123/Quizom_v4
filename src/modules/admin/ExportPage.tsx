import { useState } from 'react';
import { IconDatabaseExport, IconDownload } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, useToast } from '@/components/ui';

export function ExportPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [data, setData] = useState<string | null>(null);

  const doExport = async () => {
    setExporting(true);
    try {
      const { data: result, error: e } = await supabase.rpc('admin_export_content');
      if (e) throw e;
      const json = JSON.stringify(result, null, 2);
      setData(json);
      pushToast('Export complete', 'success');
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally { setExporting(false); }
  };

  const downloadJson = () => {
    if (!data) return;
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quizom-export-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 600 }}>
      <h2>{t('admin.export')}</h2>
      <p className="qz-muted">Export all categories, exams, questions, and tests as a JSON file for backup or migration.</p>

      <div className="qz-card qz-stack" style={{ alignItems: 'center', padding: 32 }}>
        <IconDatabaseExport size={32} color="var(--primary)" />
        <button className="qz-btn qz-btn-primary" disabled={exporting} onClick={() => void doExport()}>
          {exporting ? 'Exporting…' : 'Export Content'}
        </button>
      </div>

      {data && (
        <div className="qz-card qz-stack">
          <div className="qz-row" style={{ justifyContent: 'space-between' }}>
            <span>{(data.length / 1024).toFixed(1)} KB</span>
            <button className="qz-btn qz-btn-secondary qz-btn-sm" onClick={downloadJson}>
              <IconDownload size={14} /> Download JSON
            </button>
          </div>
          <pre style={{ maxHeight: 300, overflow: 'auto', fontSize: 'var(--text-xs)', background: 'var(--neutral-50)', padding: 12, borderRadius: 8 }}>
            {data.substring(0, 2000)}{data.length > 2000 ? '\n…(truncated)' : ''}
          </pre>
        </div>
      )}

      {!data && !exporting && (
        <EmptyState title="No export yet" description="Click Export Content to generate a JSON snapshot." />
      )}
    </div>
  );
}
