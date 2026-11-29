import { useEffect, useState, useCallback } from 'react';
import { IconToggleLeft, IconToggleRight, IconAlertTriangle } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { SkeletonList, ErrorState, useToast } from '@/components/ui';
import { MODULE_REGISTRY, type ModuleRegistryItem } from '@config/modules.config';

interface ModuleState { key: string; is_enabled: boolean; }

export function ModulesPage() {
  const { refreshConfig } = useAuth();
  const { t } = useI18n();
  const { pushToast } = useToast();
  const [states, setStates] = useState<ModuleState[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data, error: e } = await supabase.from('modules_state').select('key, is_enabled');
      if (e) throw e;
      setStates(data ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggle = async (key: string, enabled: boolean) => {
    setToggling(key);
    try {
      const { error: e } = await supabase.rpc('toggle_module_state', { p_key: key, p_enabled: !enabled, p_enable_deps: false });
      if (e) throw e;
      pushToast(`${key} ${!enabled ? 'enabled' : 'disabled'}`, 'success');
      void load();
      void refreshConfig();
    } catch (err: unknown) {
      pushToast(err instanceof Error ? err.message : 'Toggle failed', 'error');
    } finally { setToggling(null); }
  };

  if (loading) return <SkeletonList count={6} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const stateMap = new Map(states.map((s) => [s.key, s.is_enabled]));

  const grouped = MODULE_REGISTRY.reduce<Record<string, ModuleRegistryItem[]>>((acc, m) => {
    const cat = m.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(m);
    return acc;
  }, {});

  return (
    <div className="qz-container qz-stack">
      <h2>{t('admin.modules')}</h2>
      <p className="qz-muted">Enable or disable platform modules. Some modules have dependencies that must be enabled first.</p>

      {Object.entries(grouped).map(([cat, mods]) => (
        <div key={cat} className="qz-stack">
          <h3 style={{ textTransform: 'capitalize' }}>{cat}</h3>
          <div className="qz-stack" style={{ gap: 8 }}>
            {mods.map((mod) => {
              const enabled = stateMap.get(mod.key) ?? mod.defaultEnabled;
              const deps = mod.dependsOn.filter((d) => !(stateMap.get(d) ?? MODULE_REGISTRY.find((m) => m.key === d)?.defaultEnabled));
              return (
                <div key={mod.key} className="qz-card qz-row" style={{ justifyContent: 'space-between' }}>
                  <div className="qz-stack" style={{ gap: 2, flex: 1 }}>
                    <div className="qz-row" style={{ gap: 8 }}>
                      <strong>{mod.name}</strong>
                      <span className="qz-muted" style={{ fontSize: 'var(--text-xs)' }}>{mod.nameHi}</span>
                      <span className="qz-muted" style={{ fontSize: 'var(--text-xs)' }}>P{mod.phase.replace('P', '')}</span>
                    </div>
                    {deps.length > 0 && (
                      <div className="qz-row" style={{ gap: 4, color: 'var(--warning)' }}>
                        <IconAlertTriangle size={14} /> <span style={{ fontSize: 'var(--text-xs)' }}>Requires: {deps.join(', ')}</span>
                      </div>
                    )}
                  </div>
                  {mod.switchable ? (
                    <button
                      className="qz-btn qz-btn-ghost"
                      disabled={toggling === mod.key || deps.length > 0}
                      onClick={() => void toggle(mod.key, enabled)}
                      aria-label={`Toggle ${mod.key}`}
                    >
                      {enabled ? <IconToggleRight size={28} color="var(--success)" /> : <IconToggleLeft size={28} color="var(--muted)" />}
                    </button>
                  ) : (
                    <span className="qz-muted" style={{ fontSize: 'var(--text-xs)' }}>Always on</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
