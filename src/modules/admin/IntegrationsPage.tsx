import React, { useCallback, useEffect, useState } from 'react';
import {
  IconCheck,
  IconKey,
  IconPlugConnected,
  IconRefresh,
  IconShieldLock,
  IconTrash,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { ConfirmDialog, Modal, SkeletonList, StatusChip, useToast } from '@/components/ui';
import { formatDateTime } from '@/core/format';

// Matches exact provider keys in public.integration_settings (migration 000001)
const PROVIDERS = [
  {
    key: 'payments',
    name: 'Payments (Razorpay)',
    description: 'Order creation, payment verification, and webhooks. Supports Test & Live mode.',
    hasModeSelector: true,
    webhookPath: '/api/webhooks/razorpay',
    fields: [
      { key_name: 'key_id', label: 'Key ID (rzp_test_... or rzp_live_...)' },
      { key_name: 'key_secret', label: 'Key Secret' },
      { key_name: 'webhook_secret', label: 'Webhook Secret' },
    ],
  },
  {
    key: 'ai',
    name: 'AI Providers (Gemini / OpenAI)',
    description: 'Optional AI question drafting and explanation assistance.',
    hasModeSelector: false,
    fields: [
      { key_name: 'gemini_api_key', label: 'Gemini API Key' },
      { key_name: 'openai_api_key', label: 'OpenAI API Key' },
    ],
  },
  {
    key: 'telegram',
    name: 'Telegram Bot',
    description: 'Automated daily practice broadcasts and student notifications.',
    hasModeSelector: false,
    webhookPath: '/api/webhooks/telegram',
    fields: [
      { key_name: 'bot_token', label: 'Bot Token' },
      { key_name: 'webhook_secret', label: 'Webhook Secret Token' },
    ],
  },
  {
    key: 'email',
    name: 'Transactional Email (Resend / SMTP)',
    description: 'Verification emails, digests, and alerts.',
    hasModeSelector: false,
    fields: [{ key_name: 'api_key', label: 'API Key / SMTP Password' }],
  },
  {
    key: 'push',
    name: 'Web Push (VAPID)',
    description: 'Browser push notifications for reminders and results.',
    hasModeSelector: false,
    fields: [
      { key_name: 'vapid_public_key', label: 'VAPID Public Key' },
      { key_name: 'vapid_private_key', label: 'VAPID Private Key' },
    ],
  },
  {
    key: 'video',
    name: 'Video / Live Streaming',
    description: 'Optional recorded lectures or live classroom integration.',
    hasModeSelector: false,
    fields: [{ key_name: 'api_key', label: 'Provider API Key' }],
  },
];

interface IntegrationSettingRow {
  provider: string;
  display_name: string;
  is_enabled: boolean;
  mode: string;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_test_message: string | null;
}

interface SecretMetaRow {
  provider: string;
  key_name: string;
  last4: string;
  key_version: number;
  updated_at: string;
}

export default function IntegrationsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [encryptionReady, setEncryptionReady] = useState(true);
  const [keyVersion, setKeyVersion] = useState(1);
  const [publicAppUrl, setPublicAppUrl] = useState('');
  const [settingsMap, setSettingsMap] = useState<Record<string, IntegrationSettingRow>>({});
  const [secretsMeta, setSecretsMeta] = useState<SecretMetaRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Save credentials modal
  const [editingProvider, setEditingProvider] = useState<(typeof PROVIDERS)[number] | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<'test' | 'live' | 'configured'>('configured');
  const [reauthPassword, setReauthPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Remove credentials modal
  const [removeProviderKey, setRemoveProviderKey] = useState<string | null>(null);
  const [removePassword, setRemovePassword] = useState('');
  const [removing, setRemoving] = useState(false);

  // Key rotation modal
  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotatePassword, setRotatePassword] = useState('');
  const [rotating, setRotating] = useState(false);

  const [testingKey, setTestingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke('vault-secrets', {
      body: { action: 'status' },
    });
    if (error) {
      toast(error.message, 'error');
    } else if (data) {
      setEncryptionReady(Boolean(data.encryption_ready));
      setKeyVersion(Number(data.key_version ?? 1));
      setPublicAppUrl(String(data.public_app_url ?? window.location.origin));
      const map: Record<string, IntegrationSettingRow> = {};
      for (const row of (data.integrations ?? []) as IntegrationSettingRow[]) {
        map[row.provider] = row;
      }
      setSettingsMap(map);
      setSecretsMeta((data.secrets_meta ?? []) as SecretMetaRow[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEditor = (p: (typeof PROVIDERS)[number]) => {
    setEditingProvider(p);
    setFieldValues({});
    setReauthPassword('');
    const currentMode = settingsMap[p.key]?.mode;
    if (p.hasModeSelector) {
      setMode(currentMode === 'live' ? 'live' : 'test');
    } else {
      setMode('configured');
    }
  };

  const saveSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProvider) return;
    const secrets = editingProvider.fields
      .map((f) => ({ key_name: f.key_name, secret_value: (fieldValues[f.key_name] ?? '').trim() }))
      .filter((x) => x.secret_value.length > 0);

    if (secrets.length === 0) {
      toast('Enter at least one credential value to encrypt and store', 'error');
      return;
    }
    if (!reauthPassword) {
      toast(t('admin.reauthRequired'), 'error');
      return;
    }

    setSaving(true);
    const { data, error } = await supabase.functions.invoke('vault-secrets', {
      body: {
        action: 'set_secret',
        provider: editingProvider.key,
        mode,
        secrets,
        reauth_password: reauthPassword,
      },
    });
    setSaving(false);

    if (error || data?.error) {
      toast(data?.error || error?.message || 'Failed to save encrypted secret', 'error');
      return;
    }
    toast('Credentials encrypted and stored in Credential Vault', 'success');
    setEditingProvider(null);
    setReauthPassword('');
    void load();
  };

  const removeSecret = async () => {
    if (!removeProviderKey) return;
    if (!removePassword) {
      toast(t('admin.reauthRequired'), 'error');
      return;
    }
    setRemoving(true);
    const { data, error } = await supabase.functions.invoke('vault-secrets', {
      body: {
        action: 'remove_secret',
        provider: removeProviderKey,
        remove_all: true,
        reauth_password: removePassword,
      },
    });
    setRemoving(false);
    if (error || data?.error) {
      toast(data?.error || error?.message || 'Failed to remove secret', 'error');
      return;
    }
    toast('Credentials removed from vault', 'success');
    setRemoveProviderKey(null);
    setRemovePassword('');
    void load();
  };

  const testConnection = async (providerKey: string) => {
    setTestingKey(providerKey);
    const { data, error } = await supabase.functions.invoke('vault-secrets', {
      body: { action: 'test_connection', provider: providerKey },
    });
    setTestingKey(null);
    if (error || !data?.ok) {
      toast(data?.message || data?.error || error?.message || 'Connection test failed', 'error');
    } else {
      toast(data.message || 'Credentials decrypted and verified', 'success');
    }
    void load();
  };

  const rotateKeys = async () => {
    if (!rotatePassword) {
      toast(t('admin.reauthRequired'), 'error');
      return;
    }
    setRotating(true);
    const { data, error } = await supabase.functions.invoke('vault-secrets', {
      body: { action: 'rotate_keys', reauth_password: rotatePassword },
    });
    setRotating(false);
    if (error || data?.error) {
      toast(data?.error || error?.message || 'Key rotation failed', 'error');
      return;
    }
    toast(`Re-encrypted ${data.rotated ?? 0} secret(s) under key v${data.key_version ?? keyVersion + 1}`, 'success');
    setRotateOpen(false);
    setRotatePassword('');
    void load();
  };

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.integrations')}</h1>
          <p className="qz-page-subtitle">
            All third-party API keys are encrypted with AES-256-GCM on the server and never returned to the browser.
          </p>
        </div>
        <button
          type="button"
          className="qz-btn qz-btn-secondary"
          disabled={!encryptionReady}
          onClick={() => {
            setRotateOpen(true);
            setRotatePassword('');
          }}
        >
          <IconRefresh size={16} /> Rotate Vault Keys (v{keyVersion})
        </button>
      </div>

      {!loading && !encryptionReady && (
        <div className="qz-callout qz-callout--warning">
          <strong>APP_ENCRYPTION_KEY is not configured</strong> in Supabase Edge Function secrets yet. Set it on the
          server before storing credentials.
        </div>
      )}

      {loading ? (
        <SkeletonList rows={3} />
      ) : (
        <div className="qz-grid-2">
          {PROVIDERS.map((p) => {
            const setting = settingsMap[p.key];
            const storedKeys = secretsMeta.filter((m) => m.provider === p.key);
            const configured = storedKeys.length > 0;
            const modeLabel = setting?.mode || (configured ? 'configured' : 'unconfigured');

            return (
              <div key={p.key} className="qz-card qz-stack-sm" style={{ justifyContent: 'space-between' }}>
                <div className="qz-stack-sm">
                  <div className="qz-row-between">
                    <div className="qz-row">
                      <IconKey size={18} color="var(--primary)" />
                      <strong style={{ fontSize: 15.5 }}>{p.name}</strong>
                    </div>
                    <StatusChip status={configured ? 'ACTIVE' : 'DRAFT'} />
                  </div>
                  <p className="qz-muted" style={{ margin: 0, fontSize: 13.5 }}>
                    {p.description}
                  </p>

                  {configured && (
                    <div className="qz-surface-muted qz-stack-sm" style={{ fontSize: 12.5 }}>
                      <div className="qz-row-between">
                        <span className="qz-muted">Mode</span>
                        <strong style={{ textTransform: 'uppercase' }}>{modeLabel}</strong>
                      </div>
                      {storedKeys.map((sk) => (
                        <div key={sk.key_name} className="qz-row-between">
                          <code style={{ fontFamily: 'var(--font-mono)' }}>{sk.key_name}</code>
                          <span className="tabular-nums">
                            <code>••••{sk.last4}</code> · v{sk.key_version}
                          </span>
                        </div>
                      ))}
                      {setting?.last_tested_at && (
                        <div className="qz-muted" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                          Last tested: {formatDateTime(setting.last_tested_at)} —{' '}
                          <span style={{ color: setting.last_test_status === 'ok' ? 'var(--success-text)' : 'var(--danger-text)' }}>
                            {setting.last_test_message || setting.last_test_status}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {p.webhookPath && publicAppUrl && (
                    <div className="qz-muted" style={{ fontSize: 12, wordBreak: 'break-all' }}>
                      Webhook URL: <code style={{ fontFamily: 'var(--font-mono)' }}>{publicAppUrl}{p.webhookPath}</code>
                    </div>
                  )}
                </div>

                <div className="qz-row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="qz-btn qz-btn-primary qz-btn-sm"
                    disabled={!encryptionReady}
                    onClick={() => openEditor(p)}
                  >
                    <IconShieldLock size={15} /> {configured ? 'Update Keys' : 'Configure'}
                  </button>
                  {configured && (
                    <>
                      <button
                        type="button"
                        className="qz-btn qz-btn-secondary qz-btn-sm"
                        disabled={testingKey === p.key}
                        onClick={() => void testConnection(p.key)}
                      >
                        <IconPlugConnected size={15} />
                        {testingKey === p.key ? 'Testing...' : 'Verify'}
                      </button>
                      <button
                        type="button"
                        className="qz-btn qz-btn-ghost qz-btn-sm"
                        onClick={() => {
                          setRemoveProviderKey(p.key);
                          setRemovePassword('');
                        }}
                      >
                        <IconTrash size={15} color="var(--danger)" /> Remove
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Save / Update Encrypted Secrets Modal */}
      <Modal
        open={Boolean(editingProvider)}
        title={editingProvider ? `Configure ${editingProvider.name}` : ''}
        onClose={() => setEditingProvider(null)}
      >
        {editingProvider && (
          <form className="qz-stack-sm" onSubmit={saveSecret}>
            {editingProvider.hasModeSelector && (
              <div className="qz-field">
                <label className="qz-label">Mode</label>
                <select
                  className="qz-select"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'test' | 'live')}
                >
                  <option value="test">Test Mode (requires rzp_test_ Key ID)</option>
                  <option value="live">Live Mode (requires rzp_live_ Key ID)</option>
                </select>
              </div>
            )}

            {editingProvider.fields.map((f) => (
              <div key={f.key_name} className="qz-field">
                <label className="qz-label">{f.label}</label>
                <input
                  type="password"
                  className="qz-input"
                  autoComplete="off"
                  value={fieldValues[f.key_name] ?? ''}
                  onChange={(e) => setFieldValues((prev) => ({ ...prev, [f.key_name]: e.target.value }))}
                  placeholder="Leave blank to keep unchanged"
                />
              </div>
            ))}

            <div className="qz-field" style={{ paddingTop: 6, borderTop: '1px solid var(--border)' }}>
              <label className="qz-label">{t('admin.reauthRequired')} *</label>
              <input
                type="password"
                required
                className="qz-input"
                autoComplete="current-password"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
              />
            </div>

            <div className="qz-row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
              <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setEditingProvider(null)}>
                {t('app.cancel')}
              </button>
              <button type="submit" className="qz-btn qz-btn-primary" disabled={saving}>
                <IconCheck size={15} /> {saving ? t('app.loading') : 'Encrypt & Save'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Remove Credentials Confirm Dialog (with required Super Admin password re-auth) */}
      <ConfirmDialog
        open={Boolean(removeProviderKey)}
        title="Remove stored credentials?"
        body="All encrypted credentials for this provider will be permanently deleted from the Credential Vault."
        danger
        confirmLabel="Remove Credentials"
        loading={removing}
        onCancel={() => setRemoveProviderKey(null)}
        onConfirm={() => void removeSecret()}
      >
        <div className="qz-field">
          <label className="qz-label">{t('admin.reauthRequired')} *</label>
          <input
            type="password"
            required
            className="qz-input"
            autoComplete="current-password"
            value={removePassword}
            onChange={(e) => setRemovePassword(e.target.value)}
          />
        </div>
      </ConfirmDialog>

      {/* Rotate Vault Keys Dialog */}
      <ConfirmDialog
        open={rotateOpen}
        title="Re-encrypt all stored secrets?"
        body="All vault secrets will be decrypted with APP_ENCRYPTION_KEY (or APP_ENCRYPTION_KEY_PREVIOUS) and re-encrypted under the current APP_ENCRYPTION_KEY."
        confirmLabel="Rotate Keys"
        loading={rotating}
        onCancel={() => setRotateOpen(false)}
        onConfirm={() => void rotateKeys()}
      >
        <div className="qz-field">
          <label className="qz-label">{t('admin.reauthRequired')} *</label>
          <input
            type="password"
            required
            className="qz-input"
            autoComplete="current-password"
            value={rotatePassword}
            onChange={(e) => setRotatePassword(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
