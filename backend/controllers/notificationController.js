import { Notification } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, isValidId } from '../utils/helpers.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 20);
  const filter = { recipient: req.user._id };
  if (req.query.unread === 'true') filter.isRead = false;
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);
  res.json({ success: true, unreadCount, ...paginated(items, total, { page, limit }) });
});

export const unreadCount = asyncHandler(async (req, res) => {
  res.json({ success: true, unreadCount: await Notification.countDocuments({ recipient: req.user._id, isRead: false }) });
});

export const markRead = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Notification not found');
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user._id }, { isRead: true }, { returnDocument: 'after' });
  if (!n) throw ApiError.notFound('Notification not found');
  res.json({ success: true, notification: n });
});

export const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, isRead: false }, { isRead: true });
  res.json({ success: true });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Notification not found');
  const n = await Notification.findOneAndDelete({ _id: req.params.id, recipient: req.user._id });
  if (!n) throw ApiError.notFound('Notification not found');
  res.json({ success: true });
});
