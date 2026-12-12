/**
 * Socket.IO events for live study meetings: WebRTC signaling relay, presence, chat,
 * shared notes, session goals and the collaborative whiteboard.
 *
 * A socket may act on a room only after `meeting:join` verified (against the database) that its
 * user is one of the two participants and that the session is active. That check is repeated on
 * every join, so a closed/cancelled meeting can't be re-entered with an old link.
 */
import crypto from 'crypto';
import { Meeting, Session } from '../models/index.js';
import { notify } from './notificationService.js';
import {
  ROOM_ID_PATTERN, roomChannel, getRoom, peekRoom, recordPresence, accessError, pruneIdleRooms, meetingPath, OPEN_MEETING_STATUS, announceToAdmins,
} from './meetingService.js';

const MAX_CHAT = 200;
const MAX_STROKES = 3000;
const MAX_GOALS = 50;
const ISSUE_TYPES = ['connection_failed', 'reconnecting', 'media_denied', 'media_unavailable', 'screen_share_failed', 'other'];
const COLOR = /^#[0-9a-fA-F]{6}$/;

// Throttle "joined/left" bell notifications so a flaky connection doesn't flood the other participant.
const lastPresenceNotice = new Map(); // `${roomId}:${userId}:${kind}` -> ms
function shouldNotice(key, ms = 90000) {
  const last = lastPresenceNotice.get(key) || 0;
  if (Date.now() - last < ms) return false;
  lastPresenceNotice.set(key, Date.now());
  if (lastPresenceNotice.size > 5000) lastPresenceNotice.clear();
  return true;
}

const reply = (ack, payload) => { if (typeof ack === 'function') ack(payload); };

function validStroke(s) {
  if (!s || typeof s !== 'object') return null;
  const points = Array.isArray(s.points) ? s.points.slice(0, 4000) : [];
  if (points.length < 2 || points.length % 2) return null;
  if (!points.every((n) => typeof n === 'number' && n >= 0 && n <= 1)) return null;
  return {
    id: String(s.id || crypto.randomUUID()).slice(0, 40),
    tool: s.tool === 'eraser' ? 'eraser' : 'pen',
    color: COLOR.test(s.color) ? s.color : '#1e1b4b',
    size: Math.min(40, Math.max(1, Number(s.size) || 3)),
    points: points.map((n) => Math.round(n * 10000) / 10000),
  };
}

export function registerMeetingHandlers(io, socket) {
  const uid = socket.data.userId;
  const D = (...m) => process.env.DEBUG_MEETINGS && console.log('[MTG]', new Date().toISOString().slice(17, 23), socket.data.name, socket.id.slice(0, 5), ...m);
  socket.on('disconnect', (r) => D('disconnect', r));
  const inRoom = (roomId) => typeof roomId === 'string' && socket.data.meetingRoom === roomId;

  // Simple per-socket rate limit for chatty events.
  const buckets = new Map();
  const allow = (key, max, windowMs) => {
    const now = Date.now();
    const b = buckets.get(key) || { n: 0, reset: now + windowMs };
    if (now > b.reset) { b.n = 0; b.reset = now + windowMs; }
    b.n += 1;
    buckets.set(key, b);
    return b.n <= max;
  };

  async function leave(reason = 'left') {
    const roomId = socket.data.meetingRoom;
    D('leave()', reason, 'inRoom=', Boolean(roomId), roomId && peekRoom(roomId)?.present.get(uid));
    if (!roomId) return;
    socket.data.meetingRoom = null;
    socket.leave(roomChannel(roomId));
    const room = peekRoom(roomId);
    if (!room || room.present.get(uid) !== socket.id) return; // replaced by a newer tab/socket of the same user
    room.present.delete(uid);
    room.media.delete(uid);
    socket.to(roomChannel(roomId)).emit('meeting:peer-left', { userId: uid, reason });
    const meeting = await Meeting.findOne({ roomId }).select('participants roomId status session');
    if (!meeting || !OPEN_MEETING_STATUS.includes(meeting.status)) return;
    await recordPresence(meeting, uid, false);
    const other = meeting.participants.find((p) => String(p) !== uid);
    if (other && shouldNotice(`${roomId}:${uid}:left`)) {
      await notify(other, { type: 'meeting_left', title: `${socket.data.name} left the study meeting`, message: 'They can rejoin any time while the session is active.', link: meetingPath(roomId) });
    }
  }

  socket.on('meeting:join', async ({ roomId } = {}, ack) => {
    D('join start');
    try {
      if (typeof roomId !== 'string' || !ROOM_ID_PATTERN.test(roomId)) return reply(ack, { ok: false, message: 'Meeting not found' });
      const meeting = await Meeting.findOne({ roomId }).select('participants roomId status session liveAt participantState');
      const session = meeting ? await Session.findById(meeting.session).select('status startedAt title') : null;
      const error = accessError(meeting, session, uid);
      if (error) return reply(ack, { ok: false, message: error });

      if (socket.data.meetingRoom && socket.data.meetingRoom !== roomId) await leave('switched');

      const room = getRoom(roomId);
      // The same user joining from another tab/device replaces the older connection.
      const previous = room.present.get(uid);
      if (previous && previous !== socket.id) {
        const old = io.sockets.sockets.get(previous);
        if (old) {
          old.emit('meeting:replaced', { roomId });
          old.data.meetingRoom = null;
          old.leave(roomChannel(roomId));
        }
      }
      room.present.set(uid, socket.id);
      socket.join(roomChannel(roomId));
      socket.data.meetingRoom = roomId;
      pruneIdleRooms();

      const updated = await recordPresence(meeting, uid, true);
      socket.to(roomChannel(roomId)).emit('meeting:peer-joined', { userId: uid, name: socket.data.name });
      D('join done; emitted peer-joined to', [...(io.sockets.adapter.rooms.get(roomChannel(roomId)) || [])].map((id) => io.sockets.sockets.get(id)?.data.name + ':' + id.slice(0, 5)), 'present', [...room.present.entries()].map(([u, sid]) => u.slice(-4) + ':' + sid.slice(0, 5)));

      const other = meeting.participants.find((p) => String(p) !== uid);
      if (other && !room.present.has(String(other)) && shouldNotice(`${roomId}:${uid}:joined`)) {
        await notify(other, { type: 'meeting_joined', title: `${socket.data.name} joined your study meeting`, message: `“${session.title}”: they're waiting for you.`, link: meetingPath(roomId) });
      } else if (other && room.present.has(String(other))) {
        shouldNotice(`${roomId}:${uid}:joined`); // in-room toast covers it; keep the throttle window fresh
      }

      reply(ack, {
        ok: true,
        status: updated?.status || meeting.status,
        liveAt: updated?.liveAt || meeting.liveAt || null,
        peers: [...room.present.keys()].filter((id) => id !== uid),
        media: Object.fromEntries(room.media),
        chat: room.chat,
        strokes: room.strokes,
      });
    } catch (err) {
      console.error('meeting:join failed', err.message);
      reply(ack, { ok: false, message: 'Could not join the meeting. Please try again.' });
    }
  });

  socket.on('meeting:leave', async (_payload, ack) => {
    D('meeting:leave event');
    try { await leave('left'); } catch { /* ignore */ }
    reply(ack, { ok: true });
  });

  // WebRTC signaling: SDP offers/answers and ICE candidates relayed to the other participant only.
  socket.on('meeting:signal', ({ roomId, data } = {}) => {
    if (!inRoom(roomId) || !data || typeof data !== 'object') return;
    if (!allow('signal', 400, 10000)) return;
    socket.to(roomChannel(roomId)).emit('meeting:signal', { from: uid, data });
  });

  socket.on('meeting:media-state', ({ roomId, audio, video, screen } = {}) => {
    if (!inRoom(roomId)) return;
    const state = { audio: Boolean(audio), video: Boolean(video), screen: Boolean(screen) };
    getRoom(roomId).media.set(uid, state);
    socket.to(roomChannel(roomId)).emit('meeting:media-state', { userId: uid, ...state });
  });

  socket.on('meeting:chat', ({ roomId, text } = {}, ack) => {
    if (!inRoom(roomId)) return reply(ack, { ok: false });
    const clean = String(text || '').trim().slice(0, 2000);
    if (!clean) return reply(ack, { ok: false });
    if (!allow('chat', 8, 5000)) return reply(ack, { ok: false, message: 'You are sending messages too quickly.' });
    const room = getRoom(roomId);
    const msg = { id: crypto.randomUUID(), kind: 'text', userId: uid, name: socket.data.name, text: clean, at: new Date().toISOString() };
    room.chat.push(msg);
    if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
    io.to(roomChannel(roomId)).emit('meeting:chat', msg);
    reply(ack, { ok: true });
  });

  socket.on('meeting:typing', ({ roomId, isTyping } = {}) => {
    if (!inRoom(roomId)) return;
    socket.to(roomChannel(roomId)).emit('meeting:typing', { userId: uid, isTyping: Boolean(isTyping) });
  });

  // Shared notes: last-write-wins full text, persisted at most once a second.
  socket.on('meeting:notes', ({ roomId, text } = {}) => {
    if (!inRoom(roomId) || typeof text !== 'string') return;
    if (!allow('notes', 40, 10000)) return;
    const value = text.slice(0, 20000);
    socket.to(roomChannel(roomId)).emit('meeting:notes', { text: value, by: uid });
    const room = getRoom(roomId);
    room.pendingNotes = value;
    if (!room.notesTimer) {
      room.notesTimer = setTimeout(() => {
        room.notesTimer = null;
        const pending = room.pendingNotes;
        room.pendingNotes = null;
        if (pending !== null) Meeting.updateOne({ roomId, status: { $in: OPEN_MEETING_STATUS } }, { sharedNotes: pending }).catch(() => {});
      }, 1000);
    }
  });

  socket.on('meeting:goal', async ({ roomId, action, text, id } = {}, ack) => {
    try {
      if (!inRoom(roomId)) return reply(ack, { ok: false });
      if (!allow('goal', 20, 10000)) return reply(ack, { ok: false, message: 'Slow down a little.' });
      const filter = { roomId, status: { $in: OPEN_MEETING_STATUS } };
      let update;
      if (action === 'add') {
        const clean = String(text || '').trim().slice(0, 200);
        if (!clean) return reply(ack, { ok: false });
        Object.assign(filter, { [`goals.${MAX_GOALS - 1}`]: { $exists: false } });
        update = { $push: { goals: { text: clean, addedBy: uid } } };
      } else if (action === 'toggle' && typeof id === 'string') {
        const doc = await Meeting.findOne({ ...filter, 'goals._id': id }).select('goals.$');
        if (!doc) return reply(ack, { ok: false });
        Object.assign(filter, { 'goals._id': id });
        update = { $set: { 'goals.$.done': !doc.goals[0].done } };
      } else if (action === 'remove' && typeof id === 'string') {
        update = { $pull: { goals: { _id: id } } };
      } else return reply(ack, { ok: false });
      const meeting = await Meeting.findOneAndUpdate(filter, update, { returnDocument: 'after', runValidators: true }).select('goals');
      if (!meeting) return reply(ack, { ok: false, message: action === 'add' ? `Up to ${MAX_GOALS} goals per session.` : 'Goal not found' });
      io.to(roomChannel(roomId)).emit('meeting:goals', { goals: meeting.goals });
      reply(ack, { ok: true });
    } catch {
      reply(ack, { ok: false });
    }
  });

  socket.on('meeting:wb', ({ roomId, op, stroke } = {}) => {
    if (!inRoom(roomId)) return;
    const room = getRoom(roomId);
    if (op === 'stroke') {
      if (!allow('wb', 120, 10000)) return;
      const clean = validStroke(stroke);
      if (!clean) return;
      room.strokes.push(clean);
      if (room.strokes.length > MAX_STROKES) room.strokes.splice(0, room.strokes.length - MAX_STROKES);
      socket.to(roomChannel(roomId)).emit('meeting:wb', { op: 'stroke', stroke: clean });
    } else if (op === 'clear') {
      room.strokes = [];
      socket.to(roomChannel(roomId)).emit('meeting:wb', { op: 'clear', by: uid });
    }
  });

  // Technical diagnostics for the admin "issues" view. Contains no conversation content.
  socket.on('meeting:issue', async ({ roomId, type, detail } = {}) => {
    if (!inRoom(roomId) || !ISSUE_TYPES.includes(type)) return;
    if (!allow('issue', 5, 60000)) return;
    const flagged = await Meeting.findOneAndUpdate(
      { roomId },
      { $push: { issues: { $each: [{ type, detail: String(detail || '').slice(0, 300), user: uid, at: new Date() }], $slice: -50 } } },
      { projection: { _id: 1, session: 1, status: 1 } }
    ).catch(() => null);
    if (flagged) announceToAdmins(flagged);
  });

  socket.on('disconnect', () => {
    leave('disconnected').catch(() => {});
  });
}
