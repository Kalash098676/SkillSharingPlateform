import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, Settings2, Sparkles, CalendarClock } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import FormField from '../../components/common/FormField';
import ErrorState from '../../components/common/ErrorState';
import Skeleton from '../../components/common/Skeleton';
import { ChangePasswordCard } from '../app/Settings';
import ThemeEditorCard from '../../components/admin/ThemeEditorCard';
import AppearanceCard from '../../components/common/AppearanceCard';

export default function AdminSettings() {
  const { data, loading, error, refetch } = useFetch('/admin/settings');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm(data.settings); }, [data]);

  const save = async (e) => {
    e.preventDefault();
    const lead = Number(form.reminderLeadMinutes);
    const max = Number(form.maxPendingRequests);
    if (!(lead >= 5 && lead <= 1440)) return toast.error('Reminder lead time must be 5–1440 minutes');
    if (!(max >= 1 && max <= 200)) return toast.error('Max pending requests must be 1–200');
    const expiry = Number(form.matchExpiryDays);
    const minScore = Number(form.matchMinScore);
    if (!(expiry >= 1 && expiry <= 90)) return toast.error('Match expiry must be 1–90 days');
    if (!(minScore >= 0 && minScore <= 100)) return toast.error('Minimum match score must be 0–100');
    setBusy(true);
    try {
      const { data: res } = await api.put('/admin/settings', {
        allowRegistrations: form.allowRegistrations,
        announcement: form.announcement,
        reminderLeadMinutes: lead,
        maxPendingRequests: max,
        matchExpiryDays: expiry,
        matchMinScore: minScore,
        matchAlgorithm: form.matchAlgorithm,
        autoScheduleFirstSession: form.autoScheduleFirstSession,
      });
      setForm(res.settings);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorState message={error} onRetry={refetch} />;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" subtitle="Platform-wide configuration and your admin account." />
      {loading || !form ? <Skeleton className="h-72 rounded-2xl" /> : (
        <form onSubmit={save} className="card space-y-5 p-6">
          <h2 className="section-title flex items-center gap-2"><Settings2 size={16} /> Platform</h2>
          <label className="flex items-center justify-between gap-4 rounded-xl border border-navy-50 p-4">
            <span>
              <span className="block text-sm font-medium">Allow new registrations</span>
              <span className="text-xs text-navy-400">Turn off to temporarily close sign-ups.</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={form.allowRegistrations}
              onClick={() => setForm({ ...form, allowRegistrations: !form.allowRegistrations })}
              className={`relative h-6 w-11 rounded-full transition ${form.allowRegistrations ? 'bg-brand-600' : 'bg-navy-200'}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition ${form.allowRegistrations ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </label>
          <FormField label="Dashboard announcement" hint={`Shown at the top of every member's dashboard. ${form.announcement.length}/300`}>
            <textarea className="input" value={form.announcement} maxLength={300} onChange={(e) => setForm({ ...form, announcement: e.target.value })} placeholder="e.g. Community meetup this Saturday!" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Session reminder lead time (minutes)">
              <input type="number" min={5} max={1440} className="input" value={form.reminderLeadMinutes} onChange={(e) => setForm({ ...form, reminderLeadMinutes: e.target.value })} />
            </FormField>
            <FormField label="Max pending requests per user">
              <input type="number" min={1} max={200} className="input" value={form.maxPendingRequests} onChange={(e) => setForm({ ...form, maxPendingRequests: e.target.value })} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Unanswered matches expire after (days)" hint="Pending and awaiting-confirmation matches expire automatically.">
              <input type="number" min={1} max={90} className="input" value={form.matchExpiryDays ?? 14} onChange={(e) => setForm({ ...form, matchExpiryDays: e.target.value })} />
            </FormField>
            <FormField label="Minimum compatibility to suggest (0–100)" hint="Lower values suggest more, weaker matches.">
              <input type="number" min={0} max={100} className="input" value={form.matchMinScore ?? 45} onChange={(e) => setForm({ ...form, matchMinScore: e.target.value })} />
            </FormField>
          </div>
          <div className="space-y-3 border-t border-navy-100 pt-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-900"><Sparkles size={15} className="text-brand-600" /> Matching algorithm</h3>
            <p className="text-xs text-navy-400">Scores new matches from now on. Existing matches keep the algorithm and score they were created with.</p>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Matching algorithm">
              {(data.matchAlgorithms || []).map((a) => {
                const on = (form.matchAlgorithm || 'rule-based-v2') === a.id;
                return (
                  <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => setForm({ ...form, matchAlgorithm: a.id })}
                    className={`rounded-xl border p-4 text-left transition ${on ? 'border-brand-400 bg-lavender-50 ring-2 ring-brand-100' : 'border-navy-100 hover:border-brand-200'}`}>
                    <span className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-navy-900">{a.label}</span>
                      {on && <span className="chip bg-brand-600 text-white">Active</span>}
                    </span>
                    <span className="mt-1 block text-xs text-navy-500">{a.description}</span>
                    <span className="mt-2 flex flex-wrap gap-1">
                      {Object.entries(a.weights).map(([k, v]) => <span key={k} className="rounded-md bg-navy-50 px-1.5 py-0.5 text-[10px] text-navy-500">{k.replace(/([A-Z])/g, ' $1').toLowerCase()} {v}</span>)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <label className="flex items-center justify-between gap-4 rounded-xl border border-navy-50 p-4">
            <span>
              <span className="flex items-center gap-1.5 text-sm font-medium"><CalendarClock size={15} className="text-brand-600" /> Auto-schedule the first session</span>
              <span className="text-xs text-navy-400">When a match is confirmed, book a 60-minute session at the earliest time both members are available (24h+ ahead). Members can reschedule.</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={form.autoScheduleFirstSession !== false}
              onClick={() => setForm({ ...form, autoScheduleFirstSession: form.autoScheduleFirstSession === false })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${form.autoScheduleFirstSession !== false ? 'bg-brand-600' : 'bg-navy-200'}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition ${form.autoScheduleFirstSession !== false ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </label>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy}><Save size={16} /> {busy ? 'Saving…' : 'Save settings'}</button></div>
        </form>
      )}
      {data?.settings && <ThemeEditorCard initial={data.settings.theme} />}
      <AppearanceCard showAccent={false} />
      <ChangePasswordCard />
    </div>
  );
}
