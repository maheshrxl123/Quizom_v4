import { useEffect, useState, useCallback } from 'react';
import { IconSearch, IconBan, IconCheck } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, StatusChip, ConfirmDialog, useToast } from '@/components/ui';

interface StudentRow {
  id: string;
  full_name: string | null;
  handle: string | null;
  status: string;
  role_key: string;
  created_at: string;
}

export function StudentsPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [actionTarget, setActionTarget] = useState<{ id: string; action: 'SUSPENDED' | 'ACTIVE' } | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data, error: e } = await supabase.from('profiles').select('id, full_name, handle, status, role_key, created_at').eq('role_key', 'student').order('created_at', { ascending: false }).limit(200);
      if (e) throw e;
      setStudents(data ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleAction = async () => {
    if (!actionTarget) return;
    setActing(true);
    try {
      const { error: e } = await supabase.rpc('admin_manage_student', {
        p_user_id: actionTarget.id,
        p_status: actionTarget.action,
      });
      if (e) throw e;
      pushToast(actionTarget.action === 'SUSPENDED' ? 'Student suspended' : 'Student reactivated', 'success');
      setActionTarget(null);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally { setActing(false); }
  };

  const filtered = students.filter((s) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (s.full_name ?? '').toLowerCase().includes(q) || (s.handle ?? '').toLowerCase().includes(q);
  });

  if (loading) return <SkeletonList count={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.students')} ({filtered.length})</h2>
      <div className="qz-row">
        <IconSearch size={16} />
        <input className="qz-input" placeholder="Search by name or handle…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t('admin.noStudents')} description="No students have registered yet." />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead><tr><th>Name</th><th>Handle</th><th>Status</th><th>Joined</th><th></th></tr></thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td>{s.full_name ?? '—'}</td>
                  <td className="qz-muted">{s.handle ? `@${s.handle}` : '—'}</td>
                  <td><StatusChip label={s.status} tone={s.status === 'ACTIVE' ? 'success' : 'danger'} /></td>
                  <td className="qz-muted">{new Date(s.created_at).toLocaleDateString()}</td>
                  <td>
                    {s.status === 'ACTIVE' ? (
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => setActionTarget({ id: s.id, action: 'SUSPENDED' })}><IconBan size={14} /></button>
                    ) : (
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => setActionTarget({ id: s.id, action: 'ACTIVE' })}><IconCheck size={14} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={!!actionTarget}
        title={actionTarget?.action === 'SUSPENDED' ? 'Suspend Student' : 'Reactivate Student'}
        body={actionTarget?.action === 'SUSPENDED' ? 'Suspended students cannot log in. Continue?' : 'Reactivate this student account?'}
        danger={actionTarget?.action === 'SUSPENDED'}
        busy={acting}
        onConfirm={() => void handleAction()}
        onCancel={() => setActionTarget(null)}
      />
    </div>
  );
}
