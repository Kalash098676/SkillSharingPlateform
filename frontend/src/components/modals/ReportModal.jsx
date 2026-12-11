import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import FormField from '../common/FormField';
import api, { getErrorMessage } from '../../services/api';
import { REPORT_REASONS } from '../../utils/constants';

export default function ReportModal({ open, onClose, user }) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setReason(''); setDescription(''); setError(''); }
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason) return setError('Please choose a reason');
    setBusy(true);
    try {
      const { data } = await api.post('/reports', { reportedUserId: user._id, reason, description });
      toast.success(data.message);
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
      title={`Report ${user?.name || 'user'}`}
      description="Reports are confidential and reviewed by our moderation team."
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-danger" form="report-form" disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</button>
        </>
      }
    >
      <form id="report-form" onSubmit={submit} className="space-y-4">
        <FormField label="Reason" error={error} required>
          <select className="input" value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }}>
            <option value="">Select a reason…</option>
            {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </FormField>
        <FormField label="Details (optional)" hint={`${description.length}/1000`}>
          <textarea className="input min-h-[100px]" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} placeholder="Tell us what happened" />
        </FormField>
      </form>
    </Modal>
  );
}
