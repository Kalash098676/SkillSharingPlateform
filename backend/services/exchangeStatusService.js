import {
  ExchangeRequest, ExchangeStatusHistory, Session, Conversation, ADMIN_EXCHANGE_TRANSITIONS, pairKeyOf,
} from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { runInTransaction } from '../utils/transaction.js';
import { notify } from './notificationService.js';
import { emitToUser } from './socketState.js';
import { awardPoints, evaluateBadges, POINTS } from './gamificationService.js';

/** "accepted" is shown to members as "Active"; one value, one meaning. */
export const STATUS_LABEL = {
  pending: 'Pending',
  accepted: 'Accepted (Active)',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

/** Which tab of the member's Exchanges page shows a given status. */
const MEMBER_TAB = { pending: 'received', accepted: 'active', completed: 'completed', rejected: 'history', cancelled: 'history' };

// Fields an admin status change may touch, used to restore the document if a non-transactional write fails.
const TRACKED = ['status', 'completedAt', 'completionConfirmedBy', 'respondedAt', 'cancelledBy', 'lastStatusUpdatedAt', 'lastStatusUpdatedBy', 'statusChangeReason'];

const populateExchange = (q) =>
  q.populate([
    { path: 'sender receiver', select: 'name email profileImage' },
    { path: 'teachingSkill learningSkill', select: 'name' },
    { path: 'lastStatusUpdatedBy', select: 'name role' },
  ]);

/** Audit entry for a normal user action (accept / reject / cancel / complete). */
export async function recordUserStatusChange(exchange, previousStatus, userId, reason) {
  if (previousStatus === exchange.status) return;
  const now = new Date();
  await ExchangeStatusHistory.create({
    exchangeId: exchange._id,
    previousStatus,
    newStatus: exchange.status,
    changedBy: userId,
    changedByRole: 'user',
    reason,
    changedAt: now,
  });
  await ExchangeRequest.updateOne(
    { _id: exchange._id },
    { $set: { lastStatusUpdatedAt: now, lastStatusUpdatedBy: userId, statusChangeReason: reason } }
  );
}

/**
 * Admin override of an exchange's status.
 * The status update and its history record are written atomically (transaction when the
 * deployment supports it, compensating rollback otherwise). Side effects run after commit.
 */
export async function adminChangeExchangeStatus({ exchangeId, newStatus, reason, admin }) {
  const ex = await ExchangeRequest.findById(exchangeId);
  if (!ex) throw ApiError.notFound('Exchange not found');

  const previousStatus = ex.status;
  if (previousStatus === newStatus) throw ApiError.badRequest(`This exchange is already ${STATUS_LABEL[newStatus].toLowerCase()}`);
  const allowed = ADMIN_EXCHANGE_TRANSITIONS[previousStatus] || [];
  if (!allowed.includes(newStatus)) {
    throw ApiError.badRequest(
      `Cannot change status from ${STATUS_LABEL[previousStatus]} to ${STATUS_LABEL[newStatus]}. Allowed: ${allowed.map((s) => STATUS_LABEL[s]).join(', ')}`,
      { allowed }
    );
  }

  // Keep the platform rule of one open exchange per pair of users.
  if (['pending', 'accepted'].includes(newStatus)) {
    const clash = await ExchangeRequest.exists({
      _id: { $ne: ex._id },
      status: { $in: ['pending', 'accepted'] },
      $or: [
        { sender: ex.sender, receiver: ex.receiver },
        { sender: ex.receiver, receiver: ex.sender },
      ],
    });
    if (clash) throw ApiError.conflict('These users already have another pending or active exchange. Resolve that one first.');
  }

  const now = new Date();
  const $set = { status: newStatus, lastStatusUpdatedAt: now, lastStatusUpdatedBy: admin._id, statusChangeReason: reason };
  const $unset = {};
  const metadata = {};

  if (newStatus === 'completed') {
    $set.completedAt = now;
    $set.completionConfirmedBy = [ex.sender, ex.receiver];
  } else if (newStatus === 'accepted') {
    $set.respondedAt = now;
  } else if (newStatus === 'rejected') {
    $set.respondedAt = now;
  } else if (newStatus === 'cancelled') {
    $set.cancelledBy = admin._id;
  } else if (newStatus === 'pending') {
    // Reopen / restore: clear workflow fields, but keep what was cleared in the audit record.
    if (ex.completedAt) metadata.previousCompletedAt = ex.completedAt;
    if (ex.completionConfirmedBy?.length) metadata.previousCompletionConfirmedBy = ex.completionConfirmedBy;
    $set.completionConfirmedBy = [];
    Object.assign($unset, { completedAt: 1, respondedAt: 1, cancelledBy: 1 });
  }

  const original = ex.toObject();
  const update = Object.keys($unset).length ? { $set, $unset } : { $set };

  await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    // Conditional on the previous status, so concurrent changes can't both succeed.
    const doc = await ExchangeRequest.findOneAndUpdate({ _id: ex._id, status: previousStatus }, update, { returnDocument: 'after', ...opts });
    if (!doc) throw ApiError.conflict('This exchange was just changed by someone else. Refresh and try again.');

    try {
      await ExchangeStatusHistory.create(
        [{ exchangeId: ex._id, previousStatus, newStatus, changedBy: admin._id, changedByRole: 'admin', reason, metadata, changedAt: now }],
        opts
      );

      if (previousStatus === 'accepted' && ['cancelled', 'rejected'].includes(newStatus)) {
        await Session.updateMany(
          { exchangeRequest: ex._id, status: { $in: ['proposed', 'scheduled'] } },
          { status: 'cancelled', cancelledBy: admin._id },
          opts
        );
      }

      if (newStatus === 'accepted') {
        const pairKey = pairKeyOf(ex.sender, ex.receiver);
        await Conversation.openForPair(pairKey, [ex.sender, ex.receiver], ex._id, opts);
      }
    } catch (err) {
      if (!session) {
        // No transaction available: undo the status write so data and audit trail stay consistent.
        const restore = { $set: {}, $unset: {} };
        for (const f of TRACKED) {
          if (original[f] === undefined) restore.$unset[f] = 1;
          else restore.$set[f] = original[f];
        }
        await ExchangeRequest.updateOne({ _id: ex._id, status: newStatus }, restore).catch(() => {});
      }
      throw err;
    }
  });

  // ---- after commit ----
  if (previousStatus === 'accepted' && ['cancelled', 'rejected'].includes(newStatus)) {
    const { closeMeetingsForExchange } = await import('./meetingService.js');
    await closeMeetingsForExchange(ex._id, `Admin: ${reason}`);
  }
  if (newStatus === 'completed') {
    // Same refKey as the member flow, so an exchange can never pay out twice (even if reopened and re-completed).
    for (const uid of [ex.sender, ex.receiver]) {
      await awardPoints(uid, POINTS.EXCHANGE_COMPLETED, 'exchange_completed', `exchange:${ex._id}`);
      await evaluateBadges(uid);
    }
  }

  // Keep the pair's match in step with the admin decision (recorded as an admin action there too).
  const { onExchangeAccepted, onExchangeEnded } = await import('./matchService.js');
  if (newStatus === 'accepted') {
    await onExchangeAccepted(ex, admin, { viaAdmin: true, reason });
    const { autoScheduleFirstSession } = await import('./autoScheduleService.js');
    await autoScheduleFirstSession(ex._id, admin);
  }
  else if (['completed', 'cancelled', 'rejected'].includes(newStatus)) await onExchangeEnded(ex, newStatus, admin, 'admin', `Admin: ${reason}`);

  const updated = await populateExchange(ExchangeRequest.findById(ex._id));
  const swap = `${updated.teachingSkill?.name} ⇄ ${updated.learningSkill?.name}`;
  for (const uid of [ex.sender, ex.receiver]) {
    await notify(uid, {
      type: 'exchange_status_changed',
      title: `An admin changed your exchange to ${STATUS_LABEL[newStatus]}`,
      message: `${swap} · Reason: ${reason}`.slice(0, 500),
      link: `/exchanges?tab=${newStatus === 'pending' && String(uid) === String(ex.sender) ? 'sent' : MEMBER_TAB[newStatus]}`,
    });
    emitToUser(uid, 'exchange:updated', { id: ex._id, status: newStatus });
  }

  return updated;
}

export async function getExchangeWithHistory(exchangeId) {
  const exchange = await populateExchange(ExchangeRequest.findById(exchangeId)).lean();
  if (!exchange) throw ApiError.notFound('Exchange not found');
  const [history, sessions] = await Promise.all([
    ExchangeStatusHistory.find({ exchangeId }).populate('changedBy', 'name email role profileImage').sort({ changedAt: 1 }).lean(),
    Session.countDocuments({ exchangeRequest: exchangeId }),
  ]);
  return { exchange, history, sessionCount: sessions, allowedTransitions: ADMIN_EXCHANGE_TRANSITIONS[exchange.status] || [] };
}
