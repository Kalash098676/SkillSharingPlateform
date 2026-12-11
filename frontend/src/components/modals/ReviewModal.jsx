import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import FormField from '../common/FormField';
import StarRating from '../common/StarRating';
import Avatar from '../common/Avatar';
import api, { getErrorMessage } from '../../services/api';

const LABELS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Outstanding'];

export default function ReviewModal({ open, onClose, exchange, reviewee, onDone }) {
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setRating(0); setFeedback(''); setError(''); }
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return setError('Please choose a rating');
    setBusy(true);
    try {
      await api.post('/reviews', { exchangeId: exchange._id, rating, feedback });
      toast.success('Thanks for your review!');
      onDone?.();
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
      title="Rate your exchange"
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Later</button>
          <button className="btn-primary" form="review-form" disabled={busy}>{busy ? 'Submitting…' : 'Submit review'}</button>
        </>
      }
    >
      <form id="review-form" onSubmit={submit} className="space-y-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <Avatar user={reviewee} size="lg" />
          <p className="text-sm text-navy-600">How was learning with <b>{reviewee?.name}</b>?</p>
          <StarRating value={rating} onChange={(v) => { setRating(v); setError(''); }} size={30} />
          <p className="h-4 text-xs font-medium text-brand-600">{LABELS[rating]}</p>
          {error && <p className="field-error">{error}</p>}
        </div>
        <FormField label="Feedback (optional)" hint={`${feedback.length}/1000`}>
          <textarea className="input min-h-[100px]" value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={1000} placeholder="What did they do well? Would you recommend them?" />
        </FormField>
      </form>
    </Modal>
  );
}
