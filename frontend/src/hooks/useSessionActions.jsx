import { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, X, RefreshCw, Ban, CheckCircle2, Hourglass, PlayCircle, StickyNote, Star, Clock } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ConfirmationModal from '../components/common/ConfirmationModal';
import RescheduleModal from '../components/modals/RescheduleModal';
import SessionNotesModal from '../components/modals/SessionNotesModal';
import SessionFeedbackModal from '../components/modals/SessionFeedbackModal';
import { formatTime } from '../utils/format';

const START_EARLY_MS = 15 * 60000;
const START_LATE_MS = 120 * 60000;
const same = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

const CONFIRM = {
  reject: ['Decline this session?', 'Your partner can propose another time.', 'Decline', true],
  cancel: ['Cancel this session?', 'Your partner will be notified.', 'Cancel session', true],
  complete: ['Mark this session as completed?', 'Your partner confirms too. When both of you have confirmed, the teacher and learner each earn 50 points.', 'Mark completed', false],
};

/**
 * Session buttons + the modals they open, shared by the Sessions page and the match workspace.
 * Lifecycle: proposed → (accept) scheduled → (start, from 15 min before) started → both confirm → completed → feedback.
 */
export default function useSessionActions({ onChanged }) {
  const { user } = useAuth();
  const [confirm, setConfirm] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);
  const [notesFor, setNotesFor] = useState(null);
  const [rateFor, setRateFor] = useState(null);

  const act = async (action, s) => {
    try {
      const { data } = await api.patch(`/sessions/${s._id}/${action}`);
      const msg = {
        accept: 'Session confirmed!',
        reject: 'Proposal declined',
        cancel: 'Session cancelled',
        start: data.alreadyStarted ? 'This session is already running. Join the study meeting room.' : 'Session started! Your private study meeting room is ready.',
        complete: data.completed ? 'Session completed! +50 points 🎉' : 'Marked complete. Waiting for your partner to confirm.',
      };
      toast.success(msg[action]);
      onChanged?.(data.session);
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const actionsFor = (s) => {
    const now = Date.now();
    const start = new Date(s.scheduledDate).getTime();
    const end = new Date(s.endDate).getTime();
    const mine = same(s.proposedBy, user._id);
    const iConfirmed = s.completionConfirmedBy?.some((u) => same(u, user._id));
    const theyConfirmed = s.completionConfirmedBy?.some((u) => !same(u, user._id));
    const myFeedback = s.feedback?.find((f) => same(f.user, user._id));
    const btns = [];

    if (s.status === 'proposed') {
      if (mine) btns.push(<span key="w" className="chip bg-amber-50 text-amber-700"><Hourglass size={12} /> Awaiting partner</span>);
      else {
        btns.push(<button key="a" className="btn-success btn-sm" onClick={() => act('accept', s).catch(() => {})}><Check size={14} /> Accept</button>);
        btns.push(<button key="r" className="btn-secondary btn-sm" onClick={() => setConfirm({ action: 'reject', s })}><X size={14} /> Decline</button>);
      }
    }
    if (s.status === 'scheduled' && !s.startedAt) {
      if (now >= start - START_EARLY_MS && now <= end + START_LATE_MS) {
        btns.push(<button key="st" className="btn-primary btn-sm" onClick={() => act('start', s).catch(() => {})}><PlayCircle size={14} /> Start session</button>);
      } else if (now < start - START_EARLY_MS) {
        btns.push(<span key="soon" className="chip-muted"><Clock size={12} /> Start from {formatTime(new Date(start - START_EARLY_MS))}</span>);
      }
    }
    if (s.status === 'scheduled' && s.startedAt) {
      if (!iConfirmed) {
        btns.push(
          <button key="c" className="btn-primary btn-sm" onClick={() => setConfirm({ action: 'complete', s })}>
            <CheckCircle2 size={14} /> {theyConfirmed ? 'Confirm completion' : 'Mark completed'}
          </button>
        );
        if (theyConfirmed) btns.push(<span key="tc" className="chip bg-sky-50 text-sky-700">Your partner marked it complete</span>);
      } else {
        btns.push(<span key="wc" className="chip bg-sky-50 text-sky-700"><Hourglass size={12} /> Waiting for partner to confirm completion</span>);
      }
    }
    if (['proposed', 'scheduled'].includes(s.status) && !s.startedAt && end > now) {
      btns.push(<button key="rs" className="btn-secondary btn-sm" onClick={() => setRescheduling(s)}><RefreshCw size={14} /> Reschedule</button>);
    }
    if (['proposed', 'scheduled'].includes(s.status) && !s.startedAt) {
      btns.push(<button key="x" className="btn-ghost btn-sm text-rose-600" onClick={() => setConfirm({ action: 'cancel', s })}><Ban size={14} /> Cancel</button>);
    }
    if (s.status === 'completed') {
      if (myFeedback) btns.push(<span key="fb" className="chip bg-amber-50 text-amber-700"><Star size={12} className="fill-amber-400" /> You rated {myFeedback.rating}/5</span>);
      else btns.push(<button key="rate" className="btn-secondary btn-sm" onClick={() => setRateFor(s)}><Star size={14} /> Rate session</button>);
    }
    if (!['rejected', 'cancelled'].includes(s.status) || s.notes?.length) {
      btns.push(
        <button key="n" className="btn-ghost btn-sm" onClick={() => setNotesFor(s)}>
          <StickyNote size={14} /> Notes{s.notes?.length ? ` (${s.notes.length})` : ''}
        </button>
      );
    }
    return btns.length ? btns : null;
  };

  const modals = (
    <>
      <RescheduleModal open={Boolean(rescheduling)} onClose={() => setRescheduling(null)} session={rescheduling} onDone={() => onChanged?.()} />
      <SessionNotesModal session={notesFor} onClose={() => setNotesFor(null)} onUpdated={(s) => { setNotesFor(s); onChanged?.(s); }} />
      <SessionFeedbackModal session={rateFor} onClose={() => setRateFor(null)} onUpdated={(s) => onChanged?.(s)} />
      {confirm && (
        <ConfirmationModal
          open
          onClose={() => setConfirm(null)}
          onConfirm={() => act(confirm.action, confirm.s)}
          title={CONFIRM[confirm.action][0]}
          message={CONFIRM[confirm.action][1]}
          confirmText={CONFIRM[confirm.action][2]}
          danger={CONFIRM[confirm.action][3]}
        />
      )}
    </>
  );

  return { actionsFor, modals };
}
