import React, { useEffect, useState } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { ConfirmDialog, StatusChip, useToast } from '@/components/ui';

export default function MaintenancePage() {
  const { publicSettings, refreshConfig } = useAuth();
  const { t } = useI18n();
  const { toast } = useToast();

  const [enabled, setEnabled] = useState(Boolean(publicSettings.maintenance?.enabled));
  const [msgEn, setMsgEn] = useState(publicSettings.maintenance?.message_en ?? '');
  const [msgHi, setMsgHi] = useState(publicSettings.maintenance?.message_hi ?? '');
  const [confirmEnableOpen, setConfirmEnableOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync local state when publicSettings refreshes
  useEffect(() => {
    setEnabled(Boolean(publicSettings.maintenance?.enabled));
    setMsgEn(publicSettings.maintenance?.message_en ?? '');
    setMsgHi(publicSettings.maintenance?.message_hi ?? '');
  }, [publicSettings.maintenance]);

  const persistMaintenance = async () => {
    setSaving(true);
    const { error } = await supabase.from('settings').upsert(
      {
        key: 'platform.maintenance',
        value: { enabled, message_en: msgEn.trim(), message_hi: msgHi.trim() },
        is_public: true,
      } as never,
      { onConflict: 'key' },
    );
    setSaving(false);
    setConfirmEnableOpen(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshConfig();
    toast(enabled ? 'Maintenance mode enabled' : 'Maintenance mode disabled', 'success');
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (enabled && !publicSettings.maintenance?.enabled) {
      setConfirmEnableOpen(true);
      return;
    }
    void persistMaintenance();
  };

  return (
    <form className="qz-container--narrow qz-stack" onSubmit={onSubmit}>
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.maintenance')}</h1>
          <p className="qz-page-subtitle">Temporarily pause student access while Super Admin retains full control</p>
        </div>
        <StatusChip status={publicSettings.maintenance?.enabled ? 'SUSPENDED' : 'ACTIVE'} />
      </div>

      <div className="qz-card qz-stack-sm">
        <label className="qz-row" style={{ gap: 10, cursor: 'pointer', fontWeight: 500 }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Enable Maintenance Mode (students see maintenance screen; admins retain access)
        </label>

        {enabled && (
          <div className="qz-callout qz-callout--warning qz-row">
            <IconAlertTriangle size={18} />
            <span>When enabled, all student routes show the maintenance notice below.</span>
          </div>
        )}

        <div className="qz-field">
          <label className="qz-label">Maintenance Notice (English)</label>
          <textarea
            className="qz-textarea"
            value={msgEn}
            onChange={(e) => setMsgEn(e.target.value)}
            placeholder="We are upgrading Quizom and will be back shortly."
          />
        </div>
        <div className="qz-field">
          <label className="qz-label">Maintenance Notice (Hindi)</label>
          <textarea
            className="qz-textarea"
            value={msgHi}
            onChange={(e) => setMsgHi(e.target.value)}
            placeholder="हम क्विज़ोम का रखरखाव कर रहे हैं और शीघ्र वापस आएँगे।"
          />
        </div>
        <div>
          <button type="submit" className="qz-btn qz-btn-primary" disabled={saving}>
            {saving ? t('app.loading') : t('app.save')}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmEnableOpen}
        title="Enable Maintenance Mode now?"
        body="Non-admin users will immediately be redirected to the Maintenance screen until you turn it back off."
        danger
        confirmLabel="Enable Maintenance Mode"
        loading={saving}
        onCancel={() => setConfirmEnableOpen(false)}
        onConfirm={() => void persistMaintenance()}
      />
    </form>
  );
}
