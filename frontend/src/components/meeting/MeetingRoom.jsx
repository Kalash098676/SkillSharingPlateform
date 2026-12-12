import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { Wifi, WifiOff, Loader2, Clock, X, BookOpen, GraduationCap, UserRoundPlus } from 'lucide-react';
import useMeetingConnection from '../../hooks/useMeetingConnection';
import ParticipantVideo from './ParticipantVideo';
import MeetingControls from './MeetingControls';
import MeetingChat from './MeetingChat';
import SharedNotes from './SharedNotes';
import SharedWhiteboard from './SharedWhiteboard';
import Avatar from '../common/Avatar';
import { cn } from '../../utils/format';

const STATUS_LABEL = { scheduled: 'Scheduled', waiting: 'Waiting', live: 'Live', completed: 'Completed', cancelled: 'Cancelled' };

function useElapsed(since) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!since) return '00:00';
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  const hh = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
}

function ConnectionIndicator({ state }) {
  const map = {
    online: ['Connected', 'bg-emerald-400', Wifi, 'text-emerald-300'],
    waiting: ['Waiting for partner', 'bg-amber-400', Loader2, 'text-amber-200'],
    connecting: ['Connecting…', 'bg-amber-400', Loader2, 'text-amber-200'],
    reconnecting: ['Reconnecting…', 'bg-amber-400', Loader2, 'text-amber-200'],
    failed: ['Connection problem', 'bg-rose-500', WifiOff, 'text-rose-300'],
    offline: ['Offline', 'bg-rose-500', WifiOff, 'text-rose-300'],
  };
  const [label, dot, Icon, tone] = map[state] || map.connecting;
  const spinning = Icon === Loader2;
  return (
    <span className={cn('flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium', tone)} role="status" aria-live="polite">
      <span className="relative flex h-2 w-2">
        {state === 'online' && <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', dot)} />}
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', dot)} />
      </span>
      <Icon size={13} className={spinning ? 'animate-spin' : ''} />
      <span className="hidden sm:inline">{label}</span>
    </span>
  );
}

/**
 * The live meeting: video stage (or whiteboard), controls, and a side panel with chat/files and
 * notes/goals. Panels stay mounted while hidden so nothing that arrives in the background is lost.
 */
export default function MeetingRoom({ details, media, onLeft, onClosed, onKicked }) {
  const { meeting, session, me, otherParticipant: other, iceServers } = details;
  const roomId = meeting.roomId;
  const rootRef = useRef(null);
  const strokesRef = useRef([]);
  const [panel, setPanel] = useState(() => (window.innerWidth >= 1024 ? 'chat' : null));
  const [whiteboard, setWhiteboard] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState(meeting.files || []);
  const [goals, setGoals] = useState(meeting.goals || []);
  const [unread, setUnread] = useState(0);
  const [typing, setTyping] = useState(false);
  const [liveAt, setLiveAt] = useState(meeting.liveAt || null);
  const [joinedAt] = useState(() => new Date());
  const [banner, setBanner] = useState(null);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const firstName = other?.name?.split(' ')[0] || 'Your partner';

  const conn = useMeetingConnection({
    roomId,
    iceServers,
    localStream: media.stream,
    myId: me._id,
    audioOn: media.audioOn,
    videoOn: media.videoOn,
    onPeerJoined: () => {
      toast.dismiss('peer-presence'); // the in-stage banner announces joins
      setBanner({ kind: 'joined', at: Date.now() });
      setLiveAt((v) => v || new Date().toISOString());
    },
    onPeerLeft: (_id, reason) => {
      toast(`${firstName} ${reason === 'disconnected' ? 'lost connection' : 'left the meeting'}`, { icon: '🚪', id: 'peer-presence' });
    },
  });
  const { socket, joinState, initial, peerId, peerMedia, remoteStream, rtcState, closed, screenSharing, socketConnected } = conn;

  // Hydrate from the join acknowledgement (chat history and whiteboard survive a refresh).
  useEffect(() => {
    if (!initial) return;
    setMessages(initial.chat || []);
    strokesRef.current = [...(initial.strokes || [])];
    if (initial.liveAt) setLiveAt(initial.liveAt);
  }, [initial]);

  useEffect(() => {
    if (closed) onClosed?.(closed);
  }, [closed, onClosed]);

  useEffect(() => {
    if (joinState === 'replaced') onKicked?.({ kind: 'replaced', message: 'You joined this meeting from another tab or device.' });
    if (joinState === 'error') onKicked?.({ kind: 'error', message: conn.joinError });
  }, [joinState, conn.joinError, onKicked]);

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(t);
  }, [banner]);

  // Room-level listeners (chat, files, goals, whiteboard store, typing).
  useEffect(() => {
    if (!socket) return undefined;
    const onChat = (m) => {
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m].slice(-200)));
      if (String(m.userId) !== String(me._id) && panelRef.current !== 'chat') setUnread((n) => n + 1);
    };
    const onFile = ({ file, message }) => {
      setFiles((prev) => (prev.some((f) => f._id === file._id) ? prev : [...prev, file]));
      if (message) onChat(message);
    };
    const onGoals = ({ goals: g }) => setGoals(g);
    const onWb = ({ op, stroke }) => {
      if (op === 'stroke' && stroke) strokesRef.current.push(stroke);
      else if (op === 'clear') {
        strokesRef.current.length = 0;
        toast(`${firstName} cleared the whiteboard`, { icon: '🧽', id: 'wb-clear' });
      }
    };
    let typingTimer;
    const onTyping = ({ isTyping }) => {
      setTyping(isTyping);
      clearTimeout(typingTimer);
      if (isTyping) typingTimer = setTimeout(() => setTyping(false), 3000);
    };
    socket.on('meeting:chat', onChat);
    socket.on('meeting:file', onFile);
    socket.on('meeting:goals', onGoals);
    socket.on('meeting:wb', onWb);
    socket.on('meeting:typing', onTyping);
    return () => {
      clearTimeout(typingTimer);
      socket.off('meeting:chat', onChat);
      socket.off('meeting:file', onFile);
      socket.off('meeting:goals', onGoals);
      socket.off('meeting:wb', onWb);
      socket.off('meeting:typing', onTyping);
    };
  }, [socket, me._id, firstName]);

  // Full-screen mode.
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      toast.error('Full screen is not available here');
    }
  }, []);

  // Warn before closing the tab mid-meeting.
  useEffect(() => {
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const togglePanel = (name) => {
    setPanel((p) => (p === name ? null : name));
    if (name === 'chat') setUnread(0);
  };

  const toggleScreen = async () => {
    try {
      if (screenSharing) await conn.stopScreenShare();
      else if (await conn.startScreenShare()) toast.success('You are sharing your screen');
    } catch (err) {
      toast.error(err?.message || 'Screen sharing failed');
    }
  };

  const leave = () => {
    conn.leave();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onLeft?.();
  };

  const connState = !socketConnected
    ? 'offline'
    : joinState !== 'joined'
      ? 'connecting'
      : !peerId
        ? 'waiting'
        : rtcState === 'connected'
          ? 'online'
          : rtcState === 'disconnected'
            ? 'reconnecting'
            : rtcState === 'failed'
              ? 'failed'
              : 'connecting';
  const meetingStatus = peerId ? 'live' : 'waiting';
  const elapsed = useElapsed(liveAt || joinedAt);

  const localPreviewStream = useMemo(() => {
    if (!screenSharing || !conn.screenTrack) return media.stream;
    return new MediaStream([conn.screenTrack]);
  }, [screenSharing, conn.screenTrack, media.stream]);

  const waitingCard = (
    <div className="flex max-w-sm flex-col items-center gap-4 text-white">
      <div className="relative">
        <motion.span className="absolute -inset-3 rounded-full border-2 border-brand-400/40" animate={{ scale: [1, 1.15, 1], opacity: [0.6, 0.15, 0.6] }} transition={{ duration: 2.4, repeat: Infinity }} />
        <Avatar user={other} size="xl" />
      </div>
      <div>
        <p className="text-lg font-semibold">Waiting for {firstName} to join…</p>
        <p className="mt-1 text-sm text-white/60">We've notified them. Meanwhile you can set goals, write notes or prepare the whiteboard.</p>
      </div>
    </div>
  );

  const remoteTile = (
    <ParticipantVideo
      className="h-full w-full"
      stream={remoteStream}
      user={other}
      audioOn={peerMedia.audio}
      videoOn={peerMedia.video}
      screen={peerMedia.screen}
      connecting={Boolean(peerId) && rtcState !== 'connected'}
      placeholder={!peerId ? waitingCard : null}
    />
  );
  const localTile = (
    <ParticipantVideo
      className="h-full w-full"
      stream={localPreviewStream}
      user={me}
      isLocal
      audioOn={media.audioOn}
      videoOn={media.videoOn || screenSharing}
      screen={screenSharing}
      compact
    />
  );

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex h-[100dvh] flex-col overflow-hidden bg-navy-950 text-white"
    >
      {/* Top bar */}
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold sm:text-lg">{session.title}</h1>
          <p className="flex items-center gap-1.5 truncate text-xs text-white/60">
            {session.myRole === 'teacher' ? <GraduationCap size={12} /> : <BookOpen size={12} />}
            {session.myRole === 'teacher' ? 'Teaching' : 'Learning'} {session.skill?.name} with {other?.name}
          </p>
        </div>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', meetingStatus === 'live' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200')}>
          {meetingStatus === 'live' && <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 align-middle" />}
          {STATUS_LABEL[meetingStatus]}
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-mono text-xs tabular-nums text-white/85" title="Meeting duration">
          <Clock size={13} /> {elapsed}
        </span>
        <ConnectionIndicator state={connState} />
      </header>

      <div className="flex min-h-0 flex-1 gap-3 px-3 pb-3 sm:px-4">
        {/* Stage */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <AnimatePresence>
            {banner?.kind === 'joined' && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-emerald-500/90 px-4 py-1.5 text-sm font-medium text-white shadow-lg">
                <UserRoundPlus size={15} /> {firstName} joined, say hi!
              </motion.div>
            )}
          </AnimatePresence>

          {whiteboard ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
              <div className="min-h-[50vh] flex-1 lg:min-h-0">
                <SharedWhiteboard
                  roomId={roomId}
                  socket={socket}
                  strokesRef={strokesRef}
                  onClearRequest={() => window.confirm('Clear the whiteboard for both of you?')}
                />
              </div>
              <div className="flex shrink-0 gap-3 lg:w-56 lg:flex-col">
                <div className="aspect-video w-1/2 lg:w-full">{remoteTile}</div>
                <div className="aspect-video w-1/2 lg:w-full">{localTile}</div>
              </div>
            </div>
          ) : (
            <div className="relative min-h-0 flex-1">
              {remoteTile}
              <motion.div
                drag
                dragConstraints={{ left: -2000, right: 0, top: -2000, bottom: 0 }}
                dragMomentum={false}
                className="absolute bottom-3 right-3 z-10 aspect-video w-36 cursor-grab overflow-hidden rounded-2xl shadow-2xl ring-2 ring-white/20 active:cursor-grabbing sm:w-52 lg:w-64"
              >
                {localTile}
              </motion.div>
            </div>
          )}

          <div className="flex justify-center">
            <MeetingControls
              audioOn={media.audioOn}
              videoOn={media.videoOn}
              hasAudio={media.hasAudio}
              hasVideo={media.hasVideo}
              onToggleAudio={media.toggleAudio}
              onToggleVideo={media.toggleVideo}
              screenSharing={screenSharing}
              onToggleScreen={toggleScreen}
              canShareScreen={Boolean(navigator.mediaDevices?.getDisplayMedia)}
              whiteboardOpen={whiteboard}
              onToggleWhiteboard={() => setWhiteboard((v) => !v)}
              panel={panel}
              onTogglePanel={togglePanel}
              unreadChat={unread}
              fullscreen={fullscreen}
              onToggleFullscreen={toggleFullscreen}
              onLeave={leave}
            />
          </div>
        </main>

        {/* Side panel (kept mounted when hidden) */}
        <aside
          className={cn(
            'flex-col overflow-hidden rounded-2xl bg-surface text-navy-900 shadow-2xl',
            panel ? 'flex' : 'hidden',
            'fixed inset-x-2 bottom-2 top-16 z-30 lg:static lg:inset-auto lg:z-auto lg:w-[22rem] xl:w-96'
          )}
          aria-label={panel === 'chat' ? 'Chat and files' : 'Notes and goals'}
        >
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
            <h2 className="text-sm font-semibold">{panel === 'chat' ? 'Chat & files' : 'Notes & goals'}</h2>
            <button type="button" className="btn-ghost btn-sm px-2" onClick={() => setPanel(null)} aria-label="Close panel"><X size={16} /></button>
          </div>
          <div className={cn('min-h-0 flex-1', panel === 'chat' ? 'flex flex-col' : 'hidden')}>
            <MeetingChat roomId={roomId} socket={socket} me={me} messages={messages} files={files} typingName={typing ? firstName : null} />
          </div>
          <div className={cn('min-h-0 flex-1', panel === 'notes' ? 'flex flex-col' : 'hidden')}>
            <SharedNotes roomId={roomId} socket={socket} initialNotes={meeting.sharedNotes} goals={goals} partnerName={firstName} />
          </div>
        </aside>
      </div>
    </motion.div>
  );
}
