import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import FormField from '../common/FormField';
import api, { getErrorMessage } from '../../services/api';
import { toLocalInput } from '../../utils/format';

export default function RescheduleModal({ open, onClose, session, onDone }) {
  const [when, setWhen] = useState('');
  const [duration, setDuration] = useState(60);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && session) {
      setWhen(toLocalInput(new Date(Math.max(new Date(session.scheduledDate).getTime(), Date.now() + 3600000))));
      setDuration(session.duration);
      setError('');
    }
  }, [open, session]);

  const submit = async (e) => {
    e.preventDefault();
    if (!when || new Date(when) < new Date(Date.now() + 5 * 60000)) return setError('Pick a time at least 5 minutes from now');
    setBusy(true);
    try {
      const { data } = await api.patch(`/sessions/${session._id}/reschedule`, { scheduledDate: new Date(when).toISOString(), duration: Number(duration) });
      toast.success('New time proposed');
      onDone?.(data.session);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reschedule session"
      description="Your partner will need to confirm the new time."
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" form="reschedule-form" disabled={busy}>{busy ? 'Saving…' : 'Propose new time'}</button>
        </>
      }
    >
      <form id="reschedule-form" onSubmit={submit} className="space-y-4">
        <FormField label="New date & time" error={error}>
          <input type="datetime-local" className="input" value={when} min={toLocalInput(new Date())} onChange={(e) => setWhen(e.target.value)} />
        </FormField>
        <FormField label="Duration">
          <select className="input" value={duration} onChange={(e) => setDuration(e.target.value)}>
            {[30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{d} minutes</option>)}
          </select>
        </FormField>
      </form>
    </Modal>
  );
}
