import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { SkeletonList, ErrorState, useToast } from '@/components/ui';

const SETTING_KEYS = [
  { key: 'platform.profile', label: 'Platform Profile', fields: ['name', 'tagline_en', 'tagline_hi', 'support_email', 'logo_url'] },
  { key: 'platform.announcement', label: 'Announcement Banner', fields: ['enabled', 'text_en', 'text_hi', 'tone'] },
  { key: 'legal.terms', label: 'Terms of Service', fields: ['title_en', 'title_hi', 'body_en', 'body_hi'] },
  { key: 'legal.privacy', label: 'Privacy Policy', fields: ['title_en', 'title_hi', 'body_en', 'body_hi'] },
  { key: 'legal.contact', label: 'Contact Us', fields: ['title_en', 'title_hi', 'body_en', 'body_hi'] },
];

export function SettingsPage() {
  const { refreshConfig } = useAuth();
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [forms, setForms] = useState<Record<string, Record<string, string>>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data, error: e } = await supabase.from('settings').select('key, value, is_public').eq('is_public', true);
      if (e) throw e;
      const f: Record<string, Record<string, string>> = {};
      for (const sk of SETTING_KEYS) {
        const existing = (data ?? []).find((s) => s.key === sk.key);
        const vals: Record<string, string> = {};
        for (const field of sk.fields) {
          vals[field] = existing ? String((existing.value as Record<string, unknown>)?.[field] ?? '') : '';
        }
        f[sk.key] = vals;
      }
      setForms(f);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async (settingKey: string) => {
    setSaving(settingKey);
    try {
      const val = { ...forms[settingKey] };
      // Convert "enabled" and "true"/"false" strings to booleans
      if ('enabled' in val) {
        (val as Record<string, unknown>).enabled = val.enabled === 'true';
      }
      const { error: e } = await supabase.from('settings').upsert({ key: settingKey, value: val, is_public: true }, { onConflict: 'key' });
      if (e) throw e;
      pushToast(`${settingKey} saved`, 'success');
      void refreshConfig();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally { setSaving(null); }
  };

  if (loading) return <SkeletonList count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.settings')}</h2>
      <p className="qz-muted">Configure platform-wide settings. These are visible to all users.</p>

      {SETTING_KEYS.map((sk) => (
        <div key={sk.key} className="qz-card qz-stack">
          <strong>{sk.label}</strong>
          {sk.fields.map((field) => {
            const val = forms[sk.key]?.[field] ?? '';
            const isLong = field.startsWith('body_');
            const isBool = field === 'enabled';
            return (
              <div key={field} className="qz-field">
                <label className="qz-label">{field}</label>
                {isBool ? (
                  <select className="qz-input" value={val} onChange={(e) => setForms({ ...forms, [sk.key]: { ...forms[sk.key], [field]: e.target.value } })}>
                    <option value="false">Disabled</option>
                    <option value="true">Enabled</option>
                  </select>
                ) : isLong ? (
                  <textarea className="qz-input" rows={4} value={val} onChange={(e) => setForms({ ...forms, [sk.key]: { ...forms[sk.key], [field]: e.target.value } })} />
                ) : (
                  <input className="qz-input" value={val} onChange={(e) => setForms({ ...forms, [sk.key]: { ...forms[sk.key], [field]: e.target.value } })} />
                )}
              </div>
            );
          })}
          <div style={{ textAlign: 'right' }}>
            <button className="qz-btn qz-btn-primary qz-btn-sm" disabled={saving === sk.key} onClick={() => void save(sk.key)}>
              {saving === sk.key ? 'Saving…' : t('app.save')}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
