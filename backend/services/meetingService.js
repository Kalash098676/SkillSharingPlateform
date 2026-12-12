/**
 * Live study meetings: one private WebRTC room per study session.
 *
 * Session status → meeting availability
 *   proposed (Pending)                     → not available
 *   scheduled, not started (Confirmed)     → scheduled, waiting for activation (no room yet)
 *   scheduled + startedAt (Active)         → room created, both participants can join
 *   completed                              → room closed (status "completed")
 *   cancelled / rejected                   → room closed or never created
 *
 * The room is created exactly once per session (unique index on `session`), the first time
 * the session is seen as active: when a participant starts it, or lazily on read for sessions
 * started before this feature existed.
 */
import crypto from 'crypto';
import { Meeting, Session } from '../models/index.js';
import config from '../config/env.js';
import { notify } from './notificationService.js';
import { socketState, emitToUser, emitToAdmins } from './socketState.js';
import { sameId } from '../utils/helpers.js';

export const OPEN_MEETING_STATUS = ['scheduled', 'waiting', 'live'];
export const roomChannel = (roomId) => `meeting:${roomId}`;
export const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{32}$/;

/** 24 random bytes → 32 URL-safe characters (192 bits): not guessable or enumerable. */
const generateRoomId = () => crypto.randomBytes(24).toString('base64url');

export const meetingPath = (roomId) => `/meeting/${roomId}`;

export const isSessionActive = (s) => s?.status === 'scheduled' && Boolean(s.startedAt);

/** Tell open admin dashboards (Meeting Management) that a meeting was created or changed. */
export const announceToAdmins = (meeting) =>
  emitToAdmins('admin:meeting-updated', { id: meeting._id, sessionId: meeting.session?._id ?? meeting.session, status: meeting.status });

/** What a participant can do with the meeting for this session, enforced on the server. */
export function meetingAvailability(session, meeting) {
  if (meeting && !OPEN_MEETING_STATUS.includes(meeting.status)) return meeting.status; // completed | cancelled
  switch (session.status) {
    case 'proposed': return 'not_available';
    case 'rejected': return 'not_available';
    case 'cancelled': return 'cancelled';
    case 'completed': return 'completed';
    case 'scheduled': return session.startedAt ? 'available' : 'awaiting_activation';
    default: return 'not_available';
  }
}

// ---------------------------------------------------------------------------
// In-memory room state (ephemeral, never persisted: chat and whiteboard stay private)
// ---------------------------------------------------------------------------
const rooms = new Map(); // roomId -> { present: Map(userId -> socketId), media: Map(userId -> state), chat: [], strokes: [], touchedAt }

export function getRoom(roomId) {
  let room = rooms.get(roomId);
  if (!room) {
    room = { present: new Map(), media: new Map(), chat: [], strokes: [], touchedAt: Date.now(), notesTimer: null, pendingNotes: null };
    rooms.set(roomId, room);
  }
  room.touchedAt = Date.now();
  return room;
}

export const peekRoom = (roomId) => rooms.get(roomId);

/** Drop state of rooms nobody has been in for 12 hours (sessions that were never completed). */
export function pruneIdleRooms() {
  const cutoff = Date.now() - 12 * 3600000;
  for (const [id, room] of rooms) if (!room.present.size && room.touchedAt < cutoff) rooms.delete(id);
}

function dropRoom(roomId) {
  const room = rooms.get(roomId);
  if (room?.notesTimer) clearTimeout(room.notesTimer);
  rooms.delete(roomId);
}

// ---------------------------------------------------------------------------
// ICE servers (TURN credentials never ship in frontend code)
// ---------------------------------------------------------------------------
export function iceServersFor(userId) {
  const { stunUrls, turnUrls, turnSecret, turnUsername, turnCredential, turnTtlSeconds } = config.meeting;
  const servers = [];
  if (stunUrls.length) servers.push({ urls: stunUrls });
  if (turnUrls.length) {
    if (turnSecret) {
      // coturn REST API: time-limited username "expiry:userId", credential = base64(HMAC-SHA1(secret, username)).
      const username = `${Math.floor(Date.now() / 1000) + turnTtlSeconds}:${userId}`;
      const credential = crypto.createHmac('sha1', turnSecret).update(username).digest('base64');
      servers.push({ urls: turnUrls, username, credential });
    } else if (turnUsername && turnCredential) {
      servers.push({ urls: turnUrls, username: turnUsername, credential: turnCredential });
    }
  }
  return servers;
}

export const turnConfigured = () => config.meeting.turnUrls.length > 0 && Boolean(config.meeting.turnSecret || (config.meeting.turnUsername && config.meeting.turnCredential));

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

/** Tell both participants their room is open (once per session: called when the session starts). */
export async function announceMeetingReady(session, meeting) {
  const teacher = session.teacher?._id ?? session.teacher;
  const learner = session.learner?._id ?? session.learner;
  for (const uid of [teacher, learner]) {
    await notify(uid, {
      type: 'meeting_ready',
      title: 'Your study meeting room is ready 🎥',
      message: `“${session.title}” is live. Join the meeting to study together.`,
      link: meetingPath(meeting.roomId),
    });
    emitToUser(uid, 'meeting:updated', { sessionId: session._id, roomId: meeting.roomId, status: meeting.status });
  }
}

/**
 * Return the session's meeting, creating it once the session is confirmed (status "scheduled", started or not).
 * Creation does not open the room: who may enter is decided by meetingAvailability()/accessError(), which
 * require the session to be started. Idempotent and race-safe: concurrent callers converge on the single
 * document the unique index allows.
 *
 * Participants are told the room is ready only when it is joinable: on creation for an already-started
 * session (backfill / lazy repair), otherwise by startSession via announceMeetingReady().
 * Pass { announceReady: false } when the caller announces itself.
 */
export async function ensureMeetingForSession(session, { announceReady = true } = {}) {
  const existing = await Meeting.findOne({ session: session._id });
  if (existing) {
    if (!session.meeting) await Session.updateOne({ _id: session._id }, { meeting: existing._id });
    return { meeting: existing, created: false };
  }
  if (session.status !== 'scheduled') return { meeting: null, created: false };

  const teacher = session.teacher?._id ?? session.teacher;
  const learner = session.learner?._id ?? session.learner;
  const roomId = generateRoomId();
  let meeting;
  try {
    meeting = await Meeting.create({
      session: session._id,
      roomId,
      meetingUrl: `${config.meeting.baseUrl}${meetingPath(roomId)}`,
      participants: [teacher, learner],
      scheduledFor: session.scheduledDate,
      participantState: [{ user: teacher }, { user: learner }],
    });
  } catch (err) {
    if (err.code !== 11000) throw err;
    meeting = await Meeting.findOne({ session: session._id }); // another request created it first
    if (!meeting) throw err;
    await Session.updateOne({ _id: session._id }, { meeting: meeting._id });
    return { meeting, created: false };
  }
  await Session.updateOne({ _id: session._id }, { meeting: meeting._id });
  announceToAdmins(meeting);
  if (announceReady && isSessionActive(session)) await announceMeetingReady(session, meeting);
  return { meeting, created: true };
}

/** Keep the meeting's time in step with its session after a reschedule. */
export async function syncMeetingSchedule(sessionId, scheduledFor) {
  const meeting = await Meeting.findOneAndUpdate(
    { session: sessionId, status: { $in: OPEN_MEETING_STATUS } },
    { $set: { scheduledFor } },
    { returnDocument: 'after', projection: { _id: 1, session: 1, status: 1, scheduledFor: 1 } }
  );
  if (meeting) announceToAdmins(meeting);
  return meeting;
}

/**
 * Create the missing meeting of every confirmed session (status "scheduled", started or not) that has none:
 * sessions confirmed before meetings were created at confirmation, by an older deployment, or whose creation
 * failed. Safe to call repeatedly.
 */
let lastBackfillAt = 0;
export async function ensureMeetingsForActiveSessions({ minIntervalMs = 0 } = {}) {
  if (Date.now() - lastBackfillAt < minIntervalMs) return 0;
  lastBackfillAt = Date.now();
  const sessions = await Session.find({ status: 'scheduled', meeting: null })
    .select('teacher learner title scheduledDate status startedAt meeting')
    .limit(200);
  let created = 0;
  for (const s of sessions) {
    try {
      if ((await ensureMeetingForSession(s)).created) created += 1;
    } catch (err) {
      console.error(`Could not create the meeting of session ${s._id}:`, err.message);
    }
  }
  return created;
}

// ---------------------------------------------------------------------------
// Presence
// ---------------------------------------------------------------------------

/** Persist one participant joining or leaving, and derive the meeting status from who is in the room. */
export async function recordPresence(meeting, userId, joined) {
  const room = getRoom(meeting.roomId);
  const now = new Date();
  const set = joined
    ? { 'participantState.$.inRoom': true, 'participantState.$.lastJoinedAt': now }
    : { 'participantState.$.inRoom': false, 'participantState.$.lastLeftAt': now };
  const update = { $set: set };
  if (joined) Object.assign(update, { $inc: { 'participantState.$.joinCount': 1 }, $min: { 'participantState.$.firstJoinedAt': now } });
  await Meeting.updateOne({ _id: meeting._id, 'participantState.user': userId }, update);

  const status = room.present.size >= 2 ? 'live' : room.present.size === 1 ? 'waiting' : 'scheduled';
  const statusUpdate = { $set: { status } };
  if (status === 'live') statusUpdate.$min = { liveAt: now };
  const updated = await Meeting.findOneAndUpdate({ _id: meeting._id, status: { $in: OPEN_MEETING_STATUS } }, statusUpdate, { returnDocument: 'after' });
  if (updated) {
    for (const uid of updated.participants) emitToUser(uid, 'meeting:updated', { sessionId: updated.session, roomId: updated.roomId, status });
    announceToAdmins(updated);
  }
  return updated;
}

/** After a restart nobody is connected: clear stale presence flags. */
export async function resetMeetingPresence() {
  await Meeting.updateMany(
    { status: { $in: ['waiting', 'live'] } },
    { $set: { status: 'scheduled', 'participantState.$[].inRoom': false } }
  );
}

// ---------------------------------------------------------------------------
// Closing
// ---------------------------------------------------------------------------

/**
 * Close a meeting (completed or cancelled): persist, eject every socket from the room,
 * drop the in-memory chat/whiteboard, and tell both participants.
 */
export async function closeMeeting(meetingId, status, { reason = '', by, notifyParticipants = false } = {}) {
  if (!meetingId) return null;
  const now = new Date();
  const meeting = await Meeting.findOneAndUpdate(
    { _id: meetingId, status: { $in: OPEN_MEETING_STATUS } },
    { $set: { status, endedAt: now, closedReason: String(reason).slice(0, 500), 'participantState.$[].inRoom': false, ...(by && status === 'cancelled' ? { cancelledBy: by } : {}) } },
    { returnDocument: 'after' }
  ).populate('session', 'title');
  if (!meeting) return null;

  const io = socketState.io;
  if (io) {
    const channel = roomChannel(meeting.roomId);
    io.to(channel).emit('meeting:closed', { roomId: meeting.roomId, status, reason: meeting.closedReason });
    const sockets = await io.in(channel).fetchSockets();
    for (const s of sockets) if (s.data.meetingRoom === meeting.roomId) s.data.meetingRoom = null;
    io.in(channel).socketsLeave(channel);
  }
  dropRoom(meeting.roomId);
  announceToAdmins(meeting);

  for (const uid of meeting.participants) {
    emitToUser(uid, 'meeting:updated', { sessionId: meeting.session?._id, roomId: meeting.roomId, status });
    emitToUser(uid, 'session:updated', { id: meeting.session?._id });
    if (notifyParticipants && status === 'cancelled') {
      await notify(uid, {
        type: 'meeting_cancelled',
        title: 'Study meeting cancelled',
        message: `The meeting for “${meeting.session?.title || 'your session'}” was cancelled.${reason ? ` Reason: ${reason}` : ''}`.slice(0, 500),
        link: '/sessions',
      });
    }
  }
  return meeting;
}

/** Close the meetings of sessions that a cascade (exchange ended, match cancelled…) just cancelled. */
export async function closeMeetingsForExchange(exchangeId, reason = 'The exchange was ended') {
  const sessions = await Session.find({ exchangeRequest: exchangeId, status: { $in: ['cancelled', 'rejected', 'completed'] }, meeting: { $exists: true } }).select('meeting status');
  for (const s of sessions) {
    await closeMeeting(s.meeting, s.status === 'completed' ? 'completed' : 'cancelled', { reason, notifyParticipants: s.status !== 'completed' });
  }
}

/** Whether `userId` may enter this meeting right now. Returns an error message or null. */
export function accessError(meeting, session, userId) {
  if (!meeting || !meeting.participants.some((p) => sameId(p, userId))) return 'Meeting not found';
  if (meeting.status === 'completed') return 'This study meeting has ended.';
  if (meeting.status === 'cancelled') return 'This study meeting was cancelled.';
  if (!session) return 'Meeting not found';
  if (session.status === 'completed') return 'This study session is completed.';
  if (session.status === 'proposed') return 'The new time for this session must be confirmed before the room can open.';
  if (session.status !== 'scheduled') return `This study session is ${session.status}.`;
  if (!session.startedAt) return 'This session has not started yet. The room opens when one of you starts it.';
  return null;
}
