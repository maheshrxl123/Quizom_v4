import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { APP_CONFIG } from '@config/app.config';
import { useToast } from '@/components/ui';

export default function SettingsPage() {
  const { refreshConfig } = useAuth();
  const { t } = useI18n();
  const { toast } = useToast();
  const [profileForm, setProfileForm] = useState({
    name: 'Quizom',
    tagline_en: '',
    tagline_hi: '',
    support_email: '',
    logo_url: '',
  });
  const [announcement, setAnnouncement] = useState({
    enabled: false,
    text_en: '',
    text_hi: '',
    tone: 'info',
  });
  const [legalTerms, setLegalTerms] = useState({
    title_en: 'Terms of Service',
    title_hi: 'सेवा की शर्तें',
    body_en: '',
    body_hi: '',
  });
  const [legalPrivacy, setLegalPrivacy] = useState({
    title_en: 'Privacy Policy',
    title_hi: 'गोपनीयता नीति',
    body_en: '',
    body_hi: '',
  });
  const [legalContact, setLegalContact] = useState({
    title_en: 'Contact Us',
    title_hi: 'संपर्क करें',
    body_en: '',
    body_hi: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('settings')
      .select('key, value')
      .in('key', ['platform.profile', 'platform.announcement', 'legal.terms', 'legal.privacy', 'legal.contact'])
      .then(({ data }) => {
        for (const row of data ?? []) {
          const val = (row.value ?? {}) as Record<string, unknown>;
          if (row.key === 'platform.profile') setProfileForm((p) => ({ ...p, ...val }));
          if (row.key === 'platform.announcement') setAnnouncement((a) => ({ ...a, ...val }));
          if (row.key === 'legal.terms') setLegalTerms((l) => ({ ...l, ...val }));
          if (row.key === 'legal.privacy') setLegalPrivacy((l) => ({ ...l, ...val }));
          if (row.key === 'legal.contact') setLegalContact((l) => ({ ...l, ...val }));
        }
      });
  }, []);

  const saveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const updates = [
      { key: 'platform.profile', value: profileForm, is_public: true },
      { key: 'platform.announcement', value: announcement, is_public: true },
      { key: 'legal.terms', value: legalTerms, is_public: true },
      { key: 'legal.privacy', value: legalPrivacy, is_public: true },
      { key: 'legal.contact', value: legalContact, is_public: true },
    ];
    for (const u of updates) {
      const { error } = await supabase.from('settings').upsert(u as never, { onConflict: 'key' });
      if (error) {
        toast(error.message, 'error');
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    await refreshConfig();
    toast(t('app.saved'), 'success');
  };

  return (
    <form className="qz-stack" onSubmit={saveAll}>
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.settings')}</h1>
          <p className="qz-page-subtitle">Branding, support contact, announcement banner, and legal policies</p>
        </div>
        <button type="submit" className="qz-btn qz-btn-primary" disabled={saving}>
          {saving ? t('app.loading') : t('app.save')}
        </button>
      </div>

      {/* Platform Profile */}
      <div className="qz-card qz-stack-sm">
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          Platform Profile
        </h2>
        <div className="qz-grid-2">
          <div className="qz-field">
            <label className="qz-label">Platform Name</label>
            <input
              className="qz-input"
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Support Email</label>
            <input
              type="email"
              className="qz-input"
              placeholder="support@yourdomain.com"
              value={profileForm.support_email}
              onChange={(e) => setProfileForm({ ...profileForm, support_email: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Tagline (English)</label>
            <input
              className="qz-input"
              value={profileForm.tagline_en}
              onChange={(e) => setProfileForm({ ...profileForm, tagline_en: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Tagline (Hindi)</label>
            <input
              className="qz-input"
              value={profileForm.tagline_hi}
              onChange={(e) => setProfileForm({ ...profileForm, tagline_hi: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* Announcement Banner */}
      <div className="qz-card qz-stack-sm">
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          Global Announcement Banner
        </h2>
        <label className="qz-row" style={{ gap: 8, cursor: 'pointer', fontSize: 14 }}>
          <input
            type="checkbox"
            checked={announcement.enabled}
            onChange={(e) => setAnnouncement({ ...announcement, enabled: e.target.checked })}
          />
          Show announcement banner across student app
        </label>
        <div className="qz-grid-2">
          <div className="qz-field">
            <label className="qz-label">Message (English)</label>
            <input
              className="qz-input"
              value={announcement.text_en}
              onChange={(e) => setAnnouncement({ ...announcement, text_en: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Message (Hindi)</label>
            <input
              className="qz-input"
              value={announcement.text_hi}
              onChange={(e) => setAnnouncement({ ...announcement, text_hi: e.target.value })}
            />
          </div>
        </div>
        <div className="qz-field" style={{ maxWidth: 240 }}>
          <label className="qz-label">Banner Tone</label>
          <select
            className="qz-select"
            value={announcement.tone}
            onChange={(e) => setAnnouncement({ ...announcement, tone: e.target.value })}
          >
            <option value="info">Info (Blue)</option>
            <option value="success">Success (Green)</option>
            <option value="warning">Warning (Amber)</option>
            <option value="danger">Alert (Red)</option>
          </select>
        </div>
      </div>

      {/* Legal Policies */}
      <div className="qz-card qz-stack-sm">
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          Legal &amp; Contact Pages
        </h2>
        <div className="qz-grid-2">
          <div className="qz-field">
            <label className="qz-label">Privacy Policy (English)</label>
            <textarea
              className="qz-textarea"
              value={legalPrivacy.body_en}
              onChange={(e) => setLegalPrivacy({ ...legalPrivacy, body_en: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Privacy Policy (Hindi)</label>
            <textarea
              className="qz-textarea"
              value={legalPrivacy.body_hi}
              onChange={(e) => setLegalPrivacy({ ...legalPrivacy, body_hi: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Terms of Service (English)</label>
            <textarea
              className="qz-textarea"
              value={legalTerms.body_en}
              onChange={(e) => setLegalTerms({ ...legalTerms, body_en: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Terms of Service (Hindi)</label>
            <textarea
              className="qz-textarea"
              value={legalTerms.body_hi}
              onChange={(e) => setLegalTerms({ ...legalTerms, body_hi: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Contact Info (English)</label>
            <textarea
              className="qz-textarea"
              value={legalContact.body_en}
              onChange={(e) => setLegalContact({ ...legalContact, body_en: e.target.value })}
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Contact Info (Hindi)</label>
            <textarea
              className="qz-textarea"
              value={legalContact.body_hi}
              onChange={(e) => setLegalContact({ ...legalContact, body_hi: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* About Platform (PRD 18.19) */}
      <div className="qz-card qz-stack-sm">
        <h2 className="qz-section-title" style={{ marginBottom: 4 }}>
          About
        </h2>
        <div className="qz-meta-row tabular-nums">
          <span>{APP_CONFIG.appName}</span>
          <span className="qz-meta-sep">·</span>
          <span>
            {APP_CONFIG.phase} (v{APP_CONFIG.version})
          </span>
          <span className="qz-meta-sep">·</span>
          <span>Origin: {window.location.origin}</span>
        </div>
      </div>
    </form>
  );
}
