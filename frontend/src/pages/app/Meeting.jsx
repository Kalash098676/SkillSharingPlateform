import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CalendarX2, DoorOpen, Lock, RefreshCw, CheckCircle2, MonitorSmartphone } from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import useLocalMedia from '../../hooks/useLocalMedia';
import useSocketEvent from '../../hooks/useSocketEvent';
import { useSocket } from '../../context/SocketContext';
import MeetingWaitingRoom from '../../components/meeting/MeetingWaitingRoom';
import MeetingRoom from '../../components/meeting/MeetingRoom';
import LoadingSpinner from '../../components/common/LoadingSpinner';

// Meeting statuses in which the room can be entered (pushed to participants when the session starts).
const OPEN = ['scheduled', 'waiting', 'live'];

function StatusScreen({ icon: Icon, tone = 'brand', title, message, children }) {
  const tones = { brand: 'bg-brand-50 text-brand-600', emerald: 'bg-emerald-50 text-emerald-600', rose: 'bg-rose-50 text-rose-600', navy: 'bg-navy-50 text-navy-500' };
  return (
    <div className="grid min-h-screen place-items-center bg-hero px-4">
      <motion.div initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="card w-full max-w-md p-8 text-center">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${tones[tone]}`}><Icon size={26} /></span>
        <h1 className="mt-4 text-xl font-bold text-navy-900">{title}</h1>
        {message && <p className="mt-2 text-sm text-navy-500">{message}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
      </motion.div>
    </div>
  );
}

/** /meeting/:roomId: lobby → live room → left/closed screens. Access is verified by the API. */
export default function Meeting() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { isOnline } = useSocket();
  const media = useLocalMedia();
  const [details, setDetails] = useState(null);
  const [loadError, setLoadError] = useState(null); // { status, message }
  const [phase, setPhase] = useState('lobby'); // lobby | room | left | closed | kicked
  const [endInfo, setEndInfo] = useState(null);
  const [partnerInRoom, setPartnerInRoom] = useState(false);
  const stopMediaOnExit = useRef(media.stop);
  stopMediaOnExit.current = media.stop;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await api.get(`/meetings/${roomId}`);
      setDetails(data);
      setPartnerInRoom(data.meeting.presentUserIds?.includes(String(data.otherParticipant?._id)));
      return data;
    } catch (err) {
      setLoadError({ status: err.response?.status, message: getErrorMessage(err, 'Could not open this meeting') });
      return null;
    }
  }, [roomId]);

  useEffect(() => {
    load();
  }, [load]);

  // Ask for camera/mic as soon as the meeting is confirmed reachable.
  useEffect(() => {
    if (details && media.status === 'idle') media.acquire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details]);

  // Release the camera when leaving the page.
  useEffect(() => () => stopMediaOnExit.current(), []);

  // Lobby presence + closure while not in the room.
  useSocketEvent('meeting:updated', ({ roomId: rid, status }) => {
    if (rid !== roomId || phase === 'room') return;
    // Opened before the session started (409 "not open yet"): load the room as soon as it opens.
    if (loadError?.status === 409 && OPEN.includes(status)) {
      load();
      return;
    }
    if (status === 'completed' || status === 'cancelled') {
      setEndInfo({ status });
      setPhase('closed');
    } else {
      setPartnerInRoom(status === 'waiting' || status === 'live');
    }
  });

  const stopMedia = media.stop;
  const onClosed = useCallback((info) => {
    setEndInfo(info);
    setPhase('closed');
    stopMedia();
  }, [stopMedia]);

  const onKicked = useCallback((info) => {
    setEndInfo(info);
    setPhase('kicked');
  }, []);

  const join = async () => {
    // Re-validate right before entering, in case the session ended while in the lobby.
    const fresh = await load();
    if (fresh) setPhase('room');
  };

  if (loadError) {
    const ended = loadError.status === 410;
    return (
      <StatusScreen
        icon={ended ? CalendarX2 : Lock}
        tone={ended ? 'navy' : 'rose'}
        title={ended ? 'This meeting is closed' : 'Meeting unavailable'}
        message={ended ? loadError.message : loadError.status === 404 ? 'This meeting link is invalid, or it belongs to a session you are not part of.' : loadError.message}
      >
        <Link to="/sessions" className="btn-primary">Go to my sessions</Link>
        {!ended && loadError.status !== 404 && <button className="btn-secondary" onClick={load}><RefreshCw size={15} /> Retry</button>}
      </StatusScreen>
    );
  }

  if (!details) {
    return (
      <div className="grid min-h-screen place-items-center bg-hero">
        <div className="flex flex-col items-center gap-4">
          <span className="relative flex h-16 w-16">
            <span className="absolute inset-0 animate-ping rounded-full bg-brand-400/30" />
            <span className="relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white"><MonitorSmartphone size={26} /></span>
          </span>
          <LoadingSpinner label="Preparing your study room…" />
        </div>
      </div>
    );
  }

  return (
    // Each phase animates in on mount. (Exit-gating with AnimatePresence mode="wait" left the room mounted
    // after leaving, so screens are swapped directly.)
    <>
      {phase === 'lobby' && (
        <motion.div key="lobby" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
          <MeetingWaitingRoom
            me={details.me}
            other={details.otherParticipant}
            session={details.session}
            media={media}
            partnerInRoom={partnerInRoom}
            partnerOnline={isOnline(details.otherParticipant?._id)}
            onJoin={join}
          />
        </motion.div>
      )}
      {phase === 'room' && (
        <MeetingRoom key="room" details={details} media={media} onLeft={() => setPhase('left')} onClosed={onClosed} onKicked={onKicked} />
      )}
      {phase === 'left' && (
        <motion.div key="left" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <StatusScreen icon={DoorOpen} title="You left the meeting" message="The session is still active. You can rejoin any time until it's marked complete.">
            <button className="btn-primary" onClick={join}><RefreshCw size={15} /> Rejoin</button>
            <button className="btn-secondary" onClick={() => navigate('/sessions')}>Back to sessions</button>
          </StatusScreen>
        </motion.div>
      )}
      {phase === 'closed' && (
        <motion.div key="closed" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <StatusScreen
            icon={endInfo?.status === 'completed' ? CheckCircle2 : CalendarX2}
            tone={endInfo?.status === 'completed' ? 'emerald' : 'navy'}
            title={endInfo?.status === 'completed' ? 'Session completed 🎉' : 'Meeting cancelled'}
            message={endInfo?.status === 'completed' ? 'Great work! Rate your session from the Sessions page.' : endInfo?.reason || 'Access to this meeting room has been disabled.'}
          >
            <Link to="/sessions" className="btn-primary">Go to my sessions</Link>
          </StatusScreen>
        </motion.div>
      )}
      {phase === 'kicked' && (
        <motion.div key="kicked" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <StatusScreen
            icon={endInfo?.kind === 'replaced' ? MonitorSmartphone : Lock}
            tone={endInfo?.kind === 'replaced' ? 'brand' : 'rose'}
            title={endInfo?.kind === 'replaced' ? 'Meeting opened elsewhere' : 'Could not join the meeting'}
            message={endInfo?.message}
          >
            <button className="btn-primary" onClick={join}><RefreshCw size={15} /> {endInfo?.kind === 'replaced' ? 'Use this tab instead' : 'Try again'}</button>
            <Link to="/sessions" className="btn-secondary">Back to sessions</Link>
          </StatusScreen>
        </motion.div>
      )}
    </>
  );
}
