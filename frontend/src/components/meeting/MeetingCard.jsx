import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Video, CalendarClock, Lock, Loader2, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import useSocketEvent from '../../hooks/useSocketEvent';
import { cn } from '../../utils/format';

const LABEL = { scheduled: 'Scheduled', waiting: 'Waiting', live: 'Live', completed: 'Completed', cancelled: 'Cancelled' };
const TONE = {
  scheduled: 'bg-brand-50 text-brand-700 ring-brand-200',
  waiting: 'bg-amber-50 text-amber-700 ring-amber-200',
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  completed: 'bg-navy-50 text-navy-500 ring-navy-200',
  cancelled: 'bg-navy-50 text-navy-500 ring-navy-200',
};

/** Animated "Join Study Meeting" button. Resolves (or lazily creates) the room before navigating. */
export function JoinMeetingButton({ session, roomId, size = 'md', className = '' }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (roomId) return navigate(`/meeting/${roomId}`);
    setBusy(true);
    try {
      const { data } = await api.get(`/meetings/session/${session._id}`);
      if (data.meeting?.roomId && data.availability === 'available') navigate(`/meeting/${data.meeting.roomId}`);
      else toast.error('The meeting room is not available for this session.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <motion.button
      type="button"
      onClick={go}
      disabled={busy}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      className={cn('btn-primary relative animate-soft-pulse overflow-hidden', size === 'sm' && 'btn-sm', className)}
    >
      <span className="pointer-events-none absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      {busy ? <Loader2 size={size === 'sm' ? 13 : 16} className="animate-spin" /> : <Video size={size === 'sm' ? 13 : 16} />}
      Join Study Meeting
    </motion.button>
  );
}

/**
 * Meeting state for one session, following the session lifecycle:
 * Pending → nothing · Confirmed → "scheduled, opens when the session starts" · Active → status + Join button
 * · Completed / Cancelled → closed.
 */
export default function MeetingCard({ session, userId, compact = false }) {
  const [live, setLive] = useState(null); // { status } pushed by the server for this session
  useSocketEvent('meeting:updated', (e) => {
    if (String(e.sessionId) === String(session._id)) setLive({ status: e.status, roomId: e.roomId });
  });

  const meeting = session.meeting && typeof session.meeting === 'object' ? session.meeting : null;
  const roomId = live?.roomId || meeting?.roomId;
  const status = live?.status || meeting?.status || 'scheduled';
  const active = session.status === 'scheduled' && Boolean(session.startedAt);
  const partnerInRoom = (meeting?.participantState || []).some((p) => String(p.user) !== String(userId) && p.inRoom);
  const partnerWaiting = live ? live.status === 'waiting' || live.status === 'live' : partnerInRoom;

  if (session.status === 'proposed' || session.status === 'rejected') return null;

  if (session.status === 'scheduled' && !session.startedAt) {
    if (compact) return null;
    return (
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-lavender-50 px-3 py-2 text-xs text-navy-600">
        <CalendarClock size={14} className="shrink-0 text-brand-600" />
        <span><span className="font-semibold text-navy-800">Study meeting scheduled.</span> The private room opens when the session starts.</span>
      </div>
    );
  }

  if (!active || ['completed', 'cancelled'].includes(status)) {
    if (compact || !meeting) return null;
    return (
      <div className="mt-3 flex items-center gap-2 text-xs text-navy-400">
        <Lock size={13} /> Meeting room closed ({LABEL[status] || 'Closed'})
      </div>
    );
  }

  if (compact) return <JoinMeetingButton session={session} roomId={roomId} size="sm" />;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-3 flex flex-col gap-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-lavender-50 to-surface p-3.5 sm:flex-row sm:items-center"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-navy-900">Live study meeting</span>
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', TONE[status] || TONE.scheduled)}>
            {status === 'live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />}
            {LABEL[status] || 'Scheduled'}
          </span>
        </div>
        <p className="mt-0.5 flex items-center gap-1 text-xs text-navy-500">
          <Users size={12} />
          {status === 'live' ? 'You are both in the room.' : partnerWaiting ? 'Your partner is in the room, waiting for you.' : 'Join the room. Your partner gets notified.'}
        </p>
      </div>
      <JoinMeetingButton session={session} roomId={roomId} />
    </motion.div>
  );
}
