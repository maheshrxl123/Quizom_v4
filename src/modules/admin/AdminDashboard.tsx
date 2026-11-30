import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconArrowRight,
  IconCheck,
  IconCircle,
} from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { ErrorState, SkeletonList } from '@/components/ui';
import { formatDateTime } from '@/core/format';

interface DashboardSummary {
  students_count: number;
  attempts_today: number;
  exams_count: number;
  tests_published: number;
  questions: { draft: number; review: number; published: number };
  checklist: {
    platform_profile?: boolean;
    exam_pack_installed?: boolean;
    questions_added?: boolean;
    test_published?: boolean;
    reviewer_invited?: boolean;
  };
  recent_audit?: Array<{
    id: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    actor_role: string | null;
    created_at: string;
  }>;
}

export default function AdminDashboard() {
  const { t } = useI18n();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    const { data, error } = await supabase.rpc('get_admin_dashboard_summary');
    if (error) {
      setErr(error.message);
    } else {
      setSummary(data as unknown as DashboardSummary);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <SkeletonList rows={4} />;
  if (err || !summary) return <ErrorState message={err || 'Failed to load dashboard'} onRetry={() => void load()} />;

  const checklistItems = [
    {
      key: 'platform_profile',
      label: 'Complete platform profile & support email',
      done: Boolean(summary.checklist?.platform_profile),
      to: '/admin/settings',
    },
    {
      key: 'exam_pack_installed',
      label: 'Install at least one Exam Pack',
      done: Boolean(summary.checklist?.exam_pack_installed),
      to: '/admin/exam-packs',
    },
    {
      key: 'questions_added',
      label: 'Add & review first published questions',
      done: Boolean(summary.checklist?.questions_added),
      to: '/admin/questions',
    },
    {
      key: 'test_published',
      label: 'Build and publish your first CBT mock test',
      done: Boolean(summary.checklist?.test_published),
      to: '/admin/tests',
    },
    {
      key: 'reviewer_invited',
      label: 'Invite a delegated admin or content reviewer (optional)',
      done: Boolean(summary.checklist?.reviewer_invited),
      to: '/admin/admins',
    },
    {
      key: 'integrations',
      label: 'Configure Credential Vault & integrations (optional)',
      done: false,
      optional: true,
      to: '/admin/integrations',
    },
  ];

  const completedCore = checklistItems.filter((c) => !c.optional && c.done).length;
  const totalCore = checklistItems.filter((c) => !c.optional).length;

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.dashboard')}</h1>
          <p className="qz-page-subtitle">Live platform health, content pipeline, and setup status</p>
        </div>
      </div>

      {/* Primary Metrics Band */}
      <div className="qz-kpi-band qz-kpi-band--4">
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">{t('admin.students')}</div>
          <div className="qz-kpi-value">{summary.students_count ?? 0}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Attempts Today</div>
          <div className="qz-kpi-value">{summary.attempts_today ?? 0}</div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Published Questions</div>
          <div className="qz-kpi-value">{summary.questions?.published ?? 0}</div>
          <div className="qz-muted tabular-nums" style={{ fontSize: 12, marginTop: 2 }}>
            {summary.questions?.draft ?? 0} draft · {summary.questions?.review ?? 0} in review
          </div>
        </div>
        <div className="qz-kpi-cell">
          <div className="qz-kpi-label">Published Tests</div>
          <div className="qz-kpi-value">{summary.tests_published ?? 0}</div>
          <div className="qz-muted tabular-nums" style={{ fontSize: 12, marginTop: 2 }}>
            {summary.exams_count ?? 0} active exams
          </div>
        </div>
      </div>

      <div className="qz-grid-2">
        {/* Actionable Platform Setup Checklist (PRD 9.13) */}
        <div className="qz-card qz-stack-sm">
          <div className="qz-row-between">
            <h2 className="qz-section-title" style={{ marginBottom: 0 }}>
              {t('admin.setupChecklist')}
            </h2>
            <span className="qz-muted tabular-nums" style={{ fontSize: 12.5, fontWeight: 600 }}>
              {completedCore} / {totalCore}
            </span>
          </div>
          <div className="qz-stack-sm">
            {checklistItems.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                className="qz-surface-muted qz-row-between"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <div className="qz-row" style={{ gap: 10 }}>
                  {item.done ? (
                    <IconCheck size={18} color="var(--success-text)" />
                  ) : (
                    <IconCircle size={18} color="var(--border-strong)" />
                  )}
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: item.done ? 400 : 500,
                      color: item.done ? 'var(--text-muted)' : 'var(--text-primary)',
                    }}
                  >
                    {item.label}
                  </span>
                </div>
                <IconArrowRight size={15} color="var(--text-muted)" />
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Audit Activity */}
        <div className="qz-card qz-stack-sm">
          <div className="qz-row-between">
            <h2 className="qz-section-title" style={{ marginBottom: 0 }}>
              Recent Activity
            </h2>
            <Link to="/admin/audit" className="qz-btn qz-btn-ghost qz-btn-sm">
              {t('admin.auditLog')} <IconArrowRight size={14} />
            </Link>
          </div>
          {!summary.recent_audit || summary.recent_audit.length === 0 ? (
            <p className="qz-muted" style={{ margin: 0 }}>
              Administrative actions will appear here automatically.
            </p>
          ) : (
            <div className="qz-stack-sm">
              {summary.recent_audit.slice(0, 7).map((entry) => (
                <div
                  key={entry.id}
                  className="qz-row-between"
                  style={{ paddingBottom: 8, borderBottom: '1px solid var(--border)', fontSize: 13 }}
                >
                  <div style={{ minWidth: 0 }}>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{entry.action}</code>
                    <div className="qz-muted" style={{ fontSize: 12 }}>
                      {entry.target_type || 'system'} · {entry.actor_role || 'user'}
                    </div>
                  </div>
                  <span className="qz-muted tabular-nums" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                    {formatDateTime(entry.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
