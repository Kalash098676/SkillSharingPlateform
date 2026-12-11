import { useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import Modal from './Modal';

export default function ConfirmationModal({ open, onClose, onConfirm, title, message, confirmText = 'Confirm', danger = false, children }) {
  const [busy, setBusy] = useState(false);
  const handle = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      /* caller shows the toast */
    } finally {
      setBusy(false);
    }
  };
  const Icon = danger ? AlertTriangle : HelpCircle;
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={handle} disabled={busy}>
            {busy ? 'Please wait…' : confirmText}
          </button>
        </>
      }
    >
      <div className="flex gap-4">
        <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${danger ? 'bg-rose-50 text-rose-600' : 'bg-lavender-100 text-brand-600'}`}>
          <Icon size={20} />
        </div>
        <div className="text-sm text-navy-600">
          <p>{message}</p>
          {children}
        </div>
      </div>
    </Modal>
  );
}
