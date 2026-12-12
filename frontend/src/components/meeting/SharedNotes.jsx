import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { Plus, Check, X, Target, NotebookPen, Copy } from 'lucide-react';
import { cn } from '../../utils/format';

/** Session goals checklist, shared live with the partner and saved with the meeting. */
function SessionGoals({ roomId, socket, goals }) {
  const [text, setText] = useState('');
  const done = goals.filter((g) => g.done).length;

  const emit = (payload) =>
    socket?.emit('meeting:goal', { roomId, ...payload }, (res) => {
      if (!res?.ok && res?.message) toast.error(res.message);
    });

  const add = (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    emit({ action: 'add', text: value });
    setText('');
  };

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-navy-900"><Target size={15} className="text-brand-600" /> Session goals</h3>
        {goals.length > 0 && <span className="text-xs text-navy-400">{done}/{goals.length} done</span>}
      </div>
      {goals.length > 0 && (
        <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500" animate={{ width: `${(done / goals.length) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
      )}
      <ul className="space-y-1.5">
        <AnimatePresence initial={false}>
          {goals.map((g) => (
            <motion.li key={g._id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} className="group flex items-start gap-2 rounded-xl bg-navy-50/70 px-2.5 py-2">
              <button
                type="button"
                aria-label={g.done ? 'Mark as not done' : 'Mark as done'}
                onClick={() => emit({ action: 'toggle', id: g._id })}
                className={cn('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition', g.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-navy-300 hover:border-brand-500')}
              >
                {g.done && <Check size={13} />}
              </button>
              <span className={cn('flex-1 text-sm', g.done ? 'text-navy-400 line-through' : 'text-navy-800')}>{g.text}</span>
              <button type="button" aria-label="Remove goal" onClick={() => emit({ action: 'remove', id: g._id })} className="text-navy-300 opacity-0 transition hover:text-rose-500 group-hover:opacity-100 focus:opacity-100">
                <X size={14} />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <form onSubmit={add} className="mt-2 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Add a topic or goal…" className="input py-2" />
        <button type="submit" className="btn-secondary h-10 w-10 shrink-0 p-0" disabled={!text.trim()} aria-label="Add goal"><Plus size={16} /></button>
      </form>
    </section>
  );
}

/**
 * Shared study notes (one document both participants edit) + session goals.
 * Notes sync as you type (last write wins) and are saved with the meeting for both participants.
 */
export default function SharedNotes({ roomId, socket, initialNotes = '', goals, partnerName }) {
  const [notes, setNotes] = useState(initialNotes);
  const [editingBy, setEditingBy] = useState(null);
  const lastLocalEdit = useRef(0);
  const sendTimer = useRef(null);
  const editingTimer = useRef(null);
  const pendingRemote = useRef(null);

  useEffect(() => {
    if (!socket) return undefined;
    const onNotes = ({ text }) => {
      // Don't yank text from under the cursor mid-word; apply once local typing pauses.
      if (Date.now() - lastLocalEdit.current < 800) pendingRemote.current = text;
      else setNotes(text);
      setEditingBy(partnerName);
      clearTimeout(editingTimer.current);
      editingTimer.current = setTimeout(() => setEditingBy(null), 2000);
    };
    socket.on('meeting:notes', onNotes);
    return () => socket.off('meeting:notes', onNotes);
  }, [socket, partnerName]);

  useEffect(() => () => { clearTimeout(sendTimer.current); clearTimeout(editingTimer.current); }, []);

  const onChange = (value) => {
    setNotes(value);
    lastLocalEdit.current = Date.now();
    pendingRemote.current = null;
    clearTimeout(sendTimer.current);
    sendTimer.current = setTimeout(() => socket?.emit('meeting:notes', { roomId, text: value }), 350);
  };

  const onBlur = () => {
    if (pendingRemote.current !== null) {
      setNotes(pendingRemote.current);
      pendingRemote.current = null;
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(notes);
      toast.success('Notes copied');
    } catch {
      toast.error('Could not copy');
    }
  };

  return (
    <div className="scrollbar-thin flex h-full min-h-0 flex-col gap-5 overflow-y-auto p-4">
      <SessionGoals roomId={roomId} socket={socket} goals={goals} />
      <section className="flex min-h-[16rem] flex-1 flex-col">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-navy-900"><NotebookPen size={15} className="text-brand-600" /> Shared notes</h3>
          <div className="flex items-center gap-2">
            <AnimatePresence>
              {editingBy && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-[11px] text-brand-600">{editingBy} is editing…</motion.span>
              )}
            </AnimatePresence>
            <button type="button" onClick={copy} className="btn-ghost btn-sm px-2" aria-label="Copy notes"><Copy size={13} /></button>
          </div>
        </div>
        <textarea
          value={notes}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          maxLength={20000}
          placeholder={'Write key points, formulas, code snippets…\nBoth of you can edit, and the notes are saved for later.'}
          className="input min-h-[14rem] flex-1 resize-none font-mono text-[13px] leading-relaxed"
        />
        <p className="mt-1 text-right text-[11px] text-navy-400">{notes.length.toLocaleString()} / 20,000</p>
      </section>
    </div>
  );
}
