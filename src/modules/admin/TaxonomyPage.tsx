import React, { useCallback, useEffect, useState } from 'react';
import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/i18n';
import { ConfirmDialog, EmptyState, Modal, SkeletonList, useToast } from '@/components/ui';

type Level = 'categories' | 'subcategories' | 'exams' | 'subjects' | 'chapters' | 'topics' | 'subtopics';

interface TaxRow {
  id: string;
  key: string;
  name_en: string;
  name_hi: string;
  sort_order?: number;
  is_active: boolean;
  category_id?: string | null;
  subcategory_id?: string | null;
  exam_id?: string | null;
  subject_id?: string | null;
  chapter_id?: string | null;
  topic_id?: string | null;
}

const LEVELS: Array<{ key: Level; label: string; parentLevel?: Level; parentCol?: string }> = [
  { key: 'categories', label: 'Categories' },
  { key: 'subcategories', label: 'Subcategories', parentLevel: 'categories', parentCol: 'category_id' },
  { key: 'exams', label: 'Exams', parentLevel: 'subcategories', parentCol: 'subcategory_id' },
  { key: 'subjects', label: 'Subjects', parentLevel: 'exams', parentCol: 'exam_id' },
  { key: 'chapters', label: 'Chapters', parentLevel: 'subjects', parentCol: 'subject_id' },
  { key: 'topics', label: 'Topics', parentLevel: 'chapters', parentCol: 'chapter_id' },
  { key: 'subtopics', label: 'Subtopics', parentLevel: 'topics', parentCol: 'topic_id' },
];

export default function TaxonomyPage() {
  const { t, pick } = useI18n();
  const { toast } = useToast();

  const [level, setLevel] = useState<Level>('categories');
  const [rows, setRows] = useState<TaxRow[]>([]);
  const [parents, setParents] = useState<TaxRow[]>([]);
  const [filterParentId, setFilterParentId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [formKey, setFormKey] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [parentId, setParentId] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TaxRow | null>(null);

  const meta = LEVELS.find((l) => l.key === level)!;

  const load = useCallback(async () => {
    setLoading(true);
    const parentPromise = meta.parentLevel
      ? supabase.from(meta.parentLevel).select('id, key, name_en, name_hi, is_active').order('name_en')
      : Promise.resolve({ data: [] as TaxRow[] });

    const rowsPromise = supabase.from(level).select('*').order('name_en');
    const [pRes, rRes] = await Promise.all([parentPromise, rowsPromise]);
    setParents((pRes.data ?? []) as TaxRow[]);
    setRows((rRes.data ?? []) as TaxRow[]);
    setLoading(false);
  }, [level, meta.parentLevel]);

  useEffect(() => {
    setFilterParentId('');
    void load();
  }, [load]);

  const openCreate = () => {
    setEditId(null);
    setFormKey('');
    setNameEn('');
    setNameHi('');
    setParentId(filterParentId || parents[0]?.id || '');
    setSortOrder(rows.length + 1);
    setModalOpen(true);
  };

  const openEdit = (row: TaxRow) => {
    setEditId(row.id);
    setFormKey(row.key);
    setNameEn(row.name_en);
    setNameHi(row.name_hi);
    setParentId(meta.parentCol ? String((row as unknown as Record<string, unknown>)[meta.parentCol] ?? '') : '');
    setSortOrder(row.sort_order ?? 1);
    setModalOpen(true);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKey.trim() || !nameEn.trim()) return;
    setSaving(true);

    const slug = formKey.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
    const payload: Record<string, unknown> = {
      key: slug,
      name_en: nameEn.trim(),
      name_hi: nameHi.trim() || nameEn.trim(),
    };
    if (level !== 'exams') {
      payload.sort_order = sortOrder;
    }
    if (meta.parentCol) {
      payload[meta.parentCol] = parentId || null;
    }

    const res = editId
      ? await supabase.from(level).update(payload as never).eq('id', editId)
      : await supabase.from(level).insert(payload as never);

    setSaving(false);
    if (res.error) {
      toast(res.error.message, 'error');
      return;
    }
    toast(t('app.saved'), 'success');
    setModalOpen(false);
    void load();
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from(level).delete().eq('id', deleteTarget.id);
    setDeleteTarget(null);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(t('app.deleted'), 'success');
    void load();
  };

  const parentName = (id: string | null | undefined) => {
    if (!id) return '—';
    const p = parents.find((x) => x.id === id);
    return p ? pick(p.name_en, p.name_hi) : '—';
  };

  const visibleRows =
    filterParentId && meta.parentCol
      ? rows.filter((r) => String((r as unknown as Record<string, unknown>)[meta.parentCol!] ?? '') === filterParentId)
      : rows;

  return (
    <div className="qz-stack">
      <div className="qz-page-header">
        <div>
          <h1 className="qz-page-title">{t('admin.taxonomy')}</h1>
          <p className="qz-page-subtitle">Manage full exam hierarchy from categories down to subtopics</p>
        </div>
        <button type="button" className="qz-btn qz-btn-primary" onClick={openCreate}>
          <IconPlus size={16} /> Add {meta.label.slice(0, -1)}
        </button>
      </div>

      <div className="qz-tabs" role="tablist" aria-label="Taxonomy level">
        {LEVELS.map((l) => (
          <button
            key={l.key}
            type="button"
            role="tab"
            aria-selected={level === l.key}
            className={`qz-tab ${level === l.key ? 'active' : ''}`}
            onClick={() => setLevel(l.key)}
          >
            {l.label}
          </button>
        ))}
      </div>

      {meta.parentLevel && parents.length > 0 && (
        <div className="qz-row">
          <label className="qz-label" htmlFor="tax-parent-filter">
            Filter by parent:
          </label>
          <select
            id="tax-parent-filter"
            className="qz-select"
            style={{ width: 'auto', minWidth: 200 }}
            value={filterParentId}
            onChange={(e) => setFilterParentId(e.target.value)}
          >
            <option value="">All ({rows.length})</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {pick(p.name_en, p.name_hi)}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <SkeletonList rows={3} />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          title={`No ${meta.label.toLowerCase()} yet`}
          body="Install an Exam Pack or create custom taxonomy entries here."
          action={
            <button type="button" className="qz-btn qz-btn-primary" onClick={openCreate}>
              <IconPlus size={16} /> Add {meta.label.slice(0, -1)}
            </button>
          }
        />
      ) : (
        <div className="qz-table-wrap">
          <table className="qz-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Name (EN)</th>
                <th>Name (HI)</th>
                {meta.parentCol && <th>Parent</th>}
                <th style={{ width: 110 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{row.key}</code>
                  </td>
                  <td style={{ fontWeight: 500 }}>{row.name_en}</td>
                  <td>{row.name_hi}</td>
                  {meta.parentCol && (
                    <td className="qz-muted">
                      {parentName((row as unknown as Record<string, string | null | undefined>)[meta.parentCol])}
                    </td>
                  )}
                  <td>
                    <div className="qz-row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="qz-btn qz-btn-ghost qz-btn-icon"
                        onClick={() => openEdit(row)}
                        aria-label={`Edit ${row.name_en}`}
                      >
                        <IconPencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="qz-btn qz-btn-ghost qz-btn-icon"
                        onClick={() => setDeleteTarget(row)}
                        aria-label={`Delete ${row.name_en}`}
                      >
                        <IconTrash size={16} color="var(--danger)" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editId ? `Edit ${meta.label.slice(0, -1)}` : `Add ${meta.label.slice(0, -1)}`}
        onClose={() => setModalOpen(false)}
      >
        <form className="qz-stack-sm" onSubmit={onSave}>
          {meta.parentCol && (
            <div className="qz-field">
              <label className="qz-label">Parent</label>
              <select
                className="qz-select"
                required={level !== 'exams'}
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
              >
                <option value="">Select parent...</option>
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pick(p.name_en, p.name_hi)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="qz-field">
            <label className="qz-label">Key (unique slug)</label>
            <input
              className="qz-input"
              required
              value={formKey}
              onChange={(e) => setFormKey(e.target.value)}
              placeholder="e.g. quant_percentages"
            />
          </div>
          <div className="qz-field">
            <label className="qz-label">Name (English)</label>
            <input className="qz-input" required value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </div>
          <div className="qz-field">
            <label className="qz-label">Name (Hindi)</label>
            <input className="qz-input" value={nameHi} onChange={(e) => setNameHi(e.target.value)} />
          </div>
          {level !== 'exams' && (
            <div className="qz-field" style={{ maxWidth: 160 }}>
              <label className="qz-label">Sort order</label>
              <input
                type="number"
                className="qz-input tabular-nums"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
              />
            </div>
          )}
          <div className="qz-row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="qz-btn qz-btn-secondary" onClick={() => setModalOpen(false)}>
              {t('app.cancel')}
            </button>
            <button type="submit" className="qz-btn qz-btn-primary" disabled={saving}>
              {saving ? t('app.loading') : t('app.save')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name_en}?`}
        body="This will remove the taxonomy item and any nested child items referencing it."
        danger
        confirmLabel={t('app.delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
