import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { GraduationCap, BookOpen, Plus, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import useDebounce from '../../hooks/useDebounce';
import ConfirmationModal from '../common/ConfirmationModal';
import EmptyState from '../common/EmptyState';
import { LEVELS } from '../../utils/constants';

function AddSkillForm({ type, categories, onAdded }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [level, setLevel] = useState(type === 'teach' ? 'intermediate' : 'beginner');
  const [categoryId, setCategoryId] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const debounced = useDebounce(query, 250);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!debounced.trim() || selected) return setSuggestions([]);
    api.get(`/skills/suggest?q=${encodeURIComponent(debounced.trim())}`).then(({ data }) => setSuggestions(data.skills)).catch(() => {});
  }, [debounced, selected]);

  useEffect(() => {
    const close = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const exact = suggestions.find((s) => s.name.toLowerCase() === query.trim().toLowerCase());
  const isNew = query.trim().length >= 2 && !selected && !exact;

  const submit = async (e) => {
    e.preventDefault();
    const name = query.trim();
    if (!selected && !exact && name.length < 2) return toast.error('Type a skill name');
    if (isNew && !categoryId) return toast.error('Choose a category for this new skill');
    setBusy(true);
    try {
      const skill = selected || exact;
      const body = skill ? { skillId: skill._id } : { name, categoryId };
      const { data } = await api.post('/users/me/skills', { ...body, type, proficiencyLevel: level });
      onAdded(data.userSkill);
      toast.success(`${data.userSkill.skill.name} added`);
      setQuery(''); setSelected(null); setCategoryId(''); setSuggestions([]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-2 rounded-2xl border border-dashed border-navy-100 bg-lavender-50/40 p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
        <div className="relative" ref={boxRef}>
          <input
            className="input"
            placeholder={type === 'teach' ? 'e.g. React, Spanish, Figma…' : 'What do you want to learn?'}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelected(null); setOpen(true); }}
            onFocus={() => setOpen(true)}
            maxLength={60}
            aria-label="Skill name"
          />
          {open && (suggestions.length > 0 || isNew) && (
            <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-navy-100 bg-surface py-1 shadow-xl">
              {suggestions.map((s) => (
                <li key={s._id}>
                  <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-lavender-50" onClick={() => { setSelected(s); setQuery(s.name); setOpen(false); }}>
                    {s.name} <span className="text-xs text-navy-400">{s.category?.name}</span>
                  </button>
                </li>
              ))}
              {isNew && <li className="px-3 py-2 text-xs text-navy-500">“{query.trim()}” is new — pick a category below to create it.</li>}
            </ul>
          )}
        </div>
        <select className="input" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Proficiency level">
          {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <button className="btn-primary" disabled={busy}><Plus size={16} /> Add</button>
      </div>
      {isNew && (
        <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category">
          <option value="">Choose a category for “{query.trim()}”…</option>
          {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
      )}
    </form>
  );
}

function SkillList({ type, items, categories, onChange }) {
  const [removing, setRemoving] = useState(null);
  const isTeach = type === 'teach';
  const Icon = isTeach ? GraduationCap : BookOpen;

  const updateLevel = async (us, level) => {
    try {
      const { data } = await api.put(`/users/me/skills/${us._id}`, { proficiencyLevel: level });
      onChange(items.map((x) => (x._id === us._id ? data.userSkill : x)));
      toast.success('Level updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/users/me/skills/${removing._id}`);
      onChange(items.filter((x) => x._id !== removing._id));
      toast.success('Skill removed');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${isTeach ? 'bg-brand-100 text-brand-700' : 'bg-sky-100 text-sky-700'}`}><Icon size={18} /></span>
        <div>
          <h3 className="section-title">{isTeach ? 'Skills I can teach' : 'Skills I want to learn'}</h3>
          <p className="text-xs text-navy-400">{isTeach ? 'Your proficiency level helps learners find the right teacher.' : 'Set your current level so teachers can prepare.'}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={Icon} title={isTeach ? 'No teaching skills yet' : 'No learning goals yet'} description={isTeach ? 'Everyone knows something worth sharing.' : 'Add a skill you are curious about.'} compact />
      ) : (
        <ul className="mt-4 divide-y divide-navy-50">
          {items.map((us) => (
            <li key={us._id} className="flex items-center gap-3 py-2.5">
              <span className={isTeach ? 'chip-teach' : 'chip-learn'}>{us.skill.name}</span>
              <span className="hidden text-xs text-navy-400 sm:block">{us.skill.category?.name}</span>
              <span className="flex-1" />
              <select className="input w-36 py-1.5 text-xs" value={us.proficiencyLevel} onChange={(e) => updateLevel(us, e.target.value)} aria-label={`${us.skill.name} level`}>
                {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
              <button onClick={() => setRemoving(us)} className="rounded-lg p-2 text-navy-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove ${us.skill.name}`}>
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddSkillForm type={type} categories={categories} onAdded={(us) => onChange([...items, us])} />
      <ConfirmationModal open={Boolean(removing)} onClose={() => setRemoving(null)} onConfirm={remove} danger title="Remove skill?" confirmText="Remove" message={`Remove ${removing?.skill.name} from your ${isTeach ? 'teaching' : 'learning'} list? Existing exchanges are not affected.`} />
    </div>
  );
}

export default function SkillManager({ onChange }) {
  const [skills, setSkills] = useState(null);
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    api.get('/users/me/skills').then(({ data }) => setSkills(data)).catch((err) => toast.error(getErrorMessage(err)));
    api.get('/skills/categories').then(({ data }) => setCategories(data.categories)).catch(() => {});
  }, []);
  const update = (type) => (list) => {
    setSkills((s) => ({ ...s, [type]: list }));
    onChange?.();
  };
  if (!skills) return <div className="grid gap-4 lg:grid-cols-2"><div className="skeleton h-64 rounded-2xl" /><div className="skeleton h-64 rounded-2xl" /></div>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SkillList type="teach" items={skills.teach} categories={categories} onChange={update('teach')} />
      <SkillList type="learn" items={skills.learn} categories={categories} onChange={update('learn')} />
    </div>
  );
}
