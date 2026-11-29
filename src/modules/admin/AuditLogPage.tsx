import { useEffect, useState, useCallback } from 'react';
import { IconFilter } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState } from '@/components/ui';

interface AuditRow {
  id: string;
  action: string;
  actor_id: string | null;
  target_type: string | null;
  target_id: string | null;
  metadata: Json;
  created_at: string;
}

export function AuditLogPage() {
  const { t } = useI18n();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 50;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
      if (actionFilter) query = query.eq('action', actionFilter);
      const { data, error: e } = await query;
      if (e) throw e;
      setLogs(data ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, [actionFilter, page]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <SkeletonList count={6} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.audit')}</h2>
      <div className="qz-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="qz-row" style={{ flex: 1, minWidth: 200 }}>
          <IconFilter size={16} />
          <input className="qz-input" placeholder="Filter by action…" value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setPage(0); }} style={{ flex: 1 }} />
        </div>
      </div>

      {logs.length === 0 ? (
        <EmptyState title="No audit logs" description="Actions will appear here as they occur." />
      ) : (
        <>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead><tr><th>Time</th><th>Action</th><th>Actor</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="qz-muted tabular-nums" style={{ whiteSpace: 'nowrap' }}>{new Date(log.created_at).toLocaleString()}</td>
                    <td><code>{log.action}</code></td>
                    <td className="qz-muted" style={{ fontSize: 'var(--text-xs)' }}>{log.actor_id?.substring(0, 8) ?? '—'}</td>
                    <td className="qz-muted" style={{ fontSize: 'var(--text-xs)' }}>{log.target_type ? `${log.target_type}:${log.target_id?.substring(0, 8)}` : '—'}</td>
                    <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 'var(--text-xs)' }}>{log.metadata ? JSON.stringify(log.metadata) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="qz-row" style={{ justifyContent: 'center', gap: 8 }}>
            <button className="qz-btn qz-btn-secondary qz-btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>← Previous</button>
            <span className="qz-muted">Page {page + 1}</span>
            <button className="qz-btn qz-btn-secondary qz-btn-sm" disabled={logs.length < PAGE_SIZE} onClick={() => setPage((p) => p + 1)}>Next →</button>
          </div>
        </>
      )}
    </div>
  );
}
