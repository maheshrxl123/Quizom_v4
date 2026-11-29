import { useEffect, useState, useCallback } from 'react';
import { IconPlus, IconTrash, IconMail } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, StatusChip, ConfirmDialog, useToast } from '@/components/ui';

interface AdminRow {
  id: string;
  full_name: string | null;
  handle: string | null;
  role_key: string;
  status: string;
}

interface ScopeRow { user_id: string; scope: string; }
interface InvitationRow { id: string; email: string; role_key: string; status: string; created_at: string; }

const ALL_SCOPES = ['content', 'review', 'support', 'finance'];

export function AdminsPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [scopes, setScopes] = useState<ScopeRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Invite form
  const [showInvite, setShowInvite] = useState(false);
  const [invForm, setInvForm] = useState({ email: '', role_key: 'delegated_admin', scopes: ['content'] as string[] });
  const [inviting, setInviting] = useState(false);

  // Scope edit
  const [editingScopeUser, setEditingScopeUser] = useState<string | null>(null);
  const [editScopes, setEditScopes] = useState<string[]>([]);

  // Remove
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [{ data: a, error: ae }, { data: sc, error: se }, { data: inv, error: ie }] = await Promise.all([
        supabase.from('profiles').select('id, full_name, handle, role_key, status').in('role_key', ['super_admin', 'delegated_admin']).order('created_at'),
        supabase.from('admin_scopes').select('user_id, scope'),
        supabase.from('invitations').select('id, email, role_key, status, created_at').order('created_at', { ascending: false }),
      ]);
      if (ae) throw ae; if (se) throw se; if (ie) throw ie;
      setAdmins(a ?? []);
      setScopes(sc ?? []);
      setInvitations(inv ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const sendInvite = async () => {
    setInviting(true);
    try {
      // Generate a secure token; the admin must share it with the invitee out-of-band
      const rawToken = crypto.randomUUID() + '-' + crypto.randomUUID();
      const encoder = new TextEncoder();
      const data = encoder.encode(rawToken);
      const hashBuf = await crypto.subtle.digest('SHA-256', data);
      const p_token_hash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      const { error: e } = await supabase.rpc('admin_create_invitation', {
        p_email: invForm.email,
        p_role_key: invForm.role_key,
        p_scopes: invForm.scopes,
        p_token_hash,
      });
      if (e) throw e;
      pushToast('Invitation created', 'success');
      setShowInvite(false);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Invite failed', 'error');
    } finally { setInviting(false); }
  };

  const saveScopes = async (userId: string) => {
    try {
      const { error: e } = await supabase.rpc('admin_manage_delegated_admin', {
        p_user_id: userId,
        p_role_key: 'delegated_admin',
        p_scopes: editScopes,
      });
      if (e) throw e;
      pushToast('Scopes updated', 'success');
      setEditingScopeUser(null);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const removeAdmin = async () => {
    if (!removeId) return;
    setRemoving(true);
    try {
      // Revoke admin = set role back to 'student' with empty scopes
      const { error: e } = await supabase.rpc('admin_manage_delegated_admin', {
        p_user_id: removeId,
        p_role_key: 'student',
        p_scopes: [],
      });
      if (e) throw e;
      pushToast('Admin access revoked', 'success');
      setRemoveId(null);
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Revoke failed', 'error');
    } finally { setRemoving(false); }
  };

  if (loading) return <SkeletonList count={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h2>{t('admin.admins')}</h2>
        <button className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => { setInvForm({ email: '', role_key: 'delegated_admin', scopes: ['content'] }); setShowInvite(true); }}>
          <IconPlus size={16} /> Invite Admin
        </button>
      </div>

      {/* Admin list */}
      {admins.length === 0 ? (
        <EmptyState title="No admins" />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead><tr><th>Name</th><th>Role</th><th>Scopes</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {admins.map((a) => {
                const userScopes = scopes.filter((s) => s.user_id === a.id).map((s) => s.scope);
                return (
                  <tr key={a.id}>
                    <td>{a.full_name ?? 'Admin'} {a.handle && <span className="qz-muted">@{a.handle}</span>}</td>
                    <td><StatusChip label={a.role_key} tone={a.role_key === 'super_admin' ? 'primary' : 'info'} /></td>
                    <td>
                      {editingScopeUser === a.id ? (
                        <div className="qz-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                          {ALL_SCOPES.map((s) => (
                            <label key={s} className="qz-row" style={{ gap: 2 }}>
                              <input type="checkbox" checked={editScopes.includes(s)} onChange={() => setEditScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s])} />
                              {s}
                            </label>
                          ))}
                          <button className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => void saveScopes(a.id)}>Save</button>
                        </div>
                      ) : (
                        <div className="qz-row" style={{ gap: 4 }}>
                          {userScopes.length > 0 ? userScopes.map((s) => <StatusChip key={s} label={s} />) : <span className="qz-muted">—</span>}
                          {a.role_key === 'delegated_admin' && (
                            <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => { setEditingScopeUser(a.id); setEditScopes(userScopes); }}>Edit</button>
                          )}
                        </div>
                      )}
                    </td>
                    <td><StatusChip label={a.status} tone={a.status === 'ACTIVE' ? 'success' : 'danger'} /></td>
                    <td>
                      {a.role_key === 'delegated_admin' && (
                        <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => setRemoveId(a.id)}><IconTrash size={14} /></button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Invitations */}
      {invitations.length > 0 && (
        <div className="qz-stack">
          <h3>Invitations</h3>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td>{inv.email}</td>
                    <td><StatusChip label={inv.role_key} /></td>
                    <td><StatusChip label={inv.status} tone={inv.status === 'ACCEPTED' ? 'success' : inv.status === 'PENDING' ? 'warning' : 'default'} /></td>
                    <td className="qz-muted">{new Date(inv.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invite form */}
      {showInvite && (
        <div className="qz-modal-backdrop" onClick={() => setShowInvite(false)}>
          <div className="qz-modal qz-stack" onClick={(e) => e.stopPropagation()}>
            <h3>Invite Admin</h3>
            <div className="qz-field"><label className="qz-label">Email *</label><input className="qz-input" type="email" value={invForm.email} onChange={(e) => setInvForm({ ...invForm, email: e.target.value })} /></div>
            <div className="qz-field">
              <label className="qz-label">Scopes</label>
              <div className="qz-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                {ALL_SCOPES.map((s) => (
                  <label key={s} className="qz-row" style={{ gap: 4 }}>
                    <input type="checkbox" checked={invForm.scopes.includes(s)} onChange={() => setInvForm({ ...invForm, scopes: invForm.scopes.includes(s) ? invForm.scopes.filter((x) => x !== s) : [...invForm.scopes, s] })} />
                    {s}
                  </label>
                ))}
              </div>
            </div>
            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="qz-btn qz-btn-secondary" onClick={() => setShowInvite(false)}>{t('app.cancel')}</button>
              <button className="qz-btn qz-btn-primary" disabled={inviting || !invForm.email} onClick={() => void sendInvite()}>
                <IconMail size={14} /> {inviting ? 'Sending…' : 'Send Invite'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!removeId} title="Revoke Admin" body="Revoke admin access for this user? They will become a regular student." danger busy={removing} onConfirm={() => void removeAdmin()} onCancel={() => setRemoveId(null)} />
    </div>
  );
}
