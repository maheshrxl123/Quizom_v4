import { useEffect, useState, useCallback } from 'react';
import { IconPlus, IconTrash, IconEdit } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/app/AuthContext';
import { useI18n } from '@/i18n';
import { EmptyState, SkeletonList, ErrorState, ConfirmDialog, useToast } from '@/components/ui';

interface CategoryRow { id: string; key: string; name_en: string; name_hi: string; sort_order: number; }
interface SubcategoryRow { id: string; key: string; name_en: string; name_hi: string; category_id: string; sort_order: number; }

export function TaxonomyPage() {
  const { hasScope, isSuperAdmin } = useAuth();
  const { t, pick } = useI18n();
  const { pushToast } = useToast();
  const canEdit = isSuperAdmin || hasScope('content');

  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [subcategories, setSubcategories] = useState<SubcategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  // Form
  const [showCatForm, setShowCatForm] = useState(false);
  const [editCat, setEditCat] = useState<CategoryRow | null>(null);
  const [catForm, setCatForm] = useState({ key: '', name_en: '', name_hi: '', sort_order: 0 });

  const [showSubForm, setShowSubForm] = useState(false);
  const [editSub, setEditSub] = useState<SubcategoryRow | null>(null);
  const [subForm, setSubForm] = useState({ key: '', name_en: '', name_hi: '', sort_order: 0 });

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'category' | 'subcategory'; id: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [{ data: cats, error: ce }, { data: subs, error: se }] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('subcategories').select('*').order('sort_order'),
      ]);
      if (ce) throw ce; if (se) throw se;
      setCategories(cats ?? []);
      setSubcategories(subs ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveCat = async () => {
    const payload = { key: catForm.key, name_en: catForm.name_en, name_hi: catForm.name_hi, sort_order: catForm.sort_order };
    if (editCat) {
      const { error: e } = await supabase.from('categories').update(payload).eq('id', editCat.id);
      if (e) { pushToast(e.message, 'error'); return; }
    } else {
      const { error: e } = await supabase.from('categories').insert(payload);
      if (e) { pushToast(e.message, 'error'); return; }
    }
    setShowCatForm(false); setEditCat(null);
    pushToast(t('app.saved'), 'success');
    void load();
  };

  const saveSub = async () => {
    if (!selectedCat) return;
    const payload = { key: subForm.key, name_en: subForm.name_en, name_hi: subForm.name_hi, sort_order: subForm.sort_order, category_id: selectedCat };
    if (editSub) {
      const { error: e } = await supabase.from('subcategories').update(payload).eq('id', editSub.id);
      if (e) { pushToast(e.message, 'error'); return; }
    } else {
      const { error: e } = await supabase.from('subcategories').insert(payload);
      if (e) { pushToast(e.message, 'error'); return; }
    }
    setShowSubForm(false); setEditSub(null);
    pushToast(t('app.saved'), 'success');
    void load();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const table = deleteTarget.type === 'category' ? 'categories' : 'subcategories';
    const { error: e } = await supabase.from(table).delete().eq('id', deleteTarget.id);
    setDeleting(false); setDeleteTarget(null);
    if (e) { pushToast(e.message, 'error'); return; }
    pushToast(t('app.deleted'), 'success');
    void load();
  };

  if (loading) return <SkeletonList count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const filteredSubs = selectedCat ? subcategories.filter((s) => s.category_id === selectedCat) : [];

  return (
    <div className="qz-container qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <h2>{t('admin.taxonomy')}</h2>
        {canEdit && (
          <button className="qz-btn qz-btn-primary qz-btn-sm" onClick={() => { setEditCat(null); setCatForm({ key: '', name_en: '', name_hi: '', sort_order: categories.length }); setShowCatForm(true); }}>
            <IconPlus size={16} /> {t('admin.addCategory')}
          </button>
        )}
      </div>

      {/* Category Form Modal */}
      {showCatForm && (
        <div className="qz-modal-backdrop" onClick={() => setShowCatForm(false)}>
          <div className="qz-modal qz-stack" onClick={(e) => e.stopPropagation()}>
            <h3>{editCat ? 'Edit Category' : 'Add Category'}</h3>
            <div className="qz-field"><label className="qz-label">Key</label><input className="qz-input" value={catForm.key} onChange={(e) => setCatForm({ ...catForm, key: e.target.value })} /></div>
            <div className="qz-field"><label className="qz-label">Name (EN)</label><input className="qz-input" value={catForm.name_en} onChange={(e) => setCatForm({ ...catForm, name_en: e.target.value })} /></div>
            <div className="qz-field"><label className="qz-label">Name (HI)</label><input className="qz-input" value={catForm.name_hi} onChange={(e) => setCatForm({ ...catForm, name_hi: e.target.value })} /></div>
            <div className="qz-field"><label className="qz-label">Sort Order</label><input className="qz-input" type="number" value={catForm.sort_order} onChange={(e) => setCatForm({ ...catForm, sort_order: Number(e.target.value) })} /></div>
            <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="qz-btn qz-btn-secondary" onClick={() => setShowCatForm(false)}>{t('app.cancel')}</button>
              <button className="qz-btn qz-btn-primary" onClick={() => void saveCat()}>{t('app.save')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Categories list */}
      {categories.length === 0 ? (
        <EmptyState title={t('admin.noCategories')} description="Install an Exam Pack or add categories manually." />
      ) : (
        <div className="qz-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`qz-card ${selectedCat === cat.id ? 'qz-card-selected' : ''}`}
              style={{ cursor: 'pointer', borderColor: selectedCat === cat.id ? 'var(--primary)' : undefined }}
              onClick={() => setSelectedCat(selectedCat === cat.id ? null : cat.id)}
            >
              <div className="qz-row" style={{ justifyContent: 'space-between' }}>
                <strong>{pick(cat.name_en, cat.name_hi)}</strong>
                {canEdit && (
                  <div className="qz-row" style={{ gap: 4 }}>
                    <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={(e) => { e.stopPropagation(); setEditCat(cat); setCatForm({ key: cat.key, name_en: cat.name_en, name_hi: cat.name_hi, sort_order: cat.sort_order }); setShowCatForm(true); }}><IconEdit size={14} /></button>
                    <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={(e) => { e.stopPropagation(); setDeleteTarget({ type: 'category', id: cat.id }); }}><IconTrash size={14} /></button>
                  </div>
                )}
              </div>
              <span className="qz-muted">{cat.key}</span>
            </div>
          ))}
        </div>
      )}

      {/* Subcategories */}
      {selectedCat && (
        <div className="qz-stack">
          <div className="qz-row" style={{ justifyContent: 'space-between' }}>
            <h3>Subcategories</h3>
            {canEdit && (
              <button className="qz-btn qz-btn-secondary qz-btn-sm" onClick={() => { setEditSub(null); setSubForm({ key: '', name_en: '', name_hi: '', sort_order: filteredSubs.length }); setShowSubForm(true); }}>
                <IconPlus size={14} /> Add
              </button>
            )}
          </div>
          {filteredSubs.length === 0 ? (
            <EmptyState title="No subcategories" />
          ) : (
            <div className="qz-stack" style={{ gap: 8 }}>
              {filteredSubs.map((sub) => (
                <div key={sub.id} className="qz-card qz-row" style={{ justifyContent: 'space-between' }}>
                  <div><strong>{pick(sub.name_en, sub.name_hi)}</strong> <span className="qz-muted">({sub.key})</span></div>
                  {canEdit && (
                    <div className="qz-row" style={{ gap: 4 }}>
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => { setEditSub(sub); setSubForm({ key: sub.key, name_en: sub.name_en, name_hi: sub.name_hi, sort_order: sub.sort_order }); setShowSubForm(true); }}><IconEdit size={14} /></button>
                      <button className="qz-btn qz-btn-ghost qz-btn-sm" onClick={() => setDeleteTarget({ type: 'subcategory', id: sub.id })}><IconTrash size={14} /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Sub Form */}
          {showSubForm && (
            <div className="qz-modal-backdrop" onClick={() => setShowSubForm(false)}>
              <div className="qz-modal qz-stack" onClick={(e) => e.stopPropagation()}>
                <h3>{editSub ? 'Edit Subcategory' : 'Add Subcategory'}</h3>
                <div className="qz-field"><label className="qz-label">Key</label><input className="qz-input" value={subForm.key} onChange={(e) => setSubForm({ ...subForm, key: e.target.value })} /></div>
                <div className="qz-field"><label className="qz-label">Name (EN)</label><input className="qz-input" value={subForm.name_en} onChange={(e) => setSubForm({ ...subForm, name_en: e.target.value })} /></div>
                <div className="qz-field"><label className="qz-label">Name (HI)</label><input className="qz-input" value={subForm.name_hi} onChange={(e) => setSubForm({ ...subForm, name_hi: e.target.value })} /></div>
                <div className="qz-field"><label className="qz-label">Sort Order</label><input className="qz-input" type="number" value={subForm.sort_order} onChange={(e) => setSubForm({ ...subForm, sort_order: Number(e.target.value) })} /></div>
                <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
                  <button className="qz-btn qz-btn-secondary" onClick={() => setShowSubForm(false)}>{t('app.cancel')}</button>
                  <button className="qz-btn qz-btn-primary" onClick={() => void saveSub()}>{t('app.save')}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete"
        body={`Delete this ${deleteTarget?.type ?? ''}? This cannot be undone.`}
        danger
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
