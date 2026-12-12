import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Camera, Trash2, ExternalLink, Save, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api, { getErrorMessage, getFieldErrors } from '../../services/api';
import Avatar from '../../components/common/Avatar';
import FormField, { ToggleChips } from '../../components/common/FormField';
import TagInput from '../../components/common/TagInput';
import PageHeader from '../../components/common/PageHeader';
import SkillManager from '../../components/dashboard/SkillManager';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { AVAILABILITY, LEARNING_PREFERENCES, LEVELS, LEARNING_MODES } from '../../utils/constants';
import useFetch from '../../hooks/useFetch';
import { cn } from '../../utils/format';

const toForm = (u) => ({
  name: u.name || '', bio: u.bio || '', location: u.location || '', experienceLevel: u.experienceLevel || 'beginner',
  interests: u.interests || [], languages: u.languages || [], availability: u.availability || [], learningPreferences: u.learningPreferences || [],
  learningMode: u.learningMode || 'online', preferredCategories: (u.preferredCategories || []).map((c) => String(c?._id ?? c)),
  socialLinks: { github: '', linkedin: '', twitter: '', website: '', ...(u.socialLinks || {}) },
});

export default function Profile() {
  const { user, setUser, refreshUser } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState(() => toForm(user));
  const cats = useFetch('/skills/categories');
  const categoryOptions = (cats.data?.categories || []).map((c) => ({ value: c._id, label: c.name }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const onboarding = params.get('onboarding') === '1';

  useEffect(() => { setForm(toForm(user)); }, [user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  const setLink = (k) => (e) => setForm((f) => ({ ...f, socialLinks: { ...f.socialLinks, [k]: e.target.value } }));

  const validate = () => {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Name must be at least 2 characters';
    if (form.bio.length > 500) errs.bio = 'Bio must be at most 500 characters';
    Object.entries(form.socialLinks).forEach(([k, v]) => {
      if (v && !/^https?:\/\/\S+\.\S+/.test(v)) errs[`socialLinks.${k}`] = 'Must be a full URL starting with https://';
    });
    return errs;
  };

  const save = async (e) => {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return toast.error('Please fix the highlighted fields');
    setSaving(true);
    try {
      await api.put('/users/me', { ...form, name: form.name.trim() });
      await refreshUser();
      toast.success('Profile saved');
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) return toast.error('Use a JPG, PNG, WEBP or GIF image');
    if (file.size > 2 * 1024 * 1024) return toast.error('Image must be smaller than 2 MB');
    const fd = new FormData();
    fd.append('profileImage', file);
    setUploading(true);
    try {
      const { data } = await api.put('/users/me/avatar', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setUser((u) => ({ ...u, profileImage: data.user.profileImage }));
      refreshUser();
      toast.success('Profile photo updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    try {
      await api.delete('/users/me/avatar');
      await refreshUser();
      toast.success('Photo removed');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  return (
    <div>
      <PageHeader
        title="My profile"
        subtitle="A complete profile gets better matches and more exchange requests."
        actions={<Link to={`/users/${user._id}`} className="btn-secondary"><ExternalLink size={16} /> View public profile</Link>}
      />

      {onboarding && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm text-brand-800">
          <Sparkles className="mt-0.5 shrink-0" size={18} />
          <p><b>Welcome aboard!</b> Start by adding at least one skill you can teach and one you want to learn — then head to <Link to="/matches" className="font-semibold underline">Smart Matches</Link>.</p>
        </div>
      )}

      <div className="space-y-6">
        <section>
          <h2 className="mb-3 section-title">Skills</h2>
          <SkillManager onChange={() => refreshUser().catch(() => {})} />
        </section>

        <form onSubmit={save} className="grid gap-6 lg:grid-cols-3">
          <div className="card flex flex-col items-center p-6 text-center">
            <Avatar user={user} size="xl" />
            <p className="mt-3 font-semibold">{user.name}</p>
            <p className="text-xs text-navy-400">{user.email}</p>
            <div className="mt-4 flex gap-2">
              <label className={cn('btn-secondary btn-sm cursor-pointer', uploading && 'pointer-events-none opacity-60')}>
                <Camera size={14} /> {uploading ? 'Uploading…' : 'Change photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={upload} />
              </label>
              {user.profileImage?.url && (
                <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => setConfirmRemove(true)}><Trash2 size={14} /></button>
              )}
            </div>
            <div className="mt-6 w-full">
              <div className="flex justify-between text-xs font-medium"><span>Profile completion</span><span>{user.profileCompletion}%</span></div>
              <div className="mt-1.5 h-2 rounded-full bg-navy-50"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700" style={{ width: `${user.profileCompletion}%` }} /></div>
            </div>
          </div>

          <div className="card space-y-4 p-6 lg:col-span-2">
            <h2 className="section-title">About you</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Full name" error={errors.name} required>
                <input className={cn('input', errors.name && 'input-error')} value={form.name} onChange={set('name')} maxLength={60} />
              </FormField>
              <FormField label="Location" hint="City, Country (optional)">
                <input className="input" value={form.location} onChange={set('location')} maxLength={100} placeholder="e.g. Pune, India" />
              </FormField>
            </div>
            <FormField label="Bio" error={errors.bio} hint={`${form.bio.length}/500`}>
              <textarea className="input min-h-[100px]" value={form.bio} onChange={set('bio')} maxLength={500} placeholder="What do you do, and what are you excited to learn?" />
            </FormField>
            <FormField label="Overall experience level">
              <div className="grid grid-cols-3 gap-2">
                {LEVELS.map((l) => (
                  <button type="button" key={l.value} onClick={() => set('experienceLevel')(l.value)} className={cn('rounded-xl border px-3 py-2 text-sm font-medium transition', form.experienceLevel === l.value ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-navy-100 text-navy-600 hover:border-brand-300')}>
                    {l.label}
                  </button>
                ))}
              </div>
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Interests" hint="Used for match scoring">
                <TagInput value={form.interests} onChange={set('interests')} placeholder="e.g. ai, music" />
              </FormField>
              <FormField label="Languages you speak">
                <TagInput value={form.languages} onChange={set('languages')} max={10} placeholder="e.g. English" />
              </FormField>
            </div>
          </div>

          <div className="card space-y-5 p-6 lg:col-span-2">
            <h2 className="section-title">Availability & learning style</h2>
            <FormField label="When are you usually available?" hint={`Mornings 9–12, afternoons 1–5, evenings 6–9 in your timezone (${Intl.DateTimeFormat().resolvedOptions().timeZone}). Your first session with a new match is booked automatically in a slot you share.`}>
              <ToggleChips options={AVAILABILITY} value={form.availability} onChange={set('availability')} />
            </FormField>
            <FormField label="Learning mode" hint="Used to match you with people who can meet the same way.">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Learning mode">
                {LEARNING_MODES.map((l) => (
                  <button type="button" role="radio" aria-checked={form.learningMode === l.value} key={l.value} onClick={() => set('learningMode')(l.value)} className={cn('rounded-xl border px-3 py-2 text-sm font-medium transition', form.learningMode === l.value ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-navy-100 text-navy-600 hover:border-brand-300')}>
                    {l.label}
                  </button>
                ))}
              </div>
            </FormField>
            <FormField label="How do you like to learn and teach?">
              <ToggleChips options={LEARNING_PREFERENCES} value={form.learningPreferences} onChange={set('learningPreferences')} />
            </FormField>
            <FormField label="Preferred categories" hint="Areas you most want to collaborate in (up to 9).">
              {cats.loading ? <div className="skeleton h-9 w-full" /> : <ToggleChips options={categoryOptions} value={form.preferredCategories} onChange={set('preferredCategories')} max={9} />}
            </FormField>
          </div>

          <div className="card space-y-3 p-6">
            <h2 className="section-title">Social links</h2>
            {['github', 'linkedin', 'twitter', 'website'].map((k) => (
              <FormField key={k} label={k[0].toUpperCase() + k.slice(1)} error={errors[`socialLinks.${k}`]}>
                <input className={cn('input', errors[`socialLinks.${k}`] && 'input-error')} value={form.socialLinks[k] || ''} onChange={setLink(k)} placeholder="https://" />
              </FormField>
            ))}
          </div>

          <div className="sticky bottom-4 z-10 flex justify-end lg:col-span-3">
            <button className="btn-primary px-6 shadow-lift" disabled={saving}><Save size={16} /> {saving ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>
      </div>

      <ConfirmationModal open={confirmRemove} onClose={() => setConfirmRemove(false)} onConfirm={removePhoto} danger title="Remove profile photo?" confirmText="Remove" message="Your initials will be shown instead." />
    </div>
  );
}
