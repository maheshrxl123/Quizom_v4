import { useState } from 'react';
import { IconCheck, IconDownload } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { useToast } from '@/components/ui';

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function ExportPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [lastExport, setLastExport] = useState<{
    filename: string;
    checksum: string;
    counts: Record<string, number>;
  } | null>(null);

  const exportJson = async () => {
    setExporting(true);
    const { data, error } = await supabase.rpc('admin_export_content');
    setExporting(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    const payload = (data ?? {}) as Record<string, unknown>;
    const jsonText = JSON.stringify(payload, null, 2);
    const checksum = await sha256Hex(jsonText);
    const filename = `quizom-content-export-${new Date().toISOString().slice(0, 10)}.json`;

    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    const counts: Record<string, number> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (Array.isArray(v)) counts[k] = v.length;
    }
    setLastExport({ filename, checksum, counts });
    toast('Content exported with SHA-256 checksum', 'success');
  };

  return (
    <div className="qz-container--narrow qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.export')}</h1>
          <p className="qz-page-subtitle">Portable JSON backup of platform taxonomy, questions, solutions, and tests</p>
        </div>
      </div>

      <div className="qz-card qz-stack-sm">
        <p style={{ margin: 0, fontSize: 14.5 }}>
          Exports taxonomy, exam configs, questions, options, answer keys, solutions, and test definitions as portable
          JSON.
        </p>
        <p className="qz-muted" style={{ margin: 0 }}>
          Security guarantee: Integration secrets, encryption keys, and private student records are never included in
          content exports.
        </p>
        <div style={{ marginTop: 6 }}>
          <button type="button" className="qz-btn qz-btn-primary" disabled={exporting} onClick={() => void exportJson()}>
            <IconDownload size={16} />
            {exporting ? t('app.loading') : 'Download Content JSON'}
          </button>
        </div>
      </div>

      {lastExport && (
        <div className="qz-card qz-stack-sm">
          <div className="qz-row" style={{ color: 'var(--success-text)', fontWeight: 600 }}>
            <IconCheck size={18} />
            <span>Export complete: {lastExport.filename}</span>
          </div>
          <div className="qz-surface-muted" style={{ fontSize: 12.5, wordBreak: 'break-all' }}>
            <div className="qz-muted" style={{ marginBottom: 4 }}>
              SHA-256 Integrity Checksum
            </div>
            <code style={{ fontFamily: 'var(--font-mono)' }}>{lastExport.checksum}</code>
          </div>
          <div className="qz-meta-row tabular-nums" style={{ fontSize: 12.5 }}>
            {Object.entries(lastExport.counts).map(([k, count]) => (
              <span key={k}>
                {k}: <strong>{count}</strong>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
