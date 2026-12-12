/**
 * Two-sided match lifecycle.
 *
 *   pending ──accept──▶ awaiting_confirmation ──other accepts──▶ confirmed ──session started──▶ active ──exchange completed──▶ completed
 *      │                       │                                     │                           │
 *      └──reject / expire──────┴──▶ rejected / expired               └──cancellation agreed / admin──┴──▶ cancelled
 *
 * Every status change is a single atomic document update that also appends to `statusHistory`,
 * conditioned on the state it was read in, so concurrent requests can never produce an invalid state.
 * A match only becomes `confirmed` when both stored responses are "accepted", or when an admin
 * explicitly records an override (responses are never rewritten to fake consent).
 */
import mongoose from 'mongoose';
import {
  Match, User, UserSkill, ExchangeRequest, ExchangeStatusHistory, Conversation, Session, Setting,
  pairKeyOf, MATCH_OPEN_STATUS, ADMIN_MATCH_TRANSITIONS,
} from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { sameId } from '../utils/helpers.js';
import { notify } from './notificationService.js';
import { emitToUser } from './socketState.js';
import { getRecommendations, scorePair } from './matchingService.js';

const { ObjectId } = mongoose.Types;
const DAY = 86400000;

export const MATCH_LABEL = {
  pending: 'Pending',
  awaiting_confirmation: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  active: 'Active',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

// Member-facing: never other members' email addresses. Admin views add email (populateMatch(q, { admin: true })).
const USER_FIELDS = 'name profileImage bio location experienceLevel availability learningMode learningPreferences interests averageRating ratingCount points lastSeen';

export const populateMatch = (q, { admin = false } = {}) =>
  q.populate([
    { path: 'user1 user2', select: admin ? `email ${USER_FIELDS}` : USER_FIELDS },
    { path: 'matchedSkills.user1Teaches matchedSkills.user2Teaches', select: 'name category', populate: { path: 'category', select: 'name slug' } },
    { path: 'exchangeRequest', select: 'status completionConfirmedBy teachingSkill learningSkill sender receiver completedAt', populate: { path: 'teachingSkill learningSkill', select: 'name' } },
    { path: 'statusHistory.changedBy', select: 'name role' },
    { path: 'adminOverride.by cancellationRequest.by rejectedBy cancelledBy', select: 'name role' },
  ]);

export const sideOf = (m, userId) => (sameId(m.user1?._id ?? m.user1, userId) ? 'user1' : sameId(m.user2?._id ?? m.user2, userId) ? 'user2' : null);
const otherSide = (side) => (side === 'user1' ? 'user2' : 'user1');
const idOf = (u) => u?._id ?? u;
const now = () => new Date();

const historyEntry = ({ previousStatus, newStatus, actor, role, reason = '', override = false, metadata, at = now() }) => ({
  _id: new ObjectId(),
  previousStatus,
  newStatus,
  ...(actor ? { changedBy: idOf(actor) } : {}),
  changedByRole: role,
  reason: String(reason || '').slice(0, 500),
  override,
  ...(metadata ? { metadata } : {}),
  changedAt: at,
});

const broadcast = (m) => [m.user1, m.user2].forEach((u) => emitToUser(idOf(u), 'match:updated', { id: m._id, status: m.status }));
const notifyBoth = (m, payload) => Promise.all([m.user1, m.user2].map((u) => notify(idOf(u), payload)));

async function expiryDate() {
  const s = await Setting.get();
  return new Date(Date.now() + s.matchExpiryDays * DAY);
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

/**
 * Create new pending matches for a member from the matching engine (no repeats):
 * pairs with an open match, an open exchange, a completed match, a rejection, or a recent
 * cancellation/expiry (30 days) are skipped. Throttled to once per 5 minutes unless forced.
 */
export async function generateMatchesFor(userId, { force = false, max = 12 } = {}) {
  const user = await User.findById(userId).select('name role status matchesGeneratedAt');
  if (!user || user.role !== 'user' || user.status !== 'active') return 0;
  if (!force && user.matchesGeneratedAt && Date.now() - user.matchesGeneratedAt < 5 * 60000) return 0;
  await User.updateOne({ _id: userId }, { matchesGeneratedAt: now() });

  const mine = { $or: [{ user1: userId }, { user2: userId }] };
  const discoverable = await Match.countDocuments({ ...mine, status: 'pending' });
  const need = Math.max(0, max - discoverable);
  if (!need) return 0;

  const [related, openExchanges, settings] = await Promise.all([
    Match.find({
      ...mine,
      $or: [
        { status: { $in: [...MATCH_OPEN_STATUS, 'rejected', 'completed'] } },
        { status: { $in: ['cancelled', 'expired'] }, updatedAt: { $gt: new Date(Date.now() - 30 * DAY) } },
      ],
    }).select('user1 user2').lean(),
    ExchangeRequest.find({ status: { $in: ['pending', 'accepted'] }, $or: [{ sender: userId }, { receiver: userId }] }).select('sender receiver').lean(),
    Setting.get(),
  ]);
  const exclude = [
    ...related.map((m) => (sameId(m.user1, userId) ? m.user2 : m.user1)),
    ...openExchanges.map((e) => (sameId(e.sender, userId) ? e.receiver : e.sender)),
  ];

  const { me, matches, algorithm } = await getRecommendations(userId, { minScore: settings.matchMinScore, limit: need * 3, excludeIds: exclude });
  if (!me || !me.teach.size) return 0;
  const picks = matches.filter((r) => r.profile.teach.size > 0).slice(0, need);

  const expiresAt = new Date(Date.now() + settings.matchExpiryDays * DAY);
  let created = 0;
  for (const r of picks) {
    const pairKey = pairKeyOf(userId, r.user._id);
    try {
      const m = await Match.create({
        user1: userId,
        user2: r.user._id,
        pairKey,
        openPairKey: pairKey,
        compatibilityScore: r.score,
        breakdown: r.breakdown,
        reasons: [...r.reasons, ...r.warnings.map((w) => `Note: ${w}`)],
        algorithm,
        matchedSkills: { user1Teaches: r.youCanTeach.map((s) => s._id), user2Teaches: r.theyCanTeach.map((s) => s._id) },
        expiresAt,
        lastStatusUpdatedAt: now(),
        statusHistory: [historyEntry({ previousStatus: null, newStatus: 'pending', role: 'system', reason: `Recommended by the matching engine (${r.score}% compatible)` })],
      });
      created++;
      await notify(r.user._id, {
        type: 'match_recommended',
        title: `New match: ${user.name} (${r.score}%)`,
        message: r.reasons[0] || 'Your skills complement each other.',
        link: `/matches/${m._id}`,
      });
      emitToUser(r.user._id, 'match:updated', { id: m._id, status: 'pending' });
    } catch (err) {
      if (err.code !== 11000) throw err; // a parallel run already created this pair's match
    }
  }
  if (created) {
    await notify(userId, {
      type: 'match_recommended',
      title: `${created} new match${created > 1 ? 'es' : ''} recommended for you`,
      message: 'Review them in Discover and accept the ones you like.',
      link: '/matches?tab=discover',
    });
  }
  return created;
}

// ---------------------------------------------------------------------------
// Member actions
// ---------------------------------------------------------------------------

async function loadForMember(matchId, userId) {
  if (!mongoose.isValidObjectId(matchId)) throw ApiError.notFound('Match not found');
  const m = await Match.findById(matchId);
  const side = m && sideOf(m, userId);
  if (!side) throw ApiError.notFound('Match not found'); // don't reveal other members' matches
  return { m, side };
}

/** Accept or reject. Both are atomic and conditional on the member not having responded yet. */
export async function respondToMatch(matchId, actor, decision, reason = '', { via = 'match' } = {}) {
  const { m, side } = await loadForMember(matchId, actor._id);
  const other = otherSide(side);
  if (!['pending', 'awaiting_confirmation'].includes(m.status)) {
    throw ApiError.badRequest(`This match is ${MATCH_LABEL[m.status].toLowerCase()} and can no longer be ${decision === 'accept' ? 'accepted' : 'declined'}`);
  }
  if (m[`${side}Response`].status !== 'pending') throw ApiError.badRequest(`You already ${m[`${side}Response`].status} this match`);

  const at = now();
  const filter = { _id: m._id, status: { $in: ['pending', 'awaiting_confirmation'] }, [`${side}Response.status`]: 'pending' };
  let doc;

  if (decision === 'accept') {
    const expiresAt = await expiryDate();
    const bothAccepted = { $eq: [`$${other}Response.status`, 'accepted'] };
    const acceptedNote = via === 'exchange_request' ? 'Accepted by sending an exchange request' : `Accepted by ${actor.name}`;
    // One pipeline update: record this response, then derive the status from BOTH stored responses.
    doc = await Match.collection.findOneAndUpdate(
      filter,
      [
        { $set: { [`${side}Response`]: { status: 'accepted', respondedAt: at, reason: '' } } },
        { $set: { __next: { $cond: [bothAccepted, 'confirmed', 'awaiting_confirmation'] } } },
        {
          $set: {
            statusHistory: {
              $concatArrays: [
                '$statusHistory',
                [{
                  _id: new ObjectId(), previousStatus: '$status', newStatus: '$__next', changedBy: actor._id, changedByRole: 'user',
                  reason: { $cond: [{ $eq: ['$__next', 'confirmed'] }, 'Both members accepted', { $literal: acceptedNote }] }, override: false, changedAt: at,
                }],
              ],
            },
            confirmedAt: { $cond: [{ $eq: ['$__next', 'confirmed'] }, at, '$$REMOVE'] },
            confirmedVia: { $cond: [{ $eq: ['$__next', 'confirmed'] }, 'mutual', '$$REMOVE'] },
            expiresAt: { $cond: [{ $eq: ['$__next', 'confirmed'] }, '$$REMOVE', expiresAt] },
            lastStatusUpdatedAt: at,
            status: '$__next',
          },
        },
        { $unset: '__next' },
      ],
      { returnDocument: 'after' }
    );
  } else {
    doc = await Match.collection.findOneAndUpdate(
      filter,
      [
        {
          $set: {
            // $literal: member text must never be interpreted as an aggregation expression.
            [`${side}Response`]: { status: 'rejected', respondedAt: at, reason: { $literal: reason } },
            statusHistory: {
              $concatArrays: ['$statusHistory', [{ _id: new ObjectId(), previousStatus: '$status', newStatus: 'rejected', changedBy: actor._id, changedByRole: 'user', reason: { $literal: reason || `Declined by ${actor.name}` }, override: false, changedAt: at }]],
            },
            status: 'rejected',
            rejectionReason: { $literal: reason },
            rejectedBy: actor._id,
            lastStatusUpdatedAt: at,
          },
        },
        { $unset: ['openPairKey', 'expiresAt'] },
      ],
      { returnDocument: 'after' }
    );
  }
  if (!doc) throw ApiError.conflict('This match was just updated. Refresh and try again.');

  const otherId = doc[other];
  if (doc.status === 'confirmed') {
    await onConfirmed(doc._id, actor, 'user');
    await notifyBoth(doc, { type: 'match_confirmed', title: 'Match confirmed! 🎉', message: 'You both accepted. Start your skill exchange: schedule a first session.', link: `/matches/${doc._id}` });
  } else if (doc.status === 'awaiting_confirmation') {
    await notify(otherId, { type: 'match_accepted', title: `${actor.name} accepted your match`, message: 'Confirm the match to start exchanging skills.', link: `/matches/${doc._id}` });
  } else if (doc.status === 'rejected') {
    await notify(otherId, { type: 'match_rejected', title: `${actor.name} declined the match`, message: 'No worries: new matches are recommended regularly.', link: '/matches?tab=discover' });
  }
  broadcast(doc);
  return populateMatch(Match.findById(doc._id));
}

/** Withdraw my acceptance while the other member hasn't answered yet. */
export async function withdrawMatch(matchId, actor, reason = '') {
  const { m, side } = await loadForMember(matchId, actor._id);
  if (m.status !== 'awaiting_confirmation' || m[`${side}Response`].status !== 'accepted') {
    throw ApiError.badRequest('You can only withdraw a match you accepted that is still awaiting the other member');
  }
  return closeMatch(m, { status: 'cancelled', actor, role: 'user', reason: reason || `Withdrawn by ${actor.name}`, from: ['awaiting_confirmation'] });
}

/** Ask to cancel a confirmed/active match; the other member (or an admin) decides. */
export async function requestCancellation(matchId, actor, reason) {
  const { m } = await loadForMember(matchId, actor._id);
  if (!['confirmed', 'active'].includes(m.status)) throw ApiError.badRequest('Only confirmed or active matches need a cancellation request');
  const doc = await Match.findOneAndUpdate(
    { _id: m._id, status: { $in: ['confirmed', 'active'] }, 'cancellationRequest.by': { $exists: false } },
    { cancellationRequest: { by: actor._id, reason, at: now() } },
    { returnDocument: 'after' }
  );
  if (!doc) throw ApiError.conflict('A cancellation request is already open for this match');
  await notify(doc[otherSide(sideOf(doc, actor._id))], {
    type: 'match_cancelled',
    title: `${actor.name} asked to cancel your match`,
    message: `Reason: ${reason}. Agree or keep the match.`.slice(0, 500),
    link: `/matches/${doc._id}`,
  });
  broadcast(doc);
  return populateMatch(Match.findById(doc._id));
}

/** The other member answers a cancellation request (requester may also withdraw it with approve=false). */
export async function respondToCancellation(matchId, actor, approve) {
  const { m } = await loadForMember(matchId, actor._id);
  const reqBy = m.cancellationRequest?.by;
  if (!reqBy) throw ApiError.badRequest('There is no open cancellation request');
  const isRequester = sameId(reqBy, actor._id);
  if (approve && isRequester) throw ApiError.forbidden('The other member must agree to the cancellation');

  if (!approve) {
    const doc = await Match.findOneAndUpdate({ _id: m._id, 'cancellationRequest.by': reqBy }, { $unset: { cancellationRequest: 1 } }, { returnDocument: 'after' });
    if (!doc) throw ApiError.conflict('This request was just answered');
    if (!isRequester) await notify(reqBy, { type: 'match_status_changed', title: `${actor.name} wants to keep the match`, message: 'Your cancellation request was declined.', link: `/matches/${m._id}` });
    broadcast(doc);
    return populateMatch(Match.findById(doc._id));
  }
  return closeMatch(m, {
    status: 'cancelled', actor, role: 'user', from: ['confirmed', 'active'],
    reason: `Cancellation agreed by both members. Reason: ${m.cancellationRequest.reason}`,
    cancelledBy: reqBy, cancellationReason: m.cancellationRequest.reason, endExchange: true,
  });
}

/**
 * Move an open match to a closed status (rejected / cancelled / completed / expired) atomically,
 * append history, and optionally end the linked exchange.
 */
async function closeMatch(m, { status, actor, role, reason, from, cancelledBy, cancellationReason, endExchange = false, override = false, notifyMembers = true }) {
  const at = now();
  const $set = { status, lastStatusUpdatedAt: at };
  if (status === 'cancelled') Object.assign($set, { cancelledBy: idOf(cancelledBy || actor), cancellationReason: cancellationReason ?? reason });
  if (status === 'rejected') Object.assign($set, { rejectedBy: idOf(actor), rejectionReason: reason });
  if (status === 'completed') Object.assign($set, { 'session.status': 'completed', 'session.completedAt': at });
  const doc = await Match.findOneAndUpdate(
    { _id: m._id, status: { $in: from } },
    { $set, $unset: { openPairKey: 1, expiresAt: 1, cancellationRequest: 1 }, $push: { statusHistory: historyEntry({ previousStatus: m.status, newStatus: status, actor, role, reason, override, at }) } },
    { returnDocument: 'after' }
  );
  if (!doc) throw ApiError.conflict('This match was just updated. Refresh and try again.');

  if (endExchange && doc.exchangeRequest) await endLinkedExchange(doc.exchangeRequest, status === 'completed' ? 'completed' : 'cancelled', actor, role, reason);
  if (notifyMembers) {
    const title = status === 'cancelled' ? 'Match cancelled' : status === 'completed' ? 'Match completed 🎉' : status === 'expired' ? 'Match expired' : 'Match declined';
    await notifyBoth(doc, { type: status === 'cancelled' || status === 'expired' ? 'match_cancelled' : 'match_status_changed', title, message: String(reason).slice(0, 500), link: `/matches/${doc._id}` });
  }
  broadcast(doc);
  return populateMatch(Match.findById(doc._id));
}

/** End the exchange linked to a match (used when a confirmed/active match is cancelled or completed). */
async function endLinkedExchange(exchangeId, target, actor, role, reason) {
  const ex = await ExchangeRequest.findById(exchangeId);
  if (!ex || ex.status !== 'accepted') return;
  if (role === 'admin') {
    const { adminChangeExchangeStatus } = await import('./exchangeStatusService.js');
    await adminChangeExchangeStatus({ exchangeId, newStatus: target, reason: reason.slice(0, 500), admin: actor });
    return;
  }
  // Member-agreed cancellation: same effects as the member "end exchange" action.
  const updated = await ExchangeRequest.findOneAndUpdate({ _id: ex._id, status: 'accepted' }, { status: 'cancelled', cancelledBy: idOf(actor), lastStatusUpdatedAt: now(), lastStatusUpdatedBy: idOf(actor), statusChangeReason: reason.slice(0, 500) }, { returnDocument: 'after' });
  if (!updated) return;
  await ExchangeStatusHistory.create({ exchangeId: ex._id, previousStatus: 'accepted', newStatus: 'cancelled', changedBy: idOf(actor), changedByRole: 'user', reason: reason.slice(0, 500) });
  await Session.updateMany({ exchangeRequest: ex._id, status: { $in: ['proposed', 'scheduled'] } }, { status: 'cancelled', cancelledBy: idOf(actor) });
  const { closeMeetingsForExchange } = await import('./meetingService.js');
  await closeMeetingsForExchange(ex._id, reason);
  [ex.sender, ex.receiver].forEach((u) => emitToUser(u, 'exchange:updated', { id: ex._id, status: 'cancelled' }));
}

// ---------------------------------------------------------------------------
// Confirmation side effects & exchange/session sync
// ---------------------------------------------------------------------------

/** Link (or create) the accepted exchange + conversation that confirmed members collaborate in. */
async function onConfirmed(matchId, actor, role) {
  const m = await Match.findById(matchId);
  if (!m || m.exchangeRequest) return;
  const at = now();
  const pair = { $or: [{ sender: m.user1, receiver: m.user2 }, { sender: m.user2, receiver: m.user1 }] };
  let ex = await ExchangeRequest.findOne({ ...pair, status: { $in: ['pending', 'accepted'] } });

  if (ex?.status === 'pending') {
    ex = await ExchangeRequest.findOneAndUpdate(
      { _id: ex._id, status: 'pending' },
      { status: 'accepted', respondedAt: at, lastStatusUpdatedAt: at, lastStatusUpdatedBy: idOf(actor), statusChangeReason: 'Confirmed through a mutual match' },
      { returnDocument: 'after' }
    );
    if (ex) await ExchangeStatusHistory.create({ exchangeId: ex._id, previousStatus: 'pending', newStatus: 'accepted', changedBy: idOf(actor), changedByRole: role, reason: 'Confirmed through a mutual match' });
  }
  if (!ex) {
    // Teaching skill: what user1 teaches user2 (or any skill user1 teaches), and vice versa.
    const pickSkill = async (list, teacher) => list?.[0] || (await UserSkill.findOne({ user: teacher, type: 'teach' }).select('skill').lean())?.skill;
    const teachingSkill = await pickSkill(m.matchedSkills.user1Teaches, m.user1);
    const learningSkill = await pickSkill(m.matchedSkills.user2Teaches, m.user2);
    if (!teachingSkill || !learningSkill) return; // nothing to exchange yet; members can still request one manually
    ex = await ExchangeRequest.create({
      sender: m.user1, receiver: m.user2, teachingSkill, learningSkill,
      message: 'Created from a confirmed match', status: 'accepted', respondedAt: at,
      lastStatusUpdatedAt: at, lastStatusUpdatedBy: idOf(actor), statusChangeReason: 'Confirmed through a mutual match',
    });
    await ExchangeStatusHistory.create({ exchangeId: ex._id, previousStatus: 'pending', newStatus: 'accepted', changedBy: idOf(actor), changedByRole: role, reason: 'Created from a confirmed match' });
  }

  const pairKey = pairKeyOf(m.user1, m.user2);
  await Conversation.openForPair(pairKey, [idOf(m.user1), idOf(m.user2)], ex._id);
  await Match.updateOne({ _id: m._id, exchangeRequest: { $exists: false } }, { exchangeRequest: ex._id });
  [m.user1, m.user2].forEach((u) => emitToUser(u, 'exchange:updated', { id: ex._id, status: 'accepted' }));
  // Matched: book the first study session at a time both are free.
  const { autoScheduleFirstSession } = await import('./autoScheduleService.js');
  await autoScheduleFirstSession(ex._id, actor);
}

/** Sending an exchange request counts as accepting an open match with that member. */
export async function onExchangeCreated(ex, sender) {
  const m = await Match.findOne({ openPairKey: pairKeyOf(idOf(ex.sender), idOf(ex.receiver)), status: { $in: ['pending', 'awaiting_confirmation'] } });
  if (!m || m[`${sideOf(m, sender._id)}Response`]?.status !== 'pending') return;
  await respondToMatch(m._id, sender, 'accept', '', { via: 'exchange_request' }).catch(() => {});
}

/** An exchange request accepted outside the match flow: both members have now consented. */
export async function onExchangeAccepted(ex, actor, { viaAdmin = false, reason = '' } = {}) {
  const pairKey = pairKeyOf(idOf(ex.sender), idOf(ex.receiver));
  const at = now();
  const open = await Match.findOne({ openPairKey: pairKey });
  if (open && ['confirmed', 'active'].includes(open.status)) {
    if (!open.exchangeRequest) await Match.updateOne({ _id: open._id }, { exchangeRequest: ex._id });
    return;
  }
  if (open) {
    const set = { status: 'confirmed', confirmedAt: at, exchangeRequest: ex._id, lastStatusUpdatedAt: at };
    if (viaAdmin) {
      // Admin decision: responses are left exactly as the members gave them.
      Object.assign(set, { confirmedVia: 'admin_override', adminOverride: { by: idOf(actor), reason: `Exchange accepted by admin: ${reason}`, at } });
    } else {
      set.confirmedVia = 'exchange_request';
      for (const side of ['user1', 'user2']) {
        if (open[`${side}Response`].status === 'pending') set[`${side}Response`] = { status: 'accepted', respondedAt: at, reason: 'Accepted via exchange request' };
      }
    }
    const doc = await Match.findOneAndUpdate(
      { _id: open._id, status: open.status, 'user1Response.status': { $ne: 'rejected' }, 'user2Response.status': { $ne: 'rejected' } },
      {
        $set: set,
        $unset: { expiresAt: 1 },
        $push: { statusHistory: historyEntry({ previousStatus: open.status, newStatus: 'confirmed', actor, role: viaAdmin ? 'admin' : 'user', override: viaAdmin, reason: viaAdmin ? `Exchange accepted by admin: ${reason}` : 'Exchange request accepted by both members' }) },
      },
      { returnDocument: 'after' }
    );
    if (doc) broadcast(doc);
    return;
  }
  // No match yet (members found each other via Explore): record a confirmed match so it is tracked.
  const score = await scorePair(idOf(ex.sender), idOf(ex.receiver));
  try {
    const doc = await Match.create({
      user1: idOf(ex.sender), user2: idOf(ex.receiver), pairKey, openPairKey: pairKey,
      compatibilityScore: score?.score ?? 0, breakdown: score?.breakdown || {}, reasons: score?.reasons || [], algorithm: score?.algorithm,
      matchedSkills: { user1Teaches: (score?.youCanTeach || []).map((s) => s._id), user2Teaches: (score?.theyCanTeach || []).map((s) => s._id) },
      user1Response: { status: 'accepted', respondedAt: ex.createdAt, reason: 'Sent an exchange request' },
      user2Response: viaAdmin ? { status: 'pending' } : { status: 'accepted', respondedAt: at, reason: 'Accepted the exchange request' },
      status: 'confirmed', confirmedAt: at, confirmedVia: viaAdmin ? 'admin_override' : 'exchange_request', exchangeRequest: ex._id, lastStatusUpdatedAt: at,
      ...(viaAdmin ? { adminOverride: { by: idOf(actor), reason: `Exchange accepted by admin: ${reason}`, at } } : {}),
      statusHistory: [
        historyEntry({ previousStatus: null, newStatus: 'pending', actor: idOf(ex.sender), role: 'user', reason: 'Exchange request sent', at: ex.createdAt }),
        historyEntry({ previousStatus: 'pending', newStatus: 'confirmed', actor, role: viaAdmin ? 'admin' : 'user', override: viaAdmin, reason: viaAdmin ? `Exchange accepted by admin: ${reason}` : 'Exchange request accepted by both members', at }),
      ],
    });
    broadcast(doc);
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
}

/** Keep the match in step when its exchange is rejected, cancelled or completed (by members or admins). */
export async function onExchangeEnded(ex, newStatus, actor, role = 'user', reason = '') {
  const pairKey = pairKeyOf(idOf(ex.sender), idOf(ex.receiver));
  const m = await Match.findOne({ $or: [{ exchangeRequest: ex._id, status: { $in: MATCH_OPEN_STATUS } }, { openPairKey: pairKey, status: { $in: ['pending', 'awaiting_confirmation'] } }] });
  if (!m) return;
  if (newStatus === 'completed') {
    if (!['confirmed', 'active'].includes(m.status)) return;
    await closeMatch(m, { status: 'completed', actor, role, from: ['confirmed', 'active'], reason: reason || 'Exchange completed by both members', notifyMembers: false });
    return;
  }
  if (newStatus === 'rejected' && ['pending', 'awaiting_confirmation'].includes(m.status)) {
    const side = sideOf(m, idOf(actor));
    const set = side && m[`${side}Response`].status === 'pending' ? { [`${side}Response`]: { status: 'rejected', respondedAt: now(), reason } } : {};
    if (Object.keys(set).length) await Match.updateOne({ _id: m._id }, { $set: set });
  }
  const status = newStatus === 'rejected' && ['pending', 'awaiting_confirmation'].includes(m.status) ? 'rejected' : 'cancelled';
  await closeMatch(m, { status, actor, role, from: MATCH_OPEN_STATUS, reason: reason || `Exchange ${newStatus}`, notifyMembers: false }).catch((err) => {
    if (err.status !== 409) throw err;
  });
}

/** A member scheduled a session (accepted proposal). */
export async function onSessionScheduled(session) {
  await Match.updateOne(
    { exchangeRequest: session.exchangeRequest, status: { $in: ['confirmed', 'active'] }, 'session.status': { $in: ['not_started', 'scheduled', null] } },
    { $set: { 'session.status': 'scheduled', 'session.scheduledAt': session.scheduledDate } }
  );
}

/** The first started session turns a confirmed match into an active one. */
export async function onSessionStarted(session, actor) {
  const at = now();
  const m = await Match.findOneAndUpdate(
    { exchangeRequest: session.exchangeRequest, status: 'confirmed' },
    {
      $set: { status: 'active', 'session.status': 'in_progress', 'session.startedAt': at, lastStatusUpdatedAt: at },
      $push: { statusHistory: historyEntry({ previousStatus: 'confirmed', newStatus: 'active', actor, role: 'user', reason: `Session “${session.title}” started`, at }) },
    },
    { returnDocument: 'after' }
  );
  if (m) broadcast(m);
  else await Match.updateOne({ exchangeRequest: session.exchangeRequest, status: 'active' }, { $set: { 'session.status': 'in_progress' } });
}

// ---------------------------------------------------------------------------
// Expiry (scheduled)
// ---------------------------------------------------------------------------

export async function expireMatches(limit = 500) {
  const due = await Match.find({ status: { $in: ['pending', 'awaiting_confirmation'] }, expiresAt: { $lte: now() } }).limit(limit);
  let n = 0;
  for (const m of due) {
    try {
      await closeMatch(m, { status: 'expired', role: 'system', from: ['pending', 'awaiting_confirmation'], reason: 'No response before the match expired' });
      n++;
    } catch (err) {
      if (err.status !== 409) throw err;
    }
  }
  return n;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

/**
 * Admin status change. Never rewrites member responses; confirming without both acceptances
 * requires `override: true` and is recorded as such.
 */
export async function adminChangeMatchStatus({ matchId, newStatus, reason, override = false, admin }) {
  if (!mongoose.isValidObjectId(matchId)) throw ApiError.notFound('Match not found');
  const m = await Match.findById(matchId);
  if (!m) throw ApiError.notFound('Match not found');
  const prev = m.status;
  if (prev === newStatus) throw ApiError.badRequest(`This match is already ${MATCH_LABEL[newStatus].toLowerCase()}`);
  const allowed = ADMIN_MATCH_TRANSITIONS[prev] || [];
  if (!allowed.includes(newStatus)) {
    throw ApiError.badRequest(
      allowed.length ? `Cannot change a ${MATCH_LABEL[prev]} match to ${MATCH_LABEL[newStatus]}. Allowed: ${allowed.map((s) => MATCH_LABEL[s]).join(', ')}` : `A ${MATCH_LABEL[prev].toLowerCase()} match cannot be changed`,
      { allowed }
    );
  }
  const at = now();
  const tag = `Admin: ${reason}`;

  if (newStatus === 'confirmed') {
    const bothAccepted = m.user1Response.status === 'accepted' && m.user2Response.status === 'accepted';
    if (!bothAccepted && !override) {
      throw ApiError.badRequest('Both members have not accepted this match. Confirming it requires an explicit administrative override.', { requiresOverride: true });
    }
    if ([m.user1Response.status, m.user2Response.status].includes('rejected')) throw ApiError.badRequest('A member rejected this match; it cannot be confirmed');
    const doc = await Match.findOneAndUpdate(
      { _id: m._id, status: prev },
      {
        $set: { status: 'confirmed', confirmedAt: at, confirmedVia: bothAccepted ? 'mutual' : 'admin_override', lastStatusUpdatedAt: at, ...(bothAccepted ? {} : { adminOverride: { by: admin._id, reason, at } }) },
        $unset: { expiresAt: 1 },
        $push: { statusHistory: historyEntry({ previousStatus: prev, newStatus: 'confirmed', actor: admin, role: 'admin', reason, override: !bothAccepted, at, metadata: { responses: { user1: m.user1Response.status, user2: m.user2Response.status } } }) },
      },
      { returnDocument: 'after' }
    );
    if (!doc) throw ApiError.conflict('This match was just updated. Refresh and try again.');
    await onConfirmed(doc._id, admin, 'admin');
    await notifyBoth(doc, { type: 'match_confirmed', title: 'An admin confirmed your match', message: `${reason}`.slice(0, 500), link: `/matches/${doc._id}` });
    broadcast(doc);
    return populateMatch(Match.findById(doc._id));
  }

  if (newStatus === 'pending') {
    // Reactivate: both members must respond again. Previous responses are kept in the history entry.
    const expiresAt = await expiryDate();
    try {
      const doc = await Match.findOneAndUpdate(
        { _id: m._id, status: prev },
        {
          $set: {
            status: 'pending', openPairKey: m.pairKey, expiresAt, lastStatusUpdatedAt: at,
            user1Response: { status: 'pending' }, user2Response: { status: 'pending' },
            session: { status: 'not_started' }, rejectionReason: '', cancellationReason: '',
          },
          $unset: { exchangeRequest: 1, confirmedAt: 1, confirmedVia: 1, adminOverride: 1, rejectedBy: 1, cancelledBy: 1, cancellationRequest: 1 },
          $push: {
            statusHistory: historyEntry({
              previousStatus: prev, newStatus: 'pending', actor: admin, role: 'admin', reason, at,
              metadata: { previousResponses: { user1: m.user1Response, user2: m.user2Response }, previousReason: m.rejectionReason || m.cancellationReason || '' },
            }),
          },
        },
        { returnDocument: 'after' }
      );
      if (!doc) throw ApiError.conflict('This match was just updated. Refresh and try again.');
      await notifyBoth(doc, { type: 'match_status_changed', title: 'An admin reactivated your match', message: `Please review and respond again. ${tag}`.slice(0, 500), link: `/matches/${doc._id}` });
      broadcast(doc);
      return populateMatch(Match.findById(doc._id));
    } catch (err) {
      if (err.code === 11000) throw ApiError.conflict('These members already have another open match. Close it first.');
      throw err;
    }
  }

  // rejected / cancelled / completed
  const doc = await closeMatch(m, {
    status: newStatus, actor: admin, role: 'admin', reason, from: [prev], endExchange: ['confirmed', 'active'].includes(prev), notifyMembers: false,
  });
  await notifyBoth(doc, { type: 'match_status_changed', title: `An admin changed your match to ${MATCH_LABEL[newStatus]}`, message: tag.slice(0, 500), link: `/matches/${doc._id}` });
  return doc;
}

export async function adminNotifyMembers({ matchId, target, title, message, admin }) {
  if (!mongoose.isValidObjectId(matchId)) throw ApiError.notFound('Match not found');
  const m = await Match.findById(matchId).select('user1 user2 status');
  if (!m) throw ApiError.notFound('Match not found');
  const recipients = target === 'both' ? [m.user1, m.user2] : [m[target]];
  await Promise.all(recipients.map((u) => notify(u, { type: 'admin_message', title: title.slice(0, 120), message: message.slice(0, 500), link: `/matches/${m._id}` })));
  // Logged in the audit trail as an event (status unchanged, metadata.kind = notification).
  const who = target === 'both' ? 'both members' : target === 'user1' ? 'member 1' : 'member 2';
  await Match.updateOne(
    { _id: m._id },
    { $push: { statusHistory: historyEntry({ previousStatus: m.status, newStatus: m.status, actor: admin, role: 'admin', reason: `Notification sent to ${who}: ${title}`, metadata: { kind: 'notification', message: message.slice(0, 500) } }) } }
  );
  return recipients.length;
}
