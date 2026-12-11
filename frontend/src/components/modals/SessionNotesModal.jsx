import { useState } from 'react';
import toast from 'react-hot-toast';
import { AnimatePresence, motion } from 'framer-motion';
import { Send, StickyNote } from 'lucide-react';
import Modal from '../common/Modal';
import Avatar from '../common/Avatar';
import api, { getErrorMessage } from '../../services/api';
import { timeAgo } from '../../utils/format';

/** Shared notes for a session: both participants can read and add. */
export default function SessionNotesModal({ session, onClose, onUpdated }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const closed = ['rejected', 'cancelled'].includes(session?.status);
  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/sessions/${session._id}/notes`, { content: text.trim() });
      setText('');
      onUpdated?.(data.session);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(session)} onClose={onClose} title="Session notes" description={session?.title} size="md">
      {session && (
        <div>
          {session.notes?.length ? (
            <ul className="mb-4 max-h-72 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
              <AnimatePresence initial={false}>
                {session.notes.map((n) => (
                  <motion.li key={n._id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
                    <Avatar user={n.author} size="xs" />
                    <div className="min-w-0 flex-1 rounded-xl bg-navy-50 px-3 py-2">
                      <p className="text-xs text-navy-500"><b className="text-navy-700">{n.author?.name}</b> · {timeAgo(n.createdAt)}</p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-navy-800">{n.content}</p>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          ) : (
            <p className="mb-4 flex items-center gap-2 rounded-xl bg-lavender-50 p-3 text-sm text-navy-500"><StickyNote size={16} /> No notes yet. Add what you covered, links, or homework.</p>
          )}
          {!closed && (
            <form onSubmit={add} className="flex items-end gap-2">
              <label htmlFor="note" className="sr-only">New note</label>
              <textarea id="note" className="input min-h-[44px] flex-1" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note…" />
              <button className="btn-primary" disabled={busy || !text.trim()} aria-label="Add note"><Send size={16} /></button>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
