import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowRight, Info } from 'lucide-react';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import api, { getErrorMessage, getFieldErrors } from '../../services/api';
import { ADMIN_EXCHANGE_TRANSITIONS, EXCHANGE_STATUS_LABELS } from '../../utils/constants';

const HINTS = {
  accepted: 'Opens chat between both members and lets them schedule sessions.',
  completed: 'Marks the exchange done for both members. Completion points are awarded once per exchange, never twice.',
  rejected: 'Closes the request as declined. Upcoming sessions are cancelled.',
  cancelled: 'Closes the exchange. Upcoming sessions are cancelled.',
  pending: 'Returns the request to Pending. Completion data is cleared but kept in the status history.',
};

const MIN_REASON = 5;

/** Two steps: edit (status + reason), then confirm. Calls onSaved(updatedExchange) on success. */
export default function ChangeExchangeStatusModal({ exchange, open, onClose, onSaved }) {
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState('edit');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const current = exchange?.status;
  const allowed = ADMIN_EXCHANGE_TRANSITIONS[current] || [];

  useEffect(() => {
    if (!open) return;
    setStatus(allowed[0] || '');
    setReason('');
    setStep('edit');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exchange?._id]);

  if (!exchange) return null;

  const reopening = current === 'completed' && status === 'pending';

  const review = () => {
    const next = {};
    if (!status) next.status = 'Choose a new status';
    if (reason.trim().length < MIN_REASON) next.reason = `Give a reason of at least ${MIN_REASON} characters`;
    setErrors(next);
    if (!Object.keys(next).length) setStep('confirm');
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.patch(`/admin/exchanges/${exchange._id}/status`, { status, reason: reason.trim() });
      toast.success(data.message || 'Status updated');
      onSaved?.(data.exchange);
      onClose();
    } catch (err) {
      const fields = getFieldErrors(err);
      setErrors(fields || {});
      setStep('edit');
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const footer =
    step === 'edit' ? (
      <>
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={review} disabled={!allowed.length}>Save Changes</button>
      </>
    ) : (
      <>
        <button className="btn-secondary" onClick={() => setStep('edit')} disabled={saving}>Back</button>
        <button className={reopening ? 'btn-danger' : 'btn-primary'} onClick={save} disabled={saving}>
          {saving ? 'Saving…' : reopening ? 'Yes, reopen exchange' : 'Confirm change'}
        </button>
      </>
    );

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title={step === 'edit' ? 'Change exchange status' : 'Confirm status change'}
      description={step === 'edit' ? 'Admin override. Both members are notified.' : 'Check the change before saving.'}
      footer={footer}
    >
      <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-lavender-50/70 p-4 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Exchange ID</dt>
          <dd className="mt-0.5 break-all font-mono text-xs text-navy-700">{exchange._id}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Sender</dt>
          <dd className="mt-0.5 font-medium text-navy-900">{exchange.sender?.name}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Receiver</dt>
          <dd className="mt-0.5 font-medium text-navy-900">{exchange.receiver?.name}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Current status</dt>
          <dd className="mt-1"><StatusBadge status={current} label={EXCHANGE_STATUS_LABELS[current]} /></dd>
        </div>
      </dl>

      {step === 'edit' ? (
        <div className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="new-status">New status</label>
            <select
              id="new-status"
              className={`input ${errors.status ? 'input-error' : ''}`}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {allowed.map((s) => (
                <option key={s} value={s}>{EXCHANGE_STATUS_LABELS[s]}</option>
              ))}
            </select>
            {errors.status && <p className="mt-1 text-xs text-rose-600">{errors.status}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-navy-500">
              <span>From {EXCHANGE_STATUS_LABELS[current]} you can move to:</span>
              {allowed.map((s) => (
                <button key={s} type="button" onClick={() => setStatus(s)} className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
                  <StatusBadge status={s} label={EXCHANGE_STATUS_LABELS[s]} className={s === status ? 'ring-2' : 'opacity-70'} />
                </button>
              ))}
            </div>
            {status && (
              <p className="mt-2 flex gap-1.5 text-xs text-navy-500">
                <Info size={14} className="mt-px shrink-0 text-brand-500" />
                {HINTS[status]}
              </p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="status-reason">
              Reason for status change <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="status-reason"
              rows={3}
              maxLength={500}
              className={`input resize-none ${errors.reason ? 'input-error' : ''}`}
              placeholder="e.g. Both members confirmed by email that the exchange is complete."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="mt-1 flex justify-between text-xs">
              <span className="text-rose-600">{errors.reason}</span>
              <span className="text-navy-400">{reason.length}/500</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-navy-50 p-4">
            <StatusBadge status={current} label={EXCHANGE_STATUS_LABELS[current]} />
            <ArrowRight size={16} className="text-navy-300" />
            <StatusBadge status={status} label={EXCHANGE_STATUS_LABELS[status]} />
          </div>
          <p className="text-sm text-navy-600">
            Change this exchange between <strong>{exchange.sender?.name}</strong> and <strong>{exchange.receiver?.name}</strong> to{' '}
            <strong>{EXCHANGE_STATUS_LABELS[status]}</strong>? Both members will be notified, and the change is permanently recorded in the status history.
          </p>
          <blockquote className="rounded-xl bg-lavender-50/70 px-4 py-3 text-sm italic text-navy-600">“{reason.trim()}”</blockquote>
          {reopening && (
            <p className="flex gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              This reopens a completed exchange. Its completion date and confirmations are cleared (kept in the history). Points already awarded stay awarded and won’t be paid again if it’s completed later.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
