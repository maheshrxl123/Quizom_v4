import { useEffect, useState, useCallback } from 'react';
import { IconKey, IconTrash, IconPlugConnected, IconRefresh, IconEye, IconEyeOff } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { SkeletonList, ErrorState, StatusChip, ConfirmDialog, useToast } from '@/components/ui';

interface SecretRow { key: string; provider: string; last_rotated_at: string | null; }

const PROVIDERS = [
  { key: 'razorpay', label: 'Razorpay', fields: ['key_id', 'key_secret', 'webhook_secret'] },
  { key: 'telegram', label: 'Telegram Bot', fields: ['bot_token'] },
  { key: 'email', label: 'SMTP Email', fields: ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'from_address'] },
  { key: 'openai', label: 'OpenAI', fields: ['api_key'] },
  { key: 'gemini', label: 'Google Gemini', fields: ['api_key'] },
  { key: 'push', label: 'Web Push (VAPID)', fields: ['public_key', 'private_key'] },
];

export function IntegrationsPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [secrets, setSecrets] = useState<SecretRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Set secret form
  const [showSet, setShowSet] = useState<string | null>(null);
  const [setForm, setSetForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Password re-auth
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  // Remove
  const [removeKey, setRemoveKey] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  // Test
  const [testing, setTesting] = useState<string | null>(null);

  const vaultUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vault-secrets`;

  const getAuthHeaders = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Not authenticated');
    return { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(vaultUrl, { method: 'POST', headers, body: JSON.stringify({ action: 'status' }) });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setSecrets(data.secrets ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, [getAuthHeaders, vaultUrl]);

  useEffect(() => { void load(); }, [load]);

  const saveSecret = async (providerKey: string) => {
    if (!password) { pushToast('Enter your password to continue', 'error'); return; }
    setSaving(true);
    try {
      // Re-auth
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error('No email');
      const { error: authErr } = await supabase.auth.signInWithPassword({ email: user.email, password });
      if (authErr) throw new Error('Re-authentication failed');

      const headers = await getAuthHeaders();
      const res = await fetch(vaultUrl, {
        method: 'POST', headers,
        body: JSON.stringify({ action: 'set_secret', provider: providerKey, credentials: setForm }),
      });
      if (!res.ok) throw new Error(await res.text());
      pushToast(`${providerKey} credentials saved`, 'success');
      setShowSet(null); setPassword('');
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally { setSaving(false); }
  };

  const removeSecret = async () => {
    if (!removeKey || !password) return;
    setRemoving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error('No email');
      const { error: authErr } = await supabase.auth.signInWithPassword({ email: user.email, password });
      if (authErr) throw new Error('Re-authentication failed');

      const headers = await getAuthHeaders();
      const res = await fetch(vaultUrl, {
        method: 'POST', headers,
        body: JSON.stringify({ action: 'remove_secret', provider: removeKey }),
      });
      if (!res.ok) throw new Error(await res.text());
      pushToast('Credential removed', 'success');
      setRemoveKey(null); setPassword('');
      void load();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Remove failed', 'error');
    } finally { setRemoving(false); }
  };

  const testConnection = async (providerKey: string) => {
    setTesting(providerKey);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(vaultUrl, {
        method: 'POST', headers,
        body: JSON.stringify({ action: 'test_connection', provider: providerKey }),
      });
      const data = await res.json();
      pushToast(data.ok ? `${providerKey}: Connection OK ✓` : `${providerKey}: ${data.error}`, data.ok ? 'success' : 'error');
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Test failed', 'error');
    } finally { setTesting(null); }
  };

  if (loading) return <SkeletonList count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const secretMap = new Map(secrets.map((s) => [s.key, s]));

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.integrations')}</h2>
      <p className="qz-muted">Manage encrypted integration credentials. Credentials are AES-256-GCM encrypted and stored server-side only. Never exposed to the browser.</p>

      <div className="qz-stack" style={{ gap: 12 }}>
        {PROVIDERS.map((prov) => {
          const existing = secretMap.get(prov.key);
          return (
            <div key={prov.key} className="qz-card qz-stack">
              <div className="qz-row" style={{ justifyContent: 'space-between' }}>
                <div className="qz-row" style={{ gap: 8 }}>
                  <IconKey size={18} color="var(--primary)" />
                  <strong>{prov.label}</strong>
                  {existing ? <StatusChip label="Configured" tone="success" /> : <StatusChip label="Not set" />}
                </div>
                <div className="qz-row" style={{ gap: 4 }}>
                  {existing && (
                    <>
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" disabled={testing === prov.key} onClick={() => void testConnection(prov.key)}>
                        <IconPlugConnected size={14} /> Test
                      </button>
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => setRemoveKey(prov.key)}>
                        <IconTrash size={14} />
                      </button>
                    </>
                  )}
                  <button className="qz-btn qz-btn-secondary qz-btn-sm" onClick={() => {
                    const defaults: Record<string, string> = {};
                    prov.fields.forEach((f) => { defaults[f] = ''; });
                    setSetForm(defaults);
                    setShowSet(prov.key);
                    setPassword('');
                  }}>
                    {existing ? <><IconRefresh size={14} /> Update</> : <><IconKey size={14} /> Set</>}
                  </button>
                </div>
              </div>
              {existing?.last_rotated_at && <span className="qz-muted" style={{ fontSize: 'var(--text-xs)' }}>Last updated: {new Date(existing.last_rotated_at).toLocaleString()}</span>}
            </div>
          );
        })}
      </div>

      {/* Set/Update Modal */}
      {showSet && (
        <div className="qz-modal-backdrop" onClick={() => setShowSet(null)}>
          <div className="qz-modal qz-stack" onClick={(e) => e.stopPropagation()}>
            <h3>Set {PROVIDERS.find((p) => p.key === showSet)?.label} Credentials</h3>
            {PROVIDERS.find((p) => p.key === showSet)?.fields.map((f) => (
              <div key={f} className="qz-field">
                <label className="qz-label">{f}</label>
                <input className="qz-input" type="password" value={setForm[f] ?? ''} onChange={(e) => setSetForm({ ...setForm, [f]: e.target.value })} />
              </div>
            ))}
            <div className="qz-field">
              <label className="qz-label">Your Password (re-auth) *</label>
              <div className="qz-row">
                <input className="qz-input" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} style={{ flex: 1 }} />
                <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => setShowPw(!showPw)}>{showPw ? <IconEyeOff size={16} /> : <IconEye size={16} />}</button>
              </div>
            </div>
            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="qz-btn qz-btn-secondary" onClick={() => setShowSet(null)}>{t('app.cancel')}</button>
              <button className="qz-btn qz-btn-primary" disabled={saving} onClick={() => void saveSecret(showSet)}>{saving ? 'Saving…' : t('app.save')}</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!removeKey}
        title="Remove Credential"
        body="Remove this integration's credentials? The integration will stop working."
        danger busy={removing}
        onConfirm={() => void removeSecret()}
        onCancel={() => setRemoveKey(null)}
      />
    </div>
  );
}
