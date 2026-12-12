import { Session, ExchangeRequest } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { isValidId, sameId, getPagination, paginated } from '../utils/helpers.js';
import { notify } from '../services/notificationService.js';
import { awardPoints, recordActivity, evaluateBadges, POINTS } from '../services/gamificationService.js';
import { emitToUser } from '../services/socketState.js';
import { onSessionScheduled, onSessionStarted } from '../services/matchService.js';
import { ensureMeetingForSession, closeMeeting, meetingPath } from '../services/meetingService.js';

const populateSession = (q) =>
  q.populate([
    { path: 'teacher learner proposedBy startedBy', select: 'name profileImage' },
    { path: 'notes.author feedback.user', select: 'name profileImage' },
    { path: 'skill', select: 'name' },
    { path: 'exchangeRequest', select: 'status' },
    { path: 'meeting', select: 'roomId meetingUrl status liveAt endedAt participantState.user participantState.inRoom participantState.firstJoinedAt' },
  ]);

const fmt = (d) => new Date(d).toUTCString().replace(' GMT', ' UTC');

async function loadForParticipant(id, userId) {
  if (!isValidId(id)) throw ApiError.notFound('Session not found');
  const s = await Session.findById(id);
  if (!s) throw ApiError.notFound('Session not found');
  if (!sameId(s.teacher, userId) && !sameId(s.learner, userId)) throw ApiError.forbidden('You are not part of this session');
  return s;
}

const otherOf = (s, uid) => (sameId(s.teacher, uid) ? s.learner : s.teacher);
const broadcast = (s) => [s.teacher, s.learner].forEach((u) => emitToUser(u?._id ?? u, 'session:updated', { id: s._id, status: s.status }));

/** Reject if either participant already has an active session overlapping [start, end). */
async function assertNoOverlap(userIds, start, durationMin, excludeId) {
  const end = new Date(start.getTime() + durationMin * 60000);
  const clash = await Session.findOne({
    _id: { $ne: excludeId },
    status: { $in: ['proposed', 'scheduled'] },
    $or: [{ teacher: { $in: userIds } }, { learner: { $in: userIds } }],
    scheduledDate: { $lt: end },
    endDate: { $gt: start },
  }).populate('skill', 'name');
  if (clash) throw ApiError.conflict(`This time overlaps with another session ("${clash.title}" at ${fmt(clash.scheduledDate)})`);
}

function parseStart(scheduledDate) {
  const start = new Date(scheduledDate);
  if (Number.isNaN(start.getTime())) throw ApiError.badRequest('Invalid date/time');
  if (start.getTime() < Date.now() + 5 * 60000) throw ApiError.badRequest('Sessions must be scheduled at least 5 minutes in the future');
  if (start.getTime() > Date.now() + 180 * 86400000) throw ApiError.badRequest('Sessions can be scheduled up to 6 months ahead');
  return start;
}

// POST /api/sessions
export const createSession = asyncHandler(async (req, res) => {
  const { exchangeId, skillId, title, description = '', scheduledDate, duration, meetingLink = '' } = req.body;
  if (!isValidId(exchangeId)) throw ApiError.badRequest('Invalid exchange');
  const ex = await ExchangeRequest.findById(exchangeId);
  if (!ex || (!sameId(ex.sender, req.user._id) && !sameId(ex.receiver, req.user._id))) throw ApiError.notFound('Exchange not found');
  if (ex.status !== 'accepted') throw ApiError.badRequest('Sessions can only be scheduled for active (accepted) exchanges');

  // The skill decides who teaches: sender teaches teachingSkill, receiver teaches learningSkill.
  let teacher, learner;
  if (sameId(skillId, ex.teachingSkill)) [teacher, learner] = [ex.sender, ex.receiver];
  else if (sameId(skillId, ex.learningSkill)) [teacher, learner] = [ex.receiver, ex.sender];
  else throw ApiError.badRequest('The skill must be one of the two skills in this exchange');

  const start = parseStart(scheduledDate);
  await assertNoOverlap([teacher, learner], start, Number(duration));

  const session = await Session.create({
    exchangeRequest: ex._id,
    title,
    description,
    teacher,
    learner,
    skill: skillId,
    scheduledDate: start,
    duration: Number(duration),
    meetingLink,
    proposedBy: req.user._id,
  });
  await populateSession(session);
  await notify(otherOf(session, req.user._id)._id, {
    type: 'session_proposed',
    title: `${req.user.name} proposed a session`,
    message: `"${session.title}" on ${fmt(session.scheduledDate)} (${session.duration} min)`,
    link: '/sessions?tab=pending',
  });
  broadcast(session);
  res.status(201).json({ success: true, session });
});

// GET /api/sessions?scope=upcoming|pending|past|all
export const listSessions = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const now = new Date();
  const { scope = 'upcoming' } = req.query;
  const { page, limit, skip } = getPagination(req.query, 20);
  const mine = { $or: [{ teacher: uid }, { learner: uid }] };
  const filters = {
    // Started sessions stay here until both participants confirm completion, even after their end time.
    upcoming: { $and: [mine, { status: 'scheduled' }, { $or: [{ endDate: { $gte: now } }, { startedAt: { $exists: true } }] }] },
    pending: { ...mine, status: 'proposed', endDate: { $gte: now } },
    past: {
      $and: [
        mine,
        { $or: [{ status: { $in: ['completed', 'cancelled', 'rejected'] } }, { endDate: { $lt: now }, startedAt: { $exists: false }, status: { $in: ['proposed', 'scheduled'] } }] },
      ],
    },
    all: mine,
  };
  const filter = filters[scope] || filters.upcoming;
  const sort = scope === 'past' ? { scheduledDate: -1 } : { scheduledDate: 1 };
  const [items, total, counts] = await Promise.all([
    populateSession(Session.find(filter).sort(sort).skip(skip).limit(limit)).lean(),
    Session.countDocuments(filter),
    Promise.all(['upcoming', 'pending', 'past'].map((k) => Session.countDocuments(filters[k]))),
  ]);
  res.json({ success: true, counts: { upcoming: counts[0], pending: counts[1], past: counts[2] }, ...paginated(items, total, { page, limit }) });
});

// PATCH /api/sessions/:id/accept
export const acceptSession = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (s.status !== 'proposed') throw ApiError.badRequest(`This session is ${s.status}`);
  if (sameId(s.proposedBy, req.user._id)) throw ApiError.forbidden('The other participant must accept your proposal');
  if (s.scheduledDate < new Date()) throw ApiError.badRequest('This proposed time has already passed. Please reschedule.');
  await assertNoOverlap([s.teacher, s.learner], s.scheduledDate, s.duration, s._id);
  s.status = 'scheduled';
  await s.save();
  await onSessionScheduled(s);
  await populateSession(s);
  await notify(s.proposedBy._id, {
    type: 'session_updated',
    title: `${req.user.name} accepted your session`,
    message: `"${s.title}" is confirmed for ${fmt(s.scheduledDate)}.`,
    link: '/sessions',
  });
  broadcast(s);
  res.json({ success: true, session: s });
});

// PATCH /api/sessions/:id/reject
export const rejectSession = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (s.status !== 'proposed') throw ApiError.badRequest(`This session is ${s.status}`);
  if (sameId(s.proposedBy, req.user._id)) throw ApiError.badRequest('Use cancel to withdraw your own proposal');
  s.status = 'rejected';
  await s.save();
  await notify(s.proposedBy, {
    type: 'session_updated',
    title: `${req.user.name} declined a proposed session`,
    message: `"${s.title}" — try proposing another time.`,
    link: '/sessions?tab=past',
  });
  broadcast(s);
  res.json({ success: true, session: s });
});

// PATCH /api/sessions/:id/reschedule { scheduledDate, duration? }
export const rescheduleSession = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (!['proposed', 'scheduled'].includes(s.status)) throw ApiError.badRequest(`A ${s.status} session cannot be rescheduled`);
  if (s.startedAt) throw ApiError.badRequest('This session has already started and cannot be rescheduled');
  const start = parseStart(req.body.scheduledDate);
  const duration = Number(req.body.duration) || s.duration;
  await assertNoOverlap([s.teacher, s.learner], start, duration, s._id);
  s.scheduledDate = start;
  s.duration = duration;
  s.status = 'proposed'; // the other side must confirm the new time
  s.proposedBy = req.user._id;
  s.reminderSent = false;
  await s.save();
  await populateSession(s);
  await notify(otherOf(s, req.user._id)._id, {
    type: 'session_updated',
    title: `${req.user.name} proposed a new time`,
    message: `"${s.title}" moved to ${fmt(s.scheduledDate)}. Please confirm.`,
    link: '/sessions?tab=pending',
  });
  broadcast(s);
  res.json({ success: true, session: s });
});

// PATCH /api/sessions/:id/cancel
export const cancelSession = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (!['proposed', 'scheduled'].includes(s.status)) throw ApiError.badRequest(`This session is already ${s.status}`);
  if (s.startedAt) throw ApiError.badRequest('This session has already started. Mark it complete instead.');
  s.status = 'cancelled';
  s.cancelledBy = req.user._id;
  await s.save();
  if (s.meeting) await closeMeeting(s.meeting, 'cancelled', { reason: 'Session cancelled', by: req.user._id });
  await notify(otherOf(s, req.user._id), {
    type: 'session_updated',
    title: `${req.user.name} cancelled a session`,
    message: `"${s.title}" on ${fmt(s.scheduledDate)} was cancelled.`,
    link: '/sessions?tab=past',
  });
  broadcast(s);
  res.json({ success: true, session: s });
});

const START_EARLY_MIN = 15;
const START_LATE_MIN = 120;

// PATCH /api/sessions/:id/start — a participant actually starts a scheduled session
export const startSession = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (s.status !== 'scheduled') throw ApiError.badRequest(s.status === 'proposed' ? 'The other participant must accept this session first' : `This session is ${s.status}`);
  if (s.startedAt) throw ApiError.badRequest('This session has already started');
  const nowMs = Date.now();
  if (nowMs < s.scheduledDate.getTime() - START_EARLY_MIN * 60000) {
    throw ApiError.badRequest(`You can start this session from ${START_EARLY_MIN} minutes before it begins (${fmt(s.scheduledDate)})`);
  }
  if (nowMs > s.endDate.getTime() + START_LATE_MIN * 60000) throw ApiError.badRequest('This session’s time has passed. Reschedule it to start.');
  const ex = await ExchangeRequest.findById(s.exchangeRequest).select('status');
  if (ex?.status !== 'accepted') throw ApiError.badRequest('Sessions can only start while the exchange is active');

  const started = await Session.findOneAndUpdate(
    { _id: s._id, status: 'scheduled', startedAt: { $exists: false } },
    { startedAt: new Date(), startedBy: req.user._id },
    { returnDocument: 'after' }
  );
  if (!started) throw ApiError.conflict('This session was just started by the other participant');
  await onSessionStarted(started, req.user);
  // The session is now Active: create its private study room (idempotent) and notify both participants.
  const { meeting } = await ensureMeetingForSession(started);
  if (meeting) started.meeting = meeting._id;
  await populateSession(started);
  await notify(otherOf(started, req.user._id)._id, {
    type: 'session_started',
    title: `${req.user.name} started “${started.title}”`,
    message: 'Your session is live. Join the study meeting room.',
    link: meeting ? meetingPath(meeting.roomId) : '/sessions',
  });
  broadcast(started);
  res.json({ success: true, session: started });
});

// POST /api/sessions/:id/notes { content }
export const addSessionNote = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (['rejected', 'cancelled'].includes(s.status)) throw ApiError.badRequest(`Notes can't be added to a ${s.status} session`);
  if (s.notes.length >= 200) throw ApiError.badRequest('This session has reached the maximum number of notes');
  const updated = await Session.findByIdAndUpdate(s._id, { $push: { notes: { author: req.user._id, content: req.body.content } } }, { returnDocument: 'after', runValidators: true });
  await populateSession(updated);
  broadcast(updated);
  res.status(201).json({ success: true, session: updated });
});

// POST /api/sessions/:id/feedback { rating, comment }
export const submitSessionFeedback = asyncHandler(async (req, res) => {
  const s = await loadForParticipant(req.params.id, req.user._id);
  if (s.status !== 'completed') throw ApiError.badRequest('You can rate a session after it is completed');
  const updated = await Session.findOneAndUpdate(
    { _id: s._id, 'feedback.user': { $ne: req.user._id } },
    { $push: { feedback: { user: req.user._id, rating: req.body.rating, comment: req.body.comment || '' } } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!updated) throw ApiError.conflict('You already rated this session');
  await notify(otherOf(updated, req.user._id), {
    type: 'review',
    title: `${req.user.name} rated your session ${'★'.repeat(req.body.rating)}`,
    message: (req.body.comment || `“${updated.title}”`).slice(0, 200),
    link: '/sessions?tab=past',
  });
  await populateSession(updated);
  broadcast(updated);
  res.status(201).json({ success: true, session: updated });
});

// PATCH /api/sessions/:id/complete — each participant confirms; completes when both have
export const completeSession = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const s = await loadForParticipant(req.params.id, uid);
  if (s.status !== 'scheduled') throw ApiError.badRequest(s.status === 'completed' ? 'This session is already completed' : 'Only confirmed (scheduled) sessions can be completed');
  if (!s.startedAt) throw ApiError.badRequest('Start the session before marking it complete');
  if (s.completionConfirmedBy.some((u) => sameId(u, uid))) throw ApiError.badRequest('You already confirmed. Waiting for the other participant.');

  const confirmed = await Session.findOneAndUpdate(
    { _id: s._id, status: 'scheduled', startedAt: { $exists: true }, completionConfirmedBy: { $ne: uid } },
    { $addToSet: { completionConfirmedBy: uid } },
    { returnDocument: 'after' }
  );
  if (!confirmed) throw ApiError.conflict('This session was just updated. Refresh and try again.');

  if (confirmed.completionConfirmedBy.length < 2) {
    await notify(otherOf(confirmed, uid), {
      type: 'session_updated',
      title: `${req.user.name} marked “${confirmed.title}” complete`,
      message: 'Confirm completion to finish the session and earn your points.',
      link: '/sessions?tab=past',
    });
    await populateSession(confirmed);
    broadcast(confirmed);
    return res.json({ success: true, session: confirmed, completed: false });
  }

  // Both confirmed. Atomic transition guarantees points are granted once even under concurrent requests.
  const done = await Session.findOneAndUpdate({ _id: s._id, status: 'scheduled' }, { status: 'completed', completedAt: new Date() }, { returnDocument: 'after' });
  if (!done) {
    const current = await populateSession(Session.findById(s._id));
    return res.json({ success: true, session: current, completed: current.status === 'completed' });
  }
  await closeMeeting(done.meeting, 'completed', { reason: 'Session completed' });
  await awardPoints(done.teacher, POINTS.SESSION_TAUGHT, 'session_taught', `session:${done._id}:teach`);
  await awardPoints(done.learner, POINTS.SESSION_LEARNED, 'session_learned', `session:${done._id}:learn`);
  for (const u of [done.teacher, done.learner]) {
    await recordActivity(u);
    await evaluateBadges(u);
    await notify(u, {
      type: 'session_completed',
      title: 'Session completed ✅',
      message: `“${done.title}” is complete. You earned ${POINTS.SESSION_TAUGHT} points. Rate the session!`,
      link: '/sessions?tab=past',
    });
  }
  await populateSession(done);
  broadcast(done);
  res.json({ success: true, session: done, completed: true });
});
