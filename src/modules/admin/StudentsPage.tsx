import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { ConfirmDialog, EmptyState, SkeletonList, StatusChip, useToast } from '@/components/ui';
import { formatDateTime } from '@/core/format';

interface StudentRow {
  id: string;
  full_name: string | null;
  handle: string | null;
  status: string;
  language: string;
  daily_goal_questions: number;
  created_at: string;
}

export default function StudentsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [confirmRow, setConfirmRow] = useState<StudentRow | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('profiles')
      .select('id, full_name, handle, status, language, daily_goal_questions, created_at')
      .eq('role_key', 'student')
      .order('created_at', { ascending: false })
      .limit(100);
    if (statusFilter) q = q.eq('status', statusFilter);
    const { data } = await q;
    setStudents((data ?? []) as StudentRow[]);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleStatus = async (s: StudentRow) => {
    const next = s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const { error } = await supabase.rpc('admin_manage_student', {
      p_user_id: s.id,
      p_status: next,
      p_reason: reason.trim() || `Changed to ${next} via Admin Panel`,
    });
    setConfirmRow(null);
    setReason('');
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(`User status set to ${next}`, 'success');
    void load();
  };

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (s.full_name ?? '').toLowerCase().includes(q) || (s.handle ?? '').toLowerCase().includes(q);
  });

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.students')}</h1>
          <p className="qz-page-subtitle">View registered students and manage account status</p>
        </div>
      </div>

      <div className="qz-row-between">
        <div className="qz-row">
          {['', 'ACTIVE', 'SUSPENDED'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              className={`qz-btn qz-btn-sm ${statusFilter === st ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
              onClick={() => setStatusFilter(st)}
            >
              {st || 'All'}
            </button>
          ))}
        </div>
        <input
          className="qz-input"
          style={{ maxWidth: 280 }}
          placeholder="Search name or @handle..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No students found" body="Students will appear here once they create accounts." />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Handle</th>
                <th>Language</th>
                <th>Daily Goal</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 500 }}>{s.full_name || '—'}</td>
                  <td className="qz-muted">{s.handle ? `@${s.handle}` : '—'}</td>
                  <td>{s.language.toUpperCase()}</td>
                  <td className="tabular-nums">{s.daily_goal_questions}</td>
                  <td>
                    <StatusChip status={s.status} />
                  </td>
                  <td className="qz-muted tabular-nums">{formatDateTime(s.created_at)}</td>
                  <td>
                    <button
                      type="button"
                      className={`qz-btn qz-btn-sm ${s.status === 'ACTIVE' ? 'qz-btn-danger' : 'qz-btn-secondary'}`}
                      onClick={() => {
                        setConfirmRow(s);
                        setReason('');
                      }}
                    >
                      {s.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmRow)}
        title={confirmRow?.status === 'ACTIVE' ? 'Suspend student account?' : 'Reactivate student account?'}
        body={`Confirm status change for ${confirmRow?.full_name || confirmRow?.handle || 'this user'}.`}
        danger={confirmRow?.status === 'ACTIVE'}
        onCancel={() => setConfirmRow(null)}
        onConfirm={() => confirmRow && void toggleStatus(confirmRow)}
      >
        <div className="qz-field">
          <label className="qz-label">Audit reason (optional)</label>
          <input
            className="qz-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason recorded in Audit Log"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
