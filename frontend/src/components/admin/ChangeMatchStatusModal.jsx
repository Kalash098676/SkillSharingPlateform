import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, ShieldAlert } from 'lucide-react';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import api, { getErrorMessage, getFieldErrors } from '../../services/api';
import { ADMIN_MATCH_TRANSITIONS, MATCH_STATUS_LABELS } from '../../utils/constants';
import { cn } from '../../utils/format';

const EFFECT = {
  confirmed: 'Both members are notified and an exchange + chat are opened for them.',
  completed: 'The match and its linked exchange are marked completed (points are awarded once).',
  cancelled: 'The linked exchange and upcoming sessions are ended. Members are notified.',
  rejected: 'The match is closed and the pair is not suggested again. Members are notified.',
  pending: 'Reopens the match. Both responses are reset to “no response”; the previous responses stay in the history.',
};

/**
 * Admin status change with a review step. The server re-validates every rule:
 * allowed transitions, reason, and the explicit override needed to confirm without both acceptances.
 * `preset` pre-selects a target (e.g. from "Approve" in the row menu).
 */
export default function ChangeMatchStatusModal({ match, preset, onClose, onSaved }) {
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [override, setOverride] = useState(false);
  const [step, setStep] = useState('edit');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!match) return;
    const allowed = ADMIN_MATCH_TRANSITIONS[match.status] || [];
    setStatus(preset && allowed.includes(preset) ? preset : allowed[0] || '');
    setReason('');
    setOverride(false);
    setStep('edit');
    setErrors({});
  }, [match, preset]);

  if (!match) return <Modal open={false} onClose={onClose} title="" />;
  const allowed = ADMIN_MATCH_TRANSITIONS[match.status] || [];
  const bothAccepted = match.user1Response?.status === 'accepted' && match.user2Response?.status === 'accepted';
  const needsOverride = status === 'confirmed' && !bothAccepted;
  const u1 = match.user1?.name || 'User 1';
  const u2 = match.user2?.name || 'User 2';

  const validate = () => {
    const e = {};
    if (!status) e.status = 'Choose a new status';
    if (reason.trim().length < 5) e.reason = 'Give a reason of at least 5 characters (it is stored in the audit log)';
    if (needsOverride && !override) e.override = 'Tick the override box to confirm without both acceptances';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await api.patch(`/admin/matches/${match._id}/status`, { status, reason: reason.trim(), ...(needsOverride ? { override: true } : {}) });
      toast.success(data.message);
      onSaved?.(data.match);
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
      setStep('edit');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Change match status"
      description={`${u1} ⇄ ${u2}`}
      footer={
        step === 'edit' ? (
          <>
            <button className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={!allowed.length} onClick={() => validate() && setStep('review')}>Review change</button>
          </>
        ) : (
          <>
            <button className="btn-secondary" onClick={() => setStep('edit')} disabled={busy}>Back</button>
            <button className={['cancelled', 'rejected'].includes(status) ? 'btn-danger' : 'btn-primary'} onClick={submit} disabled={busy}>
              {busy ? 'Saving…' : `Confirm: ${MATCH_STATUS_LABELS[status]}`}
            </button>
          </>
        )
      }
    >
      {!allowed.length ? (
        <p className="rounded-xl bg-navy-50 p-4 text-sm text-navy-600">A {MATCH_STATUS_LABELS[match.status]} match is final and can’t be changed.</p>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {step === 'edit' ? (
            <motion.div key="edit" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-navy-600">Current: <StatusBadge status={match.status} /></div>
              <div>
                <p className="label">New status</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="New status">
                  {allowed.map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => { setStatus(s); setOverride(false); }}
                      className={cn('rounded-xl border px-3 py-2 text-sm font-medium transition', status === s ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-navy-100 text-navy-600 hover:border-brand-300')}>
                      {s === 'pending' ? 'Reactivate (Pending)' : MATCH_STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
                {errors.status && <p className="field-error">{errors.status}</p>}
                {status && <p className="mt-2 text-xs text-navy-500">{EFFECT[status]}</p>}
              </div>

              {needsOverride && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="flex items-start gap-2 text-sm text-amber-800">
                    <ShieldAlert size={16} className="mt-0.5 shrink-0" />
                    <span>
                      Members’ responses: {u1} <b>{match.user1Response?.status}</b>, {u2} <b>{match.user2Response?.status}</b>. A match is only confirmed when both accept.
                      Confirming now is an <b>administrative override</b>. Their responses are not changed, and the override is recorded.
                    </span>
                  </p>
                  <label className="mt-2 flex items-center gap-2 text-sm font-medium text-amber-900">
                    <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} className="h-4 w-4 rounded accent-current" />
                    I am explicitly overriding member confirmation
                  </label>
                  {errors.override && <p className="field-error">{errors.override}</p>}
                </div>
              )}

              <div>
                <label className="label" htmlFor="match-status-reason">Reason <span className="text-rose-600">*</span></label>
                <textarea id="match-status-reason" className={cn('input min-h-[90px]', errors.reason && 'input-error')} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
                  placeholder="Why are you making this change? Members see this reason." />
                <div className="mt-1 flex justify-between text-xs text-navy-500">
                  {errors.reason ? <span className="text-rose-600">{errors.reason}</span> : <span>Stored in the audit log with your admin ID.</span>}
                  <span>{reason.length}/500</span>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div key="review" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} className="space-y-4">
              <div className="flex items-center justify-center gap-3 rounded-xl bg-navy-50 p-4">
                <StatusBadge status={match.status} /><ArrowRight size={16} className="text-navy-400" /><StatusBadge status={status} />
              </div>
              <dl className="space-y-2 text-sm">
                <div><dt className="text-xs text-navy-500">Members</dt><dd className="font-medium">{u1} ⇄ {u2}</dd></div>
                <div><dt className="text-xs text-navy-500">Reason</dt><dd className="whitespace-pre-wrap">{reason.trim()}</dd></div>
                {needsOverride && <div className="flex items-center gap-1.5 text-amber-800"><AlertTriangle size={14} /> Administrative override of member confirmation</div>}
              </dl>
              <p className="text-xs text-navy-500">{EFFECT[status]} Both members are notified.</p>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </Modal>
  );
}
