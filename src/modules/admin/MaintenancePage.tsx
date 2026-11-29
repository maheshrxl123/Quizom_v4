import { useState } from 'react';
import { IconTools } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { useToast, StatusChip } from '@/components/ui';

export function MaintenancePage() {
  const { publicSettings, refreshConfig } = useAuth();
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [enabled, setEnabled] = useState(publicSettings.maintenance.enabled);
  const [messageEn, setMessageEn] = useState(publicSettings.maintenance.message_en);
  const [messageHi, setMessageHi] = useState(publicSettings.maintenance.message_hi);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const { error: e } = await supabase.from('settings').upsert(
        { key: 'platform.maintenance', value: { enabled, message_en: messageEn, message_hi: messageHi }, is_public: true },
        { onConflict: 'key' },
      );
      if (e) throw e;
      pushToast(enabled ? 'Maintenance mode ON' : 'Maintenance mode OFF', 'success');
      void refreshConfig();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="qz-container qz-stack" style={{ maxWidth: 600 }}>
      <h2>{t('admin.maintenance')}</h2>

      <div className="qz-card qz-stack">
        <div className="qz-row" style={{ justifyContent: 'space-between' }}>
          <div className="qz-row" style={{ gap: 8 }}>
            <IconTools size={20} color={enabled ? 'var(--warning)' : 'var(--muted)'} />
            <strong>Maintenance Mode</strong>
          </div>
          <StatusChip label={enabled ? 'ON' : 'OFF'} tone={enabled ? 'warning' : 'success'} />
        </div>

        <label className="qz-row" style={{ gap: 8 }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Enable maintenance mode (blocks all non-admin students)
        </label>

        <div className="qz-field">
          <label className="qz-label">Message (EN)</label>
          <textarea className="qz-input" rows={2} value={messageEn} onChange={(e) => setMessageEn(e.target.value)} />
        </div>
        <div className="qz-field">
          <label className="qz-label">Message (HI)</label>
          <textarea className="qz-input" rows={2} value={messageHi} onChange={(e) => setMessageHi(e.target.value)} />
        </div>

        <div style={{ textAlign: 'right' }}>
          <button className="qz-btn qz-btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : t('app.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
