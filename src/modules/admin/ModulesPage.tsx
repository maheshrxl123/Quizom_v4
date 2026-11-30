import { useMemo, useState } from 'react';
import { IconLock, IconSearch, IconToggleLeft, IconToggleRight } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { MODULE_REGISTRY, type ModuleRegistryItem } from '@config/modules.config';
import { ConfirmDialog, StatusChip, useToast } from '@/components/ui';

export default function ModulesPage() {
  const { modules, refreshConfig } = useAuth();
  const { t, pick } = useI18n();
  const { toast } = useToast();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  // Dependency confirmation prompt (PRD 4.2)
  const [depPrompt, setDepPrompt] = useState<{
    mod: ModuleRegistryItem;
    targetEnabled: boolean;
    missingDeps: ModuleRegistryItem[];
    blockingDependents: ModuleRegistryItem[];
  } | null>(null);

  const byKey = useMemo(() => new Map(MODULE_REGISTRY.map((m) => [m.key, m])), []);

  const executeToggle = async (modKey: string, enabled: boolean, enableDeps: boolean) => {
    setBusyKey(modKey);
    const { error } = await supabase.rpc('toggle_module_state', {
      p_key: modKey,
      p_enabled: enabled,
      p_enable_deps: enableDeps,
    });
    setBusyKey(null);
    setDepPrompt(null);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshConfig();
    toast(`${modKey} ${enabled ? 'enabled' : 'disabled'}`, 'success');
  };

  const handleToggleClick = (mod: ModuleRegistryItem) => {
    if (!mod.switchable) return;
    const currentlyEnabled = modules[mod.key]?.is_enabled ?? mod.defaultEnabled;
    const targetEnabled = !currentlyEnabled;

    if (targetEnabled) {
      const missingDeps = mod.dependsOn
        .filter((d) => !(modules[d]?.is_enabled ?? false))
        .map((d) => byKey.get(d))
        .filter((x): x is ModuleRegistryItem => Boolean(x));

      if (missingDeps.length > 0) {
        setDepPrompt({ mod, targetEnabled: true, missingDeps, blockingDependents: [] });
        return;
      }
    } else {
      const blockingDependents = MODULE_REGISTRY.filter(
        (m) => m.dependsOn.includes(mod.key) && (modules[m.key]?.is_enabled ?? m.defaultEnabled),
      );
      if (blockingDependents.length > 0) {
        setDepPrompt({ mod, targetEnabled: false, missingDeps: [], blockingDependents });
        return;
      }
    }

    void executeToggle(mod.key, targetEnabled, false);
  };

  const categories = useMemo(() => Array.from(new Set(MODULE_REGISTRY.map((m) => m.category))), []);

  const filtered = MODULE_REGISTRY.filter((m) => {
    if (categoryFilter && m.category !== categoryFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.nameHi.toLowerCase().includes(q) ||
      m.key.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.phase.toLowerCase().includes(q)
    );
  });

  const visibleCategories = Array.from(new Set(filtered.map((m) => m.category)));

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.modules')}</h1>
          <p className="qz-page-subtitle">
            Turn features on or off safely. Existing user data is always preserved when a module is turned off.
          </p>
        </div>
      </div>

      {/* Search & Category Filter (PRD 9.6) */}
      <div className="qz-row-between">
        <div className="qz-row">
          <button
            type="button"
            className={`qz-btn qz-btn-sm ${categoryFilter === '' ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
            onClick={() => setCategoryFilter('')}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`qz-btn qz-btn-sm ${categoryFilter === cat ? 'qz-btn-primary' : 'qz-btn-secondary'}`}
              style={{ textTransform: 'capitalize' }}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="qz-input-group" style={{ maxWidth: 280, width: '100%' }}>
          <input
            className="qz-input"
            placeholder="Search modules & features..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search modules"
          />
          <span className="qz-input-addon-btn" style={{ pointerEvents: 'none' }}>
            <IconSearch size={16} />
          </span>
        </div>
      </div>

      {visibleCategories.map((cat) => (
        <div key={cat} className="qz-stack-sm">
          <h2 className="qz-section-title" style={{ marginBottom: 4, textTransform: 'capitalize' }}>
            {cat}
          </h2>
          <div className="qz-stack-sm">
            {filtered
              .filter((m) => m.category === cat)
              .map((mod) => {
                const enabled = modules[mod.key]?.is_enabled ?? mod.defaultEnabled;
                return (
                  <div key={mod.key} className="qz-card-tight qz-row-between">
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div className="qz-row" style={{ gap: 8 }}>
                        <strong style={{ fontSize: 15 }}>{pick(mod.name, mod.nameHi)}</strong>
                        <StatusChip status={enabled ? 'ACTIVE' : 'DRAFT'} />
                        {!mod.switchable && (
                          <span
                            className="qz-muted"
                            style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <IconLock size={13} /> Always On
                          </span>
                        )}
                      </div>
                      <div className="qz-meta-row" style={{ fontSize: 12.5, marginTop: 3 }}>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{mod.key}</span>
                        <span className="qz-meta-sep">·</span>
                        <span>Phase {mod.phase}</span>
                        <span className="qz-meta-sep">·</span>
                        <span style={{ textTransform: 'capitalize' }}>{mod.level}</span>
                        {mod.dependsOn.length > 0 && (
                          <>
                            <span className="qz-meta-sep">·</span>
                            <span>Requires: {mod.dependsOn.join(', ')}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {mod.switchable && (
                      <button
                        type="button"
                        className={`qz-btn qz-btn-sm ${enabled ? 'qz-btn-secondary' : 'qz-btn-primary'}`}
                        disabled={busyKey === mod.key}
                        onClick={() => handleToggleClick(mod)}
                      >
                        {enabled ? <IconToggleRight size={17} /> : <IconToggleLeft size={17} />}
                        {enabled ? 'Turn Off' : 'Turn On'}
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      ))}

      {/* Dependency Prompt Modal (PRD 4.2) */}
      <ConfirmDialog
        open={Boolean(depPrompt)}
        title={
          depPrompt?.targetEnabled
            ? `Enable "${pick(depPrompt.mod.name, depPrompt.mod.nameHi)}" with required modules?`
            : `Cannot turn off "${depPrompt ? pick(depPrompt.mod.name, depPrompt.mod.nameHi) : ''}" yet`
        }
        body={
          depPrompt?.targetEnabled
            ? `Enabling ${pick(depPrompt.mod.name, depPrompt.mod.nameHi)} also requires turning on: ${depPrompt.missingDeps
                .map((d) => pick(d.name, d.nameHi))
                .join(', ')}.`
            : `Other enabled modules depend on ${depPrompt ? pick(depPrompt.mod.name, depPrompt.mod.nameHi) : ''}: ${depPrompt?.blockingDependents
                .map((d) => pick(d.name, d.nameHi))
                .join(', ')}. Please turn those off first.`
        }
        confirmLabel={depPrompt?.targetEnabled ? 'Enable All Required' : 'Understood'}
        loading={Boolean(depPrompt && busyKey === depPrompt.mod.key)}
        onCancel={() => setDepPrompt(null)}
        onConfirm={() => {
          if (!depPrompt) return;
          if (depPrompt.targetEnabled) {
            void executeToggle(depPrompt.mod.key, true, true);
          } else {
            setDepPrompt(null);
          }
        }}
      />
    </div>
  );
}
