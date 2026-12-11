import { Notification } from '../models/index.js';
import { emitToUser } from './socketState.js';

/** Persist a notification and push it to the recipient in real time. */
export async function notify(recipient, { type, title, message = '', link = '' }) {
  const notification = await Notification.create({ recipient, type, title, message, link });
  emitToUser(recipient, 'notification:new', notification.toJSON());
  return notification;
}

/**
 * Message notifications are collapsed: one unread notification per conversation.
 * A new message replaces the previous unread one so the bell is not flooded.
 */
export async function notifyMessage(recipient, { senderName, preview, conversationId }) {
  const link = `/chat/${conversationId}`;
  await Notification.deleteMany({ recipient, type: 'message', link, isRead: false });
  return notify(recipient, { type: 'message', title: `New message from ${senderName}`, message: preview.slice(0, 140), link });
}
