import React, { useCallback, useEffect, useState } from 'react';
import { IconCheck, IconCopy, IconMailForward, IconTrash } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { Modal, SkeletonList, StatusChip, useToast } from '@/components/ui';
import { formatDateTime } from '@/core/format';

// Exact scopes allowed by DB CHECK constraint on public.admin_scopes
const ALL_SCOPES = [
  { key: 'content', label: 'Content (Taxonomy, Packs, Questions, Tests)' },
  { key: 'review', label: 'Review & Publish' },
  { key: 'support', label: 'Student Support' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'tutor_ops', label: 'Tutor Operations' },
  { key: 'qcoin_ops', label: 'Q-Coin Operations' },
  { key: 'payments', label: 'Payments' },
] as const;

interface AdminUser {
  id: string;
  full_name: string | null;
  handle: string | null;
  role_key: string;
  status: string;
  scopes: string[];
}

interface InviteRow {
  id: string;
  email: string;
  role_key: string;
  scopes: string[];
  status: string;
  expires_at: string;
  created_at: string;
}

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function AdminsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['content', 'review']);
  const [creating, setCreating] = useState(false);

  // One-time reveal modal so the Super Admin can copy the invite link/token
  const [createdToken, setCreatedToken] = useState<{ email: string; token: string; link: string } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: profs }, { data: scopes }, { data: invs }] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, handle, role_key, status')
        .in('role_key', ['super_admin', 'delegated_admin'])
        .order('role_key'),
      supabase.from('admin_scopes').select('user_id, scope'),
      supabase.from('invitations').select('*').order('created_at', { ascending: false }).limit(25),
    ]);
    const scopeMap: Record<string, string[]> = {};
    for (const s of scopes ?? []) {
      scopeMap[s.user_id] = [...(scopeMap[s.user_id] ?? []), s.scope];
    }
    setAdmins((profs ?? []).map((p) => ({ ...p, scopes: scopeMap[p.id] ?? [] })));
    setInvites((invs ?? []) as InviteRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    if (selectedScopes.length === 0) {
      toast('Select at least one admin scope', 'error');
      return;
    }
    setCreating(true);
    const rawToken = `${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const tokenHash = await sha256Hex(rawToken);
    const { error } = await supabase.rpc('admin_create_invitation', {
      p_email: email.trim().toLowerCase(),
      p_role_key: 'delegated_admin',
      p_scopes: selectedScopes,
      p_token_hash: tokenHash,
    });
    setCreating(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    const inviteLink = `${window.location.origin}/invite?token=${encodeURIComponent(rawToken)}`;
    setCreatedToken({ email: email.trim().toLowerCase(), token: rawToken, link: inviteLink });
    setEmail('');
    toast('Invitation created', 'success');
    void load();
  };

  const revokeInvite = async (id: string) => {
    const { error } = await supabase
      .from('invitations')
      .update({ status: 'REVOKED', revoked_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Invitation revoked', 'info');
    void load();
  };

  const toggleScope = async (admin: AdminUser, scope: string) => {
    const next = admin.scopes.includes(scope)
      ? admin.scopes.filter((s) => s !== scope)
      : [...admin.scopes, scope];
    const { error } = await supabase.rpc('admin_manage_delegated_admin', {
      p_user_id: admin.id,
      p_role_key: 'delegated_admin',
      p_scopes: next,
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Scopes updated', 'success');
    void load();
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast('Copy failed — please select and copy manually', 'error');
    }
  };

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.admins')}</h1>
          <p className="qz-page-subtitle">Invite delegated admins and grant or revoke granular scopes</p>
        </div>
      </div>

      {/* Invite Delegated Admin */}
      <form className="qz-card qz-stack-sm" onSubmit={sendInvite}>
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          Invite Delegated Admin
        </h2>
        <div className="qz-field" style={{ maxWidth: 420 }}>
          <label className="qz-label">Email address</label>
          <input
            type="email"
            required
            className="qz-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="reviewer@example.com"
          />
        </div>
        <div className="qz-field">
          <label className="qz-label">Permissions (Scopes)</label>
          <div className="qz-grid-2" style={{ gap: 8 }}>
            {ALL_SCOPES.map((sc) => (
              <label
                key={sc.key}
                className="qz-surface-muted qz-row"
                style={{ gap: 8, cursor: 'pointer', fontSize: 13.5, padding: '8px 10px' }}
              >
                <input
                  type="checkbox"
                  checked={selectedScopes.includes(sc.key)}
                  onChange={(e) =>
                    setSelectedScopes((prev) =>
                      e.target.checked ? [...prev, sc.key] : prev.filter((x) => x !== sc.key),
                    )
                  }
                />
                <span>{sc.label}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <button type="submit" className="qz-btn qz-btn-primary" disabled={creating}>
            <IconMailForward size={16} />
            {creating ? t('app.loading') : 'Create Invitation'}
          </button>
        </div>
      </form>

      {/* Active Admins & Scope Toggles */}
      {loading ? (
        <SkeletonList rows={3} />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Admin</th>
                <th>Role</th>
                <th>Scopes</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 500 }}>{a.full_name || a.handle || a.id.slice(0, 8)}</td>
                  <td>
                    <StatusChip status={a.role_key === 'super_admin' ? 'PUBLISHED' : 'IN_PROGRESS'} />
                  </td>
                  <td>
                    {a.role_key === 'super_admin' ? (
                      <span className="qz-muted">All permissions (Super Admin)</span>
                    ) : (
                      <div className="qz-row" style={{ gap: 6 }}>
                        {ALL_SCOPES.map((sc) => (
                          <button
                            key={sc.key}
                            type="button"
                            className={`qz-btn qz-btn-sm ${a.scopes.includes(sc.key) ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
                            onClick={() => void toggleScope(a, sc.key)}
                          >
                            {sc.key}
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <StatusChip status={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Invitations History */}
      {invites.length > 0 && (
        <div className="qz-stack-sm">
          <h2 className="qz-section-title" style={{ marginBottom: 0 }}>
            Invitations
          </h2>
          <div className="qz-table-wrap">
            <table className="qz-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Scopes</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th style={{ width: 90 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 500 }}>{inv.email}</td>
                    <td className="qz-muted">{(inv.scopes ?? []).join(', ')}</td>
                    <td>
                      <StatusChip status={inv.status} />
                    </td>
                    <td className="qz-muted tabular-nums">{formatDateTime(inv.expires_at)}</td>
                    <td>
                      {inv.status === 'PENDING' && (
                        <button
                          type="button"
                          className="qz-btn qz-btn-ghost qz-btn-sm"
                          onClick={() => void revokeInvite(inv.id)}
                          aria-label={`Revoke invitation for ${inv.email}`}
                        >
                          <IconTrash size={14} color="var(--danger)" /> Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* One-time Invite Link & Token Modal */}
      <Modal
        open={Boolean(createdToken)}
        title="Share Admin Invitation Link"
        onClose={() => setCreatedToken(null)}
        footer={
          <button type="button" className="qz-btn qz-btn-primary" onClick={() => setCreatedToken(null)}>
            Done
          </button>
        }
      >
        {createdToken && (
          <div className="qz-stack-sm">
            <div className="qz-callout qz-callout--warning">
              This invitation token is shown only once. Copy and send the link below to{' '}
              <strong>{createdToken.email}</strong>. They must sign in with that exact email to accept.
            </div>
            <div className="qz-field">
              <label className="qz-label">Invitation Link</label>
              <div className="qz-row">
                <input
                  readOnly
                  className="qz-input"
                  style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
                  value={createdToken.link}
                />
                <button
                  type="button"
                  className="qz-btn qz-btn-secondary"
                  onClick={() => void copyText('link', createdToken.link)}
                >
                  {copiedField === 'link' ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  {copiedField === 'link' ? t('app.copied') : t('app.copy')}
                </button>
              </div>
            </div>
            <div className="qz-field">
              <label className="qz-label">Raw Token</label>
              <div className="qz-row">
                <input
                  readOnly
                  className="qz-input"
                  style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
                  value={createdToken.token}
                />
                <button
                  type="button"
                  className="qz-btn qz-btn-secondary"
                  onClick={() => void copyText('token', createdToken.token)}
                >
                  {copiedField === 'token' ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  {copiedField === 'token' ? t('app.copied') : t('app.copy')}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
