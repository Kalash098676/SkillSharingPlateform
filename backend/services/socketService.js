import { Server } from 'socket.io';
import { Conversation, Message, User } from '../models/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { isValidId } from '../utils/helpers.js';
import { socketState } from './socketState.js';
import { registerMeetingHandlers } from './meetingSocket.js';

export function initSocket(httpServer, corsOrigins) {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigins, credentials: true },
  });
  socketState.io = io;

  // Every socket must present a valid JWT.
  io.use(async (socket, next) => {
    try {
      const user = await authenticateToken(socket.handshake.auth?.token);
      socket.data.userId = String(user._id);
      socket.data.name = user.name;
      socket.data.role = user.role;
      socket.data.conversations = new Set(); // conversations this socket is verified for
      next();
    } catch (err) {
      next(new Error(err.message || 'Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const uid = socket.data.userId;
    socket.join(`user:${uid}`);
    if (socket.data.role === 'admin') socket.join('admins'); // live admin dashboards (meeting management)
    registerMeetingHandlers(io, socket);

    const count = (socketState.online.get(uid) || 0) + 1;
    socketState.online.set(uid, count);
    if (count === 1) socket.broadcast.emit('presence:update', { userId: uid, online: true });
    socket.emit('presence:list', [...socketState.online.keys()]);

    const isParticipant = async (conversationId) => {
      if (!isValidId(conversationId)) return false;
      if (socket.data.conversations.has(conversationId)) return true;
      const ok = await Conversation.exists({ _id: conversationId, participants: uid });
      if (ok) socket.data.conversations.add(conversationId);
      return Boolean(ok);
    };

    socket.on('conversation:join', async (conversationId, ack) => {
      try {
        const ok = await isParticipant(conversationId);
        if (ok) socket.join(`conv:${conversationId}`);
        if (typeof ack === 'function') ack({ ok });
      } catch {
        if (typeof ack === 'function') ack({ ok: false });
      }
    });

    socket.on('conversation:leave', (conversationId) => {
      socket.leave(`conv:${conversationId}`);
    });

    socket.on('typing', async ({ conversationId, isTyping } = {}) => {
      try {
        if (!(await isParticipant(conversationId))) return;
        socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId: uid, isTyping: Boolean(isTyping) });
      } catch { /* ignore */ }
    });

    socket.on('messages:read', async ({ conversationId } = {}) => {
      try {
        if (!(await isParticipant(conversationId))) return;
        await Message.updateMany({ conversationId, sender: { $ne: uid }, readBy: { $ne: uid } }, { $addToSet: { readBy: uid } });
        socket.to(`conv:${conversationId}`).emit('messages:read', { conversationId, userId: uid });
      } catch { /* ignore */ }
    });

    socket.on('disconnect', async () => {
      const remaining = (socketState.online.get(uid) || 1) - 1;
      if (remaining <= 0) {
        socketState.online.delete(uid);
        const lastSeen = new Date();
        io.emit('presence:update', { userId: uid, online: false, lastSeen });
        await User.updateOne({ _id: uid }, { lastSeen }).catch(() => {});
      } else {
        socketState.online.set(uid, remaining);
      }
    });
  });

  return io;
}
