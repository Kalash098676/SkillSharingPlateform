/**
 * Admin meeting management. Admins see metadata only (who, when, status, attendance, technical issues);
 * the participants' chat, shared notes, goals, whiteboard and files are never selected here.
 */
import mongoose from 'mongoose';
import { Meeting, User, PRIVATE_MEETING_FIELDS, MEETING_STATUS } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, escapeRegex, isValidId } from '../utils/helpers.js';
import { closeMeeting, OPEN_MEETING_STATUS, turnConfigured, ensureMeetingsForActiveSessions } from '../services/meetingService.js';

const populateAdmin = (q) =>
  q.populate([
    { path: 'participants', select: 'name email profileImage' },
    { path: 'session', select: 'title scheduledDate endDate duration status startedAt completedAt teacher learner', populate: { path: 'skill', select: 'name' } },
    { path: 'cancelledBy issues.user', select: 'name role' },
  ]);

const view = (m) => {
  const joined = (m.participantState || []).filter((p) => p.firstJoinedAt);
  return {
    ...m,
    bothJoined: joined.length >= 2,
    joinedCount: joined.length,
    inRoomCount: (m.participantState || []).filter((p) => p.inRoom).length,
    issueCount: (m.issues || []).length,
  };
};

// GET /api/admin/meetings?status=&q=&issues=1&page=
export const listMeetingsAdmin = asyncHandler(async (req, res) => {
  const { status = '', q = '', issues } = req.query;
  const { page, limit, skip } = getPagination(req.query, 15);
  // Active sessions whose room is missing (started by an older build, or creation failed) must still be listed.
  await ensureMeetingsForActiveSessions({ minIntervalMs: 30000 });
  const filter = {};
  if (status === 'open') filter.status = { $in: OPEN_MEETING_STATUS };
  else if (MEETING_STATUS.includes(status)) filter.status = status;
  if (issues === '1') filter['issues.0'] = { $exists: true };
  if (q.trim()) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    const users = await User.find({ $or: [{ name: rx }, { email: rx }] }).select('_id').limit(200).lean();
    const or = [{ participants: { $in: users.map((u) => u._id) } }, { roomId: q.trim() }];
    if (isValidId(q.trim())) or.push({ _id: q.trim() }, { session: new mongoose.Types.ObjectId(q.trim()) });
    filter.$or = or;
  }
  const [items, total, countsRaw, withIssues] = await Promise.all([
    populateAdmin(Meeting.find(filter).select(PRIVATE_MEETING_FIELDS).sort({ createdAt: -1 }).skip(skip).limit(limit)).lean(),
    Meeting.countDocuments(filter),
    Meeting.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Meeting.countDocuments({ 'issues.0': { $exists: true }, status: { $in: OPEN_MEETING_STATUS } }),
  ]);
  const counts = Object.fromEntries(countsRaw.map((c) => [c._id, c.n]));
  counts.all = countsRaw.reduce((a, c) => a + c.n, 0);
  counts.open = OPEN_MEETING_STATUS.reduce((a, s) => a + (counts[s] || 0), 0);
  counts.openWithIssues = withIssues;
  res.json({ success: true, counts, turnConfigured: turnConfigured(), ...paginated(items.map(view), total, { page, limit }) });
});

// GET /api/admin/meetings/:id
export const getMeetingAdmin = asyncHandler(async (req, res) => {
  const m = await populateAdmin(Meeting.findById(req.params.id).select(PRIVATE_MEETING_FIELDS).populate('participantState.user', 'name')).lean();
  if (!m) throw ApiError.notFound('Meeting not found');
  res.json({ success: true, meeting: view(m) });
});

// PATCH /api/admin/meetings/:id/cancel { reason }
export const cancelMeetingAdmin = asyncHandler(async (req, res) => {
  const existing = await Meeting.findById(req.params.id).select('status');
  if (!existing) throw ApiError.notFound('Meeting not found');
  if (!OPEN_MEETING_STATUS.includes(existing.status)) throw ApiError.badRequest(`This meeting is already ${existing.status}`);
  const closed = await closeMeeting(existing._id, 'cancelled', { reason: `Cancelled by an admin: ${req.body.reason}`, by: req.user._id, notifyParticipants: true });
  if (!closed) throw ApiError.conflict('This meeting was just closed. Refresh and try again.');
  const m = await populateAdmin(Meeting.findById(existing._id).select(PRIVATE_MEETING_FIELDS)).lean();
  res.json({ success: true, message: 'Meeting cancelled', meeting: view(m) });
});
