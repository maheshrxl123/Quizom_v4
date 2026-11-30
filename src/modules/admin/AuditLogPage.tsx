import { useCallback, useEffect, useState } from 'react';
import { IconEye, IconRefresh } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, Modal, SkeletonList } from '@/components/ui';
import { formatDateTime } from '@/core/format';

interface AuditRow {
  id: string;
  actor_role: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  source: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export default function AuditLogPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedRow, setSelectedRow] = useState<AuditRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100);
    if (actionFilter.trim()) {
      q = q.ilike('action', `%${actionFilter.trim()}%`);
    }
    const { data } = await q;
    setRows((data ?? []) as AuditRow[]);
    setLoading(false);
  }, [actionFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.auditLog')}</h1>
          <p className="qz-page-subtitle">Append-only audit trail for security, module, and content events</p>
        </div>
        <button type="button" className="qz-btn qz-btn-secondary qz-btn-sm" onClick={() => void load()}>
          <IconRefresh size={15} /> Refresh
        </button>
      </div>

      <input
        className="qz-input"
        style={{ maxWidth: 320 }}
        placeholder="Filter action (e.g. module, attempt, secret)..."
        value={actionFilter}
        onChange={(e) => setActionFilter(e.target.value)}
      />

      {loading ? (
        <SkeletonList rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState title="No audit logs found" body="Administrative and security events are logged here automatically." />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Actor Role</th>
                <th>Target</th>
                <th>Source</th>
                <th style={{ width: 70 }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="qz-muted tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                    {formatDateTime(r.created_at)}
                  </td>
                  <td>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{r.action}</code>
                  </td>
                  <td>{r.actor_role || 'system'}</td>
                  <td className="qz-muted" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {r.target_type}
                    {r.target_id ? `:${r.target_id}` : ''}
                  </td>
                  <td>{r.source}</td>
                  <td>
                    <button
                      type="button"
                      className="qz-btn qz-btn-ghost qz-btn-icon"
                      onClick={() => setSelectedRow(r)}
                      aria-label="Inspect audit metadata"
                    >
                      <IconEye size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(selectedRow)} title={selectedRow?.action ?? 'Audit Event'} onClose={() => setSelectedRow(null)}>
        {selectedRow && (
          <div className="qz-stack-sm">
            <div className="qz-meta-row">
              <span>Role: {selectedRow.actor_role || 'system'}</span>
              <span className="qz-meta-sep">·</span>
              <span>Source: {selectedRow.source}</span>
              <span className="qz-meta-sep">·</span>
              <span className="tabular-nums">{formatDateTime(selectedRow.created_at)}</span>
            </div>
            <pre
              className="qz-surface-muted"
              style={{ margin: 0, overflowX: 'auto', fontSize: 12.5, fontFamily: 'var(--font-mono)' }}
            >
              {JSON.stringify(selectedRow.metadata ?? {}, null, 2)}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
