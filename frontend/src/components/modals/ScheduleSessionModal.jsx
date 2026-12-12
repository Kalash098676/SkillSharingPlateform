import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import FormField from '../common/FormField';
import api, { getErrorMessage, getFieldErrors } from '../../services/api';
import { toLocalInput, otherParticipant } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';

const DURATIONS = [30, 45, 60, 90, 120];

/** Propose a new session for one of the user's active exchanges. */
export default function ScheduleSessionModal({ open, onClose, exchanges = [], defaultExchangeId, onCreated }) {
  const { user } = useAuth();
  const tomorrow = useMemo(() => {
    const d = new Date(Date.now() + 86400000);
    d.setMinutes(0, 0, 0);
    d.setHours(18);
    return toLocalInput(d);
  }, []);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ex = exchanges.find((e) => e._id === defaultExchangeId) || exchanges[0];
    setForm({ exchangeId: ex?._id || '', skillId: ex?.learningSkill?._id || '', title: '', description: '', scheduledDate: tomorrow, duration: 60, meetingLink: '' });
    setErrors({});
  }, [open, defaultExchangeId, exchanges, tomorrow]);

  const exchange = exchanges.find((e) => e._id === form.exchangeId);
  const skillOptions = exchange
    ? [
        { id: exchange.teachingSkill._id, name: exchange.teachingSkill.name, teacher: exchange.sender },
        { id: exchange.learningSkill._id, name: exchange.learningSkill.name, teacher: exchange.receiver },
      ]
    : [];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.exchangeId) errs.exchangeId = 'Choose an exchange';
    if (form.title.trim().length < 3) errs.title = 'Title must be at least 3 characters';
    if (!form.scheduledDate || new Date(form.scheduledDate) < new Date(Date.now() + 5 * 60000)) errs.scheduledDate = 'Pick a time at least 5 minutes from now';
    if (form.meetingLink && !/^https?:\/\//i.test(form.meetingLink)) errs.meetingLink = 'Must start with http:// or https://';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { data } = await api.post('/sessions', { ...form, duration: Number(form.duration), scheduledDate: new Date(form.scheduledDate).toISOString() });
      // The server says whether it was confirmed straight away or why it waits for the partner.
      if (data.autoConfirmed) toast.success(data.message || 'Session confirmed!');
      else toast.success(data.message || 'Session proposed! Waiting for confirmation.', { duration: data.message?.startsWith('Sent to') ? 7000 : 4000 });
      onCreated?.(data.session);
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule a learning session"
      description="Your partner will be asked to confirm the time."
      footer={
        exchanges.length ? (
          <>
            <button className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary" form="session-form" disabled={busy}>{busy ? 'Proposing…' : 'Propose session'}</button>
          </>
        ) : null
      }
    >
      {!exchanges.length ? (
        <p className="py-6 text-center text-sm text-navy-600">You need an active (accepted) exchange before scheduling sessions.</p>
      ) : (
        <form id="session-form" onSubmit={submit} className="space-y-4">
          <FormField label="Exchange" error={errors.exchangeId} required>
            <select className="input" value={form.exchangeId} onChange={(e) => {
              const ex = exchanges.find((x) => x._id === e.target.value);
              setForm((f) => ({ ...f, exchangeId: e.target.value, skillId: ex?.learningSkill?._id || '' }));
            }}>
              {exchanges.map((ex) => (
                <option key={ex._id} value={ex._id}>
                  With {otherParticipant(ex, user._id)?.name}: {ex.teachingSkill.name} ⇄ {ex.learningSkill.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Skill for this session" required hint="The teacher is set automatically from the exchange.">
            <select className="input" value={form.skillId} onChange={set('skillId')}>
              {skillOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — taught by {String(s.teacher._id) === String(user._id) ? 'you' : s.teacher.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Session title" error={errors.title} required>
            <input className="input" value={form.title || ''} onChange={set('title')} placeholder="e.g. React hooks deep-dive" maxLength={100} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Date & start time" error={errors.scheduledDate} required>
              <input type="datetime-local" className="input" value={form.scheduledDate || ''} min={toLocalInput(new Date())} onChange={set('scheduledDate')} />
            </FormField>
            <FormField label="Duration" required>
              <select className="input" value={form.duration} onChange={set('duration')}>
                {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
              </select>
            </FormField>
          </div>
          <FormField label="Meeting link (optional)" error={errors.meetingLink}>
            <input className="input" value={form.meetingLink || ''} onChange={set('meetingLink')} placeholder="https://meet.google.com/…" />
          </FormField>
          <FormField label="Description (optional)">
            <textarea className="input min-h-[80px]" value={form.description || ''} onChange={set('description')} maxLength={1000} placeholder="What will you cover?" />
          </FormField>
        </form>
      )}
    </Modal>
  );
}
