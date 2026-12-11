import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import api, { getErrorMessage } from '../../services/api';
import { cn } from '../../utils/format';

/** Send an in-app notification to one or both members of a match (logged in the match history). */
export default function NotifyMatchModal({ match, onClose, onSent }) {
  const [target, setTarget] = useState('both');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setTarget('both'); setTitle(''); setMessage(''); }, [match]);
  if (!match) return <Modal open={false} onClose={onClose} title="" />;

  const ok = title.trim().length >= 3 && message.trim().length >= 3;
  const send = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/matches/${match._id}/notify`, { target, title: title.trim(), message: message.trim() });
      toast.success(data.message);
      onSent?.();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const opts = [['user1', match.user1?.name], ['user2', match.user2?.name], ['both', 'Both members']];
  return (
    <Modal
      open
      onClose={onClose}
      title="Notify members"
      description="Sends an in-app notification (real-time) and records it in the match history."
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!ok || busy} onClick={send}>{busy ? 'Sending…' : 'Send notification'}</button></>}
    >
      <div className="space-y-4">
        <div>
          <p className="label">Send to</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Recipients">
            {opts.map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={target === v} onClick={() => setTarget(v)}
                className={cn('rounded-xl border px-3 py-2 text-sm font-medium transition', target === v ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-navy-100 text-navy-600 hover:border-brand-300')}>{l}</button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="notify-title">Title</label>
          <input id="notify-title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Your match is waiting for you" />
        </div>
        <div>
          <label className="label" htmlFor="notify-message">Message</label>
          <textarea id="notify-message" className="input min-h-[100px]" maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
          <p className="mt-1 text-right text-xs text-navy-500">{message.length}/500</p>
        </div>
      </div>
    </Modal>
  );
}
