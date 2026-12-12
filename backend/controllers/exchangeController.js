import { ExchangeRequest, User, UserSkill, Conversation, Session, Setting, pairKeyOf } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, sameId, isValidId } from '../utils/helpers.js';
import { notify } from '../services/notificationService.js';
import { awardPoints, evaluateBadges, recordActivity, POINTS } from '../services/gamificationService.js';
import { emitToUser } from '../services/socketState.js';
import { recordUserStatusChange } from '../services/exchangeStatusService.js';
import { onExchangeCreated, onExchangeAccepted, onExchangeEnded } from '../services/matchService.js';
import { closeMeetingsForExchange } from '../services/meetingService.js';
import { autoScheduleFirstSession } from '../services/autoScheduleService.js';

const populateExchange = (q) =>
  q.populate([
    { path: 'sender receiver', select: 'name profileImage experienceLevel averageRating' },
    { path: 'teachingSkill learningSkill', select: 'name category' },
  ]);

async function loadForParticipant(id, userId) {
  if (!isValidId(id)) throw ApiError.notFound('Exchange not found');
  const ex = await ExchangeRequest.findById(id);
  if (!ex) throw ApiError.notFound('Exchange not found');
  if (!sameId(ex.sender, userId) && !sameId(ex.receiver, userId)) throw ApiError.forbidden('You are not part of this exchange');
  return ex;
}

/**
 * Apply a status change only if the exchange is still in the status this request checked. Concurrent clicks
 * (double accept, accept vs cancel) would otherwise both write and run the side effects twice
 * (e.g. two auto-scheduled first sessions).
 */
async function transition(ex, fromStatus, update) {
  const next = await ExchangeRequest.findOneAndUpdate({ _id: ex._id, status: fromStatus }, update, { returnDocument: 'after', runValidators: true });
  if (!next) throw ApiError.conflict('This exchange was just updated. Refresh and try again.');
  return next;
}

const otherParty = (ex, userId) => (sameId(ex.sender, userId) ? ex.receiver : ex.sender);
const broadcast = (ex) => [ex.sender, ex.receiver].forEach((u) => emitToUser(u, 'exchange:updated', { id: ex._id, status: ex.status }));

// POST /api/exchanges
export const createExchange = asyncHandler(async (req, res) => {
  const { receiverId, teachingSkillId, learningSkillId, message = '' } = req.body;
  const me = req.user;
  if (sameId(receiverId, me._id)) throw ApiError.badRequest('You cannot send an exchange request to yourself');

  const receiver = await User.findById(receiverId);
  if (!receiver || receiver.status !== 'active' || receiver.role !== 'user') throw ApiError.notFound('This user is not available for exchanges');

  // You must actually teach what you offer, and they must actually teach what you ask for.
  const [iTeach, theyTeach] = await Promise.all([
    UserSkill.exists({ user: me._id, skill: teachingSkillId, type: 'teach' }),
    UserSkill.exists({ user: receiver._id, skill: learningSkillId, type: 'teach' }),
  ]);
  if (!iTeach) throw ApiError.badRequest('You can only offer a skill listed in your "Can teach" skills');
  if (!theyTeach) throw ApiError.badRequest(`${receiver.name} does not teach the skill you requested`);

  const existing = await ExchangeRequest.findOne({
    status: { $in: ['pending', 'accepted'] },
    $or: [
      { sender: me._id, receiver: receiver._id },
      { sender: receiver._id, receiver: me._id },
    ],
  });
  if (existing) {
    throw ApiError.conflict(
      existing.status === 'pending' ? 'There is already a pending request between you and this user' : 'You already have an active exchange with this user'
    );
  }

  const settings = await Setting.get();
  const pendingCount = await ExchangeRequest.countDocuments({ sender: me._id, status: 'pending' });
  if (pendingCount >= settings.maxPendingRequests) throw ApiError.badRequest('You have too many pending requests. Wait for responses or cancel some.');

  const ex = await ExchangeRequest.create({
    sender: me._id,
    receiver: receiver._id,
    teachingSkill: teachingSkillId,
    learningSkill: learningSkillId,
    message: String(message).trim(),
  });
  await populateExchange(ex);

  await notify(receiver._id, {
    type: 'exchange_request',
    title: `${me.name} wants to exchange skills`,
    message: `They offer ${ex.teachingSkill.name} in exchange for ${ex.learningSkill.name}.`,
    link: '/exchanges?tab=received',
  });
  // Sending a request counts as accepting an open match with this member.
  await onExchangeCreated(ex, me);
  broadcast(ex);
  res.status(201).json({ success: true, exchange: ex });
});

// GET /api/exchanges?box=received|sent|active|completed|all&page=
export const listExchanges = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const { box = 'all' } = req.query;
  const { page, limit, skip } = getPagination(req.query, 20);
  const both = { $or: [{ sender: uid }, { receiver: uid }] };
  const filters = {
    received: { receiver: uid, status: 'pending' },
    sent: { sender: uid, status: 'pending' },
    active: { ...both, status: 'accepted' },
    completed: { ...both, status: 'completed' },
    history: { ...both, status: { $in: ['rejected', 'cancelled'] } },
    all: both,
  };
  const filter = filters[box] || both;
  const [items, total, counts] = await Promise.all([
    populateExchange(ExchangeRequest.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit)).lean(),
    ExchangeRequest.countDocuments(filter),
    Promise.all(['received', 'sent', 'active', 'completed', 'history'].map((k) => ExchangeRequest.countDocuments(filters[k]))),
  ]);
  const [received, sent, active, completed, history] = counts;
  res.json({ success: true, counts: { received, sent, active, completed, history }, ...paginated(items, total, { page, limit }) });
});

// GET /api/exchanges/:id
export const getExchange = asyncHandler(async (req, res) => {
  const ex = await loadForParticipant(req.params.id, req.user._id);
  await populateExchange(ex);
  const [sessions, conversation] = await Promise.all([
    Session.find({ exchangeRequest: ex._id }).populate('skill', 'name').sort({ scheduledDate: -1 }).lean(),
    Conversation.findOne({ pairKey: pairKeyOf(ex.sender._id, ex.receiver._id) }).select('_id').lean(),
  ]);
  res.json({ success: true, exchange: ex, sessions, conversationId: conversation?._id || null });
});

// PATCH /api/exchanges/:id/accept
export const acceptExchange = asyncHandler(async (req, res) => {
  const current = await loadForParticipant(req.params.id, req.user._id);
  if (!sameId(current.receiver, req.user._id)) throw ApiError.forbidden('Only the receiver can accept this request');
  if (current.status !== 'pending') throw ApiError.badRequest(`This request is already ${current.status}`);

  const ex = await transition(current, 'pending', { status: 'accepted', respondedAt: new Date() });
  await recordUserStatusChange(ex, 'pending', req.user._id, 'Accepted by receiver');

  // Chat becomes available once a request is accepted.
  const pairKey = pairKeyOf(ex.sender, ex.receiver);
  const conversation = await Conversation.openForPair(pairKey, [ex.sender, ex.receiver], ex._id);
  // Both members have now consented: confirm (or record) the match for this pair.
  await onExchangeAccepted(ex, req.user);
  await autoScheduleFirstSession(ex._id, req.user);

  await populateExchange(ex);
  await notify(ex.sender._id, {
    type: 'exchange_accepted',
    title: `${req.user.name} accepted your exchange request`,
    message: `You can now chat and schedule sessions for ${ex.teachingSkill.name} ⇄ ${ex.learningSkill.name}.`,
    link: `/chat/${conversation._id}`,
  });
  broadcast(ex);
  res.json({ success: true, exchange: ex, conversationId: conversation._id });
});

// PATCH /api/exchanges/:id/reject
export const rejectExchange = asyncHandler(async (req, res) => {
  const current = await loadForParticipant(req.params.id, req.user._id);
  if (!sameId(current.receiver, req.user._id)) throw ApiError.forbidden('Only the receiver can reject this request');
  if (current.status !== 'pending') throw ApiError.badRequest(`This request is already ${current.status}`);
  const ex = await transition(current, 'pending', { status: 'rejected', respondedAt: new Date() });
  await recordUserStatusChange(ex, 'pending', req.user._id, 'Declined by receiver');
  await onExchangeEnded(ex, 'rejected', req.user, 'user', 'Exchange request declined');
  await notify(ex.sender, {
    type: 'exchange_rejected',
    title: `${req.user.name} declined your exchange request`,
    message: 'Keep exploring — there are plenty of other great matches.',
    link: '/matches',
  });
  broadcast(ex);
  res.json({ success: true, exchange: ex });
});

// PATCH /api/exchanges/:id/cancel — sender cancels a pending request, or either party ends an active exchange
export const cancelExchange = asyncHandler(async (req, res) => {
  const current = await loadForParticipant(req.params.id, req.user._id);
  if (current.status === 'pending' && !sameId(current.sender, req.user._id)) throw ApiError.forbidden('Only the sender can cancel a pending request');
  if (!['pending', 'accepted'].includes(current.status)) throw ApiError.badRequest(`This exchange is already ${current.status}`);

  const previousStatus = current.status;
  const ex = await transition(current, previousStatus, { status: 'cancelled', cancelledBy: req.user._id });
  await recordUserStatusChange(ex, previousStatus, req.user._id, previousStatus === 'pending' ? 'Request withdrawn by sender' : 'Exchange ended by a participant');
  await onExchangeEnded(ex, 'cancelled', req.user, 'user', previousStatus === 'pending' ? 'Exchange request withdrawn' : `Exchange ended by ${req.user.name}`);
  await Session.updateMany(
    { exchangeRequest: ex._id, status: { $in: ['proposed', 'scheduled'] } },
    { status: 'cancelled', cancelledBy: req.user._id }
  );
  await closeMeetingsForExchange(ex._id, 'The exchange was ended');
  await notify(otherParty(ex, req.user._id), {
    type: 'exchange_cancelled',
    title: `${req.user.name} cancelled an exchange`,
    message: 'Any upcoming sessions for this exchange were cancelled.',
    link: '/exchanges?tab=history',
  });
  broadcast(ex);
  res.json({ success: true, exchange: ex });
});

// PATCH /api/exchanges/:id/complete — both participants must confirm
export const completeExchange = asyncHandler(async (req, res) => {
  const ex = await loadForParticipant(req.params.id, req.user._id);
  if (ex.status !== 'accepted') throw ApiError.badRequest('Only active exchanges can be completed');
  if (ex.completionConfirmedBy.some((u) => sameId(u, req.user._id))) throw ApiError.badRequest('You already confirmed completion. Waiting for the other participant.');

  const updated = await ExchangeRequest.findOneAndUpdate(
    { _id: ex._id, status: 'accepted' },
    { $addToSet: { completionConfirmedBy: req.user._id } },
    { returnDocument: 'after' }
  );
  const other = otherParty(updated, req.user._id);

  if (updated.completionConfirmedBy.length >= 2) {
    const finalized = await ExchangeRequest.findOneAndUpdate(
      { _id: ex._id, status: 'accepted' },
      { status: 'completed', completedAt: new Date() },
      { returnDocument: 'after' }
    );
    if (finalized) {
      await recordUserStatusChange(finalized, 'accepted', req.user._id, 'Both participants confirmed completion');
      await onExchangeEnded(finalized, 'completed', req.user, 'user');
      for (const uid of [finalized.sender, finalized.receiver]) {
        // Idempotent per exchange: a reopened and re-completed exchange never pays out twice.
        const awarded = await awardPoints(uid, POINTS.EXCHANGE_COMPLETED, 'exchange_completed', `exchange:${finalized._id}`);
        await recordActivity(uid);
        await notify(uid, {
          type: 'exchange_completed',
          title: 'Exchange completed 🎉',
          message: awarded
            ? `You earned ${POINTS.EXCHANGE_COMPLETED} points. Leave a review for your partner!`
            : 'Points for this exchange were already awarded. Leave a review for your partner!',
          link: `/exchanges?tab=completed`,
        });
        await evaluateBadges(uid);
      }
      broadcast(finalized);
      return res.json({ success: true, exchange: finalized, completed: true });
    }
  } else {
    await notify(other, {
      type: 'exchange_completed',
      title: `${req.user.name} marked your exchange as complete`,
      message: 'Confirm completion to finish the exchange and earn points.',
      link: '/exchanges?tab=active',
    });
  }
  broadcast(updated);
  res.json({ success: true, exchange: updated, completed: false });
});
