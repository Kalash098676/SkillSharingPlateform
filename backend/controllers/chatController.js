import { Conversation, Message, ExchangeRequest } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { isValidId, sameId } from '../utils/helpers.js';
import { emitToUser, isOnline } from '../services/socketState.js';
import { notifyMessage } from '../services/notificationService.js';

async function loadConversation(id, userId) {
  if (!isValidId(id)) throw ApiError.notFound('Conversation not found');
  const conv = await Conversation.findById(id);
  // Same response for "missing" and "not yours" so ids can't be probed.
  if (!conv || !conv.participants.some((p) => sameId(p, userId))) throw ApiError.notFound('Conversation not found');
  return conv;
}

async function hasChatAccess(a, b) {
  return ExchangeRequest.exists({
    status: { $in: ['accepted', 'completed'] },
    $or: [
      { sender: a, receiver: b },
      { sender: b, receiver: a },
    ],
  });
}

// GET /api/conversations
export const listConversations = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const convs = await Conversation.find({ participants: uid })
    .populate('participants', 'name profileImage lastSeen')
    .populate('lastMessage')
    .populate({ path: 'exchangeRequest', select: 'status teachingSkill learningSkill', populate: { path: 'teachingSkill learningSkill', select: 'name' } })
    .sort({ lastMessageAt: -1 })
    .lean();

  const unread = await Message.aggregate([
    { $match: { conversationId: { $in: convs.map((c) => c._id) }, sender: { $ne: uid }, readBy: { $ne: uid } } },
    { $group: { _id: '$conversationId', n: { $sum: 1 } } },
  ]);
  const unreadMap = new Map(unread.map((u) => [String(u._id), u.n]));

  const items = convs.map((c) => {
    const other = c.participants.find((p) => !sameId(p, uid)) || c.participants[0];
    return {
      _id: c._id,
      otherUser: { ...other, online: isOnline(other._id) },
      lastMessage: c.lastMessage,
      lastMessageAt: c.lastMessageAt,
      exchange: c.exchangeRequest,
      unreadCount: unreadMap.get(String(c._id)) || 0,
    };
  });
  res.json({ success: true, conversations: items });
});

// GET /api/conversations/:id/messages?before=<iso>&limit=
export const getMessages = asyncHandler(async (req, res) => {
  const conv = await loadConversation(req.params.id, req.user._id);
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  const filter = { conversationId: conv._id };
  if (req.query.before) filter.createdAt = { $lt: new Date(req.query.before) };
  const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(limit + 1).lean();
  const hasMore = messages.length > limit;
  res.json({ success: true, messages: messages.slice(0, limit).reverse(), hasMore });
});

// POST /api/conversations/:id/messages  { content, messageType, resourceTitle }
export const sendMessage = asyncHandler(async (req, res) => {
  const conv = await loadConversation(req.params.id, req.user._id);
  const other = conv.participants.find((p) => !sameId(p, req.user._id));
  if (!(await hasChatAccess(req.user._id, other))) throw ApiError.forbidden('Chat is available only for accepted exchanges');

  let { content, messageType = 'text', resourceTitle = '' } = req.body;
  content = String(content).trim();
  if (messageType !== 'text' && !/^https?:\/\/\S+$/i.test(content)) throw ApiError.badRequest('Links and resources must be a valid http(s) URL');
  if (messageType === 'text' && /^https?:\/\/\S+$/i.test(content)) messageType = 'link';

  const message = await Message.create({
    conversationId: conv._id,
    sender: req.user._id,
    content,
    messageType,
    resourceTitle: messageType === 'resource' ? String(resourceTitle).slice(0, 120) : '',
    readBy: [req.user._id],
  });
  conv.lastMessage = message._id;
  conv.lastMessageAt = message.createdAt;
  await conv.save();

  const payload = message.toJSON();
  conv.participants.forEach((p) => emitToUser(p, 'message:new', payload));
  await notifyMessage(other, {
    senderName: req.user.name,
    preview: messageType === 'resource' ? `Shared a resource: ${resourceTitle || content}` : content,
    conversationId: conv._id,
  });
  res.status(201).json({ success: true, message: payload });
});

// PATCH /api/conversations/:id/read
export const markConversationRead = asyncHandler(async (req, res) => {
  const conv = await loadConversation(req.params.id, req.user._id);
  const uid = req.user._id;
  await Message.updateMany({ conversationId: conv._id, sender: { $ne: uid }, readBy: { $ne: uid } }, { $addToSet: { readBy: uid } });
  conv.participants.filter((p) => !sameId(p, uid)).forEach((p) => emitToUser(p, 'messages:read', { conversationId: conv._id, userId: uid }));
  res.json({ success: true });
});
