import { useEffect, useState, useCallback } from 'react';
import { IconChecklist, IconPackage, IconHelpCircle, IconClipboardCheck, IconUsers } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState } from '@/components/ui';
import { runHook } from '@/core/hooksApi';

interface DashboardSummary {
  students_count: number;
  attempts_today: number;
  questions: { draft: number; review: number; published: number };
  tests_published: number;
  exams_count: number;
  checklist: {
    platform_profile: boolean;
    exam_pack_installed: boolean;
    questions_added: boolean;
    test_published: boolean;
    reviewer_invited: boolean;
  };
  recent_audit: unknown[];
}

interface ChecklistItem {
  key: string;
  label: string;
  done: boolean;
}

export function AdminDashboard() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_admin_dashboard_summary');
      if (rpcErr) throw rpcErr;
      const s = data as unknown as DashboardSummary;
      setSummary(s);

      setChecklist([
        { key: 'categories', label: t('admin.checklistCategories'), done: s.checklist?.exam_pack_installed ?? false },
        { key: 'exams',      label: t('admin.checklistExams'),      done: s.exams_count > 0 },
        { key: 'questions',  label: t('admin.checklistQuestions'),  done: s.checklist?.questions_added ?? false },
        { key: 'tests',      label: t('admin.checklistTests'),      done: s.checklist?.test_published ?? false },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <SkeletonList count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!summary) return <EmptyState title={t('admin.dashboard')} />;

  const stats = [
    { label: t('admin.students'), value: summary.students_count, icon: IconUsers },
    { label: t('admin.questions'), value: `${summary.questions?.published ?? 0}/${(summary.questions?.draft ?? 0) + (summary.questions?.review ?? 0) + (summary.questions?.published ?? 0)}`, icon: IconHelpCircle },
    { label: t('admin.tests'), value: summary.tests_published, icon: IconClipboardCheck },
    { label: t('admin.examPacks'), value: summary.exams_count, icon: IconPackage },
  ];

  const hookNodes = runHook('extendAdminDashboard', { role: profile?.role_key ?? '' });

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.dashboard')}</h2>

      {/* Setup Checklist */}
      {checklist.some((c) => !c.done) && (
        <div className="qz-card qz-stack">
          <div className="qz-row">
            <IconChecklist size={20} aria-hidden="true" />
            <strong>{t('admin.setupChecklist')}</strong>
          </div>
          <div className="qz-stack" style={{ gap: 8 }}>
            {checklist.map((item) => (
              <label key={item.key} className="qz-row" style={{ gap: 8, opacity: item.done ? 0.5 : 1 }}>
                <input type="checkbox" checked={item.done} readOnly />
                <span style={{ textDecoration: item.done ? 'line-through' : 'none' }}>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="qz-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="qz-card qz-stack" style={{ alignItems: 'center', textAlign: 'center' }}>
              <Icon size={24} color="var(--primary)" aria-hidden="true" />
              <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700 }}>{s.value}</div>
              <div className="qz-muted">{s.label}</div>
            </div>
          );
        })}
      </div>

      {hookNodes}
    </div>
  );
}
