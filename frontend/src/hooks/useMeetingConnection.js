import { useCallback, useEffect, useRef, useState } from 'react';
import { useSocket } from '../context/SocketContext';

const DEFAULT_PEER_MEDIA = { audio: true, video: true, screen: false };

/**
 * One-to-one WebRTC call for a meeting room, signaled through Socket.IO.
 *
 * Connection setup is deterministic: per pair, the participant with the larger user id is the caller.
 * Whenever the partner (re)appears the caller starts a fresh RTCPeerConnection; the other side never
 * starts one, it answers the newest offer. Every connection has an id, and each signal names the
 * sender's connection (pc) and the receiver's connection it answers (to), so messages for a replaced
 * connection are dropped. This converges however the join events interleave (simultaneous joins,
 * reloads, reconnects). Later renegotiation (screen sharing, ICE restarts) may come from either side
 * and uses the "perfect negotiation" pattern, with the same fixed polite/impolite roles.
 * Re-joins after a socket reconnect, restarts ICE when the network path fails, and tears every
 * RTCPeerConnection down when the peer leaves, the room closes or the component unmounts.
 */
export default function useMeetingConnection({ roomId, iceServers, localStream, myId, audioOn, videoOn, onPeerJoined, onPeerLeft, onIssue }) {
  const { socket, connected } = useSocket();
  const [joinState, setJoinState] = useState('joining'); // joining | joined | error | replaced
  const [joinError, setJoinError] = useState(null);
  const [initial, setInitial] = useState(null); // join acknowledgement: chat, strokes, media, status…
  const [peerId, setPeerId] = useState(null);
  const [peerMedia, setPeerMedia] = useState(DEFAULT_PEER_MEDIA);
  const [remoteStream, setRemoteStream] = useState(null);
  const [rtcState, setRtcState] = useState('new');
  const [closed, setClosed] = useState(null); // { status, reason } once the meeting is closed
  const [screenSharing, setScreenSharing] = useState(false);

  const pcRef = useRef(null);
  const politeRef = useRef(false);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const queueRef = useRef(Promise.resolve());
  const localRef = useRef(localStream);
  const screenTrackRef = useRef(null);
  const disconnectTimer = useRef(null);
  const mediaRef = useRef({ audio: audioOn, video: videoOn, screen: false });
  const callbacks = useRef({ onPeerJoined, onPeerLeft, onIssue });
  callbacks.current = { onPeerJoined, onPeerLeft, onIssue };
  localRef.current = localStream;

  // Every peer connection has its own id. Signals carry the sender's id (pc) and the id of the receiver's
  // connection they answer (to), so messages meant for a connection that was since replaced (both sides
  // rebuilding at nearly the same moment) are dropped instead of corrupting the new one.
  const send = useCallback((pc, data) => socket?.emit('meeting:signal', { roomId, data: { ...data, pc: pc.sbId, to: pc.sbRemote || null } }), [socket, roomId]);

  const reportIssue = useCallback((type, detail = '') => {
    socket?.emit('meeting:issue', { roomId, type, detail: String(detail).slice(0, 300) });
    callbacks.current.onIssue?.(type, detail);
  }, [socket, roomId]);

  const closePeer = useCallback(() => {
    clearTimeout(disconnectTimer.current);
    const pc = pcRef.current;
    pcRef.current = null;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onnegotiationneeded = null;
      pc.onconnectionstatechange = null;
      pc.close();
    }
    setRemoteStream(null);
    setRtcState('new');
  }, []);

  const createPeer = useCallback((otherId) => {
    closePeer();
    const pc = new RTCPeerConnection({ iceServers: iceServers || [] });
    pc.sbId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    pc.sbRemote = null; // bound to the partner's connection id on the first signal from it
    pcRef.current = pc;
    politeRef.current = String(myId) < String(otherId);
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    // (The signal queue is not reset here: a handler may be mid-flight, and later signals must wait for it.)

    const local = localRef.current;
    const msid = local || new MediaStream();
    local?.getAudioTracks().forEach((t) => pc.addTrack(t, msid));
    const videoTrack = screenTrackRef.current || local?.getVideoTracks()[0];
    if (videoTrack) pc.addTrack(videoTrack, msid);
    // Still receive the partner's audio/video when we have no mic/camera (denied or missing); this also
    // guarantees the caller always has something to offer.
    if (!local?.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'recvonly' });
    if (!videoTrack) pc.addTransceiver('video', { direction: 'recvonly' });

    let remote = null;
    pc.ontrack = ({ track, streams }) => {
      remote = streams[0] || remote || new MediaStream();
      if (!remote.getTracks().includes(track)) remote.addTrack(track);
      const bump = () => setRemoteStream(remote);
      remote.onremovetrack = () => setRemoteStream(new MediaStream(remote.getTracks()));
      track.onunmute = bump;
      setRemoteStream(remote);
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) send(pc, { candidate: candidate.toJSON() });
    };
    pc.onnegotiationneeded = async () => {
      try {
        makingOfferRef.current = true;
        await pc.setLocalDescription();
        send(pc, { description: pc.localDescription.toJSON() });
      } catch (err) {
        console.warn('Negotiation failed', err);
      } finally {
        makingOfferRef.current = false;
      }
    };
    pc.onconnectionstatechange = () => {
      if (pcRef.current !== pc) return;
      const state = pc.connectionState;
      setRtcState(state);
      clearTimeout(disconnectTimer.current);
      if (state === 'disconnected') {
        // Brief network blips often recover by themselves; restart ICE if this one doesn't.
        disconnectTimer.current = setTimeout(() => {
          if (pcRef.current === pc && pc.connectionState === 'disconnected') {
            reportIssue('reconnecting', 'Peer connection disconnected; restarting ICE');
            pc.restartIce();
          }
        }, 4000);
      } else if (state === 'failed') {
        reportIssue('connection_failed', `ICE failed (${(iceServers || []).some((s) => String(s.urls).includes('turn')) ? 'TURN available' : 'no TURN server'})`);
        pc.restartIce();
      }
    };
    return pc;
  }, [closePeer, iceServers, myId, send, reportIssue]);

  const isCaller = useCallback((otherId) => String(myId) > String(otherId), [myId]);

  const handleSignal = useCallback(async ({ from, data }) => {
    let pc = pcRef.current;
    const isOffer = data.description?.type === 'offer';
    if (!pc) {
      if (!isOffer) return; // candidate/answer for a connection that no longer exists
      setPeerId(from);
      pc = createPeer(from);
    } else if (data.to && data.to !== pc.sbId) {
      return; // meant for one of our connections that has since been replaced
    } else if (data.pc && pc.sbRemote && data.pc !== pc.sbRemote) {
      // From a different connection of the partner's than the one ours is paired with.
      // A fresh offer from the caller replaces our connection; anything else is stale.
      if (!isOffer || isCaller(from)) return;
      pc = createPeer(from);
    }
    if (data.pc && !pc.sbRemote) pc.sbRemote = data.pc;
    try {
      if (data.description) {
        const offerCollision = data.description.type === 'offer' && (makingOfferRef.current || pc.signalingState !== 'stable');
        ignoreOfferRef.current = !politeRef.current && offerCollision;
        if (ignoreOfferRef.current) return;
        await pc.setRemoteDescription(data.description);
        if (data.description.type === 'offer') {
          await pc.setLocalDescription();
          send(pc, { description: pc.localDescription.toJSON() });
        }
      } else if (data.candidate) {
        try {
          await pc.addIceCandidate(data.candidate);
        } catch (err) {
          if (!ignoreOfferRef.current) console.warn('Could not add ICE candidate', err);
        }
      }
    } catch (err) {
      console.warn('Signaling error', err);
    }
  }, [createPeer, send, isCaller]);

  // The partner is (now) in the room: the caller opens a fresh connection; the other side waits for its offer.
  const connectTo = useCallback((otherId) => {
    if (isCaller(otherId)) createPeer(otherId);
  }, [isCaller, createPeer]);

  const sendMediaState = useCallback(() => {
    socket?.emit('meeting:media-state', { roomId, ...mediaRef.current });
  }, [socket, roomId]);

  // Keep the partner informed about mic / camera / screen state.
  useEffect(() => {
    mediaRef.current = { audio: audioOn, video: videoOn, screen: screenSharing };
    if (joinState === 'joined') sendMediaState();
  }, [audioOn, videoOn, screenSharing, joinState, sendMediaState]);

  // Join (and re-join after every socket reconnect).
  useEffect(() => {
    if (!socket || !connected || !roomId || closed) return undefined;
    let cancelled = false;
    setJoinState((s) => (s === 'replaced' ? s : 'joining'));
    socket.emit('meeting:join', { roomId }, (res) => {
      if (cancelled) return;
      if (!res?.ok) {
        setJoinState('error');
        setJoinError(res?.message || 'Could not join the meeting.');
        return;
      }
      setJoinState('joined');
      setJoinError(null);
      setInitial(res);
      socket.emit('meeting:media-state', { roomId, ...mediaRef.current });
      const other = res.peers?.[0] || null;
      setPeerId(other);
      setPeerMedia(other ? { ...DEFAULT_PEER_MEDIA, ...(res.media?.[other] || {}) } : DEFAULT_PEER_MEDIA);
      if (other) connectTo(other);
      else closePeer();
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, connected, roomId, closed]);

  // Socket events for this room.
  useEffect(() => {
    if (!socket) return undefined;
    const onJoined = ({ userId, name }) => {
      setPeerId(userId);
      setPeerMedia(DEFAULT_PEER_MEDIA);
      connectTo(userId); // fresh connection every time the partner (re)enters
      socket.emit('meeting:media-state', { roomId, ...mediaRef.current });
      callbacks.current.onPeerJoined?.(userId, name);
    };
    const onLeft = ({ userId, reason }) => {
      setPeerId((cur) => (cur === userId ? null : cur));
      closePeer();
      callbacks.current.onPeerLeft?.(userId, reason);
    };
    const onSignal = (msg) => {
      queueRef.current = queueRef.current.then(() => handleSignal(msg)).catch(() => {});
    };
    const onMedia = ({ userId, audio, video, screen }) => setPeerMedia((m) => ({ ...m, audio, video, screen, _for: userId }));
    const onClosed = ({ roomId: rid, status, reason }) => {
      if (rid !== roomId) return;
      closePeer();
      setClosed({ status, reason });
    };
    const onReplaced = ({ roomId: rid }) => {
      if (rid !== roomId) return;
      closePeer();
      setJoinState('replaced');
    };
    socket.on('meeting:peer-joined', onJoined);
    socket.on('meeting:peer-left', onLeft);
    socket.on('meeting:signal', onSignal);
    socket.on('meeting:media-state', onMedia);
    socket.on('meeting:closed', onClosed);
    socket.on('meeting:replaced', onReplaced);
    return () => {
      socket.off('meeting:peer-joined', onJoined);
      socket.off('meeting:peer-left', onLeft);
      socket.off('meeting:signal', onSignal);
      socket.off('meeting:media-state', onMedia);
      socket.off('meeting:closed', onClosed);
      socket.off('meeting:replaced', onReplaced);
    };
  }, [socket, roomId, connectTo, closePeer, handleSignal]);

  // Leave + release everything when the room unmounts.
  useEffect(() => () => {
    socket?.emit('meeting:leave', {});
    screenTrackRef.current?.stop();
    screenTrackRef.current = null;
    closePeer();
  }, [socket, closePeer]);

  const stopScreenShare = useCallback(async () => {
    const screen = screenTrackRef.current;
    if (!screen) return;
    screenTrackRef.current = null;
    const pc = pcRef.current;
    const sender = pc?.getSenders().find((s) => s.track === screen);
    const camera = localRef.current?.getVideoTracks()[0];
    try {
      if (sender) {
        if (camera) await sender.replaceTrack(camera);
        else pc.removeTrack(sender); // triggers renegotiation
      }
    } catch (err) {
      console.warn(err);
    }
    screen.stop();
    setScreenSharing(false);
  }, []);

  const startScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Screen sharing is not supported in this browser.');
    let display;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
    } catch (err) {
      if (err?.name === 'NotAllowedError') return false; // user closed the picker
      reportIssue('screen_share_failed', err?.message || err?.name);
      throw err;
    }
    const track = display.getVideoTracks()[0];
    if ('contentHint' in track) track.contentHint = 'detail'; // favour sharp text over motion
    screenTrackRef.current = track;
    track.onended = () => stopScreenShare(); // the browser's own "Stop sharing" button
    const pc = pcRef.current;
    if (pc) {
      const camera = localRef.current?.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track && s.track === camera) || pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(track);
      else pc.addTrack(track, localRef.current || new MediaStream());
    }
    setScreenSharing(true);
    return true;
  }, [reportIssue, stopScreenShare]);

  const leave = useCallback(() => {
    socket?.emit('meeting:leave', {});
    screenTrackRef.current?.stop();
    screenTrackRef.current = null;
    closePeer();
  }, [socket, closePeer]);

  return {
    socket,
    socketConnected: connected,
    joinState,
    joinError,
    initial,
    peerId,
    peerMedia,
    remoteStream,
    rtcState,
    closed,
    screenSharing,
    screenTrack: screenTrackRef.current,
    startScreenShare,
    stopScreenShare,
    leave,
    reportIssue,
  };
}
