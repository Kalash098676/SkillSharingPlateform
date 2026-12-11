import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import StarRating from '../common/StarRating';
import api, { getErrorMessage } from '../../services/api';

export default function SessionFeedbackModal({ session, onClose, onUpdated }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!rating) return toast.error('Choose a star rating');
    setBusy(true);
    try {
      const { data } = await api.post(`/sessions/${session._id}/feedback`, { rating, comment: comment.trim() });
      toast.success('Thanks for your feedback!');
      onUpdated?.(data.session);
      onClose();
      setRating(0);
      setComment('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
    return null;
  };
  return (
    <Modal
      open={Boolean(session)}
      onClose={onClose}
      title="Rate this session"
      description={session?.title}
      size="sm"
      footer={<><button className="btn-secondary" onClick={onClose}>Later</button><button className="btn-primary" onClick={submit} disabled={busy}>Submit feedback</button></>}
    >
      <div className="flex flex-col items-center gap-4">
        <StarRating value={rating} onChange={setRating} size={30} />
        <textarea className="input min-h-[90px]" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What went well? What could be better? (optional)" aria-label="Feedback comment" />
      </div>
    </Modal>
  );
}
