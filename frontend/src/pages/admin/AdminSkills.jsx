import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, RotateCcw, BookOpen, FolderTree } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import FormField from '../../components/common/FormField';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import { ICONS, iconFor } from '../../utils/icons';
import { formatDate } from '../../utils/format';

function CategoryModal({ open, onClose, category, onSaved }) {
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [initFor, setInitFor] = useState(null);
  if (open && initFor !== (category?._id || 'new')) {
    setInitFor(category?._id || 'new');
    setForm({ name: category?.name || '', description: category?.description || '', icon: category?.icon || 'Sparkles' });
    setError('');
  }
  const submit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError('Name must be at least 2 characters');
    setBusy(true);
    try {
      if (category) await api.put(`/admin/categories/${category._id}`, form);
      else await api.post('/admin/categories', form);
      toast.success(category ? 'Category updated' : 'Category created');
      onSaved();
      onClose();
      setInitFor(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={() => { onClose(); setInitFor(null); }} title={category ? 'Edit category' : 'Add category'} size="sm"
      footer={<><button className="btn-secondary" onClick={() => { onClose(); setInitFor(null); }}>Cancel</button><button className="btn-primary" form="cat-form" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <form id="cat-form" onSubmit={submit} className="space-y-4">
        <FormField label="Name" error={error} required><input className="input" value={form.name || ''} maxLength={50} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormField>
        <FormField label="Description"><textarea className="input" value={form.description || ''} maxLength={300} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
        <FormField label="Icon">
          <div className="grid grid-cols-8 gap-2">
            {Object.entries(ICONS).map(([name, Icon]) => (
              <button type="button" key={name} onClick={() => setForm({ ...form, icon: name })} className={`grid h-9 place-items-center rounded-lg ring-1 ${form.icon === name ? 'bg-brand-600 text-white ring-brand-600' : 'text-navy-500 ring-navy-100 hover:ring-brand-300'}`} title={name}>
                <Icon size={16} />
              </button>
            ))}
          </div>
        </FormField>
      </form>
    </Modal>
  );
}

function SkillModal({ open, onClose, skill, categories, onSaved }) {
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [initFor, setInitFor] = useState(null);
  if (open && initFor !== (skill?._id || 'new')) {
    setInitFor(skill?._id || 'new');
    setForm({ name: skill?.name || '', categoryId: skill?.category?._id || categories[0]?._id || '', description: skill?.description || '' });
    setError('');
  }
  const close = () => { onClose(); setInitFor(null); };
  const submit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError('Name must be at least 2 characters');
    setBusy(true);
    try {
      if (skill) await api.put(`/admin/skills/${skill._id}`, form);
      else await api.post('/admin/skills', form);
      toast.success(skill ? 'Skill updated' : 'Skill added');
      onSaved();
      close();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={close} title={skill ? 'Edit skill' : 'Add skill'} size="sm"
      footer={<><button className="btn-secondary" onClick={close}>Cancel</button><button className="btn-primary" form="skill-form" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <form id="skill-form" onSubmit={submit} className="space-y-4">
        <FormField label="Name" error={error} required><input className="input" value={form.name || ''} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormField>
        <FormField label="Category" required>
          <select className="input" value={form.categoryId || ''} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </FormField>
        <FormField label="Description"><textarea className="input" value={form.description || ''} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
      </form>
    </Modal>
  );
}

export default function AdminSkills() {
  const cats = useFetch('/skills/categories');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const url = `/admin/skills?${new URLSearchParams({ q: dq, category, status, page })}`;
  const skills = useFetch(url, [url]);
  const [catModal, setCatModal] = useState(null); // { category } | null
  const [skillModal, setSkillModal] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const categories = cats.data?.categories || [];

  const doConfirm = async () => {
    try {
      const { kind, item } = confirm;
      if (kind === 'deleteCategory') {
        const { data } = await api.delete(`/admin/categories/${item._id}`);
        toast.success(data.message);
        cats.refetch();
      } else if (kind === 'removeSkill') {
        const { data } = await api.delete(`/admin/skills/${item._id}`);
        toast.success(data.message);
      } else if (kind === 'restoreSkill') {
        await api.put(`/admin/skills/${item._id}`, { isActive: true });
        toast.success('Skill restored');
      }
      skills.refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const columns = [
    { key: 'name', header: 'Skill', render: (s) => <span className="font-medium text-navy-900">{s.name}</span> },
    { key: 'category', header: 'Category', render: (s) => s.category?.name || '—' },
    { key: 'usage', header: 'Profiles', hideOnMobile: true },
    { key: 'createdBy', header: 'Added by', hideOnMobile: true, render: (s) => s.createdBy?.name || 'System' },
    { key: 'createdAt', header: 'Added', hideOnMobile: true, render: (s) => formatDate(s.createdAt) },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.isActive ? 'active' : 'cancelled'} label={s.isActive ? 'Active' : 'Removed'} /> },
    { key: 'actions', header: '', className: 'text-right', render: (s) => (
      <div className="flex justify-end gap-1">
        <button className="btn-ghost btn-sm" onClick={() => setSkillModal({ skill: s })} aria-label="Edit"><Pencil size={14} /></button>
        {s.isActive ? (
          <button className="btn-ghost btn-sm text-rose-600" onClick={() => setConfirm({ kind: 'removeSkill', item: s })} aria-label="Remove"><Trash2 size={14} /></button>
        ) : (
          <button className="btn-ghost btn-sm text-emerald-600" onClick={() => setConfirm({ kind: 'restoreSkill', item: s })} aria-label="Restore"><RotateCcw size={14} /></button>
        )}
      </div>
    ) },
  ];

  const CONFIRMS = {
    deleteCategory: ['Delete category?', 'Its skills will move to "Other".', 'Delete', true],
    removeSkill: ['Remove this skill?', 'It will be removed from every profile and hidden from discovery. Affected users are notified.', 'Remove', true],
    restoreSkill: ['Restore this skill?', 'It will become available again for users to add.', 'Restore', false],
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Skills & categories" subtitle="Curate the skill catalogue and remove inappropriate entries." />

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="section-title flex items-center gap-2"><FolderTree size={16} /> Categories</h2>
          <button className="btn-primary btn-sm" onClick={() => setCatModal({ category: null })}><Plus size={14} /> Add category</button>
        </div>
        {cats.error ? <ErrorState message={cats.error} onRetry={cats.refetch} /> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => {
              const Icon = iconFor(c.icon);
              return (
                <div key={c._id} className="flex items-center gap-3 rounded-xl border border-navy-50 p-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-lavender-100 text-brand-700"><Icon size={16} /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{c.name}</p><p className="text-xs text-navy-400">{c.skillCount} skills</p></div>
                  <button className="btn-ghost btn-sm" onClick={() => setCatModal({ category: c })} aria-label={`Edit ${c.name}`}><Pencil size={14} /></button>
                  {c.slug !== 'other' && <button className="btn-ghost btn-sm text-rose-600" onClick={() => setConfirm({ kind: 'deleteCategory', item: c })} aria-label={`Delete ${c.name}`}><Trash2 size={14} /></button>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row">
          <SearchInput className="flex-1" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search skills" />
          <select className="input md:w-48" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <select className="input md:w-36" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
            <option value="">All</option><option value="active">Active</option><option value="removed">Removed</option>
          </select>
          <button className="btn-primary" onClick={() => setSkillModal({ skill: null })}><Plus size={16} /> Add skill</button>
        </div>
        {skills.error ? <ErrorState message={skills.error} onRetry={skills.refetch} /> : (
          <div className="card overflow-hidden"><DataTable columns={columns} rows={skills.data?.items} loading={skills.loading} emptyIcon={BookOpen} emptyTitle="No skills found" /></div>
        )}
        <Pagination pagination={skills.data?.pagination} onChange={setPage} />
      </section>

      <CategoryModal open={Boolean(catModal)} onClose={() => setCatModal(null)} category={catModal?.category} onSaved={() => cats.refetch()} />
      <SkillModal open={Boolean(skillModal)} onClose={() => setSkillModal(null)} skill={skillModal?.skill} categories={categories} onSaved={() => { skills.refresh(); cats.refetch(); }} />
      {confirm && (
        <ConfirmationModal open onClose={() => setConfirm(null)} onConfirm={doConfirm} title={CONFIRMS[confirm.kind][0]} message={CONFIRMS[confirm.kind][1]} confirmText={CONFIRMS[confirm.kind][2]} danger={CONFIRMS[confirm.kind][3]}>
          <p className="mt-2 font-medium text-navy-800">{confirm.item.name}</p>
        </ConfirmationModal>
      )}
    </div>
  );
}
